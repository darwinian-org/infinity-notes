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

export const resolveReleaseView = async (env: Env): Promise<ReleaseView> => {
  const basePrefix = safePrefix(env.R2_PREFIX ?? 'books')
  if (!basePrefix) throw new Error('configured R2 prefix is invalid')

  if (!env.ACTIVE_RELEASE_POINTER_KEY) return {basePrefix, layers: []}

  const pointerKey = safePrefix(env.ACTIVE_RELEASE_POINTER_KEY)
  const releasesRoot = safePrefix(env.RELEASES_ROOT)
  if (!pointerKey || !releasesRoot) {
    throw new Error('active release pointer is missing or invalid')
  }

  const pointer = await readJson<unknown>(env.NOTES_BUCKET, pointerKey)
  const view = parsePointer(pointer, releasesRoot)
  if (!view) throw new Error('active release pointer is missing or invalid')
  return view
}

export const prefixForBook = async (env: Env, bookId: string): Promise<string> => {
  const view = await resolveReleaseView(env)
  for (const layer of [...view.layers].reverse()) {
    const layerEnv = withR2Prefix(env, layer.prefix)
    if (await getObject(layerEnv.NOTES_BUCKET, r2Key(layerEnv, bookId, 'meta.json'))) {
      return layer.prefix
    }
  }
  return view.basePrefix
}
