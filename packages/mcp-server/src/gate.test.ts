// ABOUTME: Tests the /mcp gates (unconfigured, bearer, rate limit) and routing.
import {describe, expect, it} from 'vitest'
import {handleRequest} from './index'
import {Env} from './types'

const configuredEnv = (extra: Partial<Env> = {}): Env =>
  // SERVICE_API must merely be present for the configured gate; no gate test
  // routes a tool call through it.
  ({SERVICE_API: {} as Fetcher, MCP_BEARER_TOKEN: 'secret-token', ...extra}) as Env

const mcpRequest = (headers: Record<string, string> = {}) =>
  new Request('http://localhost:8787/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      host: 'localhost:8787',
      ...headers,
    },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/list'}),
  })

describe('gate and routing', () => {
  it('should return 503 with missing config names when the token is unset', async () => {
    const response = await handleRequest(mcpRequest({authorization: 'Bearer x'}), {} as Env)

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      error: {message: expect.stringContaining('MCP_BEARER_TOKEN')},
    })
  })

  it('should return 401 with a bearer challenge when unauthorized', async () => {
    const missing = await handleRequest(mcpRequest(), configuredEnv())
    const wrong = await handleRequest(
      mcpRequest({authorization: 'Bearer nope'}),
      configuredEnv(),
    )

    expect(missing.status).toBe(401)
    expect(missing.headers.get('www-authenticate')).toBe('Bearer realm="infinity-notes-mcp"')
    expect(wrong.status).toBe(401)
  })

  it('should accept a valid bearer token and reach the handler', async () => {
    const response = await handleRequest(
      mcpRequest({authorization: 'Bearer secret-token'}),
      configuredEnv(),
    )

    expect(response.status).toBeLessThan(400)
  })

  it('should pass OPTIONS preflights through to the handler without a token', async () => {
    const response = await handleRequest(
      new Request('http://localhost:8787/mcp', {method: 'OPTIONS', headers: {host: 'localhost:8787'}}),
      configuredEnv(),
    )

    expect(response.status).toBeLessThan(400)
  })

  it('should return 429 when the rate limiter denies the client', async () => {
    const env = configuredEnv({
      MCP_RATE_LIMITER: {limit: async () => ({success: false})} as unknown as RateLimit,
    })

    const response = await handleRequest(mcpRequest({authorization: 'Bearer secret-token'}), env)

    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toMatchObject({
      error: {message: 'rate limit exceeded'},
    })
  })

  it('should rate limit per client IP with the mcp: key prefix', async () => {
    const keys: string[] = []
    const env = configuredEnv({
      MCP_RATE_LIMITER: {
        limit: async ({key}: {key: string}) => {
          keys.push(key)
          return {success: true}
        },
      } as unknown as RateLimit,
    })

    await handleRequest(
      mcpRequest({authorization: 'Bearer secret-token', 'cf-connecting-ip': '203.0.113.9'}),
      env,
    )

    expect(keys).toEqual(['mcp:203.0.113.9'])
  })

  it('should serve health at GET / and 404 elsewhere', async () => {
    const health = await handleRequest(new Request('http://localhost:8787/'), configuredEnv())
    const other = await handleRequest(new Request('http://localhost:8787/nope'), configuredEnv())

    expect(health.status).toBe(200)
    await expect(health.json()).resolves.toEqual({status: 'ok', mcp: '/mcp'})
    expect(other.status).toBe(404)
  })
})
