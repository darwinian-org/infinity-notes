// ABOUTME: JSON-RPC helpers for MCP handler tests (Host + dual Accept headers,
// ABOUTME: SSE-framed response parsing with plain-JSON fallback).
export const rpcHeaders = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  host: 'localhost:8787',
} as const

export const rpcPost = (
  handler: (request: Request) => Promise<Response>,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> =>
  handler(
    new Request('http://localhost:8787/mcp', {
      method: 'POST',
      headers: {...rpcHeaders, ...headers},
      body: JSON.stringify(body),
    }),
  )

export const rpcData = async <
  T = {jsonrpc: '2.0'; id: number; result?: unknown; error?: {code: number; message: string}},
>(
  response: Response,
): Promise<T> => {
  const text = await response.text()
  if ((response.headers.get('content-type') ?? '').includes('application/json')) {
    return JSON.parse(text)
  }
  const line = text.split('\n').find((candidate) => candidate.startsWith('data: '))
  if (!line) throw new Error(`no data line in response: ${text.slice(0, 200)}`)
  return JSON.parse(line.slice('data: '.length))
}

export const toolsList = {jsonrpc: '2.0' as const, id: 1, method: 'tools/list'}
export const toolsCall = (id: number, name: string, args: Record<string, unknown>) => ({
  jsonrpc: '2.0' as const,
  id,
  method: 'tools/call',
  params: {name, arguments: args},
})
