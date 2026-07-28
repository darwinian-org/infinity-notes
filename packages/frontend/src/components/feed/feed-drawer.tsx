// ABOUTME: Bottom detail sheet — cover, belief, synthesis, stumble button, kindred jumps.
// ABOUTME: Portaled to document.body to escape any ancestor containing-block clipping.

import {useEffect, useState} from 'react'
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
  // keep the last book mounted through the slide-out transition
  const [shown, setShown] = useState<EnrichedBook | null>(book)
  const [failedCoverSrc, setFailedCoverSrc] = useState<string | null>(null)
  useEffect(() => {
    if (book) setShown(book)
  }, [book])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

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
        className={`feed-sheet${open ? ' open' : ''}`}
        aria-hidden={!open}
        aria-label={b ? `${b.title} details` : 'Book details'}
        aria-roledescription="bottom sheet"
      >
        {b ? (
          <>
            <div className="feed-drawer-top">
              <div className="feed-sheet-handle" aria-hidden="true" />
              <button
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
                  <h2 className="feed-drawer-title">{b.title}</h2>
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
