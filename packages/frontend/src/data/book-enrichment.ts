// ABOUTME: Cluster catalogue and per-book enrichment (essence, synthesis, year, kindred).
// ABOUTME: Frontend overlay until the worker can ship the same fields inside BookMeta.

import type {BookMeta} from '@infinity-notes/note-processor'
import type {EditorialRotationEntry} from './feed-helpers'

export interface ClusterDef {
  id: string
  short: string
  name: string
  hue: number
  blurb: string
}

export interface BookEnrichment {
  cluster: string
  essence: string
  synthesis: string
  year: string
  kindred: string[]
}

export interface EnrichedBook extends BookMeta {
  cluster: string
  clusterName: string
  essence: string
  synthesis: string
  year: string
  kindred: string[]
}

export interface PresentationEdition {
  label: string
  bookId: string
}

export interface PresentationBook extends EnrichedBook {
  presentationGroupId?: string
  editions?: readonly PresentationEdition[]
  presentationSearchText?: string
}

interface PresentationGroupDefinition {
  id: string
  primaryBookId: string
  editions: readonly PresentationEdition[]
  suppressedAliases?: readonly string[]
}

export const PRESENTATION_GROUPS: readonly PresentationGroupDefinition[] = [
  {
    id: 'age-of-thinking',
    primaryBookId: 'age-of-thinking-en',
    editions: [
      {label: 'EN', bookId: 'age-of-thinking-en'},
      {label: '한국어', bookId: 'age-of-thinking-ko'},
    ],
    suppressedAliases: ['age-of-thinking'],
  },
]

export const UNCATEGORIZED_CLUSTER_ID = 'uncategorized'

// Keep this list explicit: a newly deployed book should receive editorial
// curation here before it appears in the main topical shelves.
export const PUBLISHED_CATALOG_IDS = [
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
] as const

// A deliberate, calendar-based recommendation sequence. The selector is pure
// and does not use visitors' behavior; unavailable scheduled books fall back
// to the first available entry in this editorial order.
export const EDITORIAL_ROTATION: readonly EditorialRotationEntry[] = [
  {
    startsOn: '2026-07-28',
    endsOn: '2026-08-10',
    bookId: 'age-of-thinking',
    reason: 'Return to five Greek tools that still shape how we reason.',
  },
  {
    startsOn: '2026-08-11',
    endsOn: '2026-08-24',
    bookId: 'nexus',
    reason: 'Examine how information networks determine what a society can know.',
  },
  {
    startsOn: '2026-08-25',
    endsOn: '2026-09-07',
    bookId: 'great-mental-models',
    reason: 'Build a richer latticework for seeing one problem from many angles.',
  },
  {
    startsOn: '2026-09-08',
    endsOn: '2026-09-21',
    bookId: 'sapiens',
    reason: 'See how shared stories let strangers cooperate at civilizational scale.',
  },
  {
    startsOn: '2026-09-22',
    endsOn: '2026-10-05',
    bookId: 'fabric-of-reality',
    reason: 'Follow the explanatory threads linking knowledge, nature, and progress.',
  },
  {
    startsOn: '2026-10-06',
    endsOn: '2026-10-19',
    bookId: 'capital',
    reason: 'Make the social machinery of value and accumulation visible again.',
  },
]

export const CLUSTERS: ClusterDef[] = [
  {
    id: 'mind-models',
    short: 'Mind & Models',
    name: 'Mind & Models',
    hue: 244,
    blurb: 'How minds work, and the tools that make judgment clearer.',
  },
  {
    id: 'society-power',
    short: 'Society & Power',
    name: 'Society & Power',
    hue: 352,
    blurb: 'The institutions, networks, and stories that organize collective life.',
  },
  {
    id: 'science-reality',
    short: 'Science & Reality',
    name: 'Science & Reality',
    hue: 196,
    blurb: 'Explanations of nature, consciousness, and the world we inhabit.',
  },
  {
    id: 'meaning-life',
    short: 'Meaning & Life',
    name: 'Meaning & Life',
    hue: 34,
    blurb: 'Ways of meeting experience, purpose, and a human life.',
  },
  {
    id: 'economy-value',
    short: 'Economy & Value',
    name: 'Economy & Value',
    hue: 92,
    blurb: 'How value is created, measured, distributed, and contested.',
  },
]

