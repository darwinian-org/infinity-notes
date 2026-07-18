# ABOUTME: Investigation and target architecture for per-book image assets — storage, serving, and rendering
# ABOUTME: Covers R2 layout, worker asset route, frontend markdown image rendering, and authoring/upload contracts

# Image Assets Architecture

**Date**: 2026-07-18
**Author**: Claude + Remy
**Status**: Final
**References**: [.ai/knowledges/01_platform_architecture.md, .ai/knowledges/03_deployment_book_operations.md, .ai/tasks/03_remote-content-management-api.md, .ai/tasks/05_mobile-friendly-notes-navigation.md, .ai/tasks/07_completion_katex-math-rendering.md, .ai/tasks/10_image-assets-implementation-plan.md, packages/worker/src/index.ts, packages/worker/src/storage/r2.ts, packages/worker/src/indexer.ts, packages/note-processor/src/parse.ts, packages/frontend/src/components/note-markdown.tsx, packages/frontend/src/helpers/markdown.ts, packages/frontend/src/api/client.ts, packages/create-infinity-notes/template/upload.sh]

---

## Executive Summary

Infinity Notes has no image support anywhere in the platform: the frontend markdown renderer silently drops `image` tokens, the worker serves only JSON, and upload scripts ship only `meta.json` and `notes/**/*.md`. Meanwhile the EPUB capture pipeline (in the separate `infinity-notes-skills` repo) already emits `![](../images/...)` markdown as a byproduct of HTML-to-Markdown conversion but never extracts the binaries, so real books carry dozens of dangling image references in their unpublished source chapters.

The target architecture adds images as a first-class, source-owned asset class with three small platform pieces: (1) a per-book R2 convention `<R2_PREFIX>/<bookId>/assets/**` sibling to `notes/`, (2) one read-only worker route `GET /api/books/:bookId/assets/*` that streams the R2 object with correct content type and the platform's standard cache headers, and (3) an `image` token renderer in the frontend that rewrites book-relative paths to that route. Note markdown remains the single source of truth for which images a note uses — no parallel image metadata is introduced. The design deliberately borrows Quartz v4's policies (verbatim assets, no build-time optimization, forgiving path resolution, lazy loading) while replacing its static-output mechanism with the worker-as-asset-server model that fits this platform.

## Context

Notes are authored as markdown, stored in R2, hydrated into JSON by the worker's rebuild step, and rendered client-side by a `marked`-token-to-React renderer. We want authors (and the EPUB pipeline) to be able to insert images into any note page. This analysis consolidates a full investigation of the current platform, the constraints that shape the design, and lessons taken from Quartz v4 (`/Users/pureicis/dev/saam.kim/quartz`), which solves the same problem for a static-site architecture. A companion implementation plan lives in `.ai/tasks/10_image-assets-implementation-plan.md`.

## Investigation

### Current platform state (verified)

**Frontend rendering.** `NoteMarkdown` walks `marked` lexer tokens through `tokenToElement` (packages/frontend/src/components/note-markdown.tsx:57-112). There is no `case 'image'`; the `default` branch returns an empty fragment, so `![alt](url)` in a note renders as nothing. Critically, `MarkdownOptions` already threads `bookId` into every token renderer (note-markdown.tsx:15-18, 43-46) — the image renderer needs no new plumbing. `marked` v12 tokenizes standard image syntax out of the box into `{type: 'image', href, title, text}`.

**Rendering contexts.** `NoteMarkdown` renders in four places: desktop stacked columns (625px wide, notes-browser-item.tsx), the mobile vertical stack (notes-fallback.tsx), preview popovers, and link snippets (note-links.tsx). Styling comes from Tailwind v3 with `@tailwindcss/typography` (`prose` / `prose-sm` classes); Tailwind's preflight already applies `max-width: 100%; height: auto` to `img`, so responsive behavior inside columns is nearly free.

**API base.** `API_BASE` resolves in packages/frontend/src/api/client.ts:5-12 — `VITE_API_URL`, else `/api` in dev (Vite proxy to the worker), else the production workers.dev URL. All book fetches use `${API_BASE}/books/${bookId}/...`.

**Worker.** Hono app with CORS middleware on `/api/*` (packages/worker/src/index.ts:22-31), a shared JSON cache-header convention `public, max-age=3600, s-maxage=86400` (index.ts:11-13), and a wildcard-path precedent in the note route: `decodeURIComponent(new URL(c.req.url).pathname.slice(prefix.length))` (index.ts:73-76). The R2 helpers (`readText`, `readJson`, `writeJson` in storage/r2.ts) all consume bodies as text — binary serving needs a raw `bucket.get()` and a streamed `Response(object.body)`. `r2Key()` (storage/r2.ts:3-11) normalizes all key construction under `R2_PREFIX`, which differs per environment (`infinity-notes/books`, `.../staging/books`, `.../prod/books` in wrangler.toml).

**CORS is a non-issue for images.** `<img src>` requests carry no `Origin` header and are not CORS-checked; the existing middleware neither helps nor hinders.

