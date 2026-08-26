// Immutable release-record storage for the Worker. Historical records live
// beneath `<releases-root>/_private/releases/<release-id>/` and are written
// only through no-clobber conditional puts; only the active-lock pointer is
// conditionally mutable. Imported from release-ops so local planning and
// Worker construction share one contract surface with no Node-only needs.
import {getObject, readJson, readText} from './storage/r2'
import {Env} from './types'
import {validateReleaseRecord} from '@infinity-notes/release-ops/contracts'

export interface ReleaseRecordEnvelope {
  schema_version: unknown
  kind: unknown
  release_id: unknown
}

export const releaseRecordKey = (releasesRoot: string, releaseId: string, kind: string): string =>
  `${releasesRoot}/_private/releases/${releaseId}/${kind}.json`

/** No-clobber persistence: resolves false when the record already exists. */
export const persistReleaseRecord = async (
  env: Env,
  releaseId: string,
  kind: string,
  body: string,
): Promise<boolean> => {
  const releasesRoot = env.RELEASES_ROOT
  if (!releasesRoot) throw new Error('release records require RELEASES_ROOT')
  const key = releaseRecordKey(releasesRoot, releaseId, kind)
  const created = await env.NOTES_BUCKET.put(key, body, {onlyIf: {etagDoesNotMatch: '*'}})
  return created !== null
}

export const recordSha256 = async (body: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const readValidatedReleaseRecord = async (
  env: Env,
  releaseId: string,
  kind: string,
): Promise<{record: Record<string, unknown>; body: string; sha256: string} | null> => {
  const body = await readReleaseRecord(env, releaseId, kind)
  if (body === null) return null
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new Error(`${kind} is not valid JSON`)
  }
  const {problems, record} = validateReleaseRecord(value)
  if (problems.length || !record || record.release_id !== releaseId || record.kind !== kind) {
    throw new Error(`invalid ${kind}: ${problems.map((problem) => problem.detail).join('; ') || 'identity mismatch'}`)
  }
  return {record, body, sha256: await recordSha256(body)}
}

export const persistValidatedReleaseRecord = async (env: Env, record: Record<string, unknown>): Promise<{body: string; sha256: string}> => {
  const {problems} = validateReleaseRecord(record)
  if (problems.length) throw new Error(`invalid ${String(record.kind)}: ${problems.map((problem) => problem.detail).join('; ')}`)
  const body = `${JSON.stringify(record, null, 2)}\n`
  if (!await persistReleaseRecord(env, String(record.release_id), String(record.kind), body)) {
    throw new Error(`${String(record.kind)} already exists`)
  }
  return {body, sha256: await recordSha256(body)}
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
  const observations: string[] = []
  for (const key of [...keys].sort()) {
    const object = await getObject(env.NOTES_BUCKET, key)
    if (!object) throw new Error(`target verification encountered a missing object: ${key}`)
    const digest = await crypto.subtle.digest('SHA-256', await object.arrayBuffer())
    const objectSha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    observations.push(`${key}\0${objectSha256}\0`)
  }
  return recordSha256(observations.join(''))
}

/** The release-configured guard: when set, only exact plan+lock requests mutate. */
export const isReleaseConfigured = (env: Env): boolean =>
  Boolean(env.RELEASES_ROOT && env.ACTIVE_RELEASE_POINTER_KEY && env.RELEASE_PUBLISH_TOKEN)

export const readActiveLock = async (env: Env): Promise<{state?: string; release_id?: string; plan_sha256?: string} | null> => {
  const root = env.RELEASES_ROOT?.replace(/^\/+|\/+$/g, '')
  if (!root || root.split('/').some((segment) => !segment || segment === '.' || segment === '..')) return null
  const raw = await readJson<unknown>(env.NOTES_BUCKET, `${root}/_private/active-release.lock.json`)
  if (!raw || typeof raw !== 'object') return null
  return raw as {state?: string; release_id?: string; plan_sha256?: string}
}
