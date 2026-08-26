// ABOUTME: Verifies route-level book page behavior, including URL-driven chat entry.
// ABOUTME: Keeps query parsing at the route boundary and passes composition props downward.

import {render, screen} from '@testing-library/react'
import {MemoryRouter, Route, Routes} from 'react-router-dom'
import {describe, expect, it, vi} from 'vitest'
import {BookPage} from './book'

vi.mock('./book-notes-page', () => ({
  BookNotesPage: ({
    bookId,
    initiallyOpenChat,
  }: {
    bookId: string
    initiallyOpenChat?: boolean
  }) => (
    <div
      data-testid="book-notes-page"
      data-book-id={bookId}
      data-chat-open={String(Boolean(initiallyOpenChat))}
    />
  ),
}))

const renderBookRoute = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/books/:bookId" element={<BookPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('BookPage', () => {
  it('opens chat initially when the route has chat=1', () => {
    renderBookRoute('/books/sapiens?chat=1')

    expect(screen.getByTestId('book-notes-page')).toHaveAttribute(
      'data-chat-open',
      'true',
    )
  })

  it('leaves chat collapsed without the exact chat=1 query', () => {
    renderBookRoute('/books/sapiens?chat=0')

    expect(screen.getByTestId('book-notes-page')).toHaveAttribute(
      'data-chat-open',
      'false',
    )
  })
})
