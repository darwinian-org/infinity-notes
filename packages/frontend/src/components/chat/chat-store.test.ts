// ABOUTME: Tests the per-book chat instance store
import {describe, expect, it} from 'vitest'
import {getBookChat} from './chat-store'

describe('getBookChat', () => {
  it('should return the same chat instance for the same book', () => {
    expect(getBookChat('book-a')).toBe(getBookChat('book-a'))
  })

  it('should keep chats separate across books', () => {
    expect(getBookChat('book-a')).not.toBe(getBookChat('book-b'))
  })
})
