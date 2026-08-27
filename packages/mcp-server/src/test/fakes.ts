// ABOUTME: In-memory fakes for tests — Fetcher service binding and SSE
// ABOUTME: responses in the API worker's UI-message stream wire format.
export const makeFetcher = (
  respond: (request: Request) => Promise<Response> | Response,
): Fetcher & {requests: Request[]} => {
  const requests: Request[] = []
  const fetcher = {
    fetch: async (input: RequestInfo, init?: RequestInit) => {
      const request = new Request(input, init)
      requests.push(request)
      return respond(request)
    },
  }
  return Object.assign(fetcher as unknown as Fetcher, {requests})
}

export const catalogResponse = (books: unknown[]) => Response.json({books})

export const sseResponse = (chunks: unknown[], headers: Record<string, string> = {}) =>
  new Response(
    chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n',
    {
      headers: {
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
        ...headers,
      },
    },
  )
