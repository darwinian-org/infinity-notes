// ABOUTME: Tests image-backed book covers and their typographic fallback.

import {fireEvent, render, screen} from '@testing-library/react'
import {describe, expect, it, vi} from 'vitest'
import {BookCover} from './feed-cover-row'
import type {EnrichedBook} from '../../data/book-enrichment'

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
  render(
    <BookCover
      book={book(coverImage)}
      hue={352}
      clusterShort="Power"
      onOpen={onOpen}
    />,
  )
  return {onOpen}
}

describe('BookCover', () => {
  it('uses the book asset route for a declared cover image', () => {
    renderCover('assets/cover.jpg')

    expect(screen.getByRole('img', {name: 'Cover of Sapiens'})).toHaveAttribute(
      'src',
      '/api/books/sapiens/assets/cover.jpg',
    )
  })

  it('keeps the typographic face when no cover image is declared', () => {
    renderCover()

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Sapiens')).toBeInTheDocument()
  })

  it('falls back to the typographic face when the cover image fails', () => {
    renderCover('assets/cover.jpg')

    fireEvent.error(screen.getByRole('img', {name: 'Cover of Sapiens'}))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Sapiens')).toBeInTheDocument()
  })
})
