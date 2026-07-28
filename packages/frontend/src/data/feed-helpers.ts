// ABOUTME: Browse-feed utilities — year parsing, search, daily pick, kindred relation.
// ABOUTME: Pure functions kept independent of React so they can be tested in isolation.

import type {EnrichedBook, PresentationBook} from './book-enrichment'

export interface EditorialRotationEntry {
  startsOn: string
  endsOn: string
  bookId: string
  reason: string
}

export interface EditorialRecommendation {
  book: EnrichedBook
  reason: string
}

function indexPresentationBooks(
  books: readonly PresentationBook[],
): Map<string, PresentationBook> {
  const byId = new Map(books.map((book) => [book.id, book]))
  for (const book of books) {
    if (book.presentationGroupId) {
      byId.set(book.presentationGroupId, book)
    }
  }
  return byId
}

export function yearNum(year: string): number {
  const digits = year.match(/\d+/)?.[0]
  if (!digits) return 0
  const n = parseInt(digits, 10)
  return /bce/i.test(year) ? -n : n
}

export function matchScore(book: PresentationBook, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return false
  const hay = [
    book.title,
    book.authors.join(' '),
    book.essence,
    book.synthesis,
    book.description,
    book.clusterName,
    book.presentationSearchText ?? '',
  ]
    .join(' ')
    .toLowerCase()
  return q.split(/\s+/).every((term) => hay.includes(term))
}

export function dailyBook(
  books: EnrichedBook[],
  date: Date = new Date(),
): EnrichedBook | null {
  if (books.length === 0) return null
  const yearStart = new Date(date.getFullYear(), 0, 0)
  const doy = Math.floor((date.getTime() - yearStart.getTime()) / 86_400_000)
  return books[doy % books.length]
}

export function selectEditorialRecommendation(
  books: readonly PresentationBook[],
  schedule: readonly EditorialRotationEntry[],
  date: Date = new Date(),
): EditorialRecommendation | null {
  if (!books.length || !schedule.length) return null

  const byId = indexPresentationBooks(books)
  const day = date.toISOString().slice(5, 10)
  const active = schedule.find(
    (entry) => {
      const start = entry.startsOn.slice(5, 10)
      const end = entry.endsOn.slice(5, 10)
      return start <= end
        ? start <= day && day <= end
        : day >= start || day <= end
    },
  )
  const selected = active && byId.get(active.bookId)
  if (selected) return {book: selected, reason: active.reason}

  for (const entry of schedule) {
    const fallback = byId.get(entry.bookId)
    if (fallback) return {book: fallback, reason: entry.reason}
  }
  return null
}

export function feedRelated(
  book: EnrichedBook,
  allBooks: readonly PresentationBook[],
  maxCount = 4,
): PresentationBook[] {
  const byId = indexPresentationBooks(allBooks)
  const kindred = book.kindred
    .map((id) => byId.get(id))
    .filter((b): b is PresentationBook => Boolean(b) && b!.id !== book.id)
  const sameCluster = allBooks.filter(
    (b) => b.cluster === book.cluster && b.id !== book.id,
  )
  const seen = new Set<string>()
  const ordered: PresentationBook[] = []
  for (const candidate of [...kindred, ...sameCluster]) {
    if (seen.has(candidate.id)) continue
    seen.add(candidate.id)
    ordered.push(candidate)
    if (ordered.length >= maxCount) break
  }
  return ordered
}
