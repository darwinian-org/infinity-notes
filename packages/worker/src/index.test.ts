import app from './index'
import {loadSearchIndex, searchIndex} from '@infinity-notes/note-processor'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {clearRuntimeCaches, parseReleasePointer} from './releases'
import {FakeR2Bucket, seedBook} from './test/fakes'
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

const sha256Json = async (value: unknown): Promise<string> => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(value)),
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

const acquireReleaseLock = async (
  bucket: FakeR2Bucket,
  env: Partial<Omit<Env, 'NOTES_BUCKET'>>,
  releaseId: string,
  targetPrefix: string,
) => {
  const active = await request('/api/releases/active', bucket, {
    headers: {'x-infinity-notes-release-token': 'pilot-token'},
  }, env)
  expect(active.status).toBe(200)
  const pointer = await active.json()
  // The lock binds the plan-time pointer with the evolving book_index field
  // projected out, mirroring the activation-side reconstruction.
  const {book_index: _evolving, ...stable} = pointer as Record<string, unknown>
  const lock = {
    schema_version: 1,
    release_id: releaseId,
    target_prefix: targetPrefix,
    manifest_sha256: 'a'.repeat(64),
    pointer_before_sha256: await sha256Json(stable),
    pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag')!,
    plan_sha256: 'b'.repeat(64),
    source_provenance: {
      kind: 'walgit',
      slug: 'fixture',
      sha: 'c'.repeat(40),
      packet_sha256: 'd'.repeat(64),
    },
  }
  const acquired = await request('/api/releases/lock/acquire', bucket, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-infinity-notes-release-token': 'pilot-token',
    },
    body: JSON.stringify(lock),
  }, env)
  expect(acquired.status).toBe(200)
  return lock
}

