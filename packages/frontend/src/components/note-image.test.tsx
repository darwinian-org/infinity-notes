// ABOUTME: Tests for NoteImage: asset-route src rewriting, lazy loading, and
// ABOUTME: optional dimension attributes

import {render} from '@testing-library/react'
import {describe, expect, it} from 'vitest'
import {NoteImage} from './note-image'

describe('NoteImage', () => {
  it('should render book-relative sources through the asset route with lazy loading', () => {
    const {container} = render(
      <NoteImage bookId="capital" src="assets/fig.png" alt="Value diagram" />,
    )
    const img = container.querySelector('img')

    expect(img).toHaveAttribute('src', '/api/books/capital/assets/fig.png')
    expect(img).toHaveAttribute('alt', 'Value diagram')
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('should render external sources untouched', () => {
    const {container} = render(
      <NoteImage bookId="capital" src="https://example.com/fig.png" alt="External" />,
    )

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://example.com/fig.png',
    )
  })

  it('should apply optional width and height attributes', () => {
    const {container} = render(
      <NoteImage bookId="capital" src="fig.png" alt="Sized" width={400} height={300} />,
    )
    const img = container.querySelector('img')

    expect(img).toHaveAttribute('width', '400')
    expect(img).toHaveAttribute('height', '300')
  })
})
