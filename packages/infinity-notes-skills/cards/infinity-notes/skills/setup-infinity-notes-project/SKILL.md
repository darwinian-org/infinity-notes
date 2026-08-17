---
name: setup-infinity-notes-project
description: Use when creating, scaffolding, configuring, or deploying an Infinity Notes project — platform/book scaffolding, R2 storage layout, content upload, API endpoints, and local development.
---

# Setting Up an Infinity Notes Project

## Current operating contract (post-migration)

The repository now runs the BookOps control plane alongside the canonical
validators. For any production-facing operation:

- The canonical milestone oracle is `node scripts/booklib/derive-milestone.mjs
  examples/<book-id>` — it reports the highest consecutively proven milestone
  and the first exact blocker. Treat its output as the only milestone truth.
- Release mode rejects direct production mutation: `validate-ledgers.mjs
  --release` enforces closure gates (quotation publication authority, a
  current persisted quote audit, public identity binding, and human decoder
  review provenance) plus a current schema-v2 handoff projection.
- Never recommend `upload.sh`, a raw Worker rebuild, or any
  not-yet-implemented command as a production path; scaffolding and local
  development flows remain valid for new projects.
- `pnpm bookops doctor|status|scan` are read-only and safe to run anytime;
  mutating BookOps verbs are plan-only until `--apply`.

## Overview

Infinity Notes runs as three packages:

- **note-processor** — Pure logic for parsing, linking, and hydrating notes (no I/O)
- **worker** — Hono server on Cloudflare Workers; reads book content from R2
  and writes generated artifacts during rebuild
- **frontend** — Vite React SPA served via Cloudflare Pages

The current CLI (`create-infinity-notes`) scaffolds a **book**: a content
directory with metadata, starter notes, and an upload script. The shared
monorepo provides the Worker and frontend platform.

## Related skills

Book work follows a gated sequence. This skill handles project setup and content upload. For the other phases:

- **`author-infinity-notes-book`** — note format, source-grounded quotations, linking, authoring checklist (with authoring recipe + decoder contract references)
- **`audit-infinity-notes-book`** — quality contract, release gates, remediation (with quality contract reference)
- **`publish-infinity-notes-book`** — editorial curation, deployment, publication runbook (with publication runbook reference)

For book creation, authoring, auditing, repairing, remediating, or publishing, you MUST read the reference files in the relevant skills completely before acting. Their requirements supersede abbreviated examples and checklists.

## Immutable skill materialization

The Infinity Notes workflow is owned by an immutable Drwn card, not by copied
or hand-edited `.claude/`, `.codex/`, or vendor skill directories. After a
canonical card-source release is validated and the project has a clean state
acceptable to Drwn, materialize the exact version with:

```sh
drwn use @darwinian-org/infinity-notes@<version>
```

Confirm `.agents/drwn/config.json` and `.agents/drwn/card.lock` name that
version, then use the materialized skill files. If `drwn use` blocks because the
project is dirty, resolve that state through the project's normal review flow;
never bypass the guard or patch generated vendor copies.

## Chat runtime configuration

The Worker serves streaming book chat at `POST /api/books/:bookId/chat`. The
authoritative runtime configuration is `packages/worker/src/config.ts`
(`PLATFORM_CONFIG`): enable `nodejs_compat`, use a compatibility date of at
least `2026-06-01`, set production `ALLOWED_ORIGINS`, configure the production
`CHAT_RATE_LIMITER` binding, and set `CHAT_API_KEY` with Wrangler. Optional
`CHAT_API_BASE_URL` and `CHAT_MODEL` have manifest defaults. `GET /api/health`
reports chat readiness without exposing values. CORS is not authorization.

Notes are organized into two optional subdirectories under `notes/`:

- **`concepts/`** — atomic, reusable knowledge entries (definitions, terms, mechanisms)
- **`threads/`** — hierarchical argument/theme notes that reference concepts and form a tree

Flat notes in `notes/` root (like `Welcome.md` and `About.md`) work as standalone entries.

---

## Scaffolding

### Scaffold a platform

> **Status: Planned — not yet implemented.** `create-infinity-notes` has no
> `platform` mode today. The design below is tracked in
> `.ai/tasks/02_cli_create-infinity-notes-redesign.md`; deploy the shared
> worker/frontend monorepo directly instead.

```bash
npx create-infinity-notes platform
```

**Interactive prompts:**

```text
? Platform name: my-infinity-notes
? Cloudflare R2 bucket name: infinity-notes
? R2 key prefix (default: books): books
? Domain for the frontend (optional): notes.example.com
? Domain for the worker API (optional): api.notes.example.com
```

