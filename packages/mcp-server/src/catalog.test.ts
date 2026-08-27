// ABOUTME: Tests catalog fetch, per-isolate TTL caching, and stale-on-error.
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {clearCatalogCache, fetchCatalog} from './catalog'
import {catalogResponse, makeFetcher} from './test/fakes'
import {Env} from './types'

const books = [
  {
    id: 'leviathan',
    title: 'Leviathan',
    authors: ['Thomas Hobbes'],
    description: 'The commonwealth',
    noteCount: 3,
  },
]

const envWith = (fetcher: Fetcher): Env => ({SERVICE_API: fetcher}) as Env

beforeEach(() => {
  clearCatalogCache()
  vi.restoreAllMocks()
})

describe('fetchCatalog', () => {
  it('should fetch books through the service binding', async () => {
    const fetcher = makeFetcher((request) =>
      request.url.endsWith('/api/books')
        ? catalogResponse(books)
        : new Response(null, {status: 404}),
    )

    const result = await fetchCatalog(envWith(fetcher))

    expect(result).toEqual({books, stale: false})
    expect(fetcher.requests[0].url).toBe('https://service-api/api/books')
  })

  it('should reuse the cached catalog within the TTL', async () => {
    let calls = 0
    const fetcher = makeFetcher(() => {
      calls += 1
      return catalogResponse(books)
    })
    const env = envWith(fetcher)

    await fetchCatalog(env)
    await fetchCatalog(env)

    expect(calls).toBe(1)
  })

  it('should refetch after the TTL expires', async () => {
    let calls = 0
    const fetcher = makeFetcher(() => {
      calls += 1
      return catalogResponse(books)
    })
    const env = envWith(fetcher)
    const now = Date.now()
    const spy = vi.spyOn(Date, 'now')
    spy.mockReturnValue(now)
    await fetchCatalog(env)

    spy.mockReturnValue(now + 61_000)
    await fetchCatalog(env)

    expect(calls).toBe(2)
  })

  it('should serve stale books within 24h when the fetch fails', async () => {
    let fail = false
    const fetcher = makeFetcher(() =>
      fail ? new Response(null, {status: 500}) : catalogResponse(books),
    )
    const env = envWith(fetcher)
    await fetchCatalog(env)

    fail = true
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3_600_000)
    const result = await fetchCatalog(env)

    expect(result).toEqual({books, stale: true})
  })

  it('should return null when fetch fails and no fresh-enough cache exists', async () => {
    let fail = false
    const fetcher = makeFetcher(() =>
      fail ? new Response(null, {status: 500}) : catalogResponse(books),
    )
    const env = envWith(fetcher)
    await fetchCatalog(env)

    fail = true
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 25 * 3_600_000)
    const result = await fetchCatalog(env)

    expect(result).toBeNull()
  })

  it('should treat a malformed payload as a failed fetch', async () => {
    const fetcher = makeFetcher(() => Response.json({unexpected: true}))

    expect(await fetchCatalog(envWith(fetcher))).toBeNull()
  })

  it('should skip malformed book entries instead of failing the whole catalog', async () => {
    const fetcher = makeFetcher(() => catalogResponse([books[0], {id: 'broken'}, 'nope']))

    const result = await fetchCatalog(envWith(fetcher))

    expect(result?.books).toEqual(books)
  })

  it('should include books whose noteCount is absent (real-catalog shape), as null', async () => {
    // Production data (verified 2026-08-27): 28/118 published books carry no
    // noteCount — they must remain searchable, not be filtered out.
    const withoutNoteCount = {
      id: 'a-world-appears',
      title: 'A World Appears: Exploring the Labyrinth of Consciousness',
      authors: ['Michael Pollan'],
      description: 'The biology and phenomenology of consciousness.',
      coverImage: 'assets/cover.jpg',
    }
    const fetcher = makeFetcher(() => catalogResponse([withoutNoteCount]))

    const result = await fetchCatalog(envWith(fetcher))

    expect(result?.books).toEqual([
      {
        id: 'a-world-appears',
        title: 'A World Appears: Exploring the Labyrinth of Consciousness',
        authors: ['Michael Pollan'],
        description: 'The biology and phenomenology of consciousness.',
        noteCount: null,
      },
    ])
  })

  it('should default missing authors or description but require id and title', async () => {
    const fetcher = makeFetcher(() =>
      catalogResponse([
        {id: 'bare-book', title: 'Bare Book'},
        {title: 'No Id'},
        {id: 'no-title'},
      ]),
    )

    const result = await fetchCatalog(envWith(fetcher))

    expect(result?.books).toEqual([
      {id: 'bare-book', title: 'Bare Book', authors: [], description: '', noteCount: null},
    ])
  })
})
