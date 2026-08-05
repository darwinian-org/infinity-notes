import {Hono} from 'hono'
import type {Context} from 'hono'
import {cors} from 'hono/cors'
import {NotePreview, resolveNotePath} from '@infinity-notes/note-processor'
import {clearContextCache} from './chat/context'
import {chatRoute} from './chat/route'
import {missingConfig} from './config'
import {rebuildBook, rebuildCatalog} from './indexer'
import {getObject, r2Key, readJson} from './storage/r2'
import {Env} from './types'

const cacheHeaders = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400',
}

const catalogCacheHeaders = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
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
  const catalog = await readJson(c.env.NOTES_BUCKET, r2Key(c.env, '_catalog.json'))
  if (!catalog) return c.json({books: []}, 200, catalogCacheHeaders)

  return c.json(catalog, 200, catalogCacheHeaders)
})

app.get('/api/books/:bookId/previews', async (c) => {
  const bookId = c.req.param('bookId')
  const previews = await readJson(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404)

  return c.json(previews, 200, cacheHeaders)
})

app.get('/api/books/:bookId/concepts', async (c) => {
  const bookId = c.req.param('bookId')
  const previews = await readJson<NotePreview[]>(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, '_previews.json'),
  )
  if (!previews) return c.json({error: {message: 'unknown book'}}, 404)

  const concepts = previews
    .filter((preview) => preview.type === 'concept')
    .sort((a, b) => a.title.localeCompare(b.title))

  return c.json(concepts, 200, cacheHeaders)
})

app.get('/api/books/:bookId/note/*', async (c) => {
  const bookId = c.req.param('bookId')
  const prefix = `/api/books/${bookId}/note/`
  const notePath = decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))
  const exactNote = await readJson(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, '_notes', `${notePath}.json`),
  )

  if (exactNote) return c.json(exactNote, 200, cacheHeaders)

  const previews = await readJson<NotePreview[]>(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, '_previews.json'),
  )
  const resolvedPath = previews ? resolveNotePath(notePath, previews) : null
  const resolvedNote = resolvedPath
    ? await readJson(
        c.env.NOTES_BUCKET,
        r2Key(c.env, bookId, '_notes', `${resolvedPath}.json`),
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

const sha256 = async (bytes: ArrayBuffer): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

app.get('/api/books/:bookId/assets/*', async (c) => {
  const bookId = c.req.param('bookId')
  const prefix = `/api/books/${bookId}/assets/`
  let assetPath: string
  try {
    assetPath = decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))
  } catch {
    return unknownAsset(c)
  }
  if (!safeAssetPath(assetPath)) return unknownAsset(c)
  const manifest = await activeAssets(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, '_asset-manifest.json'),
  )
  const approved = manifest?.get(assetPath)
  if (!approved) return unknownAsset(c)

  const object = await getObject(
    c.env.NOTES_BUCKET,
    r2Key(c.env, bookId, 'assets', assetPath),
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
