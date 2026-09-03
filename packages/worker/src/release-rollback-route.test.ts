// ABOUTME: Route tests for restoring the pre-release pointer under the held lock (I352 T4b).
// ABOUTME: Only the pointer the lock was taken against may be restored; the operation is lock-bound and idempotent.
import app from './index'
import {describe, expect, it} from 'vitest'
import {FakeR2Bucket} from './test/fakes'
import type {Env} from './types'

const request = (path: string, bucket: FakeR2Bucket, init?: RequestInit, env?: Partial<Omit<Env, 'NOTES_BUCKET'>>) =>
  app.request(`http://worker.test${path}`, init, {NOTES_BUCKET: bucket as unknown as R2Bucket, ...env})

const env = {
  R2_PREFIX: 'books',
  ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
  RELEASES_ROOT: 'infinity-notes/releases',
  RELEASE_PUBLISH_TOKEN: 'pilot-token',
}
const auth = {'content-type': 'application/json', 'x-infinity-notes-release-token': 'pilot-token'}
const SHA = 'a'.repeat(64)
const COMMIT = 'b'.repeat(40)
const digest = async (text: string) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const sha256Json = (value: unknown) => digest(JSON.stringify(value))
const P0 = {schema_version: 1, base_prefix: 'books', layers: []}

// Acquire the lock against P0, then activate a layer for this release so the
// live pointer becomes P1. Returns the lock and both pointers.
const activated = async (bucket: FakeR2Bucket, releaseId = 'r-1') => {
  await bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify(P0))
  const active = await request('/api/releases/active', bucket, {headers: auth}, env)
  const pointer = await active.json()
  const lock = {
    schema_version: 1,
    release_id: releaseId,
    target_prefix: `infinity-notes/releases/${releaseId}/books`,
    manifest_sha256: SHA,
    pointer_before_sha256: await sha256Json(pointer),
    pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag')!,
    plan_sha256: SHA,
    source_provenance: {kind: 'walgit', slug: 'book-a', sha: COMMIT, packet_sha256: SHA},
  }
  expect((await request('/api/releases/lock/acquire', bucket, {method: 'POST', headers: auth, body: JSON.stringify(lock)}, env)).status).toBe(200)
  const P1 = {...P0, layers: [{release_id: releaseId, prefix: lock.target_prefix, manifest_sha256: SHA}]}
  const act = await request('/api/releases/activate', bucket, {method: 'POST', headers: auth, body: JSON.stringify({pointer: P1, lock})}, env)
  expect(act.status).toBe(200)
  expect(JSON.parse(bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)!)).toEqual(P1)
  return {lock, P1}
}
const rollback = (bucket: FakeR2Bucket, body: unknown, headers: Record<string, string> = auth) =>
  request('/api/releases/rollback', bucket, {method: 'POST', headers, body: JSON.stringify(body)}, env)

describe('POST /api/releases/rollback', () => {
  it('requires the release token', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    expect((await rollback(bucket, {pointer: P0, lock}, {'content-type': 'application/json'})).status).toBe(401)
  })

  it('restores the pre-release pointer under the held lock and reports the new etag', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    const response = await rollback(bucket, {pointer: P0, lock})
    expect(response.status).toBe(200)
    const body = (await response.json()) as {restored: boolean; etag: string}
    expect(body.restored).toBe(true)
    expect(typeof body.etag).toBe('string')
    expect(JSON.parse(bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)!)).toEqual(P0)
  })

  it('accepts only the pointer the lock was taken against', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    const arbitrary = {...P0, layers: [{release_id: 'r-9', prefix: 'infinity-notes/releases/r-9/books', manifest_sha256: SHA}]}
    expect((await rollback(bucket, {pointer: arbitrary, lock})).status).toBe(409)
    // Live pointer untouched.
    expect(JSON.parse(bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)!).layers).toHaveLength(1)
  })

  it('refuses when the lock is not held by this release', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    const foreign = {...lock, release_id: 'r-2', target_prefix: 'infinity-notes/releases/r-2/books'}
    expect((await rollback(bucket, {pointer: P0, lock: foreign})).status).toBe(409)
  })

  it('is idempotent once the pointer is already restored', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    expect((await rollback(bucket, {pointer: P0, lock})).status).toBe(200)
    const again = await rollback(bucket, {pointer: P0, lock})
    expect(again.status).toBe(200)
    expect(((await again.json()) as {restored: boolean}).restored).toBe(false)
  })

  it('leaves uploaded layer objects in place', async () => {
    const bucket = new FakeR2Bucket()
    const {lock} = await activated(bucket)
    await bucket.put(`${lock.target_prefix}/book-a/meta.json`, '{"id":"book-a"}')
    expect((await rollback(bucket, {pointer: P0, lock})).status).toBe(200)
    expect(bucket.objects.has(`${lock.target_prefix}/book-a/meta.json`)).toBe(true)
  })
})
