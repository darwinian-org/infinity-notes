import {Hono} from 'hono'
import type {Context} from 'hono'
import {cors} from 'hono/cors'
import {NotePreview, resolveNotePath} from '@infinity-notes/note-processor'
import {clearContextCache} from './chat/context'
import {chatRoute} from './chat/route'
import {missingConfig} from './config'
import {rebuildBook, rebuildCatalog} from './indexer'
import {isReleaseConfigured, persistReleaseRecord, readActiveLock, readReleaseRecord, releaseLockKey} from './release-records'
import {
  activePointerEtag,
  basePrefixFor,
  clearRuntimeCaches,
  contentEnvForBook,
  hasReleaseToken,
  mergedCatalog,
  parseBookIndex,
  parseReleasePointer,
  releasePointerKey,
  releaseTargetPrefix,
  withR2Prefix,
} from './releases'
import {validateReleaseRecord} from '@infinity-notes/release-ops/contracts'
import {getObject, listAllKeys, r2Key, readJson} from './storage/r2'
import {Env} from './types'

const noStoreHeaders = {
  'Cache-Control': 'no-store',
}

const jsonCacheHeaders = (etag: string | null): Record<string, string> =>
  etag
    ? {'Cache-Control': 'public, max-age=60, stale-while-revalidate=600', ETag: `"${etag}"`}
    : noStoreHeaders

const notModified = (c: Context<{Bindings: Env}>, etag: string | null): Response | null =>
  etag && c.req.header('if-none-match') === `"${etag}"`
    ? new Response(null, {status: 304, headers: jsonCacheHeaders(etag)})
    : null

const releaseUnauthorized = (c: Context<{Bindings: Env}>) => {
  if (!c.env.RELEASE_PUBLISH_TOKEN) {
    return c.json({error: {message: 'release publishing is not configured'}}, 503)
  }
  if (!hasReleaseToken(c.env, c.req.header('x-infinity-notes-release-token'))) {
    return c.json({error: {message: 'release token is invalid'}}, 401)
  }
  return null
}

const sha256 = async (bytes: ArrayBuffer): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export const sha256Json = async (value: unknown): Promise<string> =>
  sha256(new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer)

type ReleaseLock = {
  schema_version: 1
  release_id: string
  target_prefix: string
  manifest_sha256: string
  pointer_before_sha256: string
  pointer_before_etag: string
  plan_sha256: string
  source_provenance: ReleaseSourceProvenance
}

type ReleaseSourceProvenance =
  | {kind: 'walgit'; slug: string; sha: string; packet_sha256: string}
  | {kind: 'walgit-preservation'; slug: string; sha: string; record_sha256: string}
  | {kind: 'break-glass'; reason: string; event_id: string}

type ReleaseClosure = {
  disposition: 'live-verified' | 'rollback-verified'
  plan_sha256: string
}

type ReleaseLockRecord = ReleaseLock & (
  | {state: 'held'}
  | {state: 'released'; closure: ReleaseClosure}
)

type LegacyReleasedLockRecord = Omit<ReleaseLock, 'source_provenance'> & {
  state: 'released'
  closure: ReleaseClosure
}

const sha256Pattern = /^[a-f0-9]{64}$/
const releaseIdPattern = /^[a-z0-9][a-z0-9-]{0,127}$/
const sha1Pattern = /^[a-f0-9]{40}$/

const parseSourceProvenance = (value: unknown): ReleaseSourceProvenance | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort().join(',')
  if (
    record.kind === 'walgit' && keys === 'kind,packet_sha256,sha,slug' &&
    typeof record.slug === 'string' && releaseIdPattern.test(record.slug) &&
    typeof record.sha === 'string' && sha1Pattern.test(record.sha) &&
    typeof record.packet_sha256 === 'string' && sha256Pattern.test(record.packet_sha256)
  ) return record as ReleaseSourceProvenance
  if (
    record.kind === 'walgit-preservation' && keys === 'kind,record_sha256,sha,slug' &&
    typeof record.slug === 'string' && releaseIdPattern.test(record.slug) &&
    typeof record.sha === 'string' && sha1Pattern.test(record.sha) &&
    typeof record.record_sha256 === 'string' && sha256Pattern.test(record.record_sha256)
  ) return record as ReleaseSourceProvenance
  if (
    record.kind === 'break-glass' && keys === 'event_id,kind,reason' &&
    typeof record.reason === 'string' && record.reason.trim().length > 0 &&
    typeof record.event_id === 'string' && sha256Pattern.test(record.event_id)
  ) return record as ReleaseSourceProvenance
  return null
}

