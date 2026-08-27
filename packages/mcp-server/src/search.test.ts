// ABOUTME: Tests catalog index ranking: boosts, fuzzy, prefix, limit, tie-break.
import {describe, expect, it} from 'vitest'
import {CatalogBook} from './catalog'
import {buildCatalogIndex, searchCatalog} from './search'

const BOOKS: CatalogBook[] = [
  {
    id: 'leviathan',
    title: 'Leviathan',
    authors: ['Thomas Hobbes'],
    description: 'The commonwealth',
    noteCount: 3,
  },
  {
    id: 'on-liberty',
    title: 'On Liberty',
    authors: ['John Stuart Mill'],
    description: 'Freedom and harm',
    noteCount: 4,
  },
  {
    id: 'a-theory-of-justice',
    title: 'A Theory of Justice',
    authors: ['John Rawls'],
    description: 'Justice as fairness',
    noteCount: 5,
  },
  {
    id: 'the-leviathan-state',
    title: 'Republic',
    authors: ['Plato'],
    description: 'The leviathan state and the ideal city',
    noteCount: 2,
  },
]

const search = (query: string, limit = 10) => {
  const index = buildCatalogIndex(BOOKS)
  const booksById = new Map(BOOKS.map((book) => [book.id, book]))
  return searchCatalog(index, booksById, query, limit)
}

describe('searchCatalog', () => {
  it('should rank a title match above a description match', () => {
    const {hits} = search('leviathan')

    expect(hits[0].id).toBe('leviathan')
    expect(hits.map((hit) => hit.id)).toContain('the-leviathan-state')
  })

  it('should match authors', () => {
    const {hits} = search('rawls')

    expect(hits.map((hit) => hit.id)).toContain('a-theory-of-justice')
  })

  it('should match with one-letter typos (fuzzy)', () => {
    const {hits} = search('leviathin')

    expect(hits.map((hit) => hit.id)).toContain('leviathan')
  })

  it('should match prefixes', () => {
    const {hits} = search('justi')

    expect(hits.map((hit) => hit.id)).toContain('a-theory-of-justice')
  })

  it('should cut to the limit but report the pre-cut total', () => {
    const {hits, total} = search('the', 1)

    expect(hits).toHaveLength(1)
    expect(hits[0].rank).toBe(1)
    expect(total).toBeGreaterThan(1)
  })

  it('should tie-break exactly equal scores deterministically by title', () => {
    // Constructed for a guaranteed score tie (verified: identical scores) so the
    // title tie-break — not score noise — determines the order.
    const tieBooks: CatalogBook[] = [
      {
        id: 'x1',
        title: 'Argue About Justice',
        authors: ['A Author'],
        description: 'd',
        noteCount: 1,
      },
      {
        id: 'x2',
        title: 'Bicker Over Justice',
        authors: ['B Author'],
        description: 'd',
        noteCount: 1,
      },
    ]
    const index = buildCatalogIndex(tieBooks)
    const booksById = new Map(tieBooks.map((book) => [book.id, book]))
    const {hits} = searchCatalog(index, booksById, 'justice')

    expect(hits.map((hit) => hit.id)).toEqual(['x1', 'x2'])
  })

  it('should return empty for blank queries', () => {
    expect(search('   ')).toEqual({total: 0, hits: []})
  })
})
