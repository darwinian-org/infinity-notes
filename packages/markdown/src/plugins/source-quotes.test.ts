// ABOUTME: Specifies the semantic separation of quoted prose from its em-dash attribution.
// ABOUTME: Preserves ordinary blockquotes and inline formatting within source quotes.

import {describe, expect, it} from 'vitest'
import {parseMarkdown} from '../analyze'

describe('source quotes', () => {
  it('turns a quoted final attribution into a semantic source quote', () => {
    const tree = parseMarkdown('> **Quoted prose.**\n>\n> — Chapter 2, on evidence')
    const node = tree.children[0] as Record<string, any>

    expect(node.type).toBe('sourceQuote')
    expect(node.data).toMatchObject({hName: 'figure', hProperties: {className: ['source-quote']}})
    expect(node.children.map((child: {type: string}) => child.type)).toEqual([
      'blockquote',
      'sourceQuoteAttribution',
    ])
  })

  it('keeps an ordinary blockquote unchanged', () => {
    expect(parseMarkdown('> Ordinary quote.').children[0].type).toBe('blockquote')
  })

  it('does not convert an attribution without quoted prose', () => {
    expect(parseMarkdown('> — Chapter 2').children[0].type).toBe('blockquote')
  })
})