**Output:**

```text
my-infinity-notes/
  package.json                     # Workspace root
  README.md
  worker/
    src/
      index.ts                     # Hono app with all routes
      routes/
        books.ts
        previews.ts
        notes.ts
        concepts.ts
        rebuild.ts
        upload.ts
      storage/
        r2.ts                      # r2Key() helper, R2 read/write/list
      indexer.ts
      middleware/
        auth.ts
      types.ts
    wrangler.toml
    package.json
    tsconfig.json
  frontend/
    src/
      main.tsx
      router.tsx
      api/
        client.ts
        cache.ts
      components/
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
        concept-dictionary-helpers.tsx
        portal-body.tsx
        book-selector.tsx
        book-home.tsx
      helpers/
        markdown.tsx
        array.ts
        screen-size.ts
      pages/
        home.tsx
        book.tsx
        note.tsx
    index.html
    vite.config.ts
    tailwind.config.js
    postcss.config.js
    package.json
    tsconfig.json
```

### Scaffold a book

```bash
npx create-infinity-notes
```

**Interactive prompts:**

```text
? Book ID (url-friendly): surfaces-and-essences
? Book title: Surfaces and Essences
? Authors (comma-separated): Douglas Hofstadter, Emmanuel Sander
? Description: Analogy as the fuel and fire of thinking
? R2 key prefix (default: books): books
```

**Output:**

```text
surfaces-and-essences/
  meta.json
  notes/
    Welcome.md
    About.md
    concepts/
      .gitkeep
    threads/
      .gitkeep
  upload.sh
  README.md
```

### Scaffold a book translation

> **Status: Planned — not yet implemented.** The current scaffold has no
> language option and the Worker has no multilingual storage or routing.

```bash
npx create-infinity-notes book --lang ko
```

**Interactive prompts:**

```text
? Book ID (must match existing book): surfaces-and-essences
? Language code (e.g., ko, ja, fr): ko
? Book title in this language: 표면과 본질
? Description in this language: 사고의 연료이자 불꽃인 유추
? API URL for your platform: https://api.notes.example.com
```

**Output:**

```text
surfaces-and-essences-ko/
  notes/
    Welcome.md
    About.md
    concepts/
      .gitkeep
    threads/
      .gitkeep
  upload.sh                        # Pre-configured with LANG=ko
```

No `meta.json` is created — the language entry is added to the existing book's
`meta.json` via the API or manually.

### No subcommand

> **Status: Planned — not yet implemented.** The subcommand chooser below does
> not ship. Running `npx create-infinity-notes` creates a book directly.

The planned CLI behavior is:

```text
Welcome to create-infinity-notes!

? What would you like to create?
  > platform  — Deploy the full infinity-notes infrastructure
    book      — Create a new book for an existing platform
```

---

## Placeholder Tokens

### Platform tokens

> **Status: Planned — not yet implemented.** These platform tokens are not
> emitted by the current book-only scaffold.

| Token | Where it appears | Source |
|---|---|---|
| `__PLATFORM_NAME__` | Root `package.json` name | Platform name prompt |
| `__R2_BUCKET__` | `wrangler.toml` bucket_name | Bucket name prompt |
| `__R2_PREFIX__` | `wrangler.toml` R2_PREFIX var | R2 prefix prompt (default: `books`) |
| `__FRONTEND_DOMAIN__` | `wrangler.toml` routes (if provided) | Frontend domain prompt |
| `__API_DOMAIN__` | `vite.config.ts` proxy target, `client.ts` API_BASE | API domain prompt |

### Book tokens

| Token | Where it appears | Source |
|---|---|---|
| `__BOOK_ID__` | `meta.json` id, `upload.sh` BOOK_ID | Book ID prompt |
| `__BOOK_TITLE__` | `meta.json` title, `Welcome.md` title/content, `About.md` | Book title prompt |
| `__BOOK_AUTHORS_JSON__` | `meta.json` authors array | Authors prompt |
| `__BOOK_AUTHORS_TEXT__` | `Welcome.md`, `About.md` | Authors prompt |
| `__BOOK_DESCRIPTION__` | `meta.json` description | Description prompt |
| `__R2_PREFIX__` | `upload.sh` R2_PREFIX default | R2 key prefix prompt |

### Verify interpolation

