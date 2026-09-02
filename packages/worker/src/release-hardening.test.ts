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
  ACTIVE_RELEASE_POINTER_KEY: 'books/_releases/_private/active-release.lock.json',
  RELEASE_PUBLISH_TOKEN: 'release-token',
  R2_PREFIX: 'books',
} satisfies Partial<Env>

// Production separates the pointer from the lock: the pointer object lives
// at ACTIVE_RELEASE_POINTER_KEY while the lock file is derived from
// RELEASES_ROOT as <root>/_private/active-release.lock.json.
const distinctPointerEnv = {
  ...releaseEnv,
  ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
} satisfies Partial<Env>

const seedReleasedLock = async (bucket: FakeR2Bucket) => {
  await bucket.put('infinity-notes/active-release.json', JSON.stringify({
    schema_version: 1,
    base_prefix: 'books',
    layers: [{
      release_id: 'test-release',
      prefix: 'books/_releases/test-release/books',
      manifest_sha256: 'a'.repeat(64),
    }],
  }))
  await bucket.put(
    'books/_releases/_private/active-release.lock.json',
    JSON.stringify({
      schema_version: 1,
      release_id: 'test-release',
      target_prefix: 'books/_releases/test-release/books',
      manifest_sha256: 'a'.repeat(64),
      pointer_before_sha256: '0'.repeat(64),
      pointer_before_etag: 'some-etag',
      plan_sha256: 'b'.repeat(64),
      state: 'released',
      closure: {disposition: 'live-verified', plan_sha256: 'b'.repeat(64)},
    }),
  )
}

// Held locks carry no closure: parseReleaseLockRecord accepts state 'held'
// on the plan fields alone, while 'released' additionally requires a valid
// closure record.
const seedHeldLock = async (bucket: FakeR2Bucket) => {
  await bucket.put('infinity-notes/active-release.json', JSON.stringify({
    schema_version: 1,
    base_prefix: 'books',
    layers: [{
      release_id: 'test-release',
      prefix: 'books/_releases/test-release/books',
      manifest_sha256: 'a'.repeat(64),
    }],
  }))
  await bucket.put(
    'books/_releases/_private/active-release.lock.json',
    JSON.stringify({
      schema_version: 1,
      release_id: 'test-release',
      target_prefix: 'books/_releases/test-release/books',
      manifest_sha256: 'a'.repeat(64),
      pointer_before_sha256: '0'.repeat(64),
      pointer_before_etag: 'some-etag',
      plan_sha256: 'b'.repeat(64),
      state: 'held',
    }),
  )
}

describe('release hardening', () => {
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

  it('passes the direct rebuild gate with the token and a held lock', async () => {
    const bucket = new FakeR2Bucket()
    await seedHeldLock(bucket)
    const result = await request('/api/books/missing-book/rebuild', bucket, {
      method: 'POST',
      headers: {'x-release-token': 'release-token'},
    }, distinctPointerEnv)
    // Pins gate passage, not rebuild success: with the release token and a
    // held lock in place the 403 protocol refusal must not fire, even for a
    // book the held plan never named.
    expect(result.status).not.toBe(403)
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

  it('reports the released lock holder from the lock file, not the pointer', async () => {
    const bucket = new FakeR2Bucket()
    await seedReleasedLock(bucket)
    await bucket.put(
      'books/_releases/_private/releases/test-release/release/closure.json',
      JSON.stringify({disposition: 'live-verified', plan_sha256: 'b'.repeat(64)}),
    )
    const status = await request('/api/releases/status', bucket, {}, distinctPointerEnv)
    expect(status.status).toBe(200)
    await expect(status.json()).resolves.toEqual({
      release_configured: true,
      lock: {state: 'released', release_id: 'test-release', plan_sha256: 'b'.repeat(64)},
      holder_has_immutable_closure: true,
    })
  });

  it('reports a lock holder with no closure record as closureless', async () => {
    const bucket = new FakeR2Bucket()
    await seedReleasedLock(bucket)
    const status = await request('/api/releases/status', bucket, {}, distinctPointerEnv)
    expect(status.status).toBe(200)
    const body = (await status.json()) as {
      lock: {state: string; release_id: string | null; plan_sha256: string | null} | null
      holder_has_immutable_closure: boolean
    }
    expect(body.lock).toEqual({
      state: 'released',
      release_id: 'test-release',
      plan_sha256: 'b'.repeat(64),
    })
    expect(body.holder_has_immutable_closure).toBe(false)
  });
});
