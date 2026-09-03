<!-- ABOUTME: Describes current platform boundaries, ownership, and flow. -->
<!-- ABOUTME: Separates book sources, services, and generated R2 data. -->
<!-- markdownlint-disable MD013 -->

# Infinity Notes platform architecture

**Status**: Active
**Category**: Reference
**Tags**: architecture, packages, worker, pages, r2, cli
**Last Updated**: 2026-08-31
**References**: [.ai/knowledges/02_chat_runtime_configuration.md, .ai/knowledges/03_deployment_book_operations.md, packages/create-infinity-notes/src/index.ts, packages/create-infinity-notes/template/upload.sh, packages/note-processor/src/index.ts, packages/note-processor/src/types.ts, packages/worker/src/index.ts, packages/worker/src/indexer.ts, packages/worker/src/config.ts, packages/worker/src/storage/r2.ts, packages/frontend/src/api/client.ts, packages/frontend/src/main.tsx]

---

## Overview

Infinity Notes is one shared reading platform that serves many independently
authored books. A book is content, not an application deployment: it contributes
metadata and Markdown notes to shared R2 storage, while the shared packages own
processing, APIs, chat, and presentation.

This separation keeps each book portable and small. It also means that creating
or updating a book does not generate another Worker, frontend, or infrastructure
configuration. Platform code and book content have different release lifecycles.

## Architecture at a glance

```text
create-infinity-notes
  -> book directory (meta.json + notes/**/*.md + assets/** + upload.sh)
  -> direct upload to the configured R2 prefix
  -> POST /api/books/:bookId/rebuild
  -> shared Markdown package parses semantics and derives facts once per note
  -> note-processor links notes and builds visible-text search data
  -> Worker writes derived JSON and search artifacts to R2
  -> Worker read and chat routes serve those artifacts
  -> React frontend, deployed separately on Pages, renders the experience
```

There are three independently changeable surfaces:

1. **Book source content** changes through R2 uploads followed by a rebuild.
2. **Worker code and configuration** change through a Worker deployment.
3. **Frontend code** changes through a Cloudflare Pages deployment.

A release should deploy only the surfaces it changes. For example, a book-only
update does not require rebuilding Pages, and a frontend-only update does not
rewrite book objects in R2.

## Package responsibilities

| Package | Current responsibility | Does not own |
|---|---|---|
| `create-infinity-notes` | Interactive, book-only scaffolding of `meta.json`, starter Markdown, and `upload.sh` | Shared platform scaffolding, Worker configuration, or frontend code |
| `@infinity-notes/markdown` | Shared Markdown profiles, GFM/math/wiki/source-quote semantics, visible text, headings, image/link facts, diagnostics, and the render pipeline | Note resolution, R2 access, HTTP routing, React navigation, or runtime-loaded plugins |
| `@infinity-notes/note-processor` | Pure parsing, Markdown/link analysis, path resolution, backlinks, breadcrumbs, previews, graph construction, and search-index serialization | Network access, R2 access, HTTP routing, or UI state |
| `@infinity-notes/worker` | Hono API, R2 key construction, catalog and book rebuilds, read endpoints, CORS, health reporting, and chat orchestration | Static frontend hosting or book authoring |
| `@infinity-notes/frontend` | React/Vite routes, data fetching, note navigation and rendering, concept browsing, and chat UI | R2 credentials, indexing, or server-side provider calls |

The repository root is a pnpm workspace that builds and verifies these packages
together. Package boundaries should remain one-way: the Worker and frontend may
consume the note processor, but the note processor must remain independent of
Cloudflare and React.

## Book-only CLI boundary

The shipped CLI has one mode: create a book directory for an existing shared
platform. It prompts for a title, book ID, authors, description, and R2 key
prefix, then renders the content template. The generated directory contains:

```text
<book-id>/
  meta.json
  notes/
    Welcome.md
    About.md
    concepts/
    threads/
  assets/
  upload.sh
```

The generated `upload.sh` sends `meta.json`, `notes/**/*.md`, and `assets/**`
(each asset with a per-extension content type) directly to a configured R2
bucket and then calls the shared rebuild route. It accepts bucket,
prefix, and Worker URL overrides through its documented environment variables.
It intentionally contains no `wrangler.toml`, application packages, provider
secret, or per-book deployment project.

## R2 data model

