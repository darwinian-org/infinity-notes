// ABOUTME: Bottom detail sheet — cover, belief, synthesis, stumble button, kindred jumps.
// ABOUTME: Portaled to document.body to escape any ancestor containing-block clipping.

import {useEffect, useId, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {Link} from 'react-router-dom'
import type {
  EnrichedBook,
  PresentationEdition,
} from '../../data/book-enrichment'
import {assetUrl} from '../../helpers/asset-url'
import {coverFaceColor} from './feed-cover-row'

interface Props {
  book: EnrichedBook | null
  related: EnrichedBook[]
  hueOf: (book: EnrichedBook) => number
  onClose: () => void
  onPick: (book: EnrichedBook) => void
  onStumble: (from: EnrichedBook) => void
  editions?: readonly PresentationEdition[]
  onSelectEdition?: (bookId: string) => void
}

export const FeedDrawer: React.FC<Props> = ({
  book,
  related,
  hueOf,
  onClose,
  onPick,
  onStumble,
  editions,
  onSelectEdition,
}) => {
  const open = book !== null
  const titleId = useId()
  const sheetRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const wasOpenRef = useRef(false)
  // keep the last book mounted through the slide-out transition
  const [shown, setShown] = useState<EnrichedBook | null>(book)
  const [failedCoverSrc, setFailedCoverSrc] = useState<string | null>(null)
  // The grab zone (handle row) drags the sheet down to close it: the sheet
  // follows the pointer while held, then either passes the distance/velocity
  // threshold and closes or springs back.
  const dragRef = useRef<{startY: number; lastY: number; lastAt: number; dy: number} | null>(null)
  const [dragDy, setDragDy] = useState(0)

  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragRef.current = {startY: e.clientY, lastY: e.clientY, lastAt: e.timeStamp, dy: 0}
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Pointer capture is an optimization, not a requirement.
    }
  }

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    // Downward travel only; the sheet never chews into the page above it.
    drag.dy = Math.max(0, e.clientY - drag.startY)
    drag.lastAt = e.timeStamp
    drag.lastY = e.clientY
    setDragDy(drag.dy)
  }

  const onDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    dragRef.current = null
    setDragDy(0)
    if (!drag) return
    const elapsed = Math.max(1, e.timeStamp - drag.lastAt)
    const velocity = (e.clientY - drag.lastY) / elapsed
    const draggedFar = drag.dy > 80
    const flickedDown = drag.dy > 24 && velocity > 0.45
    if (draggedFar || flickedDown) onClose()
  }

  useEffect(() => {
    if (book) setShown(book)
  }, [book])

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const active = document.activeElement
      if (
        active instanceof HTMLElement &&
        !sheetRef.current?.contains(active)
      ) {
        returnFocusRef.current = active
      }
      closeRef.current?.focus()
    } else if (!open && wasOpenRef.current) {
      const target = returnFocusRef.current
      if (target?.isConnected) target.focus()
      returnFocusRef.current = null
    }

    wasOpenRef.current = open
  }, [open])

  useEffect(() => {
    if (!open) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab') return

      const focusable = Array.from(
        sheetRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )
      if (!focusable.length) {
        e.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      } else if (!sheetRef.current?.contains(document.activeElement)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, open])

  const b = book ?? shown
  const accent = b ? coverFaceColor(hueOf(b)) : undefined
  const coverSrc = b?.coverImage ? assetUrl(b.id, b.coverImage) : null
  const showCover = Boolean(coverSrc && failedCoverSrc !== coverSrc)

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      <div
        className={`feed-scrim${open ? ' open' : ''}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        ref={sheetRef}
        role="dialog"
        className={`feed-sheet${open ? ' open' : ''}`}
        aria-hidden={!open}
        aria-modal={open ? true : undefined}
        aria-labelledby={b ? titleId : undefined}
        aria-label={b ? undefined : 'Book details'}
        aria-roledescription="bottom sheet"
        style={
          dragDy > 0
            ? {transform: `translate(-50%, ${dragDy}px)`, transition: 'none'}
            : undefined
        }
        {...(!open ? {inert: ''} : {})}
      >
        {b ? (
          <>
            <div
              className="feed-drawer-top"
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
            >
              <div className="feed-sheet-handle" aria-hidden="true" />
              <button
                ref={closeRef}
                className="feed-drawer-close"
                onClick={onClose}
                aria-label="Close details"
                type="button"
              />
            </div>
            <div className="feed-drawer-body">
              <header className="feed-sheet-header">
                <div
                  className="feed-sheet-cover"
                  style={{background: accent}}
                >
                  {showCover ? (
                    <img
                      src={coverSrc!}
                      alt={`Cover of ${b.title}`}
                      onError={() => setFailedCoverSrc(coverSrc)}
                    />
                  ) : (
                    <span aria-hidden="true">{b.title.slice(0, 1)}</span>
                  )}
                </div>
                <div className="feed-sheet-heading">
                  <div
                    className="feed-drawer-cluster"
                    style={{color: accent}}
                  >
                    {b.clusterName}
                  </div>
                  <h2 id={titleId} className="feed-drawer-title">
                    {b.title}
                  </h2>
                  <div className="feed-drawer-byline">
                    {b.authors.join(', ')}
                    {b.year ? ` · ${b.year}` : ''}
                  </div>
                  {editions?.length && onSelectEdition ? (
                    <div
                      className="feed-edition-pills feed-drawer-editions"
                      aria-label={`${b.title} languages`}
                    >
                      {editions.map((edition) => (
                        <button
                          key={edition.bookId}
                          className="feed-edition-pill"
                          aria-label={`${edition.label} edition`}
                          aria-pressed={edition.bookId === b.id}
                          onClick={() => onSelectEdition(edition.bookId)}
                          type="button"
                        >
                          {edition.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </header>

              {b.essence ? (
                <div className="feed-drawer-belief">
                  <div className="feed-lab" style={{color: accent}}>
                    The belief
                  </div>
                  <div className="feed-q">&ldquo;{b.essence}&rdquo;</div>
                </div>
              ) : null}

              <p className="feed-drawer-note">{b.synthesis}</p>

              <Link to={`/books/${b.id}`} className="feed-drawer-enter">
                Read the Book
              </Link>

              {related.length > 0 ? (
                <>
                  <button
                    className="feed-stumble"
                    onClick={() => onStumble(b)}
                    type="button"
                  >
                    ✳ &nbsp;Stumble onward
                  </button>
                  <div className="feed-stumble-hint">
                    follow a thread to a kindred mind
                  </div>

                  <div className="feed-kindred-lab">Kindred perspectives</div>
                  {related.map((r) => (
                    <button
                      key={r.id}
                      className="feed-kindred-item"
                      onClick={() => onPick(r)}
                      type="button"
                    >
                      <span
                        className="feed-kindred-dot"
                        style={{background: coverFaceColor(hueOf(r))}}
                      />
                      <span className="feed-kindred-t">{r.title}</span>
                      <span className="feed-kindred-a">
                        {r.authors.join(', ')}
                      </span>
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          </>
        ) : null}
      </aside>
    </>,
    document.body,
  )
}
