<!-- ABOUTME: Strategy for compacting the 44-layer release pointer that makes every API read walk layers sequentially. -->
<!-- ABOUTME: Covers consolidated shadow layer (ops-only), true pointer shrink, byte movement options, verification, and cadence policy. -->

# Release layer compaction strategy

**Status**: Draft
**Created**: 2026-08-30
**Updated**: 2026-08-31 (audit amendments below)
**Assigned**: Remy + Claude
**Priority**: High
**Estimated Effort**: Phase A ~1 day (script + ops); Phase B ~2 days (Worker endpoint + tests)
**Dependencies**: None to start; Phase B overlaps with tasks/22
**References**: [tasks/22_perf_release-pointer-index_strategy.md, tasks/23_perf_read-path-caching_strategy.md, packages/worker/src/releases.ts, packages/worker/src/index.ts, scripts/book-rewrite/release-wave.mjs, scripts/bookops-campaign/publish.sh, .ai/knowledges/01_platform_architecture.md, .ai/knowledges/03_deployment_book_operations.md]

---

## Objective

Reduce the number of release layers the production read path must consult from 45 prefixes (base + 44 layers) to at most a handful, so that catalog, previews, note, and asset requests stop paying tens of sequential R2 round trips, and establish a standing compaction policy so latency never degrades linearly with publications again.

## Glossary

- **Pointer**: `infinity-notes/active-release.json`, the single mutable object naming the base prefix and an ordered list of immutable release layers.
- **Layer**: one immutable release prefix (`infinity-notes/releases/<release-id>/books`) containing the full artifacts of the books published in that release.
- **Probe**: a `getObject(<layer>/<book-id>/meta.json)` existence check; `prefixForBook` probes layers newest-first until it finds the book.
- **Merged view**: the effective content state — for each book id, the newest layer containing it wins; base prefix is the fallback.

## SCQA

### Situation

