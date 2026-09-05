<!-- ABOUTME: Program-level target architecture for completing the Walgit migration of Infinity Notes. -->
<!-- ABOUTME: States the authoritative objective, per-workstream definitions of done, open decisions, and handoff facts. -->

# Walgit migration program: target architecture

**Date**: 2026-09-02
**Author**: Claude + Remy
**Status**: Authority (decisions + workstream definitions of done). Ratified by Remy 2026-09-02; governs I351, I352, I356, I357, I358, I359, I360 and successor issues. **Live per-issue status lives in the I350 master program tracker (Notion); this document no longer duplicates gate status.**
**References**: [analyses/cl0347_walgit_contributor_ingest_target_architecture.md, analyses/14_walgit_migration_gaps_remediation_strategy.md, analyses/12_docs_usage_docs_streamlining_strategy.md, knowledges/01_platform_architecture.md, knowledges/03_deployment_book_operations.md, knowledges/05_walgit_contributor_onboarding.md, knowledges/09_bookops_control_plane.md, packages/worker/src/index.ts, packages/worker/src/release-records.ts, packages/release-ops/src/client.ts, scripts/book-rewrite/release-wave.mjs, scripts/walgit-publish/publish-from-walgit.mjs, packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md]

---

## Executive summary

Infinity Notes publishes 146 books of interlinked notes. In I347 it gained a
**contributor lane**: outside contributors push a book **packet** to a private
Git service (**Walgit**), and the operator publishes it through an
**immutable release protocol** without ever handing out production
credentials. That lane works and has published a book to production
(I348, *The Little Prince*).

What it did not do is finish the migration. Audits on 2026-09-02 found four
primary gaps around the lane and one class of documentation drift describing
it. Two of those gaps are now closed (public storage exposure contained;
inventory bookkeeping corrected), one is partially done (release-record
integrity fixed, runner not built), and one cannot be completed by
engineering alone (42 of 60 legacy books have no source to recover).

This document exists because until now the program's objective lived in
pieces across issue pages and strategy docs, and its boundary was assembled
bottom-up from audits. Here the objective is stated once, each workstream
gets an explicit definition of done, the **product** decisions are
separated from engineering work and ratified (§5), and every fact a coworker needs to pick this
up is recorded with its evidence.

**The objective, authoritatively:**

> Every book on the site is either served from a release layer that
> mechanically traces to an approved, reviewed Walgit packet, or is explicitly
> and honestly frozen. The storage boundary exposes nothing not meant to be
> public. The publication machinery proves — rather than assumes — that what is
> live is what was reviewed. The documentation describes the system that
> actually exists.

## How to read this document

- **§1** defines every term. Read it once; nothing later is introduced casually.
- **§2** describes the system as it exists today, with evidence.
- **§3** is the objective and the definition of done per workstream.
- **§4** specifies each workstream: current state, target, boundary, gates, tests.
- **§5** records the six program decisions with their full option space,
  trade-offs, and the ratified choice, so the reasoning travels with the
  decision.
- **§6** is sequencing. **§7** is the verification standard every workstream
  is held to. **§8** is the operating constraints. **§9** is the handoff
  register: exact identities, commands, and counts.

Nothing here authorizes a production mutation. Each workstream is executed
under its own issue and the CL gates (G1 architecture → G2 plan → G3
implementation), with the atomic Notion transaction on every status change.

## 1. Terms

- **Infinity Notes**: the platform. A pnpm monorepo with nine packages; the
  public site is `ohmybeliefs.com`.
- **Worker**: the Cloudflare Worker serving the read API
  (`infinity-notes-api.dev-726.workers.dev`). Reads book content from R2
  through a **binding** (server-side access; never a public URL).
- **Pages**: the Cloudflare Pages frontend deployment.
- **R2**: Cloudflare object storage. One bucket, `carto-captures`, holds both
  reader content (prefix `infinity-notes/`) and Walgit's backing objects
  (prefix `walgit/`).
- **Walgit**: a Git server whose repositories are stored as objects in R2 (an
  S3-compatible backend). Deployed privately on Railway. Its **manifest**
  protobuf per repository lists log-segment keys and pack checksums from
  which every other object key is derivable.
- **Edge**: the bounded application edge in front of Walgit
  (`walgit-edge-production.up.railway.app`). The only public Git entry
  point. Authenticates contributors with a bearer token bound to one book
  slug; forwards to Walgit over Railway's private network.
- **Packet**: what a contributor pushes — `meta.json`, `notes/`,
  `book-build/` evidence (source manifest, source-unit map, coverage ledger),
  and `rights/grants.json`. Never source manuscripts, never assets on a first
  wave, never credentials.
- **Walgit SHA**: the Git commit identity of a packet. It identifies the
  commit; it does not by itself prove any other directory holds the same
  bytes.
- **BookOps**: the private, file-backed control plane (`packages/bookops`,
  runtime root `.infinity-notes/bookops/`) that records gates, blockers,
  leases, and events. It coordinates and observes; it never mutates
  production.
- **Owner gates**: the checks run on a fetched packet before publication —
  rights, quote integrity, human review evidence. A first valid contributor
  packet is *expected* to stop at `owner-evidence-missing`; humans sign that
  evidence on the operator machine.
- **Release protocol**: the production publication path. A **release** is an
  immutable set of objects under
  `infinity-notes/releases/<release-id>/books/`. The **active-release
  pointer** (`infinity-notes/active-release.json`) names a base prefix and an
  ordered list of release **layers**; a book is served from the newest layer
  that contains it. Publishing appends a layer; rolling back moves the
  pointer. Layers are never edited or deleted.
- **Release lock**: `infinity-notes/releases/_private/active-release.lock.json`.
  One release at a time; the lock binds the release id, the plan hash, and
  the pointer state at acquisition.
- **Release wave**: the current operator tooling (`scripts/book-rewrite/
  release-wave.mjs` + `publish-book.sh` + the Worker's `/api/releases/*`
  routes) that plans, uploads, activates, and verifies a release.
- **Six-record chain**: the stronger persistence model in
  `packages/release-ops/src/client.ts`: *plan → target verification →
  activation → Pages verification → live verification → closure*, each record
  hash-linked to its predecessor so a release can be reconstructed and
  verified from remote records alone. Exists with tests; **not built into
  the package output and wired to nothing** (`tsup.config.ts` builds only
  `curation.ts`).
