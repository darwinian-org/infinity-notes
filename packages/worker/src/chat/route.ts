// ABOUTME: HTTP handler for POST /api/books/:bookId/chat — validation,
// ABOUTME: rate limiting, context loading, then hands off to runBookChat

import type {Context} from 'hono'
import type {UIMessage} from 'ai'
import {missingConfig} from '../config'
import {contentEnvForBook} from '../releases'
import {Env} from '../types'
import {loadBookContext} from './context'
import {chatModel} from './model'
import {runBookChat} from './run'

const MAX_MESSAGES = 40
const MAX_TEXT_CHARS = 8000

const parseMessages = (body: unknown): UIMessage[] | null => {
  if (typeof body !== 'object' || body === null) return null
  const messages = (body as {messages?: unknown}).messages
  if (!Array.isArray(messages) || messages.length === 0) return null
  if (messages.length > MAX_MESSAGES) return null

  // convertToModelMessages reads message.parts unconditionally, so a message
  // without one reaches the model layer and throws where a 400 belongs.
  if (!messages.every((message) => Array.isArray(message?.parts))) return null

  const textChars = messages
    .flatMap((message) => message.parts)
    .filter((part) => part?.type === 'text')
    .reduce((total, part) => total + String(part.text ?? '').length, 0)
  if (textChars > MAX_TEXT_CHARS) return null

  return messages as UIMessage[]
}

export const chatRoute = async (
  c: Context<{Bindings: Env}, '/api/books/:bookId/chat'>,
) => {
  const missing = missingConfig(c.env, 'chat')
  if (missing.length) {
    return c.json(
      {error: {message: `chat is not configured: missing ${missing.join(', ')}`}},
      503,
    )
  }

  const body = await c.req.json().catch(() => null)
  const messages = parseMessages(body)
  if (!messages) return c.json({error: {message: 'invalid chat request'}}, 400)

  if (c.env.CHAT_RATE_LIMITER) {
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown'
    const {success} = await c.env.CHAT_RATE_LIMITER.limit({key: `chat:${ip}`})
    if (!success) return c.json({error: {message: 'rate limit exceeded'}}, 429)
  }

  const bookId = c.req.param('bookId')
  const contentEnv = await contentEnvForBook(c.env, bookId)
  const context = await loadBookContext(contentEnv, bookId)
  if (!context) return c.json({error: {message: 'unknown book'}}, 404)

  return runBookChat({
    model: chatModel(c.env),
    env: contentEnv,
    bookId,
    context,
    messages,
    signal: c.req.raw.signal,
  })
}
