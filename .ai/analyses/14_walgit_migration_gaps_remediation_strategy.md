<!-- ABOUTME: Records the remaining Walgit migration gaps and evidence-backed remediation strategy. -->
<!-- ABOUTME: Separates confirmed findings, proposed designs, completion gates, and unresolved prerequisites. -->

# Walgit migration: identified gaps and remediation strategy

**Date:** 2026-09-02 (amended 2026-09-02 after independent re-verification)

**Status:** Execution-ready remediation strategy; workstreams 1 (GAP-01
Phase A) and 2 (GAP-04) are **executed and verified on 2026-09-02** — see the
execution record in the evidence register. Workstream 3 (I352) is **built and
proven locally as of 2026-09-03** (G1 passed 2026-09-03; T1–T11 landed on main;
staging proof, production Worker deploy, pre-chain backfill, and canary remain,
each gated — see `tasks/cl0352_release_runner_task_plan.md` §Execution record).
Workstream 3's staging scope completed on 2026-09-03; its production
checkpoints are deferred by owner decision. Workstream 4 (I351) remains
issue-bound, and **GAP-05 (§8) is new on 2026-09-03**: 60 published books are
outside Walgit management, and the recommended preservation tier is not yet
execution-ready. Not a new production authorization for the remaining work. Every operational claim was independently re-verified on
2026-09-02 against live services, the tracker, and all relevant code baselines
(see the amendment block in the evidence register). Workstreams 1
(containment phase) and 2 carry exact commands, probes, gates, and rollback;
workstreams 3 and 4 carry corrected, named entry gates whose detailed plans
remain issue-bound (G1/G2) per the CL workflow. Approval checkpoints named
below still apply before any mutation.

**Scope:** The implemented I347 Walgit-powered Infinity Notes / BookOps system,
the I348 Little Prince production proof, and the remaining I351/I352 work.

**Inspected code baselines:** four baselines ground this strategy, not one.
Execution must not treat the primary worktree as the only code truth.

- Primary worktree: `8f2cd84bf8f27a3b6a18291241d4956d48c9d5bf` on
  `codex/i348-little-prince-publication`.
- Deployed production Worker/Pages: built from `perf/read-path-quick-wins`
  (tip `0494db4`) — Worker versions `623b02e5` then `9a70fabb`, Pages
  deployment `308b5427`, live-verified 2026-08-31 per that branch's
  `.ai/tasks/22`–`24` records. This code is not contained in the primary
  worktree baseline.
- Divergent release-ops implementation:
  `codex/i332-bookops-execution-readiness` (tip `ca4eeae`), 108 commits past
  the common merge-base `2f45d71`.
- Walgit checkout: `codex/i347-walgit-edge` (tip `20474c8`), 13 commits ahead
  of the `tobi/walgit` upstream, pushed nowhere.

**Issue ownership:** I351 owns legacy source recovery; I352 owns production
release-chain wiring (I352 reached `Building / G1 Passed` on 2026-09-03; I351
remains `Created / Before G1`). The storage exposure gap is owned by **I356**,
created on 2026-09-02 via the generated-ID convention. Tracker integrity note:
I351 and I352 record the same person as Owner and Reviewer. Program decision
D5 (2026-09-02) prescribed an independent Reviewer for issues whose G3 mutates
production state; on 2026-09-03 the owner decided explicitly to review as both
Owner and Reviewer for I352, superseding that rule for this program (recorded
in `analyses/13_walgit_migration_program_target_architecture.md` §D5).

## 1. Executive summary

The migration has delivered a working contribution and publication path, but
that does not mean every book is migrated or every security boundary is closed.
The 2026-09-02 read-only checks established:

| Boundary | Observed state | Meaning |
| --- | --- | --- |
| Live catalog | 146 books | Little Prince is present; Doom Loop is absent. |
| Walgit catalog staging | 86 `already-staged` books | Staging does not imply all 86 were re-released through the new production path. |
| Legacy workspaces | 60 `workspace-incomplete` books | Existing public content is preserved, but current reproducible source/workspace evidence is incomplete. |
| Walgit repository census | 88 repositories | 86 catalog repositories plus `contain-test` and `onboard-dry-run`. |
| Walgit coverage of the catalog (2026-09-03) | 86 of 146 books | Re-verified per slug against the production edge. The 60 without a repository are exactly the `workspace-incomplete` set; they are published but unmanaged. See GAP-05. |
| Recoverability of unmanaged public bytes (2026-09-03) | Complete for the 13 books with no local notes | Each is enumerable from R2 and retains its metadata, so preservation does not depend on the local workspace. |
| Staged-book classification provenance (2026-09-03) | 84 of 86 rest on a flat journal | The journal is never digest-verified when read and still binds the superseded inventory generation `b0c4ecc3…`. See GAP-05 and the evidence register. |
| Production content | 47 active release layers | The last layer is `i348-little-prince-241543fd-r1`. |
| Release lock | Released, `live-verified` | No publication is currently held open by that release. |
| Edge service | Health HTTP 200 | Functional service health, not proof of storage confidentiality. |
| Public R2 delivery | Was enabled on `carto-captures`, whole bucket; **contained 2026-09-02** | Exposure covered not only Walgit keys but the active-release pointer and the `infinity-notes/releases/_private/` lock record, all HTTP 200 unauthenticated. All three now return 401 with no content. |
| Deployed Worker | `perf/read-path-quick-wins` build (`9a70fabb`) | The live read path (pointer `book_index` support, caching tiers) is not in the primary worktree baseline; deploying from that baseline would regress production. |
| Saved inventory/dispositions | **Refreshed 2026-09-02** to the 146-book generation | Was bound to the earlier 145-book snapshot; now inventory, evidence, and registry all bind `fb505f32…`, with the same 60 incomplete IDs and the original owner decision carried forward verbatim. |

The recommended sequence is:

1. Close the public bucket exposure (Walgit store and control-plane objects)
   without deleting stored assets.
2. Refresh the inventory and disposition bindings as one consistent generation.
3. Implement I352 as a provenance-enforcing, crash-safe production runner, not
   merely a wrapper around existing commands.
4. Recover and migrate I351 books individually, while preserving unrecovered
   books as explicitly frozen legacy content.
5. Bring every published book under Walgit management through a preservation
   tier that fabricates no provenance and cannot reach a release (GAP-05,
   issue I360).

Multi-contributor scaling, release-layer read cost (partially deployed
already — see S2), typed blocker resolution, and reproducible local
integration are secondary workstreams. They must not delay confidentiality
containment.

## 2. Evidence boundaries and terminology

- **Observed:** directly established by read-only service checks, local records,
  or source inspection. Live observations below are dated, not permanent truth.
- **Recorded historical evidence:** established by earlier completion/recovery
  reports and not freshly re-proven for every book in this analysis.
- **Recommended:** a proposed remediation design; it is not yet deployed.
- **Execution-ready:** exact targets, authority, dependencies, tests, rollback,
  failure handling, and success criteria are specified and reviewed.
- **Walgit SHA:** the full Git commit identity. It identifies a packet commit;
  it does not by itself prove that another directory contains the same bytes.
- **Disposition:** an owner decision about how an incomplete book may continue
  to be served and whether future writes are permitted. It does not create
  missing source evidence.
- **Conditional write / compare-and-swap:** a write accepted only if the remote
  object still has an expected identity, such as its ETag. This prevents a
  concurrent writer from silently replacing newer state.

I347's recorded G3 passage covers its accepted functional cutover scope. It
does not invalidate the subsequently observed public-storage exposure or turn
the I351/I352 follow-ups into completed work. At the 2026-09-02 status check,
I347 was `In Review / G3 Passed`; I351 and I352 were `Created / Before G1`. On
2026-09-03 I352 is `Building / G1 Passed` with G2 submitted for review. Notion
remains authoritative for current workflow state.

## 3. Non-destructive operating constraints

1. Work in the primary Infinity Notes worktree and existing local Walgit
   checkout. Do not create an isolated worktree or fork for this work.
2. Do not push the Walgit overlay upstream without a new explicit instruction.
3. Do not delete existing repositories, source files, book workspaces, assets,
   R2 objects, release layers, or recovery evidence.
4. Separate access revocation from data deletion. Disabling public delivery is
   an access change; the objects remain stored.
5. Copy before switching storage. Preserve the old copy privately until the
   replacement is independently verified and retention is separately decided.
6. Never promote published notes, Git packets, or derived backups into original
   source provenance.
7. Preserve real reviewer identities, original decisions, and review times.
   Rebinding evidence is not permission to invent or backdate an approval.
8. Keep credentials and private source payloads out of tracked documents,
   command arguments, public URLs, logs, and issue records.
9. Re-observe external state before implementation. This analysis authorizes no
   Cloudflare, Railway, Notion, deployment, or Git integration mutation.
10. Do not deploy the Worker or Pages from any branch that does not contain the
    deployed `perf/read-path-quick-wins` lineage (Worker `9a70fabb`, Pages
    `308b5427`). A deploy from the primary worktree baseline would silently
    roll back the live caching and pointer-index read path.

