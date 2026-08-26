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
}

interface CatalogRecord {
  books: BookMeta[]
}

interface StoredReleasePointer {
  schema_version: unknown
  base_prefix: unknown
  layers: unknown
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

  return {basePrefix, layers}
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

export const resolveReleaseView = async (env: Env): Promise<ReleaseView> => {
  const basePrefix = basePrefixFor(env)

  if (!env.ACTIVE_RELEASE_POINTER_KEY) return {basePrefix, layers: []}

  const pointerKey = releasePointerKey(env)
  if (!pointerKey) {
    throw new Error('active release pointer is missing or invalid')
  }

  const pointer = await readJson<unknown>(env.NOTES_BUCKET, pointerKey)
  const view = parseReleasePointer(env, pointer)
  if (!view) throw new Error('active release pointer is missing or invalid')
  return view
}

export const prefixForBookInView = async (env: Env, view: ReleaseView, bookId: string): Promise<string> => {
  for (const layer of [...view.layers].reverse()) {
    const layerEnv = withR2Prefix(env, layer.prefix)
    if (await getObject(layerEnv.NOTES_BUCKET, r2Key(layerEnv, bookId, 'meta.json'))) {
      return layer.prefix
    }
  }
  return view.basePrefix
}

export const prefixForBook = async (env: Env, bookId: string): Promise<string> =>
  prefixForBookInView(env, await resolveReleaseView(env), bookId)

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

export const mergedCatalogForView = async (env: Env, view: ReleaseView): Promise<CatalogRecord> => {
  const prefixes = [view.basePrefix, ...view.layers.map((layer) => layer.prefix)]
  const books = new Map<string, BookMeta>()

  for (const [index, prefix] of prefixes.entries()) {
    const catalog = await catalogAtPrefix(env, prefix)
    if (!catalog) {
      if (index === 0) continue
      throw new Error('active release catalog is missing')
    }
    for (const book of catalog) books.set(book.id, book)
  }

  return {books: [...books.values()].sort((a, b) => a.title.localeCompare(b.title))}
}

export const mergedCatalog = async (env: Env): Promise<CatalogRecord> =>
  mergedCatalogForView(env, await resolveReleaseView(env))
