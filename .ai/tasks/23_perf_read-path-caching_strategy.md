<!-- ABOUTME: Strategy for enabling caching at every tier of the read path: Worker isolate, Cloudflare edge, and browser. -->
<!-- ABOUTME: Replaces blanket no-store with pointer-etag-versioned caching so warm reads cost zero R2 round trips. -->

# Read-path caching strategy

**Status**: Draft — Tier 1 + Tier 3 + asset step 1 deployed (see amendments below)
**Created**: 2026-08-30
**Updated**: 2026-08-31
**Assigned**: Remy + Claude
**Priority**: High
**Estimated Effort**: 2–3 days (Worker middleware + frontend client + tests + staged rollout)
**Dependencies**: Standalone-valuable; multiplies with tasks/21 and tasks/22. Uses the pointer etag as the version token (introduced structurally in tasks/22)
**References**: [tasks/21_perf_release-layer-compaction_strategy.md, tasks/22_perf_release-pointer-index_strategy.md, packages/worker/src/index.ts, packages/worker/src/releases.ts, packages/worker/src/chat/context.ts, packages/frontend/src/api/client.ts, packages/frontend/src/api/cache.ts, packages/frontend/src/helpers/asset-url.ts, packages/frontend/src/components/feed/feed-cover-row.tsx, https://developers.cloudflare.com/workers/reference/how-the-cache-works/, https://developers.cloudflare.com/workers/cache/cache-keys/]

---

## Objective

Stop repaying the full R2 round-trip cost on every request for content that changes only at release activation. Warm requests should cost zero R2 reads at the serving colo, repeat browser visits should cost zero network requests for unchanged content, and a new release should still become visible within a bounded, agreed staleness window.

## SCQA

### Situation

Caching is explicitly disabled at every tier today:

1. **Worker responses**: every content route sends `Cache-Control: no-store` (`cacheHeaders`, packages/worker/src/index.ts); assets send `private, no-store`.
2. **Worker internals**: the read path memoizes nothing — the pointer is re-read and layers re-probed per request. Contrast: the chat path has a per-isolate `contextCache` (packages/worker/src/chat/context.ts) holding meta/previews/search per book, unbounded, cleared only in the isolate that handles a rebuild/activation. Per-isolate caching is therefore an accepted pattern in this codebase already — and today's chat cache is *less* safe than what this task proposes, since it has no version check at all.
3. **Edge**: nothing is cacheable (no-store), and the Cache API is unused. Current Cloudflare docs confirm the Workers Cache API works on workers.dev ingress (the cache belongs to the Worker, is per-colo, no tiered caching) — the old workers.dev restriction no longer applies. A custom domain (the `ohmybeliefs.com` zone is on this account, already attached to the Pages project) is optional polish, not a prerequisite.
4. **Browser**: the frontend fetches everything with `{cache: 'no-store'}` (`fetchReleaseContent`, packages/frontend/src/api/client.ts) and pins a `?catalog=2` cache-buster; cover `<img>`s re-download 188 KB files on every visit; the in-memory `cache.ts` maps evaporate on every reload.

Content changes **only** at release activation — a CAS write to one object, `active-release.json`, whose R2 etag is a perfect version token. Release cadence is a few per day at campaign peak, often days apart otherwise.

Measured cost of zero caching (KR via SIN, bucket in WNAM, ~230 ms/read): catalog 10.9–11.7 s TTFB every time; one cover 11.4 s TTFB every time; a book page refetches previews + note + the full catalog (for the title) on every reload.

### Complication

Even after tasks/21+22 reduce every route to 2–3 R2 reads, each read still crosses the Pacific: ~1.4 s TTFB per request, paid again on every navigation, by every reader, for bytes that have not changed since the last activation. Without a versioning scheme, simply softening `no-store` to a TTL would trade correctness for speed blindly — the platform has no stated freshness contract to design against.

### Questions

1. **Q1 — Freshness SLO**: how stale may readers' views be after an activation?
2. **Q2 — Version token**: what keys the caches so a release invalidates them?
3. **Q3 — Which tiers** do we enable, and what does each cache?
4. **Q4 — CORS interplay**: cached responses must still carry per-origin CORS headers.
5. **Q5 — Assets**: same-URL covers can change across replacement releases — how do they get long-lived caching safely?
6. **Q6 — Frontend**: what changes in the client, and does anything persist across reloads?

### Answers

#### Q1 — Freshness SLO (decision required)

Proposed: **≤ 60 seconds** from activation to global visibility, bounded by one knob (the pointer memo TTL). The publish wave's live-verification step polls until fresh, so publication verification is unaffected by the window. Alternatives: 30 s (snappier ops, more pointer reads) or 300 s (cheaper, sluggish verification). Everything below parameterizes on this number; 60 s is assumed.

#### Q2 — Version token: the pointer's R2 etag

Every cached value is keyed by (or validated against) the pointer etag. One short-TTL read of a ~50 KB object governs global freshness; all other cached content is immutable *for a given etag*. This is the same binding the release protocol itself trusts (`pointer_before_etag` CAS).

#### Q3 — Three tiers

**Tier 1 — Worker in-isolate memo** (biggest win per line of code):

- Module-scope memo of the pointer body + parsed view (+ tasks/22's book index), revalidated when older than 60 s. Within the TTL: **zero** R2 reads for routing; the only R2 read left is the content object itself.
- Merged catalog memoized keyed by pointer etag.
- `clearContextCache()` grows into `clearRuntimeCaches()` clearing these memos too (same isolate-local semantics as today's chat cache; cross-isolate freshness is the TTL's job).

**Tier 2 — Workers Cache API** (per-colo response cache):

- Hono middleware after CORS: on GET content routes, look up `caches.default` with a synthetic key `https://cache.invalid/<pointer-etag>/<path>`; on miss, run the route and `ctx.waitUntil(cache.put(...))` with `s-maxage` derived from Q1. Etag-in-key means activation naturally orphans old entries (evicted by Cloudflare) with no purge machinery.
- Serves all readers at a colo after the first: catalog, previews, notes, and asset bodies at ~0 R2 reads.

**Tier 3 — Browser HTTP caching**:

- JSON routes: replace `no-store` with `public, max-age=60, stale-while-revalidate=600` plus a strong `ETag` (pointer etag + path). Repeat visits within a minute are free; afterwards a conditional request returns `304` (~1 RTT, no body).
- Assets: see Q5.

**Rejected — KV or Durable Objects replication**: heavier operational surface; the three tiers above reach the same steady-state latency using primitives already in the account, and R2 remains the single source of truth.

#### Q4 — CORS

The `cors()` middleware echoes the request origin, so cached bodies must not bake in another origin's headers. Design: the cache middleware stores the response **without** CORS headers and sits *inside* the CORS middleware, which decorates per-request on the way out (Hono ordering does this naturally). Add `Vary: Origin` on browser-cacheable responses as belt-and-braces for any intermediate shared cache.

#### Q5 — Assets

Two-step, because `/api/books/:id/assets/cover.jpg` is a stable URL whose bytes can change across replacement releases:

1. **Now (safe unconditionally)**: `public, max-age=3600, stale-while-revalidate=86400` + the existing strong object `ETag` → repeat visits revalidate with 304s instead of re-downloading 188 KB. Tier 2 caches the body per colo keyed by pointer etag.
2. **With tasks/22's per-book `manifest_sha256` in the index (open question 2 there)**: the frontend versions asset URLs (`?v=<sha-prefix>` from catalog/preview data it already fetched) and the Worker serves versioned asset URLs with `public, max-age=31536000, immutable`.

Also fold in the asset-route fixes that caching exposes as the remaining cost: drop the per-request SHA-256 of full bodies (bytes are hash-verified at publish; the manifest read + R2 etag suffice at serve time) and stream `object.body` instead of buffering. Add `loading="lazy"` + explicit dimensions to `feed-cover-row.tsx` so the homepage stops firing ~112 eager image requests.

#### Q6 — Frontend

- Remove `{cache: 'no-store'}` from `fetchReleaseContent`; drop the `?catalog=2` buster (Tier 3 headers now govern).
- Stop fetching the entire catalog for a book-page title: `getCachedBookMeta` falls back through catalog → replace with the book's `meta` derived from previews or a light meta read (with HTTP caching this drops from "11 s on every book page" to a cached/304 fetch either way; the structural fix is still worth a small task).
- Optional (recommended): persist the catalog JSON + pointer etag in `localStorage`; paint instantly from the snapshot, revalidate in the background (classic SWR). Wrapped in try/catch, absent-value-safe.

## Staleness analysis

Worst case visibility delay after activation = pointer memo TTL (60 s) + browser `max-age` (60 s) ≈ **2 minutes**, typically far less (SWR revalidates in background). During the window readers see the previous release — the exact content they could have loaded two minutes earlier; no mixed-version page is possible within a single response, and cross-request mixing (old catalog + new note) is already possible today with zero caching, since requests are not transactional across activation.

## Resulting latency (KR, combined with tasks/21+22)

| Scenario | Today | After |
|---|---|---|
| Homepage catalog, cold colo | ~11 s | ~1.4 s |
| Homepage catalog, warm colo | ~11 s | ~1.0 s (0 R2 reads) |
| Homepage catalog, repeat visit < 60 s | ~11 s | 0 ms (browser cache) |
| Note fetch, warm | 3–10.5 s | ~1.0 s |
| Cover image, repeat visit | 12.6 s + 188 KB | 304 / 0 ms |

(~0.9–1.0 s baseline is TLS + KR→SIN routing, out of scope here.)

## Success criteria

- [ ] Vitest (fake clock): pointer memo serves without R2 reads inside TTL, revalidates after; `clearRuntimeCaches()` empties it.
- [ ] Vitest (injected cache fake — unit tests run in Node, not workerd, so `caches.default` is consumed through a small injected interface): hit path bypasses route logic; key includes pointer etag; CORS headers are applied per-request, never cached.
- [ ] Response-header contract tests per route: correct `Cache-Control`, `ETag`, `Vary: Origin`; `304` on matching `If-None-Match`.
- [ ] Chat, rebuild, and release endpoints remain uncached (POSTs and token-gated routes bypass the middleware) — asserted by tests.
- [ ] Frontend client tests updated for removed `no-store`; cover row renders `loading="lazy"` with dimensions.
- [ ] Staging deploy: two consecutive requests to the same route show the second served without R2 reads (log/debug header evidence); after overwriting the staging pointer, content updates within the SLO.
- [ ] Production: warm `GET /api/books` TTFB < 1.5 s from KR; repeat browser visit paints the catalog with no network fetch for it.
- [ ] `pnpm verify` green.

## Implementation plan

### Phase 1 — Worker Tier 1 (memo) + response headers

- [ ] TDD the pointer/view memo with TTL and clear hook; wire into `resolveReleaseView` callers.
- [ ] TDD header changes route-by-route (replace `cacheHeaders`; introduce `jsonCacheHeaders(etag)` and asset header helpers).
- [ ] Deploy to staging, verify, then production. This phase alone converts the 11 s catalog into ~2 reads (with tasks/22) or removes the pointer read from every route (without it).

### Phase 2 — Tier 2 (Cache API middleware)

- [ ] TDD the middleware against an injected cache interface; verify CORS layering and POST/token-route bypass.
- [ ] Staging → production; confirm per-colo hit behavior with debug headers.

### Phase 3 — Frontend + assets

- [ ] Client changes (no-store removal, buster removal, title source), cover lazy-loading, optional localStorage SWR snapshot.
- [ ] Asset route: drop per-request hashing, stream bodies, new headers (step 1 of Q5).
- [ ] Rebuild + `wrangler pages deploy` per the standard wave; run the browser measurement matrix before/after and record in Notes.

### Phase 4 — Later, with tasks/22 index sha

- [ ] Versioned immutable asset URLs (step 2 of Q5).

## Risks and mitigation

- **Stale content after activation**: bounded by Q1's SLO; the publish wave's live verification polls past the window. If an emergency purge is ever needed: bump the pointer (any rewrite changes the etag → all Tier 1/2 keys rotate) — no new tooling required.
- **Cache poisoning via 404/error responses**: cache only `200` responses; never cache resolution fallbacks' misses.
- **Per-isolate memory growth**: memo holds one pointer + one catalog + one index (< 100 KB) — trivial; the existing unbounded chat cache is the larger tenant already.
- **`Set-Cookie`/private data**: none exists on these routes; the middleware still asserts absence before `cache.put` defensively.
- **Behavior drift between unit fakes and workerd**: staging verification (success criteria) is the authoritative gate for Cache API behavior, per the no-mocked-E2E rule.

## Open questions

1. Confirm the freshness SLO (Q1): 60 s proposed.
2. Approve replacing `no-store` on the **asset** route now (step 1 of Q5) vs waiting for versioned URLs — recommended now; the ETag revalidation path is correct in both worlds.
3. Custom domain `api.ohmybeliefs.com` for the Worker (cosmetic + removes third-party-origin status for future cookie/credential needs): in scope here or separate chore? (Recommended: separate chore; nothing in this strategy requires it.)
4. localStorage catalog snapshot — include in Phase 3 or defer? (Recommended: include; ~30 lines including tests.)

## Execution-readiness audit amendments (2026-08-30/31)

- **Deployed and live-verified (2026-08-31):** Tier 1 (60 s in-isolate memo of pointer view + merged catalog, keyed by pointer etag, cleared by `clearRuntimeCaches()` on rebuild/activation), Tier 3 (browser caching — JSON `public, max-age=60, stale-while-revalidate=600` + strong ETag + 304s; frontend `no-store` and the `?catalog=2` buster removed), and asset step 1 (`public, max-age=3600, stale-while-revalidate=86400`, streamed, 304). Worker version 9a70fabb, Pages deployment 308b5427 (source 7826d97); evidence in `tasks/24_artifacts/gate-live-evidence.txt`. The tasks/22 read path shipped in the same wave (worker 623b02e5).
- **Tier 2 (Cache API) is NOT built and is BLOCKED.** The Situation claim that "the Cache API works on workers.dev ingress" is contradicted by current Cloudflare documentation: functional cache operations are guaranteed for Workers on custom domains; community reports confirm `caches.default` is a no-op on workers.dev. Open Question 3 is therefore resolved the other way: `api.ohmybeliefs.com` is a **prerequisite** for Tier 2, not cosmetic polish.
- **Q4's CORS mechanism is mechanically wrong as written.** Hono's `cors()` middleware sets `Access-Control-Allow-Origin` before `next()` and merges it into the final response — a cache middleware cannot sit "inside" it and have CORS re-applied on the way out. Any future Tier 2 must strip CORS headers before `cache.put`, re-apply them per request after a hit, and set `Vary: Origin` itself.
- **Pointer size correction:** the pointer is ~9 KB (44 layers), not "~50 KB" (Q2); the ~50 KB figure matches the 48.5 KB catalog it was conflated with.