describe('worker API', () => {
  beforeEach(() => {
    clearRuntimeCaches()
  })

  it('should report whether chat is configured', async () => {
    const bucket = new FakeR2Bucket()

    const ready = await request('/api/health', bucket, undefined, {CHAT_API_KEY: 'key'})
    const unconfigured = await request('/api/health', bucket)

    expect(ready.status).toBe(200)
    await expect(ready.json()).resolves.toMatchObject({status: 'ok', chat: 'ready'})
    await expect(unconfigured.json()).resolves.toMatchObject({
      status: 'ok',
      chat: 'unconfigured',
    })
  })

  it('should rebuild a book into previews, hydrated notes, metadata, and catalog', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await bucket.put(
      'books/hofstadter/meta.json',
      JSON.stringify({
        id: 'hofstadter',
        title: 'Surfaces and Essences',
        authors: ['Douglas Hofstadter', 'Emmanuel Sander'],
        description: 'Analogy as the fuel and fire of thinking',
        coverImage: 'assets/cover.jpg',
      }),
    )

    const response = await request('/api/books/hofstadter/rebuild', bucket, {
      method: 'POST',
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      noteCount: 3,
    })

    const previews = JSON.parse(bucket.objects.get('books/hofstadter/_previews.json')!)
    expect(previews).toEqual([
      expect.objectContaining({path: 'Welcome'}),
      expect.objectContaining({path: 'concepts/Zeugma', type: 'concept'}),
      expect.objectContaining({path: 'threads/Root Thread', type: 'thread'}),
    ])
    expect(previews[0]).not.toHaveProperty('markdown')

    const note = JSON.parse(bucket.objects.get('books/hofstadter/_notes/concepts/Zeugma.json')!)
    expect(note.linkedFromNotes).toEqual([
      expect.objectContaining({path: 'threads/Root Thread'}),
    ])

    const meta = JSON.parse(bucket.objects.get('books/hofstadter/meta.json')!)
    expect(meta.noteCount).toBe(3)
    expect(meta.coverImage).toBe('assets/cover.jpg')

    const catalog = JSON.parse(bucket.objects.get('books/_catalog.json')!)
    expect(catalog.books).toEqual([
      expect.objectContaining({
        id: 'hofstadter',
        noteCount: 3,
        coverImage: 'assets/cover.jpg',
      }),
    ])

    const searchIndexJson = bucket.objects.get('books/hofstadter/_search_index.json')
    expect(searchIndexJson).toBeDefined()
    const searchHits = searchIndex(loadSearchIndex(searchIndexJson!), 'zeugma')
    expect(searchHits[0]).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
  })

  it('should reject a cover image outside the book assets directory', async () => {
    const unsafeCoverImages = [
      '../cover.jpg',
      'assets/../cover.jpg',
      'https://example.com/cover.jpg',
      'assets/%2e%2e/cover.jpg',
      'assets/cover%2Falternate.jpg',
      'assets/cover%5Calternate.jpg',
      'assets/cover%',
    ]

    for (const coverImage of unsafeCoverImages) {
      const bucket = new FakeR2Bucket()
      await seedBook(bucket)
      await bucket.put(
        'books/hofstadter/meta.json',
        JSON.stringify({
          id: 'hofstadter',
          title: 'Surfaces and Essences',
          authors: [],
          description: 'Test',
          coverImage,
        }),
      )

      const response = await request('/api/books/hofstadter/rebuild', bucket, {
        method: 'POST',
      })

      expect(response.status, coverImage).toBe(400)
      await expect(response.json()).resolves.toEqual({
        error: {message: 'invalid cover image'},
      })
    }
  })

  it('should remove a previously cataloged cover after a rejected metadata update', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await bucket.put(
      'books/hofstadter/meta.json',
      JSON.stringify({
        id: 'hofstadter',
        title: 'Surfaces and Essences',
        authors: [],
        description: 'Test',
        coverImage: 'assets/cover.jpg',
      }),
    )
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    await bucket.put(
      'books/hofstadter/meta.json',
      JSON.stringify({
        id: 'hofstadter',
        title: 'Surfaces and Essences',
        authors: [],
        description: 'Test',
        coverImage: 'assets/%2e%2e/cover.jpg',
      }),
    )
    const rejected = await request('/api/books/hofstadter/rebuild', bucket, {
      method: 'POST',
    })

    expect(rejected.status).toBe(400)
    await expect((await request('/api/books', bucket)).json()).resolves.toEqual({
      books: [],
    })
  })

  it('reports deterministic link and asset diagnostics without blocking rebuild writes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'books/diagnostics/meta.json',
      JSON.stringify({
        id: 'diagnostics',
        title: 'Diagnostics',
        authors: [],
        description: '',
      }),
    )
    await bucket.put(
      'books/diagnostics/notes/Welcome.md',
      '# Welcome\n\n[[Missing]] [[Same]]\n\n![Existing](assets/existing.png) ![Missing image](assets/missing.png) ![](assets/no-alt.png)',
    )
    await bucket.put('books/diagnostics/notes/a/Same.md', '# Same A')
    await bucket.put('books/diagnostics/notes/b/Same.md', '# Same B')
    await bucket.put('books/diagnostics/assets/existing.png', 'image')

    const response = await request('/api/books/diagnostics/rebuild', bucket, {
      method: 'POST',
    })
    const result = await response.json<{
      diagnosticCount: number
      diagnostics: Array<{code: string; notePath: string}>
    }>()

    expect(response.status).toBe(200)
    expect(result.diagnosticCount).toBe(result.diagnostics.length)
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'markdown/wiki-unresolved',
        notePath: 'Welcome',
      }),
      expect.objectContaining({
        code: 'markdown/wiki-ambiguous',
        notePath: 'Welcome',
      }),
      expect.objectContaining({
        code: 'markdown/image-missing-asset',
        notePath: 'Welcome',
      }),
      expect.objectContaining({
        code: 'markdown/image-empty-alt',
        notePath: 'Welcome',
      }),
      expect.objectContaining({
        code: 'markdown/image-missing-asset',
        notePath: 'Welcome',
      }),
    ])
    expect(bucket.objects.has('books/diagnostics/_previews.json')).toBe(true)
    expect(bucket.objects.has('books/diagnostics/_search_index.json')).toBe(true)
  })

  it('should serve catalog, previews, concepts, and individual hydrated notes', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    await expect((await request('/api/books', bucket)).json()).resolves.toMatchObject({
      books: [expect.objectContaining({id: 'hofstadter'})],
    })
    await expect((await request('/api/books/hofstadter/previews', bucket)).json()).resolves.toHaveLength(3)
    await expect((await request('/api/books/hofstadter/concepts', bucket)).json()).resolves.toEqual([
      expect.objectContaining({path: 'concepts/Zeugma', type: 'concept'}),
    ])

    const noteResponse = await request(
      '/api/books/hofstadter/note/concepts%2FZeugma',
      bucket,
    )
    expect(noteResponse.status).toBe(200)
    await expect(noteResponse.json()).resolves.toMatchObject({
      path: 'concepts/Zeugma',
      type: 'concept',
    })
  })

  it('should resolve short note names through previews before reading hydrated notes', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    const conceptResponse = await request('/api/books/hofstadter/note/Zeugma', bucket)
    expect(conceptResponse.status).toBe(200)
    await expect(conceptResponse.json()).resolves.toMatchObject({
      path: 'concepts/Zeugma',
      type: 'concept',
    })

    const threadResponse = await request(
      '/api/books/hofstadter/note/Root%20Thread',
      bucket,
    )
    expect(threadResponse.status).toBe(200)
    await expect(threadResponse.json()).resolves.toMatchObject({
      path: 'threads/Root Thread',
      type: 'thread',
    })
  })

  it('should return 404 for missing notes', async () => {
    const bucket = new FakeR2Bucket()

    const response = await request('/api/books/hofstadter/note/Missing', bucket)

    expect(response.status).toBe(404)
  })

  it('should prevent client caching of content that can change with the active release', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('_catalog.json', JSON.stringify({books: []}))
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    const response = await request('/api/books', bucket, {
      headers: {Origin: 'https://example.com'},
    })

    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('access-control-allow-origin')).toBe('https://example.com')

    const previews = await request('/api/books/hofstadter/previews', bucket)
    expect(previews.headers.get('cache-control')).toBe('no-store')
  })

  it('versions pointer-bearing JSON content on the pointer etag with 304 revalidation', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
    }
    const pointerEtag = `"${(await bucket.get('infinity-notes/active-release.json'))!.etag}"`

    for (const path of [
      '/api/books',
      '/api/books/hofstadter/previews',
      '/api/books/hofstadter/concepts',
      '/api/books/hofstadter/note/concepts%2FZeugma',
    ]) {
      const response = await request(path, bucket, undefined, env)
      expect(response.status, path).toBe(200)
      expect(response.headers.get('cache-control'), path).toBe(
        'public, max-age=60, stale-while-revalidate=600',
      )
      expect(response.headers.get('etag'), path).toBe(pointerEtag)

      const revalidated = await request(path, bucket, {
        headers: {'If-None-Match': pointerEtag},
      }, env)
      expect(revalidated.status, path).toBe(304)
      expect(revalidated.headers.get('cache-control'), path).toBe(
        'public, max-age=60, stale-while-revalidate=600',
      )
      expect(revalidated.headers.get('etag'), path).toBe(pointerEtag)
      await expect(revalidated.text(), path).resolves.toBe('')
    }
  })

  it('re-tags the etag and answers 200 to a stale client after pointer rotation', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
    }
    const staleEtag = (await request('/api/books', bucket, undefined, env)).headers.get('etag')
    expect(staleEtag).toMatch(/^".+"$/)

    const releasePrefix = 'infinity-notes/releases/2026-08-30-rotation/books'
    await bucket.put(`${releasePrefix}/_catalog.json`, JSON.stringify({
      books: [{id: 'rotated-book', title: 'Rotated Book', authors: [], description: '', noteCount: 0}],
    }))
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [{
        release_id: '2026-08-30-rotation',
        prefix: releasePrefix,
        manifest_sha256: 'a'.repeat(64),
      }],
    }))
    // The rotation becomes visible the way activation provides for: the
    // isolate re-reads the pointer (activation clears these memos; the TTL
    // bounds any out-of-band pointer write).
    clearRuntimeCaches()

    const rotated = await request('/api/books', bucket, {
      headers: {'If-None-Match': staleEtag!},
    }, env)
    expect(rotated.status).toBe(200)
    await expect(rotated.json()).resolves.toMatchObject({
      books: expect.arrayContaining([
        expect.objectContaining({id: 'hofstadter'}),
        expect.objectContaining({id: 'rotated-book'}),
      ]),
    })
    const rotatedEtag = `"${(await bucket.get('infinity-notes/active-release.json'))!.etag}"`
    expect(rotated.headers.get('etag')).not.toBe(staleEtag)
    expect(rotated.headers.get('etag')).toBe(rotatedEtag)
  })

  it('keeps JSON 404s uncacheable when a release pointer is active', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
    }

    const unknownBook = await request('/api/books/unknown-book/previews', bucket, undefined, env)
    expect(unknownBook.status).toBe(404)
    expect(unknownBook.headers.get('cache-control')).toBe('no-store')

    const unknownNote = await request('/api/books/hofstadter/note/Missing', bucket, undefined, env)
    expect(unknownNote.status).toBe(404)
    expect(unknownNote.headers.get('cache-control')).toBe('no-store')
  })

  it('serves pointer-less content uncached without ETags or conditional 304s', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    for (const path of [
      '/api/books',
      '/api/books/hofstadter/previews',
      '/api/books/hofstadter/concepts',
      '/api/books/hofstadter/note/concepts%2FZeugma',
    ]) {
      const response = await request(path, bucket, {
        headers: {'If-None-Match': '"fake-1"'},
      })
      expect(response.status, path).toBe(200)
      expect(response.headers.get('cache-control'), path).toBe('no-store')
      expect(response.headers.get('etag'), path).toBeNull()
    }
  })

  it('should allow exact and wildcard-subdomain origins when ALLOWED_ORIGINS is set', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/_catalog.json', JSON.stringify({books: []}))
    const env = {ALLOWED_ORIGINS: 'https://ohmybeliefs.com,*.infinity-notes-96c.pages.dev'}

    const exact = await request('/api/books', bucket, {
      headers: {Origin: 'https://ohmybeliefs.com'},
    }, env)
    const preview = await request('/api/books', bucket, {
      headers: {Origin: 'https://209410cd.infinity-notes-96c.pages.dev'},
    }, env)
    const denied = await request('/api/books', bucket, {
      headers: {Origin: 'https://evil.example.com'},
    }, env)

    expect(exact.headers.get('access-control-allow-origin')).toBe('https://ohmybeliefs.com')
    expect(preview.headers.get('access-control-allow-origin')).toBe(
      'https://209410cd.infinity-notes-96c.pages.dev',
    )
    expect(denied.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('should allow the Tauri app WebView origins the iOS shell serves from', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/_catalog.json', JSON.stringify({books: []}))
    const env = {
      ALLOWED_ORIGINS:
        'https://ohmybeliefs.com,tauri://localhost,https://tauri.localhost',
    }

    for (const origin of ['tauri://localhost', 'https://tauri.localhost']) {
      const response = await request('/api/books', bucket, {
        headers: {Origin: origin},
      }, env)
      expect(response.headers.get('access-control-allow-origin')).toBe(origin)
    }
  })

  it('should use R2_PREFIX for all rebuild and read operations', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'staging/books/hofstadter/meta.json',
      JSON.stringify({
        id: 'hofstadter',
        title: 'Surfaces and Essences',
        authors: [],
        description: 'Test',
      }),
    )
    await bucket.put('staging/books/hofstadter/notes/Welcome.md', '# Welcome')

    const response = await request('/api/books/hofstadter/rebuild', bucket, {
      method: 'POST',
    }, {R2_PREFIX: 'staging/books'})

    expect(response.status).toBe(200)
    expect(bucket.objects.has('staging/books/hofstadter/_previews.json')).toBe(true)
    expect(bucket.objects.has('staging/books/hofstadter/_notes/Welcome.json')).toBe(true)
    expect(bucket.objects.has('staging/books/_catalog.json')).toBe(true)

    const catalog = await request('/api/books', bucket, undefined, {
      R2_PREFIX: 'staging/books',
    })
    expect(catalog.status).toBe(200)
    await expect(catalog.json()).resolves.toMatchObject({
      books: [expect.objectContaining({id: 'hofstadter', noteCount: 1})],
    })
  })

  it('should isolate two Workers using different prefixes in the same bucket', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'staging/hofstadter/meta.json',
      JSON.stringify({id: 'hofstadter', title: 'Staging', authors: [], description: ''}),
    )
    await bucket.put('staging/hofstadter/notes/Welcome.md', '# Staging')
    await bucket.put(
      'prod/hofstadter/meta.json',
      JSON.stringify({id: 'hofstadter', title: 'Production', authors: [], description: ''}),
    )
    await bucket.put('prod/hofstadter/notes/Welcome.md', '# Production')

    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'}, {
      R2_PREFIX: 'staging',
    })
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'}, {
      R2_PREFIX: 'prod',
    })

    const stagingCatalog = await request('/api/books', bucket, undefined, {
      R2_PREFIX: 'staging',
    })
    const prodCatalog = await request('/api/books', bucket, undefined, {
      R2_PREFIX: 'prod',
    })

    await expect(stagingCatalog.json()).resolves.toMatchObject({
      books: [expect.objectContaining({title: 'Staging'})],
    })
    await expect(prodCatalog.json()).resolves.toMatchObject({
      books: [expect.objectContaining({title: 'Production'})],
    })
  })

  it('merges an active release layer into the catalog and resolves layered reading routes', async () => {
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    const releasePrefix = 'infinity-notes/releases/2026-08-05-bayes/books'
    await bucket.put(
      `${releasePrefix}/bayesians/meta.json`,
      JSON.stringify({
        id: 'bayesians',
        title: 'Bayesian Inference',
        authors: [],
        description: 'A formal pilot release',
      }),
    )
    await bucket.put(
      `${releasePrefix}/bayesians/notes/Welcome.md`,
      '# Welcome\n\nThe posterior is $P(H\\mid D)$.\n',
    )
    await request('/api/books/bayesians/rebuild', bucket, {method: 'POST'}, {
      R2_PREFIX: releasePrefix,
    })
    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify({
        schema_version: 1,
        base_prefix: 'books',
        layers: [
          {
            release_id: '2026-08-05-bayes',
            prefix: releasePrefix,
            manifest_sha256: 'a'.repeat(64),
          },
        ],
      }),
    )

    const env = {
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
    }
    const catalog = await request('/api/books', bucket, undefined, env)
    await expect(catalog.json()).resolves.toMatchObject({
      books: expect.arrayContaining([
        expect.objectContaining({id: 'hofstadter'}),
        expect.objectContaining({id: 'bayesians'}),
      ]),
    })

    const previews = await request('/api/books/bayesians/previews', bucket, undefined, env)
    expect(previews.status).toBe(200)
    await expect(previews.json()).resolves.toEqual([
      expect.objectContaining({path: 'Welcome'}),
    ])
  })

  it('requires a release token before rebuilding an inactive release prefix', async () => {
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-05-bayes/books'
    await bucket.put(
      `${releasePrefix}/bayesians/meta.json`,
      JSON.stringify({
        id: 'bayesians',
        title: 'Bayesian Inference',
        authors: [],
        description: 'A formal pilot release',
      }),
    )
    await bucket.put(`${releasePrefix}/bayesians/notes/Welcome.md`, '# Welcome\n')
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const lock = await acquireReleaseLock(bucket, env, '2026-08-05-bayes', releasePrefix)
    const body = JSON.stringify({prefix: releasePrefix, lock})

    const rejected = await request('/api/releases/rebuild/bayesians', bucket, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body,
    }, env)
    expect(rejected.status).toBe(401)

    const rebuilt = await request('/api/releases/rebuild/bayesians', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body,
    }, env)
    expect(rebuilt.status).toBe(200)
    expect(bucket.objects.has(`${releasePrefix}/bayesians/_previews.json`)).toBe(true)
    expect(bucket.objects.has('books/bayesians/_previews.json')).toBe(false)
  })

  it('exposes exact inactive-release inventory and validates a single pointer activation', async () => {
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-05-bayes/books'
    await bucket.put(`${releasePrefix}/bayesians/notes/Welcome.md`, '# Welcome\n')
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const activePointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }
    await bucket.put('infinity-notes/active-release.json', JSON.stringify(activePointer))

    const denied = await request('/api/releases/inventory?prefix=' + encodeURIComponent(releasePrefix), bucket, undefined, env)
    expect(denied.status).toBe(401)

    const inventory = await request('/api/releases/inventory?prefix=' + encodeURIComponent(releasePrefix), bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    expect(inventory.status).toBe(200)
    await expect(inventory.json()).resolves.toMatchObject({
      prefix: releasePrefix,
      entries: [
        expect.objectContaining({
          key: `${releasePrefix}/bayesians/notes/Welcome.md`,
          bytes: 10,
          sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
      ],
    })

    const pointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [{
        release_id: '2026-08-05-bayes',
        prefix: releasePrefix,
        manifest_sha256: 'a'.repeat(64),
      }],
    }
    const lock = await acquireReleaseLock(
      bucket,
      env,
      '2026-08-05-bayes',
      releasePrefix,
    )
    const rejected = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({pointer: {...pointer, base_prefix: 'outside'}, lock}),
    }, env)
    expect(rejected.status).toBe(400)

    const activated = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({pointer, lock}),
    }, env)
    expect(activated.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual(pointer)
  })

  it('serializes release mutations with a private lock bound to the planned pointer version', async () => {
    const bucket = new FakeR2Bucket()
    const pointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }
    await bucket.put('infinity-notes/active-release.json', JSON.stringify(pointer))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const lock = {
      schema_version: 1,
      release_id: '2026-08-06-lock-pilot',
      target_prefix: 'infinity-notes/releases/2026-08-06-lock-pilot/books',
      manifest_sha256: 'a'.repeat(64),
      pointer_before_sha256: '0'.repeat(64),
      pointer_before_etag: 'fake-1',
      plan_sha256: 'b'.repeat(64),
      source_provenance: {
        kind: 'walgit',
        slug: 'fixture',
        sha: 'c'.repeat(40),
        packet_sha256: 'd'.repeat(64),
      },
    }

    const missingProvenance = {...lock} as Record<string, unknown>
    delete missingProvenance.source_provenance
    const missingProvenanceResponse = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(missingProvenance),
    }, env)
    expect(missingProvenanceResponse.status).toBe(400)

    const stale = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(lock),
    }, env)
    expect(stale.status).toBe(409)

    const active = await request('/api/releases/active', bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    const activePointer = await active.json<typeof pointer>()
    const activeHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(activePointer)),
    )
    lock.pointer_before_sha256 = [...new Uint8Array(activeHash)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')

    const acquired = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(lock),
    }, env)
    expect(acquired.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/releases/_private/active-release.lock.json')!))
      .toMatchObject({...lock, state: 'held'})

    const conflicting = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({...lock, release_id: '2026-08-06-other'}),
    }, env)
    expect(conflicting.status).toBe(409)

    const asserted = await request('/api/releases/lock/assert', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(lock),
    }, env)
    expect(asserted.status).toBe(200)

    const provenanceDrift = await request('/api/releases/lock/assert', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({
        ...lock,
        source_provenance: {...lock.source_provenance, packet_sha256: 'e'.repeat(64)},
      }),
    }, env)
    expect(provenanceDrift.status).toBe(409)

    const wrongRelease = await request('/api/releases/lock/release', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({
        lock: {...lock, plan_sha256: 'c'.repeat(64)},
        closure: {disposition: 'rollback-verified', plan_sha256: 'c'.repeat(64)},
      }),
    }, env)
    expect(wrongRelease.status).toBe(409)

    const prematureRelease = await request('/api/releases/lock/release', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({lock}),
    }, env)
    expect(prematureRelease.status).toBe(400)

    const released = await request('/api/releases/lock/release', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({
        lock,
        closure: {
          disposition: 'rollback-verified',
          plan_sha256: lock.plan_sha256,
        },
      }),
    }, env)
    expect(released.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/releases/_private/active-release.lock.json')!))
      .toMatchObject({
        ...lock,
        state: 'released',
        closure: {disposition: 'rollback-verified', plan_sha256: lock.plan_sha256},
      })
  })

  it('exposes the held release lock for operator diagnosis', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }

    const unauthenticated = await request('/api/releases/lock', bucket, undefined, env)
    expect(unauthenticated.status).toBe(401)

    const empty = await request('/api/releases/lock', bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    expect(empty.status).toBe(200)
    await expect(empty.json()).resolves.toEqual({held: false, lock: null})

    const lock = await acquireReleaseLock(
      bucket,
      env,
      '2026-08-20-lock-view',
      'infinity-notes/releases/2026-08-20-lock-view/books',
    )

    const held = await request('/api/releases/lock', bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    expect(held.status).toBe(200)
    await expect(held.json()).resolves.toEqual({held: true, lock: {...lock, state: 'held'}})
  })

  it('atomically supersedes only a valid released legacy lock with a provenance-bound lock', async () => {
    const bucket = new FakeR2Bucket()
    const pointer = {schema_version: 1, base_prefix: 'books', layers: []}
    await bucket.put('infinity-notes/active-release.json', JSON.stringify(pointer))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const legacy = {
      schema_version: 1,
      release_id: 'legacy-release',
      target_prefix: 'infinity-notes/releases/legacy-release/books',
      manifest_sha256: 'a'.repeat(64),
      pointer_before_sha256: 'b'.repeat(64),
      pointer_before_etag: 'legacy-etag',
      plan_sha256: 'c'.repeat(64),
      state: 'released',
      closure: {disposition: 'live-verified', plan_sha256: 'c'.repeat(64)},
    }
    await bucket.put('infinity-notes/releases/_private/active-release.lock.json', JSON.stringify(legacy))
    const active = await request('/api/releases/active', bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    const lock = {
      schema_version: 1,
      release_id: 'new-release',
      target_prefix: 'infinity-notes/releases/new-release/books',
      manifest_sha256: 'd'.repeat(64),
      pointer_before_sha256: await sha256Json(await active.json()),
      pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag')!,
      plan_sha256: 'e'.repeat(64),
      source_provenance: {
        kind: 'walgit', slug: 'book-x', sha: 'f'.repeat(40), packet_sha256: '1'.repeat(64),
      },
    }
    const acquired = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-infinity-notes-release-token': 'pilot-token'},
      body: JSON.stringify(lock),
    }, env)
    expect(acquired.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/releases/_private/active-release.lock.json')!))
      .toMatchObject({...lock, state: 'held'})

    await bucket.put('infinity-notes/releases/_private/active-release.lock.json', JSON.stringify({...legacy, state: 'held'}))
    const blocked = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-infinity-notes-release-token': 'pilot-token'},
      body: JSON.stringify(lock),
    }, env)
    expect(blocked.status).toBe(409)
  })

  it('accepts a preservation provenance on the lock with exactly its keys (I369)', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({schema_version: 1, base_prefix: 'books', layers: []}))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const active = await request('/api/releases/active', bucket, {headers: {'x-infinity-notes-release-token': 'pilot-token'}}, env)
    const lock = {
      schema_version: 1,
      release_id: 'i369-preserved-cccccccc-r1',
      target_prefix: 'infinity-notes/releases/i369-preserved-cccccccc-r1/books',
      manifest_sha256: 'd'.repeat(64),
      pointer_before_sha256: await sha256Json(await active.json()),
      pointer_before_etag: active.headers.get('x-infinity-notes-release-pointer-etag')!,
      plan_sha256: 'e'.repeat(64),
      source_provenance: {kind: 'walgit-preservation', slug: 'book-x', sha: 'f'.repeat(40), record_sha256: '1'.repeat(64)},
    }
    const post = (body: unknown) => request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-infinity-notes-release-token': 'pilot-token'},
      body: JSON.stringify(body),
    }, env)
    expect((await post({...lock, source_provenance: {...lock.source_provenance, packet_sha256: '2'.repeat(64)}})).status).toBe(400)
    const acquired = await post(lock)
    expect(acquired.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/releases/_private/active-release.lock.json')!)).toMatchObject({...lock, state: 'held'})
  })

  it('uploads plan-bound release content through the worker API', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const targetPrefix = 'infinity-notes/releases/2026-08-20-upload-pilot/books'
    const meta = JSON.stringify({
      id: 'bayesians',
      title: 'Bayesian Inference',
      authors: [],
      description: 'A formal upload pilot',
    })
    const note = '# Welcome\n\nThe posterior is $P(H\\mid D)$.\n'
    const catalog = `${JSON.stringify({books: [{id: 'bayesians', title: 'Bayesian Inference'}]}, null, 2)}\n`
    const entries = [
      {key: `${targetPrefix}/bayesians/meta.json`, content: meta},
      {key: `${targetPrefix}/bayesians/notes/Welcome.md`, content: note},
      {key: `${targetPrefix}/_catalog.json`, content: catalog},
    ]
    const active = await request('/api/releases/active', bucket, {
      headers: {'x-infinity-notes-release-token': 'pilot-token'},
    }, env)
    const pointer = await active.json()
    const digest = async (text: string) => {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
      return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    }
    const inventory = []
    for (const entry of entries) {
      inventory.push({key: entry.key, bytes: entry.content.length, sha256: await digest(entry.content)})
    }
    inventory.sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
    const core = {
      schema_version: 1,
      releaseId: '2026-08-20-upload-pilot',
      targetPrefix,
      frontendCommit: 'c'.repeat(40),
      releaseType: 'addition',
      bookIds: ['bayesians'],
      manifestSha256: 'a'.repeat(64),
      imageManifestSha256: 'd'.repeat(64),
      pointerBefore: pointer,
      pointerBeforeSha256: await sha256Json(pointer),
      pointerBeforeEtag: active.headers.get('x-infinity-notes-release-pointer-etag')!,
      sourceProvenance: {
        kind: 'walgit',
        slug: 'bayesians',
        sha: 'c'.repeat(40),
        packet_sha256: 'd'.repeat(64),
      },
      expectedInventory: inventory,
    }
    const plan = {...core, status: 'planned', planSha256: await sha256Json(core)}
    const lock = {
      schema_version: 1,
      release_id: plan.releaseId,
      target_prefix: plan.targetPrefix,
      manifest_sha256: plan.manifestSha256,
      pointer_before_sha256: plan.pointerBeforeSha256,
      pointer_before_etag: plan.pointerBeforeEtag,
      plan_sha256: plan.planSha256,
      source_provenance: plan.sourceProvenance,
    }
    const acquired = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(lock),
    }, env)
    expect(acquired.status).toBe(200)

    const authHeaders = {
      'content-type': 'application/json',
      'x-infinity-notes-release-token': 'pilot-token',
    }
    const uploadBody = (uploadPlan: unknown, files: Array<{key: string, content_base64: string}>) =>
      JSON.stringify({plan: uploadPlan, files})
    const encode = (text: string) => btoa(text)

    const unauthenticated = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: uploadBody(plan, [{key: entries[0].key, content_base64: encode(entries[0].content)}]),
    }, env)
    expect(unauthenticated.status).toBe(401)

    const tampered = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(
        {...plan, planSha256: 'e'.repeat(64)},
        [{key: entries[0].key, content_base64: encode(entries[0].content)}],
      ),
    }, env)
    expect(tampered.status).toBe(409)

    const foreignBook = await request('/api/releases/upload/other-book', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(plan, [{key: entries[0].key, content_base64: encode(entries[0].content)}]),
    }, env)
    expect(foreignBook.status).toBe(400)

    const outsidePlan = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(plan, [
        {key: `${targetPrefix}/bayesians/notes/Unplanned.md`, content_base64: encode('# nope\n')},
      ]),
    }, env)
    expect(outsidePlan.status).toBe(400)

    const alteredContent = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(plan, [{key: entries[0].key, content_base64: encode('{"tampered": true}')}]),
    }, env)
    expect(alteredContent.status).toBe(400)

    const partial = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(plan, [
        {key: entries[0].key, content_base64: encode(entries[0].content)},
        {key: entries[1].key, content_base64: encode(entries[1].content)},
      ]),
    }, env)
    expect(partial.status).toBe(200)
    await expect(partial.json()).resolves.toMatchObject({success: true, uploaded: 2, remaining: 1})

    const completed = await request('/api/releases/upload/bayesians', bucket, {
      method: 'POST',
      headers: authHeaders,
      body: uploadBody(plan, [{key: entries[2].key, content_base64: encode(entries[2].content)}]),
    }, env)
    expect(completed.status).toBe(200)
    await expect(completed.json()).resolves.toMatchObject({success: true, uploaded: 3, remaining: 0})

    expect(bucket.objects.get(`${targetPrefix}/bayesians/meta.json`)).toBe(meta)
    expect(bucket.objects.get(`${targetPrefix}/bayesians/notes/Welcome.md`)).toBe(note)
    expect(bucket.objects.get(`${targetPrefix}/_catalog.json`)).toBe(catalog)
  })

  it('conditionally activates only while the lock and planned pointer version remain current', async () => {
    const bucket = new FakeR2Bucket()
    const originalPointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }
    await bucket.put('infinity-notes/active-release.json', JSON.stringify(originalPointer))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const originalHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(originalPointer)),
    )
    const lock = {
      schema_version: 1,
      release_id: '2026-08-06-atomic-pilot',
      target_prefix: 'infinity-notes/releases/2026-08-06-atomic-pilot/books',
      manifest_sha256: 'a'.repeat(64),
      pointer_before_sha256: [...new Uint8Array(originalHash)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join(''),
      pointer_before_etag: 'fake-1',
      plan_sha256: 'b'.repeat(64),
      source_provenance: {
        kind: 'walgit',
        slug: 'fixture',
        sha: 'c'.repeat(40),
        packet_sha256: 'd'.repeat(64),
      },
    }
    const acquire = await request('/api/releases/lock/acquire', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(lock),
    }, env)
    expect(acquire.status).toBe(200)

    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      ...originalPointer,
      layers: [{
        release_id: 'external-change',
        prefix: 'infinity-notes/releases/external-change/books',
        manifest_sha256: 'c'.repeat(64),
      }],
    }))
    const attemptedPointer = {
      ...originalPointer,
      layers: [{
        release_id: lock.release_id,
        prefix: lock.target_prefix,
        manifest_sha256: lock.manifest_sha256,
      }],
    }
    const activation = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({pointer: attemptedPointer, lock}),
    }, env)
    expect(activation.status).toBe(409)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).not.toEqual(attemptedPointer)
  })

  it('evolves the pointer book index within layer bounds on activation', async () => {
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-30-index-pilot/books'
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const lock = await acquireReleaseLock(bucket, env, '2026-08-30-index-pilot', releasePrefix)

    const activate = (pointer: unknown, lockValue: unknown) =>
      request('/api/releases/activate', bucket, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-infinity-notes-release-token': 'pilot-token',
        },
        body: JSON.stringify({pointer, lock: lockValue}),
      }, env)

    const indexedPointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [{
        release_id: '2026-08-30-index-pilot',
        prefix: releasePrefix,
        manifest_sha256: 'a'.repeat(64),
      }],
      book_index: {bayesians: releasePrefix},
    }

    const ghostPrefix = await activate(
      {...indexedPointer, book_index: {bayesians: 'infinity-notes/releases/ghost/books'}},
      lock,
    )
    expect(ghostPrefix.status).toBe(400)
    await expect(ghostPrefix.json()).resolves.toMatchObject({
      error: {message: 'release pointer book index is inconsistent with layers'},
    })

    const nonObject = await activate({...indexedPointer, book_index: 'nope'}, lock)
    expect(nonObject.status).toBe(400)
    await expect(nonObject.json()).resolves.toMatchObject({
      error: {message: 'release pointer book index is inconsistent with layers'},
    })

    const nonStringValue = await activate({...indexedPointer, book_index: {bayesians: 42}}, lock)
    expect(nonStringValue.status).toBe(400)

    const badKey = await activate(
      {...indexedPointer, book_index: {'INVALID_KEY': releasePrefix}},
      lock,
    )
    expect(badKey.status).toBe(400)

    const activated = await activate(indexedPointer, lock)
    expect(activated.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual(indexedPointer)

    // The next wave releases the lock before acquiring, as the protocol runs.
    const released = await request('/api/releases/lock/release', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({
        lock,
        closure: {disposition: 'live-verified', plan_sha256: lock.plan_sha256},
      }),
    }, env)
    expect(released.status).toBe(200)

    // A later activation carrying the UNCHANGED index still round-trips.
    const nextPrefix = 'infinity-notes/releases/2026-08-31-index-next/books'
    const nextLock = await acquireReleaseLock(bucket, env, '2026-08-31-index-next', nextPrefix)
    const unchangedIndex = {
      ...indexedPointer,
      layers: [
        ...indexedPointer.layers,
        {
          release_id: '2026-08-31-index-next',
          prefix: nextPrefix,
          manifest_sha256: 'a'.repeat(64),
        },
      ],
    }
    const reactivated = await activate(unchangedIndex, nextLock)
    expect(reactivated.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual(unchangedIndex)
  })

  it('rejects an array-shaped book index while treating an empty one as absent', async () => {
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-30-shape-pilot/books'
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const lock = await acquireReleaseLock(bucket, env, '2026-08-30-shape-pilot', releasePrefix)

    const activate = (pointer: unknown) =>
      request('/api/releases/activate', bucket, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-infinity-notes-release-token': 'pilot-token',
        },
        body: JSON.stringify({pointer, lock}),
      }, env)

    const pointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [{
        release_id: '2026-08-30-shape-pilot',
        prefix: releasePrefix,
        manifest_sha256: 'a'.repeat(64),
      }],
    }

    const arrayIndex = await activate({...pointer, book_index: []})
    expect(arrayIndex.status).toBe(400)
    await expect(arrayIndex.json()).resolves.toMatchObject({
      error: {message: 'release pointer book index is inconsistent with layers'},
    })

    const emptyIndex = await activate({...pointer, book_index: {}})
    expect(emptyIndex.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual({
      ...pointer,
      book_index: {},
    })
    // An empty index reads exactly like no index at all.
    const readEnv = {RELEASES_ROOT: 'infinity-notes/releases'} as Env
    expect(parseReleasePointer(readEnv, {...pointer, book_index: {}})).toEqual(
      parseReleasePointer(readEnv, pointer),
    )
  })

  it('treats a null book index as absent at the activation gate', async () => {
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-30-null-pilot/books'
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const lock = await acquireReleaseLock(bucket, env, '2026-08-30-null-pilot', releasePrefix)

    const pointer = {
      schema_version: 1,
      base_prefix: 'books',
      layers: [{
        release_id: '2026-08-30-null-pilot',
        prefix: releasePrefix,
        manifest_sha256: 'a'.repeat(64),
      }],
      book_index: null,
    }

    const activated = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({pointer, lock}),
    }, env)
    expect(activated.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual(pointer)
  })

  it('serves the activated release catalog immediately after activation', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/_catalog.json', JSON.stringify({
      books: [{id: 'base-book', title: 'Base Book', authors: [], description: '', noteCount: 0}],
    }))
    const env = {
      R2_PREFIX: 'books',
      ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    await bucket.put('infinity-notes/active-release.json', JSON.stringify({
      schema_version: 1,
      base_prefix: 'books',
      layers: [],
    }))

    const before = await request('/api/books', bucket, undefined, env)
    await expect(before.json()).resolves.toMatchObject({
      books: [expect.objectContaining({id: 'base-book'})],
    })

    const releasePrefix = 'infinity-notes/releases/2026-08-30-pilot/books'
    await bucket.put(`${releasePrefix}/_catalog.json`, JSON.stringify({
      books: [{id: 'layer-book', title: 'Layer Book', authors: [], description: '', noteCount: 0}],
    }))
    const lock = await acquireReleaseLock(bucket, env, '2026-08-30-pilot', releasePrefix)
    const activated = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({
        pointer: {
          schema_version: 1,
          base_prefix: 'books',
          layers: [{
            release_id: '2026-08-30-pilot',
            prefix: releasePrefix,
            manifest_sha256: 'a'.repeat(64),
          }],
        },
        lock,
      }),
    }, env)
    expect(activated.status).toBe(200)

    const after = await request('/api/books', bucket, undefined, env)
    await expect(after.json()).resolves.toMatchObject({
      books: expect.arrayContaining([
        expect.objectContaining({id: 'base-book'}),
        expect.objectContaining({id: 'layer-book'}),
      ]),
    })
  })
})
