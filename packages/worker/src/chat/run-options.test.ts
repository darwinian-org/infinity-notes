// ABOUTME: Tests the UI message reconciliation options used by the chat streaming core

import type {LanguageModel, UIMessage} from 'ai'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import type {Env} from '../types'
import type {BookContext} from './context'

const mocks = vi.hoisted(() => ({
  streamText: vi.fn(),
  toUIMessageStreamResponse: vi.fn(() => new Response()),
}))

vi.mock('ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('ai')>()),
  streamText: mocks.streamText,
}))

import {runBookChat} from './run'

const messages: UIMessage[] = [
  {
    id: 'user-1',
    role: 'user',
    parts: [{type: 'text', text: 'What is zeugma?'}],
  },
]

const context: BookContext = {
  meta: {
    id: 'hofstadter',
    title: 'Surfaces and Essences',
    authors: ['Douglas Hofstadter', 'Emmanuel Sander'],
    description: 'Analogy as the fuel and fire of thinking',
    noteCount: 0,
  },
  previews: [],
  search: () => [],
}

describe('runBookChat response options', () => {
  beforeEach(() => {
    mocks.streamText.mockReset()
    mocks.toUIMessageStreamResponse.mockClear()
    mocks.streamText.mockReturnValue({
      toUIMessageStreamResponse: mocks.toUIMessageStreamResponse,
    })
  })

  it('should preserve the original UI messages for client reconciliation', async () => {
    await runBookChat({
      model: {} as LanguageModel,
      env: {NOTES_BUCKET: {} as R2Bucket} as Env,
      bookId: 'hofstadter',
      context,
      messages,
    })

    expect(mocks.toUIMessageStreamResponse).toHaveBeenCalledWith(
      expect.objectContaining({originalMessages: messages}),
    )
  })
})
