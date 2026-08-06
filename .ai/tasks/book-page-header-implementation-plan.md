# Book Page Header Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the book-page text-heavy header with a compact constellation identity bar that displays the catalog's editorial book title and retains About access through an information icon.

**Architecture:** Keep the catalog homepage unchanged. Add a cached catalog lookup for book metadata, resolve the title independently from note loading in `BookNotesPage`, and pass the result into a narrowly scoped `Header` with an inline constellation component. Preserve reading when metadata fails by immediately rendering a humanized route-ID fallback.

**Tech Stack:** React 18, TypeScript, React Router 6, Tailwind CSS, Vitest, Testing Library, Vite, Chrome DevTools Protocol mobile smoke tests.

---

## Scope and execution constraints

- Implement in an isolated worktree because the primary `main` worktree contains unrelated local changes.
- Do not modify `packages/frontend/src/pages/home.tsx` or any feed/catalog component.
- Do not add a Worker endpoint; use the existing `GET /api/books?catalog=2` response.
- Follow strict red-green-refactor order. Run each failing test before its production change.
- Use explicit path staging so unrelated work never enters a commit.
- Deployment is not part of this plan. Verify locally and request deployment separately.
- Run browser smoke checks through Vite's development server with a local Worker
  proxy. A Vite production preview on `127.0.0.1` cannot fetch the production
  Worker directly because the production CORS allowlist intentionally excludes
  localhost.

### Task 1: Cache and select book metadata

**Files:**

- Modify: `packages/frontend/src/api/cache.test.ts`
- Modify: `packages/frontend/src/api/cache.ts`

**Step 1: Write the failing catalog-cache tests**

Extend the cache test imports and add tests that prove one catalog request can
serve multiple book lookups and that a missing book returns `null`:

```ts
import {
  clearCaches,
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
} from './cache'

const books = [
  {
    id: 'sapiens',
    title: 'Sapiens: A Brief History of Humankind',
    authors: ['Yuval Noah Harari'],
    description: 'A history of humankind.',
    noteCount: 10,
  },
  {
    id: 'surfaces-and-essences',
    title: 'Surfaces and Essences',
    authors: ['Douglas Hofstadter', 'Emmanuel Sander'],
    description: 'Analogy as the fuel and fire of thinking.',
    noteCount: 12,
  },
]

it('fetches the catalog once while selecting metadata for multiple books', async () => {
  const fetchBooks = vi.spyOn(client, 'fetchBooks').mockResolvedValue(books)

  await expect(getCachedBookMeta('sapiens')).resolves.toEqual(books[0])
  await expect(getCachedBookMeta('surfaces-and-essences')).resolves.toEqual(books[1])

  expect(fetchBooks).toHaveBeenCalledTimes(1)
})

it('returns null when the catalog does not contain the requested book', async () => {
  vi.spyOn(client, 'fetchBooks').mockResolvedValue(books)

  await expect(getCachedBookMeta('unknown-book')).resolves.toBeNull()
})
```

**Step 2: Run the tests and verify RED**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/api/cache.test.ts
```

Expected: FAIL because `getCachedBookMeta` is not exported.

**Step 3: Implement the minimal shared catalog cache**

Update imports and add one resettable promise cache:

```ts
import {BookMeta, Note, NotePreview} from '@infinity-notes/note-processor'
import {fetchBooks, fetchNote, fetchPreviews} from './client'

let booksPromise: Promise<BookMeta[]> | undefined

const getCachedBooks = (): Promise<BookMeta[]> => {
  if (!booksPromise) {
    booksPromise = fetchBooks().catch((error) => {
      booksPromise = undefined
      throw error
    })
  }
  return booksPromise
}

export const getCachedBookMeta = async (bookId: string): Promise<BookMeta | null> =>
  (await getCachedBooks()).find((book) => book.id === bookId) ?? null
```

Extend `clearCaches` so tests and later route transitions can reset the catalog
cache:

```ts
export const clearCaches = () => {
  booksPromise = undefined
  for (const key of Object.keys(previewsCache)) delete previewsCache[key]
  for (const key of Object.keys(notesCache)) delete notesCache[key]
}
```

**Step 4: Run the cache tests and verify GREEN**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/api/cache.test.ts
```

Expected: PASS with all cache tests green.

**Step 5: Commit the cache boundary**

