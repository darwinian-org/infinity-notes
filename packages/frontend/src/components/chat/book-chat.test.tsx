// ABOUTME: Tests the floating chat widget shell, state, and UI stream rendering
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {BookChat} from './book-chat'
import {getBookChat} from './chat-store'

vi.mock('../../api/cache', () => ({
  getCachedNote: vi.fn().mockResolvedValue(null),
}))

describe('BookChat', () => {
  it('renders the assistant returned by the Worker UI message stream', async () => {
    const responseBody = [
      'data: {"type":"start"}',
      'data: {"type":"start-step"}',
      'data: {"type":"text-start","id":"t1"}',
      'data: {"type":"text-delta","id":"t1","delta":"The central thesis is that reality matters."}',
      'data: {"type":"text-end","id":"t1"}',
      'data: {"type":"finish-step"}',
      'data: {"type":"finish","finishReason":"stop"}',
      'data: [DONE]',
      '',
    ].join('\n\n')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(responseBody, {
        headers: {'content-type': 'text/event-stream'},
      }),
    )

    try {
      const chat = getBookChat('production-stream-boundary')
      render(
        <MemoryRouter>
          <BookChat bookId="production-stream-boundary" initiallyOpen />
        </MemoryRouter>,
      )

      await userEvent.type(
        screen.getByRole('textbox'),
        'What is the central thesis of The Book of Elon?{Enter}',
      )

      await waitFor(() => {
        expect(chat.messages.some((message) => message.role === 'assistant')).toBe(true)
      })
      expect(
        await screen.findByText(
          (_content, element) =>
            element?.tagName === 'P' &&
            Boolean(element.textContent?.includes('The central thesis is that')),
        ),
      ).toBeInTheDocument()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('should start collapsed and expand into the chat panel', async () => {
    render(
      <MemoryRouter>
        <BookChat bookId="hofstadter" starterQuestions={['What is the core thesis?']} />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', {name: /chat about this book/i}))

    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(screen.getByText('What is the core thesis?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', {name: /close chat/i}))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('can start open and remains dismissible', async () => {
    render(
      <MemoryRouter>
        <BookChat bookId="hofstadter" initiallyOpen />
      </MemoryRouter>,
    )

    expect(screen.getByRole('textbox')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', {name: /close chat/i}))

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: /chat about this book/i}),
    ).toBeInTheDocument()
  })

  it('resets its open state when the routed book or initial intent changes', async () => {
    const {rerender} = render(
      <MemoryRouter>
        <BookChat bookId="book-a" />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <BookChat bookId="book-b" initiallyOpen />
      </MemoryRouter>,
    )
    expect(screen.getByRole('textbox')).toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <BookChat bookId="book-c" initiallyOpen={false} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <BookChat bookId="book-d" initiallyOpen />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', {name: /close chat/i}))

    rerender(
      <MemoryRouter>
        <BookChat bookId="book-d" initiallyOpen />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
