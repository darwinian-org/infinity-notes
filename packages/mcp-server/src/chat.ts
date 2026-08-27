// ABOUTME: chat_with_book implementation — service-binding call to the existing
// ABOUTME: chat endpoint, with client-IP forwarding and error taxonomy mapping.
import {buildChatMessages, ChatTurn, validateChatInput} from './chat-protocol'
import {aggregateChatStream, StreamFormatError} from './sse'
import {Env} from './types'

export interface ChatInput {
  bookId: string
  question: string
  history?: ChatTurn[]
}

export type ChatOutcome =
  | {ok: true; bookId: string; answer: string; citations: string[]}
  | {ok: false; error: string}

const extractCitations = (answer: string): string[] => [
  ...new Set([...answer.matchAll(/\[\[([^\]]+)\]\]/g)].map((match) => match[1])),
]

export const chatWithBook = async (
  env: Env,
  clientIp: string,
  input: ChatInput,
): Promise<ChatOutcome> => {
  const invalid = validateChatInput(input.question, input.history)
  if (invalid) return {ok: false, error: invalid}

  try {
    const response = await env.SERVICE_API.fetch(
      `https://service-api/api/books/${encodeURIComponent(input.bookId)}/chat`,
      {
        method: 'POST',
        headers: {'content-type': 'application/json', 'cf-connecting-ip': clientIp},
        body: JSON.stringify({
          messages: buildChatMessages(input.question, input.history),
        }),
      },
    )

    if (response.status === 404) {
      return {
        ok: false,
        error: `unknown book: ${input.bookId} — call search_books to find valid book ids`,
      }
    }
    if (response.status === 429) return {ok: false, error: 'chat rate limit reached — slow down and retry'}
    if (response.status === 503) return {ok: false, error: 'book chat is not configured on the server'}
    if (response.status === 400) return {ok: false, error: 'invalid chat request'}
    if (!response.ok) return {ok: false, error: `chat failed (${response.status}) — retry`}

    const answer = await aggregateChatStream(response)
    return {ok: true, bookId: input.bookId, answer, citations: extractCitations(answer)}
  } catch (error) {
    if (error instanceof StreamFormatError) {
      return {ok: false, error: 'chat stream format unsupported — server-side guard tripped'}
    }
    return {ok: false, error: 'chat is temporarily unavailable — retry'}
  }
}
