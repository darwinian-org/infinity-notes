// ABOUTME: Tests for chat tools (search_notes, read_note) and system prompt
import {SearchHit} from '@infinity-notes/note-processor'
import {describe, expect, it} from 'vitest'
import app from '../index'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearContextCache, loadBookContext} from './context'
import {buildSystemPrompt} from './system-prompt'
import {makeChatTools} from './tools'

const setup = async () => {
  clearContextCache()
  const bucket = new FakeR2Bucket()
  await seedBook(bucket)
  await app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )
  const env = {NOTES_BUCKET: bucket as unknown as R2Bucket}
  const context = (await loadBookContext(env, 'hofstadter'))!
  return {env, context}
}

describe('buildSystemPrompt', () => {
  it('should include title, citation instructions, and every note preview', async () => {
    const {context} = await setup()

    const prompt = buildSystemPrompt(context.meta, context.previews)

    expect(prompt).toContain('Surfaces and Essences')
    expect(prompt).toContain('[[')
    expect(prompt).toContain('concepts/Zeugma')
    expect(prompt).toContain('threads/Root Thread')
  })
})

describe('chat tools', () => {
  it('should search notes through the book index', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const hits = (await tools.search_notes.execute!(
      {query: 'zeugma'},
      {} as never,
    )) as SearchHit[]

    expect(hits[0]).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
  })

  it('should read a note by exact path', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const note = await tools.read_note.execute!({path: 'concepts/Zeugma'}, {} as never)

    expect(note).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma', title: 'Zeugma'}),
    )
    expect((note as {markdown: string}).markdown).toContain('# Zeugma')
  })

  it('should resolve short note names like the note route does', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const note = await tools.read_note.execute!({path: 'Zeugma'}, {} as never)

    expect(note).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
  })

  it('should return a recoverable error payload for unknown notes', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const result = await tools.read_note.execute!({path: 'Nope'}, {} as never)

    expect(result).toEqual({error: 'note not found: Nope'})
  })
})
