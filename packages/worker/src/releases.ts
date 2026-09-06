import {BookMeta} from '@infinity-notes/note-processor'
import {getObject, r2Key, readJson} from './storage/r2'
import {Env} from './types'

export interface ReleaseLayer {
  releaseId: string
  prefix: string
  manifestSha256: string
}

export interface ReleaseView {
  basePrefix: string
  layers: ReleaseLayer[]
  bookIndex?: Map<string, string>
}

interface CatalogRecord {
  books: BookMeta[]
}

interface StoredReleasePointer {
  schema_version: unknown
  base_prefix: unknown
  layers: unknown
  book_index?: unknown
}

const safePrefix = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const normalized = value.replace(/^\/+|\/+$/g, '')
  if (!normalized || normalized.includes('\\')) return null
  const segments = normalized.split('/')
  return segments.every((segment) => segment && segment !== '.' && segment !== '..')
    ? normalized
    : null
}

const safeReleaseId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,127}$/.test(value)

const isSha256 = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)

// Tri-state: undefined = absent, Map = valid, null = malformed. A JSON null
// field reads as absent so the activation gate and the tolerant read path
// agree on it. Keys follow the release-id grammar; values must be strings
// drawn from allowedPrefixes. Callers supply their own prefix set.
export const parseBookIndex = (
  raw: unknown,
  allowedPrefixes: ReadonlySet<string>,
): Map<string, string> | null | undefined => {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const index = new Map<string, string>()
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!safeReleaseId(id) || typeof value !== 'string' || !allowedPrefixes.has(value)) {
      return null
    }
    index.set(id, value)
  }
  return index
}

const parsePointer = (value: unknown, releasesRoot: string): ReleaseView | null => {
  if (!value || typeof value !== 'object') return null
  const pointer = value as StoredReleasePointer
  const basePrefix = safePrefix(pointer.base_prefix)
  if (pointer.schema_version !== 1 || !basePrefix || !Array.isArray(pointer.layers)) {
    return null
  }

  const layers: ReleaseLayer[] = []
  const ids = new Set<string>()
  const prefixes = new Set<string>()
  for (const value of pointer.layers) {
    if (!value || typeof value !== 'object') return null
    const layer = value as Record<string, unknown>
    const releaseId = layer.release_id
    const prefix = safePrefix(layer.prefix)
    const manifestSha256 = layer.manifest_sha256
    if (
      !safeReleaseId(releaseId) ||
      !prefix ||
      !prefix.startsWith(`${releasesRoot}/`) ||
      !isSha256(manifestSha256) ||
      ids.has(releaseId) ||
      prefixes.has(prefix)
    ) return null
    ids.add(releaseId)
    prefixes.add(prefix)
    layers.push({releaseId, prefix, manifestSha256})
  }

  // Reads stay tolerant of a bad book index: any violation drops it entirely
  // and routing falls back to the newest-first probe walk. An empty index is
  // normalized away — read-equivalent to no index at all.
  const parsedIndex = parseBookIndex(pointer.book_index, new Set([basePrefix, ...prefixes]))
  const bookIndex = parsedIndex && parsedIndex.size > 0 ? parsedIndex : undefined

  return bookIndex ? {basePrefix, layers, bookIndex} : {basePrefix, layers}
}

export const withR2Prefix = (env: Env, prefix: string): Env => ({
  ...env,
  R2_PREFIX: prefix,
})

export const basePrefixFor = (env: Env): string => {
  const basePrefix = safePrefix(env.R2_PREFIX ?? 'books')
  if (!basePrefix) throw new Error('configured R2 prefix is invalid')
  return basePrefix
}

export const releasePointerKey = (env: Env): string | null =>
  safePrefix(env.ACTIVE_RELEASE_POINTER_KEY)

export const releaseTargetPrefix = (env: Env, value: unknown): string | null => {
  const prefix = safePrefix(value)
  const releasesRoot = safePrefix(env.RELEASES_ROOT)
  if (!prefix || !releasesRoot || !prefix.startsWith(`${releasesRoot}/`)) return null
  return prefix
}

export const hasReleaseToken = (env: Env, value: string | undefined): boolean =>
  Boolean(env.RELEASE_PUBLISH_TOKEN && value && env.RELEASE_PUBLISH_TOKEN === value)

export const parseReleasePointer = (env: Env, value: unknown): ReleaseView | null => {
  const releasesRoot = safePrefix(env.RELEASES_ROOT)
  return releasesRoot ? parsePointer(value, releasesRoot) : null
}

export const resolveReleaseView = async (env: Env): Promise<ReleaseView> =>
  (await activeView(env)).view

// The pointer etag versions all release content: revalidation compares
// against it without re-reading content. Memo-consistent with activeView.
export const activePointerEtag = async (env: Env): Promise<string | null> =>
  (await activeView(env)).etag

// Isolate-lifetime memos: release content changes only via activation or
// rebuild, which clear them; the TTL bounds staleness from any out-of-band
// pointer write.
const RUNTIME_MEMO_TTL_MS = 60_000

// Not keyed by pointer key or bucket: one deployment per isolate.
let pointerMemo: {etag: string; view: ReleaseView; at: number} | undefined
let catalogMemo: {etag: string; catalog: CatalogRecord; at: number} | undefined

export const clearRuntimeCaches = () => {
  pointerMemo = undefined
  catalogMemo = undefined
}

const memoFresh = (at: number): boolean => Date.now() - at < RUNTIME_MEMO_TTL_MS