const parseReleaseLock = (env: Env, value: unknown): ReleaseLock | null => {
  if (!value || typeof value !== 'object') return null
  const lock = value as Partial<ReleaseLock>
  const provenance = parseSourceProvenance(lock.source_provenance)
  if (
    lock.schema_version !== 1 ||
    typeof lock.release_id !== 'string' ||
    !releaseIdPattern.test(lock.release_id) ||
    typeof lock.target_prefix !== 'string' ||
    !releaseTargetPrefix(env, lock.target_prefix) ||
    typeof lock.manifest_sha256 !== 'string' ||
    !sha256Pattern.test(lock.manifest_sha256) ||
    typeof lock.pointer_before_sha256 !== 'string' ||
    !sha256Pattern.test(lock.pointer_before_sha256) ||
    typeof lock.pointer_before_etag !== 'string' ||
    lock.pointer_before_etag.length === 0 ||
    typeof lock.plan_sha256 !== 'string' ||
    !sha256Pattern.test(lock.plan_sha256) ||
    !provenance
  ) return null
  return {...lock, source_provenance: provenance} as ReleaseLock
}

const parseReleaseClosure = (lock: ReleaseLock, value: unknown): ReleaseClosure | null => {
  if (!value || typeof value !== 'object') return null
  const closure = value as Partial<ReleaseClosure>
  return (
    (closure.disposition === 'live-verified' || closure.disposition === 'rollback-verified') &&
    closure.plan_sha256 === lock.plan_sha256
  ) ? closure as ReleaseClosure : null
}

const parseReleaseLockRecord = (env: Env, value: unknown): ReleaseLockRecord | null => {
  const lock = parseReleaseLock(env, value)
  if (!lock || !value || typeof value !== 'object') return null
  const state = (value as {state?: unknown}).state
  if (state === 'held') return {...lock, state}
  const closure = parseReleaseClosure(lock, (value as {closure?: unknown}).closure)
  return state === 'released' && closure ? {...lock, state, closure} : null
}

const parseLegacyReleasedLockRecord = (env: Env, value: unknown): LegacyReleasedLockRecord | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  if ('source_provenance' in record || record.state !== 'released') return null
  const legacy = {
    ...record,
    source_provenance: {
      kind: 'break-glass',
      reason: 'legacy parser sentinel',
      event_id: '0'.repeat(64),
    },
  }
  const parsed = parseReleaseLock(env, legacy)
  if (!parsed) return null
  const closure = parseReleaseClosure(parsed, record.closure)
  if (!closure) return null
  const {source_provenance: _ignored, ...withoutProvenance} = parsed
  void _ignored
  return {...withoutProvenance, state: 'released', closure}
}

const sameReleaseLock = (left: ReleaseLock, right: ReleaseLock): boolean =>
  left.schema_version === right.schema_version &&
  left.release_id === right.release_id &&
  left.target_prefix === right.target_prefix &&
  left.manifest_sha256 === right.manifest_sha256 &&
  left.pointer_before_sha256 === right.pointer_before_sha256 &&
  left.pointer_before_etag === right.pointer_before_etag &&
  left.plan_sha256 === right.plan_sha256 &&
  JSON.stringify(left.source_provenance) === JSON.stringify(right.source_provenance)

const activeRelease = async (env: Env) => {
  const pointerKey = releasePointerKey(env)
  if (!pointerKey) return null
  const object = await env.NOTES_BUCKET.get(pointerKey)
  if (!object) return null
  let pointer: unknown
  try {
    pointer = JSON.parse(await object.text())
  } catch {
    return null
  }
  if (!parseReleasePointer(env, pointer)) return null
  return {pointerKey, pointer, etag: object.etag, httpEtag: object.httpEtag}
}

// book_index evolves at activation and cannot be reconstructed from the
// incoming pointer, so it is projected out wherever pointer_before_sha256 is
// computed or compared: the lock binds the stable pointer shape only.
export const stablePointer = (pointer: unknown): Record<string, unknown> | null => {
  if (!pointer || typeof pointer !== 'object') return null
  const {book_index: _evolving, ...stable} = pointer as Record<string, unknown>
  return stable
}

const lockBindsActivePointer = async (
  lock: ReleaseLock,
  active: NonNullable<Awaited<ReturnType<typeof activeRelease>>>,
): Promise<boolean> =>
  lock.pointer_before_etag === active.etag &&
  lock.pointer_before_sha256 === await sha256Json(stablePointer(active.pointer))

const heldReleaseLock = async (env: Env, expected: ReleaseLock) => {
  const key = releaseLockKey(env)
  if (!key) return null
  const object = await env.NOTES_BUCKET.get(key)
  if (!object) return null
  let record: ReleaseLockRecord | null = null
  try {
    record = parseReleaseLockRecord(env, JSON.parse(await object.text()))
  } catch {
    return null
  }
  return record?.state === 'held' && sameReleaseLock(record, expected)
    ? {key, object, record}
    : null
}

