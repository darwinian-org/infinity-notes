import {
  BookMeta,
  Note,
  NotePreview,
  resolveNotePath,
} from '@infinity-notes/note-processor'
import {fetchBooks, fetchNote, fetchPreviews} from './client'

let booksPromise: Promise<BookMeta[]> | undefined
const previewsCache: Record<string, NotePreview[]> = {}
const notesCache: Record<string, Record<string, Note>> = {}

const getCachedBooks = (): Promise<BookMeta[]> => {
  if (!booksPromise) {
    booksPromise = fetchBooks().catch((error) => {
      booksPromise = undefined
      throw error
    })
  }

  return booksPromise
}

export const getCachedBookMeta = async (
  bookId: string,
): Promise<BookMeta | null> =>
  (await getCachedBooks()).find((book) => book.id === bookId) ?? null

export const getCachedPreviews = async (bookId: string): Promise<NotePreview[]> => {
  if (!previewsCache[bookId]) {
    previewsCache[bookId] = await fetchPreviews(bookId)
  }

  return previewsCache[bookId]
}

export const getCachedNote = async (
  bookId: string,
  notePath: string,
): Promise<Note | null> => {
  notesCache[bookId] ||= {}

  if (!notesCache[bookId][notePath]) {
    let note = await fetchNote(bookId, notePath)
    if (!note) {
      const canonicalPath = resolveNotePath(
        notePath,
        await getCachedPreviews(bookId),
      )
      if (canonicalPath && canonicalPath !== notePath) {
        note = await fetchNote(bookId, canonicalPath)
      }
    }
    if (!note) return null
    notesCache[bookId][note.path] = note
    notesCache[bookId][notePath] = note
  }

  return notesCache[bookId][notePath]
}

export const populateNoteCache = (bookId: string, notes: Note[]) => {
  notesCache[bookId] ||= {}
  for (const note of notes) {
    notesCache[bookId][note.path] = note
  }
}

export const clearCaches = () => {
  booksPromise = undefined
  for (const key of Object.keys(previewsCache)) delete previewsCache[key]
  for (const key of Object.keys(notesCache)) delete notesCache[key]
}
