import {Hono} from 'hono'
import type {Context} from 'hono'
import {cors} from 'hono/cors'
import {NotePreview, resolveNotePath} from '@infinity-notes/note-processor'
import {clearContextCache} from './chat/context'
import {chatRoute} from './chat/route'
import {missingConfig} from './config'
import {rebuildBook, rebuildCatalog} from './indexer'
import {
  computeTargetInventorySha256,
  isReleaseConfigured,
  persistReleaseRecord,
  persistValidatedReleaseRecord,
  readActiveLock,
  readReleaseRecord,
  readValidatedReleaseRecord,
  recordSha256,
} from './release-records'
import {
  basePrefixFor,
  contentEnvForBook,
  hasReleaseToken,
  mergedCatalog,
  mergedCatalogForView,
  parseReleasePointer,
  prefixForBookInView,
  releasePointerKey,
  releaseTargetPrefix,
  withR2Prefix,
} from './releases'
import {getObject, listAllKeys, r2Key, readJson} from './storage/r2'
import {Env} from './types'

const cacheHeaders = {
  'Cache-Control': 'no-store',
}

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

const sha256Json = async (value: unknown): Promise<string> =>
  sha256(new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer)

type ReleaseLock = {
  schema_version: 1
  release_id: string
  target_prefix: string
  manifest_sha256: string
  pointer_before_sha256: string
  pointer_before_etag: string
  plan_sha256: string
}

type ReleaseClosure = {
  disposition: 'live-verified' | 'rollback-verified'
  plan_sha256: string
}

type ReleaseLockRecord = ReleaseLock & (
  | {state: 'held'}
  | {state: 'released'; closure: ReleaseClosure}
)

const sha256Pattern = /^[a-f0-9]{64}$/
const releaseIdPattern = /^[a-z0-9][a-z0-9-]{0,127}$/

const releaseLockKey = (env: Env): string | null => {
  const root = env.RELEASES_ROOT?.replace(/^\/+|\/+$/g, '')
  return root && root.split('/').every((segment) => segment && segment !== '.' && segment !== '..')
    ? `${root}/_private/active-release.lock.json`
    : null
}

const parseReleaseLock = (env: Env, value: unknown): ReleaseLock | null => {
  if (!value || typeof value !== 'object') return null
  const lock = value as Partial<ReleaseLock>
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
    !sha256Pattern.test(lock.plan_sha256)
  ) return null
  return lock as ReleaseLock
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

const sameReleaseLock = (left: ReleaseLock, right: ReleaseLock): boolean =>
  left.schema_version === right.schema_version &&
  left.release_id === right.release_id &&
  left.target_prefix === right.target_prefix &&
  left.manifest_sha256 === right.manifest_sha256 &&
  left.pointer_before_sha256 === right.pointer_before_sha256 &&
  left.pointer_before_etag === right.pointer_before_etag &&
  left.plan_sha256 === right.plan_sha256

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

const lockBindsActivePointer = async (
  lock: ReleaseLock,
  active: NonNullable<Awaited<ReturnType<typeof activeRelease>>>,
): Promise<boolean> =>
  lock.pointer_before_etag === active.etag &&
  lock.pointer_before_sha256 === await sha256Json(active.pointer)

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

type AcquireReleaseLockResult =
  | {status: 'acquired' | 'already-held'}
  | {status: 'conflict'; message: string}

const acquireReleaseLock = async (env: Env, lock: ReleaseLock): Promise<AcquireReleaseLockResult> => {
  const lockKey = releaseLockKey(env)
  if (!lockKey) return {status: 'conflict', message: 'release lock is not configured'}

  const existing = await env.NOTES_BUCKET.get(lockKey)
  if (existing) {
    let record: ReleaseLockRecord | null = null
    try {
      record = parseReleaseLockRecord(env, JSON.parse(await existing.text()))
    } catch {
      return {status: 'conflict', message: 'release lock is invalid'}
    }
    if (!record || record.state === 'held') {
      if (record && sameReleaseLock(record, lock)) return {status: 'already-held'}
      return {status: 'conflict', message: 'another release plan holds the publication lock'}
    }
    const restored = await env.NOTES_BUCKET.put(
      lockKey,
      JSON.stringify({...lock, state: 'held'}),
      {onlyIf: {etagMatches: existing.etag}},
    )
    return restored
      ? {status: 'acquired'}
      : {status: 'conflict', message: 'release lock changed while acquiring'}
  }

  const acquired = await env.NOTES_BUCKET.put(
    lockKey,
    JSON.stringify({...lock, state: 'held'}),
    {onlyIf: {etagDoesNotMatch: '*'}},
  )
  return acquired
    ? {status: 'acquired'}
    : {status: 'conflict', message: 'release lock changed while acquiring'}
}

type PlannedEntry = {key: string; bytes: number; sha256: string}