- **Migration inventory**: `.infinity-notes/bookops/walgit-migration/
  inventory.json`, classifying every catalog book as `already-staged`
  (has a Walgit packet) or `workspace-incomplete` (cannot be regenerated).
- **Disposition registry**: `.../dispositions.json`, the owner's signed
  decision for each incomplete book. Today all 60 are
  `serving_disposition: legacy-frozen-live` — served as-is, writes denied.
  The registry is hash-bound to a specific inventory generation and
  validation fails closed on any mismatch.
- **Frozen book**: an incomplete book under that disposition. Its public
  notes are real and served; its source and build evidence are missing, so
  it cannot be regenerated or updated through the lane.
- **CL workflow**: the issue-driven process. Every piece of work has a
  tracker issue (`[I<N>]`), and passes G1 (target architecture) → G2 (plan)
  → G3 (implementation) reviews. Status changes are one atomic Notion
  transaction: property, status table, thread entry.

## 2. The system today (verified 2026-09-02)

### 2.1 Publication flow, as it actually runs

1. A contributor pushes a packet to `https://<edge>/books/<slug>.git` with a
   slug-bound token. First push creates the repository.
2. The operator runs `scripts/walgit-publish/publish-from-walgit.mjs`. It
   fetches the exact SHA into a temporary checkout, runs the owner gates,
   emits a dossier `{milestone, packet_sha256, release_source: {kind:
   "walgit", sha, slug}}`, stops at `awaiting-production-approval`
   (line 190), and **deletes the checkout** in its `finally`.
3. The operator **hand-authors** a release manifest naming a local directory
   (`examples/<book>`) and copying the Walgit SHA and packet hash in as text.
   No tool emits this manifest from the packet. (`scripts/bookops-campaign/
   publish.sh` once did, but has been rejected by the planner since commit
   `931d11f` because it omits `source_provenance`.)
4. `release-wave.mjs plan` builds the release inventory **from the local
   directory**. It validates the provenance fields for shape only: exact key
   set, slug match, 40-hex `sha`, 64-hex `packet_sha256`
   (`release-wave.mjs:143-166`). It never fetches the commit and never
   compares bytes to the packet.
5. Worker: `lock/acquire` → `upload` (each object hashed against the plan's
   `expectedInventory`) → `activate` (conditional pointer swap) → Pages
   deployed **manually** → `verify`/live matrix → `lock/release` with a
   closure disposition.

**The custody gap in one sentence:** the human reviewed the *packet*, the site
publishes the *local directory*, and nothing in the chain proves they are the
same bytes. This is the absence of a guarantee, not evidence any published
book is wrong.

### 2.2 The deployed baseline

- **Worker** version `9a70fabb` and **Pages** deployment `308b5427`, built
  from the `perf/read-path-quick-wins` lineage (live-verified 2026-08-31),
  now merged into `main` (`d280735`). Adds: pointer `book_index` routing with
  newest-first-walk fallback, a merged-catalog layer artifact, a 60 s
  in-isolate pointer/catalog memo keyed by the pointer's etag, browser
  caching with strong ETags (`max-age=60` JSON, `max-age=3600` assets), and
  `readActiveLock` reading the real lock store.
- **Live pointer** carries 47 layers, last `i348-little-prince-241543fd-r1`,
  and **no `book_index`** — the index read path is deployed but inert.
- **Catalog**: 146 books; 86 `already-staged`, 60 `workspace-incomplete`.
- **Rebuild route authorization is lane-dependent.** Release-configured
  deployments (production) require the `x-release-token` header **and** a
  held lock, else 403 (`packages/worker/src/index.ts`, `/api/books/:bookId/
  rebuild`). Pointer-less deployments (staging, dev) leave it open and must
  be protected at the edge.

### 2.3 Storage boundary

- Public dev-URL delivery on `carto-captures` **was enabled for the whole
  bucket** until 2026-09-02 21:51:58Z: the Walgit manifest, the active-release
  pointer, and the `_private` lock record all returned HTTP 200
  unauthenticated. **Disabled** under I356; all three now return 401 with no
  object content; no custom domains are attached. Every reader path was
  verified byte-identical before and after.
- Walgit still shares the bucket with reader content (Phase B of I356 is
  open). Walgit reaches R2 through the S3 API with its own credentials — an
  access surface architecturally independent of public delivery.
- The direct Walgit Railway domain (`walgit-production.up.railway.app`) is
  **detached** — live-proven by Railway's `x-railway-fallback: true` /
  `Application not found` response. The edge is the only public Git surface.

### 2.4 A contract that will bite anyone touching the release path

The deployed Worker hashes the pointer **with `book_index` stripped**
(`stablePointer`, `packages/worker/src/index.ts:202`) for every lock
comparison. The wave client hashes the **full** pointer
(`release-wave.mjs:239`, `sha256(stable(remote.activePointer))`). They agree
today only because no live pointer carries an index. The moment any release
emits `book_index` into the pointer, every `lock/acquire` will 409 unless the
client strips `book_index` first, preserving key order otherwise. This is a
blocking constraint for S2 Phase 2 and for I352's client design.

### 2.5 Code baselines and branches

- **`main`** at `f43f1ce` in the primary worktree `/Users/pureicis/dev/
  infinity-notes`. All session work is on `main`. Local `main` is 506
  commits ahead of `origin/main` (last push 2026-07-12); nothing has been
  pushed and pushing requires explicit instruction.
- **Fully contained in `main`** (safe to prune, not pruned):
  `perf/read-path-quick-wins`, `codex/release-integration`,
  `codex/i347-walgit-contributor-ingest`, `codex/book-rewrites`,
  `feat/provisioning-stability`, `codex/i348-little-prince-publication`.
- **Carry unmerged work**: `codex/i332-bookops-execution-readiness` (108
  commits; 261 behind `main`; see §4.3 — port its designs, do not merge),
  `codex/mobile-card-stack` (10), `codex/book-batch-completion` (4),
  `codex/i348-two-book-epub-bookops` (4), `chore/extract-skills-to-
  standalone-repo` (1). None are in this program's scope.
- **Walgit checkout**: `/Users/pureicis/dev/walgit` on
  `codex/i347-walgit-edge` at `20474c8`, 13 commits ahead of the
  `tobi/walgit` upstream, pushed nowhere by instruction.

### 2.6 What the integrity work already fixed (commit `e0385b5`)

All RED-verified against the previous implementation before the fix:

- `persistReleaseRecord` and `putIfAbsent` use conditional puts; no
  `R2.head()` caller remains. A writer that commits first cannot be
  overwritten.