## 4. GAP-01 — Public bucket exposure: Walgit store and platform control-plane objects

**Recommended priority:** P0 confidentiality containment.

### Situation

The public edge controls Git requests, and the Walgit service's direct public
Railway domain was removed at cutover. This is now live-proven, not merely
intended: on 2026-09-02 `walgit-production.up.railway.app` returned Railway's
unattached-domain fallback (`x-railway-fallback: true`, body
`{"status":"error","code":404,"message":"Application not found"}`), while the
edge `walgit-edge-production.up.railway.app` served its own service
(`www-authenticate: Bearer realm="walgit"`). In-repo evidence had only shown
cutover intent plus the smoke suite's direct-URL assertions being made
conditional in `1e1ff31`; the fallback header is the missing dashboard-state
proof.
Walgit's configured S3 backend is nevertheless `carto-captures`, prefix
`walgit/`, which shares a bucket with reader content and with the platform's
release control plane.

Read-only checks on 2026-09-02 (repeated during this amendment) confirmed:

- Public dev-URL delivery is enabled for the whole bucket at
  `https://pub-b1e22bc2645547ed9442ae0050be4e0b.r2.dev`
  (`wrangler r2 bucket dev-url get carto-captures`); no custom domains are
  attached (`wrangler r2 bucket domain list carto-captures`); the bucket holds
  28,502 objects / 359 MB.
- `walgit/repos/books/the-little-prince/manifest.pb` returns HTTP 200 with the
  432-byte protobuf body. The Walgit protobuf contract includes log-segment
  keys and live pack checksums; pack object paths are derived from those
  checksums (`wal/<checksum>.pack` per the proto and
  `walgit-proto/src/lib.rs`).
- `infinity-notes/active-release.json` (the routing pointer) and
  `infinity-notes/releases/_private/active-release.lock.json` (the release
  lock record, under a prefix literally named `_private`) also return HTTP 200.

The exposure is therefore the entire bucket: the Walgit store, reader content,
and the release control-plane records. The control-plane records carry release
ids, digests, and etags — no credentials — but they are not reader content and
were never meant to be public.

### Complication

Git-service authentication does not protect direct reads of backing objects.
Lack of a public bucket listing is not confidentiality when a known manifest
key provides object locators. This is confirmed exposure of a manifest, a
structurally supported route to referenced objects, and the release
control-plane records; it is not evidence that a third party actually
downloaded repositories or that credentials were leaked.

Copying Walgit to a private bucket alone would leave the original public copies
exposed. Disabling the shared bucket's public URL required a consumer audit;
that audit is now complete for every in-repo surface (see Q1 below).

### Questions and answers

1. **Which consumers depend on direct public bucket URLs?** Answered for all
   in-repo surfaces on 2026-09-02: an exhaustive search of both repositories
   found zero references to the bucket's public URL — the only `r2.dev` string
   anywhere is a synthetic fixture in `backup-book-build.test.mjs:75`. Reader
   delivery flows through the Worker's R2 binding; the frontend calls the
   Worker API (`VITE_API_URL`); Pages serves its own static assets; published
   example content contains no public-URL references; the backup tooling
   refuses publicly exposed buckets by design (`backup-book-build.mjs`).
   Residual unknown: out-of-repo hotlinks (bookmarks, external embeds). No
   evidence any exist; treat a post-containment discovery as a decision to
   record in the issue, not a silent re-enable.
2. **Can public delivery be disabled immediately?** Yes. It is a single
   reversible operation, and no custom domain provides an alternate public
   binding (verified empty on 2026-09-02).
3. **How do we establish a durable private storage boundary while retaining
   all existing objects and recoverability?** Phase B below; strategy fixed,
   exact store target still a decision.

### Alternatives

| Option | Pros | Cons / limitation |
| --- | --- | --- |
| Disable public delivery on the shared bucket (selected, Phase A) | Fastest access containment; no object deletion; authenticated S3 and Worker bindings remain separate access surfaces; audit already complete for in-repo surfaces. | Whole-bucket switch; any undiscovered external hotlink breaks (accepted — see Q1). |
| Copy Walgit to a dedicated private bucket, then close the old public path (Phase B) | Clear long-term separation; limits future public-content configuration mistakes; supports bucket-scoped credentials. | Requires consistent copying, a write/maintenance pause, parity checks, and closure of the old public path. Copying alone is insufficient. |
| Add protection only to the edge or a custom domain | Could improve those particular routes. | Does not protect an enabled r2.dev URL; not a remediation for the observed bypass. |

**Recommendation:** contain access first (Phase A, execution-ready), then
establish dedicated private Walgit storage (Phase B, issue-bound plan).
Cloudflare's documentation confirms that public r2.dev access exposes bucket
contents and must be disabled when relying on other access controls. This
recommendation does not require deletion of the exposed objects.

### Phase A — containment (execution-ready)

Entry gate: the issue row exists (generated ID read and applied) and Remy has
approved this amended strategy.

1. Re-observe the dated facts:
   `wrangler r2 bucket dev-url get carto-captures`,
   `wrangler r2 bucket domain list carto-captures`, and HTTP status probes of
   the three known keys (manifest, pointer, `_private` lock). If any differ
   from the amendment observations, stop and re-analyze.
2. Capture the baseline: `wrangler r2 bucket info carto-captures`
   (object count/size), the dev-url output, status and `Content-Length` of the
   three probe keys, the `/api/books` count (146 at amendment time), one book
   note read through the Worker, and an HTTP 200 from the Pages site. All
   read-only.
3. Contain: `wrangler r2 bucket dev-url disable carto-captures`.
4. Verify containment: the three probe keys no longer return object content
   (allow brief edge-cache propagation and re-probe until stable);
   `dev-url get` reports disabled; the custom-domain list is still empty.
5. Verify service: `/api/books` still returns the full catalog through the
   Worker; a sample note and asset load; the Pages site loads; authenticated
   Git through the edge still works (run the existing
   `deploy/railway-edge/live-smoke.sh` from the Walgit checkout).
6. Assess exposure with available logs and private repository inspection.
   r2.dev serves us no access logs — record that telemetry absence
   explicitly; absence of logs is not proof of no access. Rotate credentials
   only if evidence establishes exposure, rather than claiming all secrets
   were leaked or that rotation repairs public object access.
7. Rollback: `wrangler r2 bucket dev-url enable carto-captures` restores the
   prior state exactly — only on Remy's explicit instruction recorded in the
   issue, never silently as an availability shortcut.

### Phase B — dedicated private Walgit store (strategy fixed, plan issue-bound)

1. Inventory the full Walgit store, not just `.pack` files: manifests, logs,
   policies, indexes, checkpoints, and any other required store objects must
   be accounted for.
2. Pause Git writes and background store maintenance during the consistent
   snapshot/final synchronization boundary. Prevent simultaneous old/new
   writers.
3. Copy into a bucket with no public delivery binding; verify exact object
   coverage, lengths, hashes, and repository refs. Treat ETags as concurrency
   evidence, not a universal substitute for content SHA-256.
4. Switch Walgit storage configuration and appropriately scoped credentials;
   verify cache/store identity, authenticated clone, a bounded canary push,
   policy denials, and reader independence.
5. Retain the old copy privately. Storage deletion/garbage collection is
   outside this remediation.

### Completion and rollback gates

- The known manifest, pointer, and `_private` lock URLs do not return object
  content publicly; log and pack URLs derived from the manifest do not either.
- After Phase B, the new store has no public r2.dev or custom-domain exposure.
- Required objects and repository refs match the recorded baseline; any canary
  delta is explicit and accounted for.
- Authenticated owner/contributor operations behave as intended; hostile paths
  remain denied.
- The live catalog, notes, assets, Pages, and chat still work — verified
  against the deployed Worker build (constraint 10), not the primary worktree.
- Rollback restores service against a verified private store. It must not
  silently re-enable the public exposure as an availability shortcut.

**Readiness:** Phase A is **executed and live-verified on 2026-09-02** under
issue I356 (see the execution record in the evidence register). Public
delivery is disabled; the three known probe keys return HTTP 401 with no
object content; reader, asset, Pages, chat, and edge paths verified
unaffected; no object was deleted. Phase B's store target is decided (program
architecture D2: dedicated private bucket, bucket-scoped token minted by the
owner, old copy retained); it still needs its issue-bound plan under the same
issue.

## 5. GAP-02 — Production orchestration and provenance enforcement

**Owner:** I352 — production wiring of the immutable release chain.

### Situation

What actually exists, verified at the primary baseline on 2026-09-02:

- **Working and used in production:** Walgit intake and owner gates
  (`scripts/walgit-publish/publish-from-walgit.mjs`, stopping at
  `awaiting-production-approval` — the seam is at line 190 — and deleting the
  disposable packet checkout in its `finally`), release-wave planning
  (`scripts/book-rewrite/release-wave.mjs`), the Worker's
  lock/upload/activate/verify endpoints, `scripts/book-rewrite/publish-book.sh`
  with its live-verification steps, and a manual Pages deployment step.
