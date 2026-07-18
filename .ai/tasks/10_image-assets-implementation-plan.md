# ABOUTME: TDD implementation plan for per-book image assets — R2 storage, worker asset route, frontend rendering
# ABOUTME: Phased across note-processor, worker, frontend, and create-infinity-notes with per-phase failing tests

# Task 10: Image Assets Implementation Plan

**Status**: Completed
**Created**: 2026-07-18
**Updated**: 2026-07-18
**Assigned**: Claude + Remy
**Priority**: High
**Estimated Effort**: ~1 day
**Dependencies**: None (Task 03 remote content-management API is unimplemented and not required)
**References**: [analyses/07_image-assets-architecture.md, rules/02_tdd_practices.md, knowledges/01_platform_architecture.md, knowledges/03_deployment_book_operations.md, tasks/07_completion_katex-math-rendering.md, packages/worker/src/index.ts, packages/worker/src/storage/r2.ts, packages/worker/src/test/fakes.ts, packages/note-processor/src/parse.ts, packages/frontend/src/components/note-markdown.tsx, packages/frontend/src/api/client.ts, packages/create-infinity-notes/template/upload.sh]

---

## Objective

Implement the image assets architecture from `analyses/07_image-assets-architecture.md`: authors put images in a per-book `assets/` directory, `upload.sh` ships them to `<R2_PREFIX>/<bookId>/assets/**`, the worker serves them via `GET /api/books/:bookId/assets/*`, and the frontend renders `![alt](assets/...)` markdown as `<img>` tags with book-relative paths rewritten to that route. Snippets stop leaking raw image syntax.

## Success Criteria

- [x] A note containing `![A diagram](assets/fig.png)` renders an `<img>` with `src=${API_BASE}/books/<bookId>/assets/fig.png`, the alt text, and `loading="lazy"` in all four NoteMarkdown contexts
- [x] External (`http(s)://`, `data:`) image sources render untouched
- [x] The worker streams R2 asset objects with correct `Content-Type` (upload metadata first, extension fallback), `ETag`, `X-Content-Type-Options: nosniff`, and the platform cache headers; misses return the standard JSON 404
- [x] Snippets and search previews show alt text, never raw `![...](...)` syntax
- [x] Scaffolded books include `assets/` and an `upload.sh` that uploads assets with content types
- [x] `pnpm verify` passes; no existing test modified except where behavior intentionally changed

## Approach

Strict outside-in TDD per package, ordered by dependency: note-processor (pure logic) → worker (serving) → frontend (rendering) → create-infinity-notes (authoring/upload) → docs + end-to-end smoke. Each phase starts with a failing test, adds the minimal implementation, and ends with that package's suite green. The KaTeX task (tasks/07) is the shape to follow for the frontend phase.

Per Remy's direction (2026-07-18), work happens directly in the current working tree — no branch, no worktree, and no commits until the feature is fully complete and verified. Note metadata (`Note`/`NotePreview` types), the indexer, config manifest, and wrangler.toml are intentionally untouched.

## Implementation Plan

### Phase 0: Working mode

- [x] Directed by Remy (2026-07-18): implement in the current working tree; no branch, worktree, or commits until full completion

### Phase 1: note-processor — snippet strips image syntax

- [x] RED — in `packages/note-processor/src/index.test.ts`: `markdownToSnippet` replaces `![Value circulation](assets/fig.png)` with `Value circulation`; drops zero-alt images (`![](assets/fig.png)`) entirely, including the line if nothing else remains; `parseNote` default snippet inherits the behavior
- [x] GREEN — image-reference replacement in `markdownToSnippet` (`packages/note-processor/src/parse.ts`) before line selection
- [x] Suite green: `pnpm --filter @infinity-notes/note-processor test`; rebuild dist (`pnpm --filter @infinity-notes/note-processor build`) so the worker consumes the change

### Phase 2: worker — asset streaming route