const assertHeldReleaseLock = async (env: Env, expected: ReleaseLock): Promise<boolean> => {
  const held = await heldReleaseLock(env, expected)
  if (!held) return false
  const active = await activeRelease(env)
  return active ? lockBindsActivePointer(expected, active) : false
}

const app = new Hono<{Bindings: Env}>()

const isAllowedOrigin = (origin: string, allowed: string[]): boolean =>
  allowed.some((entry) =>
    entry.startsWith('*.') ? origin.endsWith(entry.slice(1)) : entry === origin,
  )

app.use(
  '/api/*',
  cors({
    origin: (origin, c) => {
      const allowed = c.env.ALLOWED_ORIGINS?.split(',') || ['*']
      if (allowed.includes('*')) return origin || '*'
      return origin && isAllowedOrigin(origin, allowed) ? origin : ''
    },
  }),
)

app.get('/api/health', (c) =>
  c.json({
    status: 'ok',
    chat: missingConfig(c.env, 'chat').length ? 'unconfigured' : 'ready',
  }),
)

app.get('/api/books', async (c) => {
  const etag = await activePointerEtag(c.env)
  const early304 = notModified(c, etag)
  if (early304) return early304
  return c.json(await mergedCatalog(c.env), 200, jsonCacheHeaders(etag))
})

app.get('/api/books/:bookId/previews', async (c) => {
  const etag = await activePointerEtag(c.env)
  const early304 = notModified(c, etag)
  if (early304) return early304
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const previews = await readJson(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404, noStoreHeaders)

  return c.json(previews, 200, jsonCacheHeaders(etag))
})

app.get('/api/books/:bookId/concepts', async (c) => {
  const etag = await activePointerEtag(c.env)
  const early304 = notModified(c, etag)
  if (early304) return early304
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const previews = await readJson<NotePreview[]>(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404, noStoreHeaders)

  const concepts = previews
    .filter((preview) => preview.type === 'concept')
    .sort((a, b) => a.title.localeCompare(b.title))

  return c.json(concepts, 200, jsonCacheHeaders(etag))
})

app.get('/api/books/:bookId/note/*', async (c) => {
  const etag = await activePointerEtag(c.env)
  const early304 = notModified(c, etag)
  if (early304) return early304
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const prefix = `/api/books/${bookId}/note/`
  const notePath = decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))
  const exactNote = await readJson(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_notes', `${notePath}.json`),
  )

  if (exactNote) return c.json(exactNote, 200, jsonCacheHeaders(etag))

  const previews = await readJson<NotePreview[]>(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_previews.json'),
  )
  const resolvedPath = previews ? resolveNotePath(notePath, previews) : null
  const resolvedNote = resolvedPath
    ? await readJson(
        bookEnv.NOTES_BUCKET,
        r2Key(bookEnv, bookId, '_notes', `${resolvedPath}.json`),
      )
    : null

  if (!resolvedNote) return c.json({error: {message: 'unknown note'}}, 404, noStoreHeaders)

  return c.json(resolvedNote, 200, jsonCacheHeaders(etag))
})

type ActiveAsset = {
  path: string
  sha256: string
  mime: string
}

const assetMimeByExtension: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const unknownAsset = (c: Context<{Bindings: Env}>) =>
  c.json({error: {message: 'unknown asset'}}, 404, noStoreHeaders)

const safeAssetPath = (path: string): boolean =>
  path.length > 0 &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  path.split('/').every((segment) => segment && segment !== '.' && segment !== '..')

const expectedAssetMime = (path: string): string | null => {
  const filename = path.slice(path.lastIndexOf('/') + 1)
  const extensionIndex = filename.lastIndexOf('.')
  if (extensionIndex < 0) return null
  return assetMimeByExtension[filename.slice(extensionIndex).toLowerCase()] ?? null
}

const activeAssets = async (
  bucket: R2Bucket,
  key: string,
): Promise<Map<string, ActiveAsset> | null> => {
  try {
    const manifest = await readJson<unknown>(bucket, key)
    if (
      !manifest ||
      typeof manifest !== 'object' ||
      (manifest as {schema_version?: unknown}).schema_version !== 1 ||
      !Array.isArray((manifest as {files?: unknown}).files)
    ) return null

    const approved = new Map<string, ActiveAsset>()
    for (const value of (manifest as {files: unknown[]}).files) {
      if (!value || typeof value !== 'object') return null
      const file = value as Partial<ActiveAsset>
      if (
        typeof file.path !== 'string' ||
        !safeAssetPath(file.path) ||
        typeof file.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(file.sha256) ||
        typeof file.mime !== 'string' ||
        expectedAssetMime(file.path) !== file.mime ||
        approved.has(file.path)
      ) return null
      approved.set(file.path, file as ActiveAsset)
    }
    return approved
  } catch {
    return null
  }
}

