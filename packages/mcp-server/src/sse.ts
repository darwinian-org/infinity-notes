// ABOUTME: Aggregates the API worker's SSE UI-message stream (header-guarded
// ABOUTME: on x-vercel-ai-ui-message-stream: v1) into the final answer text.
export const STREAM_VERSION_HEADER = 'x-vercel-ai-ui-message-stream'

export class StreamFormatError extends Error {}

interface WireChunk {
  type: string
  delta?: string
  errorText?: string
}

export const aggregateChatStream = async (response: Response): Promise<string> => {
  const version = response.headers.get(STREAM_VERSION_HEADER)
  if (version !== 'v1') {
    throw new StreamFormatError(
      `unsupported chat stream format: ${version ?? 'none'} (expected v1)`,
    )
  }

  const body = await response.text()
  let answer = ''
  for (const line of body.split('\n')) {
    if (!line.startsWith('data: ')) continue

    const payload = line.slice('data: '.length)
    if (payload === '[DONE]') break

    let chunk: WireChunk
    try {
      chunk = JSON.parse(payload) as WireChunk
    } catch {
      throw new StreamFormatError('malformed chat stream chunk')
    }

    if (chunk.type === 'error') throw new Error(chunk.errorText ?? 'chat stream failed')
    if (chunk.type === 'text-delta') answer += chunk.delta ?? ''
  }

  return answer
}
