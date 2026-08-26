// ABOUTME: Parses Markdown once and derives semantic facts, visible text, headings, and diagnostics.
// ABOUTME: This analysis-only pipeline is shared by note processing and Worker rebuilds.

import GithubSlugger, {slug} from 'github-slugger'
import type {Heading, Image, Root} from 'mdast'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkParse from 'remark-parse'
import {unified} from 'unified'
import {visit} from 'unist-util-visit'
import type {Position} from 'unist'
import {markdownPlainText, markdownSnippetText} from './plain-text'
import {remarkLegacyMathPolicy} from './plugins/legacy-math-policy'
import {remarkSourceQuotes} from './plugins/source-quotes'
import {remarkWikiLinks} from './plugins/wiki-links'
import type {MarkdownRenderMode} from './profile'
import type {WikiLink} from './mdast'

export interface MarkdownDiagnostic {
  code: string
  severity: 'warning' | 'error'
  message: string
  position?: Position
}

export interface MarkdownLinkFact {
  target: string
  label: string
  position?: Position
}

export interface MarkdownImageFact {
  source: string
  alt: string
  title?: string
  isLocal: boolean
  position?: Position
}

export interface MarkdownHeadingFact {
  depth: 1 | 2 | 3 | 4 | 5 | 6
  text: string
  id: string
  position?: Position
}

export interface MarkdownAnalysis {
  tree: Root
  links: readonly MarkdownLinkFact[]
  images: readonly MarkdownImageFact[]
  headings: readonly MarkdownHeadingFact[]
  plainText: string
  snippetText: string
  diagnostics: readonly MarkdownDiagnostic[]
}

export const markdownRemarkPlugins = [
  remarkGfm,
  remarkMath,
  remarkLegacyMathPolicy,
  remarkWikiLinks,
  remarkSourceQuotes,
] as const

const processor = () => {
  const instance = unified().use(remarkParse)
  for (const plugin of markdownRemarkPlugins) instance.use(plugin)
  return instance
}

export const parseMarkdown = (markdown: string): Root => {
  const instance = processor()
  return instance.runSync(instance.parse(markdown), {value: markdown}) as Root
}

const visibleText = (node: Record<string, any>): string => {
  if (typeof node.value === 'string') return node.value
  if (node.type === 'image') return node.alt ?? ''
  return node.children?.map(visibleText).join('') ?? ''
}

const isLocalImage = (source: string) =>
  !/^[a-z][a-z\d+.-]*:/i.test(source) && !source.startsWith('//')

const isSupportedImageSource = (source: string) =>
  isLocalImage(source) ||
  /^https?:/i.test(source) ||
  /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(source)

export const analyzeMarkdown = (
  markdown: string,
  _options: {mode?: MarkdownRenderMode} = {},
): MarkdownAnalysis => {
  const tree = parseMarkdown(markdown)
  const links: MarkdownLinkFact[] = []
  const images: MarkdownImageFact[] = []
  const headings: MarkdownHeadingFact[] = []
  const diagnostics: MarkdownDiagnostic[] = []
  const slugger = new GithubSlugger()
  const headingBases = new Set<string>()

  visit(tree, 'wikiLink', (node: WikiLink) => {
    links.push({
      target: node.target,
      label: visibleText(node),
      position: node.position,
    })
    if (node.aliasWasEmpty) {
      diagnostics.push({
        code: 'markdown/wiki-empty-alias',
        severity: 'warning',
        message: `Wiki link alias is empty: ${node.target}`,
        position: node.position,
      })
    }
  })
  visit(tree, 'image', (node: Image) => {
    images.push({
      source: node.url,
      alt: node.alt ?? '',
      title: node.title ?? undefined,
      isLocal: isLocalImage(node.url),
      position: node.position,
    })
    if (!node.alt) {
      diagnostics.push({
        code: 'markdown/image-empty-alt',
        severity: 'warning',
        message: 'Image is missing alternative text',
        position: node.position,
      })
    }
    if (!isSupportedImageSource(node.url)) {
      diagnostics.push({
        code: 'markdown/image-invalid-source',
        severity: 'warning',
        message: `Image uses an unsupported source: ${node.url}`,
        position: node.position,
      })
    }
  })
  visit(tree, 'heading', (node: Heading) => {
    const text = visibleText(node)
    const base = slug(text)
    const id = slugger.slug(text)
    headings.push({depth: node.depth, text, id, position: node.position})
    if (headingBases.has(base)) {
      diagnostics.push({
        code: 'markdown/heading-duplicate-id',
        severity: 'warning',
        message: `Duplicate heading id: ${base}`,
        position: node.position,
      })
    }
    headingBases.add(base)
  })

  return {
    tree,
    links,
    images,
    headings,
    plainText: markdownPlainText(tree),
    snippetText: markdownSnippetText(tree),
    diagnostics,
  }
}