All keys are rooted at `R2_PREFIX`, whose runtime default is `books`. A deployment
can choose a different prefix to isolate environments without changing route
paths or book IDs.

```text
<R2_PREFIX>/
  _catalog.json
  <book-id>/
    meta.json
    notes/
      **/*.md
    assets/
      **
    _previews.json
    _search_index.json
    _notes/
      <note-path>.json
```

### Source inputs

- `<book-id>/notes/**/*.md` is the author-owned raw note source. A note's path is
  its path relative to `notes/`, without the `.md` extension.
- `<book-id>/meta.json` is uploaded book metadata. A rebuild preserves its fields
  and updates `noteCount` from the Markdown files it discovers.
- `<book-id>/assets/**` is author-owned binary content — images referenced from
  notes as `![alt](assets/<path>)`. Assets are served verbatim through the
  Worker asset route. Rebuild lists the asset prefix once to report missing
  local-image diagnostics without copying asset bytes into derived data.

### Derived outputs

- `<book-id>/_previews.json` contains the ordered note previews used for
  navigation, concepts, and path fallback resolution.
- `<book-id>/_search_index.json` contains the serialized MiniSearch index used by
  book chat retrieval.
- `<book-id>/_notes/<note-path>.json` contains each parsed and hydrated note,
  including resolved navigation relationships such as backlinks and breadcrumbs.
- `_catalog.json` contains metadata for all books found under the active prefix,
  sorted by title.

Derived objects are rebuild products, not authoring inputs. Consumers should not
edit them directly. Upload and rebuild are separate operations, so a successful
source upload is not sufficient evidence that the API is serving a fresh index.

## Request and processing flows

### Read flow

1. The browser loads the static React application from Pages.
2. The frontend calls the Worker API. Development uses the Vite `/api` proxy;
   production uses `VITE_API_URL` when provided or the compiled production API
   default.
3. The Worker resolves the active release pointer (`ACTIVE_RELEASE_POINTER_KEY`,
   naming a base prefix and ordered immutable release layers under
   `RELEASES_ROOT`), then reads catalog, preview, or hydrated-note JSON from
   the resolved R2 prefix. A 60-second in-isolate memo holds the parsed pointer
   view and the merged catalog, keyed by the pointer's R2 etag; rebuild and
   activation clear it via `clearRuntimeCaches()`. Two pointer-carried fast
   paths are optional and fall back to the newest-first layer walk when absent:
   a `book_index` map in the pointer routes a book id to its serving prefix
   with zero probes, and a `_merged_catalog.json` on the newest layer serves
   the catalog in one read.
4. The frontend renders API responses; it never reads R2 directly.

Responses carry a release-aware cache contract: content JSON
(`Cache-Control: public, max-age=60, stale-while-revalidate=600`) with a strong
`ETag` derived from the pointer etag and `304` revalidation; assets
(`public, max-age=3600, stale-while-revalidate=86400`) streamed from R2 with
`304` revalidation; error responses `no-store`. Pointer-less deployments
(staging shape) keep `no-store` on content reads.

### Rebuild flow

1. The Worker lists `<book-id>/notes/` under the active R2 prefix.
2. The shared Markdown package analyzes each note once. The note processor uses
   those facts to build the linked graph, snippets, and visible-text search data.
3. The Worker validates note-set links and local assets, then replaces previews,
   the search index, and hydrated-note objects,
   updates `meta.json` with `noteCount`, and rebuilds the shared catalog.
4. The rebuild response includes deterministic, non-blocking Markdown
   diagnostics for author correction.
5. The Worker clears its in-memory chat-context cache so subsequent chat turns
   load the rebuilt artifacts.

Authorization on the rebuild route depends on the deployment lane. When the
Worker is release-configured (production: `ACTIVE_RELEASE_POINTER_KEY` and
`RELEASES_ROOT` are set), `POST /api/books/:bookId/rebuild` requires both the
`x-infinity-notes-release-token` header matching `RELEASE_PUBLISH_TOKEN` and a currently held
release lock; anything else returns 403 directing the caller to the immutable
release protocol. On a pointer-less deployment (staging, dev, or a self-hosted
instance) that gate does not apply and the route remains open, so such a
deployment must be protected at the edge. In neither lane is CORS
authorization — it is a browser policy, not an access control.

### Chat flow

1. The frontend posts UI messages to the book's chat route.
2. The Worker checks required chat configuration, validates request size, and
   applies the rate-limit binding when present.
