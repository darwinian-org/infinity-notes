// ABOUTME: Perspective-of-the-day hero — large quoted essence beside a tall cover thumbnail.
// ABOUTME: Provides direct reading and chat routes while the cover retains the detail-sheet flow.

import type {EnrichedBook} from '../../data/book-enrichment'
import {Link} from 'react-router-dom'
import {BookCover} from './feed-cover-row'

interface Props {
  book: EnrichedBook
  hue: number
  clusterShort: string
  editorialReason: string
  onOpen: (book: EnrichedBook) => void
}

export const FeedHero: React.FC<Props> = ({
  book,
  hue,
  clusterShort,
  editorialReason,
  onOpen,
}) => {
  return (
    <section className="feed-hero" aria-label="Perspective of the day">
      <div className="feed-hero-copy">
        <div className="feed-kicker" style={{color: 'var(--accent)'}}>
          Perspective of the day
        </div>
        <blockquote className="feed-hero-quote">
          &ldquo;{book.essence}&rdquo;
        </blockquote>
        <div className="feed-hero-meta">
          <b>{book.title}</b> &nbsp;·&nbsp; {book.authors.join(', ')}
          {book.year ? ` · ${book.year}` : ''} &nbsp;·&nbsp; {book.clusterName}
        </div>
        <p className="feed-hero-reason">
          <b>Editor&apos;s note:</b> {editorialReason}
        </p>
        <div className="feed-hero-actions">
          <Link
            className="feed-btn feed-btn-solid"
            to={`/books/${book.id}`}
          >
            Read the Book
          </Link>
          <Link
            className="feed-btn feed-btn-ghost"
            to={`/books/${book.id}?chat=1`}
          >
            Chat
          </Link>
        </div>
      </div>
      <div className="feed-hero-cover">
        <BookCover
          book={book}
          hue={hue}
          clusterShort={clusterShort}
          width={236}
          height={342}
          onOpen={onOpen}
        />
      </div>
    </section>
  )
}
