---
name: scaffold-platform
description: Use when standing up a new Infinity Notes platform — scaffolding the worker + frontend monorepo with create-infinity-notes, configuring R2 and domains, and deploying to Cloudflare Workers and Pages.
---

# Scaffolding an Infinity Notes Platform

## Overview

Infinity Notes runs as three packages:

- **note-processor** — Pure logic for parsing, linking, and hydrating notes (no I/O)
- **worker** — Hono server on Cloudflare Workers; reads book content from R2
  and writes generated artifacts during rebuild
- **frontend** — Vite React SPA served via Cloudflare Pages

The platform is the full worker + frontend monorepo — the first-time
infrastructure setup. Once it is deployed, create content with the
`create-book` skill and publish it with `deploy-book`.

## Current platform runtime

The shared Infinity Notes monorepo is the current platform implementation;
`create-infinity-notes` scaffolds books only. Deploy the Worker and frontend
from that monorepo directly, then use the `create-book` and `deploy-book`
skills for content.

## Chat runtime configuration

The Worker serves streaming book chat at `POST /api/books/:bookId/chat`. Its
authoritative configuration manifest is `packages/worker/src/config.ts`
(`PLATFORM_CONFIG`):

- `wrangler.toml` requires `compatibility_flags = ["nodejs_compat"]` and
  `compatibility_date >= 2026-06-01`.
- Set `ALLOWED_ORIGINS` to the production frontend origins. The Worker applies
  that allow-list when present, including `*.domain` entries; do not rely on
  CORS as authorization.
- Set the z.ai key with `wrangler secret put CHAT_API_KEY`. The optional
  `CHAT_API_BASE_URL` and `CHAT_MODEL` have manifest defaults.
- Configure the production `[[ratelimits]]` binding `CHAT_RATE_LIMITER`
  (10 requests per 60 seconds is the current policy).

After deployment, `GET /api/health` returns `{"chat":"ready"}` or
`{"chat":"unconfigured"}` without exposing secret values.

## Scaffold a platform

> **Status: Planned — not yet implemented.** `create-infinity-notes` currently
> scaffolds books only. The platform-scaffold design below is tracked in
> `.ai/tasks/02_cli_create-infinity-notes-redesign.md`; do not run its command
> or treat its placeholder tokens as shipped behavior.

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

## Placeholder Tokens

| Token | Where it appears | Source |
|---|---|---|
| `__PLATFORM_NAME__` | Root `package.json` name | Platform name prompt |
| `__R2_BUCKET__` | `wrangler.toml` bucket_name | Bucket name prompt |
| `__R2_PREFIX__` | `wrangler.toml` R2_PREFIX var | R2 prefix prompt (default: `books`) |
| `__FRONTEND_DOMAIN__` | `wrangler.toml` routes (if provided) | Frontend domain prompt |
| `__API_DOMAIN__` | `vite.config.ts` proxy target, `client.ts` API_BASE | API domain prompt |

### Verify interpolation

```bash
grep -r "__PLATFORM_NAME__\|__R2_BUCKET__\|__R2_PREFIX__\|__FRONTEND_DOMAIN__\|__API_DOMAIN__" \
  my-infinity-notes/ && echo "FAIL: placeholders remain" || echo "PASS"
```

## Deploy the platform

> **Status: Planned — not yet implemented.** When platform scaffolding ships,
> it must include the chat runtime configuration above. The shared monorepo is
> deployed directly today.

```bash
cd my-infinity-notes && npm install
cd worker && wrangler secret put CHAT_API_KEY
cd worker && wrangler deploy
cd frontend && npm run build    # Deploy dist/ to Cloudflare Pages
```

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
{prefix}/_catalog.json
```

### Multilingual (planned)

> **Status: Planned — not yet implemented.** Current Worker routes do not
> accept `?lang=` or maintain language-specific R2 subtrees.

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

## Local Development

```bash
# Terminal 1: Start the Hono worker locally
pnpm --filter @infinity-notes/worker dev

# Terminal 2: Start the Vite frontend (proxies /api to localhost:8787)
pnpm --filter @infinity-notes/frontend dev
```

To upload content into a locally running platform, see the `deploy-book` skill.

## Next Steps

- Create a book with the `create-book` skill.
- Author concept and thread notes with the `author-notes` skill.
- Publish content with the `deploy-book` skill.
