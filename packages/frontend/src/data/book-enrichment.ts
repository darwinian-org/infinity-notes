// ABOUTME: Cluster catalogue and per-book enrichment (essence, synthesis, year, kindred).
// ABOUTME: Frontend overlay until the worker can ship the same fields inside BookMeta.

import type {BookMeta} from '@infinity-notes/note-processor'
import type {EditorialRotationEntry} from './feed-helpers'
import presentationsData from './curation/presentations.json'
import catalogData from './curation/published-catalog.json'
import shelvesRotation from './curation/shelves.json'
import shelvesData from './curation/shelves.json'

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

export const PRESENTATION_GROUPS: readonly PresentationGroupDefinition[] = presentationsData.groups as PresentationGroupDefinition[]

export const UNCATEGORIZED_CLUSTER_ID = 'uncategorized'

// Keep this list explicit: release verification compares it with live
// /api/books, and a newly deployed book must receive editorial curation here.
export const PUBLISHED_CATALOG_IDS: readonly string[] = catalogData.catalog_ids

type CatalogId = (typeof PUBLISHED_CATALOG_IDS)[number] & string

const PUBLISHED_CATALOG_ID_SET = new Set<string>(PUBLISHED_CATALOG_IDS)

function isCatalogId(id: string): id is CatalogId {
  return PUBLISHED_CATALOG_ID_SET.has(id)
}

// A deliberate, calendar-based recommendation sequence. The selector is pure
// and does not use visitors' behavior; unavailable scheduled books fall back
// to the first available entry in this editorial order.
export const EDITORIAL_ROTATION: readonly EditorialRotationEntry[] = shelvesRotation.editorial_rotation as EditorialRotationEntry[]

export const CLUSTERS = shelvesData.clusters as ClusterDef[]

type ClusterId = (typeof CLUSTERS)[number]['id']

type CuratedBookEnrichment = Omit<BookEnrichment, 'cluster' | 'kindred'> & {
  cluster: ClusterId
  kindred: CatalogId[]
}

const CLUSTER_BY_ID: ReadonlyMap<string, ClusterDef> = new Map(
  CLUSTERS.map((c) => [c.id, c]),
)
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
const bookModules = import.meta.glob('./curation/books/*.json', {eager: true}) as Record<string, {default: {schema_version: number; id: string; cluster: string; essence: string; synthesis: string; year: string; kindred: string[]}}>

export const ENRICHMENT: Record<string, {cluster: string; essence: string; synthesis: string; year: string; kindred: string[]}> = Object.fromEntries(
  Object.values(bookModules)
    .sort((a, b) => (a.default.id < b.default.id ? -1 : 1))
    .map((module) => {
      const {schema_version: _v, id, ...rest} = module.default
      return [id, rest]
    }),
)

function firstSentence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const sentence = trimmed.match(/[^.!?]+[.!?]/)?.[0]
  return (sentence ?? trimmed).trim()
}

export function enrichBook(book: BookMeta): EnrichedBook {
  const overlay = isCatalogId(book.id) ? ENRICHMENT[book.id] : undefined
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
