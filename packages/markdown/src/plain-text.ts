// ABOUTME: Projects visible, searchable Markdown text while preserving block and list boundaries.
// ABOUTME: Omits syntax-only URLs, definitions, and raw HTML from search and snippet text.

import type {Nodes, Parent, Root, RootContent} from 'mdast'

const normalized = (value: string) => value.replace(/\s+/g, ' ').trim()

const inlineText = (node: Nodes | Record<string, any>): string => {
  switch (node.type) {
    case 'text':
    case 'inlineCode':
    case 'code':
      return node.value ?? ''
    case 'inlineMath':
    case 'math':
      return node.value ? `$${node.value}$` : ''
    case 'image':
      return node.alt ?? ''
    case 'html':
    case 'definition':
      return ''
    default:
      return Array.isArray((node as Parent).children)
        ? (node as Parent).children.map(inlineText).join('')
        : ''
  }
}

const blockLines = (node: RootContent | Record<string, any>): string[] => {
  if (node.type === 'table') {
    return node.children.flatMap((row: Record<string, any>) => blockLines(row))
  }
  if (node.type === 'tableRow') {
    const value = normalized(
      node.children.map((cell: Record<string, any>) => inlineText(cell)).join(' '),
    )
    return value ? [value] : []
  }
  if (node.type === 'list') {
    return node.children.flatMap((child: Record<string, any>) => blockLines(child))
  }
  if (node.type === 'listItem' || node.type === 'blockquote' || node.type === 'sourceQuote') {
    return node.children.flatMap((child: Record<string, any>) => blockLines(child))
  }
  const value = normalized(inlineText(node))
  return value ? [value] : []
}

export const markdownPlainText = (tree: Root) =>
  tree.children.flatMap((node) => blockLines(node)).join('\n')

export const markdownSnippetText = (tree: Root) =>
  tree.children
    .filter((node) => node.type !== 'heading')
    .map((node) => blockLines(node).join(' '))
    .filter(Boolean)
    .slice(0, 2)
    .join(' ')
