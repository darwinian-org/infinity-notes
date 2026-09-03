// ABOUTME: Route tests for immutable release-record persistence through the Worker (I352 T4).
// ABOUTME: Covers lock-bound conditional writes, idempotent vs conflicting retries, pre-chain backfill, verbatim reads, and auth.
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
type RecordReply = {created: boolean; record_sha256: string}
const reply = async (response: Response) => (await response.json()) as RecordReply

// Replicates the proven lock fixture: seed the pointer, read it with its
// etag, and acquire the lock for one release id.
const holdLock = async (bucket: FakeR2Bucket, releaseId: string) => {
  if (!bucket.objects.has(env.ACTIVE_RELEASE_POINTER_KEY)) {
    await bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: 'books', layers: []}))
  }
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
  const acquired = await request('/api/releases/lock/acquire', bucket, {method: 'POST', headers: auth, body: JSON.stringify(lock)}, env)
  expect(acquired.status).toBe(200)
  return lock
}

const planRecord = (releaseId: string, extra: Record<string, unknown> = {}) => ({
  schema_version: 1,
  kind: 'release/plan',
  release_id: releaseId,
  recorded_at: '2026-09-03T00:00:00.000Z',
  predecessor_sha256s: [],
  plan_sha256: SHA,
  book_id: 'book-a',
  entries: [],
  release_identity_sha256: SHA,
  packet_sha256: SHA,
  walgit_sha: COMMIT,
  source_provenance: {kind: 'walgit', slug: 'book-a', sha: COMMIT, packet_sha256: SHA},
  evidence_sha256s: {rights_grants: SHA, source_manifest: SHA, source_unit_map: SHA, coverage_ledger: SHA, handoff_record: SHA},
  validator_commit: COMMIT,
  frontend_commit: COMMIT,
  target_prefix: `infinity-notes/releases/${releaseId}/books`,
  pointer_before_sha256: SHA,
  manifest_sha256: SHA,
  pointer_before_etag: 'etag-before',
  ...extra,
})

const preChainRecord = (releaseId: string) => ({
  schema_version: 1,
  kind: 'release/pre-chain',
  release_id: releaseId,
  recorded_at: '2026-09-03T00:00:00.000Z',
  predecessor_sha256s: [],
  layer_prefix: `infinity-notes/releases/${releaseId}/books`,
  manifest_sha256: SHA,
  evidence_scope: 'pointer-layer',
  recorded_from_pointer_sha256: SHA,
})

const post = (bucket: FakeR2Bucket, record: unknown, query = '') =>
  request(`/api/releases/record${query}`, bucket, {method: 'POST', headers: auth, body: JSON.stringify({record})}, env)
const recordKey = (releaseId: string, kind: string) => `infinity-notes/releases/_private/releases/${releaseId}/${kind}.json`

describe('POST /api/releases/record', () => {
  it('requires the release token', async () => {
    const bucket = new FakeR2Bucket()
    const response = await request('/api/releases/record', bucket, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({record: planRecord('r-1')})}, env)
    expect(response.status).toBe(401)
  })

  it('writes a valid record for the release holding the lock, at a server-derived key, byte for byte', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'r-1')
    const record = planRecord('r-1')
    const response = await post(bucket, record)
    expect(response.status).toBe(200)
    const body = await response.json()
    const stored = bucket.objects.get(recordKey('r-1', 'release/plan'))!
    expect(JSON.parse(stored)).toEqual(record)
    expect(body).toEqual({created: true, record_sha256: await digest(stored)})
  })

  it('treats an identical retry as idempotent and a conflicting retry as a conflict', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'r-1')
    const first = await post(bucket, planRecord('r-1'))
    const again = await post(bucket, planRecord('r-1'))
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({created: false, record_sha256: (await reply(first)).record_sha256})
    const conflict = await post(bucket, planRecord('r-1', {plan_sha256: 'c'.repeat(64)}))
    expect(conflict.status).toBe(409)
    expect(JSON.parse(bucket.objects.get(recordKey('r-1', 'release/plan'))!).plan_sha256).toBe(SHA)
  })

  it('refuses a record for a release that does not hold the lock', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'r-1')
    const response = await post(bucket, planRecord('r-2'))
    expect(response.status).toBe(409)
    expect(bucket.objects.has(recordKey('r-2', 'release/plan'))).toBe(false)
  })

  it('rejects a record the shared contract does not accept', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'r-1')
    const {release_identity_sha256: _drop, ...invalid} = planRecord('r-1')
    const response = await post(bucket, invalid)
    expect(response.status).toBe(400)
    expect(bucket.objects.has(recordKey('r-1', 'release/plan'))).toBe(false)
  })

  it('yields exactly one winner when two conflicting writers race', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'r-1')
    const [a, b] = await Promise.all([post(bucket, planRecord('r-1')), post(bucket, planRecord('r-1', {plan_sha256: 'c'.repeat(64)}))])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    const winner = a.status === 200 ? a : b
    expect((await reply(winner)).created).toBe(true)
  })
})

describe('pre-chain backfill', () => {
  it('requires the backfill flag for pre-chain records', async () => {
    const bucket = new FakeR2Bucket()
    expect((await post(bucket, preChainRecord('old-1'))).status).toBe(400)
  })

  it('writes a pre-chain record without a lock, idempotently', async () => {
    const bucket = new FakeR2Bucket()
    const first = await post(bucket, preChainRecord('old-1'), '?backfill=1')
    expect(first.status).toBe(200)
    expect((await reply(first)).created).toBe(true)
    const again = await post(bucket, preChainRecord('old-1'), '?backfill=1')
    expect(again.status).toBe(200)
    expect((await reply(again)).created).toBe(false)
  })

  it('refuses to backfill a release that already has any record', async () => {
    const bucket = new FakeR2Bucket()
    await holdLock(bucket, 'old-1')
    await post(bucket, planRecord('old-1'))
    const response = await post(bucket, preChainRecord('old-1'), '?backfill=1')
    expect(response.status).toBe(409)
    expect(bucket.objects.has(recordKey('old-1', 'release/pre-chain'))).toBe(false)
  })
})

describe('GET /api/releases/record/:releaseId/:namespace/:name', () => {
  it('requires the token, 404s when absent, and returns the stored bytes verbatim with their digest', async () => {
    const bucket = new FakeR2Bucket()
    expect((await request('/api/releases/record/r-1/release/plan', bucket, {}, env)).status).toBe(401)
    expect((await request('/api/releases/record/r-1/release/plan', bucket, {headers: auth}, env)).status).toBe(404)
    await holdLock(bucket, 'r-1')
    await post(bucket, planRecord('r-1'))
    const stored = bucket.objects.get(recordKey('r-1', 'release/plan'))!
    const response = await request('/api/releases/record/r-1/release/plan', bucket, {headers: auth}, env)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe(stored)
    expect(response.headers.get('x-record-sha256')).toBe(await digest(stored))
  })
})