- **Existing but not wired:** the dependency-injected release adapter
  (`scripts/walgit-publish/release-adapter.mjs`) has zero production callers
  and no real implementations of its `deployPages`/`liveVerify`/`targetVerify`
  effects; `packages/release-ops/src/client.ts` (the six-record immutable
  release model) is excluded from the package build (tsup bundles only
  `curation.ts`) and is imported by nothing outside its own tests.
- **Broken:** `scripts/bookops-campaign/publish.sh` emits a manifest with no
  `source_provenance` key and has been rejected by the planner since commit
  `931d11f` (2026-08-31). The working path's release manifest is
  hand-authored; no tool emits it from the approved packet.
- **Dead:** `persistReleaseRecord`, `computeTargetInventorySha256`, and
  `releaseRecordExists` in `packages/worker/src/release-records.ts` have zero
  call sites.

### Complication

The intake path ends without any durable machine-readable handoff to the
planner: the packet checkout is deleted, and the manifest naming the book
directory is written by hand. The planner validates the manifest's Walgit
provenance fields for shape only (exact key set, slug match, 40-hex `sha`,
64-hex `packet_sha256` — `release-wave.mjs:143-166`); nothing anywhere fetches
that commit or proves the supplied directory's public bytes derive from it.
The plan's content bindings (`expectedInventory`, `imageManifestSha256`) are
computed from the same supplied directory, so they bind the plan to the
directory, not the directory to the packet.

This is a missing mechanical guarantee, not evidence that an already published
book has incorrect bytes. An integrated runner must close this boundary rather
than automate an unverified handoff between directories.

Static inspection also identified correctness work that must be addressed
before wiring these components into production:

| Finding at the primary baseline | Location | Status | Required correction |
| --- | --- | --- | --- |
| `persistReleaseRecord` checks `head` then performs an unconditional `put` | `packages/worker/src/release-records.ts` | **Fixed 2026-09-02** (`e0385b5`) — conditional put, race test | Use atomic create-if-absent (the primitive already exists in the same Worker: `onlyIf: {etagDoesNotMatch: '*'}`); exact replay succeeds only when existing bytes match; conflicting bytes fail. |
| `computeTargetInventorySha256` reads objects as text | `packages/worker/src/release-records.ts` | **Fixed 2026-09-02** (`e0385b5`) — hashes bytes; UTF-8 collision test | Hash raw binary bytes, including non-text assets (the correct `arrayBuffer` pattern already exists in `/api/releases/inventory`). |
| `readActiveLock` reads the content-pointer key | `packages/worker/src/release-records.ts` | **Fixed** by the perf reconciliation (`d280735`), which independently matched i332's fix. Was confirmed at the primary baseline; there `/api/releases/status` can only report `state: "unknown"` and the break-glass rebuild gate requiring `state === 'held'` can never legitimately pass. Note: the deployed perf lineage contains `9a7ca43`, which reads the real lock for status — the live `"unknown"` observed on 2026-09-02 may therefore reflect a legacy lock-record shape rather than this defect; Phase A step 1 re-probes it. | Read the actual lock store (`.../_private/active-release.lock.json`) and validate it with the existing `parseReleaseLock` contract. The working `/api/releases/lock` route is a separate implementation; this finding does not mean that route is broken. |
| `reconstructClosure` validates record shapes without fully validating the predecessor/hash graph | `packages/release-ops/src/client.ts` | **Fixed 2026-09-02** (`e0385b5`) — hash graph, identity, and closure bindings verified; three tamper tests | Recompute record digests and verify release identities, references, ordering, required predecessors, and closure consistency. `codex/i332` already implements predecessor-hash verification — reconcile, do not reimplement. |
| Pre-activation lock assertion also checks the old content pointer | `packages/worker/src/index.ts:193-221` | Narrower than first recorded: post-activation resume to closure **does** work through the disposition-specific branch of `/api/releases/lock/release`; what breaks after a legitimate activation is re-running `assert`/`verify`/`acquire`/`upload` | Define distinct pre-activation and post-activation checks for the remaining paths; a legitimate activation must not break the wave's `verify` command. |

Adjacent defects the runner design must also close (same inspection):

- `closeRelease` defeats its own compare-and-swap by reading the expected
  value inside the call (`release-ops/src/client.ts:297-301`).
- `applyInventory` checks lock ownership by substring search over the raw lock
  JSON (`client.ts:156`) and writes Buffer content through a string `put` as
  latin1 (`client.ts:160`) — a second binary-corruption vector.
- Closure records persist a literal `self_sha256: "pending"` that
  `closureReference()` will hand back as a digest (`client.ts:281`,
  `contracts.ts:144`).
- `reconstructClosure` unconditionally requires `release/live-verification`,
  so a legitimate `rollback-verified` closure can never be reconstructed.
- `book.directory` bypasses the `safePath` check every other manifest field
  gets (`release-wave.mjs:61`).
- A second head-then-put race exists in `packages/worker/src/storage/r2.ts:52-58`.

Test reality: none of the five findings has failing-test coverage today, and
`release-hardening.test.ts` masks the `readActiveLock` finding by setting
`ACTIVE_RELEASE_POINTER_KEY` to a lock-shaped path in its test env — fixing
that conflation is itself a required correction. The release-ops in-memory
remote implements `putIfAbsent` atomically, so it cannot catch check-then-put
races by construction.

**Reconciliation entry gate (blocking, named):**
`codex/i332-bookops-execution-readiness` carries 108 commits past merge-base
`2f45d71`, including a reworked release-ops client (a
`putIfAbsent`/`compareAndSwapPointer` remote interface, predecessor-verifying
`reconstructClosure`, and new `planRelease`/`beginRelease`/`abortBeforeApply`
phases) and a ±63-line divergent `release-records.ts`. I352's G1 must pick the
canonical implementation and fold the corrections above into it; designing
against the primary baseline alone duplicates work already done there.

**Compatibility baseline (blocking):** the deployed Worker is the
`perf/read-path-quick-wins` build (`9a70fabb`); its pointer schema tolerates
an optional `book_index` (currently absent from the live pointer) with that
branch's tasks/22 Phases 2–3 still pending. I352's record and pointer schema
decisions must stay compatible with the deployed contract, not with the
primary worktree's Worker.

### Question

Should we wrap the existing commands, or build a runner that enforces their
shared provenance, persistence, and recovery contracts?

### Answers and alternatives

| Option | Pros | Cons |
| --- | --- | --- |
| Shell wrapper around existing commands | Small initial change; fewer manual commands. | Does not by itself enforce packet-to-inventory lineage, durable replay, or complete remote chain validation. |
| Integrated provenance-enforcing runner | One release identity from verified packet to closure; machine-verifiable retries and recovery. | Larger design/test effort; requires explicit compatibility with current releases and locks. |
| Immediate replacement of the existing production protocol | Removes transitional paths sooner. | Unnecessary migration risk before concurrency, replay, rollback, and compatibility are proven. |

**Recommendation:** implement the integrated runner incrementally, retaining
the current verified production behavior until the new protocol passes staging
and an authorized canary.

### Target design

1. Fetch the exact approved Walgit SHA and inspect the packet before checkout.
2. Bind private source, rights, and human review evidence through the existing
   owner gate sequence.
3. Build public release artifacts directly from the verified packet. If a
   derived workspace is required, verify a deterministic transformation and
   its output inventory; do not fall back to mutable `examples/` content.
4. Bind packet digest, source identity, relevant review/evidence digests,
   validator version, frontend commit, and output inventory into one release
   identity. A human decision stays bound to what that human actually reviewed.
5. Persist plan, target verification, activation, Pages verification, live
   verification, and closure records, with an explicitly designed rollback
   branch. Remote historical records are immutable; the local journal is a
   resumability aid, not sole proof of completion.
6. Use conditional writes for immutable-record creation and exact lock/pointer
   ownership for mutation and closure. Do not release another run's lock.
7. Verify actual predecessor record bytes during replay. Missing, reordered,
   substituted, cross-release, or conflicting records must fail closed.
8. Resume from observed remote state after every interruption, including the
   activation-to-Pages and closure-to-BookOps-event boundaries.
9. Preserve old releases as explicitly recognized historical evidence. Do not
   fabricate a new six-record history for events that were never recorded.

### TDD and rollout gates

- Changed local workspace after packet approval cannot alter release bytes.
- Changed packet or reviewed evidence invalidates the proposed release.
- Binary fixtures preserve exact content hashes.
- Concurrent immutable-record writers yield one winner; identical retry is
  idempotent and conflicting retry is rejected.
- Crash tests cover every side effect and record boundary, not just successful
  state transitions.
- Forged or incomplete predecessor chains cannot reconstruct closure.
- Post-activation resume verifies the actual activated pointer and held lock.
- Pages/live failure retains an explicit incident state and recoverable lock.
- Rollback preserves all old layers and proves routing, catalog, Pages, and
  reader behavior before terminal closure.