```bash
git add packages/frontend/src/api/cache.ts packages/frontend/src/api/cache.test.ts
git commit -m "[feat:header] cache book metadata for reading routes"
```

### Task 2: Resolve an editorial title without blocking notes

**Files:**

- Create: `packages/frontend/src/pages/book-notes-page.test.tsx`
- Modify: `packages/frontend/src/pages/book-notes-page.tsx`

**Step 1: Write failing page-level metadata tests**

Create a focused test that mocks only external data and heavy child surfaces,
while rendering the real `Header`:

```tsx
import {render, screen, waitFor} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
} from '../api/cache'
import {BookNotesPage} from './book-notes-page'

vi.mock('../api/cache', () => ({
  getCachedBookMeta: vi.fn(),
  getCachedNote: vi.fn(),
  getCachedPreviews: vi.fn(),
  populateNoteCache: vi.fn(),
}))

vi.mock('../components/notes', () => ({
  Notes: () => <div data-testid="rendered-notes">Rendered notes</div>,
}))

vi.mock('../components/chat/book-chat', () => ({BookChat: () => null}))

const note = {
  path: 'Welcome',
  title: 'Welcome',
  snippet: '',
  markdown: '# Welcome',
  linkedFromNotes: [],
}

const renderPage = (bookId = 'complete-conversations-with-god') =>
  render(
    <MemoryRouter>
      <BookNotesPage bookId={bookId} notePaths={['Welcome']} />
    </MemoryRouter>,
  )

describe('BookNotesPage header title', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCachedPreviews).mockResolvedValue([])
    vi.mocked(getCachedNote).mockResolvedValue(note)
  })

  it('renders the catalog editorial title instead of the dashed book id', async () => {
    vi.mocked(getCachedBookMeta).mockResolvedValue({
      id: 'complete-conversations-with-god',
      title: 'The Complete Conversations with God',
      authors: ['Neale Donald Walsch'],
      description: 'A collected spiritual dialogue.',
      noteCount: 20,
    })

    renderPage()

    expect(
      await screen.findByRole('link', {name: 'The Complete Conversations with God'}),
    ).toHaveAttribute('href', '/books/complete-conversations-with-god')
    expect(screen.queryByText('complete-conversations-with-god')).not.toBeInTheDocument()
  })

  it('keeps rendering notes and humanizes the id when metadata fails', async () => {
    vi.mocked(getCachedBookMeta).mockRejectedValue(new Error('catalog unavailable'))

    renderPage()

    expect(await screen.findByTestId('rendered-notes')).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Complete Conversations With God'}),
    ).toHaveAttribute('href', '/books/complete-conversations-with-god')
  })

  it('keeps the fallback when the catalog has no matching record', async () => {
    vi.mocked(getCachedBookMeta).mockResolvedValue(null)

    renderPage('unknown-book')

    await waitFor(() => expect(getCachedBookMeta).toHaveBeenCalledWith('unknown-book'))
    expect(screen.getByRole('link', {name: 'Unknown Book'})).toBeInTheDocument()
  })
})
```

**Step 2: Run the page test and verify RED**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/pages/book-notes-page.test.tsx
```

Expected: FAIL because the page neither imports metadata nor replaces the raw
`bookId` title.

**Step 3: Add the fallback formatter and independent metadata effect**

Update the cache import, initialize a readable title synchronously, and keep
metadata outside the note-loading promise:

```tsx
import {
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
  populateNoteCache,
} from '../api/cache'

const humanizeBookId = (bookId: string): string =>
  bookId
    .split('-')
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ')
```

Inside `BookNotesPage`, add:

```tsx
const [bookTitle, setBookTitle] = useState(() => humanizeBookId(bookId))

useEffect(() => {
  let cancelled = false
  setBookTitle(humanizeBookId(bookId))

  getCachedBookMeta(bookId)
    .then((book) => {
      if (!cancelled && book) setBookTitle(book.title)
    })
    .catch(() => {
      // Metadata is optional reading chrome; the humanized title remains usable.
    })

  return () => {
    cancelled = true
  }
}, [bookId])
```

Replace the raw prop at the render site:

```tsx
<Header title={bookTitle} bookId={bookId} />
```

Do not add `getCachedBookMeta` to the existing note-loading `Promise.all`.

**Step 4: Run the page and cache tests and verify GREEN**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- \
  src/pages/book-notes-page.test.tsx \
  src/api/cache.test.ts
```

