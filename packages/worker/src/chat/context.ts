// ABOUTME: Loads and caches per-book chat context: meta, previews, search
// ABOUTME: Falls back to previews substring matching when the index is absent

import {
  BookMeta,
  NotePreview,
  SearchHit,
  loadSearchIndex,
  searchIndex,
} from '@infinity-notes/note-processor'
import {r2Key, readJson, readText} from '../storage/r2'
import {Env} from '../types'

export interface BookContext {
  meta: BookMeta
  previews: NotePreview[]
  search: (query: string) => SearchHit[]
}

const contextCache = new Map<string, BookContext>()

export const clearContextCache = (): void => {
  contextCache.clear()
}

const previewsSearch = (previews: NotePreview[]) => (query: string): SearchHit[] => {
  const needle = query.toLowerCase()
  return previews
    .filter(
      (preview) =>
        preview.title.toLowerCase().includes(needle) ||
        preview.snippet.toLowerCase().includes(needle),
    )
    .slice(0, 8)
    .map((preview) => ({...preview, score: 0}))
}

export const loadBookContext = async (
  env: Env,
  bookId: string,
): Promise<BookContext | null> => {
  const cacheKey = r2Key(env, bookId)
  const cached = contextCache.get(cacheKey)
  if (cached) return cached

  const [meta, previews, indexJson] = await Promise.all([
    readJson<BookMeta>(env.NOTES_BUCKET, r2Key(env, bookId, 'meta.json')),
    readJson<NotePreview[]>(env.NOTES_BUCKET, r2Key(env, bookId, '_previews.json')),
    readText(env.NOTES_BUCKET, r2Key(env, bookId, '_search_index.json')),
  ])
  if (!meta || !previews) return null

  const index = indexJson ? loadSearchIndex(indexJson) : null
  const search = index
    ? (query: string) => searchIndex(index, query)
    : previewsSearch(previews)

  const context: BookContext = {meta, previews, search}
  contextCache.set(cacheKey, context)
  return context
}
