// ABOUTME: Contract tests for the MCP handler: dual-era JSON-RPC, tool listing.
import {createMcpHandler} from 'agents/mcp/server'
import {describe, expect, it} from 'vitest'
import {createMcpServer} from './server'
import {Env} from './types'
import {rpcData, rpcPost, toolsCall, toolsList} from './test/rpc'

const env = {} as Env
const stateless = createMcpHandler(() => createMcpServer(env), {
  route: '/mcp',
  responseMode: 'json',
})
// StatelessMcpHandler's type demands (request, env, ctx); one-arg invocation is
// runtime-valid (plan V1) — wrap so rpcPost and direct calls stay 1-arg.
const handler = (request: Request): Promise<Response> =>
  (stateless as unknown as (request: Request) => Promise<Response>)(request)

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

  it('should not expose tools methods before any tool is registered', async () => {
    // Discovered behavior (not in the plan's V-table): an empty McpServer does
    // not register tools/* — replaced by a real listing assertion in Task 6.
    const response = await rpcPost(handler, toolsList)

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({
      error: {code: -32601},
    })
  })

  it('should answer an unknown tool with a JSON-RPC error', async () => {
    // Empty server: tools/call is unregistered entirely (-32601, method not
    // found). The -32602 unknown-tool code returns in Task 6 once a tool exists.
    const response = await rpcPost(handler, toolsCall(2, 'nope', {}))

    await expect(rpcData(response)).resolves.toMatchObject({
      error: {code: -32601},
    })
  })

  it('should serve modern-era tool calls without initialize via _meta', async () => {
    const response = await rpcPost(handler, {
      ...toolsCall(3, 'nope', {}),
      params: {...toolsCall(3, 'nope', {}).params, _meta: {protocolVersion: '2026-07-28'}},
    })

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({error: {code: -32601}})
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
