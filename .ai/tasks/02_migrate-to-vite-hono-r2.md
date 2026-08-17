# Task: Migrate Infinity Notes to Vite + Hono + Cloudflare R2

## Context

The infinity-notes framework currently runs as a Next.js 12 monolith where
server-side rendering, API routes, and the React UI are coupled in a single
project. We are migrating to a three-package architecture:

1. **note-processor** -- Pure logic for parsing, linking, and hydrating notes
2. **worker** -- Hono server on Cloudflare Workers, reads markdown from R2
3. **frontend** -- Vite React SPA, fetches data from the Worker API

This enables serving multiple books from a single deployment, updating content
by uploading markdown to R2 (no rebuild), and keeping the processing logic
portable across environments.

## Target Architecture

```
+----------------------------------+
|  Vite React SPA (CF Pages)       |  Single deployment, all books
|  - Book selector / home          |
|  - Infinity notes browser        |
|  - Concept dictionary            |
|  - Thread breadcrumbs            |
+---------------+------------------+
                | fetch (JSON)
+---------------v------------------+
|  Hono Worker (CF Workers)        |  API layer
|  - GET /api/books                |  <-- reads _catalog.json
|  - GET /api/books/:id/previews   |  <-- reads _previews.json
|  - GET /api/books/:id/note/:path |  <-- reads _notes/{path}.json
|  - GET /api/books/:id/concepts   |  <-- reads _previews.json, filters
|  - POST /api/books/:id/rebuild   |  <-- rebuilds all pre-computed data
+---------------+------------------+
                | read / write
+---------------v------------------+
|  R2 Bucket                       |
|  books/                          |
|    hofstadter/                   |
|      meta.json                   |  Book metadata
|      notes/Welcome.md            |  Raw markdown (source of truth)
|      notes/concepts/*.md         |
|      notes/threads/*.md          |
|      _previews.json              |  All NotePreview[] (~20KB)
|      _notes/                     |  Pre-computed hydrated notes
|        Welcome.json              |    (~2-5KB each)
|        concepts/Zeugma.json      |
|        threads/Root.json         |
|    lakoff/                       |
|      meta.json                   |
|      notes/...                   |
|      _previews.json              |
|      _notes/...                  |
|  _catalog.json                   |  All books listing
+----------------------------------+
```

### Data Flow Summary

1. **Book list:** Frontend fetches `_catalog.json` (~1KB). One R2 read.
2. **Enter a book:** Frontend fetches `_previews.json` (~20KB for 300 notes).
   Powers the concept dictionary, thread hierarchy, and search. One R2 read.
3. **View a note:** Frontend fetches `_notes/{path}.json` (~2-5KB). Contains
   full markdown, backlinks, breadcrumb. One R2 read per note viewed.
4. **Stack notes:** Each stacked note is another `_notes/{path}.json` fetch.
   Client-side cache prevents re-fetching already-viewed notes.

No endpoint ever reads the full corpus. The heaviest operation is the initial
`_previews.json` fetch, which is lightweight because it contains no markdown.

### Pagination Strategy: Two-Tier Index

Instead of a monolithic `_index.json` that grows with note count, we split
pre-computed data into two tiers:

**Tier 1: Previews (`_previews.json`)**
- Contains: all `NotePreview[]` (path, title, snippet, type)
- Size: ~70 bytes per note. 300 notes = ~20KB. 1000 notes = ~70KB.
- Fetched: once on book load, cached client-side
- Powers: concept dictionary (A-Z grouped), thread hierarchy navigation,
  search/filtering, note link tooltips

**Tier 2: Individual Notes (`_notes/{path}.json`)**
- Contains: single hydrated `Note` (markdown, linkedFromNotes, breadcrumb)
- Size: ~2-5KB per note (depends on markdown length and backlink count)
- Fetched: on demand when a note is viewed or stacked
- Cached: client-side after first fetch

**Why this scales:**

| Book size | Notes | _previews.json | Per-note JSON | Total if all viewed |
|-----------|-------|----------------|---------------|---------------------|
| Small     | ~88   | ~6KB           | ~2-5KB each   | ~250KB              |
| Medium    | ~300  | ~20KB          | ~2-5KB each   | ~1MB                |
| Large     | ~1000 | ~70KB          | ~2-5KB each   | ~3.5MB              |

Even at 1000 notes, `_previews.json` is a single 70KB fetch -- comparable to a
small image. Individual notes are fetched only as the user navigates, so the
total data transferred depends on browsing depth, not corpus size.

