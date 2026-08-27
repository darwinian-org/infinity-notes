// ABOUTME: Tests aggregation of the API worker's SSE UI-message stream.
import {describe, expect, it} from 'vitest'
import {aggregateChatStream, STREAM_VERSION_HEADER, StreamFormatError} from './sse'
import {sseResponse} from './test/fakes'

describe('aggregateChatStream', () => {
  it('should concatenate text deltas and ignore lifecycle chunks', async () => {
    const response = sseResponse([
      {type: 'start', messageId: 'm1'},
      {type: 'start-step'},
      {type: 'text-start', id: 't1'},
      {type: 'text-delta', id: 't1', delta: 'Grounded answer '},
      {type: 'text-delta', id: 't1', delta: 'with [[notes/intro.md]].'},
      {type: 'text-end', id: 't1'},
      {type: 'finish-step'},
      {type: 'finish', finishReason: 'stop'},
    ])

    await expect(aggregateChatStream(response)).resolves.toBe(
      'Grounded answer with [[notes/intro.md]].',
    )
  })

  it('should fail on an error chunk with the error text', async () => {
    const response = sseResponse([
      {type: 'error', errorText: 'The reading companion is unavailable right now.'},
    ])

    await expect(aggregateChatStream(response)).rejects.toThrow('reading companion')
  })

  it('should reject responses without the v1 stream header', async () => {
    const response = sseResponse([{type: 'text-delta', id: 't1', delta: 'x'}], {
      'x-vercel-ai-ui-message-stream': 'v2',
    })

    await expect(aggregateChatStream(response)).rejects.toThrow(StreamFormatError)
  })

  it('should reject non-SSE error responses (missing header)', async () => {
    const response = Response.json({error: {message: 'unknown book'}}, {status: 404})

    await expect(aggregateChatStream(response)).rejects.toThrow(StreamFormatError)
  })

  it('should complete without a [DONE] sentinel if the stream ends', async () => {
    const body = ['data: {"type":"text-delta","id":"t1","delta":"partial"}', '', ''].join('\n')
    const response = new Response(body, {
      headers: {[STREAM_VERSION_HEADER]: 'v1', 'content-type': 'text/event-stream'},
    })

    await expect(aggregateChatStream(response)).resolves.toBe('partial')
  })
})