- Staging, one authorized production canary, exact rerun, and live verification
  pass before widening use.
- Each of the five findings and each adjacent defect gets a RED test first;
  the `release-hardening.test.ts` pointer/lock key conflation is corrected so
  the suite can actually catch the `readActiveLock` class of defect.

**Readiness:** the strategy, the named reconciliation entry gate, and the
deployed-Worker compatibility baseline are now exact, and the two design
decisions this gap waited on are made (program architecture D3: grandfather
the 47 existing releases through explicit `release/pre-chain` records; D4: two
rollback topologies, abort-before-apply and post-activation). Still
issue-bound: I352's reviewed G1 architecture implementing them, exact
schemas, and G2 test-first implementation/rollout plan. Its issue objectives are not a finished
execution plan.

## 6. GAP-03 — Recover and migrate the 60 frozen books

**Owner:** I351 — legacy source recovery and current-contract re-intake.

### Situation

All 60 physically incomplete books have recorded `legacy-frozen-live`
dispositions. Their existing public assets remain available. The recorded
recovery investigation identifies the following cohorts:

| Cohort | Count | Recorded starting point |
| --- | ---: | --- |
| Bounded local remediation | 1 | `the-infinity-machine`; remaining semantic, rights, review, and handoff work. |
| Historical source roots | 14 | Old source locators/per-file evidence exist; current authorization and intake must be established. |
| Located raw-source collections | 3 | `great-mental-models`, `nexus`, and `poor-charlies-almanack`; old output is not proof of current source identity. |
| No evidenced local source candidate | 42 | Source acquisition/recovery remains an external-input dependency. |

These cohort details are historical investigation evidence. Reconfirm the
per-book locators and authorization state when starting recovery; do not assume
every old source remains present or authorized. (Registry facts re-verified
2026-09-02: 60 entries, all `serving_disposition: legacy-frozen-live`;
`repair-now` = `the-infinity-machine`; decided 2026-09-01T09:45Z by Remy as
catalog owner; the evidence report names I351 as successor issue.)

### Complication

A preservation disposition does not make a book reproducible. Existing public
notes and derived backups cannot substitute for original source material or
genuine human acceptance. The 42 missing candidates prevent an honest promise
of fully migrating every book immediately.

### Question

How can recovery make useful progress without fabricating provenance or risking
the existing public collection?

### Answers and alternatives

| Option | Pros | Cons |
| --- | --- | --- |
| Wait until all 60 sources are available | Uniform batch starting point. | Blocks repairable books on unrelated missing inputs. |
| Treat current public notes as recovered source | Superficially fast. | Invalid provenance and circular verification; rejected. |
| Recover by cohort, release one book at a time | Progress on available evidence, bounded risk, truthful residual state. | Requires a maintained per-book roster and real editorial/reviewer capacity. |

**Recommendation:** cohort-based recovery with serialized production releases.

### Per-book sequence

1. Preserve the current public note/asset snapshot, private artifacts, and
   rollback identity. Do not overwrite the baseline with proposed recovery.
2. Establish the exact source candidate and required private-processing
   authorization before new source-byte reads.
3. Run current-contract intake and deterministic source finalization.
4. Treat existing notes as candidate editorial work. Reverse-map and review
   them against the recovered source; do not label them source material.
5. Rebuild or repair mapping, coverage, claims, concepts, threads, decoder
   records, visual evidence, rights, and Welcome navigation.
6. Obtain genuine hash-bound gap/decoder/editorial decisions. Preserve original
   reviewer identity and any authorized recorder provenance.
7. Compare the proposed public result with the frozen snapshot. Explain and
   review material changes; block unexplained content or asset loss.
8. Stage and release through Walgit using a new immutable replacement layer.
9. Verify public parity, Pages, reader/search/assets/chat, and closure before
   advancing to the next production release.

### Completion gate

A recovered book has current reproducible source evidence, canonical passing
gates, a verified Walgit packet, and a live-verified replacement. A book still
missing source remains explicitly frozen and is **not counted as recovered or
fully migrated**. Preservation can be complete while source recovery is not.

**Readiness:** the recovery workflow and cohorts are concrete, and the
end-state question for the 42 books without a source candidate is decided
(program architecture D1: terminally frozen by default, with a defined unfreeze
path that re-enters a book through the standard per-book sequence when a
lawful source and authorization appear). Exact source inputs,
candidate-bound authorization, reviewer work, per-book plans, and the
registry's terminal/pending distinction remain necessary. I351 is not yet an
execution-ready plan for all 60 books.

## 7. GAP-04 — Stale inventory and disposition bindings

**Recommended priority:** early, bounded bookkeeping correction after urgent
confidentiality containment.

### Situation

The last applied inventory covers 145 books: 85 staged and 60 incomplete. The
2026-09-02 dry run covers 146: 86 staged and the same 60 incomplete IDs. Little
Prince's closure/staging evidence accounts for the new staged book.

### Complication

The saved disposition registry's `inventory_sha256` names the old snapshot.
Equality of the 60-book ID set does not validate a registry against a different
inventory hash. A zero-row result against the old saved pair must not be
reported as fresh current-catalog verification.

### Question

Can we preserve the existing owner decisions while updating their inventory
binding safely and consistently?

### Answers and alternatives

| Option | Pros | Cons |
| --- | --- | --- |
| Edit only `inventory_sha256` | Minimal file edit. | Bypasses evidence revalidation; rejected. |
| Generate a new matched inventory/evidence/registry generation | Preserves old evidence and makes the changed binding auditable. | Needs coordinated promotion and crash recovery for the matched records. |
| Defer refresh until legacy recovery ends | Avoids immediate bookkeeping work. | Leaves the operational snapshot stale for an unbounded period. |

**Recommendation:** regenerate and verify a matched generation, retaining the
original decisions rather than inventing new reviews.

### Refresh sequence and gates (execution-ready)

The promotion mechanism is selected: **snapshot-then-overwrite at the
canonical paths.** Rationale: `validateDispositionRegistry` hard-fails on any
inventory-digest mismatch (`migration-dispositions.mjs:218`), and
`undispositionedEntries` validates before reporting, so every intermediate
state of an interrupted promotion refuses to answer rather than reporting a
stale zero. A generation-pointer scheme would add tooling that this verified
fail-closed binding already makes unnecessary. All artifacts live in
`.infinity-notes/bookops/walgit-migration/` (gitignored, mode 0600).

1. Snapshot: copy `inventory.json`, `disposition-evidence.json`, and
   `dispositions.json` into `snapshots/gen-ead7de54/`, preserving mode 0600.
   Restoring these three files is the entire rollback.
2. Regenerate the inventory. First
   `node scripts/walgit-publish/migration-inventory.mjs --refresh --dry-run`
   must reproduce `fb505f32…` (it did during the amendment; a different digest
   means the catalog moved again — stop and re-diff before proceeding). Then
   rerun with `--apply`.
3. Capture fresh evidence:
   `node scripts/walgit-publish/capture-migration-evidence.mjs
   --inventory .infinity-notes/bookops/walgit-migration/inventory.json
   --output .infinity-notes/bookops/walgit-migration/disposition-evidence.json
   --api-url https://infinity-notes-api.dev-726.workers.dev --issue I351`.
4. Diff old vs new evidence per book — IDs, physical classes,
   source/candidate evidence, public snapshot hashes, and future-write
   policies, not just totals. Expected outcome: the same 60 incomplete IDs and
   one additional `already-staged` entry (`the-little-prince`). Any per-book
   change beyond the inventory binding stops the refresh for a fresh owner
   decision.
5. Rebind the registry, carrying the original decision forward verbatim:
   `node scripts/walgit-publish/apply-migration-dispositions.mjs
   --decided-at 2026-09-01T09:45:00.000Z --owner Remy
   --owner-role "catalog owner" --repair-now the-infinity-machine
   --evidence <evidence path> --inventory <inventory path>
   --output .infinity-notes/bookops/walgit-migration/dispositions.json`.
   The original `decided_at` and owner are passed unchanged because the
   decision content is unchanged; if step 4 found changes, this step instead
   requires a new decision and a new timestamp.
6. Prove zero undispositioned IDs against the fresh pair
   (`migration-inventory.mjs --show-undispositioned`) while retaining all 60
   physical gaps, and prove an exact `--refresh --dry-run` rerun reproduces
   the new digest unchanged.
7. Fault gates: interrupting between steps 2 and 5 must leave
   `--show-undispositioned` failing closed on the binding mismatch, and
   restoring the step-1 snapshot must return every check to the pre-refresh
   state. No public book bytes change at any point.

**Readiness:** **executed and verified on 2026-09-02.** The full sequence ran
as written: snapshot captured, digest gate passed before applying, fresh
evidence captured, per-book comparison found zero field changes across all 60
books, the original decision was carried forward verbatim, and every gate
including the fault gates passed. Details in the evidence register.

## 8. GAP-05 — Published books outside Walgit management

