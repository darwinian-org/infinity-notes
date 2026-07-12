// ABOUTME: Tool definitions the chat model uses to retrieve book content
// ABOUTME: search_notes queries the BM25 index; read_note fetches note markdown

import {tool} from 'ai'
import {z} from 'zod'
import {Note, resolveNotePath} from '@infinity-notes/note-processor'
import {r2Key, readJson} from '../storage/r2'
import {Env} from '../types'
import {BookContext} from './context'

const readNote = (env: Env, bookId: string, path: string) =>
  readJson<Note>(env.NOTES_BUCKET, r2Key(env, bookId, '_notes', `${path}.json`))

export const makeChatTools = (env: Env, bookId: string, context: BookContext) => ({
  search_notes: tool({
    description:
      'Full-text keyword search over all notes of this book. Returns up to 8 matches with path, title, and snippet.',
    inputSchema: z.object({
      query: z.string().describe('Keywords to search for'),
    }),
    execute: async ({query}) => context.search(query),
  }),
  read_note: tool({
    description:
      'Read the full markdown of one note by its path, as shown in the note list or search results.',
    inputSchema: z.object({path: z.string()}),
    execute: async ({path}) => {
      const exact = await readNote(env, bookId, path)
      const note =
        exact ??
        (await (async () => {
          const resolved = resolveNotePath(path, context.previews)
          return resolved ? readNote(env, bookId, resolved) : null
        })())

      if (!note) return {error: `note not found: ${path}`}
      return {path: note.path, title: note.title, markdown: note.markdown}
    },
  }),
})