Expected: PASS; the rejected metadata test still renders `rendered-notes`.

**Step 5: Commit the metadata flow**

```bash
git add packages/frontend/src/pages/book-notes-page.tsx packages/frontend/src/pages/book-notes-page.test.tsx
git commit -m "[feat:header] show editorial titles on reading routes"
```

### Task 3: Replace text chrome with the constellation identity bar

**Files:**

- Create: `packages/frontend/src/components/constellation-logo.tsx`
- Modify: `packages/frontend/src/components/header.test.tsx`
- Modify: `packages/frontend/src/components/header.tsx`
- Modify: `packages/frontend/scripts/mobile-smoke.mjs`

**Step 1: Replace the old header test with the new accessible contract**

Write assertions before changing the component:

```tsx
describe('Header', () => {
  it('renders compact catalog, book, and About navigation', () => {
    render(
      <MemoryRouter>
        <Header
          title="The Complete Conversations with God"
          bookId="complete-conversations-with-god"
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', {name: 'Oh My Beliefs home'})).toHaveAttribute(
      'href',
      '/',
    )
    expect(
      screen.getByRole('link', {name: 'The Complete Conversations with God'}),
    ).toHaveAttribute('href', '/books/complete-conversations-with-god')
    expect(screen.getByRole('link', {name: 'About this book'})).toHaveAttribute(
      'href',
      '/books/complete-conversations-with-god/About',
    )
    expect(screen.queryByText('Oh My Beliefs')).not.toBeInTheDocument()
    expect(screen.queryByText('About')).not.toBeInTheDocument()
  })

  it('keeps the complete title in one truncatable line', () => {
    render(
      <MemoryRouter>
        <Header
          title="The Complete Conversations with God"
          bookId="complete-conversations-with-god"
        />
      </MemoryRouter>,
    )

    const title = screen.getByRole('link', {
      name: 'The Complete Conversations with God',
    })
    expect(title).toHaveAttribute('title', 'The Complete Conversations with God')
    expect(title).toHaveClass('truncate')
  })
})
```

**Step 2: Extend the mobile smoke inspection before implementing selectors**

Add a `bookHeader` object to `inspect`:

```js
bookHeader: (() => {
  const header = document.querySelector('[data-book-page-header]')
  if (!header) return null
  const rect = header.getBoundingClientRect()
  const home = header.querySelector('[data-header-home]')
  const title = header.querySelector('[data-header-title]')
  const about = header.querySelector('[data-header-about]')
  const homeRect = home?.getBoundingClientRect()
  const aboutRect = about?.getBoundingClientRect()
  const titleStyle = title ? getComputedStyle(title) : null
  return {
    top: rect.top,
    bottom: rect.bottom,
    height: rect.height,
    boxShadow: getComputedStyle(header).boxShadow,
    homeSize: homeRect ? Math.min(homeRect.width, homeRect.height) : 0,
    aboutSize: aboutRect ? Math.min(aboutRect.width, aboutRect.height) : 0,
    homeHref: home?.getAttribute('href') ?? null,
    aboutHref: about?.getAttribute('href') ?? null,
    title: title?.textContent?.trim() ?? null,
    whiteSpace: titleStyle?.whiteSpace ?? null,
    overflow: titleStyle?.overflow ?? null,
    textOverflow: titleStyle?.textOverflow ?? null,
  }
})(),
```

Add a contract assertion for `compactStack`:

```js
const header = compactStack.bookHeader
if (
  !header ||
  header.height < 59 ||
  header.height > 61 ||
  header.boxShadow !== 'none' ||
  header.homeSize < 40 ||
  header.aboutSize < 40 ||
  header.homeHref !== '/' ||
  header.aboutHref !== '/books/complete-conversations-with-god/About' ||
  header.title !== 'The Complete Conversations with God' ||
  header.whiteSpace !== 'nowrap' ||
  header.overflow !== 'hidden' ||
  header.textOverflow !== 'ellipsis' ||
  compactStack.readerTop === null ||
  Math.abs(header.bottom - compactStack.readerTop) > 1
) {
  throw new Error(`book header contract regressed: ${JSON.stringify(compactStack)}`)
}
console.log('ok book header preserves compact identity and stack alignment')
```

