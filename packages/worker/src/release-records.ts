// Immutable release-record storage for the Worker. Historical records live
// beneath `<releases-root>/_private/releases/<release-id>/` and are written
// only through no-clobber conditional puts; only the active-lock pointer is
// conditionally mutable. Imported from release-ops so local planning and
// Worker construction share one contract surface with no Node-only needs.
import {getObject, readJson, readText} from './storage/r2'
import {Env} from './types'

export interface ReleaseRecordEnvelope {
  schema_version: unknown
  kind: unknown
  release_id: unknown
}

export const releaseRecordKey = (releasesRoot: string, releaseId: string, kind: string): string =>
  `${releasesRoot}/_private/releases/${releaseId}/${kind}.json`

/**
 * No-clobber persistence: resolves false when the record already exists.
 * The write is conditional so a writer that commits between an existence check
 * and the put cannot be overwritten; immutable records stay immutable.
 */
export const persistReleaseRecord = async (
  env: Env,
  releaseId: string,
  kind: string,
  body: string,
): Promise<boolean> => {
  const releasesRoot = env.RELEASES_ROOT
  if (!releasesRoot) throw new Error('release records require RELEASES_ROOT')
  const key = releaseRecordKey(releasesRoot, releaseId, kind)
  const written = await env.NOTES_BUCKET.put(key, body, {onlyIf: {etagDoesNotMatch: '*'}})
  return written !== null
}

/** Protected read-only inspection of a stored record. */
export const readReleaseRecord = async (
  env: Env,
  releaseId: string,
  kind: string,
): Promise<string | null> => {
  const releasesRoot = env.RELEASES_ROOT
  if (!releasesRoot) throw new Error('release records require RELEASES_ROOT')
  return readText(env.NOTES_BUCKET, releaseRecordKey(releasesRoot, releaseId, kind))
}

export const releaseRecordExists = async (
  env: Env,
  releaseId: string,
  kind: string,
): Promise<boolean> =>
  (await readReleaseRecord(env, releaseId, kind)) !== null

/** Worker-computed target verification from actual R2 bytes. */
export const computeTargetInventorySha256 = async (
  env: Env,
  keys: readonly string[],
): Promise<string> => {
  const {createHash} = await import('node:crypto')
  const hash = createHash('sha256')
  for (const key of [...keys].sort()) {
    const object = await getObject(env.NOTES_BUCKET, key)
    if (object === null) throw new Error(`target verification encountered a missing object: ${key}`)
    // Hash the stored bytes. Decoding to text first would collapse distinct
    // binary assets onto identical replacement characters.
    const bytes = new Uint8Array(await object.arrayBuffer())
    hash.update(key)
    hash.update('\0')
    hash.update(createHash('sha256').update(bytes).digest('hex'))
    hash.update('\0')
  }
  return hash.digest('hex')
}

/** The release-configured guard: when set, only exact plan+lock requests mutate. */
export const isReleaseConfigured = (env: Env): boolean =>
  Boolean(env.RELEASES_ROOT && env.ACTIVE_RELEASE_POINTER_KEY && env.RELEASE_PUBLISH_TOKEN)

export const releaseLockKey = (env: Env): string | null => {
  const root = env.RELEASES_ROOT?.replace(/^\/+|\/+$/g, '')
  return root && root.split('/').every((segment) => segment && segment !== '.' && segment !== '..')
    ? `${root}/_private/active-release.lock.json`
    : null
}

export const readActiveLock = async (env: Env): Promise<{state?: string; release_id?: string; plan_sha256?: string} | null> => {
  const lockKey = releaseLockKey(env)
  if (!lockKey) return null
  const raw = await readJson<unknown>(env.NOTES_BUCKET, lockKey)
  if (!raw || typeof raw !== 'object') return null
  return raw as {state?: string; release_id?: string; plan_sha256?: string}
}
