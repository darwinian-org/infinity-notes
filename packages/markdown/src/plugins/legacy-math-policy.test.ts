// ABOUTME: Locks valid KaTeX syntax and legacy currency handling to the same parse pipeline.
// ABOUTME: Prevents paired currency amounts and digit-followed closers from becoming math.

import {describe, expect, it} from 'vitest'
import {parseMarkdown} from '../analyze'

const nodesOfType = (markdown: string, type: string) => {
  const found: Array<Record<string, any>> = []
  const walk = (node: Record<string, any>) => {
    if (node.type === type) found.push(node)
    node.children?.forEach(walk)
  }
  walk(parseMarkdown(markdown))
  return found
}

describe('legacy math policy', () => {
  it.each([
    ['$a$', 1],
    ['Before $a + b$ after', 1],
    ['$$a + b$$', 0],
    ['Cost: $5 today', 0],
    ['Paired: $5 and $10', 0],
    ['Escaped: \\$5', 0],
    ['$x$2', 0],
    ['$ x$', 0],
    ['$x $', 0],
    ['| value |\n| --- |\n| $x$ |', 1],
  ])('parses %j with %i inline math nodes', (markdown, count) => {
    expect(nodesOfType(markdown, 'inlineMath')).toHaveLength(count)
  })

  it('preserves block math', () => {
    expect(nodesOfType('$$\na + b\n$$', 'math')).toHaveLength(1)
  })

  it('parses a single-line display expression as block math', () => {
    expect(nodesOfType('$$E = mc^2$$', 'math')).toHaveLength(1)
  })

  it('preserves the source position of accepted math', () => {
    expect(nodesOfType('Before $x$ after', 'inlineMath')[0].position).toMatchObject({
      start: {offset: 7},
      end: {offset: 10},
    })
  })
})
