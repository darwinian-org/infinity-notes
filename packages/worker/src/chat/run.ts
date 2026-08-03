// ABOUTME: Runs one chat turn: system prompt + tools + streamed UI response

import {
  convertToModelMessages,
  isStepCount,
  streamText,
  type LanguageModel,
  type UIMessage,
} from 'ai'
import {Env} from '../types'
import {BookContext} from './context'
import {buildSystemPrompt} from './system-prompt'
import {makeChatTools} from './tools'

interface RunBookChatOptions {
  model: LanguageModel
  env: Env
  bookId: string
  context: BookContext
  messages: UIMessage[]
  signal?: AbortSignal
}

export const runBookChat = async ({
  model,
  env,
  bookId,
  context,
  messages,
  signal,
}: RunBookChatOptions): Promise<Response> => {
  const result = streamText({
    model,
    instructions: buildSystemPrompt(context.meta, context.previews),
    messages: await convertToModelMessages(messages),
    tools: makeChatTools(env, bookId, context),
    stopWhen: isStepCount(6),
    maxOutputTokens: 1500,
    abortSignal: signal,
  })

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    onError: () => 'The reading companion is unavailable right now.',
  })
}
