<!-- ABOUTME: Execution plan for the immediately deployable read-path performance work: baseline repairs, lazy covers, Tier-1 memo, HTTP caching, and the doc/22 index-aware read path. -->
<!-- ABOUTME: Derived from the 2026-08-30 execution-readiness audit of tasks/21-23; compaction (tasks/21 Phase A) and Tier-2 edge caching are explicitly out of scope. -->

# Task 24: Read-Path Quick Wins Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Cut reader-facing latency from ~11–13 s to ~1.5 s cold / near-zero warm using only changes that are safe to ship this week — no new mutable objects, no Cache API, no compaction.

**Architecture:** The Worker (Hono, on `infinity-notes-api.dev-726.workers.dev`) reads content from one R2 bucket (`carto-captures`, WNAM) by resolving an immutable-layer pointer per request. We (1) repair two baseline defects found in the 2026-08-30 audit, (2) add a 60 s in-isolate memo of the pointer view + merged catalog keyed by pointer etag, (3) turn `no-store` into etag-versioned browser caching for content and assets, and (4) teach the read path to use a `book_index` embedded in the pointer when present (fallback = today's walk), plus the activation fix without which the first index-bearing release would 409.

**Tech Stack:** TypeScript, Hono, Cloudflare Workers + R2, vitest (`FakeR2Bucket` in `packages/worker/src/test/fakes.ts`), React + Vite frontend, `node --test` for release-wave scripts. pnpm workspace.

**Status**: Executed (2026-08-31) — worker 623b02e5, Pages 308b5427; see 24_artifacts
**Created**: 2026-08-30
**Updated**: 2026-08-31
**Assigned**: Remy + Claude
**Priority**: High
**Estimated Effort**: ~2–3 days (Phase 1: ~1 h · Phase 2: ~1 h · Phases 3–4: ~1 day · Phase 5: ~1 day · Phases 6–7: ~0.5 day)
**Dependencies**: None. Out of scope by design: tasks/21 compaction (needs an R2 S3 token + a copy-based planner that does not exist yet), tasks/23 Tier-2 Cache API (does not work on workers.dev — see Decisions), localStorage snapshot (tasks/23 Q6 optional).
**References**: [tasks/21_perf_release-layer-compaction_strategy.md, tasks/22_perf_release-pointer-index_strategy.md, tasks/23_perf_read-path-caching_strategy.md, packages/worker/src/index.ts, packages/worker/src/releases.ts, packages/worker/src/release-records.ts, packages/worker/src/chat/context.ts, packages/frontend/src/api/client.ts, packages/frontend/src/api/cache.ts, packages/frontend/src/components/feed/feed-cover-row.tsx, packages/frontend/src/data/curation/published-catalog.json, .ai/knowledges/01_platform_architecture.md, .ai/knowledges/03_deployment_book_operations.md]

---

## Decisions this plan assumes (Remy must confirm before Phase 3 starts)

1. **Freshness SLO = 60 s** (tasks/23 Q1). The pointer memo TTL and `max-age` both use it. Worst-case reader staleness after an activation ≈ 2 min (memo + browser); publish-wave live verification polls past the window, so ops are unaffected.
2. **Asset caching step 1 now** (tasks/23 Q2): `public, max-age=3600, stale-while-revalidate=86400` + ETag revalidation. Tradeoff: a *revoked* asset can remain visible in a reader's browser up to 1 h after revocation (previously `private, no-store`). Bytes cannot diverge — they are hash-verified at publish.
3. **Fallback-when-absent index behavior** (tasks/22 Q4, house backward-compat rule): when the pointer has no `book_index` (the live 44-layer pointer, staging, bootstrap), reads use today's walk unchanged. The hard-require alternative would break production and pointer-less deployments.
4. **JSON routes become browser-cacheable** (`public, max-age=60, stale-while-revalidate=600` + strong ETag + 304s). Phases 1–2 (fixes, lazy covers) need no decisions and can start regardless.

## Context for the implementer (zero-context primer)

- **Read path today:** every request calls `resolveReleaseView` (`packages/worker/src/releases.ts:104`) → reads pointer object `infinity-notes/active-release.json` (currently **44 layers**, 9,020 bytes) → `prefixForBook` probes `<layer>/<bookId>/meta.json` newest-first (`releases.ts:120-129`) → content read. `mergedCatalog` (`releases.ts:147-162`) reads `_catalog.json` from base + all 44 layers sequentially. Bucket is in WNAM; each read ~230 ms from the SIN colo → measured 10.9–13 s TTFB.
- **Everything is deliberately `no-store`** today (`cacheHeaders`, `index.ts:23-25`; assets `private, no-store`, `index.ts:271`). Content only changes at release activation, which is a CAS write to the pointer — the pointer's R2 etag is therefore a perfect version token (already used as `pointer_before_etag` in the release lock).
- **Tests:** worker `pnpm --filter @infinity-notes/worker test` (vitest; in-memory `FakeR2Bucket` records every `get` in `bucket.getCalls` — use it to assert read counts). Frontend `pnpm --filter @infinity-notes/frontend test`. Whole repo: `pnpm verify` (builds + all suites; **currently RED** — Phase 1 fixes it).
- **Deploy:** production Worker is the **default** wrangler env — deploy with `--env=""` (see `.ai/knowledges/03_deployment_book_operations.md:149-152`). Staging is `--env staging` (pointer-less base-prefix mode — it proves fallback paths only). Frontend deploy is the documented manual Pages command (README.md:341-344).
- **Live checks:** `.env` (repo root, gitignored) provides `INFINITY_NOTES_RELEASE_TOKEN` for token-gated GETs (`/api/releases/lock`, `/api/releases/active`). Never print the token.
- **Known quirks you must respect:** Hono `cors()` (`index.ts:177-186`) echoes the request origin *before* `next()` and appends `Vary: Origin` after — so route code must NOT set `Vary` itself (it would duplicate). JSON 404s currently send no `Cache-Control` at all. `[env.staging]` and `[env.production]` both lack `ACTIVE_RELEASE_POINTER_KEY` — always deploy prod with `--env=""`.

## Measured baseline (2026-08-30, for the before/after matrix)

| Request | TTFB (live) | R2 reads |
|---|---|---|
| `/api/health` | 1.26 s | 0 |
| `/api/books` | 12.6 s (48,545 B, 145 books) | 46 |
| `/api/books/:id/previews` (old-layer book) | 13.8 s | ~45 |
| `/api/books/:id/note/Welcome` | 13.3 s | ~46 |
| unknown book 404 | 13.7 s | 46 |
| pointer | 9,020 B, 44 layers, lock `state: released` | — |

Store before/after evidence in `.ai/tasks/24_artifacts/` (created in Phase 7).

## Success criteria

- [x] `pnpm verify` green (including the catalog-pin test that is red today)
- [x] `/api/releases/status` reports the real lock (`state: "released"`, real `release_id`) instead of `unknown` (gate B evidence)
- [x] Homepage cover `<img>`s carry `loading="lazy"` + explicit `width`/`height` (gate C bundle evidence)
- [ ] (pending KR-vantage measurement; vitest 0-reads half verified) Warm `GET /api/books` (second hit, same isolate) performs **0 pointer/catalog R2 reads** (vitest `getCalls` assertion) and < 1.5 s TTFB live from KR
- [ ] (pending KR-vantage measurement; 304 mechanics verified via curl — books/previews/note/asset 304s in 24_artifacts) Repeat browser visit within 60 s serves catalog/previews/notes from cache or 304 (no full body); covers revalidate as 304 instead of re-downloading ~188 KB
- [x] With a 44-layer fixture pointer carrying `book_index`: `prefixForBook` performs 0 probe reads; absent/partial index falls back to the walk; newest-layer `_merged_catalog.json` served byte-identically to the walk merge (vitest)
- [x] `/api/releases/activate` accepts a pointer whose `book_index` changed (previously 409) and refuses an index referencing a prefix outside `layers`/`base_prefix` (vitest)
- [x] (amended — proven by vitest pointer-less fixtures, not a separate staging deploy; see execution note) Staging deploy proves fallback (pointer-less) behavior unchanged; production behavior byte-identical until the header change deploys
- [x] tasks/21-23 docs amended with the audit corrections; knowledge docs updated; `pnpm verify` green at close

## Execution note (2026-08-31)

Executed on branch `perf/read-path-quick-wins`: 8726b45 (plan), 9a7ca43 + ba312a8 (Phase 1 readActiveLock fix), 88d9311 (lazy covers), 2e99606 + 3ba5a01 (Tier-1 memo), 3c8b74b + ce13b26 + e1cfdbe (HTTP caching), 78b6b5a + caab4d0 + 63fb58a (book_index read path + activation evolution), 7826d97 (frontend client), plus gate-evidence commits (aa5f615, b7f8bbc, cdcd7ce, 29895c9). Two production Worker versions (9a70fabb, then 623b02e5) and Pages production deployment 308b5427 shipped; live evidence in `.ai/tasks/24_artifacts/gate-live-evidence.txt` (captured from an SJC vantage — the KR-vantage latency and browser repeat-visit rows above remain open). Runbook deviation: no separate `--env staging` deploy was made at any gate — the house procedure deploys the top-level Worker with `--env=""` only (see `.ai/knowledges/03_deployment_book_operations.md`), and the pointer-less fallback contract was proven by vitest pointer-less-env fixtures instead of a staging environment.

---

## Implementation Plan

### Phase 0: Working mode

- [ ] Confirm the four decisions above with Remy. Default working mode: current working tree on a branch, per-task commits (`[worker]`/`[frontend]`/`[docs]` prefixes, house style). Phases 1–2 may proceed while decisions are pending.

### Phase 1: Baseline repairs (unblocks everything)

**Task 1: Fix the red verify — repin the published catalog**

- **Files:** Modify `packages/frontend/src/data/curation/published-catalog.json` (the `catalog_ids` array); Test `packages/frontend/src/data/book-enrichment.test.ts:699` (already failing — the RED step is done for you).
- Symptom: `PUBLISHED_CATALOG_IDS` (sourced from that JSON via `book-enrichment.ts:60`) is missing `"the-social-contract"`, which went live today; the test's expected list (test file line 150) already contains it. Side effect worth knowing: the homepage feed filter uses this set, so the new book is currently invisible in the UI.
- [ ] Run `pnpm --filter @infinity-notes/frontend test` → confirm the only failure is `book-enrichment.test.ts:699` with `+ "the-social-contract"` in the diff
- [ ] Add `"the-social-contract"` to `catalog_ids` in sorted position (between `"the-sages"` and `"the-soros-lectures"` — the test compares arrays order-sensitively)
- [ ] Re-run → all frontend tests pass
- [ ] Commit: `[frontend] repin published catalog with the-social-contract`

**Task 2: Fix `readActiveLock` reading the pointer instead of the lock**

- **Files:** Modify `packages/worker/src/release-records.ts:70-78` (add lock-key derivation; fix read), `packages/worker/src/index.ts:70-75` (delete local `releaseLockKey`, import from `./release-records`), Test `packages/worker/src/release-hardening.test.ts`.
- Bug (audit finding): `readActiveLock` reads `env.ACTIVE_RELEASE_POINTER_KEY` — the *pointer* — so `/api/releases/status` always reports `state: "unknown"` / `release_id: null`, `holder_has_immutable_closure` is always false, and the legacy rebuild gate (`index.ts:684` `state === 'held'`) can never pass. `GET /api/releases/lock` (index.ts:415) is unaffected (it uses the right key).
- [ ] RED — in `release-hardening.test.ts`, extend the existing status test: seed `FakeR2Bucket` with a valid **released** lock at `<RELEASES_ROOT>/_private/active-release.lock.json` (copy the lock JSON shape from the activate tests in `index.test.ts:572+`; `releaseEnv` already points `ACTIVE_RELEASE_POINTER_KEY` at the lock key in this file, so also set a pointer object separately) → expect `status.lock` to equal `{state: 'released', release_id: <id>, plan_sha256: <sha>}` and `holder_has_immutable_closure: true` when the `release/closure` record exists
- [ ] Run `pnpm --filter @infinity-notes/worker test` → new test fails (status shows `unknown`)
- [ ] GREEN — move `releaseLockKey` from `index.ts` into `release-records.ts` (export it; import in `index.ts`), and make `readActiveLock` read the lock key:
```ts
export const readActiveLock = async (env: Env): Promise<{state?: string; release_id?: string; plan_sha256?: string} | null> => {
  const lockKey = releaseLockKey(env)
  if (!lockKey) return null
  const raw = await readJson<unknown>(env.NOTES_BUCKET, lockKey)
  if (!raw || typeof raw !== 'object') return null
  return raw as {state?: string; release_id?: string; plan_sha256?: string}
}
```
- [ ] Re-run the worker suite → green (the existing empty-bucket status test still passes: no lock file → `lock: null`)
- [ ] Commit: `[worker] read the active lock, not the pointer, in release status`

### Phase 2: Frontend quick win — lazy covers

**Task 3: Lazy-load and dimension cover images**

- **Files:** Modify `packages/frontend/src/components/feed/feed-cover-row.tsx:51-56`; Test `packages/frontend/src/components/feed/feed-cover-row.test.tsx`.
- The homepage renders ~112 eager cover `<img>`s (hero + 10 cluster rows); each currently downloads on paint. The wrapper div has explicit size but the `<img>` does not (CLS + decode cost). Follow the existing pattern in `note-image.tsx:30`.
- [ ] RED — add assertions: rendered cover `img` has `loading="lazy"`, and `width`/`height` attributes equal to the component's `width`/`height` props
- [ ] Run `pnpm --filter @infinity-notes/frontend test` → fails
- [ ] GREEN:
```tsx
<img
  className="feed-cover-image"
  src={assetUrl(book.id, book.coverImage!)}
  alt={`Cover of ${book.title}`}
  loading="lazy"
  width={width}
  height={height}
  onError={() => setCoverFailed(true)}
/>
```
- [ ] Re-run → green. Commit: `[frontend] lazy-load feed covers with explicit dimensions`

### Phase 3: Worker Tier-1 memo (Decision 1)

**Task 4: Pointer-view + merged-catalog memo, 60 s TTL, `clearRuntimeCaches()`**

- **Files:** Modify `packages/worker/src/releases.ts` (memo + `clearRuntimeCaches`), `packages/worker/src/index.ts:487,674,701` (call both clear functions after rebuild/activate); Test `packages/worker/src/releases.test.ts`.
- [ ] RED — in `releases.test.ts` (uses `vi.useFakeTimers()` + `vi.setSystemTime` to control `Date.now`; count reads with `bucket.getCalls.filter((k) => k === 'infinity-notes/active-release.json').length`):
  - second `resolveReleaseView` within TTL performs **0 additional pointer reads**; after `vi.setSystemTime(Date.now() + 61_000)` it re-reads
  - second `mergedCatalog` with unchanged pointer etag performs 0 catalog reads; after pointer object is overwritten (new etag) it re-walks
  - `clearRuntimeCaches()` empties both memos (next call re-reads)
  - pointer-less env (no `ACTIVE_RELEASE_POINTER_KEY`) still returns the base-prefix view and never memoizes
- [ ] Run → fails (no memo exists)
- [ ] GREEN — in `releases.ts`:
```ts
const RUNTIME_MEMO_TTL_MS = 60_000

interface PointerMemo { etag: string; view: ReleaseView; at: number }
let pointerMemo: PointerMemo | undefined
let catalogMemo: { etag: string; catalog: CatalogRecord; at: number } | undefined

export const clearRuntimeCaches = (): void => {
  pointerMemo = undefined
  catalogMemo = undefined
}
```
Restructure `resolveReleaseView` around an internal `activeView(env)` that (a) returns a fresh memo hit when `Date.now() - at < RUNTIME_MEMO_TTL_MS`, (b) otherwise fetches the pointer with `getObject`-style access (need `object.etag`, so use `env.NOTES_BUCKET.get(key)` like `activeRelease` does at `index.ts:128`), parses, and re-memoizes. `mergedCatalog` calls `activeView`, returns `catalogMemo` when its `etag` matches and it is fresh, else walks and memoizes `{etag, catalog, at: Date.now()}`. Public signatures (`resolveReleaseView`, `mergedCatalog`, `prefixForBook`, route handlers) stay unchanged.
- [ ] Update the three mutation sites in `index.ts` to `clearContextCache(); clearRuntimeCaches()`
- [ ] Re-run worker suite → green. Commit: `[worker] memoize pointer view and merged catalog for 60s`

### Phase 4: HTTP caching for content and assets (Decisions 1, 2)

**Task 5: ETag + Cache-Control + 304 on JSON content routes**

- **Files:** Modify `packages/worker/src/index.ts` (`cacheHeaders` replacement + routes at 195-254); Test `packages/worker/src/index.test.ts` (+ `assets.test.ts` untouched here).
- [ ] RED — tests per route (`/api/books`, `previews`, `concepts`, `note/*`) with a pointer-bearing env:
  - 200 responses carry `Cache-Control: public, max-age=60, stale-while-revalidate=600` and an `ETag` equal to the pointer's R2 etag (quoted form)
  - request with `If-None-Match` matching that ETag → `304`, empty body, same `Cache-Control`/`ETag`
  - JSON 404s (unknown book/note) now carry `Cache-Control: no-store` (today they carry nothing)
  - pointer-less env (staging shape) keeps `no-store` on 200s — fallback semantics unchanged
- [ ] GREEN — replace `cacheHeaders` with:
```ts
const noStoreHeaders = {'Cache-Control': 'no-store'}
const jsonCacheHeaders = (etag: string | null): Record<string, string> =>
  etag
    ? {'Cache-Control': 'public, max-age=60, stale-while-revalidate=600', ETag: etag}
    : noStoreHeaders

const notModified = (c: Context, etag: string | null): Response | null =>
  etag && c.req.header('if-none-match') === etag
    ? new Response(null, {status: 304, headers: jsonCacheHeaders(etag)})
    : null
```
Thread the pointer etag out of the memo (expose it from `releases.ts`, e.g. `resolveReleaseView` gains an exported companion `activePointerEtag(env)` reading the same memo). Do **not** set `Vary` in route code — `cors()` already appends `Vary: Origin` after `next()`; adding it here would duplicate the header. Apply `noStoreHeaders` to the 404 branches.
- [ ] Re-run; fix any existing header assertions that pinned `no-store` on 200s **only in pointer-bearing fixtures** (e.g. around `index.test.ts:324-328`) — pointer-less assertions must keep passing untouched
- [ ] Commit: `[worker] version JSON content caching on the pointer etag`

**Task 6: Asset route — cacheable, streamed, 304, no per-request hashing**

- **Files:** Modify `packages/worker/src/index.ts:271-273,322-357`; Test `packages/worker/src/assets.test.ts`.
- [ ] RED — new/updated tests: 200 carries `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` (keep `Content-Type`, `ETag`, `X-Content-Type-Options`); matching `If-None-Match` → 304 empty body; body served from `object.body` (streamed — the fake's `body` is a `Response`, so assertions on `await res.text()` still work); asset 404 keeps `no-store` (replace `assetHeaders` value). Update the revocation test (`assets.test.ts:202-213`): removing the asset from the manifest still yields 404 on the next server fetch; add a comment recording the accepted ≤1 h browser-cache window (Decision 2).
- [ ] GREEN — in the route, delete `const bytes = await object.arrayBuffer()` and the `sha256(bytes) !== approved.sha256` check (bytes are hash-verified at publish via the plan inventory; the manifest read remains the approval gate), then:
```ts
const headers = {
  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
  'Content-Type': approved.mime,
  ETag: object.httpEtag,
  'X-Content-Type-Options': 'nosniff',
}
if (c.req.header('if-none-match') === object.httpEtag) {
  return new Response(null, {status: 304, headers})
}
return new Response(object.body, {headers})
```
- [ ] Commit: `[worker] serve assets streamable and cacheable with 304 revalidation`

**Deploy Gate A (after Tasks 4–6):**

- [ ] `pnpm --filter @infinity-notes/worker test` and `pnpm verify` green
- [ ] Staging: `pnpm --filter @infinity-notes/worker exec wrangler deploy --env staging` → confirm fallback behavior (catalog/previews still served, `no-store` on JSON), asset 304 via `curl -sI -H 'If-None-Match: <etag>' <staging>/api/books/<id>/assets/<cover>`
- [ ] Production: `pnpm --filter @infinity-notes/worker exec wrangler deploy --dry-run --env=""` then `wrangler deploy --env=""` (knowledge 03:149-152)
- [ ] Live spot-check: `curl -s -o /dev/null -w '%{time_starttransfer}'` on `/api/books` twice from a warm vantage; capture response headers (ETag/Cache-Control) into `.ai/tasks/24_artifacts/`

### Phase 5: Index-aware read path + activation fix (Decision 3; makes tasks/22 executable)

**Task 7: Read path — `book_index` in the pointer, `_merged_catalog.json` on the newest layer**

- **Files:** Modify `packages/worker/src/releases.ts`; Test `packages/worker/src/releases.test.ts`.
- [ ] RED — tests:
  - pointer fixture (44-layer-shaped, 2 layers suffice) carrying `book_index: {<bookId>: <layer-2-prefix>}`: `prefixForBook` returns that prefix with **0** `meta.json` probes (`getCalls` assertion)
  - absent or partial index (book id missing): falls back to the newest-first walk, byte-identical result
  - malformed index (value not a base/layer prefix, or non-string values): `bookIndex` is dropped (reads fall back to the walk — the pointer still parses; resilience beats fail-closed for reads)
  - newest layer has `_merged_catalog.json` of shape `{books: BookMeta[]}`: `mergedCatalog` returns `{books: [...]}` from that single read (0 per-prefix catalog reads); missing artifact → walk; invalid shape → throws `'active release catalog is invalid'` (mirrors `catalogAtPrefix`)
  - unknown top-level fields on the pointer are tolerated (pin the compatibility guarantee tasks/22 relies on — currently unpinned)
- [ ] GREEN — `ReleaseView` gains `bookIndex?: Map<string, string>`; `parsePointer` extracts `book_index` when it is an object of book-id-grammar keys → prefix values that equal `basePrefix` or a layer prefix (anything else → leave `bookIndex` undefined); `prefixForBook` consults `view.bookIndex?.get(bookId)` before walking; `mergedCatalog` tries the newest layer's `_merged_catalog.json` first, falling back to the walk. `withR2Prefix`/route signatures unchanged.
- [ ] Commit: `[worker] resolve book routing from the pointer book index when present`

**Task 8: Activation — permit index evolution, reject inconsistent indexes**

- **Files:** Modify `packages/worker/src/index.ts:643-676`; Test `packages/worker/src/index.test.ts`.
- Why: `expectedPreviousPointer` (index.ts:655-657) spreads the **incoming** pointer before comparing hashes, so any change to `book_index` between plan-time and activation → 409 `"release lock is not held by this exact plan"`. Without this fix the first index-bearing release cannot activate (audit blocker B-1 against tasks/22).
- [ ] RED — tests (extend the activate suite at `index.test.ts:572+`): activation succeeds when the new pointer appends a layer **and** updates `book_index` (hash binding still covers `base_prefix` + layers); activation returns 400 when `book_index` references a prefix that is neither `base_prefix` nor a layer of the new pointer.
- [ ] GREEN — project out the evolving field and validate consistency:
```ts
const {book_index: _evolving, ...stable} = pointer as Record<string, unknown>
const expectedPreviousPointer = pointer && typeof pointer === 'object'
  ? {...stable, layers: (pointer as {layers: unknown[]}).layers.slice(0, -1)}
  : null
// after the existing 400-shape check, before the 409 check:
const indexValues = Object.values((pointer as {book_index?: Record<string, unknown>}).book_index ?? {})
const allowed = new Set([view.basePrefix, ...view.layers.map((l) => l.prefix)])
if (indexValues.some((v) => typeof v !== 'string' || !allowed.has(v))) {
  return c.json({error: {message: 'release pointer book index is inconsistent with layers'}}, 400)
}
```
- [ ] Run worker suite + `pnpm test:book-rewrite` + `pnpm test:release-ops` (hash-binding contracts must stay green — the lock's `pointer_before_sha256` continues to bind the plan-time pointer; only the projection changed)
- [ ] Commit: `[worker] let activation evolve the pointer book index within layer bounds`

**Deploy Gate B (after Tasks 7–8):** staging (proves pointer-less fallback again) → production. Behavior is inert in production until a pointer carrying `book_index` exists (none does today — verified). Run the latency spot-check once more; record in artifacts.

### Phase 6: Frontend client — stop fighting the browser

**Task 9: Remove `no-store` and the `?catalog=2` buster**

- **Files:** Modify `packages/frontend/src/api/client.ts:3-27`; Test `packages/frontend/src/api/client.test.ts`.
- [ ] RED — update the assertions that currently pin `fetch` being called with `{cache: 'no-store'}` (client.test.ts:22 and siblings) to expect default cache mode and the buster-free URL `/api/books`
- [ ] GREEN — `fetchReleaseContent` becomes a plain `fetch(url)`; drop `?catalog=2` from `fetchBooks` (server headers from Task 5 now govern freshness). Leave `getCachedBookMeta` alone: after 304s it costs one conditional request; the structural title fix (tasks/23 Q6) is deliberately deferred.
- [ ] Re-run frontend suite → green. Commit: `[frontend] let the browser cache release content`

**Deploy Gate C:** build + Pages deploy per README.md:341-344 (`pnpm --filter @infinity-notes/frontend exec vite build` then `wrangler pages deploy dist --project-name infinity-notes --branch production`; run `wrangler pages project list` first to confirm the project name against the `infinity-notes-96c.pages.dev` origin in ALLOWED_ORIGINS).

### Phase 7: Verification, evidence, docs

- [ ] Run the full live matrix (table above) from KR; save `curl -w` timings + headers to `.ai/tasks/24_artifacts/` alongside a routing/catalog diff (`GET /api/books` and one old-layer book's `note/Welcome` before vs after — byte-identical expected)
- [ ] Amend the strategy docs with audit corrections so they stay truthful: tasks/21 (Phase A needs a copy-based planner, not a relaxation; lock checks via `/api/releases/lock`; pointer is ~9 KB not ~50 KB), tasks/22 (activate-projection fix — now landed as Task 8; 404-cost row caveat), tasks/23 (Tier 2 blocked on workers.dev — custom domain is a prerequisite, not polish; CORS-strip requirement if Tier 2 is ever built; pointer size)
- [ ] Update `.ai/knowledges/01_platform_architecture.md` (read flow: memo, etag-versioned caching, `book_index` fast path) and `.ai/knowledges/03_deployment_book_operations.md` (new cache-header contract, `/api/releases/status` now trustworthy)
- [ ] Final `pnpm verify` green; close out with a completion note (house pattern: `24_completion_…`)

## Risks and mitigation

- **Stale reads post-activation**: bounded at ~2 min worst case (Decision 1); publish-wave live verification polls past it. Emergency purge = rewrite the pointer (etag rotates, all keys/headers invalidate) — no new tooling.
- **First-hit-per-isolate still slow** (cold memo): unaffected — this plan removes *repeat* cost; the structural fix is tasks/21+22's index-bearing release.
- **304 correctness**: strict `If-None-Match` equality against the exact ETag we emitted (browsers echo it verbatim); 304s carry the same cache headers so the window keeps rolling.
- **Worker test drift**: pointer-bearing fixtures that pinned `no-store` change meaning only where a pointer exists — pointer-less assertions must remain untouched (explicitly checked in Task 5).
- **Rollback**: redeploy the previous Worker (`wrangler deployments list` → previous version); frontend rollback = redeploy previous Pages build. No data migrations anywhere in this plan.
