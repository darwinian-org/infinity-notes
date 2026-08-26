import parseFrontMatter from 'front-matter'
import {analyzeMarkdown} from '@infinity-notes/markdown'
import {Note, ParsedNoteWithAnalysis} from './types'

export const markdownToSnippet = (markdown: string): string => {
  return analyzeMarkdown(markdown).snippetText
}

export const parseNoteWithAnalysis = (
  notePath: string,
  content: string,
): ParsedNoteWithAnalysis => {
  const {attributes, body} = parseFrontMatter<{
    title?: string
    snippet?: string
    type?: 'concept' | 'thread'
    parent?: string
    source_chapter?: number[]
    volume?: number
    status?: string
    cross_volume?: unknown
  }>(content)

  const analysis = analyzeMarkdown(body)
  const note: Note = {
    path: notePath,
    title: attributes.title || notePath,
    snippet: attributes.snippet || analysis.snippetText,
    markdown: body,
    linkedFromNotes: [],
  }

  if (attributes.type) note.type = attributes.type
  if (attributes.parent) note.parent = attributes.parent
  if (attributes.source_chapter) note.sourceChapter = attributes.source_chapter
  if ([1, 2, 3, 4].includes(attributes.volume || 0)) {
    note.volume = attributes.volume as 1 | 2 | 3 | 4
  }
  if (attributes.status === 'alias' || attributes.status === 'merged') {
    note.status = attributes.status
  }
  if (typeof attributes.cross_volume === 'boolean') {
    note.crossVolume = attributes.cross_volume
  }

  return {note, analysis}
}

export const parseNote = (notePath: string, content: string): Note =>
  parseNoteWithAnalysis(notePath, content).note
