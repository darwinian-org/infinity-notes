// ABOUTME: Tests the floating chat widget shell: toggle, empty state
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {BookChat} from './book-chat'

vi.mock('../../api/cache', () => ({
  getCachedNote: vi.fn().mockResolvedValue(null),
}))

describe('BookChat', () => {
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
})
