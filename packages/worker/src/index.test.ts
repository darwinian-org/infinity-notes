import app from './index'
import {loadSearchIndex, searchIndex} from '@infinity-notes/note-processor'
import {describe, expect, it} from 'vitest'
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

describe('worker API', () => {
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

  it('should revalidate the mutable catalog while caching immutable book content', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('_catalog.json', JSON.stringify({books: []}))
    await seedBook(bucket)
    await request('/api/books/hofstadter/rebuild', bucket, {method: 'POST'})

    const response = await request('/api/books', bucket, {
      headers: {Origin: 'https://example.com'},
    })

    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=0, must-revalidate',
    )
    expect(response.headers.get('access-control-allow-origin')).toBe('https://example.com')

    const previews = await request('/api/books/hofstadter/previews', bucket)
    expect(previews.headers.get('cache-control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    )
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
      RELEASES_ROOT: 'infinity-notes/releases',
      RELEASE_PUBLISH_TOKEN: 'pilot-token',
    }
    const body = JSON.stringify({prefix: releasePrefix})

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
    const rejected = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify({...pointer, base_prefix: 'outside'}),
    }, env)
    expect(rejected.status).toBe(400)

    const activated = await request('/api/releases/activate', bucket, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-infinity-notes-release-token': 'pilot-token',
      },
      body: JSON.stringify(pointer),
    }, env)
    expect(activated.status).toBe(200)
    expect(JSON.parse(bucket.objects.get('infinity-notes/active-release.json')!)).toEqual(pointer)
  })
})
