import {backlinkNames} from './markdown'
import {getBreadcrumbChain, noteToNotePreview} from './hydrate'
import {resolveNotePath} from './resolve'
import {BookIndex, Note, NotePreview} from './types'
import {analyzeMarkdown, type MarkdownAnalysis} from '@infinity-notes/markdown'

export const getConceptPreviews = (allNotes: Note[]): NotePreview[] => {
  return allNotes
    .filter((note) => note.type === 'concept')
    .map(noteToNotePreview)
    .sort((a, b) => a.title.localeCompare(b.title))
}

export const buildBookIndex = (
  allNotes: Note[],
  suppliedAnalyses?: ReadonlyMap<string, MarkdownAnalysis>,
): BookIndex => {
  const analyses =
    suppliedAnalyses ??
    new Map(allNotes.map((note) => [note.path, analyzeMarkdown(note.markdown)]))
  const previews = allNotes.map(noteToNotePreview)
  const graph = Object.fromEntries(
    allNotes.map((note) => [
      note.path,
      (analyses.get(note.path)?.links.map(({target}) => target) ??
        backlinkNames(note.markdown)).flatMap((linkName) => {
        const resolved = resolveNotePath(linkName, allNotes)
        return resolved ? [resolved] : []
      }),
    ]),
  )
  const linkedFromByPath = new Map<string, NotePreview[]>()
  for (const note of allNotes) linkedFromByPath.set(note.path, [])
  for (const source of allNotes) {
    if (source.path === 'Welcome') continue
    for (const targetPath of new Set(graph[source.path])) {
      if (targetPath !== source.path) {
        linkedFromByPath.get(targetPath)?.push(noteToNotePreview(source))
      }
    }
  }
  const notes = Object.fromEntries(
    allNotes.map((note) => [
      note.path,
      {
        ...note,
        linkedFromNotes: linkedFromByPath.get(note.path) ?? [],
        breadcrumb: getBreadcrumbChain(note, allNotes),
      },
    ]),
  )

  return {
    previews,
    notes,
    concepts: getConceptPreviews(allNotes),
    graph,
  }
}
