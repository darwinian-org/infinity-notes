// ABOUTME: Home page — "The Feed", a warm editorial browse of beliefs across modes of thought.
// ABOUTME: Wires hero, themed rows, search results, the detail drawer, and serendipity flows.

import {useCallback, useEffect, useMemo, useState} from 'react'
import {getCachedBooks} from '../api/cache'
import {
  EDITORIAL_ROTATION,
  UNCATEGORIZED_CLUSTER_ID,
  enrichBooks,
  getCluster,
  type EnrichedBook,
  type PresentationBook,
  toPresentationBooks,
} from '../data/book-enrichment'
import {
  feedRelated,
  matchScore,
  selectEditorialRecommendation,
} from '../data/feed-helpers'
import {FeedTopBar} from '../components/feed/feed-topbar'
import {FeedHero} from '../components/feed/feed-hero'
import {ClusterRow, BookCover} from '../components/feed/feed-cover-row'
import {FeedDrawer} from '../components/feed/feed-drawer'

const ROW_ORDER: ReadonlyArray<string> = [
  'understand-communicate',
  'human-potential',
  'decisions',
  'reality',
  'history',
  'structures-power',
  'civilization-machinery',
  'value',
  'coordination',
  'future-building',
  // A book no one has curated yet still belongs on the shelf; the row names its state.
  UNCATEGORIZED_CLUSTER_ID,
]

const hueOf = (book: EnrichedBook): number =>
  getCluster(book.cluster)?.hue ?? 24
const shortOf = (book: EnrichedBook): string =>
  getCluster(book.cluster)?.short ?? 'Unsorted'

export const HomePage: React.FC = () => {
  const [rawBooks, setRawBooks] = useState<EnrichedBook[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [trail, setTrail] = useState<EnrichedBook[]>([])

  useEffect(() => {
    getCachedBooks()
      .then((raw) => setRawBooks(enrichBooks(raw)))
      .finally(() => setLoading(false))
  }, [])

  const byId = useMemo(() => {
    const m = new Map<string, EnrichedBook>()
    rawBooks.forEach((b) => m.set(b.id, b))
    return m
  }, [rawBooks])

  const books = useMemo(() => toPresentationBooks(rawBooks), [rawBooks])

  const presentationOf = useCallback(
    (book: EnrichedBook): PresentationBook =>
      books.find(
        (candidate) =>
          candidate.id === book.id ||
          candidate.editions?.some((edition) => edition.bookId === book.id),
      ) ?? book,
    [books],
  )

  const recommendation = useMemo(
    () => selectEditorialRecommendation(books, EDITORIAL_ROTATION),
    [books],
  )
  const selBook = selectedId ? byId.get(selectedId) ?? null : null

  const openBook = useCallback(
    (book: EnrichedBook, opts?: {fresh?: boolean}) => {
      setSelectedId(book.id)
      setTrail((t) => {
        if (opts?.fresh) return [book]
        const last = t[t.length - 1]
        if (last && last.id === book.id) return t
        return [...t, book]
      })
    },
    [],
  )

  const openEdition = useCallback(
    (bookId: string) => {
      const edition = byId.get(bookId)
      if (edition) openBook(edition)
    },
    [byId, openBook],
  )

  const surprise = useCallback(() => {
    if (!books.length) return
    const pick = books[Math.floor(Math.random() * books.length)]
    openBook(pick, {fresh: true})
  }, [books, openBook])

  const stumble = useCallback(
    (from: EnrichedBook) => {
      const rel = feedRelated(presentationOf(from), books)
      if (!rel.length && !books.length) return
      const visited = new Set(trail.map((t) => presentationOf(t).id))
      const fresh = rel.filter((r) => !visited.has(r.id))
      const pool = fresh.length ? fresh : rel
      const next = pool.length
        ? pool[Math.floor(Math.random() * pool.length)]
        : books[Math.floor(Math.random() * books.length)]
      openBook(next)
    },
    [books, openBook, presentationOf, trail],
  )

  const close = useCallback(() => setSelectedId(null), [])

  const q = query.trim()
  const results = useMemo(
    () => (q ? books.filter((b) => matchScore(b, q)) : []),
    [q, books],
  )

  const rows = useMemo(() => {
    return ROW_ORDER.flatMap((id) => {
      const cluster = getCluster(id)
      if (!cluster) return []
      const bucket = books.filter((b) => b.cluster === id)
      if (!bucket.length) return []
      return [
        {
          key: cluster.id,
          label: cluster.name,
          blurb: cluster.blurb,
          books: bucket,
        },
      ]
    })
  }, [books])

  const lastOpened = trail[trail.length - 1]
  const becauseRow = lastOpened
    ? feedRelated(presentationOf(lastOpened), books)
    : []
  const selectedPresentation = selBook ? presentationOf(selBook) : null
  const drawerRelated = selectedPresentation
    ? feedRelated(selectedPresentation, books)
    : []

  return (
    <div className="feed-shell">
      <FeedTopBar query={query} onQuery={setQuery} onSurprise={surprise} />

      {q ? (
        <div className="feed-results">
          <div className="feed-results-head">
            <h2>{results.length ? 'Perspectives' : 'Nothing here'}</h2>
            <span className="feed-row-count">
              {results.length} matching &ldquo;{q}&rdquo;
            </span>
          </div>
          {results.length ? (
            <div className="feed-results-grid">
              {results.map((b) => (
                <BookCover
                  key={b.id}
                  book={b}
                  hue={hueOf(b)}
                  clusterShort={shortOf(b)}
                  onOpen={openBook}
                  onSelectEdition={openEdition}
                />
              ))}
            </div>
          ) : (
            <div className="feed-results-empty">
              No perspective matches that — try a thinker, a theme, or a single
              word.
            </div>
          )}
        </div>
      ) : recommendation ? (
        <>
          <FeedHero
            book={recommendation.book}
            hue={hueOf(recommendation.book)}
            clusterShort={shortOf(recommendation.book)}
            editorialReason={recommendation.reason}
            onOpen={openBook}
          />
          <div className="feed-rows">
            {becauseRow.length > 0 && lastOpened ? (
              <ClusterRow
                key={'because-' + lastOpened.id}
                label={`Because you opened ${lastOpened.title}`}
                blurb="threads worth following"
                books={becauseRow}
                hueOf={hueOf}
                shortOf={shortOf}
                onOpen={openBook}
                onSelectEdition={openEdition}
              />
            ) : null}
            {rows.map((r) => (
              <ClusterRow
                key={r.key}
                label={r.label}
                blurb={r.blurb}
                books={r.books}
                hueOf={hueOf}
                shortOf={shortOf}
                onOpen={openBook}
                onSelectEdition={openEdition}
              />
            ))}
          </div>
        </>
      ) : (
        <div
          style={{
            padding: '120px 40px',
            textAlign: 'center',
            fontFamily: 'var(--feed-body)',
            fontStyle: 'italic',
            color: 'var(--ink-soft)',
          }}
        >
          {loading
            ? 'Drawing the catalog…'
            : 'No perspectives are loaded yet.'}
        </div>
      )}

      <FeedDrawer
        book={selBook}
        related={drawerRelated}
        hueOf={hueOf}
        onClose={close}
        onPick={openBook}
        onStumble={stumble}
        editions={selectedPresentation?.editions}
        onSelectEdition={openEdition}
      />
    </div>
  )
}