**When _previews.json itself gets too large (2000+ notes):**
Future option: split into `_previews_A-F.json`, `_previews_G-L.json`, etc.,
fetched on demand by the concept dictionary's letter navigation. The A-Z
accordion UI already groups by letter, making this a natural split point.
Not needed for v1.

**R2 List Pagination (rebuild time only):**
`R2.list()` returns max 1000 keys per page. The rebuild indexer handles this
with continuation cursors:

```typescript
const listAllKeys = async (bucket: R2Bucket, prefix: string): Promise<string[]> => {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const result = await bucket.list({prefix, cursor})
    keys.push(...result.objects.map(o => o.key))
    cursor = result.truncated ? result.cursor : undefined
  } while (cursor)
  return keys
}
```

This only runs during rebuild, not per-request, so latency is irrelevant.

## Target Package Structure

```
packages/
  note-processor/             # Pure logic, no I/O
    src/
      index.ts                # Public API exports
      types.ts                # Note, NotePreview, BookMeta interfaces
      parse.ts                # Frontmatter parsing, snippet generation
      resolve.ts              # Link resolution, backlink computation
      hydrate.ts              # Note hydration, breadcrumb chains
      graph.ts                # Full graph building (all notes -> two-tier output)
      markdown.ts             # Backlink regex, link extraction
    src/__tests__/
      ...                     # Unit tests for all modules
    package.json
    tsconfig.json

  worker/                     # Hono + R2
    src/
      index.ts                # Hono app entry, route registration
      routes/
        books.ts              # GET /api/books
        previews.ts           # GET /api/books/:id/previews
        notes.ts              # GET /api/books/:id/note/:path+
        concepts.ts           # GET /api/books/:id/concepts
        rebuild.ts            # POST /api/books/:id/rebuild
      storage/
        r2.ts                 # R2 read/write/list operations
      indexer.ts              # Reads all notes from R2, builds two-tier index
      types.ts                # Env bindings (R2)
    wrangler.toml             # CF Workers config
    package.json
    tsconfig.json

  frontend/                   # Vite React SPA
    src/
      main.tsx                # App entry point
      router.tsx              # React Router config
      api/
        client.ts             # Fetch wrapper for Worker API
        cache.ts              # Client-side note cache
      components/             # All React components (ported from Next.js)
        layout.tsx
        header.tsx
        notes.tsx
        notes-browser.tsx
        notes-browser-item.tsx
        notes-fallback.tsx
        note-markdown.tsx
        note-backlink.tsx
        note-preview.tsx
        note-preview-popover.tsx
        note-links.tsx
        thread-breadcrumb.tsx
        concept-dictionary.tsx
        concept-dictionary-helpers.ts
        portal-body.tsx
        book-selector.tsx     # NEW: choose which book to browse
        book-home.tsx         # NEW: landing page for a book
      helpers/
        markdown.tsx
        array.ts
        screen-size.ts
      interfaces/
        note.ts               # Re-exports from note-processor
      pages/
        home.tsx              # Book selector page
        book.tsx              # Single book entry, loads Welcome
        note.tsx              # Note view with stacking
    index.html
    vite.config.ts
    tailwind.config.js
    postcss.config.js
    package.json
    tsconfig.json

  create-infinity-notes/      # Updated scaffolding (existing, needs update)
    src/                      # CLI stays the same
    template/                 # Template updated: content-only (meta.json + notes/)
```

---

## Change-by-Change Breakdown

### Change 1: Create `note-processor` Package

**What it is:** A pure-function library with zero I/O dependencies. It takes
raw note data (markdown strings with paths) and returns structured, hydrated
note objects. Both the Worker and any future consumer (CLI tool, tests) use it.

**Source of truth:** The logic already exists in two places:
- `packages/create-infinity-notes/template/server/helpers/notes.ts`
- `examples/surfaces-and-essences/server/helpers/notes.ts`

**Extract these functions (no changes to logic, just lift into the package):**

From `server/helpers/notes.ts`:
- `markdownToSnippet(markdown: string): string`
- `noteToNotePreview(note: Note): NotePreview`
- `resolveNotePath(linkName: string, allNotes: Note[]): string | null`
- `backlinkNames(markdown: string): string[]`
- `getBreadcrumbChain(note: Note, allNotes: Note[]): NotePreview[]`
- `getConceptPreviews(allNotes: Note[]): NotePreview[]`
- `hydrateNote(note: Note, allNotes: Note[]): Note`

**New function (currently coupled to fs.readFile):**
- `parseNote(path: string, content: string): Note` -- takes a path and raw
  markdown string, parses frontmatter, returns a Note object. This is what
  `readNote` does today minus the `fs.readFile` call.