```bash
# Platform
grep -r "__PLATFORM_NAME__\|__R2_BUCKET__\|__R2_PREFIX__\|__FRONTEND_DOMAIN__\|__API_DOMAIN__" \
  my-infinity-notes/ && echo "FAIL: placeholders remain" || echo "PASS"

# Book
grep -r "__BOOK_ID__\|__BOOK_TITLE__\|__BOOK_AUTHORS_JSON__\|__BOOK_AUTHORS_TEXT__\|__BOOK_DESCRIPTION__\|__R2_PREFIX__" \
  surfaces-and-essences/ && echo "FAIL: placeholders remain" || echo "PASS"
```

---

## After Scaffolding

### Platform

> **Status: Planned — not yet implemented.** The current platform is the
> shared monorepo. When scaffolding lands, it must use `CHAT_API_KEY`, not
> `API_TOKEN`, and include the chat configuration above.

```bash
cd my-infinity-notes && npm install
cd worker && wrangler secret put CHAT_API_KEY
cd worker && wrangler deploy
cd frontend && npm run build    # Deploy dist/ to Cloudflare Pages
```

### Book

Replace the starter notes (`Welcome.md`, `About.md`) with real content. The
homepage is always `Welcome.md` (resolved as `NOTE_INDEX_NAME = 'Welcome'`).

The `concepts/` and `threads/` directories are already created. Write notes
there following the format in `author-infinity-notes-book`, then upload:

```bash
INFINITY_NOTES_BUCKET=<bucket> \
INFINITY_NOTES_R2_PREFIX=<prefix> \
INFINITY_NOTES_WORKER_URL=https://api.example.com \
bash upload.sh
```

---

## meta.json

### Monolingual book

```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking"
}
```

### Multilingual book

> **Status: Planned — not yet implemented.** The current CLI, Worker, and
> frontend support monolingual books only. Do not use this schema against the
> deployed platform.

```json
{
  "id": "surfaces-and-essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "defaultLanguage": "en",
  "languages": {
    "en": {
      "title": "Surfaces and Essences",
      "description": "Analogy as the fuel and fire of thinking"
    },
    "ko": {
      "title": "표면과 본질",
      "description": "사고의 연료이자 불꽃인 유추"
    }
  }
}
```

- `languages` absent → monolingual book, no language routing
- `defaultLanguage` required when `languages` is present
- Top-level `title`/`description` removed when `languages` is present
- Each language entry requires at least `title`

---

## R2 Storage Layout

All keys are prefixed with `R2_PREFIX` (default: `"books"`).

### Monolingual

```text
{prefix}/{bookId}/meta.json
{prefix}/{bookId}/notes/Welcome.md
{prefix}/{bookId}/notes/concepts/Analogy.md
{prefix}/{bookId}/notes/threads/Root.md
{prefix}/{bookId}/_previews.json
{prefix}/{bookId}/_notes/Welcome.json
{prefix}/{bookId}/_notes/concepts/Analogy.json
{prefix}/{bookId}/_search_index.json
{prefix}/_catalog.json
```

### Multilingual

> **Status: Planned — not yet implemented.** Language-specific R2 subtrees and
> per-language rebuilds are design work, not current storage behavior.

```text
{prefix}/{bookId}/meta.json
{prefix}/{bookId}/en/notes/Welcome.md
{prefix}/{bookId}/en/notes/concepts/Analogy.md
{prefix}/{bookId}/en/_previews.json
{prefix}/{bookId}/en/_notes/Welcome.json
{prefix}/{bookId}/ko/notes/Welcome.md
{prefix}/{bookId}/ko/_previews.json
{prefix}/{bookId}/ko/_notes/Welcome.json
{prefix}/_catalog.json
```

Each language subtree is structurally identical to a monolingual book. The
indexer rebuilds each language independently.

---

## Content Upload

### upload.sh (generated by book scaffold)

The upload script uploads raw content directly to R2, then calls
`POST /api/books/:bookId/rebuild`. It uses no bearer token:

```bash
INFINITY_NOTES_BUCKET=<bucket> \
INFINITY_NOTES_R2_PREFIX=<prefix> \
INFINITY_NOTES_WORKER_URL=https://api.example.com \
bash upload.sh
```

The script:

1. Uploads `meta.json` directly to R2
2. Uploads each `.md` file directly to R2
3. Triggers `POST /api/books/:bookId/rebuild` to recompute previews, hydrated
   notes, the catalog, and `_search_index.json`

After rebuild, verify the derived index and readiness:

```bash
wrangler r2 object get --remote \
  "$INFINITY_NOTES_BUCKET/$INFINITY_NOTES_R2_PREFIX/$BOOK_ID/_search_index.json" \
  --pipe > /dev/null
curl -fsS "$INFINITY_NOTES_WORKER_URL/api/books/$BOOK_ID/previews" > /dev/null
curl -fsS "$INFINITY_NOTES_WORKER_URL/api/health"
```

