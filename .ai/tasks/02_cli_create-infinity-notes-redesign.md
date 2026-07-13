# Addendum: Redesign create-infinity-notes CLI

## Context

With the migration to Vite + Hono + R2 (Task 02), the `create-infinity-notes`
CLI needs to support two distinct workflows:

1. **Scaffold a platform** -- deploy the full infrastructure (worker + frontend)
2. **Scaffold a book** -- create content for an existing platform

These map to two commands in the CLI.

---

## CLI Design

```
npx create-infinity-notes <command>

Commands:
  platform    Scaffold the full infinity-notes platform (worker + frontend)
  book        Scaffold a new book for an existing platform

Options:
  --help      Show help
  --version   Show version
```

### `create-infinity-notes platform`

**Purpose:** Creates a deployable monorepo with the Hono worker and Vite
frontend, ready to deploy to Cloudflare.

**When to use:** First-time setup. You don't have a running platform yet.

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
  package.json                   # Workspace root
  README.md                      # Setup and deployment guide
  worker/
    src/
      index.ts                   # Hono app with all routes
      routes/
        books.ts
        previews.ts
        notes.ts
        concepts.ts
        rebuild.ts
        upload.ts                # Write endpoints (Task 03)
      storage/
        r2.ts
      indexer.ts
      middleware/
        auth.ts
      types.ts
    wrangler.toml                # Pre-filled with bucket name
    package.json
    tsconfig.json
  frontend/
    src/
      main.tsx
      router.tsx
      api/
        client.ts
        cache.ts
      components/                # All ported React components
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
    vite.config.ts               # Proxy pre-configured for local dev
    tailwind.config.js
    postcss.config.js
    package.json
    tsconfig.json
```

**Placeholder tokens:**

| Token | Where it appears | Source |
|---|---|---|
| `__PLATFORM_NAME__` | root `package.json` name | Platform name prompt |
| `__R2_BUCKET__` | `wrangler.toml` bucket_name | Bucket name prompt |
| `__R2_PREFIX__` | `wrangler.toml` R2_PREFIX var | R2 prefix prompt (default: `books`) |
| `__FRONTEND_DOMAIN__` | `wrangler.toml` routes (if provided) | Frontend domain prompt |
| `__API_DOMAIN__` | `vite.config.ts` proxy target, `client.ts` API_BASE | API domain prompt |

**Post-scaffold steps printed to the user:**

```
Platform scaffolded at ./my-infinity-notes

Next steps:

  1. Install dependencies:
     cd my-infinity-notes && pnpm install

  2. Set the API token secret:
     cd worker && wrangler secret put API_TOKEN

  3. Deploy the worker:
     cd worker && wrangler deploy

  4. Deploy the frontend:
     cd frontend && pnpm build
     # Deploy dist/ to Cloudflare Pages

  5. Create your first book:
     npx create-infinity-notes book
```

**Note:** The platform template includes `@infinity-notes/note-processor` as a
dependency in the worker's `package.json`. Since it's a workspace package in
the monorepo (packages/note-processor), the scaffolded platform either:
- Depends on the published npm package (`@infinity-notes/note-processor`)
- Or bundles it inline (simpler for standalone deployment)

**Recommendation:** Publish `note-processor` to npm. The scaffolded platform
references it as a regular dependency. This keeps the scaffold self-contained
and avoids workspace dependency issues.

---

### `create-infinity-notes book`

**Purpose:** Creates a local directory with book content (metadata + starter
notes + upload script), ready to upload to an existing platform.

**When to use:** You have a running platform and want to add a new book.

**Interactive prompts:**

```
? Book ID (url-friendly): surfaces-and-essences
? Book title: Surfaces and Essences
? Authors (comma-separated): Douglas Hofstadter, Emmanuel Sander
? Description: Analogy as the fuel and fire of thinking
? API URL for your platform: https://api.notes.example.com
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

