// ABOUTME: Request gates for /mcp — constant-time bearer check and per-IP rate limit.
import {Env} from './types'

const timingSafeEqual = (a: string, b: string): boolean => {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index]
  return diff === 0
}

export const requireBearer = (request: Request, token: string): Response | null => {
  const header = request.headers.get('authorization') ?? ''
  const presented = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : ''
  if (presented && timingSafeEqual(presented, token)) return null

  return Response.json(
    {error: {message: 'unauthorized'}},
    {status: 401, headers: {'www-authenticate': 'Bearer realm="infinity-notes-mcp"'}},
  )
}

export const checkRateLimit = async (request: Request, env: Env): Promise<Response | null> => {
  if (!env.MCP_RATE_LIMITER) return null

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const {success} = await env.MCP_RATE_LIMITER.limit({key: `mcp:${ip}`})
  if (success) return null

  return Response.json({error: {message: 'rate limit exceeded'}}, {status: 429})
}
