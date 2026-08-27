// ABOUTME: Worker entry — gates /mcp (configured, bearer, rate limit), then
// ABOUTME: serves the stateless MCP handler; health at /, 404 elsewhere.
import {createMcpHandler} from 'agents/mcp/server'
import {missingConfig} from './config'
import {checkRateLimit, requireBearer} from './gate'
import {createMcpServer} from './server'
import {Env} from './types'

const MCP_OPTIONS = {route: '/mcp', responseMode: 'json'} as const

// StatelessMcpHandler's type demands (request, env, ctx); ctx is unused by the
// stateless handler (plan V1) — pass an explicit undefined cast, not `any`.
const serveMcp = (request: Request, env: Env): Promise<Response> =>
  createMcpHandler((context) => createMcpServer(env, context), MCP_OPTIONS)(
    request,
    env,
    undefined as unknown as ExecutionContext,
  )

export const handleRequest = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url)

  if (url.pathname === '/mcp') {
    const missing = missingConfig(env)
    if (missing.length) {
      return Response.json(
        {error: {message: `mcp is not configured: missing ${missing.join(', ')}`}},
        {status: 503},
      )
    }

    // Preflights reach the handler's CORS layer unauthenticated (browser clients
    // cannot attach headers to OPTIONS); actual calls are gated below.
    if (request.method !== 'OPTIONS') {
      const unauthorized = requireBearer(request, env.MCP_BEARER_TOKEN!)
      if (unauthorized) return unauthorized

      const limited = await checkRateLimit(request, env)
      if (limited) return limited
    }

    return serveMcp(request, env)
  }

  if (url.pathname === '/' && request.method === 'GET') {
    return Response.json({status: 'ok', mcp: '/mcp'})
  }

  return Response.json({error: {message: 'not found'}}, {status: 404})
}

export default {fetch: handleRequest} satisfies ExportedHandler<Env>
