// ABOUTME: Tests for the enrichment merge — BookMeta gets cluster/essence/synthesis/kindred,
// ABOUTME: with safe fallbacks when no curated entry exists for a given book id.

import {describe, expect, it} from 'vitest'
import type {BookMeta} from '@infinity-notes/note-processor'
import {
  CLUSTERS,
  PUBLISHED_CATALOG_IDS,
  UNCATEGORIZED_CLUSTER_ID,
  enrichBook,
  enrichBooks,
  getCluster,
  toPresentationBooks,
} from './book-enrichment'

const sapiens: BookMeta = {
  id: 'sapiens',
  title: 'Sapiens: A Brief History of Humankind',
  authors: ['Yuval Noah Harari'],
  description:
    'A history of Homo sapiens organized around cooperation, myths, empires, markets, science, and power.',
  noteCount: 60,
}

const unknownBook: BookMeta = {
  id: 'made-up-book-id',
  title: 'A Book Not In Enrichment',
  authors: ['Nobody'],
  description: 'Two sentences. This is the second one.',
  noteCount: 1,
}

describe('enrichBook', () => {
  it('applies curated enrichment when present', () => {
    const enriched = enrichBook(sapiens)
    expect(enriched.cluster).not.toBe(UNCATEGORIZED_CLUSTER_ID)
    expect(enriched.essence.length).toBeGreaterThan(0)
    expect(enriched.synthesis.length).toBeGreaterThan(0)
    expect(enriched.year).not.toBe('')
    expect(enriched.clusterName).toBe(getCluster(enriched.cluster)?.name)
  })

  it('falls back gracefully for books without enrichment', () => {
    const enriched = enrichBook(unknownBook)
    expect(enriched.cluster).toBe(UNCATEGORIZED_CLUSTER_ID)
    expect(enriched.essence).toBe('Two sentences.')
    expect(enriched.synthesis).toBe(unknownBook.description)
    expect(enriched.year).toBe('')
    expect(enriched.kindred).toEqual([])
    expect(enriched.clusterName).toBe(
      getCluster(UNCATEGORIZED_CLUSTER_ID)?.name,
    )
  })

  it('preserves all BookMeta fields verbatim', () => {
    const enriched = enrichBook(sapiens)
    expect(enriched.id).toBe(sapiens.id)
    expect(enriched.title).toBe(sapiens.title)
    expect(enriched.authors).toEqual(sapiens.authors)
    expect(enriched.description).toBe(sapiens.description)
    expect(enriched.noteCount).toBe(sapiens.noteCount)
  })
})

describe('enrichBooks', () => {
  it('preserves input order', () => {
    const order = [unknownBook, sapiens]
    const enriched = enrichBooks(order)
    expect(enriched.map((b) => b.id)).toEqual(['made-up-book-id', 'sapiens'])
  })
})

describe('toPresentationBooks', () => {
  const ageEnglish: BookMeta = {
    id: 'age-of-thinking-en',
    title: 'The Age of Thinking',
    authors: ['Kim Yong-kyu'],
    description: 'Five Greek tools for thinking clearly.',
    noteCount: 33,
  }
  const ageKorean: BookMeta = {
    id: 'age-of-thinking-ko',
    title: '생각의 시대',
    authors: ['김용규'],
    description: '은유와 원리, 문법으로 생각하는 법.',
    noteCount: 33,
  }

  it('represents the Age language editions as one English-primary card', () => {
    const unrelated = enrichBook(sapiens)
    const raw = [unrelated, enrichBook(ageKorean), enrichBook(ageEnglish)]

    const presented = toPresentationBooks(raw)

    expect(presented.map((book) => book.id)).toEqual([
      'sapiens',
      'age-of-thinking-en',
    ])
    expect(presented[1]).toMatchObject({
      id: 'age-of-thinking-en',
      title: 'The Age of Thinking',
      editions: [
        {label: 'EN', bookId: 'age-of-thinking-en'},
        {label: '한국어', bookId: 'age-of-thinking-ko'},
      ],
    })
    expect(presented[0]).toBe(unrelated)
  })

  it('does not mutate either raw edition', () => {
    const raw = [enrichBook(ageEnglish), enrichBook(ageKorean)]
    const snapshot = structuredClone(raw)

    toPresentationBooks(raw)

    expect(raw).toEqual(snapshot)
  })

  it('suppresses the legacy Age record when both language editions are available', () => {
    const legacyAge: BookMeta = {
      id: 'age-of-thinking',
      title: 'The Age of Thinking',
      authors: ['Kim Yong-kyu'],
      description: 'The retained legacy edition route.',
      noteCount: 33,
    }
    const raw = enrichBooks([legacyAge, ageKorean, ageEnglish])

    const presented = toPresentationBooks(raw)

    expect(presented).toHaveLength(1)
    expect(presented[0]).toMatchObject({
      id: 'age-of-thinking-en',
      presentationGroupId: 'age-of-thinking',
      editions: [
        {label: 'EN', bookId: 'age-of-thinking-en'},
        {label: '한국어', bookId: 'age-of-thinking-ko'},
      ],
    })
    expect(
      presented[0].editions?.some(
        (edition) => edition.bookId === 'age-of-thinking',
      ),
    ).toBe(false)
    expect(raw.map((book) => book.id)).toContain('age-of-thinking')
  })
})

describe('published catalog curation', () => {
  const expectedPublishedCatalogIds = [
    'sapiens',
    'homo-deus',
    'nexus',
    'fabric-of-reality',
    'surfaces-and-essences',
    'great-mental-models',
    'narrative-and-numbers',
    'age-of-thinking',
    'age-of-thinking-ko',
    'age-of-thinking-en',
    'a-world-appears',
    'capital',
    'square-and-tower',
    'mastra-guidebook',
  ]

  it('records the complete currently-published catalog explicitly', () => {
    expect(PUBLISHED_CATALOG_IDS).toEqual(expectedPublishedCatalogIds)
  })

  it('assigns every published catalog book to one approved topical shelf', () => {
    const approvedShelves = new Set([
      'mind-models',
      'society-power',
      'science-reality',
      'meaning-life',
      'economy-value',
    ])

    for (const id of expectedPublishedCatalogIds) {
      const enriched = enrichBook({...sapiens, id})
      expect(enriched.cluster).not.toBe(UNCATEGORIZED_CLUSTER_ID)
      expect(approvedShelves.has(enriched.cluster)).toBe(true)
    }
  })
})

describe('CLUSTERS', () => {
  it('contains exactly the five approved topical shelves', () => {
    expect(CLUSTERS.map((c) => c.id)).toEqual([
      'mind-models',
      'society-power',
      'science-reality',
      'meaning-life',
      'economy-value',
    ])
  })

  it('every cluster has a unique id and a hue', () => {
    const ids = CLUSTERS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of CLUSTERS) {
      expect(typeof c.hue).toBe('number')
      expect(c.name.length).toBeGreaterThan(0)
    }
  })
})

describe('getCluster', () => {
  it('returns the cluster definition for known ids', () => {
    const mindModels = getCluster('mind-models')
    expect(mindModels?.short).toBe('Mind & Models')
  })

  it('returns null for unknown ids', () => {
    expect(getCluster('nope')).toBeNull()
  })
})