const parsePlannedEntries = (value: unknown, targetPrefix: string): PlannedEntry[] | null => {
  if (!Array.isArray(value)) return null
  const entries: PlannedEntry[] = []
  const keys = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object') return null
    const entry = item as Partial<PlannedEntry>
    if (
      typeof entry.key !== 'string' ||
      !entry.key.startsWith(`${targetPrefix}/`) ||
      keys.has(entry.key) ||
      !Number.isSafeInteger(entry.bytes) ||
      Number(entry.bytes) < 0 ||
      typeof entry.sha256 !== 'string' ||
      !sha256Pattern.test(entry.sha256)
    ) return null
    keys.add(entry.key)
    entries.push(entry as PlannedEntry)
  }
  return entries
}

const plannedInventorySha256 = (entries: PlannedEntry[]): Promise<string> =>
  recordSha256(entries.map((entry) => `${entry.key}\0${entry.sha256}\0`).join(''))

const releasePlan = async (env: Env, lock: ReleaseLock) => {
  const stored = await readValidatedReleaseRecord(env, lock.release_id, 'release/plan')
  if (!stored || stored.record.plan_sha256 !== lock.plan_sha256) return null
  const plannedEntries = parsePlannedEntries(stored.record.entries, lock.target_prefix)
  if (!plannedEntries || await plannedInventorySha256(plannedEntries) !== lock.plan_sha256) return null
  return {...stored, entries: plannedEntries}
}

const releaseActivationChain = async (env: Env, lock: ReleaseLock) => {
  const plan = await releasePlan(env, lock)
  if (!plan) return null
  const target = await readValidatedReleaseRecord(env, lock.release_id, 'release/target-verification')
  const activation = await readValidatedReleaseRecord(env, lock.release_id, 'release/activation')
  const routingBody = await readReleaseRecord(env, lock.release_id, 'resolved-routing')
  const catalogBody = await readReleaseRecord(env, lock.release_id, 'resolved-catalog')
  if (
    !target ||
    !activation ||
    routingBody === null ||
    catalogBody === null ||
    !predecessorIs(target.record, [plan.sha256]) ||
    target.record.plan_sha256 !== lock.plan_sha256 ||
    !predecessorIs(activation.record, [target.sha256]) ||
    activation.record.plan_sha256 !== lock.plan_sha256 ||
    activation.record.target_verification_sha256 !== target.sha256 ||
    activation.record.resolved_routing_sha256 !== await recordSha256(routingBody) ||
    activation.record.resolved_catalog_sha256 !== await recordSha256(catalogBody)
  ) return null
  return {plan, target, activation, routingBody, catalogBody}
}

const predecessorIs = (record: Record<string, unknown>, hashes: string[]): boolean =>
  JSON.stringify(record.predecessor_sha256s) === JSON.stringify(hashes)

