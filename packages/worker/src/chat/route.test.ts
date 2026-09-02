// ABOUTME: Tests the chat HTTP route: validation, rate limiting, wiring
import {simulateReadableStream} from 'ai'
import {MockLanguageModelV4} from 'ai/test'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import app from '../index'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearRuntimeCaches} from '../releases'
import {clearContextCache} from './context'
import {chatModel} from './model'

vi.mock('./model', () => ({chatModel: vi.fn()}))

const mockTextModel = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          {type: 'text-start', id: 't1'},
          {type: 'text-delta', id: 't1', delta: 'Hello.'},
          {type: 'text-end', id: 't1'},
          {
            type: 'finish',
            finishReason: {unified: 'stop', raw: undefined},
            usage: {
              inputTokens: {total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined},
              outputTokens: {total: 1, text: 1, reasoning: undefined},
            },
          },
        ],
      }),
    }),
  })

const userBody = JSON.stringify({
  messages: [{id: 'm1', role: 'user', parts: [{type: 'text', text: 'Hi'}]}],
})

const post = (bucket: FakeR2Bucket, body: string, env: object = {}) =>
  app.request(
    'http://worker.test/api/books/hofstadter/chat',
    {method: 'POST', body, headers: {'content-type': 'application/json'}},
    {NOTES_BUCKET: bucket as unknown as R2Bucket, CHAT_API_KEY: 'test-key', ...env},
  )

const seededBucket = async () => {
  clearContextCache()
  const bucket = new FakeR2Bucket()
  await seedBook(bucket)
  await app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )
  return bucket
}

describe('chat route', () => {
  beforeEach(() => {
    clearRuntimeCaches()
  })

  it('should return 503 when chat configuration is missing', async () => {
    vi.mocked(chatModel).mockReturnValue(mockTextModel())
    const bucket = await seededBucket()

    const response = await app.request(
      'http://worker.test/api/books/hofstadter/chat',
      {method: 'POST', body: userBody, headers: {'content-type': 'application/json'}},
      {NOTES_BUCKET: bucket as unknown as R2Bucket},
    )

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      error: {message: expect.stringContaining('CHAT_API_KEY')},
    })
  })

  it('should stream a chat response for a valid request', async () => {
    vi.mocked(chatModel).mockReturnValue(mockTextModel())
    const bucket = await seededBucket()

    const response = await post(bucket, userBody)

    expect(response.status).toBe(200)
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
    expect(await response.text()).toContain('Hello.')
  })

  it('should reject malformed bodies', async () => {
    const bucket = await seededBucket()

    expect((await post(bucket, 'not json')).status).toBe(400)
    expect((await post(bucket, JSON.stringify({messages: 'nope'}))).status).toBe(400)
  })

  it('should reject messages that carry no parts array', async () => {
    const bucket = await seededBucket()

    const legacy = JSON.stringify({messages: [{id: 'm1', role: 'user', content: 'Hi'}]})
    expect((await post(bucket, legacy)).status).toBe(400)
  })

  it('should reject oversized conversations', async () => {
    const bucket = await seededBucket()
    const messages = Array.from({length: 41}, (_, index) => ({
      id: `m${index}`,
      role: 'user',
      parts: [{type: 'text', text: 'x'}],
    }))

    const response = await post(bucket, JSON.stringify({messages}))

    expect(response.status).toBe(400)
  })

  it('should reject conversations with too much text', async () => {
    const bucket = await seededBucket()
    const messages = [
      {id: 'm1', role: 'user', parts: [{type: 'text', text: 'x'.repeat(8001)}]},
    ]

    const response = await post(bucket, JSON.stringify({messages}))

    expect(response.status).toBe(400)
  })

  it('should return 404 for unknown books', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()

    const response = await post(bucket, userBody)

    expect(response.status).toBe(404)
  })

  it('should load chat context from an active release layer', async () => {
    vi.mocked(chatModel).mockReturnValue(mockTextModel())
    const bucket = new FakeR2Bucket()
    const releasePrefix = 'infinity-notes/releases/2026-08-05-bayes/books'
    await bucket.put(
      `${releasePrefix}/bayesians/meta.json`,
      JSON.stringify({
        id: 'bayesians',
        title: 'Bayesian Inference',
        authors: [],
        description: 'A formal pilot release',
      }),
    )
    await bucket.put(
      `${releasePrefix}/bayesians/notes/Welcome.md`,
      '# Welcome\n\nPosterior belief conditions on evidence.\n',
    )
    await app.request(
      'http://worker.test/api/books/bayesians/rebuild',
      {method: 'POST'},
      {NOTES_BUCKET: bucket as unknown as R2Bucket, R2_PREFIX: releasePrefix},
    )
    await bucket.put(
      'infinity-notes/active-release.json',
      JSON.stringify({
        schema_version: 1,
        base_prefix: 'books',
        layers: [{
          release_id: '2026-08-05-bayes',
          prefix: releasePrefix,
          manifest_sha256: 'a'.repeat(64),
        }],
      }),
    )

    const response = await app.request(
      'http://worker.test/api/books/bayesians/chat',
      {method: 'POST', body: userBody, headers: {'content-type': 'application/json'}},
      {
        NOTES_BUCKET: bucket as unknown as R2Bucket,
        CHAT_API_KEY: 'test-key',
        ACTIVE_RELEASE_POINTER_KEY: 'infinity-notes/active-release.json',
        RELEASES_ROOT: 'infinity-notes/releases',
      },
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toContain('Hello.')
  })

  it('should return 429 when the rate limiter denies', async () => {
    const bucket = await seededBucket()
    const limiter = {limit: async () => ({success: false})}

    const response = await post(bucket, userBody, {CHAT_RATE_LIMITER: limiter})

    expect(response.status).toBe(429)
  })
})
