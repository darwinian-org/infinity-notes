<!-- ABOUTME: Strategy for precomputing the book-to-prefix routing index and merged catalog at publish time. -->
<!-- ABOUTME: Removes the per-request layer walk permanently: every read resolves in at most 2-3 R2 reads regardless of layer count. -->

# Precomputed release index strategy

**Status**: Draft — Phase 1 deployed (see amendments below)
**Created**: 2026-08-30
**Updated**: 2026-08-31
**Assigned**: Remy + Claude
**Priority**: High
**Estimated Effort**: 2–3 days (Worker + release-wave + tests + staged rollout)
**Dependencies**: Independent of tasks/21, but one combined release is cheaper; tasks/23 builds on the pointer-etag versioning introduced here
**References**: [tasks/21_perf_release-layer-compaction_strategy.md, tasks/23_perf_read-path-caching_strategy.md, packages/worker/src/releases.ts, packages/worker/src/index.ts, packages/worker/src/releases.test.ts, packages/worker/src/release-hardening.test.ts, packages/release-ops/src/client.ts, scripts/book-rewrite/release-wave.mjs, .ai/knowledges/01_platform_architecture.md]

---

## Objective

Make read-path cost independent of release-layer count by materializing, at publish time, the two facts the runtime currently rediscovers on every request: (1) which prefix serves each book (the routing index) and (2) the merged catalog. Target: every API read resolves in at most 2–3 R2 reads, forever, regardless of how many layers accumulate between compactions.

## SCQA

### Situation

The runtime derives routing and catalog per request from the raw pointer:

- `prefixForBook` (packages/worker/src/releases.ts) reads the pointer, then probes `meta.json` newest-first across all 44 layers until it finds the book — up to ~45 sequential R2 reads (~230 ms each from SIN to the WNAM bucket).
- `mergedCatalog` reads the pointer, then `_catalog.json` from base plus every layer sequentially — 46 reads, measured 10.9–11.7 s TTFB on `GET /api/books`.

Yet both answers are fully known at publish time, and the publish tooling already computes the ingredients:

- `release-wave.mjs plan` fetches the active pointer (with its etag) and the full merged catalog (`/api/books`) as planning evidence, and knows the new release's books and target prefix.
- `packages/release-ops/src/client.ts` even defines `resolved-routing.json` / `resolved-catalog.json` activation records — but that client is not wired into the live campaign path (verified: those keys do not exist in R2 for recent releases; the live path is `release-wave.mjs` + Worker endpoints only). The contract intent exists; the runtime consumption never did.

Two protocol properties make a low-risk design possible (both verified in code):

1. `parsePointer` validates only `schema_version`, `base_prefix`, `layers` and **ignores unknown fields** — the pointer object can carry additional data without breaking any deployed Worker.
2. `release-wave.mjs` builds each new pointer as `{...plan.pointerBefore, layers: [...old, new]}` and hashes the **entire** pointer JSON into `pointer_before_sha256` — extra fields round-trip through the existing plan/lock/activate hash bindings untouched.

### Complication

tasks/21's consolidated layer fixes probe depth *today*, but the walk cost re-accumulates with every release until the next compaction, and `GET /api/books` remains O(layers) even at probe depth 1. Structurally, the platform re-derives publish-time facts on the request hot path — the read amplification is architectural, not incidental. Compaction (tasks/21) treats the symptom on a cadence; this task removes the cause.

### Questions

1. **Q1 — Where does the routing index live?** Embedded in the pointer, a sibling mutable object, or an immutable per-layer artifact?
2. **Q2 — Where does the merged catalog live?** Same options.
3. **Q3 — Who computes them?** The release-wave client at plan time, or the Worker at activation?
4. **Q4 — Fallback semantics** when the index is absent (old pointer, staging, bootstrap) — and is that backward compatibility Remy must approve?
5. **Q5 — What validates the index?** A wrong index silently serves stale book content.

### Answers

#### Q1 — Routing index: embed it in the pointer (recommended)

`active-release.json` gains a `book_index` field: `{"<book-id>": "<prefix>", ...}` (145 entries ≈ 8–12 KB).

- **Pros**: routing resolves in the **same single R2 read** that fetches the pointer — no second object, no split-brain, no new mutation path. Atomic with the layer list by construction (one CAS write). Round-trips through existing hash bindings (property 2 above). Old Workers ignore it (property 1); new Workers fall back to the walk when it is absent.
- **Cons**: the pointer grows; every plan's `pointerBefore` hash now covers index content, so a hand-edited index invalidates in-flight plans (actually a feature: the CAS/hash chain now protects routing too).
- **Rejected — sibling object** (`active-release-index.json`): second mutable object next to the pointer creates ordering/consistency questions the protocol was designed to avoid.
- **Rejected — per-layer artifact only**: routing lookup would still need pointer + artifact reads (2 reads — acceptable) but the index would be duplicated per release and the newest layer's copy must always be consulted; embedding is strictly simpler.

