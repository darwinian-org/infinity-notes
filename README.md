# Infinity Notes

Infinity Notes is a small TypeScript monorepo for publishing interconnected
markdown notes as a browsable knowledge graph.

![Infinity Notes screenshot](assets/infinity-notes-screenshot.png)

Its content packages are:

- `@infinity-notes/markdown` owns CommonMark/GFM parsing, math and wiki-link
  semantics, source quotes, visible-text projection, headings, and diagnostics.
- `@infinity-notes/note-processor` parses markdown notes, wiki links, backlinks,
  note previews, search data, concepts, and thread breadcrumbs.
- `@infinity-notes/worker` serves the note API from Cloudflare Workers and R2.
- `@infinity-notes/frontend` renders the notes and a streaming book-chat
  interface in a Vite React app.

Alongside them are `@infinity-notes/bookops` (the private control plane that
coordinates authoring work), `@infinity-notes/release-ops` (release record and
curation tooling), `@infinity-notes/mcp-server` (a remote MCP server exposing
search and book chat), and `infinity-notes-skills` (the packaged agent skills
for setting up, authoring, auditing, and publishing books).

The `create-infinity-notes` CLI creates a book content directory with metadata,
starter notes, and an upload script.

## Quickstart

Install dependencies and verify the workspace:

```bash
pnpm install
pnpm verify
```

Build all packages:

```bash
pnpm build
```

Run the test suite:

```bash
pnpm test
```

## Create a Book

Run the CLI without installing it:

```bash
npx create-infinity-notes my-book
```

Install it globally if you want a reusable local command:

```bash
npm install -g create-infinity-notes
create-infinity-notes my-book
```

Both entrypoints start the same interactive scaffold. The first positional
argument seeds the default book id and the output directory name. The CLI then
prompts for:

- book title
- book id
- authors
- description
- R2 key prefix

Example session:

```text
$ npx create-infinity-notes my-book
│
◇  Book title?
│  My Book
◇  Book id?
│  my-book
◇  Authors? (comma-separated)
│  Author One, Author Two
◇  Book description?
│  A networked note set
◇  R2 key prefix?
│  books
│
└  Done! Next steps:

   cd my-book
   edit notes/
   ./upload.sh my-book
```

It creates a directory like this:

```text
my-book/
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

After scaffolding:

1. `cd my-book`
2. Edit the markdown files under `notes/`
3. Upload the book content with `./upload.sh my-book`

The generated `README.md` inside the book directory repeats the upload basics,
and `upload.sh` uses the scaffolded book id by default. Passing the book id
explicitly keeps the command obvious when you are scripting or sharing steps.

To publish the book content to R2 and trigger an index rebuild:

```bash
cd my-book
INFINITY_NOTES_BUCKET=your-r2-bucket \
INFINITY_NOTES_R2_PREFIX=books \
INFINITY_NOTES_WORKER_URL=https://your-worker.workers.dev \
./upload.sh my-book
```

The upload script writes `meta.json` and every `notes/**/*.md` file to R2, then
calls the worker rebuild endpoint for that book. You can override:

- `INFINITY_NOTES_BUCKET` for the target R2 bucket name
- `INFINITY_NOTES_R2_PREFIX` for the root key prefix, such as `books` or `staging/books`
- `INFINITY_NOTES_WORKER_URL` for the deployed worker base URL

> **Which lane is this?** The direct upload-and-rebuild flow above works against
> your own deployment — local, staging, or any Worker without an active release
> pointer. A release-configured deployment (one with `ACTIVE_RELEASE_POINTER_KEY`
> and `RELEASES_ROOT` set, as the hosted site is) refuses direct rebuilds with a
> 403 and serves content from immutable release layers instead. To add a book to
> the hosted collection, use the contributor lane below rather than this script.

## Note Format

Notes are markdown files. The filename, relative to `notes/`, becomes the note
path. For example, `notes/concepts/Feedback Loop.md` becomes
`concepts/Feedback Loop`.

Use front matter for metadata:

```md
---
title: Feedback Loop
snippet: A cycle where outputs influence future inputs.
type: concept
---

