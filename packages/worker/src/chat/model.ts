// ABOUTME: Builds the chat language model from env config (z.ai by default)

import {createAnthropic} from '@ai-sdk/anthropic'
import type {LanguageModel} from 'ai'
import {configValue} from '../config'
import {Env} from '../types'

export const chatModel = (env: Env): LanguageModel => {
  const provider = createAnthropic({
    baseURL: configValue(env, 'CHAT_API_BASE_URL')!,
    authToken: env.CHAT_API_KEY,
  })
  return provider(configValue(env, 'CHAT_MODEL')!)
}
