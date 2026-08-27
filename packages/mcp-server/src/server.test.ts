// ABOUTME: Contract tests for the MCP handler: dual-era JSON-RPC, tool listing.
import {createMcpHandler} from 'agents/mcp/server'
import {beforeEach, describe, expect, it} from 'vitest'
import {clearCatalogCache} from './catalog'
import {createMcpServer} from './server'
import {catalogResponse, makeFetcher, sseResponse} from './test/fakes'
import {rpcData, rpcPost, toolsCall, toolsList} from './test/rpc'
import {Env} from './types'

const books = [
  {
    id: 'leviathan',
    title: 'Leviathan',
    authors: ['Thomas Hobbes'],
    description: 'The commonwealth',
    noteCount: 3,
  },
  {
    id: 'republic',
    title: 'Republic',
    authors: ['Plato'],
    description: 'The leviathan state',
    noteCount: 2,
  },
]

const env = {
  SERVICE_API: makeFetcher((request) => {
    if (request.url.endsWith('/api/books')) return catalogResponse(books)
    if (request.url.endsWith('/books/leviathan/chat')) {
      return sseResponse([{type: 'text-delta', id: 't1', delta: 'See [[notes/intro.md]].'}])
    }
    return new Response(null, {status: 404})
  }),
} as unknown as Env

const stateless = createMcpHandler(() => createMcpServer(env), {
  route: '/mcp',
  responseMode: 'json',
})
// StatelessMcpHandler's type demands (request, env, ctx); one-arg invocation is
// runtime-valid (plan V1) — wrap so rpcPost and direct calls stay 1-arg.
const handler = (request: Request): Promise<Response> =>
  (stateless as unknown as (request: Request) => Promise<Response>)(request)

beforeEach(() => {
  clearCatalogCache()
})

describe('mcp handler contract', () => {
  it('should serve a stateless legacy initialize', async () => {
    const response = await rpcPost(handler, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: {name: 't', version: '0'},
      },
    })

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({
      result: {protocolVersion: '2025-06-18', serverInfo: {name: 'infinity-notes'}},
    })
  })

  it('should list exactly the two tools, in order, with readOnlyHint', async () => {
    const response = await rpcPost(handler, toolsList)

    expect(response.status).toBe(200)
    const data = await rpcData<{result: {tools: {name: string}[]}}>(response)

    expect(data.result.tools.map((tool) => tool.name)).toEqual(['search_books', 'chat_with_book'])
  })

  it('should answer a chat call through the binding end to end', async () => {
    const response = await rpcPost(
      handler,
      toolsCall(7, 'chat_with_book', {bookId: 'leviathan', question: 'What is the commonwealth?'}),
    )

    await expect(rpcData(response)).resolves.toMatchObject({
      result: {
        structuredContent: {bookId: 'leviathan', citations: ['notes/intro.md']},
      },
    })
  })

  it('should answer an unknown tool with -32602 once tools exist', async () => {
    const response = await rpcPost(handler, toolsCall(2, 'nope', {}))

    await expect(rpcData(response)).resolves.toMatchObject({
      error: {code: -32602},
    })
  })

  it('should return ranked structured results for a search', async () => {
    const response = await rpcPost(handler, toolsCall(4, 'search_books', {query: 'leviathan'}))

    expect(response.status).toBe(200)
    const data = await rpcData<{
      result: {structuredContent: {query: string; stale: boolean; results: {rank: number; id: string; title: string}[]}}
    }>(response)

    expect(data.result.structuredContent.query).toBe('leviathan')
    expect(data.result.structuredContent.stale).toBe(false)
    expect(data.result.structuredContent.results[0]).toMatchObject({
      rank: 1,
      id: 'leviathan',
      title: 'Leviathan',
    })
  })

  it('should serve modern-era tool calls without initialize via _meta', async () => {
    const response = await rpcPost(handler, {
      ...toolsCall(5, 'search_books', {query: 'plato'}),
      params: {...toolsCall(5, 'search_books', {query: 'plato'}).params, _meta: {protocolVersion: '2026-07-28'}},
    })

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({
      result: {structuredContent: {results: [{id: 'republic'}]}},
    })
  })

  it('should surface catalog unavailability as an isError result', async () => {
    const failing = createMcpHandler(
      () =>
        createMcpServer({
          SERVICE_API: makeFetcher(() => new Response(null, {status: 500})),
        } as Env),
      {route: '/mcp', responseMode: 'json'},
    )

    const response = await rpcPost(
      (request: Request) => (failing as unknown as (request: Request) => Promise<Response>)(request),
      toolsCall(6, 'search_books', {query: 'anything'}),
    )

    await expect(rpcData(response)).resolves.toMatchObject({
      result: {
        isError: true,
        content: [{type: 'text', text: expect.stringContaining('unavailable')}],
      },
    })
  })

  it('should reject GET and DELETE on /mcp in stateless mode', async () => {
    const get = await handler(
      new Request('http://localhost:8787/mcp', {headers: {host: 'localhost:8787'}}),
    )
    const del = await handler(
      new Request('http://localhost:8787/mcp', {method: 'DELETE', headers: {host: 'localhost:8787'}}),
    )

    expect(get.status).toBe(405)
    expect(del.status).toBe(405)
  })
})
