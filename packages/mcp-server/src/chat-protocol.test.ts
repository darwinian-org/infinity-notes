// ABOUTME: Tests MCP-to-API chat message conversion and input caps.
import {describe, expect, it} from 'vitest'
import {buildChatMessages, validateChatInput} from './chat-protocol'

describe('buildChatMessages', () => {
  it('should append the question as a user message after history', () => {
    const messages = buildChatMessages('Why?', [
      {role: 'user', content: 'Who wrote it?'},
      {role: 'assistant', content: 'Hobbes.'},
    ])

    expect(messages).toHaveLength(3)
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user'])
    expect(messages[2].parts).toEqual([{type: 'text', text: 'Why?'}])
  })

  it('should produce unique message ids and text parts only', () => {
    const messages = buildChatMessages('Q', [{role: 'user', content: 'A'}])
    const ids = new Set(messages.map((message) => message.id))

    expect(ids.size).toBe(messages.length)
    expect(messages.every((message) => message.parts[0].type === 'text')).toBe(true)
  })
})

describe('validateChatInput', () => {
  it('should accept normal input', () => {
    expect(validateChatInput('Why?', [{role: 'user', content: 'context'}])).toBeNull()
  })

  it('should reject more than 8 history turns', () => {
    const history = Array.from({length: 9}, () => ({role: 'user' as const, content: 'x'}))

    expect(validateChatInput('Why?', history)).toContain('history exceeds 8 turns')
  })

  it('should reject history + question beyond 8000 characters', () => {
    const error = validateChatInput('Why?', [{role: 'user', content: 'x'.repeat(7999)}])

    expect(error).toContain('8000 characters')
  })
})
