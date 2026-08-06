import {describe, expect, it} from 'vitest'
import {prefixForBook, resolveReleaseView} from './releases'
import {FakeR2Bucket} from './test/fakes'
import type {Env} from './types'

const envFor = (bucket: FakeR2Bucket, overrides: Partial<Env> = {}): Env => ({
  NOTES_BUCKET: bucket as unknown as R2Bucket,
  R2_PREFIX: 'infinity-notes/books',
  ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
  RELEASES_ROOT: 'infinity-notes/releases',
  ...overrides,
})

const pointer = (layers: unknown[] = []) => ({
  schema_version: 1,
  base_prefix: 'infinity-notes/books',
  layers,
})

describe('release layers', () => {
  it('falls back to the configured production prefix when release pointers are disabled', async () => {
    const bucket = new FakeR2Bucket()

    await expect(
      resolveReleaseView(envFor(bucket, {ACTIVE_RELEASE_POINTER_KEY: undefined})),
    ).resolves.toEqual({
      basePrefix: 'infinity-notes/books',
      layers: [],
    })
  })

  it('reads an ordered release pointer with a production base', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify(pointer([
        {
          release_id: '2026-08-05-bayes',
          prefix: 'infinity-notes/releases/2026-08-05-bayes/books',
          manifest_sha256: 'a'.repeat(64),
        },
      ])),
    )

    await expect(resolveReleaseView(envFor(bucket))).resolves.toEqual({
      basePrefix: 'infinity-notes/books',
      layers: [
        {
          releaseId: '2026-08-05-bayes',
          prefix: 'infinity-notes/releases/2026-08-05-bayes/books',
          manifestSha256: 'a'.repeat(64),
        },
      ],
    })
  })

  it('fails closed when an enabled release pointer is missing or malformed', async () => {
    const bucket = new FakeR2Bucket()
    await expect(resolveReleaseView(envFor(bucket))).rejects.toThrow(
      'active release pointer is missing or invalid',
    )

    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify(pointer([{release_id: 'bad', prefix: '../outside', manifest_sha256: 'z'}])),
    )
    await expect(resolveReleaseView(envFor(bucket))).rejects.toThrow(
      'active release pointer is missing or invalid',
    )
  })

  it('rejects duplicate release IDs and layers outside the configured release root', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify(pointer([
        {
          release_id: 'duplicate',
          prefix: 'infinity-notes/releases/one/books',
          manifest_sha256: 'a'.repeat(64),
        },
        {
          release_id: 'duplicate',
          prefix: 'infinity-notes/not-releases/two/books',
          manifest_sha256: 'b'.repeat(64),
        },
      ])),
    )

    await expect(resolveReleaseView(envFor(bucket))).rejects.toThrow(
      'active release pointer is missing or invalid',
    )
  })

  it('selects the newest layer containing a book and otherwise retains the base', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify(pointer([
        {
          release_id: 'wave-one',
          prefix: 'infinity-notes/releases/wave-one/books',
          manifest_sha256: 'a'.repeat(64),
        },
        {
          release_id: 'wave-two',
          prefix: 'infinity-notes/releases/wave-two/books',
          manifest_sha256: 'b'.repeat(64),
        },
      ])),
    )
    await bucket.put(
      'infinity-notes/releases/wave-one/books/overridden/meta.json',
      JSON.stringify({id: 'overridden'}),
    )
    await bucket.put(
      'infinity-notes/releases/wave-two/books/overridden/meta.json',
      JSON.stringify({id: 'overridden'}),
    )
    await bucket.put(
      'infinity-notes/books/base-only/meta.json',
      JSON.stringify({id: 'base-only'}),
    )

    const env = envFor(bucket)
    await expect(prefixForBook(env, 'overridden')).resolves.toBe(
      'infinity-notes/releases/wave-two/books',
    )
    await expect(prefixForBook(env, 'base-only')).resolves.toBe(
      'infinity-notes/books',
    )
  })
})
