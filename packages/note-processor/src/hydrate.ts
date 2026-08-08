import {backlinkNames} from './markdown'
import {resolveNotePath} from './resolve'
import {Note, NotePreview} from './types'
import type {MarkdownAnalysis} from '@infinity-notes/markdown'

const NOTE_INDEX_NAME = 'Welcome'

export const noteToNotePreview = (note: Note): NotePreview => {
  const preview: NotePreview = {
    path: note.path,
    title: note.title,
    snippet: note.snippet,
  }

  if (note.type) preview.type = note.type
  if (note.volume) preview.volume = note.volume
  if (note.status) preview.status = note.status
  if (note.crossVolume !== undefined) preview.crossVolume = note.crossVolume

  return preview
}

export const getBreadcrumbChain = (note: Note, allNotes: Note[]): NotePreview[] => {
  const chain: NotePreview[] = []
  const visited = new Set<string>()
  let current = note

  while (current.parent) {
    visited.add(current.path)

    const parentPath = resolveNotePath(current.parent, allNotes)
    if (!parentPath || visited.has(parentPath)) break

    const parent = allNotes.find((candidate) => candidate.path === parentPath)
    if (!parent) break

    chain.unshift(noteToNotePreview(parent))
    current = parent
  }

  return chain
}

export const hydrateNote = (
  note: Note,
  allNotes: Note[],
  analyses?: ReadonlyMap<string, MarkdownAnalysis>,
): Note => {
  const linkedFromNotes = allNotes
    .filter((candidate) => candidate !== note && candidate.path !== NOTE_INDEX_NAME)
    .filter((candidate) =>
      (analyses?.get(candidate.path)?.links.map(({target}) => target) ??
        backlinkNames(candidate.markdown)).some(
        (linkName) => resolveNotePath(linkName, allNotes) === note.path,
      ),
    )
    .map(noteToNotePreview)

  return {
    ...note,
    linkedFromNotes,
    breadcrumb: getBreadcrumbChain(note, allNotes),
  }
}
