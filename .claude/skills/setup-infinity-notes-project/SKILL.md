---
name: setup-infinity-notes-project
description: Use when creating, authoring, auditing, repairing, or deploying an Infinity Notes project, especially source-grounded book notes, translations, and Cloudflare publications.
---

# Setting Up an Infinity Notes Project

## Overview

Infinity Notes runs as three packages:

- **note-processor** — Pure logic for parsing, linking, and hydrating notes (no I/O)
- **worker** — Hono server on Cloudflare Workers; reads book content from R2
  and writes generated artifacts during rebuild
- **frontend** — Vite React SPA served via Cloudflare Pages

The current CLI (`create-infinity-notes`) scaffolds a **book**: a content
directory with metadata, starter notes, and an upload script. The shared
monorepo provides the Worker and frontend platform.

## Mandatory routing for book work

For book creation, authoring, auditing, repairing, remediating, or publishing, you MUST read all four references completely before acting:

1. `references/book-authoring-recipe.md`
2. `references/note-decoder-contract.md`
3. `references/book-quality-contract.md`
4. `references/book-publication-runbook.md`

This is a blocking prerequisite. Do not inspect or transform a source, draft
notes, approve a graph, remediate an existing book, upload content, or describe
a book as finished until the applicable gates in all four references are
understood. Their requirements supersede abbreviated examples and checklists
later in this file when book work is in scope.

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

```
? Platform name: my-infinity-notes
? Cloudflare R2 bucket name: infinity-notes
? R2 key prefix (default: books): books
? Domain for the frontend (optional): notes.example.com
? Domain for the worker API (optional): api.notes.example.com
```

**Output:**

```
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
        concept-dictionary-helpers.ts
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

```
? Book ID (url-friendly): surfaces-and-essences
? Book title: Surfaces and Essences
? Authors (comma-separated): Douglas Hofstadter, Emmanuel Sander
? Description: Analogy as the fuel and fire of thinking
? R2 key prefix (default: books): books
```

**Output:**

```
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

```
? Book ID (must match existing book): surfaces-and-essences
? Language code (e.g., ko, ja, fr): ko
? Book title in this language: 표면과 본질
? Description in this language: 사고의 연료이자 불꽃인 유추
? API URL for your platform: https://api.notes.example.com
```

**Output:**

```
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

```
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
there following the format below, then upload:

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

```
{prefix}/{bookId}/meta.json
{prefix}/{bookId}/notes/Welcome.md
{prefix}/{bookId}/notes/concepts/Analogy.md
{prefix}/{bookId}/notes/threads/Root.md
{prefix}/{bookId}/_previews.json
{prefix}/{bookId}/_notes/Welcome.json
{prefix}/{bookId}/_notes/concepts/Analogy.json
{prefix}/_catalog.json
```

### Multilingual

> **Status: Planned — not yet implemented.** Language-specific R2 subtrees and
> per-language rebuilds are design work, not current storage behavior.

```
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

```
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

## Note Format

### KaTeX mathematics

Infinity Notes renders KaTeX across full notes, stacked/mobile reading,
previews, link snippets, and the concept dictionary. Write inline math as
`$x^2$` and display math as `$$…$$` on its own lines. Use KaTeX whenever an
equation, formal relationship, or mathematical definition carries meaning;
preserve the source's variables, notation, assumptions, domains, constraints,
and qualifications. Prefer semantic KaTeX to screenshots or lossy prose, and
explain the formula's argumentative role in ordinary language nearby.

### Basic note (flat or in any subdirectory)

```markdown
---
title: Display Title        # optional — defaults to filename
snippet: One-line preview   # optional — auto-generated if omitted
---

# Heading

Body content. Link to other notes with [[Note Name]].
```

### Concept note (`notes/concepts/`)

```markdown
---
title: Concept Name
snippet: One-line description for hover previews and the concept dictionary
type: concept
concept_id: concept-name       # required by the source-grounded decoder contract
decoder_role: central          # central or supporting
source_chapter: [1, 3]      # optional — chapter indices in source material
---

# Concept Name

Self-contained definition followed by how the concept operates in the book.

## Examples in the Book

Source-specific explanation of what the example demonstrates. A quotation is
optional; private evidence and a public source reference are not.

## Boundaries and Common Confusions

- **Neighboring Concept:** State the positive distinction and what this concept is not.

## Failure Modes

- A plausible misuse or breakdown, when material.

## Why the Book Needs It

Explain which argument depends on the concept and why. [[Some Thread]].

## Source References

- Chapter 1: "Section" — primary discussion
- Chapter 3: "Section" — extended examples
```

### Thread note (`notes/threads/`)

```markdown
---
title: Thread Name
snippet: One-line summary of the argument
type: thread
claim_id: claim-thread-name    # required by the source-grounded decoder contract
decoder_role: major            # root, major, supporting, or leaf
parent: Parent Thread Name   # optional — omit for root threads
source_chapter: [2]          # optional — chapter indices in source material
---

# Thread Name

**Question:** The problem this thread resolves.

Opening claim: one sentence stating the argument and its scope.

## How the Argument Works

1. **Premise — First step.** Explain the step and its dependency on [[Some Concept]].
2. **Mechanism — Second step.** Explain how the result follows.

## Evidence and Cases

Explain what a source-specific case establishes; do not leave a quote alone.

## Limits and Counterpressure

State a material boundary, objection, trade-off, or rival mechanism.

## What Follows

Explain the consequence for action, prediction, interpretation, or the next claim.

## Connections

- [[Some Concept]] (prerequisite) — Explain why the argument depends on it.

## Sub-threads

- [[Child Thread A]]
- [[Child Thread B]]

## Source References

- Chapter 2: "Section" — primary
```