- `computeTargetInventorySha256` hashes stored bytes. Two byte-distinct assets
  that decode to the same replacement characters previously verified as
  identical.
- `reconstructClosure` recomputes the hash graph: record identity and kind,
  every predecessor digest against the bytes of the record it follows, and
  the closure's references against the records present. Forged, foreign,
  reordered, and cross-release records are refused.
- `applyInventory` decides lock ownership on parsed fields and uploads binary
  content as bytes (`ReleaseRemote.put` accepts `string | Uint8Array`).
- `closeRelease` verifies it still holds the lock before freeing it; a run
  cannot free another run's lock.
- The worker R2 test fake retains exact bytes.

Still true after that commit: the six-record chain is **unbuilt and
unwired**; `scripts/walgit-publish/release-adapter.mjs` has **zero callers**
and no real effect implementations; and `reconstructClosure` cannot
reconstruct a `rollback-verified` closure because no code path creates one
(a design question for I352, §5 D4).

## 3. Objective and definitions of done

The objective (executive summary) decomposes into six workstreams. A
workstream is **done** only when every line of its definition holds and has
been verified by the standard in §7.

| # | Workstream | Issue | Definition of done |
| --- | --- | --- | --- |
| W1 | Storage confidentiality | I356 | (A) No public unauthenticated route returns any bucket object — **met**. (B) Walgit's store is a dedicated private bucket with scoped credentials; every store object verified present with matching hashes and refs; the old copy retained privately; authenticated clone and a bounded canary push succeed; reader paths unaffected. |
| W2 | Inventory/disposition truth | — (bookkeeping under the remediation) | The registry binds the current catalog generation; zero undispositioned incomplete books; the owner's original decision carried forward verbatim unless per-book evidence changed — **met** for generation `fb505f32…`. Standing rule: re-run after any catalog change. |
| W3 | Provenance-enforcing release runner | I352 | Release bytes are built from the fetched, approved packet; one release identity binds packet digest, source identity, review-evidence digests, validator version, frontend commit, and output inventory; the six records persist with conditional writes and reconstruct from remote alone; crash at any boundary resumes from observed remote state; rollback preserves all layers; the 47 existing releases are grandfathered through explicit `release/pre-chain` records (D3) and rollback uses the two decided topologies (D4); staging, one authorized canary, an exact rerun, and live verification pass — **met 2026-09-05**: Worker `25b72560` deployed, 47 pre-chain records written and reconstructed, canary `i352-little-prince-241543fd-r1` live-verified with an exact no-op rerun (I352). |
| W4 | Legacy recovery | I351 | Each of the 60 frozen books is either (a) re-intaken from a lawful source, regenerated deterministically, reviewed against its frozen snapshot with material drift explained, staged through Walgit, and live-verified as a replacement layer; or (b) recorded as terminally frozen with the decided unfreeze path (D1). No public notes are promoted into source provenance. **Re-scoped 2026-09-05 (owner decision under I369):** rail placement of the 60 is no longer this workstream's job — I369 releases them as preservation releases from storage captures; W4 becomes source binding per book from the local EPUB library (54 of the 60 match a file in `epub_books`; age-of-thinking, age-of-thinking-en, age-of-thinking-ko, and mastra-guidebook have no candidate; on-the-edge and what-is-power matched only by title similarity and need confirmation). |
| W5 | Documentation alignment | I357 | Every usage/knowledge/skill doc audits ACCURATE; one authority per topic; the contributor lane prominent from README; doc updates are G3 exit evidence for the issues that change behavior. Phases 0–1 **met**; 2–4 open. |
| W6 | Carved-out defects | I358, I359 | I358: one version invariant across the skills package's VERSION/bundle/card/manifests, enforced by a corrected identity check; all copies byte-identical after re-sync. I359: both note validators derive required headings from one definition, or the difference is documented in code with rationale; a bilingual fixture passes both. |
| W7 ✅ | Published-book management | I360 | **Met 2026-09-03; amended 2026-09-05 under I369.** Every published book is a Walgit repository: 86 as full packets, the 60 source-absent books as `preserved/<slug>` preservation records that state the published-byte provenance and name the absent evidence, asserting no source or rights claim. Amendment: the 2026-09-03 records were captured through the Worker note API, which strips note frontmatter and re-serializes `meta.json`, so those trees do not reproduce the served bytes (a-world-appears: 71 of 73 objects differ on rebuild). A second commit per repository, captured from the served storage objects (`source.kind: published-storage`, `served_parity` recorded), was registered 2026-09-05 and supersedes the first through the newest registration event; history is kept. The owner revoked the never-releasable rule (I369 decision 3): a preservation tree is released through the runner as `release_source.kind: walgit-preservation` with the record's `non_claim` carried into provenance. No object is deleted. |

Secondary items S1–S4 (§4.7) are **not** part of done. They are recommendations
that become scope only when their trigger condition is met and an issue is
opened.

## 4. Workstream specifications

Each spec states: current state with evidence; target; boundary; entry and
exit gates; tests; risks; and what it must not do.

### 4.1 W1 — Storage confidentiality (I356)

**Phase A (done 2026-09-02).** One mutation: `wrangler r2 bucket dev-url
disable carto-captures`. Before/after evidence, telemetry limits, and the
rollback reservation are in the remediation strategy's execution record and
the I356 thread. One residual: the token-authenticated edge smoke
(`deploy/railway-edge/live-smoke.sh`) requires owner-held tokens and has not
been run; the credential-free edge checks (health 200, unauthenticated Git
401, old domain detached) passed.

**Phase B (open) — dedicated private Walgit store.** D2 is decided (option
A): a dedicated private bucket, a bucket-scoped S3 token minted by the owner
outside this repository, and the old copy retained.

- Boundary: copy the *complete* Walgit store (manifests, log segments, packs
  and side files, policies, indexes, checkpoints) to a bucket with no public
  binding; switch Walgit's `[store]` config and credentials; retain the old
  copy privately. Deletion and garbage collection are out of scope.
- Entry gate: issue-bound G1/G2 for this phase; a maintenance
  window in which Git writes and background store maintenance are paused so
  no writer straddles old and new.
- Sequence: baseline refs and full object inventory → pause writes → copy →
  verify exact object coverage, lengths, content SHA-256 (ETags are
  concurrency evidence, not content proof) and repository refs → switch
  config and credentials → verify store identity, authenticated clone, one
  bounded canary push, policy denials, and reader independence → resume.