# Feedback Loop

A feedback loop connects outputs back into future inputs.

See [[Compounding]] and [[Small Notes Become Systems]].
```

Supported front matter:

- `title`: display title; defaults to the note path.
- `snippet`: short preview text; defaults to the first non-heading lines.
- `type`: optional `concept` or `thread`.
- `parent`: exact parent note path or final path segment, used for thread
  breadcrumbs.
- `source_chapter`: optional numeric chapter path, such as `[1, 2]`.

Link between notes with double brackets:

```md
This note references [[Feedback Loop]].
This label differs from its target: [[concepts/Feedback Loop|the feedback-loop note]].
```

Notes render CommonMark and GFM tables, task lists, strikethrough, autolinks,
inline/fenced code, KaTeX math, standard Markdown images, semantic source
quotes, and wiki-link aliases. Raw HTML, wiki fragments, embeds, MDX, and
runtime-loaded plugins are not supported. Single-dollar currency such as `$5`
and `$5 and $10` remains ordinary text.

Book-relative images use `![Useful alt text](assets/path.png)`. A rebuild reports
non-blocking diagnostics for missing alt text, missing local assets, unresolved
or ambiguous wiki links, and duplicate heading IDs.

The processor resolves an exact note path first, then compares final path
segments. Ambiguous final-segment matches emit a warning and use the first
match. The processor builds backlinks and emits hydrated note JSON for the
frontend.

## Run Locally

Run the worker API:

```bash
pnpm --filter @infinity-notes/worker dev
```

Run the frontend:

```bash
pnpm --filter @infinity-notes/frontend dev
```

The frontend dev server proxies `/api` requests to `http://localhost:8787`.
For production builds, set `VITE_API_URL` if you need to override the default
worker API URL:

```bash
VITE_API_URL=https://your-worker.workers.dev/api \
  pnpm --filter @infinity-notes/frontend build
```

## Package Overview

```text
packages/
  create-infinity-notes/  CLI for creating book content directories
  markdown/               Shared Markdown semantics, analysis, and render profiles
  note-processor/         Markdown parsing, links, backlinks, previews, indexing
  worker/                 Hono API for Cloudflare Workers and R2
  frontend/               Vite React frontend
  bookops/                Private control plane for coordinating authoring work
  release-ops/            Release records, curation, and publication tooling
  mcp-server/             Remote MCP server exposing search and book chat
  infinity-notes-skills/  Packaged agent skills (setup, author, audit, publish)
```

Useful package commands:

```bash
pnpm --filter create-infinity-notes build
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/worker build
pnpm --filter @infinity-notes/frontend build
```

## Worker API

The worker exposes:

- `GET /api/health`
- `GET /api/books`
- `GET /api/books/:bookId/previews`
- `GET /api/books/:bookId/concepts`
- `GET /api/books/:bookId/note/*`
- `GET /api/books/:bookId/assets/*`
- `POST /api/books/:bookId/chat`
- `POST /api/books/:bookId/rebuild`

It also exposes a token-gated `/api/releases/*` family (lock acquire/assert/
release, upload, rebuild, activate, inventory, and status) used by the
publication protocol. Those routes are operator surface, not reader API; see
the [deployment knowledge doc](.ai/knowledges/03_deployment_book_operations.md).

The chat endpoint streams answers grounded in the selected book's notes.
`GET /api/health` reports whether chat is configured without exposing secret
values.

Book content is stored under:

```text
<R2_PREFIX>/<bookId>/meta.json
<R2_PREFIX>/<bookId>/notes/**/*.md
```

On a release-configured deployment those keys are the base layer only: reads
resolve through an active-release pointer naming ordered immutable release
layers under `RELEASES_ROOT`, and a book is served from the newest layer that
contains it.

Rebuilding a book reads markdown from R2 and writes generated JSON indexes:

```text
<R2_PREFIX>/<bookId>/_previews.json
<R2_PREFIX>/<bookId>/_notes/<notePath>.json
<R2_PREFIX>/<bookId>/_search_index.json
<R2_PREFIX>/_catalog.json
```