**New function for building the two-tier index:**
- `buildBookIndex(notes: Note[]): BookIndex` -- takes all parsed notes, hydrates
  every one, computes concept previews, returns the complete pre-computed data
  split into previews and individual hydrated notes.

**Types:**
```typescript
interface NotePreview {
  path: string
  title: string
  snippet: string
  type?: 'concept' | 'thread'
}

interface Note extends NotePreview {
  markdown: string
  linkedFromNotes: NotePreview[]
  parent?: string
  sourceChapter?: number[]
  breadcrumb?: NotePreview[]
}

interface BookMeta {
  id: string
  title: string
  authors: string[]
  description: string
  noteCount: number
}

interface BookIndex {
  previews: NotePreview[]                // Tier 1: all note previews, sorted
  notes: Record<string, Note>            // Tier 2: path -> hydrated note
  concepts: NotePreview[]                // Subset of previews where type=concept
  graph: Record<string, string[]>        // Adjacency list: path -> linked paths
}
```

**What it does NOT include:**
- File reading (that's the Worker's job via R2, or a CLI's job via fs)
- HTTP/API concerns
- React components
- Caching

**Package config:**
- TypeScript, compiled to ESM
- Single runtime dependency: `front-matter` (for YAML parsing in `parseNote`)
- `marked` is NOT needed here -- backlink extraction uses a simple regex
  (`/\[\[([^\]]+)\]\]/g`), not the full marked parser. The marked dependency
  stays in the frontend only.

**Tests:** Port the existing tests from `src/template-notes.test.ts` -- they
already test the pure logic. Remove fs-dependent setup; pass strings directly.

---

### Change 2: Create `worker` Package

**What it is:** A Hono server running on Cloudflare Workers that reads markdown
notes from R2, uses `note-processor` to build the two-tier index, and serves
JSON to the frontend.

#### 2.1 R2 Storage Layout

All keys are prefixed with `R2_PREFIX` (default: `"books"`). The prefix is
configurable per environment so that one bucket can serve multiple deployments.

```
{R2_PREFIX}/                        # e.g., "books/", "prod/books/", "staging/"
  {book-id}/
    meta.json                       # Book metadata (title, authors, description)
    notes/
      Welcome.md                    # Raw markdown source files
      About.md
      concepts/*.md
      threads/*.md
    _previews.json                  # Pre-computed: all NotePreview[]
    _notes/                         # Pre-computed: individual hydrated notes
      Welcome.json
      About.json
      concepts/
        Zeugma.json
        Category Extension.json
      threads/
        Analogy as the Core of Cognition.json
  _catalog.json                     # List of all books with metadata
```

Example with default prefix:
- `books/hofstadter/meta.json`
- `books/hofstadter/notes/concepts/Zeugma.md`
- `books/hofstadter/_notes/concepts/Zeugma.json`
- `books/_catalog.json`

Example with `R2_PREFIX=prod/v2`:
- `prod/v2/hofstadter/meta.json`
- `prod/v2/hofstadter/notes/concepts/Zeugma.md`
- `prod/v2/_catalog.json`

**`meta.json` format:**
```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking"
}
```

**`_previews.json` format:**
```json
[
  {"path": "Welcome", "title": "Welcome", "snippet": "Entry point..."},
  {"path": "concepts/Zeugma", "title": "Zeugma", "snippet": "A figure of speech...", "type": "concept"},
  {"path": "threads/Root", "title": "Analogy as Core of Cognition", "snippet": "...", "type": "thread"}
]
```

**`_notes/{path}.json` format:**
```json
{
  "path": "concepts/Zeugma",
  "title": "Zeugma",
  "snippet": "A figure of speech...",
  "type": "concept",
  "markdown": "# Zeugma\n\nA zeugma is...",
  "linkedFromNotes": [
    {"path": "threads/Words", "title": "How Words Build Categories", "snippet": "...", "type": "thread"}
  ],
  "sourceChapter": [0, 1],
  "breadcrumb": []
}
```

**`_catalog.json` format:**
```json
{
  "books": [
    {"id": "surfaces-and-essences", "title": "Surfaces and Essences", "authors": ["Douglas Hofstadter", "Emmanuel Sander"], "description": "...", "noteCount": 88},
    {"id": "lakoff-metaphors", "title": "Metaphors We Live By", "authors": ["George Lakoff", "Mark Johnson"], "description": "...", "noteCount": 42}
  ]
}
```

#### 2.2 API Routes

**`GET /api/books`**
- Reads `{R2_PREFIX}/_catalog.json` from R2
- Returns: `{books: BookMeta[]}`
- Cache: aggressive (changes only when books are added/rebuilt)

**`GET /api/books/:bookId/previews`**
- Reads `{R2_PREFIX}/{bookId}/_previews.json` from R2
- Returns: `NotePreview[]`
- Cache: aggressive (changes only on rebuild)
- This is the primary data source for the frontend on book load. Powers the
  concept dictionary, thread hierarchy, note link tooltips, and search.

**`GET /api/books/:bookId/note/:path+`**
- Reads `{R2_PREFIX}/{bookId}/_notes/{path}.json` from R2
- The `:path+` matches nested paths like `concepts/Zeugma`
- Returns: single hydrated `Note` object
- Returns 404 if note not found
- Cache: aggressive (changes only on rebuild)

**`GET /api/books/:bookId/concepts`**
- Reads `{R2_PREFIX}/{bookId}/_previews.json` from R2
- Filters to `type === 'concept'`, returns sorted
- Returns: `NotePreview[]`
- This is a convenience endpoint. The frontend could also filter client-side
  from the full previews list. But a dedicated endpoint avoids transferring
  thread previews when only concepts are needed (e.g., concept dictionary
  refresh without a full page load).

**`POST /api/books/:bookId/rebuild`**
- **Step 1:** List all `.md` files under `{R2_PREFIX}/{bookId}/notes/` in R2
  using paginated listing (see R2 list pagination above)
- **Step 2:** Fetch the content of each `.md` file from R2
- **Step 3:** Use `note-processor.parseNote()` on each file to get `Note[]`
- **Step 4:** Use `note-processor.buildBookIndex()` to compute the full index
- **Step 5:** Write `_previews.json` to R2
- **Step 6:** Write each hydrated note as `_notes/{path}.json` to R2
- **Step 7:** Read `meta.json`, update noteCount, write back
- **Step 8:** Rebuild `_catalog.json` by listing all `{R2_PREFIX}/*/meta.json` files
- Returns: `{success: true, noteCount: N, duration: "Xms"}`
- This is the only endpoint that does heavy I/O. All other endpoints are
  single-file reads.

#### 2.3 Caching Strategy

The two-tier index makes caching simple:

- **`_catalog.json`** and **`_previews.json`**: read once per Worker isolate
  lifetime. Cloudflare Workers reuse isolates across requests, so these are
  effectively cached in memory after the first request. For explicit control,
  use the Cache API or a module-level variable.

- **`_notes/{path}.json`**: read per-request from R2. R2 reads within the same
  Cloudflare datacenter are fast (~1-5ms). No Worker-side caching needed for v1.
  If needed later, use the Cache API to cache note JSON responses.

- **Response-level caching**: all GET endpoints set `Cache-Control: public,
  max-age=3600, s-maxage=86400`. The frontend and any CDN can cache responses.
  The rebuild endpoint could optionally purge cached responses, but staleness
  of up to 1 hour is acceptable since content changes are infrequent.

- **Client-side caching**: the frontend caches fetched notes in memory (same as
  the current `notes-cache.ts`). Navigating back to a previously viewed note
  is instant. `_previews.json` is fetched once per book session.

#### 2.4 Env Bindings

```typescript
// worker/src/types.ts
interface Env {
  NOTES_BUCKET: R2Bucket           // R2 binding
  R2_PREFIX?: string               // Key prefix for all R2 operations (default: "books")
  ALLOWED_ORIGINS?: string         // CORS origins (comma-separated)
}
```

**`R2_PREFIX`** is the root path under which all book data lives in the bucket.
Defaults to `"books"` if not set. All R2 key construction goes through a helper:

```typescript
// worker/src/storage/r2.ts
export const r2Key = (env: Env, ...segments: string[]): string => {
  const prefix = (env.R2_PREFIX || 'books').replace(/\/+$/, '')
  return [prefix, ...segments].join('/')
}

// Usage:
// r2Key(env, bookId, 'meta.json')           -> "books/hofstadter/meta.json"
// r2Key(env, bookId, 'notes', notePath)     -> "books/hofstadter/notes/concepts/Zeugma.md"
// r2Key(env, bookId, '_previews.json')      -> "books/hofstadter/_previews.json"
// r2Key(env, bookId, '_notes', `${path}.json`) -> "books/hofstadter/_notes/concepts/Zeugma.json"

// Catalog lives at the prefix root:
// r2Key(env, '_catalog.json')               -> "books/_catalog.json"
```

This means:
- Default: all keys under `books/` (same as before)
- `R2_PREFIX=prod/content` -> keys under `prod/content/`
- `R2_PREFIX=staging` -> keys under `staging/`
- Multiple Workers can share one bucket with different prefixes

#### 2.5 wrangler.toml

```toml
name = "infinity-notes-api"
main = "src/index.ts"
compatibility_date = "2024-01-01"

[[r2_buckets]]
binding = "NOTES_BUCKET"
bucket_name = "infinity-notes"

[vars]
R2_PREFIX = "books"
# Override per environment:
# [env.staging.vars]
# R2_PREFIX = "staging/books"
# [env.production.vars]
# R2_PREFIX = "prod/books"
```

#### 2.6 CORS

The Worker must handle CORS since the frontend is served from a different origin
(CF Pages vs CF Workers). Hono has built-in CORS middleware:

```typescript
import {cors} from 'hono/cors'

app.use('/api/*', cors({
  origin: (origin, c) => {
    const allowed = c.env.ALLOWED_ORIGINS?.split(',') || ['*']
    return allowed.includes(origin) || allowed.includes('*') ? origin : ''
  },
}))
```

#### 2.7 Rebuild Indexer Detail

The indexer is the core of the rebuild endpoint. It bridges R2 I/O with
note-processor's pure functions:

```typescript
// worker/src/indexer.ts
import {parseNote, buildBookIndex} from '@infinity-notes/note-processor'
import {r2Key} from './storage/r2'

export const rebuildBook = async (env: Env, bookId: string) => {
  const bucket = env.NOTES_BUCKET
  const notesPrefix = r2Key(env, bookId, 'notes/')

  // Step 1: List all markdown files (paginated)
  const keys = await listAllKeys(bucket, notesPrefix)
  const mdKeys = keys.filter(k => k.endsWith('.md'))

  // Step 2: Fetch all markdown content in parallel
  const noteEntries = await Promise.all(
    mdKeys.map(async (key) => {
      const obj = await bucket.get(key)
      if (!obj) return null
      const content = await obj.text()
      // Convert R2 key to note path:
      // "books/hofstadter/notes/concepts/Zeugma.md" -> "concepts/Zeugma"
      // "staging/hofstadter/notes/Welcome.md" -> "Welcome"
      const notePath = key.replace(notesPrefix, '').replace(/\.md$/, '')
      return {path: notePath, content}
    })
  )

  // Step 3: Parse all notes
  const rawNotes = noteEntries
    .filter(Boolean)
    .map(entry => parseNote(entry.path, entry.content))

  // Step 4: Build the full index
  const index = buildBookIndex(rawNotes)

  // Step 5: Write _previews.json
  await bucket.put(
    r2Key(env, bookId, '_previews.json'),
    JSON.stringify(index.previews)
  )

  // Step 6: Write individual hydrated notes
  await Promise.all(
    Object.entries(index.notes).map(([path, note]) =>
      bucket.put(
        r2Key(env, bookId, '_notes', `${path}.json`),
        JSON.stringify(note)
      )
    )
  )

  // Step 7: Update meta.json noteCount
  const metaKey = r2Key(env, bookId, 'meta.json')
  const metaObj = await bucket.get(metaKey)
  if (metaObj) {
    const meta = JSON.parse(await metaObj.text())
    meta.noteCount = rawNotes.length
    await bucket.put(metaKey, JSON.stringify(meta))
  }

  // Step 8: Rebuild _catalog.json
  await rebuildCatalog(env)

  return {noteCount: rawNotes.length}
}
```

---

### Change 3: Create `frontend` Package

**What it is:** A Vite React SPA that replaces the Next.js application. Served
via Cloudflare Pages. Communicates with the Worker API for all data.

#### 3.1 Porting Components from Next.js

Most components port directly -- they are pure React with no Next.js dependencies.
The exceptions:

| Component | Next.js Dependency | Migration |
|---|---|---|
| `pages/index.tsx` | `getStaticProps`, `NextPage` | Route component, fetches `_previews.json` + Welcome note on mount |
| `pages/[...paths].tsx` | `getServerSideProps`, `NextPage` | Route component with `useParams` + `useSearchParams` |
| `pages/api/note.ts` | Next.js API routes | Removed -- the Worker handles this |
| `pages/_app.tsx` | Next.js App wrapper | Becomes `main.tsx` with `<BrowserRouter>` |
| `pages/_document.tsx` | Next.js Document | Becomes `index.html` (font loading in `<head>`) |
| `notes-fallback.tsx` | `useRouter` from `next/router` | Use `useNavigate` from `react-router-dom` |
| `header.tsx` | implicit `/About` linking | Use `<Link to="/books/:id/About">` from react-router |

**Components that port with zero changes:**
- `layout.tsx`
- `note-markdown.tsx`
- `note-backlink.tsx`
- `note-preview.tsx`
- `note-preview-popover.tsx` (update `getNote` import to use new API client)
- `note-links.tsx`
- `notes-browser.tsx` (update URL manipulation to use react-router)
- `notes-browser-item.tsx`
- `thread-breadcrumb.tsx`
- `concept-dictionary.tsx`
- `concept-dictionary-helpers.ts`
- `portal-body.tsx`
- `screen-size.ts`
- `array.ts`
- `markdown.tsx`

#### 3.2 New Components

**`book-selector.tsx`** -- Landing page listing all available books. Fetches
from `GET /api/books`. Each book card shows title, authors, note count.

**`book-home.tsx`** -- Entry page for a specific book. Loads `_previews.json`
for the concept dictionary and the Welcome note for display. Shows the same
infinity-notes browser scoped to one book.

#### 3.3 Routing

```typescript
// router.tsx
<BrowserRouter>
  <Routes>
    <Route path="/" element={<BookSelectorPage />} />
    <Route path="/books/:bookId" element={<BookHomePage />} />
    <Route path="/books/:bookId/*" element={<NotePage />} />
  </Routes>
</BrowserRouter>
```

**URL structure:**
- `/` -- book selector
- `/books/surfaces-and-essences` -- Welcome note for that book
- `/books/surfaces-and-essences/concepts/Zeugma` -- specific note
- `/books/surfaces-and-essences/concepts/Zeugma?stacked=threads/Words` -- stacked

#### 3.4 API Client

```typescript
// api/client.ts
const API_BASE = import.meta.env.VITE_API_URL || '/api'

export const fetchBooks = async (): Promise<BookMeta[]> => {
  const res = await fetch(`${API_BASE}/books`)
  const data = await res.json()
  return data.books
}

export const fetchPreviews = async (bookId: string): Promise<NotePreview[]> => {
  const res = await fetch(`${API_BASE}/books/${bookId}/previews`)
  return res.json()
}

export const fetchNote = async (bookId: string, path: string): Promise<Note | null> => {
  const res = await fetch(`${API_BASE}/books/${bookId}/note/${encodeURIComponent(path)}`)
  if (res.status === 404) return null
  return res.json()
}

export const fetchConcepts = async (bookId: string): Promise<NotePreview[]> => {
  const res = await fetch(`${API_BASE}/books/${bookId}/concepts`)
  return res.json()
}
```

In development, `VITE_API_URL` points to the local Hono dev server. In
production, if frontend and worker share a domain (via CF Pages + Workers
routes), it can use relative paths.

#### 3.5 Data Loading

The current Next.js app loads data via `getServerSideProps` (blocking, before
render). The Vite SPA loads data after mount.

**Data loading flow per page:**

1. **Book selector** (`/`):
   - On mount: `fetchBooks()` -> render book cards
   - Loading state: skeleton cards

2. **Book home** (`/books/:bookId`):
   - On mount (parallel): `fetchPreviews(bookId)` + `fetchNote(bookId, 'Welcome')`
   - Previews cached in React context/state for the session
   - Loading state: skeleton note

3. **Note view** (`/books/:bookId/concepts/Zeugma`):
   - On mount: `fetchNote(bookId, 'concepts/Zeugma')`
   - Previews already cached from book home (or fetched if direct navigation)
   - Stacked notes: fetch each from cache or API
   - Loading state: skeleton column

**Recommendation:** Start with `useEffect` + a simple loading state. The Worker
responses are small JSON payloads and will be fast. Upgrade to React Router
loaders or TanStack Query later if needed.

#### 3.6 Client-Side Caching

Two caches, scoped per book:

```typescript
// api/cache.ts

// Previews cache: fetched once per book session
const previewsCache: Record<string, NotePreview[]> = {}

export const getCachedPreviews = async (bookId: string): Promise<NotePreview[]> => {
  if (!previewsCache[bookId]) {
    previewsCache[bookId] = await fetchPreviews(bookId)
  }
  return previewsCache[bookId]
}

// Note cache: populated as user navigates
const notesCache: Record<string, Record<string, Note>> = {}

export const getCachedNote = async (bookId: string, path: string): Promise<Note | null> => {
  if (!notesCache[bookId]) notesCache[bookId] = {}
  if (!notesCache[bookId][path]) {
    const note = await fetchNote(bookId, path)
    if (note) notesCache[bookId][path] = note
    return note
  }
  return notesCache[bookId][path]
}
```

#### 3.7 Vite Config

```typescript
// vite.config.ts
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:8787'  // Proxy to local Hono dev server
    }
  }
})
```

#### 3.8 Dependencies

**Keep:**
- react, react-dom (upgrade to 18+)
- @headlessui/react (upgrade to latest)
- @popperjs/core, react-popper
- clsx
- marked (for markdown rendering in the browser)
- tailwindcss, @tailwindcss/typography

**Add:**
- react-router-dom
- @vitejs/plugin-react

**Remove:**
- next (and all next/* imports)
- front-matter (moved to note-processor, runs server-side only)
- lodash (replace `castArray` with a 2-line utility -- it's the only usage)

---

### Change 4: Update `create-infinity-notes`

The scaffolding tool needs to produce content for the new architecture.

The Worker is shared infrastructure for multiple books -- it shouldn't be
scaffolded per-project. `create-infinity-notes` becomes a tool for creating a
new **book**, not a new **application**. It would:

1. Prompt for: book title, authors, description
2. Create a directory with:
   ```
   my-book/
     meta.json
     notes/
       Welcome.md
       About.md
       concepts/
       threads/
     upload.sh              # Script to upload to R2 and trigger rebuild
   ```
3. Optionally upload to R2 directly (if wrangler is configured)

The template no longer contains React components, pages, or build config.
It's just the content structure.

**`upload.sh` template:**
```bash
#!/bin/bash
BOOK_ID="${1:-$(basename $(pwd))}"
BUCKET="infinity-notes"

echo "Uploading notes to R2..."
# Upload meta.json
wrangler r2 object put "$BUCKET/books/$BOOK_ID/meta.json" --file meta.json

# Upload all markdown files
find notes -name '*.md' | while read file; do
  key="books/$BOOK_ID/$file"
  wrangler r2 object put "$BUCKET/$key" --file "$file"
done

echo "Triggering rebuild..."
curl -X POST "https://your-worker.workers.dev/api/books/$BOOK_ID/rebuild"

echo "Done."
```

**Impact on existing template tests:** The test suite for copy-template and
interpolation still applies (the mechanics are the same, just different files).
The template-notes tests move to the note-processor package. The
template-client and template-concept-dictionary tests move to the frontend
package.

---

## Implementation Order

### Phase 1: note-processor (no dependencies on other changes)

1. Create `packages/note-processor/`
2. Extract types: `Note`, `NotePreview`, `BookMeta`, `BookIndex`
3. Extract pure functions from `server/helpers/notes.ts`:
   - `parse.ts`: `parseNote`, `markdownToSnippet`
   - `resolve.ts`: `resolveNotePath`, `backlinkNames`
   - `hydrate.ts`: `hydrateNote`, `getBreadcrumbChain`, `noteToNotePreview`
   - `graph.ts`: `buildBookIndex`, `getConceptPreviews`
   - `markdown.ts`: backlink regex extraction
4. `buildBookIndex` returns a `BookIndex` with split `previews` and `notes`
5. Port and adapt tests from `template-notes.test.ts`
6. Verify all tests pass
7. Publish to workspace (package.json with `"name": "@infinity-notes/note-processor"`)

### Phase 2: worker (depends on Phase 1)

1. Create `packages/worker/`
2. Set up Hono with wrangler
3. Implement R2 storage helpers (paginated list, read, write)
4. Implement rebuild indexer:
   - List all `.md` files under `books/{id}/notes/`
   - Fetch content, parse with note-processor
   - Build index, write `_previews.json` and `_notes/*.json`
   - Update `meta.json` and `_catalog.json`
5. Implement read-only API routes:
   - `GET /api/books` -- read `_catalog.json`
   - `GET /api/books/:id/previews` -- read `_previews.json`
   - `GET /api/books/:id/note/:path+` -- read `_notes/{path}.json`
   - `GET /api/books/:id/concepts` -- read `_previews.json`, filter
   - `POST /api/books/:id/rebuild` -- trigger indexer
6. Add CORS middleware
7. Write tests using miniflare for R2 mocking
8. Smoke test locally with `wrangler dev` using miniflare R2

### Phase 3: frontend (depends on Phase 1, can parallel with Phase 2)

1. Create `packages/frontend/`
2. Set up Vite + React 18 + Tailwind + React Router
3. Port components one by one:
   - Start with pure components (layout, note-markdown, note-links, etc.)
   - Then data-dependent components (notes-browser, concept-dictionary)
   - Then page-level components (book-selector, book-home, note view)
4. Implement API client (`fetchBooks`, `fetchPreviews`, `fetchNote`, `fetchConcepts`)
5. Implement client-side caching (previews cache + note cache)
6. Implement routing (book selector, book home, note view with stacking)
7. Wire up data loading (useEffect + loading states)
8. Verify all views work against the Worker API (wrangler dev + vite dev)

### Phase 4: create-infinity-notes update (depends on Phases 1-3)

1. Redesign template as content-only (meta.json + notes/ + upload.sh)
2. Update CLI prompts (book title, authors instead of project name)
3. Add optional R2 upload step
4. Update tests

### Phase 5: Migration of surfaces-and-essences (depends on Phases 2-3)

1. Upload existing notes to R2 bucket under `books/surfaces-and-essences/`
2. Create `meta.json` with book metadata
3. Trigger `POST /api/books/surfaces-and-essences/rebuild`
4. Verify `_previews.json` and all `_notes/*.json` are correctly generated
5. Load the frontend, navigate through notes, compare against the Next.js version
6. Verify: concept dictionary, thread breadcrumbs, backlinks, stacking, mobile

---

## Testing Strategy

### note-processor

- Unit tests for every exported function
- `parseNote`: round-trip all frontmatter fields (title, snippet, type, parent, source_chapter)
- `parseNote`: auto-generate snippet when not provided
- `parseNote`: handle missing/empty frontmatter gracefully
- `resolveNotePath`: exact match, basename match, missing, ambiguous
- `backlinkNames`: extract all `[[links]]` from markdown
- `hydrateNote`: backlinks are correct (if A links to B, B's linkedFromNotes includes A)
- `hydrateNote`: self-links and Welcome excluded from backlinks
- `getBreadcrumbChain`: single parent, multiple ancestors, cycle detection, broken parent
- `getConceptPreviews`: filters by type, sorted alphabetically
- `buildBookIndex`: produces valid previews, notes, concepts, and adjacency graph
- `buildBookIndex`: previews contain no markdown (size check)
- `buildBookIndex`: every note in `notes` has computed linkedFromNotes and breadcrumb

### worker

- Integration tests with miniflare (mock R2)
- Rebuild flow: upload markdown to R2 -> POST rebuild -> verify _previews.json and _notes/*.json written correctly
- `GET /api/books`: returns catalog with correct book count
- `GET /api/books/:id/previews`: returns all previews, no markdown
- `GET /api/books/:id/note/:path`: returns hydrated note with markdown and backlinks
- `GET /api/books/:id/note/:path`: flat link resolution (request `Zeugma`, get `concepts/Zeugma`)
- `GET /api/books/:id/note/:path`: 404 for missing note
- `GET /api/books/:id/concepts`: returns only concept-type previews, sorted
- `POST /api/books/:id/rebuild`: updates _previews.json, all _notes/*.json, meta.json, _catalog.json
- CORS headers present on all responses
- R2 pagination: rebuild correctly handles 1000+ notes across multiple list pages
- R2 prefix: all operations use `R2_PREFIX` env var when set
- R2 prefix: default prefix is `"books"` when `R2_PREFIX` is unset
- R2 prefix: two Workers with different prefixes on the same bucket don't interfere
- Cache-Control headers set on all GET responses

### frontend

- Component tests with testing-library
- Book selector: renders book cards from API response
- Book home: loads previews + Welcome note, renders browser
- Note view: renders markdown with backlinks
- Clicking backlink: stacks a new column
- Concept dictionary: renders A-Z grouped concepts from previews
- Thread breadcrumb: renders parent chain from note data
- Client cache: second fetch for same note returns cached data
- Client cache: previews fetched once per book session
- Mobile fallback: renders single column, navigation works
- E2E smoke test: wrangler dev + vite dev, navigate through a multi-note book

---

## Decisions & Constraints

### Cross-Book Concept Linking
Not a priority for v1, but the architecture supports it. When needed:
- The rebuild endpoint also updates a `_global_concepts.json` at the bucket root
- This file maps concept names to the books they appear in
- The concept dictionary can optionally show cross-book references
- The `buildBookIndex` function in note-processor does not need to change --
  cross-book linking is computed at the Worker level by reading multiple books'
  `_previews.json` files

### Rebuild Authentication
Deferred to post-v1. The rebuild endpoint is a write operation and should be
protected. Options: CF Access, a shared secret via `Authorization` header
checked against a Worker secret binding, or Worker-level auth middleware.

### Local Development with Miniflare
The local dev workflow uses `wrangler dev` with miniflare's R2 persistence.
The R2 data is stored locally in `.wrangler/state/r2/`. To seed it with a
book's notes, use the upload script or `wrangler r2 object put` commands.

```bash
# Terminal 1: Start the Hono worker locally
cd packages/worker && wrangler dev

# Terminal 2: Start the Vite frontend
pnpm --filter @infinity-notes/frontend dev

# Terminal 3: Upload notes and rebuild (first time)
cd examples/surfaces-and-essences && bash upload.sh surfaces-and-essences
```

The Vite dev server proxies `/api` to `http://localhost:8787` (the local Worker),
so the frontend works identically in development and production.