- Exit gate: W1(B) definition of done; the new bucket has no dev-URL and no
  custom domain; the old prefix is not reachable through any replacement
  path.
- Rollback: repoint config to the retained old copy. Never re-enable public
  delivery as an availability shortcut.
- Must not: mint or handle credentials in this repo's tooling or docs; delete
  any object; run the copy while any writer is live.

### 4.2 W2 — Inventory/disposition truth (done)

Executed as written in the remediation strategy §7 with all gates passing.
Standing operational rule for whoever publishes next: after any catalog
change, run `migration-inventory.mjs --refresh --dry-run`, compare the digest,
and regenerate the matched evidence/registry generation with the original
decision carried forward. The registry's fail-closed binding
(`migration-dispositions.mjs:218`) means a stale pair *refuses* rather than
misreports — rely on that, never edit `inventory_sha256` by hand.

### 4.3 W3 — Provenance-enforcing release runner (I352)

**Why it exists** — §2.1. Two things are missing: mechanical custody from
packet to published bytes, and a persistence model strong enough that a
release can be replayed, verified, and recovered from remote state alone.

**Design inputs (decided: port, do not merge).** The `codex/i332` branch is
261 commits behind `main` and shares every adjacent defect with it; its
unique value is design: a `ReleaseRemote` interface with
`putIfAbsent`/`compareAndSwapPointer`, and a phase split
`planRelease` (pure, local) → `beginRelease` (persist plan, acquire lock,
refuse on pointer drift) → apply → … → `abortBeforeApply` (rollback closure
when nothing was mutated). Treat these as candidate designs for G1.

**Target design** (from the remediation strategy, now binding):

1. Fetch the exact approved Walgit SHA and inspect the packet before any
   checkout is consumed.
2. Bind private source, rights, and human review evidence through the
   existing owner-gate sequence; the human decision stays bound to the bytes
   the human reviewed.
3. Build public release artifacts **from the verified packet**. If a derived
   workspace is required, the transformation must be deterministic and its
   output inventory verified; never fall back to mutable `examples/` content.
4. One release identity: packet digest, source identity, review/evidence
   digests, validator version, frontend commit, output inventory.
5. Persist plan, target verification, activation, Pages verification, live
   verification, and closure — plus the two decided rollback topologies
   (D4). Remote
   records are the truth; any local journal is a resumability aid.
6. Conditional writes for immutable records; exact lock/pointer ownership for
   mutation and closure. Never release another run's lock.
7. Verify predecessor record bytes on replay; missing, reordered,
   substituted, cross-release, or conflicting records fail closed.
8. Resume from observed remote state after every interruption, including the
   activation-to-Pages and closure-to-BookOps-event boundaries.
9. Preserve the 47 existing releases as recognized history through explicit
   `release/pre-chain` records (D3); never fabricate six-record histories for
   events never recorded.

**Compatibility constraints (blocking):** the deployed pointer schema with
optional `book_index` and the `stablePointer` lock-hash contract (§2.4); the
existing lock record shape; the `_private` key layout; and the Worker's
`/api/releases/*` route family, which the runner should drive rather than
bypass.

**Gates.**
- Entry (G1): the architecture implements decided D3 (`release/pre-chain`
  grandfathering) and D4 (two rollback topologies); the i332 designs
  evaluated explicitly; a compatibility section for the deployed Worker.
- G2: RED/GREEN plan covering every test below; staging and canary steps.
- Exit (G3): W3 definition of done; the tests below green; staging crash
  recovery proven at every record boundary; one authorized production canary
  with an exact rerun and live verification; rollback rehearsed.

**Tests the runner must have** (RED first, each):
- Changed local workspace after packet approval cannot alter release bytes.
- Changed packet or reviewed evidence invalidates the proposed release.
- Binary fixtures preserve exact content hashes end to end.
- Concurrent immutable-record writers yield one winner; identical retry is
  idempotent; conflicting retry is rejected.
- Crash injection at every side effect and record boundary, not only
  successful transitions.
- Forged or incomplete predecessor chains cannot reconstruct closure
  (already covered for the happy topology; extend to the rollback topology).
- Post-activation resume verifies the actual activated pointer and held
  lock; re-running `verify`/`assert` after activation must work.
- Pages or live failure leaves an explicit incident state and a recoverable
  lock.
- Rollback preserves all old layers and proves routing, catalog, Pages, and
  reader behavior before terminal closure.

**Must not:** replace the current wave before staging and canary pass; deploy
the Worker from any tree lacking the deployed lineage; write release bytes
from `examples/`.

### 4.4 W4 — Legacy recovery (I351)

**Current state.** 60 frozen books, all `legacy-frozen-live`; recovery
dispositions 59 `source-recovery-required` + 1 `repair-now`
(`the-infinity-machine`). Recorded cohorts: 1 bounded local remediation; 14
with historical source locators; 3 with located raw-source collections
(`great-mental-models`, `nexus`, `poor-charlies-almanack`); **42 with no
evidenced local source candidate**. Cohort details are historical evidence —
reconfirm per book before acting.

**D1 is decided (option D).** The 42 books without a source candidate are
recorded as terminally frozen with a defined unfreeze path, so this
workstream's definition of done is finite (§3, §5). G1 must specify the
registry's terminal/pending distinction and the unfreeze trigger.

**Per-book sequence** (serialized; no book crosses production until the prior
closes or rolls back):
1. Preserve the current public snapshot, private artifacts, and rollback
   identity.
2. Establish the exact source candidate and the private-processing
   authorization *before* any new source-byte read.
3. Run current-contract intake and deterministic source finalization.
4. Treat existing notes as candidate editorial work; reverse-map and review
   against the recovered source; never label them source material.
5. Rebuild mapping, coverage, claims, concepts, threads, decoder records,
   visual evidence, rights, Welcome navigation.
6. Obtain genuine hash-bound gap/decoder/editorial decisions from a human
   reviewer; preserve original reviewer identity.
7. Compare the proposed public result with the frozen snapshot; explain and
   review material changes; block unexplained content or asset loss.
8. Stage and release through Walgit as a replacement layer (through the W3
   runner once it exists; through the current wave only with the manual
   custody check documented in the runbook).
9. Verify public parity, Pages, reader/search/assets/chat, and closure.

**Must not:** promote published notes, packets, or backups into source
provenance; fabricate or backdate review evidence; count a book missing its
source as recovered.

### 4.5 W5 — Documentation alignment (I357)