## Deployment Basics

The authoritative inventory of runtime settings is `PLATFORM_CONFIG` in
`packages/worker/src/config.ts`. `packages/worker/wrangler.toml` supplies the
deployed non-secret values and bindings:

- `NOTES_BUCKET`: R2 binding containing book content.
- `R2_PREFIX`: optional key prefix; defaults to `books`.
- `ALLOWED_ORIGINS`: required for production browser origins. Wildcard
  subdomains use `*.domain` syntax. CORS is not authorization.
- `CHAT_API_BASE_URL` and `CHAT_MODEL`: optional provider overrides with
  manifest defaults.
- `CHAT_API_KEY`: required chat provider secret.
- `CHAT_RATE_LIMITER`: production rate-limit binding for paid chat requests.
- `nodejs_compat` and a compatibility date of at least `2026-06-01`.

Set the chat secret without committing its value:

```bash
cd packages/worker
pnpm exec wrangler secret put CHAT_API_KEY
```

For local development, copy `packages/worker/.dev.vars.example` to
`packages/worker/.dev.vars` and replace the placeholder locally.

Verify the complete workspace, then deploy the repository's top-level Worker
environment:

```bash
pnpm verify
cd packages/worker
pnpm exec wrangler deploy --env=""
```

### MCP server (infinity-notes-mcp)

Remote MCP server exposing `search_books` and `chat_with_book` (architecture:
`.ai/analyses/11_remote_mcp_server_target_architecture.md`).

```bash
pnpm verify
cd packages/mcp-server
pnpm exec wrangler secret put MCP_BEARER_TOKEN
pnpm exec wrangler deploy
```

Local development (routes the service binding to the deployed API worker):

```bash
cd packages/mcp-server && pnpm dev
# inspect with: pnpm dlx @modelcontextprotocol/inspector
#   transport: HTTP, url http://localhost:8787/mcp, header Authorization: Bearer <token from .dev.vars>
```

Client config shape:

```json
{"mcpServers": {"infinity-notes": {
  "type": "http",
  "url": "https://infinity-notes-mcp.<account>.workers.dev/mcp",
  "headers": {"Authorization": "Bearer <MCP_BEARER_TOKEN>"}
}}}
```

The production frontend defaults to the deployed Infinity Notes Worker. Set
`VITE_API_URL` only when targeting another Worker:

```bash
VITE_API_URL=https://your-worker.workers.dev/api \
  pnpm --filter @infinity-notes/frontend build
```

Deploy the current production frontend to the Cloudflare Pages project. This
Pages project uses `production` as its configured production branch:

```bash
pnpm --filter @infinity-notes/frontend build
cd packages/frontend
pnpm exec wrangler pages deploy dist \
  --project-name infinity-notes \
  --branch production \
  --commit-hash "$(git rev-parse HEAD)"
```

The build stamps the commit it was built from into the page as
`<meta name="build-commit">` (an explicit `VITE_BUILD_COMMIT`, else the
`CF_PAGES_COMMIT_SHA` Cloudflare provides, else the repository HEAD) and fails
when the marker is missing. Pass that same commit to `--commit-hash`. A release's
Pages verification reads the marker from the deployment and requires it to equal
the commit the release plan binds, so build and deploy from a clean checkout of
the commit you intend to release.

Current public surfaces:

- Site: `https://ohmybeliefs.com`
- Worker: `https://infinity-notes-api.dev-726.workers.dev`
- MCP server: `https://infinity-notes-mcp.dev-726.workers.dev/mcp` (bearer-token gated)

After deployment or a book rebuild, verify readiness and the book search
artifact:

```bash
WORKER_URL=https://infinity-notes-api.dev-726.workers.dev
BOOK_ID=<book-id>
BUCKET=<r2-bucket>
R2_PREFIX=<r2-prefix>

curl -fsS "$WORKER_URL/api/health"
curl -fsS "https://ohmybeliefs.com"
cd packages/worker
pnpm exec wrangler r2 object get --remote \
  "$BUCKET/$R2_PREFIX/$BOOK_ID/_search_index.json" --pipe > /dev/null
```

