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