const activeView = async (env: Env): Promise<{etag: string | null; view: ReleaseView}> => {
  const basePrefix = basePrefixFor(env)

  if (!env.ACTIVE_RELEASE_POINTER_KEY) return {etag: null, view: {basePrefix, layers: []}}

  if (pointerMemo && memoFresh(pointerMemo.at)) {
    return {etag: pointerMemo.etag, view: pointerMemo.view}
  }

  const pointerKey = releasePointerKey(env)
  if (!pointerKey) {
    throw new Error('active release pointer is missing or invalid')
  }

  const object = await env.NOTES_BUCKET.get(pointerKey)
  if (!object) throw new Error('active release pointer is missing or invalid')
  const text = await object.text()
  const view = parseReleasePointer(env, text ? JSON.parse(text) : null)
  if (!view) throw new Error('active release pointer is missing or invalid')

  pointerMemo = {etag: object.etag, view, at: Date.now()}
  return {etag: object.etag, view}
}

export const prefixForBook = async (env: Env, bookId: string): Promise<string> => {
  const view = await resolveReleaseView(env)
  const indexed = view.bookIndex?.get(bookId)
  // Trusted, no fallback: a shape-valid entry pointing at a prefix lacking the book 404s until the next activation — verifying it would cost the probe this design eliminates.
  if (indexed) return indexed
  // Layer probes are independent R2 round-trips; resolving them together keeps
  // the newest-first winner while a deep layer no longer waits on every newer one.
  const newestFirst = [...view.layers].reverse()
  const probes = await Promise.all(newestFirst.map(async (layer) => {
    const layerEnv = withR2Prefix(env, layer.prefix)
    return await getObject(layerEnv.NOTES_BUCKET, r2Key(layerEnv, bookId, 'meta.json'))
      ? layer.prefix
      : null
  }))
  return probes.find((prefix) => prefix !== null) ?? view.basePrefix
}

export const contentEnvForBook = async (env: Env, bookId: string): Promise<Env> =>
  withR2Prefix(env, await prefixForBook(env, bookId))

const catalogAtPrefix = async (env: Env, prefix: string): Promise<BookMeta[] | null> => {
  const catalog = await readJson<unknown>(
    env.NOTES_BUCKET,
    r2Key(withR2Prefix(env, prefix), '_catalog.json'),
  )
  if (!catalog) return null
  if (
    typeof catalog !== 'object' ||
    !Array.isArray((catalog as Partial<CatalogRecord>).books)
  ) throw new Error('active release catalog is invalid')
  return (catalog as CatalogRecord).books
}

// A worker-owned cache of the walk's result, outside every immutable release
// prefix. Keyed to the active pointer's etag, so any activation invalidates
// it; a malformed or stale body is ignored and rebuilt from the walk. This is
// strictly a fallback for releases published before the newest layer carried
// `_merged_catalog.json` — the publisher artifact stays authoritative.
const MERGED_CATALOG_CACHE_KEY = 'infinity-notes/cache/merged-catalog.json'

type MergedCatalogCache = {etag: string; books: BookMeta[]}

const cachedMergedCatalog = async (env: Env, etag: string): Promise<CatalogRecord | null> => {
  let cached: MergedCatalogCache | null = null
  try {
    cached = await readJson<MergedCatalogCache>(env.NOTES_BUCKET, MERGED_CATALOG_CACHE_KEY)
  } catch {
    return null
  }
  if (!cached || cached.etag !== etag || !Array.isArray(cached.books)) return null
  return {books: cached.books}
}

const persistMergedCatalog = async (env: Env, etag: string | null, merged: CatalogRecord): Promise<void> => {
  if (etag === null) return
  try {
    await env.NOTES_BUCKET.put(
      MERGED_CATALOG_CACHE_KEY,
      JSON.stringify({etag, books: merged.books} satisfies MergedCatalogCache),
    )
  } catch {
    // Best-effort: a failed cache write only costs the next cold reader the walk.
  }
}

export const mergedCatalog = async (env: Env): Promise<CatalogRecord> => {
  const {etag, view} = await activeView(env)
  if (etag !== null && catalogMemo && catalogMemo.etag === etag && memoFresh(catalogMemo.at)) {
    return catalogMemo.catalog
  }

  // Publish-side merged artifact on the newest layer: one read replaces the
  // per-prefix walk. Served as stored — byte parity with the walk is the
  // publisher's responsibility.
  const newestLayer = view.layers.at(-1)
  if (newestLayer) {
    const artifact = await readJson<unknown>(
      env.NOTES_BUCKET,
      r2Key(withR2Prefix(env, newestLayer.prefix), '_merged_catalog.json'),
    )
    if (artifact) {
      if (
        typeof artifact !== 'object' ||
        !Array.isArray((artifact as Partial<CatalogRecord>).books)
      ) throw new Error('active release catalog is invalid')
      const merged = {books: (artifact as CatalogRecord).books}
      if (etag !== null) catalogMemo = {etag, catalog: merged, at: Date.now()}
      return merged
    }
  }

  if (etag !== null) {
    const cached = await cachedMergedCatalog(env, etag)
    if (cached) {
      catalogMemo = {etag, catalog: cached, at: Date.now()}
      return cached
    }
  }

  const prefixes = [view.basePrefix, ...view.layers.map((layer) => layer.prefix)]
  const books = new Map<string, BookMeta>()

  // Prefix reads are independent R2 round-trips; layer order (newest last)
  // still wins per book id once they resolve.
  const catalogs = await Promise.all(prefixes.map((prefix) => catalogAtPrefix(env, prefix)))
  for (const [index, catalog] of catalogs.entries()) {
    if (!catalog) {
      if (index === 0) continue
      throw new Error('active release catalog is missing')
    }
    for (const book of catalog) books.set(book.id, book)
  }

  const merged = {books: [...books.values()].sort((a, b) => a.title.localeCompare(b.title))}
  if (etag !== null) catalogMemo = {etag, catalog: merged, at: Date.now()}
  await persistMergedCatalog(env, etag, merged)
  return merged
}