### Frontmatter Field Reference

| Field | Applies to | Required | Description |
|---|---|---|---|
| `title` | all | no | Display title. Defaults to filename. |
| `snippet` | all | no | One-line preview for hover tooltips and dictionary. Auto-generated if omitted. |
| `type` | concept, thread | no | `'concept'` or `'thread'`. Enables type-specific UI (dictionary, breadcrumbs, badge). |
| `concept_id` | concept | yes for generated books | Stable lowercase hyphenated decoder identity. |
| `claim_id` | thread | yes for generated books | Stable lowercase hyphenated claim identity. |
| `decoder_role` | concept, thread | yes for generated books | Source-responsive depth role defined by the mandatory decoder contract. |
| `parent` | thread | no | Name of the parent thread. Omit for root-level threads. Renders as a breadcrumb trail. |
| `source_chapter` | concept, thread | no | Array of chapter indices referencing the source material. |

**Snippet auto-generation:** strips all heading lines, takes first 2 non-empty lines. Put your most descriptive content first if you skip the `snippet` field.

---

## Linking

**Backlink syntax:** `[[Note Name]]` — case-sensitive, must match the `.md` filename exactly (without extension or subdirectory path).

**Flat resolution:** Authors write `[[Zeugma]]`, not `[[concepts/Zeugma]]`. The framework resolves short names to the correct file across all subdirectories. Note names must be unique across the entire `notes/` tree.

A note automatically appears in the "Links to this note" section of every note it references.

### When to link

- **Concept → concept:** when understanding one requires understanding the other
- **Thread → concept:** when the argument invokes that concept as a key part of its reasoning
- **Thread → child thread:** in the "Sub-threads" section, to encode the argument hierarchy
- **Do not link** for passing mentions or loose thematic association — links should earn their place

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

## Frontend URL Structure

> **Status: Planned — not yet implemented for multilingual paths.** The
> current frontend supports the non-language book and note paths below; ignore
> `?lang=` examples until multilingual support ships.

```
/                                              # Book selector
/books/surfaces-and-essences                   # Welcome note (default language)
/books/surfaces-and-essences?lang=ko           # Welcome note (Korean)
/books/surfaces-and-essences/concepts/Zeugma   # Specific note
/books/surfaces-and-essences/concepts/Zeugma?stacked=threads/Words  # Stacked
```

---

## Editorial homepage curation — required for every finished book

R2 and Worker publication does not make a book fully published. Before calling
a new or rewritten production book finished, live, or published:

1. Add or update its committed frontend editorial record: primary shelf, year,
   essence, synthesis, and kindred book IDs.
2. Assign exactly one approved primary shelf; update edition grouping when the
   catalog record is an alternate edition rather than a new presentation book.
3. Update the explicit curated production catalog inventory.
4. Compare the live `/api/books` ID set with that inventory. Every live ID must
   be curated or explicitly registered as an edition alias.
5. Run catalog-completeness, exact shelf-mapping, homepage-rendering, and full
   repository tests.
6. Build and deploy the production Cloudflare Pages frontend after the R2 and
   Worker publication.
7. Verify on the live homepage that the title appears under its intended shelf;
   also verify homepage search, direct reading, and chat.

An uncategorized fallback is resilience for unexpected data, not an acceptable
release state. A direct book URL returning 200 is necessary but insufficient.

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

---

## Note Authoring Checklist

- [ ] `Welcome.md` exists (homepage) and links into the rest of the content
- [ ] `meta.json` contains correct id, title, authors, description
- [ ] Every note links to at least one other note with `[[Name]]`
- [ ] Filenames are human-readable (they become URL paths)
- [ ] Note names are unique across all subdirectories
- [ ] No leftover placeholder tokens (`__BOOK_TITLE__` etc.) anywhere in `notes/`
- [ ] Every concept note has `type: concept` in frontmatter
- [ ] Every thread note has `type: thread` in frontmatter
- [ ] Every non-root thread note has a valid `parent` field pointing to an existing thread
- [ ] Thread hierarchy has a single root (a thread with no parent)
- [ ] All `[[links]]` resolve to existing notes (no broken links)
- [ ] All snippets read well as standalone tooltip text
- [ ] No orphan notes — every note is reachable from Welcome through some chain of links
- [ ] For multilingual books: `meta.json` has `languages` and `defaultLanguage` fields
- [ ] The committed frontend editorial record includes primary shelf, year, essence, synthesis, and kindred book IDs
- [ ] The book has exactly one approved primary shelf, or its catalog ID is explicitly registered as an edition alias
- [ ] The explicit curated production catalog inventory matches the live `/api/books` ID set
- [ ] Catalog-completeness, exact shelf-mapping, homepage-rendering, and full repository tests pass
- [ ] The production Cloudflare Pages frontend is built and deployed after R2 and Worker publication
- [ ] The live homepage shows the title under its intended shelf and homepage search finds it
- [ ] Direct reading and chat work in production
