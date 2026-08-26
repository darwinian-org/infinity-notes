import {
  BookMeta,
  buildBookIndex,
  buildSearchIndex,
  isCoverImagePath,
  parseNoteWithAnalysis,
  resolveNotePathResult,
} from '@infinity-notes/note-processor'
import type {MarkdownAnalysis, MarkdownDiagnostic} from '@infinity-notes/markdown'
import {listAllKeys, r2Key, readJson, readText, writeJson} from './storage/r2'
import {Env} from './types'

export interface RebuildResult {
  noteCount: number
  diagnosticCount: number
  diagnostics: RebuildDiagnostic[]
}

export interface RebuildDiagnostic extends MarkdownDiagnostic {
  notePath: string
}

const assetPath = (source: string): string => {
  const cleanSource = source.split(/[?#]/, 1)[0]
  const segments = cleanSource
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
  if (segments[0] === 'assets') segments.shift()
  return segments.join('/')
}

const diagnosticOffset = (diagnostic: RebuildDiagnostic) =>
  diagnostic.position?.start.offset ?? Number.MAX_SAFE_INTEGER

const collectDiagnostics = (
  env: Env,
  bookId: string,
  analyses: ReadonlyMap<string, MarkdownAnalysis>,
  notes: Array<{path: string}>,
  assetKeys: ReadonlySet<string>,
): RebuildDiagnostic[] => {
  const diagnostics: RebuildDiagnostic[] = []

  for (const note of notes) {
    const analysis = analyses.get(note.path)
    if (!analysis) continue
    diagnostics.push(
      ...analysis.diagnostics.map((diagnostic) => ({...diagnostic, notePath: note.path})),
    )

    for (const link of analysis.links) {
      const resolution = resolveNotePathResult(link.target, notes)
      if (resolution.status === 'unresolved') {
        diagnostics.push({
          code: 'markdown/wiki-unresolved',
          severity: 'warning',
          message: `Unresolved wiki link: ${link.target}`,
          notePath: note.path,
          position: link.position,
        })
      } else if (resolution.status === 'ambiguous') {
        diagnostics.push({
          code: 'markdown/wiki-ambiguous',
          severity: 'warning',
          message: `Ambiguous wiki link ${link.target}: ${resolution.paths.join(', ')}`,
          notePath: note.path,
          position: link.position,
        })
      }
    }

    for (const image of analysis.images) {
      if (!image.isLocal) continue
      const path = assetPath(image.source)
      const key = r2Key(env, bookId, 'assets', path)
      if (!path || !assetKeys.has(key)) {
        diagnostics.push({
          code: 'markdown/image-missing-asset',
          severity: 'warning',
          message: `Missing local image asset: ${image.source}`,
          notePath: note.path,
          position: image.position,
        })
      }
    }
  }

  return diagnostics.sort(
    (left, right) =>
      left.notePath.localeCompare(right.notePath) ||
      diagnosticOffset(left) - diagnosticOffset(right) ||
      left.code.localeCompare(right.code),
  )
}

export const rebuildCatalog = async (env: Env): Promise<void> => {
  const keys = await listAllKeys(env.NOTES_BUCKET, `${r2Key(env)}/`)
  const metaKeys = keys.filter((key) => key.endsWith('/meta.json'))

  const books = (
    await Promise.all(metaKeys.map((key) => readJson<BookMeta>(env.NOTES_BUCKET, key)))
  )
    .filter(
      (book): book is BookMeta =>
        book !== null &&
        (book.coverImage === undefined || isCoverImagePath(book.coverImage)),
    )
    .sort((a, b) => a.title.localeCompare(b.title))

  await writeJson(env.NOTES_BUCKET, r2Key(env, '_catalog.json'), {books})
}

export const rebuildBook = async (
  env: Env,
  bookId: string,
): Promise<RebuildResult> => {
  const bucket = env.NOTES_BUCKET
  const prefix = `${r2Key(env, bookId, 'notes')}/`
  const keys = await listAllKeys(bucket, prefix)
  const markdownKeys = keys.filter((key) => key.endsWith('.md'))

  const noteEntries = (
    await Promise.all(
      markdownKeys.map(async (key) => {
        const content = await readText(bucket, key)
        if (!content) return null

        return {
          path: decodeURIComponent(key.replace(prefix, '').replace(/\.md$/, '')),
          content,
        }
      }),
    )
  ).filter((entry): entry is {path: string; content: string} => Boolean(entry))

  const parsedNotes = noteEntries.map((entry) =>
    parseNoteWithAnalysis(entry.path, entry.content),
  )
  const rawNotes = parsedNotes.map(({note}) => note)
  const analyses = new Map(
    parsedNotes.map(({note, analysis}) => [note.path, analysis]),
  )
  const index = buildBookIndex(rawNotes, analyses)
  const assetKeys = new Set(
    await listAllKeys(bucket, `${r2Key(env, bookId, 'assets')}/`),
  )
  const diagnostics = collectDiagnostics(
    env,
    bookId,
    analyses,
    rawNotes,
    assetKeys,
  )

  await writeJson(bucket, r2Key(env, bookId, '_previews.json'), index.previews)
  await bucket.put(
    r2Key(env, bookId, '_search_index.json'),
    buildSearchIndex(Object.values(index.notes), analyses),
  )
  await Promise.all(
    Object.entries(index.notes).map(([notePath, note]) =>
      writeJson(bucket, r2Key(env, bookId, '_notes', `${notePath}.json`), note),
    ),
  )

  const meta = await readJson<
    Omit<BookMeta, 'noteCount' | 'coverImage'> & {
      noteCount?: number
      coverImage?: unknown
    }
  >(
    bucket,
    r2Key(env, bookId, 'meta.json'),
  )

  if (meta) {
    if (meta.coverImage !== undefined && !isCoverImagePath(meta.coverImage)) {
      throw new Error('invalid cover image')
    }
    await writeJson(bucket, r2Key(env, bookId, 'meta.json'), {
      ...meta,
      noteCount: rawNotes.length,
    })
  }

  await rebuildCatalog(env)

  return {
    noteCount: rawNotes.length,
    diagnosticCount: diagnostics.length,
    diagnostics,
  }
}
