// ABOUTME: Fetches and caches the published catalog from the API worker
// ABOUTME: (GET /api/books via service binding). Per-isolate cache with TTL
// ABOUTME: and bounded serve-stale on failure — no durable state (arch §6.4).
import {configValue} from './config'
import {Env} from './types'

export interface CatalogBook {
  id: string
  title: string
  authors: string[]
  description: string
  noteCount: number
}

export interface CatalogResult {
  books: CatalogBook[]
  stale: boolean
}

const STALE_MAX_MS = 24 * 60 * 60 * 1000
let cache: {books: CatalogBook[]; fetchedAt: number} | null = null

export const clearCatalogCache = (): void => {
  cache = null
}

const ttlMs = (env: Env): number => {
  const seconds = Number(configValue(env, 'MCP_CATALOG_CACHE_TTL_SECONDS'))
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000
}

const isCatalogBook = (value: unknown): value is CatalogBook => {
  const book = value as Partial<CatalogBook>
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof book.id === 'string' &&
    typeof book.title === 'string' &&
    Array.isArray(book.authors) &&
    typeof book.description === 'string' &&
    typeof book.noteCount === 'number'
  )
}

const fetchFresh = async (env: Env): Promise<CatalogBook[] | null> => {
  try {
    const response = await env.SERVICE_API.fetch('https://service-api/api/books')
    if (!response.ok) return null

    const body = (await response.json()) as {books?: unknown}
    if (!Array.isArray(body.books)) return null

    const books = body.books.filter(isCatalogBook)
    return books.length > 0 ? books : null
  } catch {
    return null
  }
}

export const fetchCatalog = async (env: Env): Promise<CatalogResult | null> => {
  const now = Date.now()
  if (cache && now - cache.fetchedAt < ttlMs(env)) return {books: cache.books, stale: false}

  const books = await fetchFresh(env)
  if (books) {
    cache = {books, fetchedAt: now}
    return {books, stale: false}
  }

  if (cache && now - cache.fetchedAt <= STALE_MAX_MS) return {books: cache.books, stale: true}
  return null
}