const releaseArtifactBody = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`

const releaseHeldWithoutPointerCheck = async (env: Env, lock: ReleaseLock): Promise<boolean> =>
  Boolean(await heldReleaseLock(env, lock))

const releaseLockWithClosure = async (
  env: Env,
  lock: ReleaseLock,
  closure: ReleaseClosure,
): Promise<boolean> => {
  const held = await heldReleaseLock(env, lock)
  if (!held) {
    const key = releaseLockKey(env)
    const object = key ? await env.NOTES_BUCKET.get(key) : null
    if (!object) return false
    try {
      const record = parseReleaseLockRecord(env, JSON.parse(await object.text()))
      return Boolean(record?.state === 'released' && sameReleaseLock(record, lock) &&
        record.closure.disposition === closure.disposition && record.closure.plan_sha256 === closure.plan_sha256)
    } catch {
      return false
    }
  }
  return (await env.NOTES_BUCKET.put(
    held.key,
    JSON.stringify({...lock, state: 'released', closure}),
    {onlyIf: {etagMatches: held.object.etag}},
  )) !== null
}

const persistClosure = async (
  env: Env,
  record: Record<string, unknown>,
): Promise<{body: string; sha256: string}> => {
  const existing = await readValidatedReleaseRecord(env, String(record.release_id), 'release/closure')
  if (existing) {
    const expectedKeys = Object.keys(record)
    if (expectedKeys.some((key) => JSON.stringify(existing.record[key]) !== JSON.stringify(record[key]))) {
      throw new Error('immutable release closure conflicts with reconstructed evidence')
    }
    return existing
  }
  return persistValidatedReleaseRecord(env, record)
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
    worker_build_sha: c.env.WORKER_BUILD_SHA ?? null,
    worker_build_id: c.env.WORKER_BUILD_ID ?? null,
  }),
)

app.get('/api/books', async (c) => {
  return c.json(await mergedCatalog(c.env), 200, cacheHeaders)
})

app.get('/api/books/:bookId/previews', async (c) => {
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const previews = await readJson(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404)

  return c.json(previews, 200, cacheHeaders)
})

app.get('/api/books/:bookId/concepts', async (c) => {
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const previews = await readJson<NotePreview[]>(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404)

  const concepts = previews
    .filter((preview) => preview.type === 'concept')
    .sort((a, b) => a.title.localeCompare(b.title))

  return c.json(concepts, 200, cacheHeaders)
})

app.get('/api/books/:bookId/note/*', async (c) => {
  const bookId = c.req.param('bookId')
  const bookEnv = await contentEnvForBook(c.env, bookId)
  const prefix = `/api/books/${bookId}/note/`
  const notePath = decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))
  const exactNote = await readJson(
    bookEnv.NOTES_BUCKET,
    r2Key(bookEnv, bookId, '_notes', `${notePath}.json`),
  )

  if (exactNote) return c.json(exactNote, 200, cacheHeaders)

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

  if (!resolvedNote) return c.json({error: {message: 'unknown note'}}, 404)

  return c.json(resolvedNote, 200, cacheHeaders)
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

const assetHeaders = {'Cache-Control': 'private, no-store'}
const unknownAsset = (c: Context<{Bindings: Env}>) =>
  c.json({error: {message: 'unknown asset'}}, 404, assetHeaders)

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
  const bytes = await object.arrayBuffer()
  if (await sha256(bytes) !== approved.sha256) return unknownAsset(c)

  return new Response(bytes, {
    headers: {
      ...assetHeaders,
      'Content-Type': approved.mime,
      ETag: object.httpEtag,
      'X-Content-Type-Options': 'nosniff',
    },
  })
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
  const acquired = await acquireReleaseLock(c.env, lock)
  if (acquired.status === 'conflict') return c.json({error: {message: acquired.message}}, 409)
  return c.json({success: true, held: true})
})

app.post('/api/releases/begin', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as {plan?: unknown; lock?: unknown} | null
  const lock = parseReleaseLock(c.env, body?.lock)
  const plan = body?.plan
  if (!lock || !plan || typeof plan !== 'object' || Array.isArray(plan)) {
    return c.json({error: {message: 'release begin requires a valid plan and lock'}}, 400)
  }
  const planRecord = plan as Record<string, unknown>
  if (
    planRecord.kind !== 'release/plan' ||
    planRecord.release_id !== lock.release_id ||
    planRecord.plan_sha256 !== lock.plan_sha256
  ) return c.json({error: {message: 'release plan does not match its lock'}}, 400)
  const entries = parsePlannedEntries(planRecord.entries, lock.target_prefix)
  if (!entries || await plannedInventorySha256(entries) !== lock.plan_sha256) {
    return c.json({error: {message: 'release plan inventory hash does not match its exact entries'}}, 400)
  }

  const active = await activeRelease(c.env)
  if (!active) return c.json({error: {message: 'active release pointer is missing or invalid'}}, 503)
  if (!await lockBindsActivePointer(lock, active)) {
    return c.json({error: {message: 'active release pointer changed after planning'}}, 409)
  }

  if ((await listAllKeys(c.env.NOTES_BUCKET, `${lock.target_prefix}/`)).length > 0) {
    return c.json({error: {message: 'release target is not empty at begin'}}, 409)
  }

  const lockKey = releaseLockKey(c.env)
  const currentLock = lockKey ? await c.env.NOTES_BUCKET.get(lockKey) : null
  if (currentLock) {
    let record: ReleaseLockRecord | null = null
    try {
      record = parseReleaseLockRecord(c.env, JSON.parse(await currentLock.text()))
    } catch {
      return c.json({error: {message: 'release lock is invalid'}}, 409)
    }
    if (!record || record.state === 'held') {
      if (!record || !sameReleaseLock(record, lock)) {
        return c.json({error: {message: 'another release plan holds the publication lock'}}, 409)
      }
    }
  }

  try {
    await persistValidatedReleaseRecord(c.env, {
      ...planRecord,
      pointer_before: active.pointer,
      target_prefix: lock.target_prefix,
      manifest_sha256: lock.manifest_sha256,
    })
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'release plan persistence failed'}}, 409)
  }
  const acquired = await acquireReleaseLock(c.env, lock)
  if (acquired.status === 'conflict') return c.json({error: {message: acquired.message}}, 409)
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
  const key = releaseLockKey(c.env)
  if (!key) return c.json({error: {message: 'release lock is not configured'}}, 503)
  const object = await c.env.NOTES_BUCKET.get(key)
  if (!object) return c.json({held: false, lock: null})
  try {
    const value = JSON.parse(await object.text())
    const record = parseReleaseLockRecord(c.env, value)
    if (record?.state === 'held') return c.json({held: true, lock: record})
    if (record?.state === 'released') return c.json({held: false, lock: record})
    return c.json({held: false, lock: value, recognized: false})
  } catch {
    return c.json({held: false, lock: null, malformed: true})
  }
})

app.post('/api/releases/lock/release', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  return c.json({error: {message: 'direct lock release is retired; use close or abort-before-apply so the Worker reconstructs immutable evidence'}}, 410)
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
  return c.json({success: true, noteCount, duration: `${Date.now() - started}ms`})
})

type UploadPlan = {schema_version: 1; status: 'planned'; releaseId: string; targetPrefix: string;
  bookIds: string[]; manifestSha256: string; pointerBeforeSha256: string; pointerBeforeEtag: string;
  planSha256: string; expectedInventory: Array<{key: string; bytes: number; sha256: string}>}

app.post('/api/releases/upload/:bookId', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as {plan?: unknown; lock?: unknown; files?: unknown} | null
  if (body?.lock && Array.isArray(body.files)) {
    const lock = parseReleaseLock(c.env, body.lock)
    if (!lock || !await assertHeldReleaseLock(c.env, lock)) {
      return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
    }
    const plan = await releasePlan(c.env, lock)
    if (!plan || plan.record.book_id !== c.req.param('bookId')) {
      return c.json({error: {message: 'persisted release plan is invalid for upload'}}, 409)
    }
    const expected = new Map(plan.entries.map((entry) => [entry.key, entry]))
    const seen = new Set<string>()
    for (const raw of body.files) {
      const file = raw as {key?: unknown; content_base64?: unknown}
      if (typeof file.key !== 'string' || typeof file.content_base64 !== 'string' || !expected.has(file.key) || seen.has(file.key)) {
        return c.json({error: {message: 'release upload file is outside plan or duplicated'}}, 400)
      }
      seen.add(file.key)
      let bytes: Uint8Array
      try {
        bytes = Uint8Array.from(atob(file.content_base64), (char) => char.charCodeAt(0))
      } catch {
        return c.json({error: {message: 'release upload base64 is invalid'}}, 400)
      }
      const entry = expected.get(file.key)!
      if (bytes.byteLength !== entry.bytes || await sha256(bytes.buffer as ArrayBuffer) !== entry.sha256) {
        return c.json({error: {message: 'release upload content does not match plan'}}, 400)
      }
      const created = await c.env.NOTES_BUCKET.put(file.key, bytes, {onlyIf: {etagDoesNotMatch: '*'}})
      if (!created) return c.json({error: {message: `release target object already exists: ${file.key}`}}, 409)
    }
    return c.json({success: true, uploaded: seen.size})
  }
  if (!body?.plan || typeof body.plan !== 'object' || !Array.isArray(body.files)) return c.json({error: {message: 'release upload requires plan and files'}}, 400)
  const plan = body.plan as Partial<UploadPlan>
  if (plan.schema_version !== 1 || plan.status !== 'planned' || typeof plan.releaseId !== 'string' ||
    typeof plan.targetPrefix !== 'string' || !releaseTargetPrefix(c.env, plan.targetPrefix) ||
    !Array.isArray(plan.bookIds) || !plan.bookIds.includes(c.req.param('bookId')) ||
    typeof plan.manifestSha256 !== 'string' || !sha256Pattern.test(plan.manifestSha256) ||
    typeof plan.pointerBeforeSha256 !== 'string' || !sha256Pattern.test(plan.pointerBeforeSha256) ||
    typeof plan.pointerBeforeEtag !== 'string' || typeof plan.planSha256 !== 'string' || !sha256Pattern.test(plan.planSha256) ||
    !Array.isArray(plan.expectedInventory)) return c.json({error: {message: 'release plan is invalid for upload'}}, 400)
  const {status: _status, planSha256: _hash, ...core} = plan
  if (await sha256Json(core) !== plan.planSha256) return c.json({error: {message: 'release plan binding mismatch'}}, 409)
  const lock: ReleaseLock = {schema_version: 1, release_id: plan.releaseId, target_prefix: plan.targetPrefix,
    manifest_sha256: plan.manifestSha256, pointer_before_sha256: plan.pointerBeforeSha256,
    pointer_before_etag: plan.pointerBeforeEtag, plan_sha256: plan.planSha256}
  if (!await assertHeldReleaseLock(c.env, lock)) return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)
  const expected = new Map(plan.expectedInventory.map((entry) => [entry.key, entry]))
  for (const raw of body.files) {
    const file = raw as {key?: unknown; content_base64?: unknown}
    if (typeof file.key !== 'string' || typeof file.content_base64 !== 'string' || !expected.has(file.key)) return c.json({error: {message: 'release upload file is outside plan'}}, 400)
    let bytes: Uint8Array
    try { bytes = Uint8Array.from(atob(file.content_base64), (char) => char.charCodeAt(0)) } catch { return c.json({error: {message: 'release upload base64 is invalid'}}, 400) }
    const entry = expected.get(file.key)!
    if (bytes.byteLength !== entry.bytes || await sha256(bytes.buffer as ArrayBuffer) !== entry.sha256) return c.json({error: {message: 'release upload content does not match plan'}}, 400)
    await c.env.NOTES_BUCKET.put(file.key, bytes)
  }
  return c.json({success: true})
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

app.post('/api/releases/verify-target', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as {lock?: unknown} | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock) return c.json({error: {message: 'release lock is invalid'}}, 400)
  if (!await assertHeldReleaseLock(c.env, lock)) {
    return c.json({error: {message: 'target verification requires the exact held pre-activation lock'}}, 409)
  }
  const plan = await releasePlan(c.env, lock)
  if (!plan) return c.json({error: {message: 'persisted release plan is missing or invalid'}}, 409)

  const plannedKeys = [...plan.entries.map((entry) => entry.key)].sort()
  const actualKeys = await listAllKeys(c.env.NOTES_BUCKET, `${lock.target_prefix}/`)
  if (JSON.stringify(actualKeys) !== JSON.stringify(plannedKeys)) {
    return c.json({error: {message: 'release target inventory does not exactly match the persisted plan'}}, 409)
  }
  for (const entry of plan.entries) {
    const object = await getObject(c.env.NOTES_BUCKET, entry.key)
    if (!object) return c.json({error: {message: `release target is missing ${entry.key}`}}, 409)
    const bytes = await object.arrayBuffer()
    if (bytes.byteLength !== entry.bytes || await sha256(bytes) !== entry.sha256) {
      return c.json({error: {message: `release target bytes do not match the plan for ${entry.key}`}}, 409)
    }
  }
  const targetInventorySha256 = await computeTargetInventorySha256(c.env, actualKeys)
  try {
    const persisted = await persistValidatedReleaseRecord(c.env, {
      schema_version: 1,
      kind: 'release/target-verification',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [plan.sha256],
      plan_sha256: lock.plan_sha256,
      target_inventory_sha256: targetInventorySha256,
      source: 'worker-r2-bytes',
    })
    return c.json({success: true, target_inventory_sha256: targetInventorySha256, record_sha256: persisted.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'target verification persistence failed'}}, 409)
  }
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
  const plan = lock ? await releasePlan(c.env, lock) : null
  const target = lock ? await readValidatedReleaseRecord(c.env, lock.release_id, 'release/target-verification') : null
  if (
    !plan ||
    !target ||
    !predecessorIs(target.record, [plan.sha256]) ||
    target.record.plan_sha256 !== lock.plan_sha256 ||
    !await releaseHeldWithoutPointerCheck(c.env, lock)
  ) return c.json({error: {message: 'release activation predecessor is missing or stale'}}, 409)
  const lastLayer = view.layers.at(-1)
  const expectedPreviousPointer = pointer && typeof pointer === 'object'
    ? {...pointer as Record<string, unknown>, layers: (pointer as {layers: unknown[]}).layers.slice(0, -1)}
    : null
  if (
    !lastLayer ||
    lastLayer.releaseId !== lock.release_id ||
    lastLayer.prefix !== lock.target_prefix ||
    lastLayer.manifestSha256 !== lock.manifest_sha256 ||
    !expectedPreviousPointer ||
    await sha256Json(expectedPreviousPointer) !== lock.pointer_before_sha256
  ) return c.json({error: {message: 'release lock is not held by this exact plan'}}, 409)

  let resolvedCatalog: Awaited<ReturnType<typeof mergedCatalogForView>>
  const resolvedRouting: Record<string, string> = {}
  try {
    resolvedCatalog = await mergedCatalogForView(c.env, view)
    for (const book of resolvedCatalog.books) {
      resolvedRouting[book.id] = await prefixForBookInView(c.env, view, book.id)
    }
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'proposed release view is invalid'}}, 409)
  }

  try {
    const routingBody = releaseArtifactBody({schema_version: 1, book_to_prefix: resolvedRouting})
    const catalogBody = releaseArtifactBody({schema_version: 1, books: resolvedCatalog.books})
    const resolvedRoutingSha256 = await recordSha256(routingBody)
    const resolvedCatalogSha256 = await recordSha256(catalogBody)
    const existingRouting = await readReleaseRecord(c.env, lock.release_id, 'resolved-routing')
    const existingCatalog = await readReleaseRecord(c.env, lock.release_id, 'resolved-catalog')
    if (existingRouting !== null && existingRouting !== routingBody) throw new Error('resolved routing conflicts with proposed activation')
    if (existingCatalog !== null && existingCatalog !== catalogBody) throw new Error('resolved catalog conflicts with proposed activation')
    if (existingRouting === null && !await persistReleaseRecord(c.env, lock.release_id, 'resolved-routing', routingBody)) {
      throw new Error('resolved routing changed while persisting')
    }
    if (existingCatalog === null && !await persistReleaseRecord(c.env, lock.release_id, 'resolved-catalog', catalogBody)) {
      throw new Error('resolved catalog changed while persisting')
    }

    const pointerAfterSha256 = await sha256Json(pointer)
    const active = await activeRelease(c.env)
    if (!active) throw new Error('active release pointer is missing or invalid')
    const activeSha256 = await sha256Json(active.pointer)
    if (activeSha256 === lock.pointer_before_sha256) {
      if (active.etag !== lock.pointer_before_etag) throw new Error('active release pointer changed after planning')
      const activated = await c.env.NOTES_BUCKET.put(
        pointerKey,
        JSON.stringify(pointer),
        {onlyIf: {etagMatches: lock.pointer_before_etag}},
      )
      if (!activated) throw new Error('active release pointer changed after planning')
      clearContextCache()
    } else if (activeSha256 !== pointerAfterSha256) {
      throw new Error('active release pointer does not match either side of this activation')
    }

    const activationRecord = {
      schema_version: 1,
      kind: 'release/activation',
      release_id: lock.release_id,
      predecessor_sha256s: [target.sha256],
      plan_sha256: lock.plan_sha256,
      target_verification_sha256: target.sha256,
      resolved_routing_sha256: resolvedRoutingSha256,
      resolved_catalog_sha256: resolvedCatalogSha256,
      pointer_after_sha256: pointerAfterSha256,
    }
    const existingActivation = await readValidatedReleaseRecord(c.env, lock.release_id, 'release/activation')
    let activation: {sha256: string}
    if (existingActivation) {
      if (Object.entries(activationRecord).some(([key, value]) =>
        JSON.stringify(existingActivation.record[key]) !== JSON.stringify(value))) {
        throw new Error('immutable activation record conflicts with reconstructed state')
      }
      activation = existingActivation
    } else {
      activation = await persistValidatedReleaseRecord(c.env, {...activationRecord, recorded_at: new Date().toISOString()})
    }
    return c.json({success: true, layers: view.layers.length, record_sha256: activation.sha256,
      resolved_routing_sha256: resolvedRoutingSha256, resolved_catalog_sha256: resolvedCatalogSha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'release activation persistence failed'}}, 409)
  }
})

app.post('/api/releases/verify-pages', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock || !await releaseHeldWithoutPointerCheck(c.env, lock)) {
    return c.json({error: {message: 'Pages verification requires the exact held release lock'}}, 409)
  }
  const chain = await releaseActivationChain(c.env, lock)
  if (!chain) return c.json({error: {message: 'release activation chain is missing or stale'}}, 409)
  try {
    const persisted = await persistValidatedReleaseRecord(c.env, {
      schema_version: 1,
      kind: 'release/pages-verification',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [chain.activation.sha256],
      activation_sha256: chain.activation.sha256,
      deployment_url: body?.deployment_url,
      frontend_commit_sha256: body?.frontend_commit_sha256,
    })
    return c.json({success: true, record_sha256: persisted.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'Pages verification persistence failed'}}, 409)
  }
})

app.post('/api/releases/verify-live', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock || !await releaseHeldWithoutPointerCheck(c.env, lock)) {
    return c.json({error: {message: 'live verification requires the exact held release lock'}}, 409)
  }
  const chain = await releaseActivationChain(c.env, lock)
  if (!chain) return c.json({error: {message: 'release activation chain is missing or stale'}}, 409)
  try {
    const persisted = await persistValidatedReleaseRecord(c.env, {
      schema_version: 1,
      kind: 'release/live-verification',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [chain.activation.sha256],
      activation_sha256: chain.activation.sha256,
      live_matrix_sha256: body?.live_matrix_sha256,
      chat_probe_book_id: body?.chat_probe_book_id,
      chat_response_sha256: body?.chat_response_sha256,
    })
    return c.json({success: true, record_sha256: persisted.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'live verification persistence failed'}}, 409)
  }
})

app.post('/api/releases/abort-before-apply', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as {lock?: unknown} | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock || !await assertHeldReleaseLock(c.env, lock)) {
    return c.json({error: {message: 'abort requires the exact held pre-activation release lock'}}, 409)
  }
  const plan = await releasePlan(c.env, lock)
  if (!plan) return c.json({error: {message: 'persisted release plan is missing or invalid'}}, 409)
  if ((await listAllKeys(c.env.NOTES_BUCKET, `${lock.target_prefix}/`)).length !== 0) {
    return c.json({error: {message: 'abort-before-apply refused because the target has remote mutations'}}, 409)
  }
  try {
    const rollback = await persistValidatedReleaseRecord(c.env, {
      schema_version: 1,
      kind: 'release/rollback-verification',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [plan.sha256],
      plan_sha256: lock.plan_sha256,
      restored_pointer_sha256: lock.pointer_before_sha256,
      target_mutation_count: 0,
      mode: 'abort-before-apply',
    })
    const closure = await persistClosure(c.env, {
      schema_version: 1,
      kind: 'release/closure',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [rollback.sha256],
      plan_sha256: lock.plan_sha256,
      rollback_verification_sha256: rollback.sha256,
      disposition: 'rollback-verified',
    })
    if (!await releaseLockWithClosure(c.env, lock, {disposition: 'rollback-verified', plan_sha256: lock.plan_sha256})) {
      return c.json({error: {message: 'rollback closure persisted but the release lock changed before release'}}, 409)
    }
    return c.json({success: true, disposition: 'rollback-verified', closure_sha256: closure.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'abort closure persistence failed'}}, 409)
  }
})

app.post('/api/releases/rollback', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock || !await releaseHeldWithoutPointerCheck(c.env, lock)) {
    return c.json({error: {message: 'rollback requires the exact held release lock'}}, 409)
  }
  if (typeof body?.pages_rollback_sha256 !== 'string' || !sha256Pattern.test(body.pages_rollback_sha256) ||
    typeof body.live_matrix_sha256 !== 'string' || !sha256Pattern.test(body.live_matrix_sha256)) {
    return c.json({error: {message: 'rollback requires Pages restoration and live-matrix evidence hashes'}}, 400)
  }
  const chain = await releaseActivationChain(c.env, lock)
  const active = await activeRelease(c.env)
  const pointerKey = releasePointerKey(c.env)
  const pointerBefore = chain?.plan.record.pointer_before
  const priorView = parseReleasePointer(c.env, pointerBefore)
  const currentView = active && parseReleasePointer(c.env, active.pointer)
  const currentLayer = currentView?.layers.at(-1)
  if (!chain || !active || !pointerKey || !priorView || currentLayer?.releaseId !== lock.release_id) {
    return c.json({error: {message: 'rollback predecessor or active release state is missing or stale'}}, 409)
  }
  const restored = await c.env.NOTES_BUCKET.put(pointerKey, JSON.stringify(pointerBefore), {onlyIf: {etagMatches: active.etag}})
  if (!restored || await sha256Json(pointerBefore) !== lock.pointer_before_sha256) {
    return c.json({error: {message: 'rollback could not restore the exact prior pointer'}}, 409)
  }
  clearContextCache()
  try {
    const persisted = await persistValidatedReleaseRecord(c.env, {
      schema_version: 1,
      kind: 'release/rollback-verification',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [chain.activation.sha256],
      plan_sha256: lock.plan_sha256,
      restored_pointer_sha256: lock.pointer_before_sha256,
      pages_rollback_sha256: body.pages_rollback_sha256,
      live_matrix_sha256: body.live_matrix_sha256,
      mode: 'post-activation-rollback',
    })
    return c.json({success: true, record_sha256: persisted.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'rollback verification persistence failed'}}, 409)
  }
})

app.post('/api/releases/close', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const body = await c.req.json().catch(() => null) as {lock?: unknown} | null
  const lock = parseReleaseLock(c.env, body?.lock)
  if (!lock) return c.json({error: {message: 'release lock is invalid'}}, 400)
  const plan = await releasePlan(c.env, lock)
  if (!plan) return c.json({error: {message: 'persisted release plan is missing or invalid'}}, 409)

  try {
    const rollback = await readValidatedReleaseRecord(c.env, lock.release_id, 'release/rollback-verification')
    if (rollback) {
      const activation = await readValidatedReleaseRecord(c.env, lock.release_id, 'release/activation')
      const expectedPredecessor = activation?.sha256 ?? plan.sha256
      const active = await activeRelease(c.env)
      if (!predecessorIs(rollback.record, [expectedPredecessor]) ||
        rollback.record.plan_sha256 !== lock.plan_sha256 ||
        rollback.record.restored_pointer_sha256 !== lock.pointer_before_sha256 ||
        !active || await sha256Json(active.pointer) !== lock.pointer_before_sha256) {
        return c.json({error: {message: 'rollback verification does not reconstruct the restored release state'}}, 409)
      }
      const closure = await persistClosure(c.env, {
        schema_version: 1,
        kind: 'release/closure',
        release_id: lock.release_id,
        recorded_at: new Date().toISOString(),
        predecessor_sha256s: [rollback.sha256],
        plan_sha256: lock.plan_sha256,
        rollback_verification_sha256: rollback.sha256,
        disposition: 'rollback-verified',
      })
      if (!await releaseLockWithClosure(c.env, lock, {disposition: 'rollback-verified', plan_sha256: lock.plan_sha256})) {
        return c.json({error: {message: 'rollback closure persisted but the release lock changed before release'}}, 409)
      }
      return c.json({success: true, disposition: 'rollback-verified', closure_sha256: closure.sha256})
    }

    if (!await releaseHeldWithoutPointerCheck(c.env, lock)) {
      return c.json({error: {message: 'close requires the exact held release lock'}}, 409)
    }
    const chain = await releaseActivationChain(c.env, lock)
    const pages = await readValidatedReleaseRecord(c.env, lock.release_id, 'release/pages-verification')
    const live = await readValidatedReleaseRecord(c.env, lock.release_id, 'release/live-verification')
    const active = await activeRelease(c.env)
    const activeView = active && parseReleasePointer(c.env, active.pointer)
    const activeLayer = activeView?.layers.at(-1)
    if (!chain || !pages || !live ||
      !predecessorIs(pages.record, [chain.activation.sha256]) ||
      !predecessorIs(live.record, [chain.activation.sha256]) ||
      pages.record.activation_sha256 !== chain.activation.sha256 ||
      live.record.activation_sha256 !== chain.activation.sha256 ||
      activeLayer?.releaseId !== lock.release_id || activeLayer.prefix !== lock.target_prefix ||
      activeLayer.manifestSha256 !== lock.manifest_sha256) {
      return c.json({error: {message: 'live release closure chain is incomplete or stale'}}, 409)
    }
    const closure = await persistClosure(c.env, {
      schema_version: 1,
      kind: 'release/closure',
      release_id: lock.release_id,
      recorded_at: new Date().toISOString(),
      predecessor_sha256s: [pages.sha256, live.sha256],
      plan_sha256: lock.plan_sha256,
      target_verification_sha256: chain.target.sha256,
      activation_sha256: chain.activation.sha256,
      resolved_routing_sha256: chain.activation.record.resolved_routing_sha256,
      resolved_catalog_sha256: chain.activation.record.resolved_catalog_sha256,
      pages_verification_sha256: pages.sha256,
      live_verification_sha256: live.sha256,
      disposition: 'live-verified',
    })
    if (!await releaseLockWithClosure(c.env, lock, {disposition: 'live-verified', plan_sha256: lock.plan_sha256})) {
      return c.json({error: {message: 'live closure persisted but the release lock changed before release'}}, 409)
    }
    return c.json({success: true, disposition: 'live-verified', closure_sha256: closure.sha256})
  } catch (error) {
    return c.json({error: {message: error instanceof Error ? error.message : 'release closure reconstruction failed'}}, 409)
  }
})

// Legacy direct-rebuild entrypoint. In release-configured mode this path is
// a production bypass: it is refused unless the caller carries the release
// token and the exact held plan/lock for this book.
app.post('/api/books/:bookId/rebuild', async (c) => {
  if (isReleaseConfigured(c.env)) {
    return c.json({error: {message: 'direct rebuild is disabled in release-configured mode; use the immutable release protocol'}}, 403)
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
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const lock = await readActiveLock(c.env)
  const releaseId = c.req.query('release_id') ?? lock?.release_id
  const closureRecord = releaseId
    ? await readValidatedReleaseRecord(c.env, releaseId, 'release/closure')
    : null
  const closurePresent = closureRecord !== null
  const lockClosure = lock && typeof (lock as Record<string, unknown>).closure === 'object'
    ? (lock as Record<string, unknown>).closure as Record<string, unknown> : null
  const closureReference = closureRecord && lock?.state === 'released' && lock.release_id === releaseId
    && lockClosure?.disposition === closureRecord.record.disposition
    && lockClosure?.plan_sha256 === closureRecord.record.plan_sha256
    && lock.plan_sha256 === closureRecord.record.plan_sha256
    ? {release_id: releaseId, disposition: closureRecord.record.disposition,
      closure_sha256: closureRecord.sha256, plan_sha256: closureRecord.record.plan_sha256}
    : null
  const kinds = ['release/plan', 'release/target-verification', 'release/activation',
    'release/pages-verification', 'release/live-verification', 'release/rollback-verification', 'release/closure']
  const records = releaseId
    ? Object.fromEntries(await Promise.all(kinds.map(async (kind) => [kind, await readReleaseRecord(c.env, releaseId, kind) !== null])))
    : null
  return c.json({
    release_configured: isReleaseConfigured(c.env),
    lock: lock === null ? null : {
      state: lock.state ?? 'unknown',
      release_id: lock.release_id ?? null,
      plan_sha256: lock.plan_sha256 ?? null,
    },
    holder_has_immutable_closure: closurePresent,
    closure_reference: closureReference,
    release_id: releaseId ?? null,
    records,
    deployment_identity: {
      worker_commit_sha: c.env.WORKER_BUILD_SHA ?? null,
      worker_build_id: c.env.WORKER_BUILD_ID ?? null,
    },
  })
})

export default app
