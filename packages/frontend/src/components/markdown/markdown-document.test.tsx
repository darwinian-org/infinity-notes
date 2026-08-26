// ABOUTME: Specifies safe React rendering for shared Markdown semantics and GFM extensions.
// ABOUTME: Covers wiki aliases, book assets, tables, tasks, math, and inert raw HTML.

import {render, screen} from '@testing-library/react'
import {describe, expect, it} from 'vitest'
import {MarkdownDocument} from './markdown-document'

const renderDocument = (markdown: string) =>
  render(
    <MarkdownDocument
      bookId="test-book"
      markdown={markdown}
      mode="document"
    />,
  )

describe('MarkdownDocument', () => {
  it('renders GFM tables, task lists, strikethrough, and inline code', () => {
    const {container} = renderDocument('| A |\n| --- |\n| `x` |\n\n- [x] done\n\n~~old~~')

    expect(container.querySelector('.markdown-table-container table')).toBeInTheDocument()
    expect(container.querySelector('input[type="checkbox"]')).toBeChecked()
    expect(container.querySelector('del')).toHaveTextContent('old')
    expect(container.querySelector('code')).toHaveTextContent('x')
  })

  it('renders wiki aliases with target navigation identity', () => {
    renderDocument('See [[concepts/Target|Readable label]].')

    expect(screen.getByRole('link', {name: 'Readable label'})).toHaveAttribute(
      'href',
      '/books/test-book/concepts/Target',
    )
  })

  it('routes local images through the book asset endpoint', () => {
    const {container} = renderDocument('![Diagram](assets/diagram.png "Title")')

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      '/api/books/test-book/assets/diagram.png',
    )
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy')
  })

  it('keeps raw HTML and executable URLs inert', () => {
    const {container} = renderDocument('<script>alert(1)</script>\n\n[bad](javascript:alert(1))')

    expect(container.querySelector('script')).not.toBeInTheDocument()
    expect(screen.getByText('bad').closest('a')).toBeNull()
  })

  it('renders math without treating paired currency as math', () => {
    const {container} = renderDocument('$x^2$ costs $5 and $10')

    expect(container.querySelectorAll('.katex')).toHaveLength(1)
    expect(container).toHaveTextContent('$5 and $10')
  })
})
