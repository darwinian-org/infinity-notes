import app from './index'
import {describe, expect, it} from 'vitest'
import {FakeR2Bucket} from './test/fakes'
import type {Env} from './types'

const request = (
  path: string,
  bucket: FakeR2Bucket,
  init?: RequestInit,
  env?: Partial<Omit<Env, 'NOTES_BUCKET'>>,
) => {
  return app.request(`http://worker.test${path}`, init, {
    NOTES_BUCKET: bucket as unknown as R2Bucket,
    ...env,
  })
}

const releaseEnv = {
  RELEASES_ROOT: 'books/_releases',
  ACTIVE_RELEASE_POINTER_KEY: 'books/_releases/active.json',
  RELEASE_PUBLISH_TOKEN: 'release-token',
  R2_PREFIX: 'books',
} satisfies Partial<Env>

const auth = {'content-type': 'application/json', 'x-infinity-notes-release-token': 'release-token'}
const digest = async (text: string) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const beginFixture = async (bucket: FakeR2Bucket, releaseId = 'release-sequence') => {
  const pointer = {schema_version: 1, base_prefix: 'books', layers: []}
  await bucket.put('books/_releases/active.json', JSON.stringify(pointer))
  const active = await request('/api/releases/active', bucket, {headers: auth}, releaseEnv)
  const targetPrefix = `books/_releases/${releaseId}/books`
  const content = '# Welcome\n'
  const catalog = JSON.stringify({books: [{id: 'book-a', title: 'Book A', authors: [], description: ''}]})
  const meta = JSON.stringify({id: 'book-a', title: 'Book A', authors: [], description: ''})
  const contents = new Map([
    [`${targetPrefix}/book-a/notes/Welcome.md`, content],
    [`${targetPrefix}/book-a/meta.json`, meta],
    [`${targetPrefix}/_catalog.json`, catalog],
  ])
  const entries = await Promise.all([...contents].map(async ([key, value]) =>
    ({key, bytes: value.length, sha256: await digest(value)})))
  const planSha = await digest(entries.map((entry) => `${entry.key}\0${entry.sha256}\0`).join(''))
  const plan = {schema_version: 1, kind: 'release/plan', release_id: releaseId,
    recorded_at: '2026-08-23T00:00:00.000Z', predecessor_sha256s: [], plan_sha256: planSha,
    book_id: 'book-a', entries}
  const lock = {schema_version: 1, release_id: releaseId, target_prefix: targetPrefix,
    manifest_sha256: 'a'.repeat(64), pointer_before_sha256: await digest(JSON.stringify(pointer)),
    pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag'), plan_sha256: planSha}
  const begun = await request('/api/releases/begin', bucket, {method: 'POST', headers: auth,
    body: JSON.stringify({plan, lock})}, releaseEnv)
  expect(begun.status).toBe(200)
  return {pointer, targetPrefix, contents, entries, plan, lock}
}

describe('release hardening', () => {
  it('exposes the dedicated lock record without conflating it with the active pointer', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/_releases/active.json', JSON.stringify({schema_version: 1, base_prefix: 'books', layers: []}))
    const result = await request('/api/releases/lock', bucket, {headers: auth}, releaseEnv)
    expect(result.status).toBe(200)
    await expect(result.json()).resolves.toEqual({held: false, lock: null})
  })

  it('accepts only exact plan-bound upload bytes under the held lock', async () => {
    const bucket = new FakeR2Bucket()
    const pointer = {schema_version: 1, base_prefix: 'books', layers: []}
    await bucket.put('books/_releases/active.json', JSON.stringify(pointer))
    const active = await request('/api/releases/active', bucket, {headers: auth}, releaseEnv)
    const targetPrefix = 'books/_releases/release-1/books'
    const content = '# Welcome\n'
    const core = {schema_version: 1, releaseId: 'release-1', targetPrefix,
      bookIds: ['book-a'], manifestSha256: 'a'.repeat(64),
      pointerBeforeSha256: await digest(JSON.stringify(pointer)),
      pointerBeforeEtag: active.headers.get('x-infinity-notes-release-pointer-etag'),
      expectedInventory: [{key: `${targetPrefix}/book-a/notes/Welcome.md`, bytes: content.length, sha256: await digest(content)}]}
    const plan = {...core, status: 'planned', planSha256: await digest(JSON.stringify(core))}
    const lock = {schema_version: 1, release_id: plan.releaseId, target_prefix: plan.targetPrefix,
      manifest_sha256: plan.manifestSha256, pointer_before_sha256: plan.pointerBeforeSha256,
      pointer_before_etag: plan.pointerBeforeEtag, plan_sha256: plan.planSha256}
    expect((await request('/api/releases/lock/acquire', bucket, {method: 'POST', headers: auth, body: JSON.stringify(lock)}, releaseEnv)).status).toBe(200)
    const uploaded = await request('/api/releases/upload/book-a', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({plan, files: [{key: core.expectedInventory[0].key, content_base64: btoa(content)}]})}, releaseEnv)
    expect(uploaded.status).toBe(200)
    expect(bucket.objects.get(core.expectedInventory[0].key)).toBe(content)
    const tampered = await request('/api/releases/upload/book-a', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({plan, files: [{key: core.expectedInventory[0].key, content_base64: btoa('tampered')}]})}, releaseEnv)
    expect(tampered.status).toBe(400)
  })

  it('begins by rechecking drift, persisting the immutable plan, then acquiring the lock', async () => {
    const bucket = new FakeR2Bucket()
    const pointer = {schema_version: 1, base_prefix: 'books', layers: []}
    await bucket.put('books/_releases/active.json', JSON.stringify(pointer))
    const active = await request('/api/releases/active', bucket, {headers: auth}, releaseEnv)
    const planSha = await digest('')
    const plan = {schema_version: 1, kind: 'release/plan', release_id: 'release-begin',
      recorded_at: '2026-08-23T00:00:00.000Z', predecessor_sha256s: [], plan_sha256: planSha,
      book_id: 'book-a', entries: []}
    const lock = {schema_version: 1, release_id: 'release-begin', target_prefix: 'books/_releases/release-begin/books',
      manifest_sha256: 'a'.repeat(64), pointer_before_sha256: await digest(JSON.stringify(pointer)),
      pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag'), plan_sha256: planSha}
    const begun = await request('/api/releases/begin', bucket, {method: 'POST', headers: auth, body: JSON.stringify({plan, lock})}, releaseEnv)
    expect(begun.status).toBe(200)
    expect(bucket.objects.has('books/_releases/_private/releases/release-begin/release/plan.json')).toBe(true)
    expect(JSON.parse(bucket.objects.get('books/_releases/_private/active-release.lock.json')!).state).toBe('held')

    const drifted = {...lock, release_id: 'release-drift', target_prefix: 'books/_releases/release-drift/books', pointer_before_sha256: '0'.repeat(64)}
    const refused = await request('/api/releases/begin', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({plan: {...plan, release_id: 'release-drift'}, lock: drifted})}, releaseEnv)
    expect(refused.status).toBe(409)
    expect(bucket.objects.has('books/_releases/_private/releases/release-drift/release/plan.json')).toBe(false)
  })

  it('persists a complete predecessor-bound live closure from Worker-observed state', async () => {
    const bucket = new FakeR2Bucket()
    const fixture = await beginFixture(bucket)
    const uploaded = await request('/api/releases/upload/book-a', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, files: [...fixture.contents].map(([key, value]) =>
        ({key, content_base64: btoa(value)}))})}, releaseEnv)
    expect(uploaded.status).toBe(200)

    const target = await request('/api/releases/verify-target', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock})}, releaseEnv)
    expect(target.status).toBe(200)
    const targetBody = await target.json() as {record_sha256: string}

    const pointer = {schema_version: 1, base_prefix: 'books', layers: [{release_id: fixture.lock.release_id,
      prefix: fixture.lock.target_prefix, manifest_sha256: fixture.lock.manifest_sha256}]}
    const activated = await request('/api/releases/activate', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, pointer})}, releaseEnv)
    expect(activated.status).toBe(200)
    const activationBody = await activated.json() as {record_sha256: string}

    const pages = await request('/api/releases/verify-pages', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, deployment_url: 'https://pages.example.test',
        frontend_commit_sha256: 'c'.repeat(64)})}, releaseEnv)
    expect(pages.status).toBe(200)
    const live = await request('/api/releases/verify-live', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, live_matrix_sha256: 'd'.repeat(64),
        chat_probe_book_id: 'book-a', chat_response_sha256: 'e'.repeat(64)})}, releaseEnv)
    expect(live.status).toBe(200)

    const closed = await request('/api/releases/close', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock})}, releaseEnv)
    expect(closed.status).toBe(200)
    const closure = JSON.parse(bucket.objects.get('books/_releases/_private/releases/release-sequence/release/closure.json')!)
    expect(closure.disposition).toBe('live-verified')
    expect(closure.target_verification_sha256).toBe(targetBody.record_sha256)
    expect(closure.activation_sha256).toBe(activationBody.record_sha256)
    expect(JSON.parse(bucket.objects.get('books/_releases/_private/active-release.lock.json')!).state).toBe('released')
    const status = await request(`/api/releases/status?release_id=${fixture.lock.release_id}`, bucket,
      {headers: auth}, releaseEnv)
    expect(status.status).toBe(200)
    expect((await status.json() as {closure_reference: unknown}).closure_reference).toEqual({
      release_id: fixture.lock.release_id,
      disposition: 'live-verified',
      closure_sha256: closure.recorded_at ? expect.stringMatching(/^[a-f0-9]{64}$/) : '',
      plan_sha256: fixture.lock.plan_sha256,
    })
  })

  it('closes an abort only after Worker proof that the inactive target is untouched', async () => {
    const bucket = new FakeR2Bucket()
    const fixture = await beginFixture(bucket, 'release-abort')
    const aborted = await request('/api/releases/abort-before-apply', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock})}, releaseEnv)
    expect(aborted.status).toBe(200)
    const closure = JSON.parse(bucket.objects.get('books/_releases/_private/releases/release-abort/release/closure.json')!)
    expect(closure.disposition).toBe('rollback-verified')

    const dirtyBucket = new FakeR2Bucket()
    const dirty = await beginFixture(dirtyBucket, 'release-dirty-abort')
    const [dirtyKey, dirtyValue] = [...dirty.contents][0]!
    await dirtyBucket.put(dirtyKey, dirtyValue)
    const refused = await request('/api/releases/abort-before-apply', dirtyBucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: dirty.lock})}, releaseEnv)
    expect(refused.status).toBe(409)
  })

  it('restores the exact prior pointer before allowing a rollback closure', async () => {
    const bucket = new FakeR2Bucket()
    const fixture = await beginFixture(bucket, 'release-rollback')
    for (const [key, value] of fixture.contents) await bucket.put(key, value)
    expect((await request('/api/releases/verify-target', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock})}, releaseEnv)).status).toBe(200)
    const pointer = {schema_version: 1, base_prefix: 'books', layers: [{release_id: fixture.lock.release_id,
      prefix: fixture.lock.target_prefix, manifest_sha256: fixture.lock.manifest_sha256}]}
    expect((await request('/api/releases/activate', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, pointer})}, releaseEnv)).status).toBe(200)
    expect((await request('/api/releases/rollback', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock, pages_rollback_sha256: 'f'.repeat(64), live_matrix_sha256: '1'.repeat(64)})}, releaseEnv)).status).toBe(200)
    const closed = await request('/api/releases/close', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify({lock: fixture.lock})}, releaseEnv)
    expect(closed.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('books/_releases/active.json')!)).toEqual(fixture.pointer)
    expect(JSON.parse(bucket.objects.get('books/_releases/_private/releases/release-rollback/release/closure.json')!).disposition)
      .toBe('rollback-verified')
  })

  it('refuses the direct rebuild bypass in release-configured mode', async () => {
    const bucket = new FakeR2Bucket()
    // Without the exact held lock + token: 403.
    const refused = await request('/api/books/some-book/rebuild', bucket, {
      method: 'POST',
      headers: {'x-release-token': 'wrong'},
    }, releaseEnv)
    expect(refused.status).toBe(403)
    expect(((await refused.json()) as {error: {message: string}}).error.message)
      .toMatch(/immutable release protocol/)

    // Even the correct token cannot bypass without a held plan lock.
    const tokenOnly = await request('/api/books/some-book/rebuild', bucket, {
      method: 'POST',
      headers: {'x-release-token': 'release-token'},
    }, releaseEnv)
    expect(tokenOnly.status).toBe(403)

    const pointer = {schema_version: 1, base_prefix: 'books', layers: []}
    await bucket.put('books/_releases/active.json', JSON.stringify(pointer))
    const active = await request('/api/releases/active', bucket, {headers: auth}, releaseEnv)
    const lock = {schema_version: 1, release_id: 'release-no-bypass', target_prefix: 'books/_releases/release-no-bypass/books',
      manifest_sha256: 'a'.repeat(64), pointer_before_sha256: await digest(JSON.stringify(pointer)),
      pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag'), plan_sha256: 'b'.repeat(64)}
    expect((await request('/api/releases/lock/acquire', bucket, {method: 'POST', headers: auth,
      body: JSON.stringify(lock)}, releaseEnv)).status).toBe(200)
    const heldLockStillRefused = await request('/api/books/some-book/rebuild', bucket, {method: 'POST',
      headers: {'x-release-token': 'release-token'}}, releaseEnv)
    expect(heldLockStillRefused.status).toBe(403)
  });

  it('non-release mode keeps the direct rebuild available (scaffolding)', async () => {
    const bucket = new FakeR2Bucket()
    // No release configuration: the legacy path may run and fail on missing
    // content rather than on authorization.
    const result = await request('/api/books/missing-book/rebuild', bucket, {method: 'POST'}, {})
    // Scaffolding mode runs the rebuild (even to an empty book); it must
    // never be refused on release-authorization grounds.
    expect(result.status).not.toBe(403)
  });

  it('exposes protected read-only release status for reconciliation', async () => {
    const bucket = new FakeR2Bucket()
    expect((await request('/api/releases/status', bucket, {}, releaseEnv)).status).toBe(401)
    const status = await request('/api/releases/status', bucket, {headers: auth}, {...releaseEnv,
      WORKER_BUILD_SHA: '9'.repeat(40), WORKER_BUILD_ID: 'worker-production-20260823'})
    expect(status.status).toBe(200)
    const body = (await status.json()) as {
      release_configured: boolean
      lock: {state: string; release_id: string | null; plan_sha256: string | null} | null
      holder_has_immutable_closure: boolean
      deployment_identity: {worker_commit_sha: string; worker_build_id: string}
    }
    expect(body.release_configured).toBe(true)
    expect(body.lock).toBeNull()
    expect(body.holder_has_immutable_closure).toBe(false)
    expect(body.deployment_identity).toEqual({worker_commit_sha: '9'.repeat(40), worker_build_id: 'worker-production-20260823'})
  });
});
