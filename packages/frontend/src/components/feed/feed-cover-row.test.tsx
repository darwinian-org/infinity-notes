// ABOUTME: Tests image-backed book covers and their typographic fallback.

import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {BookCover} from './feed-cover-row'
import type {EnrichedBook, PresentationBook} from '../../data/book-enrichment'

const book = (coverImage?: string): EnrichedBook => ({
  id: 'sapiens',
  title: 'Sapiens',
  authors: ['Yuval Noah Harari'],
  description: 'A history of humankind.',
  noteCount: 88,
  cluster: 'power',
  clusterName: 'Power & Society',
  essence: 'Shared stories scale cooperation.',
  synthesis: 'A synthesis.',
  year: '2011',
  kindred: [],
  ...(coverImage ? {coverImage} : {}),
})

const renderCover = (coverImage?: string) => {
  const onOpen = vi.fn()
  const view = render(
    <BookCover
      book={book(coverImage)}
      hue={352}
      clusterShort="Power"
      onOpen={onOpen}
    />,
  )
  return {onOpen, ...view}
}

describe('BookCover', () => {
  it('collapses to the compact phone cover when the viewport is phone-width', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
      ({
        matches: query === '(max-width: 860px)',
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => true,
      }) as MediaQueryList,
    )
    renderCover('assets/cover.jpg')

    const img = screen.getByRole('img', {name: 'Cover of Sapiens'})
    expect(img).toHaveAttribute('width', '108')
    expect(img).toHaveAttribute('height', '156')
  })

  it('uses the book asset route for a declared cover image', () => {
    renderCover('assets/cover.jpg')

    expect(screen.getByRole('img', {name: 'Cover of Sapiens'})).toHaveAttribute(
      'src',
      '/api/books/sapiens/assets/cover.jpg',
    )
  })

  it('lazy-loads the cover image with explicit dimensions', () => {
    render(
      <BookCover
        book={book('assets/cover.jpg')}
        hue={352}
        clusterShort="Power"
        width={200}
        height={300}
        onOpen={() => {}}
      />,
    )

    const img = screen.getByRole('img', {name: 'Cover of Sapiens'})
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('width', '200')
    expect(img).toHaveAttribute('height', '300')
  })

  it('keeps the title, authors, and year visible over a declared cover image', () => {
    const {container} = renderCover('assets/cover.jpg')

    const lockup = container.querySelector('.feed-cover-image-lockup')
    expect(lockup).toBeInTheDocument()
    expect(lockup).toHaveTextContent('Sapiens')
    expect(lockup).toHaveTextContent('Yuval Noah Harari')
    expect(lockup).toHaveTextContent('2011')
  })

  it('keeps the typographic face when no cover image is declared', () => {
    const {container} = renderCover()

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(container.querySelector('.feed-cover-image-lockup')).not.toBeInTheDocument()
    expect(screen.getByText('Sapiens')).toBeInTheDocument()
  })

  it('falls back to the typographic face when the cover image fails', () => {
    const {container} = renderCover('assets/cover.jpg')

    fireEvent.error(screen.getByRole('img', {name: 'Cover of Sapiens'}))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(container.querySelector('.feed-cover-image-lockup')).not.toBeInTheDocument()
    expect(screen.getByText('Sapiens')).toBeInTheDocument()
  })

  it('selects a language edition without opening the primary cover', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const onSelectEdition = vi.fn()
    const ageBook: PresentationBook = {
      ...book('assets/cover.jpg'),
      id: 'age-of-thinking-en',
      title: 'The Age of Thinking',
      editions: [
        {label: 'EN', bookId: 'age-of-thinking-en'},
        {label: '한국어', bookId: 'age-of-thinking-ko'},
      ],
    }

    render(
      <BookCover
        book={ageBook}
        hue={244}
        clusterShort="Mind & Models"
        onOpen={onOpen}
        onSelectEdition={onSelectEdition}
      />,
    )

    expect(screen.getByRole('button', {name: 'EN edition'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: '한국어 edition'}))

    expect(onSelectEdition).toHaveBeenCalledWith('age-of-thinking-ko')
    expect(onOpen).not.toHaveBeenCalled()
  })
})
