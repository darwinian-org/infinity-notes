// ABOUTME: Tests chat message rendering: markdown, citations, tool activity
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {UIMessage} from 'ai'
import {ChatMessages} from './chat-messages'

vi.mock('../../api/cache', () => ({
  getCachedNote: vi.fn().mockResolvedValue(null),
}))

const messages: UIMessage[] = [
  {
    id: 'm1',
    role: 'user',
    parts: [{type: 'text', text: 'What is zeugma?'}],
  },
  {
    id: 'm2',
    role: 'assistant',
    parts: [
      {
        type: 'tool-search_notes',
        toolCallId: 'c1',
        state: 'output-available',
        input: {query: 'zeugma'},
        output: [],
      } as never,
      {type: 'text', text: 'See [[concepts/Zeugma]] for details.'},
    ],
  },
]

describe('ChatMessages', () => {
  it('should render user text and assistant markdown with a clickable citation', async () => {
    const onNavigate = vi.fn()
    const {container} = render(
      <MemoryRouter>
        <ChatMessages bookId="hofstadter" messages={messages} onNavigate={onNavigate} />
      </MemoryRouter>,
    )

    expect(screen.getByText('What is zeugma?')).toBeInTheDocument()
    expect(container.querySelector('[data-markdown-mode="chat"]')).toBeInTheDocument()
    await userEvent.click(screen.getByText('Zeugma'))
    expect(onNavigate).toHaveBeenCalledWith('concepts/Zeugma')
  })

  it('should show tool activity as a status line', () => {
    render(
      <MemoryRouter>
        <ChatMessages bookId="hofstadter" messages={messages} onNavigate={() => {}} />
      </MemoryRouter>,
    )

    expect(screen.getByText(/searched notes/i)).toBeInTheDocument()
  })
})