Readiness is not publication parity. After every applied upload, compare the
canonical local publishable notes with the public API:

1. The production preview path set exactly equals the local path set.
2. Every shared production note body matches the normalized local Markdown or
   a deterministic content hash.
3. Removed raw and derived notes are absent after rebuild.
4. Preview, search-index, catalog, and canonical note counts agree.
5. Representative direct routes, backlinks, homepage entry, and chat work
   through the public domain.

Do not declare success because upload/rebuild exited zero or the homepage
loads. A rewrite that shrinks or renames the graph is incomplete until stale
Cloudflare objects are pruned and exact public parity is proven. The automated
parity gate is tracked in `.ai/tasks/11_quote-integrity-and-publication-parity.md`;
perform and record the equivalent comparison until it ships.

### API endpoints (write, auth required)

> **Status: Planned — not yet implemented.** The write API and bearer
> `API_TOKEN` below are design work, not deployed behavior. Use `upload.sh`
> above for current uploads.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/books` | Create a book |
| `DELETE` | `/api/books/:bookId` | Delete a book and all content |
| `PUT` | `/api/books/:bookId/meta` | Update book metadata |
| `PUT` | `/api/books/:bookId/notes/:path` | Upload/update a note |
| `DELETE` | `/api/books/:bookId/notes/:path` | Delete a note |
| `POST` | `/api/books/:bookId/upload` | Batch upload notes |
| `POST` | `/api/books/:bookId/sync` | Batch upload + rebuild |
| `POST` | `/api/books/:bookId/rebuild` | Rebuild the pre-computed index |

### API endpoints (read, public)

> **Status: Planned — not yet implemented.** The language query behavior and
> raw-markdown route below are not in the deployed Worker. The current public
> routes are `/api/books`, previews, concepts, one hydrated note,
> `POST /rebuild`, and `POST /chat`.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/books` | List all books |
| `GET` | `/api/books/:bookId/previews` | All note previews for a book |
| `GET` | `/api/books/:bookId/note/:path` | Single hydrated note |
| `GET` | `/api/books/:bookId/concepts` | Concept previews only |
| `GET` | `/api/books/:bookId/notes/:path/raw` | Raw markdown of a note |

All read endpoints accept `?lang=` for multilingual books. Omitting it uses the
default language. If a note doesn't exist in the requested language, the API
falls back to the default language and indicates this via response headers.

---

## Book Directory Structure

```text
my-book/
├── meta.json                    # Book metadata (id, title, authors, description)
├── notes/
│   ├── Welcome.md               # Entry point (homepage, always required)
│   ├── About.md                 # Site info, navigation guide
│   ├── concepts/                # Atomic knowledge entries
│   │   ├── Some-Concept.md
│   │   └── ...
│   └── threads/                 # Hierarchical argument notes
│       ├── Root-Argument.md
│       ├── Sub-Argument.md
│       └── ...
├── upload.sh                    # Upload to platform and rebuild
└── README.md
```

Notes at any level are discovered recursively. Subdirectories are optional — a
book with all notes in the root works fine.

---

## UI Features

### Concept Dictionary

A collapsible A-Z dictionary of all concept notes appears at the bottom of every page. Collapsed by default. Clicking a letter expands that letter's concepts (accordion-style). Each entry shows the concept title and snippet.

### Thread Breadcrumbs

Thread notes with a `parent` field display a breadcrumb trail above the title: `Root > Parent > Current`. Each ancestor is clickable and stacks the parent note in the browser.

### Note Type Badge

Notes with a `type` field display a subtle badge ("concept" or "thread") near the title for orientation.

### Language Selector

> **Status: Planned — not yet implemented.** The current frontend has no
> language toggle and the Worker does not accept `?lang=`.

Multilingual books show a language toggle in the header (e.g., `[EN] [KO]`). Switching languages re-fetches content for the current note. If a note isn't translated, the default language is shown with a "not yet translated" indicator.

### Multi-Book Selector

The frontend home page lists all available books. Each book card shows title, authors, and note count.

---

## Local Development

```bash
# Terminal 1: Start the Hono worker locally
pnpm --filter @infinity-notes/worker dev

# Terminal 2: Start the Vite frontend (proxies /api to localhost:8787)
pnpm --filter @infinity-notes/frontend dev

# Terminal 3: Upload notes and rebuild
cd my-book && \
  INFINITY_NOTES_BUCKET=<bucket> \
  INFINITY_NOTES_R2_PREFIX=<prefix> \
  INFINITY_NOTES_WORKER_URL=http://localhost:8787 \
  bash upload.sh
```
