// ABOUTME: Contract tests for immutable release-record storage helpers.
// ABOUTME: Covers no-clobber persistence, binary-safe target verification, and lock reads.
import {describe, expect, it} from 'vitest'

import {
  computeTargetInventorySha256,
  persistReleaseRecord,
  readActiveLock,
  releaseLockKey,
  releaseRecordKey,
} from './release-records'
import {FakeR2Bucket} from './test/fakes'
import {Env} from './types'

const envWith = (bucket: FakeR2Bucket): Env =>
  ({
    NOTES_BUCKET: bucket as unknown as R2Bucket,
    RELEASES_ROOT: 'infinity-notes/releases',
    ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
    RELEASE_PUBLISH_TOKEN: 'test-token',
  }) as unknown as Env

describe('persistReleaseRecord', () => {
  it('writes a record that does not yet exist', async () => {
    const bucket = new FakeR2Bucket()
    const env = envWith(bucket)
    expect(await persistReleaseRecord(env, 'r-1', 'release/plan', '{"a":1}')).toBe(true)
    expect(bucket.objects.get(releaseRecordKey('infinity-notes/releases', 'r-1', 'release/plan')))
      .toBe('{"a":1}')
  })

  it('refuses to clobber an existing record and leaves the original bytes intact', async () => {
    const bucket = new FakeR2Bucket()
    const env = envWith(bucket)
    await persistReleaseRecord(env, 'r-1', 'release/plan', '{"original":true}')
    expect(await persistReleaseRecord(env, 'r-1', 'release/plan', '{"clobbered":true}')).toBe(false)
    expect(bucket.objects.get(releaseRecordKey('infinity-notes/releases', 'r-1', 'release/plan')))
      .toBe('{"original":true}')
  })

  // A writer that commits after this call decided to write must still win: the
  // record is immutable, so the write itself has to carry the no-clobber
  // condition rather than relying on an earlier existence check.
  it('loses to a writer that commits first instead of overwriting it', async () => {
    const bucket = new FakeR2Bucket()
    const key = releaseRecordKey('infinity-notes/releases', 'r-1', 'release/plan')
    let raced = false
    const racing = Object.create(bucket) as FakeR2Bucket & {
      put: FakeR2Bucket['put']
    }
    racing.put = async (k, value, options) => {
      if (!raced) {
        raced = true
        // The competing writer commits before this write is applied.
        await bucket.put(key, '{"winner":"concurrent"}')
      }
      return bucket.put(k, value, options)
    }
    const env = envWith(racing)
    const created = await persistReleaseRecord(env, 'r-1', 'release/plan', '{"winner":"loser"}')
    expect(created).toBe(false)
    expect(bucket.objects.get(key)).toBe('{"winner":"concurrent"}')
  })
})

describe('computeTargetInventorySha256', () => {
  it('hashes stored objects deterministically', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/a.json', '{"a":1}')
    await bucket.put('books/b.json', '{"b":2}')
    const env = envWith(bucket)
    const first = await computeTargetInventorySha256(env, ['books/a.json', 'books/b.json'])
    const second = await computeTargetInventorySha256(env, ['books/b.json', 'books/a.json'])
    expect(first).toBe(second)
    expect(first).toMatch(/^[0-9a-f]{64}$/)
  })

  it('throws when a listed object is missing', async () => {
    const env = envWith(new FakeR2Bucket())
    await expect(computeTargetInventorySha256(env, ['books/missing.json'])).rejects.toThrow(
      /missing object/,
    )
  })

  // Cover images and other binary assets are not valid UTF-8. Decoding them to
  // text collapses distinct byte sequences onto the same replacement
  // characters, so two different assets would verify as identical.
  it('distinguishes binary assets whose bytes differ but whose text decoding does not', async () => {
    // 0xff and 0xfe are both invalid UTF-8 lead bytes and decode to the same
    // replacement character, so these two assets are byte-distinct but
    // text-identical. Hashing decoded text would collide them.
    const left = new Uint8Array([0xff, 0x41])
    const right = new Uint8Array([0xfe, 0x41])
    expect(new TextDecoder().decode(left)).toBe(new TextDecoder().decode(right))

    const bucket = new FakeR2Bucket()
    await bucket.put('books/cover.png', left)
    const first = await computeTargetInventorySha256(envWith(bucket), ['books/cover.png'])

    const other = new FakeR2Bucket()
    await other.put('books/cover.png', right)
    const second = await computeTargetInventorySha256(envWith(other), ['books/cover.png'])

    expect(first).not.toBe(second)
  })

  it('hashes the exact bytes of a binary asset', async () => {
    const bucket = new FakeR2Bucket()
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff])
    await bucket.put('books/cover.png', bytes)
    const {createHash} = await import('node:crypto')
    const expectedInner = createHash('sha256').update(Buffer.from(bytes)).digest('hex')
    const expected = createHash('sha256')
      .update('books/cover.png')
      .update('\0')
      .update(expectedInner)
      .update('\0')
      .digest('hex')
    expect(await computeTargetInventorySha256(envWith(bucket), ['books/cover.png'])).toBe(expected)
  })
})

describe('readActiveLock', () => {
  it('reads the lock store rather than the content pointer', async () => {
    const bucket = new FakeR2Bucket()
    const env = envWith(bucket)
    await bucket.put(env.ACTIVE_RELEASE_POINTER_KEY!, JSON.stringify({base_prefix: 'x', layers: []}))
    await bucket.put(releaseLockKey(env)!, JSON.stringify({state: 'held', release_id: 'r-1'}))
    expect(await readActiveLock(env)).toMatchObject({state: 'held', release_id: 'r-1'})
  })

  it('resolves null when no lock record exists', async () => {
    expect(await readActiveLock(envWith(new FakeR2Bucket()))).toBeNull()
  })
})