**Indexer.** `rebuildBook` lists `<bookId>/notes/` and filters `key.endsWith('.md')` (packages/worker/src/indexer.ts:32-34); `rebuildCatalog` filters `/meta.json` keys. Binary objects elsewhere under the book prefix are invisible to rebuild — no indexer changes are required by this design.

**Snippets.** `markdownToSnippet` (packages/note-processor/src/parse.ts:4-11) strips headings and takes the first two non-empty lines. An image-bearing line would leak raw `![alt](path)` syntax into previews and popovers.

**Upload paths.** The scaffold template's `upload.sh` (packages/create-infinity-notes/template/upload.sh) uploads `meta.json` and `find notes -name '*.md'` only. The `author-notes` skill in the `infinity-notes-skills` repo generates a similar `upload.sh` per book (gen-book.mjs). Neither uploads binaries. The planned remote content-management API (.ai/tasks/03_remote-content-management-api.md) is unimplemented and defines no asset routes.

**Config manifest.** The platform config manifest and drift guard (packages/worker/src/config.ts, config-drift.test.ts) only constrain bindings and vars. The asset route uses the existing `NOTES_BUCKET` binding and no new vars, so no manifest or wrangler.toml changes are needed.

**Where images come from.** The EPUB extraction skill (`infinity-notes-skills/skills/capture-epub`) converts chapter HTML to markdown with Turndown, which preserves `<img>` tags as `![alt](../images/...)` references but never extracts binaries from the EPUB zip. Curated concept/thread notes contain zero image references today; the dangling references live only in unpublished `notes/source/` chapters. The note-writing schema (`section-schema.json`) and emitters (`gen-book.mjs`) have no image fields. Books with math-formula images (Capital) and figures (The Square and the Tower) are the concrete beneficiaries once the pipeline can extract and reference images against this platform contract.

### Quartz v4 learnings

Quartz is a static-site generator: its `Assets` emitter globs all non-markdown content files and copies them verbatim into the output directory (`plugins/emitters/assets.ts`), where the web server serves them as plain files. That mechanism does not transfer — Infinity Notes has no static output; R2 plus the worker plays that role. The transferable policies:

1. **Verbatim assets.** No resizing, hashing, or optimization at build time. Authors optimize; the pipeline stays simple.
2. **Unified embed handling with forgiving resolution.** Obsidian-style `![[image.png]]` embeds support `|WxH` dimension syntax (`plugins/transformers/ofm.ts:147-149`) and one syntax covers images, video, and PDF by extension. Path resolution offers a "shortest path" mode that accepts bare filenames.
3. **Lazy loading as a config-level choice** applied at render time (`plugins/transformers/links.ts:150-152`).
4. **What we explicitly do not borrow:** filename slugification (Infinity Notes deliberately preserves real paths like `concepts/Feedback Loop` and URL-encodes at boundaries), OG-image/favicon generation (satori/sharp, different problem, not Workers-compatible), and build-time asset optimization.

## Findings

1. Image support is greenfield across the platform; no package handles images in any way.
2. The frontend needs only a renderer case plus a URL-rewriting helper — `bookId` and `API_BASE` are already available at the right seam, and `marked` already produces `image` tokens.
3. The worker needs one route and one raw-R2 accessor; existing helpers are text-only. No new bindings, vars, or drift-guard changes.
4. R2 keys are flat strings, so `..` segments cannot traverse anywhere; scoping reads under `r2Key(env, bookId, 'assets', ...)` constrains the route to the book's asset space by construction.
5. Snippet generation must strip image syntax or previews will show raw markdown.
6. Upload scripts (template and generated) must gain an asset loop with content types; R2 serves back the `Content-Type` set at upload.
7. The EPUB pipeline (separate repo) is the main future producer of images and needs a documented platform contract, not platform code changes.
8. Tailwind preflight + typography make image styling nearly zero-cost within all four rendering contexts.
9. The `FakeR2Bucket` test fixture is string-only and must be extended for binary objects before TDD on the worker route can proceed.

## Target Architecture

### Storage: source-owned assets per book

```
<R2_PREFIX>/
  _catalog.json
  <book-id>/
    meta.json            # source (author-owned)
    notes/**/*.md        # source (author-owned)
    assets/**            # source (author-owned) — NEW: images and future binary assets
    _previews.json       # derived (rebuild output)
    _search_index.json   # derived
    _notes/**.json       # derived
```

- `assets/` is a sibling of `notes/`, not inside it: rebuild listing stays cheap, the "`notes/` = markdown source" convention stays clean, and stale-cleanup ops procedures (which compare note paths) are unaffected.
- Assets are **source**, like notes: uploaded by authors/pipeline, never touched by rebuild, additive on upload (stale-asset cleanup follows the same manual procedure as stale notes).
- Nested paths are allowed (`assets/ch07/formula-002.png`); the platform imposes no naming scheme beyond R2 key validity. No slugification — consistent with note paths, URL-encoding happens at the HTTP boundary.
- Objects are uploaded with `Content-Type` metadata (`wrangler r2 object put --content-type ...`); the worker falls back to an extension map when metadata is absent.

### Worker: one read-only streaming route

