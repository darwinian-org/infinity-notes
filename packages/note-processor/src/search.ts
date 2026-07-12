// ABOUTME: Builds and loads the serialized full-text search index for a book
// ABOUTME: Wraps MiniSearch with fixed options so build and load always match

import MiniSearch, {type Options} from 'minisearch'
import {Note, NotePreview} from './types'

export interface SearchHit extends NotePreview {
  score: number
}

const SEARCH_INDEX_OPTIONS: Options<Note> = {
  idField: 'path',
  fields: ['title', 'markdown'],
  storeFields: ['path', 'title', 'snippet', 'type'],
  searchOptions: {boost: {title: 2}, fuzzy: 0.2, prefix: true},
}

export const buildSearchIndex = (notes: Note[]): string => {
  const index = new MiniSearch(SEARCH_INDEX_OPTIONS)
  index.addAll(notes)
  return JSON.stringify(index)
}

export const loadSearchIndex = (json: string): MiniSearch<Note> =>
  MiniSearch.loadJSON<Note>(json, SEARCH_INDEX_OPTIONS)

export const searchIndex = (
  index: MiniSearch<Note>,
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