**Owner:** I360 — bring every published book under Walgit management. Carved
out of I351's recovery scope on 2026-09-03 because registration is distinct
from source recovery; I351 keeps the source-recovery work. The `preserved/`
namespace is accepted (2026-09-03).

### Situation

Observed 2026-09-03, all read-only:

| Fact | Evidence |
| --- | --- |
| 86 of 146 published books have a Walgit repository; 60 have none | per-slug `git ls-remote` against the production edge for all 146. The split is exactly the inventory classification with no exception in either direction. A first parallel scan produced false negatives under concurrency; the figure above is the serial re-check with retries |
| All 146 serve from `ohmybeliefs.com` | catalog, previews and reading routes return 200, including for unregistered books |
| Only two code paths read a book repository | the intake gate (`publish-from-walgit.mjs`) and release custody (`release-ops/src/custody.ts`) |
| The 60 hold 10.6 MB of notes across 3,805 files, plus 19.2 MB of assets | local measurement; a staged repository costs ≈268 KB on the server |
| 13 of the 60 have no local notes, and all 13 are fully recoverable from R2 | each has `_previews.json` enumerating 31–123 notes and a `meta.json`; one book was fetched exhaustively, 31 of 31 present |
| Each of the 60 already carries a live snapshot recorded 2026-09-01 | `disposition-evidence.json`: per-note digests, previews digest, catalog-row digest, per-asset status. 5,182 notes and 56 assets, of which **21 already return 404** |
| No book of the 60 is recovery-ready | all 60 carry `source_candidate_evidence_sha256: null`; 59 are `source-recovery-required`, 1 is `repair-now`. The cohort counts in GAP-03 are historical investigation, not registry state |
| 59 of the 60 have no BookOps scope at all | only `the-infinity-machine` has an event; for the rest a registration event would be the scope genesis |

### Complication

The packet contract cannot express these books, and the obstruction is
structural rather than a matter of effort. The rights mirror is **derived**
from the source manifest's candidates, so no source manifest yields an empty
grant list, which fails a non-empty check that carries no mode parameter and
therefore applies to every packet. Satisfying it would require inventing a
source candidate, which §3 constraint 6 and GAP-03's rejected option both
forbid. This was confirmed directly: a content-only tree is refused by
`validatePacketTree` in both contributor and operator mode.

The consequence today is that 60 published books are unmanaged. Their only
copy is the live R2 bucket, they have no version history, and they have no
integrity binding more recent than the 2026-09-01 snapshot. Separately,
`backup-book-build.mjs` excludes `source-private` from its R2 backups on the
stated assumption that source is re-obtainable, which is now known to be false
for 59 books.

### Question

How can every published book come under Walgit management without fabricating
provenance, and without creating any path by which a book that cannot prove
its lineage could reach a release?

### Answers and alternatives

| Option | Pros | Cons |
| --- | --- | --- |
| Recover source first; register only conforming books (status quo) | No new machinery; one tier and one meaning | Leaves 60 books unmanaged indefinitely. 59 have no fingerprinted candidate, so for most the wait has no end date |
| Relax the packet contract so the 60 pass | Cheapest to write | `validateGrantMirror` has no mode parameter, so relaxing it relaxes every packet. Destroys the gate that makes staging meaningful. Rejected |
| A third source-provenance kind threaded through the release lane | One vocabulary end to end | ≈45 change sites across the Worker, release-ops, the planner, two inline shell guards and their tests; the three existing provenance validators have already drifted apart; and it adds an acceptance path to the very lane that must refuse. Rejected on risk |
| **Preservation registration, outside the packet contract and outside the release lane** | One registry for all 146; no fabricated evidence; refusal at release is by construction rather than by new checks; the release lane is untouched | A new record kind and tool; two visible tiers to explain |

**Recommendation:** preservation registration. Its decisive property is that
safety comes from the *absence* of a path rather than from added refusals. A
preservation tree cannot pass `validatePacketTree`, so the intake job stops at
its second gate, no dossier is emitted, and the runner cannot start.

### Target design

1. **A separate namespace.** Repositories live at `preserved/<slug>.git`, not
   `books/<slug>.git`. Intake and custody resolve the `books/` namespace, so a
   preservation repository is unreachable from the release lane by URL and not
   merely by validation.
2. **Repository contents.** `notes/`, `meta.json`, `assets/` where bytes exist,
   and one top-level `PRESERVATION.json`. The absence of `book-build/` and
   `rights/` makes the tier evident on inspection.
3. **The record states only what is true.** `PRESERVATION.json` carries
   `schema_version`, `kind: "walgit/preservation-record"`, the book id, the
   exact R2 keys and pointer generation the bytes came from, the 2026-09-01
   `live_snapshot_sha256` it reconciles against, per-note digests, per-asset
   presence including the known 404s, the absent-evidence list naming the
   source manifest, unit map, coverage ledger, rights grants and handoff, and
   an explicit non-claim: these are published outputs, not source, and the
   record asserts no rights position.
4. **One BookOps event per book**, content-addressed, `payload_type:
   walgit-preservation-registered`, in scope `presentations/<slug>`. The scope
   name must satisfy the slug pattern; `__external_catalog__` already
   demonstrates that a non-conforming scope makes the whole chain unreadable to
   the `walgit-publish` reader.
5. **Enforcement is the absent path, plus one regression guard** asserting that
   a preservation tree is refused by `validatePacketTree` in both modes and
   that no dossier can be derived from it.
6. **Promotion only through recovery.** A preservation record is superseded by
   a real packet when I351 recovers a book's source; it is never upgraded in
   place, and it never becomes evidence for a release.

### What this deliberately does not do

- **It does not restore the protection that was lost.** The audit that binds
  recorded excerpts to real source text cannot run without source: removing
  `source-private` from a real packet produced 795 hard `missing-source-file`
  failures. Whether published notes reproduce copyrighted wording is a
  two-sided comparison and one side is gone; the only tool that measures it has
  no caller and exits when the source glob is empty. What still runs on
  published notes is formatting hygiene, not a rights check. Registration
  therefore improves custody of the bytes and changes nothing about rights.
- **It does not implement D1.** The registry has no terminal/pending
  distinction, its entry fields are a closed set that throws on an unknown
  field, and only 30 of the 60 have a registry record at all. I351's G1 still
  owns that decision.
- **It does not change any serving disposition.** All 60 remain
  `legacy-frozen-live`.

### Execution sequence

1. **Reconcile, read-only.** For each of the 60, assemble the published byte
   set from disk where present and from R2 for the 13 that lack local notes,
   then compare every digest against the 2026-09-01 live snapshot. Emit a
   reconciliation report classifying each book as matching, drifted, or
   partially unavailable. Drift is surfaced, never papered over.
2. **Build and register, dry-run first.** Generate each `PRESERVATION.json`
   and repository tree; a dry run prints the trees and digests and writes
   nothing. Apply creates `preserved/<slug>.git` and appends the genesis event.
   Re-running writes nothing.
3. **Verify.** Every repository's tree digest equals its record; every record's
   note digests equal the reconciled snapshot or carry an explained drift; the
   intake path refuses every preserved slug; the release lane is unchanged and
   `pnpm verify` is green.
4. **Standing rule.** Re-run reconciliation after any catalog change, and
   supersede a preservation record when I351 recovers that book.

### Completion gates

Every published book is either a full packet in `books/` or a preservation
record in `preserved/`, with no book in both and none in neither. Every
preservation record reconciles to a recorded snapshot or names its drift. No
preservation record can produce a dossier. No source, rights, or coverage
claim is asserted anywhere in the tier, and no existing object is deleted.

**Readiness:** **executed and verified on 2026-09-03** under issue I360. G1
(`cl0360_..._target_architecture.md`) and G2 (`cl0360_..._task_plan.md`) are
written and owner-approved; the tool landed test-first over 12 commits with
`pnpm verify` green. All 60 books are registered in production `preserved/`
(census 60/60 present, 0 in `books/`, all reconcile to the 2026-09-01
snapshot); the canary was cloned back and its tree proven refused by the
packet contract. No object deleted, no serving disposition changed.

## 9. Secondary gaps and bounded strategies

These are separate from the four primary remediation workstreams. Priorities
below are recommendations, not claims that new issues have been created.

### S1 — Multiple concurrent contributor mappings

**Situation:** the edge currently configures one contributor principal/slug
with active and next token slots.

**Complication:** that is a controlled pilot, not a general multi-contributor
registry.

**Question:** how should simultaneous contributors be isolated?

**Answers:** separate edge instances retain the existing contract but increase
operational overhead; a closed multi-entry mapping is more scalable but adds
configuration-validation and rotation complexity. Recommend a reviewed mapping
schema when simultaneous users are actually needed. Reject duplicate token
ownership, reserved principals, ambiguous slug mappings, and cross-entry access;
test per-entry rotation and capacity. Do not broaden to host-wide credentials.

### S2 — Release-layer read cost

