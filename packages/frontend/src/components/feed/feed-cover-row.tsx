// ABOUTME: Typographic book cover and horizontally-scrollable themed row (drag + arrows).
// ABOUTME: Suppresses click-after-drag so dragging a row never accidentally opens a book.

import {useCallback, useEffect, useRef, useState} from 'react'
import type {
  EnrichedBook,
  PresentationBook,
} from '../../data/book-enrichment'
import {assetUrl} from '../../helpers/asset-url'

export const coverFaceColor = (hue: number): string =>
  `oklch(0.5 0.135 ${hue})`

// The shelf's compact phone variant matches the CSS mobile boundary (860px):
// smaller covers so a row reads as a strip of spines, not one dominant card.
const COMPACT_SHELF_QUERY = '(max-width: 860px)'
const COMPACT_COVER_WIDTH = 108
const COMPACT_COVER_HEIGHT = 156

const useCompactShelf = (): boolean => {
  const canQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  const [compact, setCompact] = useState(() =>
    canQuery ? window.matchMedia(COMPACT_SHELF_QUERY).matches : false,
  )
  useEffect(() => {
    if (!canQuery) return
    const query = window.matchMedia(COMPACT_SHELF_QUERY)
    const onChange = () => setCompact(query.matches)
    setCompact(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [canQuery])
  return compact
}

interface CoverProps {
  book: PresentationBook
  hue: number
  clusterShort: string
  width?: number
  height?: number
  onOpen: (book: EnrichedBook) => void
  onSelectEdition?: (bookId: string) => void
}

export const BookCover: React.FC<CoverProps> = ({
  book,
  hue,
  clusterShort,
  width,
  height,
  onOpen,
  onSelectEdition,
}) => {
  // Explicit dimensions (the hero's cover) always win; the shelf's default
  // size collapses on phone widths.
  const compact = useCompactShelf()
  const resolvedWidth = width ?? (compact ? COMPACT_COVER_WIDTH : 172)
  const resolvedHeight = height ?? (compact ? COMPACT_COVER_HEIGHT : 250)
  const titleSize = Math.round(resolvedWidth * 0.155)
  const authorSize = Math.round(resolvedWidth * 0.083)
  const [coverFailed, setCoverFailed] = useState(false)
  const showCoverImage = Boolean(book.coverImage) && !coverFailed
  return (
    <div className="feed-cover-card" style={{width: resolvedWidth}}>
      <button
        className="feed-cover"
        style={{width: resolvedWidth}}
        onClick={() => onOpen(book)}
        aria-label={`Open ${book.title}`}
      >
        <div
          className="feed-cover-face"
          style={{width: resolvedWidth, height: resolvedHeight, background: coverFaceColor(hue)}}
        >
          {showCoverImage ? (
            <>
              <img
                className="feed-cover-image"
                src={assetUrl(book.id, book.coverImage!)}
                alt={`Cover of ${book.title}`}
                loading="lazy"
                width={resolvedWidth}
                height={resolvedHeight}
                onError={() => setCoverFailed(true)}
              />
              <div className="feed-cover-image-lockup">
                <div className="feed-cover-image-title">{book.title}</div>
                <div className="feed-cover-image-author">
                  {book.authors.join(', ')}
                </div>
                {book.year ? (
                  <div className="feed-cover-image-year">{book.year}</div>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <div className="feed-cover-frame" />
              <div className="feed-cover-inner">
                <div className="feed-cover-tag">{clusterShort}</div>
                <div className="feed-cover-title" style={{fontSize: titleSize}}>
                  {book.title}
                </div>
                <div className="feed-cover-author" style={{fontSize: authorSize}}>
                  {book.authors.join(', ')}
                </div>
                {book.year ? (
                  <div className="feed-cover-year">{book.year}</div>
                ) : null}
              </div>
            </>
          )}
          {book.essence ? (
            <div className="feed-cover-essence">
              <div>
                <p>&ldquo;{book.essence}&rdquo;</p>
                <span className="feed-cover-open">Open the belief →</span>
              </div>
            </div>
          ) : null}
        </div>
      </button>
      {book.editions?.length && onSelectEdition ? (
        <div
          className="feed-edition-pills"
          aria-label={`${book.title} languages`}
        >
          {book.editions.map((edition) => (
            <button
              key={edition.bookId}
              className="feed-edition-pill"
              aria-label={`${edition.label} edition`}
              aria-pressed={edition.bookId === book.id}
              onClick={(event) => {
                event.stopPropagation()
                onSelectEdition(edition.bookId)
              }}
              type="button"
            >
              {edition.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

interface RowProps {
  label: string
  blurb?: string
  books: PresentationBook[]
  hueOf: (book: EnrichedBook) => number
  shortOf: (book: EnrichedBook) => string
  onOpen: (book: EnrichedBook) => void
  onSelectEdition?: (bookId: string) => void
}

export const ClusterRow: React.FC<RowProps> = ({
  label,
  blurb,
  books,
  hueOf,
  shortOf,
  onOpen,
  onSelectEdition,
}) => {
  const scRef = useRef<HTMLDivElement>(null)
  const movedRef = useRef(false)
  const dragRef = useRef<{x: number; sl: number} | null>(null)

  const scrollBy = (dir: 1 | -1) => {
    const el = scRef.current
    if (!el) return
    el.scrollBy({
      left: dir * Math.min(el.clientWidth * 0.8, 620),
      behavior: 'smooth',
    })
  }

  const onMove = useCallback((e: PointerEvent) => {
    const d = dragRef.current
    if (!d || !scRef.current) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 6) movedRef.current = true
    scRef.current.scrollLeft = d.sl - dx
  }, [])

  const onUp = useCallback(() => {
    dragRef.current = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    setTimeout(() => {
      movedRef.current = false
    }, 0)
  }, [onMove])

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scRef.current) return
    dragRef.current = {x: e.clientX, sl: scRef.current.scrollLeft}
    movedRef.current = false
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (movedRef.current) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  if (!books.length) return null

  return (
    <section className="feed-row" aria-label={label}>
      <div className="feed-row-head">
        <h2>{label}</h2>
        {blurb ? <span className="feed-row-blurb">{blurb}</span> : null}
        <span className="feed-row-count">
          {books.length} {books.length === 1 ? 'title' : 'titles'}
        </span>
      </div>
      <div className="feed-row-wrap">
        <button
          className="feed-row-arrow left"
          onClick={() => scrollBy(-1)}
          aria-label="Scroll left"
          type="button"
        >
          ‹
        </button>
        <div
          className="feed-row-scroll"
          ref={scRef}
          onPointerDown={onDown}
          onClickCapture={onClickCapture}
        >
          {books.map((b) => (
            <BookCover
              key={b.id}
              book={b}
              hue={hueOf(b)}
              clusterShort={shortOf(b)}
              onOpen={onOpen}
              onSelectEdition={onSelectEdition}
            />
          ))}
        </div>
        <button
          className="feed-row-arrow right"
          onClick={() => scrollBy(1)}
          aria-label="Scroll right"
          type="button"
        >
          ›
        </button>
      </div>
    </section>
  )
}