Phases 0–1 landed (`4134cee`): `docs/` retired into `.ai/`, README rebuilt as
the router with the contributor lane prominent, security-posture claims
corrected, BookOps doc rescoped to its seam, lane split stated. Remaining:

- **Phase 2** (unblocked now): rewrite `knowledges/01_platform_architecture.md`
  against this document — release layers, Walgit and the edge, all nine
  packages, storage boundaries including the D2 outcome, MCP. The perf merge
  already corrected its read-flow section.
- **Phase 3** (at I352 landing): rewrite the publication runbook to the
  runner; flip the publish skill's six-record stop-conditions from
  aspirational to actual; reconcile the two legacy-state taxonomies into the
  registry vocabulary.
- **Phase 4** (during I351): keep the audit skill's registry vocabulary
  current; no per-book doc edits.
- Skill-doc edits (author skill's stale "until it ships" marker; audit
  skill's cross-skill path and registry vocabulary) wait on I358.

Maintenance rule, in force now: doc updates are G3 exit evidence for any
issue that changes a CLI verb, route, header contract, or lane.

### 4.6 W6 — Carved-out defects (I358, I359)

**I358 skills version governance.** Content copies are byte-identical
(canonical source `packages/infinity-notes-skills/skills/`, synced by
`sync:cards` and `sync:projections`), but the card is 0.1.7 while
VERSION/bundle/package/manifests read 0.1.0; `check-identity.mjs` asserts a
stale `@infinity-notes/notes-skills` string the README must contain; and
MAINTAINERS.md references nonexistent `cards/notes-skills/` paths. Scope: one
version invariant, corrected identity checks, README/MAINTAINERS aligned with
`card-map.mjs`, re-projected and re-vendored (the drwn vendor copy is pinned
by content hash and legitimately lags until then).

**I359 validator divergence.** `validate-notes.mjs` and
`validate-bilingual.mjs` require different concept/thread heading sets for the
same trees. `validate-notes` governs publication and is the presumptive
canonical set. Scope: one shared definition or a documented, coded rationale;
a bilingual fixture passing both; no published book loses content.

### 4.7 Secondary items — triggers, not scope

| Item | Trigger to open an issue | Recommended shape |
| --- | --- | --- |
| S1 multi-contributor mapping | A second simultaneous contributor is actually needed | Closed multi-entry mapping with per-entry rotation; reject duplicate tokens, reserved principals, ambiguous slugs; never host-wide credentials |
| S2 read-path Phases 2–3 | Measured need, or I352 needs `book_index` emission | Wave emits `_merged_catalog.json` and `book_index`; **client must hash the pointer with `book_index` stripped** (§2.4); parity, stale-cache, and rollback tests before rollout; compaction only if still justified after measurement |
| S3 typed blocker resolution | An operator needs to resolve a `blk-walgit-*` or `blk-release-incident-*` blocker more than once by hand | Expose the existing `resolveBlocker` (`packages/bookops/src/domain/blockers.ts:190`) through a dry-run proposal plus guarded apply; healthy-chain, stale-evidence, unrelated-blocker, idempotency tests; never delete blocker history |
| S4 source handoff | A second operator or machine must be able to reproduce the Walgit overlay | Verified private source bundle plus deployment/image manifest; no upstream push |

## 5. Decisions — ratified 2026-09-02

All six decisions below were put to Remy with their full option space and
ratified on 2026-09-02. They are binding on every workstream. Each entry keeps
the options and trade-offs so a coworker can see *why*, not only *what*.

### D1 — End state for the 42 books with no source · **DECIDED: option D**

**Situation**: 60 books are frozen; 18 have some source candidate; 42 have
none — not "hard to obtain" but no candidate even identified.
**Complication**: the objective says every book is either traceable or
honestly frozen; the program cannot be declared complete without saying what
"frozen" means for these 42.

| Option | Pros | Cons |
| --- | --- | --- |
| A — Permanent-frozen accepted; I351 completes when the 18 are decided | Completable; honest; no fabrication risk | 42 books unreproducible indefinitely; any edit needs source first |
| B — Source acquisition required; I351 stays open until obtained | Full reproducibility | Unbounded; sources may not exist; program never "done" on its own terms |
| C — Retire unsourced books by a deadline | Clean boundary | Removes content readers use; needs review and rollback; uneasy against the never-delete constraint |
| **D — Terminal-by-default with a defined unfreeze path** | Completable, honest, and leaves the door open; no acquisition obligation, no deadline | Registry must distinguish `terminal` from `pending-source`; the unfreeze trigger must be specified so it cannot become a back door |

**Decision**: D. **Consequences**: the disposition registry gains a
terminal/pending distinction (I351 G1 specifies the field and the trigger: a
lawful source candidate with private-processing authorization re-enters the
book through the standard per-book sequence, never through a direct path).
The 42 are recorded as terminal at the current generation. I351's definition
of done becomes finite: the 18 candidates decided per book, the 42 recorded
terminal, and the unfreeze path implemented and tested.

### D2 — Phase B store target · **DECIDED: option A**

**Situation**: Walgit shares `carto-captures` with reader content; public
delivery is off but the planes share one bucket and one credential scope.
**Complication**: one public-delivery toggle re-exposes Git objects, and
credentials cannot be scoped per plane.

| Option | Pros | Cons |
| --- | --- | --- |
| **A — Dedicated private bucket, bucket-scoped S3 token, old copy retained** | Clear separation; a future delivery mistake no longer re-exposes Git objects; per-plane credentials; standard copy | Write-pause window; parity verification; two buckets to operate |
| B — Keep sharing; rely on delivery staying disabled | Zero work | One toggle re-exposes everything; no credential scoping. This is the state just contained. Rejected on principle. |
| C — Dedicated bucket in a separate Cloudflare account | Strongest isolation | Account and billing overhead; disproportionate |
| D — Move Walgit off R2 | Decouples from R2 | Walgit targets S3-compatible stores; unnecessary migration risk; no evidence of need |

**Decision**: A. **Consequences**: I356 Phase B proceeds per §4.1. The
bucket name and the token are minted by the owner outside this repository;
neither appears in tracked files. The old copy under `carto-captures/walgit/`
is retained until a separate retention decision.

### D3 — I352's contract with the 47 existing releases · **DECIDED: option C**

**Situation**: 47 layers exist under the current lock/pointer protocol with no
six-record chains. **Complication**: chain reconstruction requires six records,
so old releases can never satisfy it as-is.

| Option | Pros | Cons |
| --- | --- | --- |
| A — Coexist; chains only from the runner's first release | Simplest | "Unrecorded" and "historical" indistinguishable; tooling special-cases by date; reconstruction asserts nothing about the 47 |
| B — Migrate; synthesize six-record histories | Uniform | **Fabricates evidence never recorded.** Rejected. |
| **C — Grandfather via an explicit `release/pre-chain` record kind** pointing at the existing layer and lock evidence | Every release has a record, so tooling is uniform; truthful about what exists; explicit | New record kind to design and validate; one-time truthful backfill of 47 records |
| D — Cutover with a fresh compacted base | Clean future state | Compaction is its own major migration (tasks/21); couples I352 to S2; high risk |

**Decision**: C. **Consequences**: I352 G1 defines `release/pre-chain` —
its fields (release id, layer prefix, manifest digest, the lock/closure
evidence that exists, and an explicit `evidence_scope` stating what was not
recorded), its validation, and its reconstruction rule. The backfill writes
47 records with conditional puts and is itself a reviewed, rehearsed
operation. Reconstruction of a pre-chain release returns a distinct
disposition, never `live-verified`.

### D4 — Rollback record topology · **DECIDED: option A**

**Situation**: the chain has no rollback branch; `reconstructClosure` requires
live-verification. **Complication**: a rollback before apply and one after
activation have genuinely different evidence.

| Option | Pros | Cons |
| --- | --- | --- |
| **A — Two topologies**: abort-before-apply `plan → rollback-verification → closure`; post-activation `activation → rollback-verification → closure` | Honest about each case's evidence; both reconstructible; the first matches i332's `abortBeforeApply` | Two shapes to validate; reconstruction branches on disposition |
| B — Single topology; rollback is a seventh record after the six | Uniform | An abort-before-apply has no target/activation/Pages/live evidence — forces placeholders or fabrication |
| C — No rollback record; pointer move recorded only in lock/incident | Minimal | Rollback unreconstructible from remote — the exact blindness the chain removes |
| D — Rollback as a new release | Every state change is a release | No packet or source to bind — breaks the one-release-identity objective |

**Decision**: A. **Consequences**: I352 G1 specifies both topologies and
their `rollback-verification` payloads (restored pointer digest, mutation
count for the abort case, the activation it reverses for the post-activation
case). `reconstructClosure` gains the two branches and tamper tests for each.
The `rollback-verified` disposition binds to whichever topology applies.

### D5 — Reviewer independence · **DECIDED: option C** · *superseded 2026-09-03 for I352: the owner reviews as both Owner and Reviewer, by explicit decision*

**Situation**: all open issues record the same person as Owner and Reviewer.
**Complication**: the gate discipline assumes cross-person review.

| Option | Pros | Cons |
| --- | --- | --- |
| A — Independent reviewer on every issue | Full gate integrity | Needs an available coworker with context; slower on low-risk work |
| B — Accept single-person gating explicitly | Honest; no theater | Gates become self-attestation; "Received" is meaningless |
| **C — Proportional**: self-review for docs/bookkeeping; independent reviewer for anything that mutates production | Review effort matched to irreversibility | Needs a written classification rule |

**Decision**: C. **Rule**: an issue requires an independent Reviewer when
its G3 mutates production state — R2 objects or pointers, Railway or
Cloudflare configuration, credentials, or the live catalog. Under this rule:
I352, I356 (Phase B), and I351 require an independent Reviewer before their
G3; I357, I358, I359 may be self-reviewed. Assigning the specific reviewer is
the owner's action in the tracker.

### D6 — Publishing `main` · **DECIDED: option B (as a git bundle), then A**

**Situation**: local `main` is 506 commits ahead of `origin/main`. Verified on
2026-09-02: `origin` is `darwinian-org/infinity-notes`, **public**; the remote
`main` is at `90f65b38` (2026-07-12), exactly where the local tracking ref
says; the August 26 push GitHub reports was the `codex/i332` branch, not
`main`. The Walgit checkout is likewise 13 commits ahead of its upstream and
pushed nowhere. **Complication**: both repositories are single points of loss,
and pushing to a public origin publishes 506 commits of history that has never
had a public-safety review.

| Option | Pros | Cons |
| --- | --- | --- |
| A — Push `main` to origin after `pnpm pack:check` | Removes the single point of loss; enables CI | Origin is public: every `.ai/` doc, evidence digest, and internal path goes world-readable; needs a review pass first |
| **B — Off-machine copy now (git bundle); decide origin separately** | Backup today with no exposure decision forced; a bundle is a normal push target for `git fetch`/`clone`, needs no second hosted repository, and is itself verifiable | The copy must be moved off the machine by the owner; a bundle carries only committed refs |
| C — Stay local-only | Zero effort | One disk failure erases everything since July. Not acceptable. |
| D — Curate history before publishing | Clean public history | Rewriting 506 commits breaks every commit id cited in the strategy and handoff docs |

**Decision**: B, executed as a git bundle rather than a mirror repository
(the owner's choice on 2026-09-03: the need is an off-machine copy, and a
bundle satisfies it without a second hosted repo). Then A, after a
`pnpm pack:check` pass and a review of the `.ai/` history. History is never
rewritten. The bundle procedure, the artifacts produced, and their limits are
recorded in §9.5.

## 6. Sequencing

All six decisions are ratified (§5), so no workstream is gated on a decision.
The remaining gates are the CL reviews and the dependencies below.

```
W1(A) done ──┐
W2 done ─────┼──► W3 G1 (implements D3, D4) ──► W3 G2 ──► W3 G3 (staging, canary) ──► W5 Phase 3
             │
W1(B) G1/G2 (D2) ─────────────────────────────────────────────► W5 Phase 2 rewrite of 01 (can start now)
I358 ───► skill-doc edits (W5)
I359 ───► independent
W4 G1 (D1: registry terminal/pending + unfreeze path) ──► per-book, serialized; releases through W3 once it exists
D6 bundles created 2026-09-03 (§9.5) ──► owner moves them off-machine; re-bundle after each commit
```

- **Open as of 2026-09-03** (W3 and W7 have shipped; see I350 for live status): W5
  Phase 2 draft (I357); I358; I359; W4 G1 (I351, D1); W1(B) G1/G2 (I356 Phase B).
- **2026-09-05 (I368, I369):** the I368 parity audit measured that only 3 of 146 books
  were served from a Walgit-traced layer; I369 reconciles the 85 drifting packets to the
  owner's rules, re-releases all 86 through the runner, re-captures the 60 from storage
  and releases them as preservation releases, and emits the pointer `book_index` at
  activation. Its execution record is `tasks/cl0369_all_books_on_the_rail_task_plan.md`.
  **Done 2026-09-05 11:35 UTC:** 146 of 146 books served from Walgit-traced layers; final
  audit 86/86 and 60/60 reproducible; pointer 193 layers with a 145-entry `book_index`.
- W4 releases go through the W3 runner; releasing 60 books through the
  hand-manifest path would multiply the exact risk W3 closes. Read-only
  recovery preparation may proceed in parallel.
- Per D5, an independent Reviewer is assigned before I352, I356 Phase B, and
  I351 reach G3.

## 7. Verification standard

Every workstream is held to this, and evidence is recorded in the issue
thread:

1. **Test first.** Every behavioral change has a test that was run and seen
   failing against the previous implementation before the fix. A test that
   cannot fail is worse than no test — when a test is rewritten, re-verify it
   fails on the old code.
2. **Full suite.** `pnpm verify` passes (build + every package's tests +
   script tests). Baseline as of `f43f1ce`: exit 0, 789 node tests, 10 vitest
   suites, 0 failures.
3. **Live changes are probed before and after**, byte-for-byte where
   possible, and the probes are recorded. Absence of logs is not evidence of
   absence.
4. **Fault gates are exercised, not described.** Interrupt mid-sequence and
   show the system fails closed; prove rollback non-destructively.
5. **No credential value** appears in any test, log, doc, or command
   argument.
6. **Docs are exit evidence.** A change to a verb, route, header, or lane is
   not done until its authority doc is updated.

## 8. Operating constraints

1. Work in the primary worktree on `main`; no isolated worktrees or forks for
   this program.
2. Do not push `main` or the Walgit overlay without explicit instruction (D6).
3. Never delete repositories, source files, workspaces, assets, R2 objects,
   release layers, or recovery evidence. Access revocation is not deletion.
4. Copy before switching storage; retain the old copy until independently
   verified and retention is separately decided.
5. Never promote published notes, packets, or backups into source
   provenance; never invent or backdate a review.
6. Keep credentials and private source payloads out of tracked files,
   command arguments, URLs, logs, and issue records.
7. Re-observe external state before any mutation; the amended remediation
   strategy's dated observations are not permanent truth.
8. Deploy the Worker or Pages only from a tree containing the deployed
   lineage (`main` now does).
9. Commit messages carry no AI attribution (repo rule `01_git.md`); `.ai/`
   docs are committed only on explicit instruction.
10. Follow the CL workflow: issue row (generated ID), G1 → G2 → G3, atomic
    Notion transaction on every status change.

## 9. Handoff register

### 9.1 Identities

| Thing | Value |
| --- | --- |
| Repo / branch / HEAD | `/Users/pureicis/dev/infinity-notes`, `main`, `f43f1ce` |
| Session commits, oldest first | `d280735` perf reconciliation · `4134cee` docs consolidation · `e0385b5` release-record integrity · `f43f1ce` strategy execution records |
| Walgit checkout | `/Users/pureicis/dev/walgit`, `codex/i347-walgit-edge`, `20474c8` |
| R2 bucket | `carto-captures` (28,502 objects / 359 MB at containment) |
| Prefixes | reader `infinity-notes/`; Walgit `walgit/`; releases `infinity-notes/releases/`; pointer `infinity-notes/active-release.json`; lock `infinity-notes/releases/_private/active-release.lock.json` |
| Public dev-URL (now disabled) | `pub-b1e22bc2645547ed9442ae0050be4e0b.r2.dev` |
| Worker / Pages | `infinity-notes-api.dev-726.workers.dev` (`25b72560`, from `b3f78da`) / `ohmybeliefs.com` (`f19a70d4`, marker `b3f78da`) |
| MCP server | `infinity-notes-mcp.dev-726.workers.dev` |
| Edge / detached direct | `walgit-edge-production.up.railway.app` / `walgit-production.up.railway.app` |
| Catalog | 146 books; 86 staged; 60 frozen; 48 layers; last `i352-little-prince-241543fd-r1` (runner canary); 47 pre-chain records |
| Current generation | inventory `fb505f32b3f8cd8e869dfe00b97b02583a765361bc3c7ae448c17d8031c5ba93` · registry `9a73a1787ee7c78278ba323306327058b9d91dd373e9fa5cb55c52dcb1a3111d` · evidence `366d019c786bee544d2563f8764b20e0a901b57a2121e568e2104936950d0ad1` |
| Previous generation snapshot | `.infinity-notes/bookops/walgit-migration/snapshots/gen-ead7de54/` |
| Registry decision | `decided_at` 2026-09-01T09:45:00.000Z, owner Remy / catalog owner, `repair-now` = `the-infinity-machine` |
| Tracker | **Live status: I350 master program tracker (Notion).** Snapshot 2026-09-03: I347 done · I360 done · I348 Little Prince live, Doom Loop open · I352 staging-proven (prod deferred) · I356 Phase A done, Phase B open · I357 phases 0–1 done · I351/I358/I359 pre-G1 |

### 9.2 Where things live

| Concern | Path |
| --- | --- |
| Intake / owner gates | `scripts/walgit-publish/publish-from-walgit.mjs` |
| Release wave (current production path) | `scripts/book-rewrite/release-wave.mjs`, `scripts/book-rewrite/publish-book.sh` |
| Worker release routes and gates | `packages/worker/src/index.ts` (`/api/releases/*`, `stablePointer`, rebuild gate) |
| Worker record helpers | `packages/worker/src/release-records.ts` (+ `.test.ts`) |
| Six-record chain (unwired) | `packages/release-ops/src/client.ts`, `contracts.ts`; tests in `packages/release-ops/test/` |
| Release adapter (uncalled) | `scripts/walgit-publish/release-adapter.mjs` |
| Migration inventory / dispositions | `scripts/walgit-publish/migration-inventory.mjs`, `migration-dispositions.mjs`, `apply-migration-dispositions.mjs`, `capture-migration-evidence.mjs` |
| BookOps CLI | `packages/bookops/src/cli/index.ts`; typed resolver `src/domain/blockers.ts:190` |
| Publication authority | `packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md` (edit source, then `sync:cards` + `sync:projections`) |
| Knowledges | `.ai/knowledges/01`–`09` (index in README "Guides and References") |
| Legacy plans archive | `.ai/tasks/00_archive_legacy_plans/` |
| Strategies | `.ai/analyses/14_walgit_migration_gaps_remediation_strategy.md`, `.ai/analyses/12_docs_usage_docs_streamlining_strategy.md` |
| Walgit edge | `/Users/pureicis/dev/walgit/deploy/railway-edge/server.mjs`, `live-smoke.sh`; store config `walgit.railway.toml` |

### 9.3 Re-verification commands (all read-only)

```bash
# storage boundary
npx wrangler r2 bucket dev-url get carto-captures
npx wrangler r2 bucket domain list carto-captures
curl -sI https://pub-b1e22bc2645547ed9442ae0050be4e0b.r2.dev/walgit/repos/books/the-little-prince/manifest.pb | head -1   # expect 401

# live service
curl -s https://infinity-notes-api.dev-726.workers.dev/api/health
curl -s https://infinity-notes-api.dev-726.workers.dev/api/books | python3 -c 'import json,sys;print(len(json.load(sys.stdin)))'   # 146

# generation binding
node scripts/walgit-publish/migration-inventory.mjs --refresh --dry-run | grep inventory_sha256
node scripts/walgit-publish/migration-inventory.mjs --show-undispositioned   # exit 0, no output

# code health
pnpm verify
```

### 9.4 Backup (D6) — procedure, artifacts, and limits

Initial artifacts, created 2026-09-03T00:55Z in
`/Users/pureicis/backups/git-bundles/` and moved off-machine by the owner the
same day. Later bundles follow the procedure below and supersede these
without being recorded here individually:

| Bundle | Size | SHA-256 |
| --- | --- | --- |
| `infinity-notes_main-f43f1ce_2026-09-03T0055Z.bundle` | 15 MB | `3790216b387d889b600a6948bc875ed4da469d22faf50580ce3b2a183d007bf6` |
| `walgit_codex-i347-walgit-edge-20474c8_2026-09-03T0055Z.bundle` | 1.0 MB | `b818b0d148e526bdf75779ef2c594b69626a74ed7fbae344607c5cf0092660da` |

Proof performed on each: `git bundle verify` reports the bundle is
self-contained; every ref in `git for-each-ref` appears in
`git bundle list-heads` with an identical SHA (the infinity-notes bundle
additionally carries the three linked-worktree `HEAD` refs — a superset,
nothing missing); a fresh `git clone` from the bundle yields the same `HEAD`
as the worktree, 679 and 29 reachable commits respectively, and
`git fsck --full` reports no missing or broken objects (dangling trees only).

Procedure, repeatable after every commit:

```bash
B=/Users/pureicis/backups/git-bundles
cd /Users/pureicis/dev/infinity-notes
git bundle create "$B/infinity-notes_$(git rev-parse --abbrev-ref HEAD | tr / -)-$(git rev-parse --short HEAD)_$(date -u +%Y-%m-%dT%H%MZ).bundle" --all
git bundle verify "$B"/infinity-notes_*.bundle | tail -1        # expect "... is okay"
shasum -a 256 "$B"/*.bundle                                     # record with the copy
# restore rehearsal: git clone <bundle> /tmp/restore && git -C /tmp/restore rev-parse HEAD
```
Same for `/Users/pureicis/dev/walgit`.

**What a bundle cannot capture — each needs its own decision:**

- **Uncommitted files.** At bundle time: this document and the amended
  remediation strategy (untracked / modified under the `.ai/` commit rule),
  plus the coworker's untracked HTML and `.zcode` plans. Re-bundle after they
  are committed.
- **Gitignored runtime state.** `.infinity-notes/bookops/` (161 MB:
  disposition registry, evidence, journal, blockers, the generation snapshot,
  and 84 packet directories — 86 books are `already-staged`, but
  `the-little-prince` and `politics-as-a-vocation` were staged with their
  evidence under `examples/` rather than a `packets/` copy; those `examples/` trees have zero tracked files, so their evidence is in no bundle) and
  `.infinity-notes/source-cache/` (84 MB of private source bytes).
  Neither is in git by design. The BookOps root holds no source excerpts or
  secrets and can be archived to encrypted off-machine storage; the source
  cache holds private source payloads and must not leave the machine without
  an explicit confidentiality decision (constraint 6 in §8).
- **The book workspaces themselves.** `examples/` holds 156 book
  directories (1.1G) — the operator's canonical book roots, including
  notes, build evidence, and image manifests — and only
  12 files under it are tracked
  (age-of-thinking, demo-basic). By design
  (README: only sanitized examples are committed), so **no bundle carries any
  book workspace.** For the 86 staged books the Walgit packet in R2 is the
  durable copy; for the 60 frozen books the served R2 objects are. The local
  workspaces are still the only place the private `book-build/source-private`
  inputs exist, which is the same confidentiality question as the source
  cache.
- **Uncommitted work in linked worktrees.** Three exist
  (`task24-read-path`, `i348-two-book-epub-bookops`,
  `i332-bookops-execution-readiness`); their committed refs are in the
  bundle, their working trees are not.

### 9.5 Known gaps in this document's own evidence

- The Walgit repository census (88 repositories) and the "released /
  live-verified" lock state were observed by the original remediation author
  with authenticated access and have not been independently re-verified here.
- The token-authenticated edge smoke has not been run since containment.
- Cohort counts for the 60 frozen books are historical investigation
  evidence, not freshly re-proven per book.

## Non-goals

Unchanged from I347: feeds, shelves, curation JSON and homepage bookshelf
changes; accounts, comments, follows, reputation, in-app submission; mobile
app shells. Additionally out of this program: deleting or garbage-collecting
any stored object; pushing the Walgit overlay upstream; multi-tenant
contributor infrastructure beyond S1's trigger.

## Change log

**2026-09-03**: D6 executed as a git bundle rather than a mirror (owner's
choice); origin verified public and remote `main` verified at the July
commit; both repositories bundled, verified, and restore-rehearsed; §9.4
records the procedure, artifacts, and what a bundle cannot capture.

**2026-09-02 (decisions)**: all six decisions in §5 ratified by Remy — D1
option D, D2 option A, D3 option C, D4 option A, D5 option C, D6 option B
then A. §5 rewritten to carry the full option analysis with each choice;
§3, §4 and §6 updated so no workstream is gated on a decision; status set to
Authority.

**2026-09-02**: initial draft. Synthesizes the objective from the I347
architecture, the remediation and docs strategies, and the 2026-09-02 audits
and execution records; separates the six product/ownership decisions from
engineering scope; records handoff identities. Authorizes nothing by itself.
