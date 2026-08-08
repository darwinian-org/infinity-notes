// ABOUTME: Converts Infinity Notes wiki-link syntax into semantic MDAST nodes.
// ABOUTME: Separates navigation targets from aliases while excluding code, links, embeds, and fragments.

import {findAndReplace} from 'mdast-util-find-and-replace'
import type {Root, Text} from 'mdast'
import type {Plugin} from 'unified'
import type {WikiLink} from '../mdast'

const WIKI_LINK = /(?<!!)\[\[([^\]|#\n]+?)(?:\|([^\]\n]+?))?\]\]/g

export interface ParsedWikiLink {
  target: string
  alias?: string
}

interface MatchInfo {
  index: number
  stack: Array<Record<string, any>>
}

const matchPosition = (match: string, info: MatchInfo) => {
  const text = info.stack.at(-1) as Text | undefined
  const start = text?.position?.start
  if (!start || start.offset === undefined) return undefined
  return {
    start: {
      line: start.line,
      column: start.column + info.index,
      offset: start.offset + info.index,
    },
    end: {
      line: start.line,
      column: start.column + info.index + match.length,
      offset: start.offset + info.index + match.length,
    },
  }
}

const textSlice = (node: Text, start: number, end?: number): Text => {
  const value = node.value.slice(start, end)
  if (node.position?.start.offset === undefined || node.position.end.offset === undefined) {
    return {type: 'text', value}
  }
  const sourceStart = node.position.start
  const sourceEnd = node.position.end
  const sliceEnd = end ?? node.value.length
  return {
    type: 'text',
    value,
    position: {
      start: {
        line: sourceStart.line,
        column: sourceStart.column + start,
        offset: sourceStart.offset + start,
      },
      end: {
        line: sourceEnd.line,
        column: sourceStart.column + sliceEnd,
        offset: sourceStart.offset + sliceEnd,
      },
    },
  }
}

const compositePosition = (start: Text, startOffset: number, end: Text, endOffset: number) => {
  if (start.position?.start.offset === undefined || end.position?.start.offset === undefined) {
    return undefined
  }
  return {
    start: {
      line: start.position.start.line,
      column: start.position.start.column + startOffset,
      offset: start.position.start.offset + startOffset,
    },
    end: {
      line: end.position.start.line,
      column: end.position.start.column + endOffset,
      offset: end.position.start.offset + endOffset,
    },
  }
}

export const parseWikiLink = (
  targetValue: string,
  aliasValue?: string,
): ParsedWikiLink | null => {
  const target = targetValue.trim()
  if (!target) return null
  const alias = aliasValue?.trim()
  return {target, alias: alias || undefined}
}

const wikiLinkNode = (
  targetValue: string,
  aliasValue: string | undefined,
  children: Array<Record<string, any>>,
  position?: Record<string, any>,
): WikiLink | null => {
  const parsed = parseWikiLink(targetValue, aliasValue)
  if (!parsed) return null
  const label = parsed.alias ?? parsed.target.split('/').pop() ?? parsed.target
  return {
    type: 'wikiLink',
    target: parsed.target,
    alias: parsed.alias,
    aliasWasEmpty: aliasValue !== undefined && !aliasValue.trim(),
    children: children.length ? children : [{type: 'text', value: label} as Text],
    position,
    data: {
      hName: 'a',
      hProperties: {dataInfinityNotePath: parsed.target},
    },
  }
}

const isProtectedParent = (node: Record<string, any>) =>
  node.type === 'code' ||
  node.type === 'inlineCode' ||
  node.type === 'link' ||
  node.type === 'linkReference' ||
  node.type === 'wikiLink'

/**
 * `remark-math` splits a wiki alias around inline math before normal remark
 * transforms run.  Reassemble that contiguous phrasing sequence into one
 * semantic wiki-link node, retaining the already-parsed child nodes so KaTeX,
 * emphasis, and future phrasing extensions compose naturally.
 */
const composeSplitWikiLinks = (node: Record<string, any>, source: string) => {
  if (isProtectedParent(node) || !Array.isArray(node.children)) return

  const result: Array<Record<string, any>> = []
  const children = node.children as Array<Record<string, any>>
  let index = 0

  while (index < children.length) {
    const first = children[index]
    if (first.type !== 'text') {
      result.push(first)
      index++
      continue
    }

    const opener = first.value.lastIndexOf('[[')
    const openerPrefix = opener >= 0 ? first.value.slice(opener + 2) : ''
    const separator = openerPrefix.indexOf('|')
    const targetValue = separator >= 0 ? openerPrefix.slice(0, separator) : ''
    if (
      opener < 0 ||
      first.value[opener - 1] === '!' ||
      separator < 0 ||
      targetValue.includes('#') ||
      !targetValue.trim()
    ) {
      result.push(first)
      index++
      continue
    }

    const aliasChildren: Array<Record<string, any>> = []
    const firstAliasStart = opener + 2 + separator + 1
    if (firstAliasStart < first.value.length) {
      aliasChildren.push(textSlice(first as Text, firstAliasStart))
    }

    let closingIndex = -1
    let closingOffset = -1
    for (let candidate = index + 1; candidate < children.length; candidate++) {
      const part = children[candidate]
      if (part.type === 'text') {
        const close = part.value.indexOf(']]')
        if (close >= 0) {
          closingIndex = candidate
          closingOffset = close
          break
        }
      }
      aliasChildren.push(part)
    }

    if (closingIndex < 0) {
      result.push(first)
      index++
      continue
    }

    const closing = children[closingIndex] as Text
    if (closingOffset > 0) aliasChildren.push(textSlice(closing, 0, closingOffset))
    const alias =
      first.position?.start.offset !== undefined && closing.position?.start.offset !== undefined
        ? source.slice(
            first.position.start.offset + firstAliasStart,
            closing.position.start.offset + closingOffset,
          )
        : aliasChildren.map((part) => part.value ?? '').join('')
    const link = wikiLinkNode(
      targetValue,
      alias,
      aliasChildren,
      compositePosition(first as Text, opener, closing, closingOffset + 2),
    )
    if (!link) {
      result.push(first)
      index++
      continue
    }

    if (opener > 0) result.push(textSlice(first as Text, 0, opener))
    result.push(link)
    if (closingOffset + 2 < closing.value.length) {
      result.push(textSlice(closing, closingOffset + 2))
    }
    index = closingIndex + 1
  }

  node.children = result
  for (const child of result) composeSplitWikiLinks(child, source)
}

export const remarkWikiLinks: Plugin<[], Root> = () => (tree, file) => {
  findAndReplace(
    tree,
    [
      WIKI_LINK,
      (match: string, targetValue: string, aliasValue: string | undefined, info: MatchInfo) => {
        return wikiLinkNode(
          targetValue,
          aliasValue,
          [],
          matchPosition(match, info),
        ) || false
      },
    ],
    {ignore: ['link', 'linkReference', 'wikiLink']},
  )
  composeSplitWikiLinks(tree, String(file.value))
}
