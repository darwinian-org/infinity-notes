// ABOUTME: Builds and loads the serialized full-text search index for a book
// ABOUTME: Wraps MiniSearch with fixed options so build and load always match

import MiniSearch, {type Options} from 'minisearch'
import {Note, NotePreview} from './types'
import {analyzeMarkdown, type MarkdownAnalysis} from '@infinity-notes/markdown'

export interface SearchHit extends NotePreview {
  score: number
}

interface SearchDocument extends Note {
  text: string
}

const SEARCH_INDEX_OPTIONS: Options<SearchDocument> = {
  idField: 'path',
  fields: ['title', 'text'],
  storeFields: ['path', 'title', 'snippet', 'type'],
  searchOptions: {boost: {title: 2}, fuzzy: 0.2, prefix: true},
}

export const buildSearchIndex = (
  notes: Note[],
  analyses?: ReadonlyMap<string, MarkdownAnalysis>,
): string => {
  const index = new MiniSearch(SEARCH_INDEX_OPTIONS)
  index.addAll(
    notes.map((note) => ({
      ...note,
      text: analyses?.get(note.path)?.plainText ?? analyzeMarkdown(note.markdown).plainText,
    })),
  )
  return JSON.stringify(index)
}

export const loadSearchIndex = (json: string): MiniSearch<SearchDocument> =>
  MiniSearch.loadJSON<SearchDocument>(json, SEARCH_INDEX_OPTIONS)

export const searchIndex = (
  index: MiniSearch<SearchDocument>,
  query: string,
  limit = 8,
): SearchHit[] =>
  index.search(query).slice(0, limit).map((result) => ({
    path: result.path,
    title: result.title,
    snippet: result.snippet,
    type: result.type,
    score: result.score,
  }))
