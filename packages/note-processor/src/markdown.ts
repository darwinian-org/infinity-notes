import {analyzeMarkdown} from '@infinity-notes/markdown'

export const backlinkNames = (markdown: string): string[] => {
  return analyzeMarkdown(markdown).links.map(({target}) => target)
}
