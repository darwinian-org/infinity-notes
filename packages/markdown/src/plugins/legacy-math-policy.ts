// ABOUTME: Applies Infinity Notes' established single-dollar math acceptance rules after remark-math.
// ABOUTME: Rejected expressions are restored verbatim as text so currency prose remains readable.

import type {InlineMath, Math as MathNode, Paragraph, Root, Text} from 'mdast'
import type {Plugin} from 'unified'
import {visit} from 'unist-util-visit'

const isAcceptedInlineMath = (raw: string, nextCharacter: string | undefined) => {
  const content = raw.slice(1, -1)
  return (
    raw.startsWith('$') &&
    raw.endsWith('$') &&
    content.length > 0 &&
    !/[\s$]/.test(content[0]) &&
    !/\s$/.test(content) &&
    !/\d/.test(nextCharacter ?? '')
  )
}

export const remarkLegacyMathPolicy: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file.value)

  visit(tree, 'paragraph', (node: Paragraph, index, parent) => {
    if (
      index === undefined ||
      !parent ||
      node.children.length !== 1 ||
      node.children[0].type !== 'inlineMath' ||
      node.children[0].position?.start.offset === undefined ||
      node.children[0].position.end.offset === undefined
    ) {
      return
    }

    const inlineMath = node.children[0]
    const raw = source.slice(inlineMath.position.start.offset, inlineMath.position.end.offset)
    if (!raw.startsWith('$$') || !raw.endsWith('$$')) return

    const replacement: MathNode = {
      type: 'math',
      value: inlineMath.value,
      position: node.position,
      data: {
        hName: 'pre',
        hChildren: [{
          type: 'element',
          tagName: 'code',
          properties: {className: ['language-math', 'math-display']},
          children: [{type: 'text', value: inlineMath.value}],
        }],
      },
    }
    parent.children[index] = replacement
  })

  visit(tree, 'inlineMath', (node: InlineMath, index, parent) => {
    if (index === undefined || !parent || node.position?.start.offset === undefined || node.position.end.offset === undefined) {
      return
    }
    const start = node.position.start.offset
    const end = node.position.end.offset
    const raw = source.slice(start, end)
    if (isAcceptedInlineMath(raw, source[end])) return

    const replacement: Text = {type: 'text', value: raw, position: node.position}
    parent.children[index] = replacement
  })
}
