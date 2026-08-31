import {beforeEach, afterEach, describe, expect, it, vi} from 'vitest'
import {clearRuntimeCaches, mergedCatalog, prefixForBook, resolveReleaseView} from './releases'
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
  beforeEach(() => {
    clearRuntimeCaches()
  })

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

describe('runtime memoization', () => {
  beforeEach(() => {
    clearRuntimeCaches()
    vi.useFakeTimers({toFake: ['Date']})
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const pointerKey = 'infinity-notes/active-release.json'

  const seedPointer = async (bucket: FakeR2Bucket, layers: unknown[] = []) =>
    bucket.put(pointerKey, JSON.stringify(pointer(layers)))

  const pointerReads = (bucket: FakeR2Bucket) =>
    bucket.getCalls.filter((key) => key === pointerKey).length

  const catalogReads = (bucket: FakeR2Bucket) =>
    bucket.getCalls.filter((key) => key.endsWith('_catalog.json')).length

  it('serves a repeat view from the memo without re-reading the pointer', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket)
    const env = envFor(bucket)

    const first = await resolveReleaseView(env)
    const second = await resolveReleaseView(env)

    expect(pointerReads(bucket)).toBe(1)
    expect(second).toEqual(first)
  })

  it('re-reads the pointer once the memo TTL expires', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket)
    const env = envFor(bucket)

    await resolveReleaseView(env)
    await resolveReleaseView(env)
    expect(pointerReads(bucket)).toBe(1)

    vi.setSystemTime(Date.now() + 61_000)
    await resolveReleaseView(env)
    expect(pointerReads(bucket)).toBe(2)
  })

  it('memoizes the merged catalog per pointer etag and re-walks after republication', async () => {
    const bucket = new FakeR2Bucket()
    const layerPrefix = 'infinity-notes/releases/wave-one/books'
    await bucket.put(pointerKey, JSON.stringify(pointer([
      {
        release_id: 'wave-one',
        prefix: layerPrefix,
        manifest_sha256: 'a'.repeat(64),
      },
    ])))
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put(`${layerPrefix}/_catalog.json`, JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    const first = await mergedCatalog(env)
    const reads = catalogReads(bucket)

    await expect(mergedCatalog(env)).resolves.toEqual(first)
    expect(catalogReads(bucket)).toBe(reads)

    vi.setSystemTime(Date.now() + 61_000)
    await seedPointer(bucket, [])
    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    })
    expect(catalogReads(bucket)).toBeGreaterThan(reads)
  })

  it('re-walks the catalog when an out-of-band pointer write lands between memo expirations', async () => {
    const bucket = new FakeR2Bucket()
    const layerPrefix = 'infinity-notes/releases/wave-one/books'
    await seedPointer(bucket, [
      {
        release_id: 'wave-one',
        prefix: layerPrefix,
        manifest_sha256: 'a'.repeat(64),
      },
    ])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put(`${layerPrefix}/_catalog.json`, JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    await mergedCatalog(env)
    vi.setSystemTime(Date.now() + 61_000)
    await resolveReleaseView(env)
    vi.setSystemTime(Date.now() + 30_000)
    await mergedCatalog(env)

    // The pointer memo is now expired while the catalog memo is still fresh.
    vi.setSystemTime(Date.now() + 30_000)
    await seedPointer(bucket, [])
    const books = (await mergedCatalog(env)).books
    expect(books.map((book) => book.id)).toEqual(['base-book'])
  })

  it('clearRuntimeCaches empties the pointer and catalog memos', async () => {
    const bucket = new FakeR2Bucket()
    const layerPrefix = 'infinity-notes/releases/wave-one/books'
    await seedPointer(bucket, [
      {
        release_id: 'wave-one',
        prefix: layerPrefix,
        manifest_sha256: 'a'.repeat(64),
      },
    ])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put(`${layerPrefix}/_catalog.json`, JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    await resolveReleaseView(env)
    await mergedCatalog(env)
    const pointers = pointerReads(bucket)
    const catalogs = catalogReads(bucket)

    clearRuntimeCaches()
    await resolveReleaseView(env)
    await mergedCatalog(env)

    expect(pointerReads(bucket)).toBe(pointers + 1)
    expect(catalogReads(bucket)).toBe(catalogs + 2)
  })

  it('resolves pointer-less envs without consulting the memo', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket)
    await resolveReleaseView(envFor(bucket))

    const base = envFor(bucket, {ACTIVE_RELEASE_POINTER_KEY: undefined})
    await expect(resolveReleaseView(base)).resolves.toEqual({
      basePrefix: 'infinity-notes/books',
      layers: [],
    })
    await expect(resolveReleaseView({...base, R2_PREFIX: 'staging'})).resolves.toEqual({
      basePrefix: 'staging',
      layers: [],
    })
  })
})
