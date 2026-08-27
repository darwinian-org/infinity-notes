// ABOUTME: In-memory MiniSearch index over the published catalog, with
// ABOUTME: deterministic ranking: score desc, then title asc (arch §6.4).
import MiniSearch, {type Options} from 'minisearch'
import {CatalogBook} from './catalog'

interface SearchDocument {
  id: string
  title: string
  authors: string
  description: string
  noteCount: number | null
}

const INDEX_OPTIONS: Options<SearchDocument> = {
  idField: 'id',
  fields: ['title', 'authors', 'description'],
  storeFields: ['id'],
  searchOptions: {boost: {title: 2, authors: 2}, fuzzy: 0.2, prefix: true},
}

export type CatalogIndex = MiniSearch<SearchDocument>

export const buildCatalogIndex = (books: CatalogBook[]): CatalogIndex => {
  const index = new MiniSearch(INDEX_OPTIONS)
  index.addAll(
    books.map((book) => ({
      id: book.id,
      title: book.title,
      authors: book.authors.join(' '),
      description: book.description,
      noteCount: book.noteCount,
    })),
  )
  return index
}

export interface CatalogHit extends CatalogBook {
  rank: number
  score: number
}

export interface CatalogSearchOutcome {
  total: number
  hits: CatalogHit[]
}

export const searchCatalog = (
  index: CatalogIndex,
  booksById: ReadonlyMap<string, CatalogBook>,
  query: string,
  limit = 10,
): CatalogSearchOutcome => {
  const trimmed = query.trim()
  if (!trimmed) return {total: 0, hits: []}

  const results = index.search(trimmed)
  const titleOf = (id: string): string => booksById.get(id)?.title ?? id
  const ranked = [...results].sort(
    (a, b) => b.score - a.score || titleOf(a.id).localeCompare(titleOf(b.id)),
  )

  return {
    total: results.length,
    hits: ranked.slice(0, limit).map((result, position) => {
      const book = booksById.get(result.id)
      return {
        id: result.id,
        title: book?.title ?? '',
        authors: book?.authors ?? [],
        description: book?.description ?? '',
        noteCount: book?.noteCount ?? null,
        rank: position + 1,
        score: result.score,
      }
    }),
  }
}

interface CachedSearch {
  source: CatalogBook[]
  index: CatalogIndex
  booksById: Map<string, CatalogBook>
}

let cached: CachedSearch | null = null

export const clearCatalogSearch = (): void => {
  cached = null
}

// Memoized by array identity: fetchCatalog returns the same reference while cached.
export const ensureCatalogSearch = (books: CatalogBook[]): {
  index: CatalogIndex
  booksById: Map<string, CatalogBook>
} => {
  if (!cached || cached.source !== books) {
    cached = {
      source: books,
      index: buildCatalogIndex(books),
      booksById: new Map(books.map((book) => [book.id, book])),
    }
  }
  return cached
}