**Situation (corrected during the amendment):** this workstream is already
partially in production, not prospective. `perf/read-path-quick-wins` deployed
and live-verified (2026-08-31) Worker `9a70fabb` and Pages `308b5427`: a
tolerant pointer `book_index` read path with a newest-first-walk fallback, a
merged-catalog layer artifact contract, in-isolate memoization keyed by the
pointer etag, browser caching with strong ETags, and streamed cacheable
assets. The live pointer carries no `book_index` yet, so the index is inert
and the effective routing is still the newest-first walk over 47 layers — but
the deployed code is not the primary worktree's Worker (the worktree version
still re-reads the pointer per call and probes layer `meta.json` objects with
full-body sequential `get`s).

**Complication:** the perf branch is unmerged; a Worker deploy from the
primary worktree would regress production (constraint 10). The remaining work
is already specified in that branch's own docs: tasks/22 Phase 2
(release-wave emits `_merged_catalog.json` and the activation `book_index`)
and Phase 3 bootstrap, then compaction per tasks/21 if still justified.
tasks/22 also flags its walk fallback as deliberately backward-compatible
behavior awaiting Remy's explicit approval.

**Question:** how should the deployed increment be completed without changing
routing truth?

**Answers:** merge/reconcile `perf/read-path-quick-wins` into the mainline
before any other Worker change; then execute tasks/22 Phases 2–3 under that
branch's existing gate-evidence pattern; measure before committing to
compaction. Require exact catalog/routing parity, stale-cache tests, and
non-destructive rollback before widening — unchanged.

### S3 — Typed Walgit blocker-resolution workflow

**Situation (premise corrected):** adoption blockers have a proposal/apply CLI
(`bookops blockers reconcile`). A typed resolver for other blocker classes
already exists — `resolveBlocker`
(`packages/bookops/src/domain/blockers.ts:190`), with evidence-hash and
chain-health checks — but it is unreachable: no CLI verb exposes it and its
only callers are tests. Walgit-refusal (`blk-walgit-*`) and release-incident
(`blk-release-incident-*`) blockers are structurally excluded from the
adoption CLI by its `blk-adopt-` prefix match, so resolving them today means
hand-appending events.

**Complication:** this is less safe to delegate broadly because an operator
must establish the relationship between the refusal and later evidence.

**Question:** how can resolution become reproducible rather than a manual
judgment encoded through a low-level call?

**Answers:** retaining the low-level operation minimizes implementation but
leaves more responsibility with the operator; exposing the existing
`resolveBlocker` through a dry-run proposal plus guarded apply CLI is smaller
work than building a new resolver and can verify the refused gate, later
evidence, exact packet/observation identity, and allowed resolver class.
Recommend that route, with healthy-chain, stale-evidence, unrelated-blocker,
and idempotency tests. Never delete or rewrite blocker history to clear a
queue.

### S4 — Local integration and reproducible Walgit overlay

**Situation:** the implementation and deployed Walgit overlay are intentionally
local-only; the owner requested the primary worktree and no upstream push.
(Verified 2026-09-02: the checkout is `codex/i347-walgit-edge` at `20474c8`,
13 commits ahead of the `tobi/walgit` upstream, pushed nowhere.)

**Complication:** a deployed image is not sufficient source/recovery handoff
for another operator or machine, and issue approval does not perform a merge.

**Question:** how do we preserve reproducibility without violating local-only
execution constraints?

**Answers:** retaining only the working checkout is simple but leaves recovery
dependent on that copy; a verified private source bundle plus deployment/image
manifest adds a durable recovery path without an upstream push. Recommend the
latter, inventorying required local changes and dependencies, verifying a clean
reconstruction, and planning any local branch integration explicitly. Do not
merge, create a fork, or push upstream under this documentation request.

### S5 — Deployable books held outside the catalog

`examples/` holds 156 workspaces against a 146-book catalog. The ten
unpublished ones are not uniform: `leviathan` (431 notes), `last-economy` (74)
and `the-federalist-papers` (58) are complete books with full private source
evidence; `the-doom-loop` and `surfaces-and-essences-next` have source
pipelines but no generated public notes; `deutsch`, `harari` and
`mental-models` are empty shells; `demo-01` and `demo-basic` are demos. None of
the five real candidates has a rights grant, and `leviathan` and
`the-federalist-papers` sit at milestone `mapped`, not `release-eligible`.

Unlike the 60, these books have their source, so this is ordinary forward work
through the existing path rather than recovery: obtain the rights grant,
finish the remaining milestone transitions, stage, and release. Priority is a
catalog-owner decision, not a technical one.

## 10. Ordered execution and handoff readiness

| Order | Workstream | Entry gate | Exit gate |
| --- | --- | --- | --- |
| 1 ✅ | Storage confidentiality (Phase A) — **done 2026-09-02** | Issue row created (I356); Remy approved | Met: probe URLs return no public object content; reader/asset/Pages/chat/edge paths verified; all objects retained |
| 2 ✅ | Inventory/disposition refresh — **done 2026-09-02** | Snapshot taken; §7 commands used verbatim | Met: fresh matched pair on `fb505f32…`; zero undispositioned; same 60-ID incomplete set; exact rerun reproduced the digest |
| 3 ✅ | I352 release runner — **built and proven on staging 2026-09-03** (i332 ported not merged; G1 passed; G2 submitted) | Met: staging release-configured and deployed; the staging proof passed a full release, a no-op rerun, a `SIGKILL`-and-resume, a post-activation rollback and an abandonment after partial upload | Met in full 2026-09-05: production Worker deployed from `b3f78da`, 47 pre-chain records written and reconstructed, canary `i352-little-prince-241543fd-r1` live-verified with an exact no-op rerun; the runner is the production path and the wave the documented fallback |
| 4 | I351 recovery | Per-book source/authorization/evidence available | Each recovered book individually live-verified; missing-input books remain explicitly frozen |
| 5 ✅ | GAP-05 preservation registration (I360) — **done 2026-09-03** | Owning issue, namespace, G1 and G2 all decided/approved 2026-09-03 | Met: all 60 books registered in `preserved/` (census 60/60, 0 in `books/`); every record reconciles to the 2026-09-01 snapshot; a preservation tree is refused by the packet contract so no dossier is derivable; no object deleted, no serving disposition changed |
| 6 ✅ | I368 parity audit → I369 every book on the rail — **done 2026-09-05** | Owner decisions (1)–(4) of 2026-09-05; I352 runner proven in production; read-only R2 key; owner Walgit token | Met: 146/146 served from layers reconstructing live-verified to a Walgit commit (85 packet + 60 preservation layers under I369, plus the canary); final audit 86/86 and 60/60 reproducible; no object deleted, base prefix untouched, every prior layer retained |
| As justified | Contributor scale, read cost (perf-branch merge, then tasks/22 Phases 2–3), typed resolution, source handoff | Measured need or delegation requirement | Focused contract tests and non-destructive operational proof |

The order prioritizes security containment and dependable release machinery.
Ordering I352 before I351 intentionally departs from the recorded tracker
priorities (I351 is P1, I352 is P2): serialized production re-releases of 60
books through a runner that cannot prove packet lineage would multiply the
very risk I352 exists to close. It does not prohibit read-only recovery
preparation while I352 is being designed, but broad publication should not
outrun the safety guarantees needed to operate it reliably.

Workstreams 1 (Phase A) and 2 executed on 2026-09-02 with their gates met;
their evidence is in the execution record. Workstreams 3 and 4 still require
their issue-bound architecture/task plans; their entry gates above are exact.
The next sequenced action is the `perf/read-path-quick-wins` reconciliation,
which relieves constraint 10, supplies I352's compatibility baseline, and
unblocks the coupled documentation phases.

**GAP-04 follow-up (opened 2026-09-05 under I369).** The inventory's packet
identity comes from `journal.jsonl` staging rows and, failing that, from
`walgit-release-live-verified` events; nothing writes either after a runner
release or a reconcile commit. After I369 the rail carries the reconcile
journal's after-identity for 85 packets and the storage-capture registration for
the 60, so `inventory.json` names superseded commits. The audit and the batch
driver already read the identities the rail carries; the standing refresh rule
in §7 needs a writer for runner releases (the plan record's `source_provenance`
is the natural source) before the next inventory generation is taken.

## 11. Evidence register

### Dated operational observations

- Fresh 146-book dry-run inventory SHA-256:
  `fb505f32b3f8cd8e869dfe00b97b02583a765361bc3c7ae448c17d8031c5ba93`.
- Last applied 145-book inventory SHA-256:
  `ead7de5410c2f3ca4db622530b205e3f73ba15d7d368309cf924b0b6dcaf01bd`.
- Existing disposition registry SHA-256:
  `6d75d96cd9f385ed738244f959ab7a1513da7a0ffc8f65daf970801baf301fcf`.
- Current incomplete-ID set equals the 60-ID disposition set; the registry
  does not bind the fresh inventory digest.
- Walgit census: 88 repositories, including the two named non-catalog fixtures.
- Release `i348-little-prince-241543fd-r1`: active last layer, lock released
  with `live-verified` disposition.
