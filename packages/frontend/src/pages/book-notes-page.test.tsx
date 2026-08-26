import {render, screen, waitFor} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
} from '../api/cache'
import {BookNotesPage} from './book-notes-page'

vi.mock('../api/cache', () => ({
  getCachedBookMeta: vi.fn(),
  getCachedNote: vi.fn(),
  getCachedPreviews: vi.fn(),
  populateNoteCache: vi.fn(),
}))

vi.mock('../components/notes', () => ({
  Notes: () => <div data-testid="rendered-notes">Rendered notes</div>,
}))

vi.mock('../components/chat/book-chat', () => ({BookChat: () => null}))

const note = {
  path: 'Welcome',
  title: 'Welcome',
  snippet: '',
  markdown: '# Welcome',
  linkedFromNotes: [],
}

const renderPage = (bookId = 'complete-conversations-with-god') =>
  render(
    <MemoryRouter>
      <BookNotesPage bookId={bookId} notePaths={['Welcome']} />
    </MemoryRouter>,
  )

describe('BookNotesPage header title', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCachedPreviews).mockResolvedValue([])
    vi.mocked(getCachedNote).mockResolvedValue(note)
  })

  it('renders the catalog editorial title instead of the dashed book id', async () => {
    vi.mocked(getCachedBookMeta).mockResolvedValue({
      id: 'complete-conversations-with-god',
      title: 'The Complete Conversations with God',
      authors: ['Neale Donald Walsch'],
      description: 'A collected spiritual dialogue.',
      noteCount: 20,
    })

    renderPage()

    expect(
      await screen.findByRole('link', {name: 'The Complete Conversations with God'}),
    ).toHaveAttribute('href', '/books/complete-conversations-with-god')
    expect(screen.queryByText('complete-conversations-with-god')).not.toBeInTheDocument()
  })

  it('keeps rendering notes and humanizes the id when metadata fails', async () => {
    vi.mocked(getCachedBookMeta).mockRejectedValue(new Error('catalog unavailable'))

    renderPage()

    expect(await screen.findByTestId('rendered-notes')).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Complete Conversations With God'}),
    ).toHaveAttribute('href', '/books/complete-conversations-with-god')
  })

  it('keeps the fallback when the catalog has no matching record', async () => {
    vi.mocked(getCachedBookMeta).mockResolvedValue(null)

    renderPage('unknown-book')

    await waitFor(() =>
      expect(getCachedBookMeta).toHaveBeenCalledWith('unknown-book'),
    )
    expect(screen.getByRole('link', {name: 'Unknown Book'})).toBeInTheDocument()
  })
})