const CLUSTER_BY_ID = new Map(CLUSTERS.map((c) => [c.id, c]))
const UNCATEGORIZED_CLUSTER: ClusterDef = {
  id: UNCATEGORIZED_CLUSTER_ID,
  short: 'Other',
  name: 'Other Perspectives',
  hue: 24,
  blurb: 'A newly added perspective awaiting editorial curation.',
}

export function getCluster(id: string): ClusterDef | null {
  if (id === UNCATEGORIZED_CLUSTER_ID) return UNCATEGORIZED_CLUSTER
  return CLUSTER_BY_ID.get(id) ?? null
}

// Curated enrichment for books currently in the catalog. Each entry mirrors the
// shape we expect to fold into meta.json once the worker schema gains these fields.
const ENRICHMENT: Record<string, BookEnrichment> = {
  sapiens: {
    cluster: 'society-power',
    essence: 'Shared fictions are what let strangers cooperate at scale.',
    synthesis:
      "Harari reads human history as the spread of imagined orders — money, gods, nations — that make millions of strangers move as one. Cognition gave us the trick; agriculture, empire, science and capitalism are its sequels.",
    year: '2011',
    kindred: ['homo-deus', 'nexus', 'great-mental-models'],
  },
  'homo-deus': {
    cluster: 'mind-models',
    essence: 'Humanism is being quietly replaced by Dataism.',
    synthesis:
      'Once humanity solved famine, plague and war, its agenda turned to upgrading itself. Harari argues the algorithms that once served us are inheriting the authority to decide what is good — and what counts as human.',
    year: '2016',
    kindred: ['sapiens', 'nexus', 'fabric-of-reality'],
  },
  nexus: {
    cluster: 'society-power',
    essence: 'Information networks decide which truths a society can hold.',
    synthesis:
      'From oral myth to AI, every leap in how we move information has reshaped political order. Harari traces the cost of mistaking more information for more truth — and what an AI-mediated network does to both.',
    year: '2024',
    kindred: ['sapiens', 'homo-deus', 'narrative-and-numbers'],
  },
  'fabric-of-reality': {
    cluster: 'science-reality',
    essence:
      'Reality is best explained by four interwoven strands, not one master theory.',
    synthesis:
      'Deutsch braids quantum physics, evolution, computation and epistemology into a single fabric: each is a deeper explanation than any can be on its own, and good explanations are the engine of human progress.',
    year: '1997',
    kindred: ['surfaces-and-essences', 'great-mental-models', 'homo-deus'],
  },
  'surfaces-and-essences': {
    cluster: 'mind-models',
    essence: 'Analogy is the engine of thought, not its decoration.',
    synthesis:
      'Every concept we hold is a category-in-disguise; every new thought is a leap from one analogy to another. Hofstadter and Sander argue that thinking, at every scale, is the constant mapping of essences across surfaces.',
    year: '2013',
    kindred: ['fabric-of-reality', 'great-mental-models', 'age-of-thinking'],
  },
  'great-mental-models': {
    cluster: 'mind-models',
    essence: 'Borrow models from every discipline; let them argue with each other.',
    synthesis:
      'A latticework of models — from physics to biology to economics — gives you more vantage points on the same situation. The argument among them is where judgement actually lives.',
    year: '2019',
    kindred: ['surfaces-and-essences', 'fabric-of-reality', 'narrative-and-numbers'],
  },
  'narrative-and-numbers': {
    cluster: 'economy-value',
    essence: 'Every valuation is a story dressed in numbers.',
    synthesis:
      "Damodaran insists the storyteller and the number-cruncher need each other: a price without a narrative is brittle, a narrative without numbers is wishful. Good investing is the discipline of holding both honest at once.",
    year: '2017',
    kindred: ['nexus', 'great-mental-models'],
  },
  'age-of-thinking': {
    cluster: 'mind-models',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'age-of-thinking-ko': {
    cluster: 'mind-models',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'age-of-thinking-en': {
    cluster: 'mind-models',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'a-world-appears': {
    cluster: 'science-reality',
    essence: 'Consciousness is a biological mystery that changes how we meet the world.',
    synthesis:
      'Michael Pollan follows consciousness from plant sentience and cellular bioelectricity through the biology of feeling and the phenomenology of thought. The result is less a settled theory than a more attentive relationship to the mystery of experience.',
    year: '2024',
    kindred: ['homo-deus', 'surfaces-and-essences', 'fabric-of-reality'],
  },
  capital: {
    cluster: 'economy-value',
    essence: 'Capital turns labor, money, and commodities into a system of accumulation.',
    synthesis:
      'Marx examines how commodities, labor-power, and money produce surplus value, and how capitalism conceals the social relations that sustain it. The book makes accumulation and class legible as a system rather than a series of isolated exchanges.',
    year: '1867',
    kindred: ['narrative-and-numbers', 'sapiens'],
  },
  'square-and-tower': {
    cluster: 'society-power',
    essence: 'Networks and hierarchies compete to shape global power.',
    synthesis:
      'Niall Ferguson reads history through the tension between informal networks and formal hierarchies. From the Reformation to the internet, neither form wins permanently; power changes as each exploits the weaknesses of the other.',
    year: '2017',
    kindred: ['nexus', 'sapiens', 'homo-deus'],
  },
  'mastra-guidebook': {
    cluster: 'mind-models',
    essence: 'A practical guide to building capable AI agents with clear tools and memory.',
    synthesis:
      'The Mastra guidebook frames agent systems as a discipline of explicit models, tools, memory, and evaluation. It turns the vague idea of an AI assistant into a set of design choices that can be inspected and improved.',
    year: '2025',
    kindred: ['great-mental-models', 'homo-deus', 'surfaces-and-essences'],
  },
}

function firstSentence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const sentence = trimmed.match(/[^.!?]+[.!?]/)?.[0]
  return (sentence ?? trimmed).trim()
}

export function enrichBook(book: BookMeta): EnrichedBook {
  const overlay = ENRICHMENT[book.id]
  const clusterId = overlay?.cluster ?? UNCATEGORIZED_CLUSTER_ID
  const cluster = getCluster(clusterId) ?? getCluster(UNCATEGORIZED_CLUSTER_ID)!
  return {
    ...book,
    cluster: cluster.id,
    clusterName: cluster.name,
    essence: overlay?.essence ?? firstSentence(book.description),
    synthesis: overlay?.synthesis ?? book.description,
    year: overlay?.year ?? '',
    kindred: overlay?.kindred ?? [],
  }
}

export function enrichBooks(books: BookMeta[]): EnrichedBook[] {
  return books.map(enrichBook)
}

function searchableBookText(book: EnrichedBook): string {
  return [
    book.title,
    book.authors.join(' '),
    book.description,
    book.essence,
    book.synthesis,
    book.clusterName,
  ].join(' ')
}

export function toPresentationBooks(
  books: EnrichedBook[],
): PresentationBook[] {
  const byId = new Map(books.map((book) => [book.id, book]))
  const groupByMemberId = new Map(
    PRESENTATION_GROUPS.flatMap((group) =>
      [
        ...group.editions.map(
          (edition) => [edition.bookId, group] as const,
        ),
        ...(group.suppressedAliases ?? []).map(
          (bookId) => [bookId, group] as const,
        ),
      ],
    ),
  )
  const emittedGroups = new Set<string>()

  return books.flatMap((book) => {
    const group = groupByMemberId.get(book.id)
    if (!group) return [book]

    const primary = byId.get(group.primaryBookId)
    if (!primary) return [book]
    if (emittedGroups.has(group.id)) return []
    emittedGroups.add(group.id)

    const availableEditions = group.editions.filter((edition) =>
      byId.has(edition.bookId),
    )
    const editionBooks = availableEditions.map(
      (edition) => byId.get(edition.bookId)!,
    )

    return [{
      ...primary,
      presentationGroupId: group.id,
      editions: availableEditions,
      presentationSearchText: editionBooks.map(searchableBookText).join(' '),
    }]
  })
}