- Shared bucket public delivery enabled; known Walgit manifest key HTTP 200.

Added 2026-09-03, all read-only:

- Walgit coverage: 86 of 146 books have a repository, verified per slug against
  the production edge. A parallel scan produced false negatives under
  concurrency; the serial re-check with retries is authoritative.
- Public content of the 60 unmanaged books: 10.6 MB of notes across 3,805
  files and 19.2 MB of assets. A staged repository costs ≈268 KB bare.
- The 13 books with no local notes are each enumerable from R2 through
  `_previews.json` (31 to 123 notes) and retain `meta.json`; one was fetched
  exhaustively at 31 of 31.
- The recorded 2026-09-01 live snapshots cover 5,182 notes and 56 assets, of
  which 21 already return 404.
- All 60 dispositions carry `source_candidate_evidence_sha256: null`, so no
  book is recovery-ready; the GAP-03 cohort counts are historical.
- 59 of the 60 have no BookOps scope; only `the-infinity-machine` has an event.
- 47 blockers are active, 16 of them on books in the 60.
- Journal integrity: 84 of the 86 `already-staged` classifications derive from
  `walgit-migration/journal.jsonl`, which is a flat append log with no hash
  chain, is never digest-verified on read, and binds the superseded inventory
  digest `b0c4ecc3…` rather than the current `fb505f32…`.
- The BookOps scope `__external_catalog__` violates the slug pattern and makes
  that chain unreadable to the `walgit-publish` reader.
- `backup-book-build.mjs` excludes `source-private` from R2 backups on the
  stated assumption that source is re-obtainable, which is false for 59 books.
- Removing `source-private` from a real packet produces 795 hard
  `missing-source-file` audit failures and demotes the derived milestone to
  `gap-accepted`, confirming that the source-backed protection cannot be
  re-established from published notes.

These observations came from read-only migration dry runs, authenticated
repository/Worker inspection, Notion reads, Wrangler bucket inspection, and a
public HTTP status probe. The source bodies and credentials were not included
in this document. No remediation or production mutation was performed to
create this analysis.

### Amendment re-verification (2026-09-02, all read-only)

- `wrangler r2 bucket dev-url get carto-captures`: public access enabled at
  `https://pub-b1e22bc2645547ed9442ae0050be4e0b.r2.dev`; no custom domains
  attached; bucket 28,502 objects / 359 MB.
- Public HTTP 200 with object content: the Walgit manifest key (432-byte
  protobuf), `infinity-notes/active-release.json` (47 layers, last
  `i348-little-prince-241543fd-r1`, no `book_index` field), and
  `infinity-notes/releases/_private/active-release.lock.json`.
- Live Worker: `/api/books` returns 146 books including `the-little-prince`
  and no Doom Loop; `/api/releases/status` returns `state: "unknown"` —
  consistent with the `readActiveLock` finding at the primary baseline,
  though the deployed lineage's `9a7ca43` status fix means a legacy
  lock-record shape is the alternative explanation (re-probed in Phase A
  step 1); `/api/releases/lock` correctly refuses unauthenticated reads.
- `migration-inventory.mjs --refresh --dry-run` reproduced the fresh inventory
  digest `fb505f32…` exactly.
- Saved registry root re-read: decided 2026-09-01T09:45:00.000Z by Remy
  (catalog owner); `repair-now` = `the-infinity-machine`; evidence report
  names successor issue I351 with `evidence_report_sha256`
  `9f8e6758a33b4e2ae9f5217bc3cc3de46b2e43f6fbd6e49bfc2ede6c3b6a4df2`.
- Exhaustive search of both repositories for the bucket's public URL: zero
  references (the only `r2.dev` string is a synthetic fixture in
  `backup-book-build.test.mjs:75`).
- Branch facts: `codex/i332-bookops-execution-readiness` is 108 commits past
  merge-base `2f45d71` with a reworked release-ops client;
  `perf/read-path-quick-wins` records live-verified Worker
  `623b02e5`/`9a70fabb` and Pages `308b5427` (2026-08-31) in its
  `.ai/tasks/22`–`24` docs; `bookops-campaign/publish.sh` has been
  incompatible with the planner's provenance gate since `931d11f`; the Walgit
  checkout is `codex/i347-walgit-edge` at `20474c8`, 13 commits ahead of
  upstream.
- Tracker re-read: I347 `In Review / G3 Passed`; I351 and I352
  `Created / Before G1`, each recording the same person as Owner and Reviewer.

### Execution record (2026-09-02)

**Workstream 1 — GAP-01 Phase A containment (issue I356).** Executed in the
primary worktree; one mutation only.

- 21:50:59Z re-observation matched the recorded baseline exactly: public
  dev-URL enabled, no custom domains, 28,502 objects / 359 MB.
- Baseline captured: the three probe keys returned HTTP 200 with content
  (manifest 432 B, pointer 9,617 B, `_private` lock 798 B); catalog 146;
  `the-little-prince` Welcome 5,821 B; `why-we-sleep/assets/cover.jpg`
  73,428 B; `/api/health` ok with chat ready; Pages 200.
- 21:51:58Z contained: `wrangler r2 bucket dev-url disable carto-captures`.
- 21:52:11Z containment verified: all three probe keys HTTP 401 with no object
  content and no propagation delay; `dev-url get` reports disabled;
  custom-domain list still empty.
- Service verified unaffected: catalog 146; Welcome and asset byte-identical
  to baseline; health ok; Pages 200; edge `/edge-healthz` 200 (GET);
  unauthenticated Git `info/refs` 401.
- Exposure assessment: r2.dev provides no access logs, so absence of logs is
  not proof of no third-party access during the exposure window. The exposed
  control-plane records carry release ids, digests, and etags — no
  credentials — so no evidence-based rotation trigger exists. Recorded rather
  than inferred either way.
- No object was deleted or modified. Rollback
  (`wrangler r2 bucket dev-url enable carto-captures`) remains reserved for
  explicit owner instruction.
- Residual: the token-authenticated edge smoke
  (`deploy/railway-edge/live-smoke.sh`) requires owner-held tokens and was not
  run; the credential-free edge checks above passed, and the S3 access surface
  is architecturally independent of public delivery.

**Workstream 2 — GAP-04 inventory/disposition refresh.** Executed as written
in §7; all gates passed.

- Snapshot `snapshots/gen-ead7de54/` captured with hash and mode-0600
  verification (inventory `d2bba2f3…`, evidence `04fc4a92…`, registry
  `a1c17749…`); re-verified unchanged after the refresh.
- Digest gate: the dry run reproduced `fb505f32…` before `--apply` was run.
- Fault gate (mid-state): with the inventory refreshed and the registry not
  yet rebound, `--show-undispositioned` refused with `disposition registry
  identity or inventory binding is invalid` rather than reporting a
  misleading zero.
- Fresh evidence captured against the live Worker; 60 entries; new
  `evidence_report_sha256` `366d019c786bee544d2563f8764b20e0a901b57a2121e568e2104936950d0ad1`.
- Per-book comparison: the 60-ID set is identical, and **zero of the 60 books
  changed any field** — `physical_class`, `live_snapshot_sha256`,
  `source_candidate_evidence_sha256`, and `evidence_sha256` all byte-identical
  to the previous generation. This satisfied §7 step 5's condition for
  carrying the decision forward verbatim.
- Registry rebound with the original decision unchanged (`decided_at`
  2026-09-01T09:45:00.000Z, owner Remy / catalog owner, `repair-now`
  `the-infinity-machine`). New `disposition_sha256`
  `9a73a1787ee7c78278ba323306327058b9d91dd373e9fa5cb55c52dcb1a3111d`; zero
  entry-level changes; distribution unchanged (60 `legacy-frozen-live`; 59
  `source-recovery-required` + 1 `repair-now`; 59 `deny_until_reintake` + 1
  `deny_until_canonical-ready`).
- Outcome gates: `--show-undispositioned` returns exit 0 with zero output
  against the fresh pair (meaningful because the same command spoke during
  the mid-state); an exact `--refresh --dry-run` rerun reproduced
  `fb505f32…` unchanged; all 60 physical gaps retained.
- Rollback proven non-destructively: the snapshot pair validates cleanly in
  place (exit 0), and the cross-pair combination (new inventory + old
  registry) fails closed with exit 1.
- No public book bytes changed: catalog 146, Welcome 5,821 B, cover 73,428 B —
  all identical to the pre-refresh baseline.

**Final generation state:** inventory, evidence, and registry all bound to
`fb505f32b3f8cd8e869dfe00b97b02583a765361bc3c7ae448c17d8031c5ba93`
(146 books: 86 `already-staged`, 60 `workspace-incomplete`).

**Workstream 3 partial — GAP-02 correctness work (2026-09-02, commit `e0385b5`).**
The i332 reconciliation entry gate was resolved on evidence, and the record
integrity defects were fixed test-first. Not the runner itself.