Every book publication appends exactly one single-book layer to the pointer (`release-wave.mjs` `activate` builds `pointerBefore.layers + [newLayer]`; the Worker's `/api/releases/activate` verifies the new pointer extends the current one by exactly one layer via `pointer_before_sha256`/`pointer_before_etag` CAS). After the plib-canon campaign the live pointer holds **44 layers** over base. The read path resolves the pointer and walks layers **per request, sequentially**:

- `GET /api/books`: pointer read + one `_catalog.json` read per prefix — 46 sequential R2 reads.
- `GET /api/books/:id/{previews,concepts,note/*,assets/*}`: pointer read + newest-first `meta.json` probes until the book is found + content read(s).

The Worker executes at the colo where the request lands (SIN for Korean readers; no Smart Placement); the bucket `carto-captures` lives in **WNAM**, so each R2 read costs ~230 ms. Current inventory: 145 live books, 8,587 notes, ~18,300 objects in the merged view (bucket total 26,590 objects / 269 MB including staging and dead layers). The release lock (`infinity-notes/releases/_private/active-release.lock.json`) is currently `state: released` — no publication is in flight.

Measured production latency (2026-08-30, from KR via SIN):

| Request | TTFB | Sequential R2 reads |
|---|---|---|
| `/api/health` (no R2) | ~1.0 s | 0 |
| `/api/books` | 10.9–11.7 s | 46 |
| `/previews`, newest-layer book | 2.0 s | ~3 |
| `/previews`, oldest-layer book | 10.5 s | ~44 |
| unknown book (404) | 11.0 s | 46 |
| one 188 KB cover asset | 11.4 s | ~47 + full-body hash |

### Complication

Latency grows by ~230 ms on `/api/books` (and on old-book probes) with **every future release**. The homepage blocks on the catalog (content paint ~13.4 s in a real browser) and each of the ~112 cover images costs 10–21 s. Books published earliest are punished hardest. Nothing bounds layer count today: no compaction mechanism exists anywhere in the codebase (verified — no compact/squash/flatten logic in worker or release-ops), the planner refuses multi-book releases (`buildReleasePlan`: `manifest.books.length !== 1` throws), and the activation endpoint can only append (never shrink) the layer list.

### Questions

1. **Q1 — Mechanism**: How do we materialize the merged view into few layers without violating the immutable-release protocol?
2. **Q2 — Byte movement**: How do ~18,300 objects get into the consolidated prefix — byte-exact copy or local rebuild + upload?
3. **Q3 — Pointer shrink**: How does the pointer ever get *shorter*, given activation only appends?
4. **Q4 — Policy**: When and how often do we compact, and who runs it?
5. **Q5 — Garbage**: What happens to the 44 shadowed layers afterward?

### Answers

#### Q1 — Mechanism: two candidate shapes

**Option A — Consolidated shadow layer (recommended first step).** Publish one release whose layer contains *all 145 books*, appended as the newest layer through the **existing, unmodified Worker endpoints**. Because `prefixForBook` probes newest-first, every book is then found at probe #1. The 44 old layers become unreachable shadow content.

- Verified feasibility: the Worker's upload plan schema (`ReleaseUploadPlan`) accepts a `bookIds` array and `/api/releases/upload/:bookId` only checks `bookIds.includes(bookId)` — multi-book plans are already valid server-side. Lock acquire/assert/activate bind hashes, not book counts. Only the *client-side planner* (`release-wave.mjs`) enforces one book per manifest; relaxing that is a script change plus its `node --test` coverage, no Worker deploy.
- Effect: previews/note/concepts/assets drop to pointer + 1 probe + content ≈ 3 reads (~1.5–2 s TTFB from KR) for **every** book, regardless of age. `GET /api/books` is *not* fixed by Option A alone — `mergedCatalog` still reads every prefix. The catalog fix comes from tasks/22 (precomputed merged catalog) or from Q3's pointer shrink; sequencing below.
- Pros: zero Worker changes; full protocol integrity (plan → lock → chunked upload → byte-parity verify → append-activate → close); rollback is the standard release rollback.
- Cons: catalog endpoint unchanged; pointer grows to 45 layers; ~150–200 MB of duplicated storage until GC.

**Option B — True pointer shrink to base + 1 layer.** Rewrite the pointer to `{base_prefix, layers: [consolidated]}`. This is what permanently bounds per-request pointer parsing and makes dead layers collectible, but the current `/api/releases/activate` **cannot express it** (it validates `newPointer minus lastLayer == currentPointer`). Two sub-options:

- **B1 — New Worker endpoint** `POST /api/releases/compact` (release-token + held-lock protected): accepts the compacted pointer, verifies the merged catalog and the book→prefix routing resolve **identically** before/after (computed server-side from R2 bytes), then CAS-writes the pointer. Pros: stays inside the endpoint-only mutation principle; machine-checked equivalence. Cons: Worker change + tests (vitest with `FakeR2Bucket`, plus `release-hardening.test.ts` additions).
- **B2 — Manual pointer write** via `wrangler r2 object put` while holding the release lock. Pros: no code. Cons: bypasses the endpoint-only principle for the most safety-critical object; `wrangler` has no CAS, so the etag race window is real (mitigated only by the held lock); the codebase carries an explicit scar — "the wrangler CLI and the Worker can disagree about which physical bucket a name resolves to" (packages/worker/src/index.ts upload-route comment). We verified reads agree today (the pointer wrangler fetches matches live behavior), but a blind write on that assumption is exactly the failure the release protocol was built to prevent. **Not recommended.**

**Recommendation**: A now, then B1 — and fold B1 into the tasks/22 Worker work so there is one Worker release covering both.

#### Q2 — Byte movement: copy, don't rebuild

**Copy (recommended)**: For each of the 145 books, copy the winning layer's objects byte-for-byte into the consolidated prefix.

- Preferred transport: **S3-API server-side copy** (rclone or aws-cli `CopyObject` against the R2 S3 endpoint) — no bytes cross the operator's network; ~18,300 copies at moderate concurrency completes in minutes. Requires creating an R2 S3 API token (account-level action for Remy).
- Fallback transport: the existing chunked base64 route through `/api/releases/upload/:bookId` (as `publish.sh` does, 50 files/chunk → ~370 chunks). Caveat found in `publish.sh`: every chunk POST embeds the **full plan**, and a consolidated plan with ~18,300 inventory entries is several MB — ~370 chunks would re-upload the plan ~370 times (>1 GB overhead) and each chunk re-lists the whole target prefix. Workable but slow (est. 30–60 min); needs `--max-time` raised and a slim-plan or resumable variant if chosen.
- Trust model: regardless of transport, the authority is the **Worker-side inventory verification** (`/api/releases/inventory` hashes actual R2 bytes). That neutralizes the wrangler/S3 "different bucket" scar: if the Worker hashes match the plan, the bytes are right in the bucket the Worker serves.

**Rebuild rejected for compaction**: `release-wave.mjs` can rebuild all artifacts locally from `examples/<book>/`, but the live layers were built by the note-processor **as of each release date**. Rebuilding with today's processor could silently change derived bytes, turning "compaction" into an unaudited content release. Compaction must be a pure rearrangement: byte-identical winning content, new keys only.

- Subrequest budget: working publishes already exceed 50 R2 subrequests per invocation, which confirms the Workers **Paid** plan (limit 1,000/request). The single-call `/api/releases/inventory` on an 18,300-object prefix would blow that limit, so verification must run **per book** (`inventory?prefix=<target>/<book-id>`, ~130 objects each, 145 calls) with client-side concatenation compared against the plan. Script-side change only.
- The consolidated layer's `_catalog.json` must be the *merged* catalog (all 145 metas), generated at plan time from the same per-book `meta.json` bytes being copied.

#### Q3 — Pointer shrink: B1 endpoint, sequenced after A

Ship `POST /api/releases/compact` with the tasks/22 Worker release. Until then, the 45-layer pointer costs only its own parse (~50 KB JSON, one read) because probes stop at layer #1 and tasks/22 removes the catalog walk.

#### Q4 — Policy

- Compact when `layers.length > 5` (each layer past the consolidated one costs one extra probe only for books *not* in newer layers — cheap — but pointer bloat and catalog-walk fallbacks argue for hygiene).
- Compaction is a standard release operation: acquire the lock, run it, verify, close. Add the runbook to the publish skill (`packages/infinity-notes-skills/skills/publish-infinity-notes-book`) and to `.ai/knowledges/03_deployment_book_operations.md`.

#### Q5 — Garbage collection

After a shrunk pointer is live-verified and a soak period passes (proposed: 7 days), the shadowed `infinity-notes/releases/<id>/` prefixes are deletable. Keep the `_private/releases/` record chain forever (it is the audit trail; a few KB). GC is a separate, explicitly-approved operation — never bundled into compaction itself.

## Success criteria

- [ ] `GET /api/books/:id/previews` TTFB < 2.5 s from KR for the oldest published book (currently 10.5 s).
- [ ] `GET /api/books/:id/note/Welcome` returns byte-identical JSON for all 145 books before vs after (automated diff).
- [ ] `GET /api/books` returns a byte-identical book list before vs after.
- [ ] All release-protocol records for the compaction release form a complete verified chain (plan → target-verification → activation → pages/live verification → closure).
- [ ] Compaction runbook documented and repeatable; layer-count policy recorded.
- [ ] After Phase B: pointer holds ≤ 2 layers and `/api/books` TTFB < 2.5 s from KR even without tasks/22 caching.

## Implementation plan

### Phase A — Consolidated shadow layer (ops + scripts, no Worker deploy)

- [ ] Snapshot the current pointer, catalog JSON, and a routing matrix (per book: which prefix serves it, plus `note/Welcome` response hashes) into `.ai/tasks/21_artifacts/` as the before-evidence.
- [ ] Extend `release-wave.mjs` (with `node --test` coverage first, per TDD): allow `books.length >= 1`, add per-book inventory verification, and generate the merged `_catalog.json` from the copied `meta.json` bytes.
- [ ] Add a `scripts/bookops-campaign/compact.sh` (or extend `publish.sh`) that builds the consolidated manifest from the live pointer's winning layers.
- [ ] Create an R2 S3 API token; dry-run rclone server-side copy against a scratch prefix under `infinity-notes/releases/`; confirm Worker-side inventory hashes match.
- [ ] Execute: plan → lock → copy → per-book verify → activate → Pages/live verify → close, following the standard wave.
- [ ] After-evidence: rerun the latency matrix and the routing/catalog diffs.

### Phase B — Pointer shrink endpoint (with tasks/22 Worker release)

- [ ] TDD `POST /api/releases/compact` in the Worker: lock-bound, verifies merged-catalog and routing equivalence from R2 bytes, CAS pointer write, `clearContextCache()`.
- [ ] Compact the live pointer to base + consolidated layer; verify; close.
- [ ] Schedule GC of shadowed layers after the soak period (explicit approval before deletion).

## Risks and mitigation

- **Concurrent publish during compaction**: the release lock serializes publications; compaction acquires it like any release. Verify `state: released` before starting (it is, as of 2026-08-30).
- **Copy divergence** (source layer changes mid-copy): layers are immutable by protocol; the per-book Worker-side hash verification catches any divergence regardless.
- **Chat context cache staleness**: `clearContextCache()` only clears the isolate that handled activation; other isolates keep serving the old (identical) bytes until eviction — benign for a byte-identical compaction.
- **Subrequest limits**: all Worker-side steps stay under 1,000 subrequests by batching per book.
- **Storage cost**: duplicated ~200 MB until GC; R2 storage at this scale is negligible, and GC recovers it.
- **404 path still walks all layers** until Phase B shrinks the pointer (a probe miss must exhaust every layer). Acceptable interim: 404s are rare reader traffic; tasks/22's book index eliminates the walk entirely.

## Open questions

1. Does Remy approve creating an R2 S3 API token for server-side copy (Phase A's preferred transport), or should we use the slower chunked-upload fallback?
2. Soak period before GC of shadowed layers — 7 days acceptable?
3. Should Phase A wait for tasks/22 so a single release carries both the consolidated layer and the index/catalog artifacts? (Recommended: yes if tasks/22 lands within days; Phase A alone still fixes book-scoped routes but not the homepage catalog.)

## Execution-readiness audit amendments (2026-08-30/31)

Findings from the 2026-08-30 execution-readiness audit, re-verified against code 2026-08-31. The original prose above is unchanged; these corrections govern.

- **Phase A is larger than the checklist implies.** `buildReleasePlan` plans only from LOCAL `examples/<book>/` trees: it re-reads `notes/`, `meta.json`, and the required `book-build/image-manifest.json` from disk, rebuilds all derived bytes locally, and recomputes `noteCount` (`buildBookReleaseInventory`, `scripts/book-rewrite/release-wave.mjs:42-120`). A compaction that copies R2 bytes has no local tree to plan from — a copy-based (plan-from-R2-bytes) planner mode must be written first. The multi-book relaxation is also wider than "allow `books.length >= 1`": the first-book-only replacement check, `plannedBooks[0].imageManifestSha256` (single-book assumption), and the `curated_catalog_ids` full-set-equality rule all encode one-book semantics.
- **Lock-state preconditions must be checked via `GET /api/releases/lock`** (token-gated), not `/api/releases/status`. Until task 24 (commit 9a7ca43), `readActiveLock` read the pointer object instead of the lock, so `/api/releases/status` always reported `state: "unknown"` / `release_id: null`. It is fixed as of worker version 623b02e5, but `/api/releases/lock` remains the authoritative view.
- **Pointer size correction:** the active pointer is ~9 KB (44 layers), not "~50 KB" as stated under Q3. The ~50 KB figure matches the 48.5 KB merged catalog.
- **R2 S3 credentials (corrects the audit premise):** the primary checkout `.env` DOES contain R2 S3 credentials (`R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`, used by `scripts/bookops-campaign/r2_s3.py`, added 2026-08-30). They are GET-only in practice (`r2_s3.py` implements only `get_object`); whether that token is authorized for server-side `CopyObject` — or a dedicated scoped token should be minted — is unconfirmed. Open Question 1 therefore stays open, narrowed to token authorization rather than token existence.
- **tasks/22 dependency status:** the tasks/22 Worker read path and the activation evolution fix have LANDED (worker version 623b02e5). The first index-bearing release can activate as soon as release-wave emits `book_index` — but see the lock-hash contract amendment in tasks/22 before writing that client code.