## Guides and References

The `.ai/knowledges/` directory holds the living guides and technical
references for this project:

- [Platform architecture](.ai/knowledges/01_platform_architecture.md)
- [Chat runtime configuration](.ai/knowledges/02_chat_runtime_configuration.md)
- [Deployment and book operations](.ai/knowledges/03_deployment_book_operations.md)
- [MCP server usage](.ai/knowledges/04_mcp_server_usage.md)
- [Contributor onboarding](.ai/knowledges/05_walgit_contributor_onboarding.md)
  — start here to contribute a book
- [Token minting runbook](.ai/knowledges/06_walgit_token_minting_runbook.md)
  — operator-only
- [Book authoring guide](.ai/knowledges/07_book_authoring_guide.md)
- [EPUB image review](.ai/knowledges/08_epub_image_review.md)
- [BookOps control plane](.ai/knowledges/09_bookops_control_plane.md)
- [Contributing books, end to end](.ai/knowledges/10_contributing_books_end_to_end.md)
  — the whole journey, from finding a source to a production release layer

Packaged agent skills for setting up, authoring, auditing, and publishing
books live in `packages/infinity-notes-skills/`; the publication runbook there
is the authority for the release procedure.

Completed task plans and analyses preserve implementation history. Use the
knowledge documents and live code for current operational behavior.

## Examples

Only sanitized examples are committed to this repository.

- `examples/demo-basic/` contains a small public note graph.
- Private, generated, or book-derived examples are intentionally ignored.

## Release Safety

The provenance-enforcing release runner (`packages/release-ops`,
`node packages/release-ops/dist/cli.js`) is the production release path: its
staging proof and one authorized production canary
(`i352-little-prince-241543fd-r1`, 2026-09-05) passed with an exact idempotent
rerun and live verification (I352). `release-wave.mjs` + `publish-book.sh`
remain the documented fallback until the retire decision; both paths share the
stable-pointer digest, the packet inventory, and the release planner, and the
runner's plan digest equals the wave's by construction. The 47 release layers
that predate the runner are grandfathered through `release/pre-chain` records;
nothing downstream may treat a pre-chain release as live-verified.

Before publishing packages or pushing a public release, run:

```bash
pnpm pack:check
pnpm verify
```

`pnpm pack:check` verifies that:

- only public-safe example files are visible to git;
- every publishable package has a `files` allowlist;
- npm package dry-runs do not include examples, local env files, build caches,
  Wrangler state, or nested dependencies.

## Contributing a Book

Adding a book to the hosted collection does not require Cloudflare, R2,
Railway, or Pages access. Contributors push a **packet** — the book's notes
plus its build evidence — to a dedicated Git remote, and the operator runs the
gates and publishes. You never touch production storage or the release
protocol.

Start here: **[Contributing books, end to end](.ai/knowledges/10_contributing_books_end_to_end.md)**.
It threads the whole journey — finding and ingesting a source, opening a
workspace, authoring, proving the milestones, forming the packet, pushing, and
what the operator does next — and names the owning document for each stage.

For the push itself in isolation, see
[contributor onboarding](.ai/knowledges/05_walgit_contributor_onboarding.md):
the credential you receive, what a packet must and must not contain, and how to
check it locally before pushing.

Two things worth knowing before you begin:

- This is the only sanctioned write lane for the hosted collection. The direct
  upload script above is for your own deployments.
- A first valid packet is *expected* to stop at `owner-evidence-missing`. That
  is the pipeline working correctly, not a rejection — human review evidence is
  signed on the operator's machine, never by an authoring agent.

For writing the notes themselves, see the
[book authoring guide](.ai/knowledges/07_book_authoring_guide.md).

## Contributing Code

Use pnpm for workspace operations. Keep generated content, private examples,
local R2 state, and dependency directories out of commits.

For changes that affect package output, run:

```bash
pnpm verify
```