app.get('/api/books/:bookId/assets/*', async (c) => {
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const prefix = `/api/books/${bookId}/assets/`
  let assetPath: string
  try {
    assetPath = decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))
  } catch {
    return unknownAsset(c)
  }
  if (!safeAssetPath(assetPath)) return unknownAsset(c)
  const manifest = await activeAssets(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_asset-manifest.json'),
  )
  const approved = manifest?.get(assetPath)
  if (!approved) return unknownAsset(c)

  const object = await getObject(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, 'assets', assetPath),
  )

  if (!object) return unknownAsset(c)

  // Integrity is guaranteed upstream: publish-time hash verification plus the
  // manifest approval read above. The body streams straight from R2.
  const headers = {
    'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    'Content-Type': approved.mime,
    ETag: object.httpEtag,
    'X-Content-Type-Options': 'nosniff',
  }
  if (c.req.header('if-none-match') === object.httpEtag) {
    return new Response(null, {status: 304, headers})
  }
  return new Response(object.body, {headers})
})

app.post('/api/books/:bookId/chat', chatRoute)

app.post('/api/releases/lock/acquire', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const lock = parseReleaseLock(c.env, await c.req.json().catch(() => null))
  const lockKey = releaseLockKey(c.env)
  if (!lock || !lockKey) return c.json({error: {message: 'release lock is invalid'}}, 400)

  const active = await activeRelease(c.env)
  if (!active) return c.json({error: {message: 'active release pointer is missing or invalid'}}, 503)
  if (!await lockBindsActivePointer(lock, active)) {
    return c.json({error: {message: 'active release pointer changed after planning'}}, 409)
  }

  const existing = await c.env.NOTES_BUCKET.get(lockKey)
  if (existing) {
    let record: ReleaseLockRecord | null = null
    let legacyReleased: LegacyReleasedLockRecord | null = null
    try {
      const value = JSON.parse(await existing.text())
      record = parseReleaseLockRecord(c.env, value)
      legacyReleased = record ? null : parseLegacyReleasedLockRecord(c.env, value)
    } catch {
      return c.json({error: {message: 'release lock is invalid'}}, 409)
    }
    if ((!record && !legacyReleased) || record?.state === 'held') {
      if (record && sameReleaseLock(record, lock)) return c.json({success: true, held: true})
      return c.json({error: {message: 'another release plan holds the publication lock'}}, 409)
    }
    const restored = await c.env.NOTES_BUCKET.put(
      lockKey,
      JSON.stringify({...lock, state: 'held'}),
      {onlyIf: {etagMatches: existing.etag}},
    )
    if (!restored) return c.json({error: {message: 'release lock changed while acquiring'}}, 409)
    return c.json({success: true, held: true})
  }

  const acquired = await c.env.NOTES_BUCKET.put(
    lockKey,
    JSON.stringify({...lock, state: 'held'}),
    {onlyIf: {etagDoesNotMatch: '*'}},
  )
  if (!acquired) return c.json({error: {message: 'release lock changed while acquiring'}}, 409)
  return c.json({success: true, held: true})
})

app.post('/api/releases/lock/assert', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const lock = parseReleaseLock(c.env, await c.req.json().catch(() => null))
  if (!lock) return c.json({error: {message: 'release lock is invalid'}}, 400)
  if (!await assertHeldReleaseLock(c.env, lock)) {
    return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  }
  return c.json({success: true, held: true})
})

app.get('/api/releases/lock', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const lockKey = releaseLockKey(c.env)
  if (!lockKey) return c.json({error: {message: 'release lock is not configured'}}, 503)
  const object = await c.env.NOTES_BUCKET.get(lockKey)
  if (!object) return c.json({held: false, lock: null})
  let value: unknown
  try {
    value = JSON.parse(await object.text())
  } catch {
    return c.json({held: false, lock: null, malformed: true})
  }
  const record = parseReleaseLockRecord(c.env, value)
  if (record?.state === 'held') return c.json({held: true, lock: record})
  if (record?.state === 'released') return c.json({held: false, lock: record})
  // Unrecognized legacy shapes are surfaced verbatim for operator diagnosis.
  return c.json({held: false, lock: value, recognized: false})
})

