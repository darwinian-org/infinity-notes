import {Link} from 'react-router-dom'
import {ConstellationLogo} from './constellation-logo'

interface Props {
  title: string
  bookId: string
}

export const Header: React.FC<Props> = ({title, bookId}) => (
  <header
    data-book-page-header
    className="flex h-[60px] flex-none select-none items-center gap-1 border-b border-gray-200 bg-white px-3 text-gray-900 md:gap-3 md:px-6"
  >
    <Link
      aria-label="Oh My Beliefs home"
      className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
      data-header-home
      to="/"
    >
      <ConstellationLogo />
    </Link>

    <h1 className="min-w-0 flex-1 text-sm font-medium md:text-lg">
      <Link
        aria-label={title}
        className="block truncate rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
        data-header-title
        title={title}
        to={`/books/${bookId}`}
      >
        {title}
      </Link>
    </h1>

    <Link
      aria-label="About this book"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
      data-header-about
      title="About this book"
      to={`/books/${bookId}/About`}
    >
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.5" />
        <path d="M12 10.75v5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
        <circle cx="12" cy="7.8" r=".9" fill="currentColor" />
      </svg>
    </Link>
  </header>
)
