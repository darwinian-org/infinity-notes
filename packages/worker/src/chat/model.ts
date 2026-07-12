// ABOUTME: Builds the chat language model from env config (z.ai by default)

import {createAnthropic} from '@ai-sdk/anthropic'
import type {LanguageModel} from 'ai'
import {Env} from '../types'

export const chatModel = (env: Env): LanguageModel => {
  const provider = createAnthropic({
    baseURL: env.CHAT_API_BASE_URL ?? 'https://api.z.ai/api/anthropic/v1',
    authToken: env.CHAT_API_KEY,
  })
  return provider(env.CHAT_MODEL ?? 'glm-4.7')
}