app.post('/api/releases/lock/release', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null)
  const lock = parseReleaseLock(c.env, body && typeof body === 'object' ? (body as {lock?: unknown}).lock : null)
  const closure = lock && body && typeof body === 'object'
    ? parseReleaseClosure(lock, (body as {closure?: unknown}).closure)
    : null
  if (!lock || !closure) return c.json({error: {message: 'release lock closure is invalid'}}, 400)
  const held = await heldReleaseLock(c.env, lock)
  if (!held) return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  const active = await activeRelease(c.env)
  const activeView = active && parseReleasePointer(c.env, active.pointer)
  const lastLayer = activeView?.layers.at(-1)
  const closureMatchesPublication = closure.disposition === 'live-verified'
    ? lastLayer?.releaseId === lock.release_id &&
      lastLayer.prefix === lock.target_prefix &&
      lastLayer.manifestSha256 === lock.manifest_sha256
    : active && await sha256Json(stablePointer(active.pointer)) === lock.pointer_before_sha256
  if (!closureMatchesPublication) {
    return c.json({error: {message: 'release lock closure does not match the verified publication state'}}, 409)
  }
  const released = await c.env.NOTES_BUCKET.put(
    held.key,
    JSON.stringify({...lock, state: 'released', closure}),
    {onlyIf: {etagMatches: held.object.etag}},
  )
  if (!released) return c.json({error: {message: 'release lock changed while releasing'}}, 409)
  return c.json({success: true, released: true})
})

app.post('/api/releases/rebuild/:bookId', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized

  const body = await c.req.json().catch(() => null)
  const targetPrefix = releaseTargetPrefix(
    c.env,
    body && typeof body === 'object' ? (body as {prefix?: unknown}).prefix : undefined,
  )
  if (!targetPrefix) return c.json({error: {message: 'release prefix is invalid'}}, 400)
  const lock = parseReleaseLock(
    c.env,
    body && typeof body === 'object' ? (body as {lock?: unknown}).lock : undefined,
  )
  if (!lock || lock.target_prefix !== targetPrefix || !await assertHeldReleaseLock(c.env, lock)) {
    return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  }

  const started = Date.now()
  const targetEnv = withR2Prefix(c.env, targetPrefix)
  const {noteCount} = await rebuildBook(targetEnv, c.req.param('bookId'))
  clearContextCache()
  clearRuntimeCaches()
  return c.json({success: true, noteCount, duration: `${Date.now() - started}ms`})
})

type ReleaseUploadPlan = {
  schema_version: 1
  status: 'planned'
  releaseId: string
  targetPrefix: string
  bookIds: string[]
  manifestSha256: string
  pointerBeforeSha256: string
  pointerBeforeEtag: string
  planSha256: string
  sourceProvenance: ReleaseSourceProvenance
  expectedInventory: Array<{key: string, bytes: number, sha256: string}>
}

const contentTypeForKey = (key: string): string => {
  if (key.endsWith('.md')) return 'text/markdown; charset=utf-8'
  if (key.endsWith('.json')) return 'application/json; charset=utf-8'
  if (key.endsWith('.jpg') || key.endsWith('.jpeg')) return 'image/jpeg'
  if (key.endsWith('.png')) return 'image/png'
  if (key.endsWith('.webp')) return 'image/webp'
  if (key.endsWith('.svg')) return 'image/svg+xml'
  return 'application/octet-stream'
}

