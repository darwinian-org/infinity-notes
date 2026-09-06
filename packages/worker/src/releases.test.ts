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

describe('index-aware read path', () => {
  beforeEach(() => {
    clearRuntimeCaches()
  })

  const pointerKey = 'infinity-notes/active-release.json'

  const layer = (releaseId: string, sha: string) => ({
    release_id: releaseId,
    prefix: `infinity-notes/releases/${releaseId}/books`,
    manifest_sha256: sha.repeat(64),
  })

  const seedPointer = async (bucket: FakeR2Bucket, extra: Record<string, unknown> = {}, layers: unknown[] = []) =>
    bucket.put(pointerKey, JSON.stringify({...pointer(layers), ...extra}))

  const metaProbes = (bucket: FakeR2Bucket) =>
    bucket.getCalls.filter((key) => key.endsWith('/meta.json'))

  const perPrefixCatalogReads = (bucket: FakeR2Bucket) =>
    bucket.getCalls.filter((key) => key.endsWith('/_catalog.json'))

  const mergedArtifactReads = (bucket: FakeR2Bucket) =>
    bucket.getCalls.filter((key) => key.endsWith('/_merged_catalog.json'))

  it('routes an indexed book straight to its layer prefix without meta probes', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {
      book_index: {bayesians: 'infinity-notes/releases/wave-two/books'},
    }, [layer('wave-one', 'a'), layer('wave-two', 'b')])
    const env = envFor(bucket)

    await expect(prefixForBook(env, 'bayesians')).resolves.toBe(
      'infinity-notes/releases/wave-two/books',
    )
    expect(metaProbes(bucket)).toEqual([])
  })

  it('routes an indexed book to the base prefix without meta probes', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {
      book_index: {frozen: 'infinity-notes/books'},
    }, [layer('wave-one', 'a')])
    // A newer layer copy exists but must not be probed: the index wins.
    await bucket.put(
      'infinity-notes/releases/wave-one/books/frozen/meta.json',
      JSON.stringify({id: 'frozen'}),
    )
    const env = envFor(bucket)

    await expect(prefixForBook(env, 'frozen')).resolves.toBe('infinity-notes/books')
    expect(metaProbes(bucket)).toEqual([])
  })

  it('walks newest-first exactly as before when the pointer carries no index', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put(
      'infinity-notes/releases/wave-one/books/bayesians/meta.json',
      JSON.stringify({id: 'bayesians'}),
    )
    const env = envFor(bucket)

    await expect(prefixForBook(env, 'bayesians')).resolves.toBe(
      'infinity-notes/releases/wave-one/books',
    )
    expect(metaProbes(bucket)).toEqual([
      'infinity-notes/releases/wave-one/books/bayesians/meta.json',
    ])
  })

  it('probes every layer in parallel when the pointer carries no index, newest layer winning', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [
      layer('wave-one', 'a'),
      layer('wave-two', 'b'),
      layer('wave-three', 'c'),
    ])
    await bucket.put('infinity-notes/releases/wave-one/books/beta/meta.json', JSON.stringify({id: 'beta'}))
    await bucket.put('infinity-notes/releases/wave-three/books/beta/meta.json', JSON.stringify({id: 'beta'}))
    const env = envFor(bucket)

    await expect(prefixForBook(env, 'beta')).resolves.toBe(
      'infinity-notes/releases/wave-three/books',
    )
    expect(metaProbes(bucket)).toEqual([
      'infinity-notes/releases/wave-three/books/beta/meta.json',
      'infinity-notes/releases/wave-two/books/beta/meta.json',
      'infinity-notes/releases/wave-one/books/beta/meta.json',
    ])
  })

  it('falls back to the walk for books missing from a partial index', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {
      book_index: {alpha: 'infinity-notes/releases/wave-two/books'},
    }, [layer('wave-one', 'a'), layer('wave-two', 'b')])
    await bucket.put(
      'infinity-notes/releases/wave-one/books/beta/meta.json',
      JSON.stringify({id: 'beta'}),
    )
    const env = envFor(bucket)

    await expect(prefixForBook(env, 'alpha')).resolves.toBe(
      'infinity-notes/releases/wave-two/books',
    )
    expect(metaProbes(bucket)).toEqual([])

    await expect(prefixForBook(env, 'beta')).resolves.toBe(
      'infinity-notes/releases/wave-one/books',
    )
    expect(metaProbes(bucket)).toEqual([
      'infinity-notes/releases/wave-two/books/beta/meta.json',
      'infinity-notes/releases/wave-one/books/beta/meta.json',
    ])
  })

  it('drops a malformed book index and keeps resolving via the walk', async () => {
    const malformed: unknown[] = [
      'not-an-object',
      [{bayesians: 'infinity-notes/books'}],
      {bayesians: 42},
      {bayesians: 'infinity-notes/not-releases/ghost/books'},
      {bayesians: 'infinity-notes/releases/wave-one/books', 'INVALID_KEY': 'infinity-notes/books'},
    ]
    for (const book_index of malformed) {
      const bucket = new FakeR2Bucket()
      await seedPointer(bucket, {book_index}, [layer('wave-one', 'a')])
      await bucket.put(
        'infinity-notes/releases/wave-one/books/bayesians/meta.json',
        JSON.stringify({id: 'bayesians'}),
      )
      const env = envFor(bucket)

      const view = await resolveReleaseView(env)
      expect(view.bookIndex).toBeUndefined()
      await expect(prefixForBook(env, 'bayesians')).resolves.toBe(
        'infinity-notes/releases/wave-one/books',
      )
      expect(metaProbes(bucket)).toEqual([
        'infinity-notes/releases/wave-one/books/bayesians/meta.json',
      ])
    }
  })

  it('tolerates unknown top-level pointer fields', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {future_field: true}, [layer('wave-one', 'a')])
    const env = envFor(bucket)

    await expect(resolveReleaseView(env)).resolves.toEqual({
      basePrefix: 'infinity-notes/books',
      layers: [{
        releaseId: 'wave-one',
        prefix: 'infinity-notes/releases/wave-one/books',
        manifestSha256: 'a'.repeat(64),
      }],
    })
  })

  it('serves the newest layer merged catalog artifact without per-prefix reads', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    const artifactBooks = [
      {id: 'alpha', title: 'Alpha', authors: [], description: '', noteCount: 0},
      {id: 'bayesians', title: 'Bayesians', authors: [], description: '', noteCount: 0},
    ]
    await bucket.put(
      'infinity-notes/releases/wave-one/books/_merged_catalog.json',
      JSON.stringify({books: artifactBooks}),
    )
    // Divergent per-prefix catalogs prove the walk never runs.
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    const first = await mergedCatalog(env)
    expect(first).toEqual({books: artifactBooks})

    await expect(mergedCatalog(env)).resolves.toEqual(first)
    expect(perPrefixCatalogReads(bucket)).toEqual([])
    expect(mergedArtifactReads(bucket)).toEqual([
      'infinity-notes/releases/wave-one/books/_merged_catalog.json',
    ])
  })

  it('walks the per-prefix catalogs when the newest layer lacks the artifact', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [
        {id: 'shared', title: 'Base Shared', authors: [], description: '', noteCount: 0},
        {id: 'base-only', title: 'Base Only', authors: [], description: '', noteCount: 0},
      ],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [
        {id: 'shared', title: 'Layer Shared', authors: [], description: '', noteCount: 0},
        {id: 'layer-only', title: 'Aardvark', authors: [], description: '', noteCount: 0},
      ],
    }))
    const env = envFor(bucket)

    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [
        {id: 'layer-only', title: 'Aardvark', authors: [], description: '', noteCount: 0},
        {id: 'base-only', title: 'Base Only', authors: [], description: '', noteCount: 0},
        {id: 'shared', title: 'Layer Shared', authors: [], description: '', noteCount: 0},
      ],
    })
  })

  it('reads every prefix catalog in parallel with newest-layer precedence', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [
      layer('wave-one', 'a'),
      layer('wave-two', 'b'),
      layer('wave-three', 'c'),
    ])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [
        {id: 'shared', title: 'Base Shared', authors: [], description: '', noteCount: 0},
        {id: 'base-only', title: 'Base Only', authors: [], description: '', noteCount: 0},
      ],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [{id: 'shared', title: 'Wave One Shared', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-two/books/_catalog.json', JSON.stringify({
      books: [{id: 'wave-two-only', title: 'Wave Two Only', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-three/books/_catalog.json', JSON.stringify({
      books: [{id: 'shared', title: 'Wave Three Shared', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [
        {id: 'base-only', title: 'Base Only', authors: [], description: '', noteCount: 0},
        {id: 'shared', title: 'Wave Three Shared', authors: [], description: '', noteCount: 0},
        {id: 'wave-two-only', title: 'Wave Two Only', authors: [], description: '', noteCount: 0},
      ],
    })
    expect(perPrefixCatalogReads(bucket)).toEqual([
      'infinity-notes/books/_catalog.json',
      'infinity-notes/releases/wave-one/books/_catalog.json',
      'infinity-notes/releases/wave-two/books/_catalog.json',
      'infinity-notes/releases/wave-three/books/_catalog.json',
    ])
  })

  it('still rejects a missing non-base layer catalog when walking in parallel', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a'), layer('wave-two', 'b')])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-two/books/_catalog.json', JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    await expect(mergedCatalog(env)).rejects.toThrow('active release catalog is missing')
  })

  it('serves a cold reader from the etag-keyed walk cache without re-walking', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)

    const first = await mergedCatalog(env)
    expect(bucket.objects.has('infinity-notes/cache/merged-catalog.json')).toBe(true)

    // A fresh isolate (memo dropped) must not pay the per-prefix walk again.
    clearRuntimeCaches()
    await expect(mergedCatalog(env)).resolves.toEqual(first)
    expect(perPrefixCatalogReads(bucket)).toEqual([
      'infinity-notes/books/_catalog.json',
      'infinity-notes/releases/wave-one/books/_catalog.json',
    ])
  })

  it('invalidates the walk cache when the pointer etag moves', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = envFor(bucket)
    await mergedCatalog(env)

    // Re-putting the pointer yields a new etag, as an activation would.
    await seedPointer(bucket, {}, [layer('wave-one', 'a'), layer('wave-two', 'b')])
    await bucket.put('infinity-notes/releases/wave-two/books/_catalog.json', JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    clearRuntimeCaches()

    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [
        {id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0},
        {id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0},
      ],
    })
  })

  it('ignores a malformed walk cache and rebuilds from the walk', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put('infinity-notes/books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/releases/wave-one/books/_catalog.json', JSON.stringify({
      books: [],
    }))
    await bucket.put('infinity-notes/cache/merged-catalog.json', 'not-json{')
    const env = envFor(bucket)

    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    })
  })

  it('rejects a malformed merged catalog artifact on the newest layer', async () => {
    const bucket = new FakeR2Bucket()
    await seedPointer(bucket, {}, [layer('wave-one', 'a')])
    await bucket.put(
      'infinity-notes/releases/wave-one/books/_merged_catalog.json',
      JSON.stringify({books: {}}),
    )
    const env = envFor(bucket)

    await expect(mergedCatalog(env)).rejects.toThrow('active release catalog is invalid')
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

  // Counts every *_catalog.json read, including the _merged_catalog.json artifact.
  const catalogLikeReads = (bucket: FakeR2Bucket) =>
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
    const reads = catalogLikeReads(bucket)

    await expect(mergedCatalog(env)).resolves.toEqual(first)
    expect(catalogLikeReads(bucket)).toBe(reads)

    vi.setSystemTime(Date.now() + 61_000)
    await seedPointer(bucket, [])
    await expect(mergedCatalog(env)).resolves.toEqual({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    })
    expect(catalogLikeReads(bucket)).toBeGreaterThan(reads)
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
    const catalogs = catalogLikeReads(bucket)

    clearRuntimeCaches()
    await resolveReleaseView(env)
    await mergedCatalog(env)

    expect(pointerReads(bucket)).toBe(pointers + 1)
    // The newest-layer artifact probe runs, then the etag-keyed walk cache
    // answers without any per-prefix read.
    expect(catalogLikeReads(bucket)).toBe(catalogs + 1)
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
