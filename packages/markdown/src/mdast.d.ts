// ABOUTME: Adds typed Infinity Notes semantic nodes to the MDAST node maps.
// ABOUTME: These nodes retain domain meaning while converting through standard remark-rehype behavior.

import type {BlockContent, Parent, PhrasingContent} from 'mdast'

export interface WikiLink extends Parent {
  type: 'wikiLink'
  target: string
  alias?: string
  aliasWasEmpty?: boolean
  children: PhrasingContent[]
  data: {
    hName: 'a'
    hProperties: {dataInfinityNotePath: string}
  }
}

export interface SourceQuote extends Parent {
  type: 'sourceQuote'
  children: BlockContent[]
  data: {
    hName: 'figure'
    hProperties: {className: ['source-quote']}
  }
}

export interface SourceQuoteAttribution extends Parent {
  type: 'sourceQuoteAttribution'
  children: PhrasingContent[]
  data: {
    hName: 'figcaption'
    hProperties: {className: ['source-quote-attribution']}
  }
}

declare module 'mdast' {
  interface PhrasingContentMap {
    wikiLink: WikiLink
  }

  interface RootContentMap {
    sourceQuote: SourceQuote
  }

  interface BlockContentMap {
    sourceQuoteAttribution: SourceQuoteAttribution
  }
}