3. It loads book metadata, previews, and the search index from R2 into a
   per-isolate cache.
4. The model can search the index and retrieve hydrated notes through Worker
   tools; the response is streamed back in the AI SDK UI message format.

Chat configuration, readiness semantics, retrieval, and failure behavior are
specified in `.ai/knowledges/02_chat_runtime_configuration.md`.

## Current Worker routes

| Method and path | Responsibility |
|---|---|
| `GET /api/health` | Returns a shallow process status and whether required chat configuration is present |
| `GET /api/books` | Returns `_catalog.json`, or an empty catalog when it does not exist |
| `GET /api/books/:bookId/previews` | Returns the book's generated previews |
| `GET /api/books/:bookId/concepts` | Filters generated previews to concept notes and sorts them by title |
| `GET /api/books/:bookId/note/*` | Reads an exact hydrated note, then falls back to path resolution through previews |
| `GET /api/books/:bookId/assets/*` | Streams an author-uploaded asset from R2 with its stored or extension-derived content type, etag, and nosniff headers |
| `POST /api/books/:bookId/chat` | Validates and rate-limits a request, retrieves book context, and streams a model response |
| `POST /api/books/:bookId/rebuild` | Regenerates all book-derived artifacts and the shared catalog |

`GET /api/health` does not prove that R2 is reachable, that a particular book is
indexed, or that the configured model provider will answer. Deployment checks
must test those concerns separately as described in
`.ai/knowledges/03_deployment_book_operations.md`.

## Worker and Pages boundary

Cloudflare Pages serves the compiled frontend only. It has no R2 binding and no
chat-provider secret. The browser reaches book data through the Worker API base
configured in the frontend client.

The Worker is a separate Cloudflare deployment. It owns bindings, secrets,
runtime variables, API execution, and R2 access. A Worker deployment does not
publish frontend assets, and a Pages deployment does not update Worker code or
bindings. Production CORS configuration connects the two surfaces by allowing
the public Pages origin and approved preview origins.

## Sources of truth

| Concern | Authoritative source |
|---|---|
| Configuration inventory, requirements, and defaults | `packages/worker/src/config.ts` |
| Concrete Cloudflare bindings and variables | `packages/worker/wrangler.toml`, checked against the configuration manifest by drift tests |
| HTTP routes | `packages/worker/src/index.ts` and `packages/worker/src/chat/route.ts` |
| R2 key normalization and generated object layout | `packages/worker/src/storage/r2.ts` and `packages/worker/src/indexer.ts` |
| Note and book data contracts | `packages/note-processor/src/types.ts` |
| Markdown syntax, semantic facts, visible text, diagnostics, and render profiles | `packages/markdown/src/` |
| Linking, path resolution, graph construction, and search serialization | `packages/note-processor/src/` |
| Generated book shape and upload contract | `packages/create-infinity-notes/template/` |
| Browser routes and Worker API selection | `packages/frontend/src/main.tsx` and `packages/frontend/src/api/client.ts` |

This document explains those contracts but does not replace them. When prose and
executable code disagree, update the prose from the verified code behavior.

## Planned, not shipped

The following concepts appear in planning documents or skills but are not part
of the current runtime:

- A `create-infinity-notes platform` mode that scaffolds the shared monorepo.
- Remote note write, delete, upload, or sync APIs protected by a bearer token.
- Multilingual metadata, language-scoped R2 layouts, `?lang=` API behavior, and a
  language selector.

The shipped `POST .../rebuild` endpoint indexes content already present in R2; it
does not upload or edit source notes. Examples and operational instructions must
label the planned capabilities explicitly and must not present them as runnable.

## Trade-offs and maintenance implications

- **Shared runtime, lower duplication:** all books benefit from one platform
  release, but a breaking platform change can affect every book.
- **Precomputed reads:** generated previews, hydrated notes, and search indexes
  keep API reads simple and fast, but source uploads require an explicit rebuild.
- **Independent deployments:** content, Worker, and Pages can ship separately,
  but operators must verify the surface they changed and the boundary between
  surfaces.
- **Prefix isolation:** one R2 bucket can support distinct namespaces, but the
  CLI upload prefix and Worker `R2_PREFIX` must agree exactly.
- **Code-defined contracts:** drift tests protect Worker configuration, while
  this living reference must be reviewed whenever routes, packages, or R2 keys
  change.
