// ABOUTME: Tests the chat streaming core against a mock language model
import {simulateReadableStream} from 'ai'
import {MockLanguageModelV4} from 'ai/test'
import {describe, expect, it} from 'vitest'
import app from '../index'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearContextCache, loadBookContext} from './context'
import {runBookChat} from './run'

const finishChunk = (unified: 'stop' | 'tool-calls') => ({
  type: 'finish' as const,
  finishReason: {unified, raw: undefined},
  usage: {
    inputTokens: {total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined},
    outputTokens: {total: 5, text: 5, reasoning: undefined},
  },
})

const textModel = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          {type: 'text-start', id: 't1'},
          {type: 'text-delta', id: 't1', delta: 'See [[concepts/Zeugma]].'},
          {type: 'text-end', id: 't1'},
          finishChunk('stop'),
        ],
      }),
    }),
  })

const toolLoopModel = () => {
  let calls = 0
  return new MockLanguageModelV4({
    doStream: async () => {
      calls += 1
      if (calls === 1) {
        return {
          stream: simulateReadableStream({
            chunks: [
              {
                type: 'tool-call',
                toolCallId: 'call-1',
                toolName: 'search_notes',
                input: JSON.stringify({query: 'zeugma'}),
              },
              finishChunk('tool-calls'),
            ],
          }),
        }
      }
      return {
        stream: simulateReadableStream({
          chunks: [
            {type: 'text-start', id: 't1'},
            {type: 'text-delta', id: 't1', delta: 'Found it.'},
            {type: 'text-end', id: 't1'},
            finishChunk('stop'),
          ],
        }),
      }
    },
  })
}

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

const userMessages = [
  {
    id: 'm1',
    role: 'user' as const,
    parts: [{type: 'text' as const, text: 'What is zeugma?'}],
  },
]

describe('runBookChat', () => {
  it('should stream a UI message response with the protocol header', async () => {
    const {env, context} = await setup()

    const response = await runBookChat({
      model: textModel(),
      env,
      bookId: 'hofstadter',
      context,
      messages: userMessages,
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
    const body = await response.text()
    expect(body).toContain('Zeugma')
    expect(body).toContain('[DONE]')
  })

  it('should execute tool calls and continue to a final answer', async () => {
    const {env, context} = await setup()

    const response = await runBookChat({
      model: toolLoopModel(),
      env,
      bookId: 'hofstadter',
      context,
      messages: userMessages,
    })

    const body = await response.text()
    expect(body).toContain('search_notes')
    expect(body).toContain('Found it.')
  })
})
