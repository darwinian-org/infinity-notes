// ABOUTME: Converts a blockquote's final em-dash paragraph into a separate semantic attribution.
// ABOUTME: Ordinary blockquotes and attribution-only blocks remain unchanged.

import type {Blockquote, Paragraph, Root} from 'mdast'
import type {Plugin} from 'unified'
import {visit} from 'unist-util-visit'
import type {SourceQuote, SourceQuoteAttribution} from '../mdast'

const attributionParagraph = (node: Blockquote): Paragraph | undefined => {
  const last = node.children.at(-1)
  if (last?.type !== 'paragraph') return undefined
  const first = last.children[0]
  if (first?.type !== 'text' || !first.value.trimStart().startsWith('—')) return undefined
  return last
}

export const remarkSourceQuotes: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'blockquote', (node: Blockquote, index, parent) => {
    if (index === undefined || !parent) return
    const attribution = attributionParagraph(node)
    if (!attribution || node.children.length < 2) return

    const quoteChildren = node.children.slice(0, -1)
    const quote: Blockquote = {
      type: 'blockquote',
      children: quoteChildren,
      position: node.position,
    }
    const caption: SourceQuoteAttribution = {
      type: 'sourceQuoteAttribution',
      children: attribution.children,
      position: attribution.position,
      data: {
        hName: 'figcaption',
        hProperties: {className: ['source-quote-attribution']},
      },
    }
    const sourceQuote: SourceQuote = {
      type: 'sourceQuote',
      children: [quote, caption],
      position: node.position,
      data: {
        hName: 'figure',
        hProperties: {className: ['source-quote']},
      },
    }
    parent.children[index] = sourceQuote
  })
}