// Plan-bound raw content upload. The wrangler CLI and the Worker can disagree
// about which physical bucket a name resolves to, so release content enters
// production only through this endpoint: every byte must match the verified
// plan's expected inventory hash for the lock the caller holds.
app.post('/api/releases/upload/:bookId', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const bookId = c.req.param('bookId')
  const body = await c.req.json().catch(() => null)
  const plan = body && typeof body === 'object' ? (body as {plan?: unknown}).plan : null
  const files = body && typeof body === 'object' ? (body as {files?: unknown}).files : null
  if (!plan || typeof plan !== 'object' || !Array.isArray(files)) {
    return c.json({error: {message: 'release upload requires a plan and a files array'}}, 400)
  }
  const typed = plan as Partial<ReleaseUploadPlan>
  const provenance = parseSourceProvenance(typed.sourceProvenance)
  const inventoryValid = Array.isArray(typed.expectedInventory) && typed.expectedInventory.every((entry) =>
    entry && typeof entry === 'object' &&
    typeof (entry as {key?: unknown}).key === 'string' &&
    Number.isSafeInteger((entry as {bytes?: unknown}).bytes) &&
    sha256Pattern.test(String((entry as {sha256?: unknown}).sha256)))
  if (
    typed.schema_version !== 1 ||
    typed.status !== 'planned' ||
    typeof typed.releaseId !== 'string' ||
    typeof typed.targetPrefix !== 'string' ||
    !releaseTargetPrefix(c.env, typed.targetPrefix) ||
    !Array.isArray(typed.bookIds) ||
    !typed.bookIds.includes(bookId) ||
    typeof typed.manifestSha256 !== 'string' ||
    !sha256Pattern.test(typed.manifestSha256) ||
    typeof typed.pointerBeforeSha256 !== 'string' ||
    !sha256Pattern.test(typed.pointerBeforeSha256) ||
    typeof typed.pointerBeforeEtag !== 'string' ||
    typed.pointerBeforeEtag.length === 0 ||
    typeof typed.planSha256 !== 'string' ||
    !sha256Pattern.test(typed.planSha256) ||
    !provenance ||
    !inventoryValid
  ) {
    return c.json({error: {message: 'release plan is invalid for this upload'}}, 400)
  }

  const {status: planStatus, planSha256: planSha, ...immutable} = typed
  void planStatus
  void planSha
  const planDigest = await sha256Json(immutable)
  if (planDigest !== typed.planSha256) {
    return c.json({error: {message: 'release plan binding does not match its own hash'}}, 409)
  }
  const expectedLock: ReleaseLock = {
    schema_version: 1,
    release_id: typed.releaseId,
    target_prefix: typed.targetPrefix,
    manifest_sha256: typed.manifestSha256,
    pointer_before_sha256: typed.pointerBeforeSha256,
    pointer_before_etag: typed.pointerBeforeEtag,
    plan_sha256: typed.planSha256,
    source_provenance: provenance,
  }
  if (!await assertHeldReleaseLock(c.env, expectedLock)) {
    return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  }

  const expectedByKey = new Map(
    (typed.expectedInventory as ReleaseUploadPlan['expectedInventory']).map((entry) => [entry.key, entry]),
  )
  for (const file of files) {
    if (!file || typeof file !== 'object') {
      return c.json({error: {message: 'release upload file entries must be objects'}}, 400)
    }
    const candidate = file as {key?: unknown, content_base64?: unknown}
    if (typeof candidate.key !== 'string' || typeof candidate.content_base64 !== 'string') {
      return c.json({error: {message: 'release upload file requires key and content_base64'}}, 400)
    }
    const entry = expectedByKey.get(candidate.key)
    if (!entry) {
      return c.json({error: {message: `release upload key is not in the plan inventory: ${candidate.key}`}}, 400)
    }
    let bytes: Uint8Array
    try {
      bytes = Uint8Array.from(atob(candidate.content_base64), (ch) => ch.charCodeAt(0))
    } catch {
      return c.json({error: {message: `release upload content is not valid base64: ${candidate.key}`}}, 400)
    }
    if (bytes.byteLength !== entry.bytes || await sha256(bytes.buffer as ArrayBuffer) !== entry.sha256) {
      return c.json({error: {message: `release upload content does not match the plan inventory: ${candidate.key}`}}, 400)
    }
    await c.env.NOTES_BUCKET.put(candidate.key, bytes, {
      httpMetadata: {contentType: contentTypeForKey(candidate.key)},
    })
  }

  const expectedKeys = new Set(expectedByKey.keys())
  const present = (await listAllKeys(c.env.NOTES_BUCKET, `${typed.targetPrefix}/`))
    .filter((key) => expectedKeys.has(key))
  return c.json({
    success: true,
    uploaded: present.length,
    remaining: expectedKeys.size - present.length,
  })
})

app.get('/api/releases/active', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const active = await activeRelease(c.env)
  if (!active) {
    return c.json({error: {message: 'active release pointer is missing or invalid'}}, 503)
  }
  return c.json(active.pointer, 200, {
    ETag: active.httpEtag,
    'X-Infinity-Notes-Release-Pointer-Etag': active.etag,
  })
})

app.get('/api/releases/inventory', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const prefix = releaseTargetPrefix(c.env, c.req.query('prefix'))
  if (!prefix) return c.json({error: {message: 'release prefix is invalid'}}, 400)

  const keys = await listAllKeys(c.env.NOTES_BUCKET, `${prefix}/`)
  const entries = await Promise.all(keys.map(async (key) => {
    const object = await getObject(c.env.NOTES_BUCKET, key)
    if (!object) throw new Error('release inventory changed while reading')
    const bytes = await object.arrayBuffer()
    return {key, bytes: bytes.byteLength, sha256: await sha256(bytes)}
  }))
  return c.json({prefix, entries})
})