- **i332 reconciliation decision: port, do not merge.** Evidence:
  `codex/i332-bookops-execution-readiness` is 261 commits behind main and is
  **not a superset** — it fixes only `reconstructClosure` (predecessor
  verification) and shares every adjacent defect with main
  (`applyInventory` substring lock check, latin1 Buffer write,
  `self_sha256: "pending"`). It independently reached the same `readActiveLock`
  fix the perf lineage already landed, which corroborates that fix. Its unique
  value for I352 remains its `putIfAbsent`/`compareAndSwapPointer` remote
  interface and `planRelease`/`beginRelease`/`abortBeforeApply` phases. Those
  designs are inputs to I352's G1, not a branch to merge.
- **Findings fixed, each RED-verified against the previous implementation
  before the fix:** conditional-put persistence (plus the same race removed
  from `putIfAbsent`; no `R2.head()` caller remains), byte-exact inventory
  hashing, and full `reconstructClosure` graph verification — record identity
  and kind, recomputed predecessor digests, and closure-reference bindings.
- **Adjacent defects fixed:** parsed lock ownership in `applyInventory`,
  byte-preserving binary upload (`ReleaseRemote.put` now accepts
  `string | Uint8Array`; only the test remote implements it), ownership-verified
  CAS in `closeRelease` so a run cannot free another run's lock, and removal of
  the `self_sha256` placeholder that `closureReference()` could surface as a
  digest.
- **Test infrastructure:** the worker R2 fake now retains exact bytes, which is
  what made the inventory hashing defect observable at all. 15 tests added
  (worker 98 → 107, release-ops 11 → 17). `pnpm verify` passes: 789 node tests,
  10 vitest suites.
- **One audit finding was wrong and is retracted.** `book.directory` bypassing
  `safePath` is not a defect: it is a local filesystem path and is legitimately
  absolute, while `safePath` forbids leading `/`. Applying it broke 27 tests.
  Every R2 key is built from `targetPrefix`, `book.id`, and `file.path`, all of
  which are already guarded; `book.directory` only feeds local reads.
- **Deliberately not done:** `reconstructClosure` still requires
  `release/live-verification`, so a `rollback-verified` closure cannot be
  reconstructed. No code path creates one, and the rollback record topology is
  I352's G1 design decision (i332's `abortBeforeApply` suggests
  plan → rollback-verification → closure). Implementing the reader without the
  designed writer would guess at the shape.

### Repository and implementation sources

- [Implemented system architecture](/Users/pureicis/dev/infinity-notes/.ai/analyses/cl0347_walgit_powered_bookops_target_architecture.html)
- [I347 completion evidence](/Users/pureicis/dev/infinity-notes/.ai/tasks/cl0347_walgit_contributor_ingest_completion.md)
- [I348 Little Prince checkpoint](/Users/pureicis/dev/infinity-notes/.ai/tasks/cl0348_two_book_epub_bookops_completion.md)
- [Historical recovery/cohort strategy](/Users/pureicis/dev/infinity-notes/.ai/tasks/00_archive_legacy_plans/cl0347_walgit_completion_gates_strategy.md)
- [Owner ingest approval seam](/Users/pureicis/dev/infinity-notes/scripts/walgit-publish/publish-from-walgit.mjs:190)
- [Release planner and inventory builder](/Users/pureicis/dev/infinity-notes/scripts/book-rewrite/release-wave.mjs:168)
- [Worker release-record helpers](/Users/pureicis/dev/infinity-notes/packages/worker/src/release-records.ts:19)
- [Release closure reconstruction](/Users/pureicis/dev/infinity-notes/packages/release-ops/src/client.ts:310)
- [Migration staged-evidence loading](/Users/pureicis/dev/infinity-notes/scripts/walgit-publish/migration-inventory.mjs:549)
- [Disposition validation](/Users/pureicis/dev/infinity-notes/scripts/walgit-publish/migration-dispositions.mjs:210)
- [Blocker resolution](/Users/pureicis/dev/infinity-notes/packages/bookops/src/domain/blockers.ts:190)
- [Worker layer routing](/Users/pureicis/dev/infinity-notes/packages/worker/src/releases.ts:120)
- [Edge contributor mapping](/Users/pureicis/dev/walgit/deploy/railway-edge/server.mjs:82)
- [Walgit manifest and object-key contract](/Users/pureicis/dev/walgit/crates/walgit-proto/proto/walgit/v1/wal.proto:27)
- Deployed read-path/caching state and remaining phases: `.ai/tasks/21`–`24`
  on git ref `perf/read-path-quick-wins` (not in the primary worktree).
- Divergent release-ops client: `packages/release-ops/src/client.ts` and
  `packages/worker/src/release-records.ts` on git ref
  `codex/i332-bookops-execution-readiness`.

### External primary references

- [Cloudflare R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/)
  — public-delivery boundaries, independent domain access, and r2.dev exposure.
- [Cloudflare R2 Workers API reference](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)
  — authenticated bucket bindings, raw object reads, and conditional writes.
- [Cloudflare R2 bucket creation](https://developers.cloudflare.com/r2/buckets/create-buckets/)
  — private-by-default buckets and supported bulk-copy tooling.

## 12. Document authority and change log

This document records the newly identified gaps and recommended remediation. It
supplements, rather than rewrites, the historical I347 completion evidence.
Code findings are scoped to the inspected baselines named in the header; live
facts must be rechecked before implementation. Source paths and issue statuses
may change.

**2026-09-02:** recorded the four primary gaps, secondary handoff gaps,
non-destructive strategy, alternatives, test/rollback gates, and unresolved
prerequisites. No source recovery, production fix, new issue, status transition,
commit, merge, or push is implied by this record.

**2026-09-02 (decisions):** the program-level target architecture
(`13_walgit_migration_program_target_architecture.md`) ratified six decisions
that this strategy had left open: the 42 unsourced books are terminally
frozen with an unfreeze path (D1), Phase B uses a dedicated private bucket
(D2), existing releases are grandfathered through `release/pre-chain` records
(D3), rollback has two topologies (D4), review independence is proportional
to production risk (D5), and `main` is backed up off-machine by git bundle before
any public push (D6; origin verified public). Readiness lines for GAP-01, GAP-02, GAP-03 and the tracker note
updated accordingly.

**2026-09-02 (execution):** executed workstreams 1 and 2 under owner
**2026-09-03 (fifth amendment).** Added §8 GAP-05 on the 60 published books
that no Walgit repository manages, after a four-part read-only study of the
packet contract, the source-dependent protections, the BookOps state model and
every release-lane enforcement point. Recorded the recommendation
(preservation registration outside the packet contract and outside the release
lane) with the three rejected alternatives and their reasons, including the
≈45-site change surface a third provenance kind would require. Added §9 S5 on
the five deployable books held outside the catalog. Refreshed the executive
summary and the ordered-execution table for the completed I352 staging scope
and its deferred production checkpoints, and added the 2026-09-03 read-only
observations, among them the journal-integrity finding that 84 of 86
`already-staged` classifications rest on an unverified append log bound to a
superseded inventory generation. Section numbers 8 through 11 shifted by one;
`§7` references were unaffected.

**2026-09-03 (sixth amendment).** GAP-05 assigned to new issue I360, carved out
of I351 rather than folded into the P0 security issue I356 (confidentiality and
content management are orthogonal). The `preserved/` namespace is accepted. The
GAP-05 owner and readiness lines and the ordered-execution row now name I360.

direction. GAP-01 Phase A contained the public bucket exposure (one mutation:
`dev-url disable`) with full before/after evidence, and live-proved the
Walgit direct-domain removal via Railway's unattached-domain fallback header.
GAP-04 refreshed the inventory/evidence/disposition generation to
`fb505f32…`, carrying the original owner decision forward verbatim after a
per-book comparison found zero changes, with mid-state and cross-pair fault
gates both failing closed as designed. Created issues I356 (containment),
I357 (docs streamlining), I358 (skills version governance) via the
generated-ID convention. No release, deployment, merge, commit, or push was
performed; no object or evidence file was deleted.

**2026-09-02 (amendment):** independently re-verified every operational claim
(live probes, Wrangler reads, tracker reads, dry-run digest reproduction) and
corrected the strategy against the real code state. Widened GAP-01 to
whole-bucket exposure including the `_private` control-plane keys, recorded
the completed consumer audit, and made its containment phase execution-ready.
Corrected GAP-02's situation (unwired adapter, unbuilt release-ops client,
broken campaign manifest, dead Worker helpers), narrowed finding 5, added the
adjacent defects and test-reality notes, and named the `codex/i332`
reconciliation and deployed-Worker compatibility entry gates. Selected
GAP-04's promotion mechanism and recorded its exact command sequence. Rewrote
S2 to the deployed `perf/read-path-quick-wins` state and corrected S3's
resolver premise. Added constraint 10 (no Worker/Pages deploys from branches
lacking the deployed lineage) and the four-baseline header. Still no
production mutation, issue creation, or status transition is performed by
this record.