**Step 3: Run the focused component test and verify RED**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/header.test.tsx
```

Expected: FAIL because the old visible wordmark and About text remain and the
new accessible names do not exist.

**Step 4: Build, serve local API data, and run the smoke test against the old header to verify RED**

Terminal A:

```bash
pnpm --filter @infinity-notes/note-processor build
pnpm --filter @infinity-notes/worker exec wrangler dev --remote --port 8787
```

Terminal B:

```bash
pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec vite --host 127.0.0.1 --port 4174
```

Terminal C:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile -- http://127.0.0.1:4174
```

Expected: FAIL with `book header contract regressed` because
`[data-book-page-header]` does not exist.

**Step 5: Create the constellation SVG component**

Create a purely decorative SVG whose parent link owns the accessible name:

```tsx
export const ConstellationLogo: React.FC = () => (
  <svg
    aria-hidden="true"
    className="h-7 w-7"
    fill="none"
    viewBox="0 0 28 28"
  >
    <path
      d="M4.5 18.5 10 8.5l6.2 4.9L23 5.5M16.2 13.4l5.4 8.1"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.25"
    />
    <circle cx="4.5" cy="18.5" r="1.8" fill="currentColor" />
    <circle cx="16.2" cy="13.4" r="1.35" fill="currentColor" />
    <circle cx="21.6" cy="21.5" r="1.15" fill="currentColor" />
    <path
      d="M10 4.8v7.4M6.3 8.5h7.4M7.5 6l5 5M12.5 6l-5 5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.1"
    />
    <path
      d="M23 2.8v5.4M20.3 5.5h5.4"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.2"
    />
  </svg>
)
```

**Step 6: Implement the three-region header**

Replace the conditional wordmark structure with a semantic, book-only header:

```tsx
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
```

Keep the header shadow-free. Do not add global CSS when Tailwind utilities
express the complete contract.

**Step 7: Run the focused component and page tests and verify GREEN**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- \
  src/components/header.test.tsx \
  src/pages/book-notes-page.test.tsx
```

Expected: PASS with the new accessible navigation and editorial title.

**Step 8: Build and run the mobile smoke test and verify GREEN**

Rebuild the frontend, leave the remote-binding Worker and Vite development
server running, then run in Terminal C:

```bash
pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend smoke:mobile -- http://127.0.0.1:4174
```

Expected: PASS, including `ok book header preserves compact identity and stack alignment`, all existing stack assertions, and all overflow checks at 320px, 390px, and 430px.

**Step 9: Commit the identity bar**

```bash
git add \
  packages/frontend/src/components/constellation-logo.tsx \
  packages/frontend/src/components/header.tsx \
  packages/frontend/src/components/header.test.tsx \
  packages/frontend/scripts/mobile-smoke.mjs
git commit -m "[feat:header] add constellation book identity bar"
```

### Task 4: Run complete verification and inspect the final diff

**Files:**

- Verify only; no planned source changes.

**Step 1: Run the complete frontend test suite**

```bash
pnpm --filter @infinity-notes/frontend test
```

Expected: PASS with zero failed tests.

**Step 2: Run the production frontend build**

```bash
pnpm --filter @infinity-notes/frontend build
```

Expected: TypeScript exits cleanly and Vite produces `packages/frontend/dist`.

**Step 3: Run the mobile browser contract through the local Worker proxy**

With the remote-binding Worker and Vite development server still running:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile -- http://127.0.0.1:4174
```

Expected: all homepage, book-header, stacked-tab, navigation, touch-target, and overflow assertions pass.

**Step 4: Run the repository verification gate**

```bash
pnpm verify
```

Expected: all package tests, builds, book/release checks, and frontend verification pass. If an unrelated pre-existing failure appears, record its exact command and output; do not conceal it or weaken the header tests.

**Step 5: Review branch scope and history**

```bash
git diff --check main...HEAD
git diff --stat main...HEAD
git log --oneline --decorate main..HEAD
git status --short --branch
```

Expected: only the metadata cache, book-page title flow, header component/logo,
their tests, and the mobile smoke contract differ from the implementation base;
the worktree is clean.

**Step 6: Stop before deployment**

Report the verified commit hashes and local preview URL. Do not deploy to
Cloudflare until the user explicitly asks to publish the header.
