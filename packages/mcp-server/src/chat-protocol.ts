// ABOUTME: Converts MCP chat input into the API worker's UIMessage wire format
// ABOUTME: and enforces its caps before the service-binding call.

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatWireMessage {
  id: string
  role: 'user' | 'assistant'
  parts: {type: 'text'; text: string}[]
}

export const MAX_TEXT_CHARS = 8000
export const MAX_HISTORY_TURNS = 8

export const validateChatInput = (question: string, history: ChatTurn[] = []): string | null => {
  if (history.length > MAX_HISTORY_TURNS) return `history exceeds ${MAX_HISTORY_TURNS} turns`
  const total = question.length + history.reduce((sum, turn) => sum + turn.content.length, 0)
  if (total > MAX_TEXT_CHARS) {
    return `chat input exceeds ${MAX_TEXT_CHARS} characters (history + question); shorten and retry`
  }
  return null
}

const toMessage = (role: ChatTurn['role'], text: string): ChatWireMessage => ({
  id: crypto.randomUUID(),
  role,
  parts: [{type: 'text', text}],
})

export const buildChatMessages = (question: string, history: ChatTurn[] = []): ChatWireMessage[] => [
  ...history.map((turn) => toMessage(turn.role, turn.content)),
  toMessage('user', question),
]
