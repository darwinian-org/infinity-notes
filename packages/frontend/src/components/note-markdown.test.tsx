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

  it('should keep paired currency amounts from rendering as math', () => {
    const {container} = renderMarkdown('Prices: $5 and $10')

    expect(container.querySelectorAll('.katex')).toHaveLength(0)
    expect(container).toHaveTextContent('Prices: $5 and $10')
  })

  it('renders a GFM table with inline extensions', () => {
    const {container} = renderMarkdown(
      '| Link | Value |\n| --- | --- |\n| [[Welcome\\|Home]] | `$x$` |',
    )

    expect(container.querySelector('.markdown-table-container table')).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Home'})).toHaveAttribute(
      'href',
      '/books/test-book/Welcome',
    )
    expect(container.querySelector('code')).toHaveTextContent('$x$')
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
      '/books/test-book/Welcome',
    )
  })

  it('should render a backlink alias as the label without changing its target', () => {
    renderMarkdown('Start at [[threads/Root|Begin with the argument]].')

    expect(
      screen.getByRole('link', {name: 'Begin with the argument'}),
    ).toHaveAttribute('href', '/books/test-book/threads/Root')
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

  it('renders an em-dash attribution outside the source quotation', () => {
    const {container} = renderMarkdown(
      '> Such myths give Sapiens the unprecedented ability to cooperate flexibly in large numbers.\n>\n> — Chapter 2: The Tree of Knowledge, on shared myths and cooperation',
    )

    const figure = container.querySelector('figure.source-quote')
    expect(figure).toBeInTheDocument()
    expect(figure?.querySelector('blockquote')).toHaveTextContent(
      'Such myths give Sapiens the unprecedented ability to cooperate flexibly in large numbers.',
    )
    expect(figure?.querySelector('figcaption')).toHaveTextContent(
      '— Chapter 2: The Tree of Knowledge, on shared myths and cooperation',
    )
    expect(figure?.querySelector('blockquote')).not.toHaveTextContent(
      'Chapter 2: The Tree of Knowledge',
    )
  })

  it('keeps ordinary blockquotes as blockquotes', () => {
    const {container} = renderMarkdown('> An ordinary quotation without a citation.')

    expect(container.querySelector('figure.source-quote')).not.toBeInTheDocument()
    expect(container.querySelector('blockquote')).toHaveTextContent(
      'An ordinary quotation without a citation.',
    )
  })
})