- [x] Extend test fakes additively (`packages/worker/src/test/fakes.ts`): `put(key, value, options?)` records `options.httpMetadata` in a parallel map (keep `objects: Map<string, string>` untouched — existing tests read it directly); `FakeR2Object` gains `body` (the stored string — `new Response(string)` is valid), `httpMetadata`, and a deterministic `etag`. All 38 existing worker tests stay green before proceeding
- [x] RED — asset route tests (new `packages/worker/src/assets.test.ts` or extend `index.test.ts`, using the existing `app.request(url, init, env)` + `FakeR2Bucket` pattern):
  - [x] serves object body with `Content-Type` from upload metadata
  - [x] falls back to extension map (`png`, `jpg`/`jpeg`, `gif`, `svg`, `webp`, `avif`) when metadata absent; `application/octet-stream` for unknown extensions
  - [x] resolves nested and URL-encoded paths (`assets/ch07/fig%202.png` → key `books/<id>/assets/ch07/fig 2.png`)
  - [x] returns `{error: {message: 'unknown asset'}}` 404 for missing keys
  - [x] sets platform cache headers, `ETag`, and `X-Content-Type-Options: nosniff`
  - [x] `assets/../meta.json` yields 404 (flat R2 keys — documents the traversal-safety property)
  - [x] respects `R2_PREFIX` isolation (mirror the existing prefix test in `index.test.ts`)
- [x] GREEN — `getObject` raw accessor in `packages/worker/src/storage/r2.ts` (returns the R2 object or null, body unconsumed); `GET /api/books/:bookId/assets/*` route in `packages/worker/src/index.ts` following the `note/*` path-decode pattern, streaming `object.body`
- [x] Suite green: `pnpm --filter @infinity-notes/worker test` (includes config-drift — unchanged wrangler.toml must still pass)

### Phase 3: frontend — image token rendering

- [x] RED — `packages/frontend/src/helpers/asset-url.test.ts` for pure `assetUrl(bookId, src)`:
  - [x] `http://`, `https://`, `data:` pass through unchanged
  - [x] `assets/fig.png`, `fig.png`, `./fig.png`, and `../../assets/fig.png` all → `${API_BASE}/books/<bookId>/assets/fig.png`
  - [x] segments URL-encoded individually (`ch07/fig 2.png` → `ch07/fig%202.png`); bookId encoded
- [x] GREEN — `packages/frontend/src/helpers/asset-url.ts` using `API_BASE` from `api/client.ts`
- [x] RED — `packages/frontend/src/components/note-image.test.tsx`: renders `<img>` with rewritten src, alt text, `loading="lazy"`; external src passthrough; optional width/height props flow to attributes (additive hedge for future `![[...|WxH]]` embeds)
- [x] GREEN — `packages/frontend/src/components/note-image.tsx`
- [x] RED — `packages/frontend/src/components/note-markdown.test.tsx`: `![A diagram](assets/fig.png)` produces the `<img>`; an image inline within a paragraph renders; images coexist with backlinks and math in one note (KaTeX-precedent coexistence test)
- [x] GREEN — `case 'image'` in `tokenToElement` (`note-markdown.tsx`) delegating to `NoteImage` with `options.bookId`
- [x] RED — `packages/frontend/src/helpers/markdown.test.ts`: `markdownToTokens` emits an `image` token for standard syntax (guards against future marked-extension regressions)
- [x] Suite green: `pnpm --filter @infinity-notes/frontend test`; no styles.css changes expected (Tailwind preflight handles sizing) — add prose overrides only if the smoke test shows a need

### Phase 4: create-infinity-notes — template assets and upload

- [x] RED — extend `packages/create-infinity-notes/src/integration.test.ts`: scaffolded output contains `assets/.gitkeep`; generated `upload.sh` uploads `assets/**` with a content-type mapping; existing no-leftover-placeholder assertion still passes
- [x] GREEN — `template/assets/.gitkeep`; asset-upload loop in `template/upload.sh` (portable bash: `case`-based extension→content-type map, no GNU-only constructs — macOS ships bash 3.2); image-authoring guidance (`![alt](assets/<path>)`) in `template/README.md`
- [x] Suite green: `pnpm --filter create-infinity-notes test`; release gate: `pnpm test:release-files` (template dir is already allowlisted — verify `.gitkeep` ships in the tarball)

### Phase 5: docs, verification, smoke

- [x] Update `knowledges/01_platform_architecture.md`: R2 layout gains `assets/**` (source-owned), route inventory gains the asset route
- [x] Update `knowledges/03_deployment_book_operations.md`: asset upload step, post-deploy verification (fetch one asset), stale-asset cleanup note
- [x] Full gate: `pnpm verify`
- [x] Manual smoke (real stack, no mocks): `wrangler dev` with local R2 + seeded test image + `vite dev`; confirmed the image renders at desktop column width and 390px mobile width, and a missing asset returns the JSON 404. Screenshots in `.ai/image-assets-smoke-desktop.png` and `.ai/image-assets-smoke-mobile.png`
- [x] Mark `analyses/07_image-assets-architecture.md` status Final; record outcomes in Notes below
- [x] Present the completed, verified work to Remy for the end-of-feature commit (committed in six grouped commits after his go-ahead, then deployed and verified on Cloudflare)

