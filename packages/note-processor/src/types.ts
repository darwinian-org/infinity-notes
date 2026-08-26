export interface NotePreview {
  path: string
  title: string
  snippet: string
  type?: 'concept' | 'thread'
  volume?: 1 | 2 | 3 | 4
  status?: 'alias' | 'merged'
  crossVolume?: boolean
}

export interface Note extends NotePreview {
  markdown: string
  linkedFromNotes: NotePreview[]
  parent?: string
  sourceChapter?: number[]
  breadcrumb?: NotePreview[]
}

export interface BookMeta {
  id: string
  title: string
  authors: string[]
  description: string
  noteCount: number
  coverImage?: string
}

/**
 * Covers are always served from the owning book's manifest-backed assets tree.
 * This deliberately excludes URLs, traversal, and Windows-style paths before
 * metadata reaches a client-side asset resolver.
 */
export const isCoverImagePath = (value: unknown): value is string => {
  if (
    typeof value !== 'string' ||
    !value.startsWith('assets/') ||
    value.includes('\\')
  ) return false

  const segments = value.split('/')
  try {
    return segments.every((segment) => {
      const decoded = decodeURIComponent(segment)
      return (
        decoded.length > 0 &&
        decoded !== '.' &&
        decoded !== '..' &&
        !decoded.includes('/') &&
        !decoded.includes('\\')
      )
    })
  } catch {
    return false
  }
}

export interface BookIndex {
  previews: NotePreview[]
  notes: Record<string, Note>
  concepts: NotePreview[]
  graph: Record<string, string[]>
}

export interface ParsedNoteWithAnalysis {
  note: Note
  analysis: MarkdownAnalysis
}
import type {MarkdownAnalysis} from '@infinity-notes/markdown'
