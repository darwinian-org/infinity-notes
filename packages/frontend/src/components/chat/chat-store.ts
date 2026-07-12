// ABOUTME: Holds one in-memory Chat instance per book so conversations
// ABOUTME: survive route changes within a book and reset on page reload

import {Chat} from '@ai-sdk/react'
import {DefaultChatTransport} from 'ai'
import {API_BASE} from '../../api/client'

const chats = new Map<string, Chat>()

export const getBookChat = (bookId: string): Chat => {
  const existing = chats.get(bookId)
  if (existing) return existing

  const chat = new Chat({
    transport: new DefaultChatTransport({
      api: `${API_BASE}/books/${bookId}/chat`,
    }),
  })
  chats.set(bookId, chat)
  return chat
}
