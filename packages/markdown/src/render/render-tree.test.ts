// ABOUTME: Specifies semantic HAST output for GFM, math, source quotes, headings, and raw HTML.
// ABOUTME: Guards the presentation pipeline without importing React into the shared package.

import {toHtml} from 'hast-util-to-html'
import {describe, expect, it} from 'vitest'
import {renderMarkdownTree} from './render-tree'

describe('renderMarkdownTree', () => {
  it('renders GFM tables, tasks, deletion, and inline code', () => {
    const html = toHtml(renderMarkdownTree('| A |\n| --- |\n| `x` |\n\n- [x] done\n\n~~old~~'))

    expect(html).toContain('<table>')
    expect(html).toContain('<code>x</code>')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('<del>old</del>')
  })

  it('renders accepted math and preserves currency as text', () => {
    const html = toHtml(renderMarkdownTree('$x^2$ and $5 and $10'))

    expect(html).toContain('class="katex"')
    expect(html).toContain('$5 and $10')
  })

  it('renders a single-line display expression as KaTeX display markup', () => {
    const html = toHtml(renderMarkdownTree('$$E = mc^2$$'))

    expect(html).toContain('class="katex-display"')
  })

  it('renders source quotes, wiki metadata, and stable heading ids', () => {
    const html = toHtml(renderMarkdownTree('# Same\n\n# Same\n\n> Quote.\n>\n> — Source\n\n[[Target|Label]]'))

    expect(html).toContain('<h1 id="same">Same</h1>')
    expect(html).toContain('<h1 id="same-1">Same</h1>')
    expect(html).toContain('<figure class="source-quote">')
    expect(html).toContain('<figcaption class="source-quote-attribution">')
    expect(html).toContain('data-infinity-note-path="Target"')
  })

  it('renders math inside a wiki-link alias without losing the link', () => {
    const html = toHtml(renderMarkdownTree('[[Spread|$s$]]'))

    expect(html).toContain('data-infinity-note-path="Spread"')
    expect(html).toContain('class="katex"')
  })

  it('uses the application error color for invalid KaTeX', () => {
    const html = toHtml(renderMarkdownTree('$\\notACommand$'))

    expect(html).toContain('color:var(--accent)')
    expect(html).not.toContain('color:#cc0000')
  })

  it('keeps raw HTML inert', () => {
    const html = toHtml(renderMarkdownTree('<script>alert(1)</script>'))

    expect(html).not.toContain('<script>')
  })
})