app.post('/api/releases/activate', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null)
  const pointer = body && typeof body === 'object' ? (body as {pointer?: unknown}).pointer : null
  const lock = parseReleaseLock(c.env, body && typeof body === 'object' ? (body as {lock?: unknown}).lock : null)
  const pointerKey = releasePointerKey(c.env)
  const view = parseReleasePointer(c.env, pointer)
  if (!pointerKey || !view || !lock || view.basePrefix !== basePrefixFor(c.env)) {
    return c.json({error: {message: 'release pointer is invalid'}}, 400)
  }
  const lastLayer = view.layers.at(-1)
  // The previous pointer is reconstructed from the incoming one minus its
  // last layer; stablePointer projects the evolving book_index out first.
  const stable = stablePointer(pointer)
  const expectedPreviousPointer = stable
    ? {...stable, layers: (pointer as {layers: unknown[]}).layers.slice(0, -1)}
    : null
  const rawIndex = (pointer as {book_index?: unknown}).book_index
  // Null reads as absent (see parseBookIndex); any other malformed shape —
  // including arrays — is rejected against the NEW pointer's layer bounds.
  if (rawIndex !== undefined) {
    const allowed = new Set([view.basePrefix, ...view.layers.map((layer) => layer.prefix)])
    if (parseBookIndex(rawIndex, allowed) === null) {
      return c.json({error: {message: 'release pointer book index is inconsistent with layers'}}, 400)
    }
  }
  if (
    !lastLayer ||
    lastLayer.releaseId !== lock.release_id ||
    lastLayer.prefix !== lock.target_prefix ||
    lastLayer.manifestSha256 !== lock.manifest_sha256 ||
    !expectedPreviousPointer ||
    await sha256Json(expectedPreviousPointer) !== lock.pointer_before_sha256 ||
    !await assertHeldReleaseLock(c.env, lock)
  ) return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)

  const activated = await c.env.NOTES_BUCKET.put(
    pointerKey,
    JSON.stringify(pointer),
    {onlyIf: {etagMatches: lock.pointer_before_etag}},
  )
  if (!activated) return c.json({error: {message: 'active release pointer changed after planning'}}, 409)
  clearContextCache()
  clearRuntimeCaches()
  return c.json({success: true, layers: view.layers.length})
})

// Legacy direct-rebuild entrypoint. In release-configured mode this path is
// a production bypass: it is refused unless the caller carries the release
// token and some plan's lock is currently held. The check does not bind the
// held lock to this :bookId, so one held lock authorizes any book.
app.post('/api/books/:bookId/rebuild', async (c) => {
  if (isReleaseConfigured(c.env)) {
    const authorized = c.req.header('x-release-token') === c.env.RELEASE_PUBLISH_TOKEN
      && (await readActiveLock(c.env))?.state === 'held'
    if (!authorized) {
      return c.json({error: {message: 'direct rebuild is disabled in release-configured mode; use the immutable release protocol'}}, 403)
    }
  }
  const started = Date.now()
  let result: Awaited<ReturnType<typeof rebuildBook>>
  try {
    result = await rebuildBook(c.env, c.req.param('bookId'))
  } catch (error) {
    if (error instanceof Error && error.message === 'invalid cover image') {
      await rebuildCatalog(c.env)
      return c.json({error: {message: error.message}}, 400)
    }
    throw error
  }
  const {noteCount, diagnosticCount, diagnostics} = result
  clearContextCache()
  clearRuntimeCaches()

  return c.json({
    success: true,
    noteCount,
    diagnosticCount,
    diagnostics,
    duration: `${Date.now() - started}ms`,
  })
})

// Protected read-only release inspection: lock holder, record presence,
// and closure state — the basis for client restart reconciliation without
// local plan files.
app.get('/api/releases/status', async (c) => {
  const lock = await readActiveLock(c.env)
  const closurePresent = lock?.release_id
    ? (await readReleaseRecord(c.env, lock.release_id, 'release/closure')) !== null
    : false
  return c.json({
    release_configured: isReleaseConfigured(c.env),
    lock: lock === null ? null : {
      state: lock.state ?? 'unknown',
      release_id: lock.release_id ?? null,
      plan_sha256: lock.plan_sha256 ?? null,
    },
    holder_has_immutable_closure: closurePresent,
  })
})

// Immutable release records are written only here: the key is derived from
// the record's own release id and kind, the body is serialized exactly as
// the release-ops client serializes it, and the write is conditional. An
// identical retry is idempotent; a conflicting retry is refused.
const serializeRecord = (record: Record<string, unknown>) => `${JSON.stringify(record, null, 2)}\n`
const textDigest = (text: string) => sha256(new TextEncoder().encode(text).buffer as ArrayBuffer)
const recordKindPattern = /^release\/[a-z-]+$/

