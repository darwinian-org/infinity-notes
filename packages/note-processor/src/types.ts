export interface NotePreview {
  path: string
  title: string
  snippet: string
  type?: 'concept' | 'thread'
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
export const isCoverImagePath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.startsWith('assets/') &&
  !value.includes('\\') &&
  value.split('/').every((segment) => segment && segment !== '.' && segment !== '..')

export interface BookIndex {
  previews: NotePreview[]
  notes: Record<string, Note>
  concepts: NotePreview[]
  graph: Record<string, string[]>
}
