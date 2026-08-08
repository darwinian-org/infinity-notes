// ABOUTME: Converts shared Markdown semantics into safe HAST with GFM, KaTeX, and heading ids.
// ABOUTME: Raw HTML remains inert because the pipeline never enables dangerous HTML conversion.

import type {Root as HastRoot} from 'hast'
import rehypeKatex from 'rehype-katex'
import rehypeSlug from 'rehype-slug'
import remarkRehype from 'remark-rehype'
import {unified} from 'unified'
import {markdownRemarkPlugins} from '../analyze'
import remarkParse from 'remark-parse'

export const markdownRehypePlugins = [
  [
    rehypeKatex,
    {
      throwOnError: false,
      trust: false,
      strict: 'warn',
      errorColor: 'var(--accent)',
    },
  ],
  rehypeSlug,
] as const

export const renderMarkdownTree = (markdown: string): HastRoot => {
  const instance = unified().use(remarkParse)
  for (const plugin of markdownRemarkPlugins) instance.use(plugin)
  instance.use(remarkRehype)
  for (const plugin of markdownRehypePlugins) {
    if (Array.isArray(plugin)) {
      instance.use(plugin[0] as any, plugin[1])
    } else {
      instance.use(plugin as any)
    }
  }
  return instance.runSync(instance.parse(markdown), {value: markdown}) as HastRoot
}