app.post('/api/releases/record', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const releasesRoot = c.env.RELEASES_ROOT
  if (!releasesRoot) return c.json({error: {message: 'release records require RELEASES_ROOT'}}, 503)
  const body = await c.req.json().catch(() => null)
  const candidate = body && typeof body === 'object' ? (body as {record?: unknown}).record : null
  // Plans bind the Worker's digest of their upload plan; compute it here so
  // the contract can check the binding without carrying a hasher.
  const uploadPlan = candidate && typeof candidate === 'object' && (candidate as {kind?: unknown}).kind === 'release/plan'
    ? (candidate as {upload_plan?: unknown}).upload_plan
    : undefined
  const {problems, record} = validateReleaseRecord(candidate, uploadPlan !== undefined
    ? {uploadPlanDigest: await sha256Json(uploadPlan)}
    : {})
  if (problems.length > 0 || record === null) {
    return c.json({error: {message: 'release record is invalid', problems}}, 400)
  }
  const releaseId = String(record.release_id)
  const kind = String(record.kind)
  if (!recordKindPattern.test(kind)) return c.json({error: {message: 'release record kind is invalid'}}, 400)
  const backfill = c.req.query('backfill') === '1'

  if (kind === 'release/pre-chain') {
    if (!backfill) return c.json({error: {message: 'pre-chain records are written only by an explicit backfill'}}, 400)
    // A grandfathered release is one with no chain at all; any existing
    // record means this id is not pre-chain.
    const existing = await listAllKeys(c.env.NOTES_BUCKET, `${releasesRoot}/_private/releases/${releaseId}/`)
    const foreign = existing.filter((key) => !key.endsWith('/release/pre-chain.json'))
    if (foreign.length > 0) {
      return c.json({error: {message: 'release already has records; it is not pre-chain'}}, 409)
    }
  } else {
    if (backfill) return c.json({error: {message: 'backfill applies only to pre-chain records'}}, 400)
    const lock = await readActiveLock(c.env)
    if (!lock || lock.state !== 'held' || lock.release_id !== releaseId) {
      return c.json({error: {message: 'release lock is not held by this release'}}, 409)
    }
    if (kind === 'release/plan' && record.plan_sha256 !== lock.plan_sha256) {
      return c.json({error: {message: 'plan record does not match the plan the lock was taken for'}}, 409)
    }
  }

  const serialized = serializeRecord(record)
  const created = await persistReleaseRecord(c.env, releaseId, kind, serialized)
  if (created) return c.json({created: true, record_sha256: await textDigest(serialized)})
  const stored = await readReleaseRecord(c.env, releaseId, kind)
  if (stored === serialized) return c.json({created: false, record_sha256: await textDigest(stored)})
  return c.json({error: {message: 'a different record already exists for this release and kind'}}, 409)
})

app.get('/api/releases/record/:releaseId/:namespace/:name', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  if (!c.env.RELEASES_ROOT) return c.json({error: {message: 'release records require RELEASES_ROOT'}}, 503)
  const releaseId = c.req.param('releaseId')
  const kind = `${c.req.param('namespace')}/${c.req.param('name')}`
  if (!releaseIdPattern.test(releaseId) || !recordKindPattern.test(kind)) {
    return c.json({error: {message: 'release record reference is invalid'}}, 400)
  }
  const stored = await readReleaseRecord(c.env, releaseId, kind)
  if (stored === null) return c.json({error: {message: 'release record not found'}}, 404)
  return new Response(stored, {
    status: 200,
    headers: {'content-type': 'application/json; charset=utf-8', 'x-record-sha256': await textDigest(stored), ...noStoreHeaders},
  })
})

// Restores the pointer a release was planned against. Only that pointer is
// accepted: its stable digest must equal the held lock's pointer_before, so
// a rollback can never install an arbitrary pointer. Uploaded objects are
// left in place; the operation is idempotent once the pointer is restored.
app.post('/api/releases/rollback', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null)
  const lock = parseReleaseLock(c.env, body && typeof body === 'object' ? (body as {lock?: unknown}).lock : null)
  const pointer = body && typeof body === 'object' ? (body as {pointer?: unknown}).pointer : null
  const pointerKey = releasePointerKey(c.env)
  if (!lock || !pointerKey || !parseReleasePointer(c.env, pointer)) {
    return c.json({error: {message: 'rollback requires a valid lock and pointer'}}, 400)
  }
  if (!await heldReleaseLock(c.env, lock)) {
    return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  }
  if (await sha256Json(stablePointer(pointer)) !== lock.pointer_before_sha256) {
    return c.json({error: {message: 'rollback accepts only the pointer the lock was taken against'}}, 409)
  }
  const current = await activeRelease(c.env)
  if (!current) return c.json({error: {message: 'active release pointer is missing or invalid'}}, 503)
  if (JSON.stringify(current.pointer) === JSON.stringify(pointer)) {
    return c.json({restored: false, etag: current.etag})
  }
  const restored = await c.env.NOTES_BUCKET.put(pointerKey, JSON.stringify(pointer), {onlyIf: {etagMatches: current.etag}})
  if (!restored) return c.json({error: {message: 'active release pointer changed during rollback'}}, 409)
  clearContextCache()
  clearRuntimeCaches()
  return c.json({restored: true, etag: restored.etag})
})

export default app