#### Q2 — Merged catalog: immutable per-layer artifact (recommended)

Each release's plan inventory additionally contains `<targetPrefix>/_merged_catalog.json` — the full post-activation merged catalog (48.5 KB today).

- **Pros**: it rides the existing byte-verification protocol (planned, hash-checked by Worker-side inventory verification, immutable). `GET /api/books` becomes pointer read + newest-layer `_merged_catalog.json` read = **2 reads** (~1.4 s TTFB from KR; ~0.5 s of that is unavoidable connection setup). tasks/23 then caches both.
- **Cons**: 48.5 KB duplicated per release (negligible); catalog correctness depends on plan-time computation (mitigated under Q5).
- **Rejected — embed the catalog in the pointer too**: would triple pointer size on every read for data only `GET /api/books` needs, and grows with the catalog (cover metadata, descriptions).

#### Q3 — Computed by release-wave at plan time (recommended)

`release-wave.mjs plan` already holds `pointerBefore` (with any existing `book_index`), the active catalog, and the new book's meta. It computes:

- `book_index_next = {...pointerBefore.book_index ?? walk-derived bootstrap, [bookId]: targetPrefix}`
- `merged_catalog_next = active catalog ⊕ this release's metas` (same overlay rule as `mergedCatalog`: new entries win by id, sorted by title)

and puts the catalog into `expectedInventory` (verified bytes) and the index into the `activate` pointer. The Worker stays a validator, not a computer — consistent with the protocol's "client plans, Worker verifies bytes" split.

- **Rejected — Worker computes at activation**: the Worker would need the very layer walk we are removing (O(layers) subrequests inside activation), and it would write bytes that no plan hash covers.

#### Q4 — Fallback and backward compatibility

When `book_index` is absent or lacks a book id, `prefixForBook` falls back to the current newest-first walk; when the newest layer has no `_merged_catalog.json`, `mergedCatalog` falls back to the current per-prefix merge. This fallback is **not optional legacy support**: it is the live semantics for (a) the current 44-layer pointer until the first post-change release, (b) staging/dev deployments, which have no pointer at all (`[env.staging.vars]` defines only `R2_PREFIX` — wrangler vars do not inherit, so staging runs in plain base-prefix mode), and (c) any book uploaded outside the wave. Flagged per house rules: **this is backward-compatible behavior and needs Remy's explicit approval**; the alternative (hard-require the index) would break production until a backfill release ships and permanently break pointer-less deployments.

Bootstrap options for production:

- Do nothing special: the first ordinary release after the Worker deploy carries the index and catalog; until then behavior is unchanged.
- Preferred: land this together with tasks/21's consolidated release, which touches all 145 books anyway — one release bootstraps the index, the catalog artifact, and probe depth 1 simultaneously.

#### Q5 — Validation

- Plan time (release-wave, `node --test`): index covers exactly the union of pointerBefore's index/walk and this release's books; every index prefix is the base prefix or a pointer layer prefix; merged catalog ids equal index keys.
- Activation time (Worker, vitest): extend `parseReleasePointer` to validate `book_index` shape when present (safe prefixes, ids matching the release-id/book-id grammar); `/api/releases/activate` refuses a pointer whose index references a prefix not in `layers`/`base_prefix`. Add cases to `release-hardening.test.ts`.
- Post-activation (live verification step in the wave): compare `GET /api/books` against the planned merged catalog, and probe each released book's `note/Welcome` — already part of the wave's live matrix; extend to assert the routing actually used the index (log field or debug header).

## Resulting read-path costs

| Route | Today (44 layers) | After (any layer count) |
|---|---|---|
| `GET /api/books` | 46 reads, ~11 s | 2 reads, ~1.4 s |
| `previews`/`concepts` | 2 + probe-depth reads, 2–10.5 s | 2 reads, ~1.4 s |
| `note/*` (exact hit) | 2 + probe-depth reads | 2 reads |
| `assets/*` | 3 + probe-depth reads + body | 3 reads + body |
| unknown book 404 | 46 reads, ~11 s | 1 read, ~1.2 s |

(~0.9–1.0 s of every KR-side figure is connection setup + baseline, unaffected by this task; tasks/23 removes the remaining R2 reads for warm traffic.)

## Success criteria

- [ ] With a 44-layer fixture pointer carrying `book_index`, `prefixForBook` performs exactly 0 probe reads (vitest, `FakeR2Bucket` call counting).
- [ ] `GET /api/books` served from `_merged_catalog.json` is byte-identical to the walk-derived merge for the same fixture (vitest).
- [ ] Fallback paths (no index / partial index / no catalog artifact / no pointer) preserve current behavior exactly (vitest, including staging-shaped env).
- [ ] Activation refuses malformed or layer-inconsistent indexes (`release-hardening.test.ts`).
- [ ] Live after first index-bearing release: oldest-layer book previews < 2.5 s TTFB from KR; `/api/books` < 2.5 s TTFB.
- [ ] `pnpm verify` green; wrangler config drift tests untouched (no new vars needed).

