// ABOUTME: Specifies shared Markdown facts, block-aware text, headings, snippets, and diagnostics.
// ABOUTME: Ensures graph/search/preview consumers derive consistent meaning from one parsed tree.

import {describe, expect, it} from 'vitest'
import {analyzeMarkdown} from './analyze'

describe('analyzeMarkdown', () => {
  it('collects wiki, image, and duplicate heading facts', () => {
    const analysis = analyzeMarkdown('# Same\n\n# Same\n\n[[Target|Label]] ![Diagram](assets/a.png)')

    expect(analysis.links).toEqual([
      expect.objectContaining({target: 'Target', label: 'Label'}),
    ])
    expect(analysis.images).toEqual([
      expect.objectContaining({source: 'assets/a.png', alt: 'Diagram', isLocal: true}),
    ])
    expect(analysis.headings.map(({id}) => id)).toEqual(['same', 'same-1'])
    expect(analysis.diagnostics.map(({code}) => code)).toContain(
      'markdown/heading-duplicate-id',
    )
  })

  it('projects visible text with block boundaries and without raw URLs', () => {
    const analysis = analyzeMarkdown('# Heading\n\nFirst paragraph.\n\n- One\n- Two\n\n[Site](https://secret.example) ![Diagram](assets/a.png) [[Target|Label]]')

    expect(analysis.plainText).toContain('Heading\nFirst paragraph.\nOne\nTwo')
    expect(analysis.plainText).toContain('Site Diagram Label')
    expect(analysis.plainText).not.toContain('secret.example')
    expect(analysis.plainText).not.toContain('assets/a.png')
    expect(analysis.snippetText).toBe('First paragraph. One Two')
  })

  it('warns when image alt text is empty', () => {
    expect(analyzeMarkdown('![](image.png)').diagnostics).toEqual([
      expect.objectContaining({code: 'markdown/image-empty-alt'}),
    ])
  })

  it('reports empty wiki aliases and unsupported image protocols', () => {
    const diagnostics = analyzeMarkdown(
      '[[Target|   ]] ![Unsafe](javascript:alert)',
    ).diagnostics

    expect(diagnostics.map(({code}) => code)).toEqual([
      'markdown/wiki-empty-alias',
      'markdown/image-invalid-source',
    ])
  })

  it('preserves GFM table cell and row boundaries in visible text', () => {
    const analysis = analyzeMarkdown('| A | B |\n| --- | --- |\n| One | Two |')

    expect(analysis.plainText).toBe('A B\nOne Two')
    expect(analysis.snippetText).toBe('A B One Two')
  })

  it('preserves math delimiters in text derived for search and snippets', () => {
    const analysis = analyzeMarkdown('Energy: $E = mc^2$.')

    expect(analysis.plainText).toBe('Energy: $E = mc^2$.')
    expect(analysis.snippetText).toBe('Energy: $E = mc^2$.')
  })

  it('reports link facts when a wiki-link alias contains math', () => {
    const analysis = analyzeMarkdown('Market makers earn [[Bid-Ask Spread|$s$]].')

    expect(analysis.links).toEqual([
      expect.objectContaining({target: 'Bid-Ask Spread', label: 's'}),
    ])
  })
})
