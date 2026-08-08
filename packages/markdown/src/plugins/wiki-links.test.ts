// ABOUTME: Specifies wiki-link targets, aliases, exclusions, and HAST metadata.
// ABOUTME: Prevents code/link contents and deferred embed/fragment syntax from becoming wiki links.

import type {Root} from 'mdast'
import {describe, expect, it} from 'vitest'
import {parseMarkdown} from '../analyze'

const wikiNodes = (tree: Root) => {
  const nodes: Array<Record<string, unknown>> = []
  const walk = (node: Record<string, any>) => {
    if (node.type === 'wikiLink') nodes.push(node)
    node.children?.forEach(walk)
  }
  walk(tree)
  return nodes
}

describe('wiki links', () => {
  it('separates target identity from an alias label', () => {
    const nodes = wikiNodes(parseMarkdown('[[A/B]] and [[A/B|Readable label]]'))

    expect(nodes.map(({target, alias}) => ({target, alias}))).toEqual([
      {target: 'A/B', alias: undefined},
      {target: 'A/B', alias: 'Readable label'},
    ])
    expect(nodes[1].data).toMatchObject({
      hName: 'a',
      hProperties: {dataInfinityNotePath: 'A/B'},
    })
  })

  it('uses the final target segment as the label when a link has no alias', () => {
    const [node] = wikiNodes(parseMarkdown('[[concepts/Zeugma]]'))

    expect(node.children).toEqual([{type: 'text', value: 'Zeugma'}])
  })

  it('recognizes wiki links in GFM table cells', () => {
    expect(wikiNodes(parseMarkdown('| Link |\n| --- |\n| [[Target]] |'))).toHaveLength(1)
  })

  it('preserves inline math inside a wiki-link alias', () => {
    const [node] = wikiNodes(parseMarkdown('The [[Spread|$s$]] compensates market makers.'))

    expect(node).toMatchObject({target: 'Spread', alias: '$s$'})
    expect(node.children).toEqual([
      expect.objectContaining({type: 'inlineMath', value: 's'}),
    ])
  })

  it('leaves wiki-looking text in code and ordinary links literal', () => {
    const tree = parseMarkdown('`[[Inline]]`\n\n```\n[[Block]]\n```\n\n[ordinary [[label]]](https://example.com)')

    expect(wikiNodes(tree)).toHaveLength(0)
  })

  it('leaves deferred fragment and embed syntax literal', () => {
    expect(wikiNodes(parseMarkdown('[[Target#Part]] and ![[Image]]'))).toHaveLength(0)
  })
})