## Acceptance Criteria

- [x] All phases' tests written first and observed failing before implementation (two deliberate guard tests passed at introduction: the marked tokenizer pin and the traversal-safety check — both document invariants rather than drive new code)
- [x] `pnpm verify` passes end-to-end (builds, all 4 package suites, release-files gate)
- [x] Existing tests untouched except intentional behavior changes (snippet generation)
- [x] Knowledge docs updated in the same tree
- [x] Smoke test evidence captured (screenshots + curl of asset route headers)

## Testing Strategy

Unit-first per package with the repo's established patterns: pure vitest for note-processor and `assetUrl`; Hono `app.request` + extended `FakeR2Bucket` for the worker route (string stand-ins for binary bodies — content fidelity is R2's job, header/routing behavior is ours); RTL + jsdom for components following the KaTeX suites; filesystem integration test against the real template for the scaffold. The Phase 5 smoke run covers the real-binary path (`wrangler dev` local R2 → browser `<img>`) that fakes cannot, per the no-mocks-in-E2E rule.

## Risks & Mitigation

- **FakeR2Bucket extension ripples into existing tests** — extension is strictly additive (parallel metadata map; `objects` map type unchanged); run the worker suite before writing the first route test.
- **Encoding mismatch between `assetUrl` and the worker's `decodeURIComponent`** — covered from both ends: helper tests assert per-segment encoding, route tests assert decoded-key lookup, and the smoke test exercises the full loop with a space-containing filename.
- **marked token-shape drift** (image tokens nested in paragraph/text tokens) — the tokenizer test in Phase 3 pins the shape; the paragraph-inline rendering test catches recursion gaps.
- **SVG script execution** — `nosniff` header + assets served from the API origin, not the app origin; noted in the architecture doc's route design.
- **upload.sh portability** — POSIX-safe constructs only; integration test greps the generated script.
- **Snippet change alters existing previews** — behavior change is intentional and only affects image-bearing lines; note-processor tests document the new contract.

## Notes

- Decisions (2026-07-18, Remy): asset cache TTL uses the platform convention; `If-None-Match`/304 handling deferred as a fast follow; wikilink `![[...]]` embeds deferred with `NoteImage` accepting optional width/height as the additive hedge; the EPUB pipeline follow-up task is created in `infinity-notes-skills` after this merges; all work happens in the current tree with commits only at full completion.
- Verification record (2026-07-18): all four package suites green — note-processor 17, worker 46, frontend 93, create-infinity-notes 18; `pnpm verify` passes end-to-end. Real-stack smoke against `wrangler dev` local R2: rebuild produced the alt-text snippet, the asset route returned `Content-Type: image/png`, the platform cache headers, a real MD5 `ETag`, and `nosniff`; the fetched PNG was byte-identical to the upload; a missing asset returned the JSON 404; the note rendered the image in the desktop column and at 390px mobile width with no overflow. Local dev R2 state was restored afterwards (smoke objects deleted, catalog rebuilt for the pre-existing book).
- Cloudflare verification record (2026-07-18): worker version `596bd1a0` uploaded via `wrangler versions upload` and verified on its preview URL against production R2 (correct content type, cache headers, etag, nosniff, byte-identical PNG, JSON 404), then promoted to 100% with `wrangler versions deploy`; existing read routes confirmed healthy before and after. Frontend built with the production API URL, verified on a Pages preview branch via a transient `image-assets-smoke` book (rendered screenshot: `.ai/image-assets-smoke-deployed.png`), then deployed to the Pages `production` branch; ohmybeliefs.com confirmed healthy on the new build. All smoke objects deleted afterwards, the catalog rebuilt back to the original 12 books, and the inert test asset removed; smoke routes verified 404.
- Non-goals (per the architecture doc): image optimization, `![[wikilink]]` embeds, asset write API, video/PDF rendering, EPUB pipeline changes. The `infinity-notes-skills` repo needs its own follow-up task (extract EPUB binaries to `assets/`, rewrite `../images/<name>` → `assets/<name>`, upload with content types) once this lands.
- No wrangler.toml, config manifest, indexer, or `Note`/`NotePreview` type changes anywhere in this plan — if implementation discovers a need for one, stop and revisit the architecture doc with Remy first.