## Implementation plan

### Phase 1 — Worker read path (TDD, deployable before any index exists)

- [ ] Failing tests: `resolveReleaseView` exposes `bookIndex` when the pointer carries a valid one; `prefixForBook` uses it and skips probes; fallback tests for absent/partial index.
- [ ] Failing tests: `mergedCatalog` prefers newest-layer `_merged_catalog.json`; fallback to walk.
- [ ] Implement in `releases.ts`; keep `withR2Prefix`/route signatures unchanged.
- [ ] Pointer validation extensions + hardening tests; `/api/releases/activate` index/layer consistency check.
- [ ] Deploy to staging (base-prefix mode — proves fallback), then production (behavior identical until an index-bearing pointer exists).

### Phase 2 — Publish tooling

- [ ] Failing `node --test` cases for `buildReleasePlan`: emits `_merged_catalog.json` in `expectedInventory`; `activate` pointer carries `book_index_next`; validation rules from Q5.
- [ ] Implement in `release-wave.mjs`; update `publish.sh` only if the manifest shape changes (it should not).

### Phase 3 — Bootstrap and verify

- [ ] Ship the first index-bearing release — preferably tasks/21's consolidated release; otherwise the next ordinary book release (which indexes all books via the walk-derived bootstrap in Q3).
- [ ] Run the latency matrix before/after; record in this doc's Notes.
- [ ] Update `.ai/knowledges/01_platform_architecture.md` (R2 data model + read flow sections) and the publish skill.

## Risks and mitigation

- **Stale index serves an old prefix for a replaced book**: index updates are atomic with the layer append (same pointer write, same CAS), and activation-time validation cross-checks index against layers. The failure would require a corrupt plan that also passes its own hash — the same trust level as today's layer list.
- **Pointer read remains on the hot path** (1 × ~230 ms): accepted here; tasks/23 memoizes it.
- **Larger pointer breaks old plans mid-flight**: any in-flight plan's `pointer_before_etag` CAS already fails on *any* pointer change; no new failure mode.
- **release-ops contract divergence**: `resolved-routing.json` records overlap conceptually; note in the doc that release-ops' activation records remain unwired (pre-existing), and reconcile contracts when bookops adopts the wave path.

## Open questions

1. Remy's approval for the fallback-when-absent behavior (Q4) — required before implementation per house rules.
2. Should the index also carry each book's `manifest_sha256` (enabling per-book integrity checks and the tasks/23 asset-versioning scheme) — small addition, recommended.
3. Land with tasks/21's consolidated release as one wave, or as an independent Worker deploy first? (Recommended: Worker deploy first — it is inert without an index — then one combined release.)

## Execution-readiness audit amendments (2026-08-30/31)

- **Phase 1 is deployed** (worker version 623b02e5, live-verified 2026-08-31; evidence in `tasks/24_artifacts/gate-live-evidence.txt`). The read path (pointer `book_index`, newest-layer `_merged_catalog.json`, walk fallbacks) and the activation evolution fix are in production and inert — no live pointer carries `book_index` yet. Remaining for tasks/22: Phase 2 (release-wave emits `_merged_catalog.json` into `expectedInventory` and `book_index` in the activate pointer) and Phase 3 bootstrap.
- **Lock-hash contract (must-follow for Phase 2).** The Worker now projects `book_index` out of the pointer before every `pointer_before_sha256` comparison — acquire, assert, release, and activate all compare the pointer with `book_index` stripped (`stablePointer`, `packages/worker/src/index.ts`). The wave client (`scripts/book-rewrite/release-wave.mjs:188-189`) still hashes the FULL active pointer. That is an identity today only because no pointer carries an index; the moment Phase 2 emits `book_index`, the client MUST hash the pointer with `book_index` stripped (same key order otherwise) or every acquire will 409 against `lockBindsActivePointer`.
- **Read semantics as deployed:** tolerant parse — any `book_index` violation (unsafe id, non-string value, prefix outside `base_prefix`/layers, wrong shape) drops the whole index and routing falls back to the newest-first walk; the pointer still parses. Activation is strict — a malformed or layer-inconsistent index on the incoming pointer returns 400. `book_index: null` and `{}` are treated as absent.
- **404-cost row caveat:** the "unknown book 404 → 1 read" row in the cost table above assumes absence-in-index short-circuits the probe walk. That behavior is still unspecified server-side — the deployed read path consults the index only for hits. Flagged for Phase 2 design.
