// ABOUTME: Tests chat_with_book: binding call, IP forwarding, error mapping.
import {beforeEach, describe, expect, it} from 'vitest'
import {chatWithBook} from './chat'
import {clearCatalogCache} from './catalog'
import {makeFetcher, sseResponse} from './test/fakes'
import {Env} from './types'

const chatStream = (text: string) =>
  sseResponse([
    {type: 'text-start', id: 't1'},
    {type: 'text-delta', id: 't1', delta: text},
    {type: 'text-end', id: 't1'},
  ])

const envWith = (respond: (request: Request) => Promise<Response> | Response): Env => {
  const fetcher = makeFetcher(respond)
  return {SERVICE_API: fetcher} as unknown as Env
}

const recorded = (env: Env): Request[] => (env.SERVICE_API as ReturnType<typeof makeFetcher>).requests

beforeEach(() => {
  clearCatalogCache()
})

describe('chatWithBook', () => {
  it('should aggregate the stream and extract citations in order of appearance', async () => {
    const env = envWith(() =>
      chatStream('See [[notes/ch1.md]] and again [[notes/ch1.md]] plus [[notes/ch2.md]].'),
    )

    const outcome = await chatWithBook(env, '198.51.100.7', {
      bookId: 'leviathan',
      question: 'What is the commonwealth?',
    })

    expect(outcome).toEqual({
      ok: true,
      bookId: 'leviathan',
      answer: 'See [[notes/ch1.md]] and again [[notes/ch1.md]] plus [[notes/ch2.md]].',
      citations: ['notes/ch1.md', 'notes/ch2.md'],
    })
  })

  it('should forward the client IP as cf-connecting-ip on the binding call', async () => {
    const env = envWith(() => chatStream('ok'))

    await chatWithBook(env, '198.51.100.7', {bookId: 'leviathan', question: 'Q'})

    const call = recorded(env)[0]
    expect(call.headers.get('cf-connecting-ip')).toBe('198.51.100.7')
    expect(call.url).toBe('https://service-api/api/books/leviathan/chat')
    const parsed = JSON.parse(await call.text()) as {messages: {role: string; parts: unknown[]}[]}
    expect(parsed.messages).toHaveLength(1)
    expect(parsed.messages[0].role).toBe('user')
  })

  it('should map 404 to a guided unknown-book error', async () => {
    const env = envWith(() => new Response(null, {status: 404}))

    const outcome = await chatWithBook(env, 'ip', {bookId: 'nope', question: 'Q'})

    expect(outcome).toEqual({ok: false, error: expect.stringContaining('search_books')})
  })

  it('should map 429 and 503 to actionable messages', async () => {
    const limited = await chatWithBook(envWith(() => new Response(null, {status: 429})), 'ip', {
      bookId: 'b',
      question: 'Q',
    })
    const unconfigured = await chatWithBook(envWith(() => new Response(null, {status: 503})), 'ip', {
      bookId: 'b',
      question: 'Q',
    })

    expect(limited).toEqual({ok: false, error: expect.stringContaining('rate limit')})
    expect(unconfigured).toEqual({ok: false, error: expect.stringContaining('not configured')})
  })

  it('should reject oversized input before calling the binding', async () => {
    const env = envWith(() => chatStream('never called'))

    const outcome = await chatWithBook(env, 'ip', {
      bookId: 'b',
      question: 'x'.repeat(8001),
    })

    expect(outcome.ok).toBe(false)
    expect(recorded(env)).toHaveLength(0)
  })

  it('should return the guard error on stream format drift', async () => {
    const env = envWith(() =>
      sseResponse([{type: 'text-delta', id: 't1', delta: 'x'}], {
        'x-vercel-ai-ui-message-stream': 'v9',
      }),
    )

    const outcome = await chatWithBook(env, 'ip', {bookId: 'b', question: 'Q'})

    expect(outcome).toEqual({ok: false, error: expect.stringContaining('guard')})
  })
})
