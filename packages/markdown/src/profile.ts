// ABOUTME: Defines immutable Markdown profiles and their ordered extension recipes.
// ABOUTME: Profiles are code-owned policy boundaries for document, preview, and chat rendering.

export type MarkdownRenderMode = 'document' | 'preview' | 'chat'

export interface MarkdownExtension {
  id: string
}

export interface MarkdownProfile {
  mode: MarkdownRenderMode
  extensions: readonly MarkdownExtension[]
}

export const createMarkdownProfile = (
  mode: MarkdownRenderMode,
  extensions: readonly MarkdownExtension[],
): MarkdownProfile => {
  const ids = new Set<string>()
  for (const extension of extensions) {
    if (ids.has(extension.id)) {
      throw new Error(`Duplicate Markdown extension id: ${extension.id}`)
    }
    ids.add(extension.id)
  }

  return Object.freeze({
    mode,
    extensions: Object.freeze([...extensions]),
  })
}

const defaultExtensions = Object.freeze([
  {id: 'gfm'},
  {id: 'math'},
  {id: 'legacy-math-policy'},
  {id: 'wiki-links'},
  {id: 'source-quotes'},
])

export const markdownProfiles: Readonly<
  Record<MarkdownRenderMode, MarkdownProfile>
> = Object.freeze({
  document: createMarkdownProfile('document', defaultExtensions),
  preview: createMarkdownProfile('preview', defaultExtensions),
  chat: createMarkdownProfile('chat', defaultExtensions),
})
