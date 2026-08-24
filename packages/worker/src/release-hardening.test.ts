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
    const status = await request('/api/releases/status', bucket, {}, releaseEnv)
    expect(status.status).toBe(200)
    const body = (await status.json()) as {
      release_configured: boolean
      lock: {state: string; release_id: string | null; plan_sha256: string | null} | null
      holder_has_immutable_closure: boolean
    }
    expect(body.release_configured).toBe(true)
    expect(body.lock).toBeNull()
    expect(body.holder_has_immutable_closure).toBe(false)
  });
});