```
GET /api/books/:bookId/assets/*
```

- Path decoding mirrors the note route: slice the pathname after `/assets/`, `decodeURIComponent`, then `key = r2Key(env, bookId, 'assets', assetPath)`. The `r2Key` scoping means the route can only ever read inside the book's `assets/` space.
- A new raw accessor in `storage/r2.ts` (alongside `readText`/`readJson`) returns the `R2ObjectBody` so the route can stream: `new Response(object.body, {headers})`. No buffering via `arrayBuffer()`.
- Headers: `Content-Type` from `object.httpMetadata?.contentType`, falling back to an extension map (`png, jpg/jpeg, gif, svg, webp, avif`), else `application/octet-stream`; `ETag` from the R2 object; `X-Content-Type-Options: nosniff` (SVG can carry script — nosniff plus the fact that assets are served from the API origin, not the app origin, bounds the risk); and the platform's standard cache headers (`public, max-age=3600, s-maxage=86400`) for consistency with every other read route.
- Misses return the platform's JSON 404 shape (`{error: {message: 'unknown asset'}}`).
- No auth, matching all other read routes. Asset **writes** stay out of the worker until the Task 03 content-management API lands; when it does, asset upload becomes a sibling of note upload under the same bearer-token model.

### Frontend: image token rendering with path rewriting

- `helpers/asset-url.ts` — a pure function `assetUrl(bookId, src)`:
  - `http(s)://` and `data:` sources pass through untouched.
  - Otherwise normalize the book-relative path: drop leading `./` and `../` segments, drop one leading `assets/` if present, then return `${API_BASE}/books/${encodeURIComponent(bookId)}/assets/<path>` with each path segment URL-encoded (segments encoded individually so `/` separators survive readably).
  - The forgiving normalization means `![x](assets/fig.png)`, `![x](fig.png)`, and editor-friendly `![x](../../assets/fig.png)` all resolve identically — the same philosophy as `resolveNotePath`'s basename fallback.
- `components/note-image.tsx` — `NoteImage` renders `<img src={assetUrl(bookId, src)} alt={alt} title={title} loading="lazy" />`. Lazy loading is the default (many notes stack in one viewport, unlike Quartz's opt-in).
- `note-markdown.tsx` — add `case 'image'` delegating to `NoteImage` with `options.bookId`. This covers block and inline positions since `tokenToElement` recurses through paragraph/list children.
- Styling: rely on preflight (`max-width: 100%; height: auto`) and typography margins; no bespoke CSS unless design polish demands it later.

### Note processor: snippet hygiene only

- `markdownToSnippet` replaces `![alt](src)` with the alt text (drops the reference entirely when alt is empty) before selecting snippet lines. Search indexing needs no change — alt text is part of the markdown body MiniSearch already indexes.
- No `images[]` metadata on `Note`/`NotePreview`. Markdown remains the single source of truth; hydrated JSON stays lean (YAGNI — a gallery/preview feature could add metadata later without breaking this contract).

### Authoring and upload

- **Syntax:** standard markdown `![alt](assets/<path>)`, documented in the scaffold README. Alt text is expected — it feeds snippets, search, and accessibility.
- **Scaffold template** (`create-infinity-notes`): gains `assets/.gitkeep` (the template's existing empty-directory convention, which also keeps the directory in the npm tarball), image-authoring guidance in the template README, and an asset loop in `upload.sh` uploading `assets/**` with a content-type map. The package `files` allowlist already ships `template/` wholesale; the release-files gate verifies nothing forbidden leaks.
- **Pipeline contract** (for `infinity-notes-skills`, out of scope for this repo): extract EPUB image binaries into `assets/`, rewrite emitted markdown references from `../images/<name>` to `assets/<name>`, and upload with content types. The platform imposes no further requirements. `.ai/knowledges/03_deployment_book_operations.md` gets an assets section when the feature ships.

### Non-goals (explicit)

- No image resizing/optimization/CDN-variant pipeline (Cloudflare Images can be bolted onto the route later without changing the authoring model).
- No Obsidian `![[image.png|WxH]]` embed syntax in v1 — deferred; the backlink tokenizer pattern makes it a small additive extension when authoring demand appears.
- No asset write API (waits for Task 03), no video/PDF embeds (the route serves any content type already; rendering support is future work), no og-image generation.

## Open Questions

1. **Cache TTL for assets** — Decided (2026-07-18): platform convention (1h browser / 1d edge); revisit with real usage data if assets prove immutable in practice.
2. **Conditional requests** — Decided (2026-07-18): v1 sets `ETag` only; honoring `If-None-Match` with 304 via R2's `onlyIf` is a deliberate fast follow if bandwidth warrants.
3. **Wikilink embeds** (`![[fig.png|400x300]]`) — Decided (2026-07-18): deferred; `NoteImage` accepts optional width/height props so the embed syntax is purely additive later. Quartz's regex (ofm.ts:147) is the reference.
4. **EPUB pipeline task** — Decided (2026-07-18): platform ships first; the `infinity-notes-skills` changes (binary extraction, path rewriting, upload) get their own task in that repo once this contract is merged.