**`meta.json`:**
```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking"
}
```

**`notes/Welcome.md`:**
```markdown
---
title: Surfaces and Essences
snippet: Entry point to the Surfaces and Essences infinity notes
---

# Surfaces and Essences

*By Douglas Hofstadter, Emmanuel Sander*

Welcome to the infinity notes for this book. Start exploring by clicking
the links below.

## Reading Paths

(Add reading paths here as you build out the notes.)
```

**`notes/About.md`:**
```markdown
---
title: About These Notes
snippet: How this site works and where the content comes from
---

# About These Notes

## Source

These notes are derived from **Surfaces and Essences** by
Douglas Hofstadter, Emmanuel Sander.

## How to Navigate

- **Concepts** -- atomic entries defining individual ideas. Browse via the
  Concept Dictionary at the bottom of any page.
- **Threads** -- hierarchical notes tracing the author's arguments. Follow
  the breadcrumb trail at the top of each thread.

Click any [[link]] to open that note alongside the current one.
```

**`upload.sh`:**
The upload script from Task 03, pre-configured with the book ID and API URL
from the prompts. Uses `API_TOKEN` environment variable.

**`README.md`:**
```markdown
# Surfaces and Essences -- Infinity Notes

## Quick Start

1. Write your notes in `notes/concepts/` and `notes/threads/`
2. Upload and rebuild:
   ```
   API_TOKEN=your-token bash upload.sh
   ```

## Note Format

See the main infinity-notes documentation for the full note format reference.
```

**Placeholder tokens:**

| Token | Where it appears | Source |
|---|---|---|
| `__BOOK_ID__` | `meta.json` id, `upload.sh` BOOK_ID | Book ID prompt |
| `__BOOK_TITLE__` | `meta.json` title, `Welcome.md` title/content, `About.md` | Book title prompt |
| `__BOOK_AUTHORS__` | `meta.json` authors array, `Welcome.md`, `About.md` | Authors prompt |
| `__BOOK_DESCRIPTION__` | `meta.json` description | Description prompt |
| `__API_URL__` | `upload.sh` API_URL default | API URL prompt |

**Post-scaffold steps printed to the user:**

```
Book scaffolded at ./surfaces-and-essences

Next steps:

  1. Write your notes:
     - Concept notes go in notes/concepts/
     - Thread notes go in notes/threads/
     - See the note format reference in the skill docs

  2. Upload to your platform:
     API_TOKEN=your-token bash upload.sh

  3. View your book at:
     https://notes.example.com/books/surfaces-and-essences
```

---

## CLI Implementation

### Entry Point

```typescript
// src/index.ts
import {command, run, subcommands} from 'cmd-ts'
// or keep using @clack/prompts with a simple arg check:

const args = process.argv.slice(2)
const cmd = args[0]

if (cmd === 'platform') {
  await scaffoldPlatform()
} else if (cmd === 'book') {
  await scaffoldBook()
} else {
  printUsage()
}
```

**Recommendation:** Keep using `@clack/prompts` (already a dependency) for the
interactive prompts. Add a simple argument parser for the subcommand. No need
for a heavy CLI framework -- there are only two commands with no flags.

### Shared Infrastructure

Both commands use the existing `copyTemplate` and `interpolate` utilities.
The difference is which template directory they copy from:

```
packages/create-infinity-notes/
  src/
    index.ts                    # Entry point, dispatches to platform or book
    scaffold-platform.ts        # Platform scaffolding logic
    scaffold-book.ts            # Book scaffolding logic
    copy-template.ts            # Shared (unchanged)
    interpolate.ts              # Shared (unchanged)
    detect-package-manager.ts   # Shared (unchanged)
  templates/
    platform/                   # Full worker + frontend template
      worker/
        ...
      frontend/
        ...
      package.json
    book/                       # Content-only template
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

Note the template directory changes from `template/` (singular) to
`templates/platform/` and `templates/book/`. The existing `template/` directory
(which contains the current Next.js project) is replaced entirely.

---

## Migration from Current CLI

### What changes:

| Aspect | Before | After |
|---|---|---|
| Command | `npx create-infinity-notes` (no subcommand) | `npx create-infinity-notes platform` or `book` |
| No subcommand | Scaffolds a Next.js project | Prints usage and asks which command to run |
| Template | Single Next.js app template | Two templates: platform and book |
| Prompts (platform) | project name, site title, description, author | platform name, R2 bucket, domains |
| Prompts (book) | N/A | book ID, title, authors, description, API URL |
| Output (platform) | Next.js project with notes/ inside | Worker + frontend monorepo, no notes |
| Output (book) | N/A | Content directory with meta.json, notes/, upload.sh |
| Dependencies installed | Next.js, React, Tailwind, etc. | Platform: Hono, Vite, React, etc. Book: none |

### Backward compatibility:

Running `npx create-infinity-notes` without a subcommand should NOT silently
do the old behavior. It should print the available commands and prompt the user
to choose. This avoids confusion if someone follows old documentation.

```
Welcome to create-infinity-notes!

? What would you like to create?
  > platform  -- Deploy the full infinity-notes infrastructure
    book      -- Create a new book for an existing platform
```

---

## Platform scaffold must include chat

When the planned `platform` mode is implemented, its generated Worker and
frontend must include the already-shipped chat surface rather than recreating a
partial platform:

- `wrangler.toml` must enable `nodejs_compat`, use a compatibility date at
  least `CHAT_COMPAT_DATE`, configure the `NOTES_BUCKET` R2 binding, and emit
  the production `CHAT_RATE_LIMITER` `[[ratelimits]]` binding.
- The generated `[vars]` must include `ALLOWED_ORIGINS` wired to the selected
  frontend origin. `CHAT_API_BASE_URL` and `CHAT_MODEL` may use their manifest
  defaults; the generated setup instructions must use
  `wrangler secret put CHAT_API_KEY`.
- Include the Worker `chat/` modules, `POST /api/books/:bookId/chat`, and
  `GET /api/health`, plus the frontend book-chat widget and its dependencies.
- Keep `packages/worker/src/config.ts` (`PLATFORM_CONFIG`) and
  `checkWranglerToml` authoritative. Scaffold tests must prove the generated
  Wrangler file satisfies that manifest rather than duplicating a separate
  configuration list.

This is a requirement for the future platform scaffold only; it does not
change the current book-only CLI. See
`.ai/analyses/06_platform-provisioning-drift-analysis.md` and
`.ai/tasks/09_addendum01_platform-provisioning-stability.md`.

---

## Testing Strategy

### Platform scaffold tests
- All key files exist after scaffold (worker/, frontend/, package.json)
- Interpolation worked in wrangler.toml (bucket name)
- Interpolation worked in vite.config.ts (API domain)
- Interpolation worked in client.ts (API base URL)
- No leftover placeholder tokens in any text file
- Worker package.json has `@infinity-notes/note-processor` dependency
- Frontend package.json has react, react-router-dom, vite dependencies

### Book scaffold tests
- All key files exist (meta.json, notes/Welcome.md, notes/About.md, upload.sh)
- meta.json contains correct id, title, authors, description
- Welcome.md contains book title and authors
- About.md contains book title and authors
- upload.sh contains correct BOOK_ID and API_URL
- No leftover placeholder tokens in any text file
- `concepts/` and `threads/` directories exist

### CLI dispatch tests
- `create-infinity-notes platform` -> calls scaffoldPlatform
- `create-infinity-notes book` -> calls scaffoldBook
- `create-infinity-notes` (no arg) -> prompts for command choice
- `create-infinity-notes unknown` -> prints usage

### Integration test
- Scaffold platform -> scaffold book -> verify book upload.sh references
  correct API URL from platform scaffold
