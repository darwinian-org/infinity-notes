import {Hono} from 'hono'
import type {Context} from 'hono'
import {cors} from 'hono/cors'
import {NotePreview, resolveNotePath} from '@infinity-notes/note-processor'
import {clearContextCache} from './chat/context'
import {chatRoute} from './chat/route'
import {missingConfig} from './config'
import {rebuildBook, rebuildCatalog} from './indexer'
import {
  basePrefixFor,
  contentEnvForBook,
  hasReleaseToken,
  mergedCatalog,
  parseReleasePointer,
  releasePointerKey,
  releaseTargetPrefix,
  withR2Prefix,
} from './releases'
import {getObject, listAllKeys, r2Key, readJson, writeJson} from './storage/r2'
import {Env} from './types'

const cacheHeaders = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400',
}

const catalogCacheHeaders = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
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
  return c.json(await mergedCatalog(c.env), 200, catalogCacheHeaders)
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

app.post('/api/releases/rebuild/:bookId', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized

  const body = await c.req.json().catch(() => null)
  const targetPrefix = releaseTargetPrefix(
    c.env,
    body && typeof body === 'object' ? (body as {prefix?: unknown}).prefix : undefined,
  )
  if (!targetPrefix) return c.json({error: {message: 'release prefix is invalid'}}, 400)

  const started = Date.now()
  const targetEnv = withR2Prefix(c.env, targetPrefix)
  const {noteCount} = await rebuildBook(targetEnv, c.req.param('bookId'))
  clearContextCache()
  return c.json({success: true, noteCount, duration: `${Date.now() - started}ms`})
})

app.get('/api/releases/active', async (c) => {
  const unauthorized = releaseUnauthorized(c)
  if (unauthorized) return unauthorized
  const pointerKey = releasePointerKey(c.env)
  if (!pointerKey || !parseReleasePointer(c.env, await readJson(c.env.NOTES_BUCKET, pointerKey))) {
    return c.json({error: {message: 'active release pointer is missing or invalid'}}, 503)
  }
  return c.json(await readJson(c.env.NOTES_BUCKET, pointerKey))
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
  const pointerKey = releasePointerKey(c.env)
  const pointer = await c.req.json().catch(() => null)
  const view = parseReleasePointer(c.env, pointer)
  if (!pointerKey || !view || view.basePrefix !== basePrefixFor(c.env)) {
    return c.json({error: {message: 'release pointer is invalid'}}, 400)
  }
  await writeJson(c.env.NOTES_BUCKET, pointerKey, pointer)
  clearContextCache()
  return c.json({success: true, layers: view.layers.length})
})

app.post('/api/books/:bookId/rebuild', async (c) => {
  const started = Date.now()
  let noteCount: number
  try {
    ({noteCount} = await rebuildBook(c.env, c.req.param('bookId')))
  } catch (error) {
    if (error instanceof Error && error.message === 'invalid cover image') {
      await rebuildCatalog(c.env)
      return c.json({error: {message: error.message}}, 400)
    }
    throw error
  }
  clearContextCache()

  return c.json({
    success: true,
    noteCount,
    duration: `${Date.now() - started}ms`,
  })
})

export default app
