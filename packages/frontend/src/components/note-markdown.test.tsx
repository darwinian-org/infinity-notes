import {render, screen} from '@testing-library/react'
import {describe, expect, it} from 'vitest'
import {NoteMarkdown} from './note-markdown'

const renderMarkdown = (markdown: string) =>
  render(<NoteMarkdown bookId="test-book" markdown={markdown} />)

describe('NoteMarkdown', () => {
  it('should render inline math through KaTeX', () => {
    const {container} = renderMarkdown('Energy: $E = mc^2$.')

    expect(container.querySelector('.katex')).toBeInTheDocument()
  })

  it('should render block math through KaTeX display markup', () => {
    const {container} = renderMarkdown('$$\nH = -\\sum p_i \\log p_i\n$$')

    expect(container.querySelector('.katex-display')).toBeInTheDocument()
  })

  it('should keep currency text from rendering as math', () => {
    const {container} = renderMarkdown('Cost: $5 today')

    expect(container.querySelectorAll('.katex')).toHaveLength(0)
    expect(screen.getByText('Cost: $5 today')).toBeInTheDocument()
  })

  it('should render escaped dollars as literal text', () => {
    const {container} = renderMarkdown('Backslash escape: \\$50.')

    expect(container.querySelector('p')).toHaveTextContent('Backslash escape: $50.')
  })

  it('should render math and backlinks in the same paragraph', () => {
    const {container} = renderMarkdown('Math $x^2$ and [[Welcome]].')

    expect(container.querySelector('.katex')).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Welcome'})).toHaveAttribute(
      'href',
      'Welcome',
    )
  })

  it('should render a backlink alias as the label without changing its target', () => {
    renderMarkdown('Start at [[threads/Root|Begin with the argument]].')

    expect(
      screen.getByRole('link', {name: 'Begin with the argument'}),
    ).toHaveAttribute('href', 'threads/Root')
  })

  it('should render images through the book asset route', () => {
    const {container} = renderMarkdown('![A diagram](assets/fig.png)')
    const img = container.querySelector('img')

    expect(img).toHaveAttribute('src', '/api/books/test-book/assets/fig.png')
    expect(img).toHaveAttribute('alt', 'A diagram')
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('should render images inline within paragraph text', () => {
    const {container} = renderMarkdown('Before ![fig](fig.png) after.')

    expect(container.querySelector('p img')).toHaveAttribute(
      'src',
      '/api/books/test-book/assets/fig.png',
    )
    expect(container.querySelector('p')).toHaveTextContent('Before')
    expect(container.querySelector('p')).toHaveTextContent('after.')
  })

  it('should render external image sources untouched', () => {
    const {container} = renderMarkdown('![External](https://example.com/fig.png)')

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://example.com/fig.png',
    )
  })

  it('should render images alongside math and backlinks', () => {
    const {container} = renderMarkdown(
      'See [[Welcome]], math $x^2$, and ![fig](fig.png).',
    )

    expect(container.querySelector('.katex')).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Welcome'})).toBeInTheDocument()
    expect(container.querySelector('img')).toBeInTheDocument()
  })
})
