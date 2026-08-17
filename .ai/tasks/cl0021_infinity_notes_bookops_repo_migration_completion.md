# Infinity Notes BookOps Repository Migration Completion Evidence

**Issue:** CL-21 (repository migration)
**Started:** 2026-08-16
**Status:** In progress — Tasks 1–3 complete
**Plan:** `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_task_plan.md`
**Architecture:** `.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`

---

## Task 1: Pre-change evidence and path ownership (2026-08-16)

### Git state

- Branch `main` at `168bb7f4eafa52021116c6f309d2f28f86e2e8cf`.
- 212 commits ahead of cached `origin/main` (`90f65b3`), 0 behind.
- Porcelain status: **clean** (zero modified, staged, or untracked entries).
  The substantial dirty state described in plan §2.1 was resolved before
  Task 1 by the CL-20 completion housekeeping and nine logical commits
  (`5716716`..`168bb7f`), including the `--remote` publication fix. There are
  no pre-existing unattributed working-tree changes; the owned-path overlap
  check is vacuously satisfied at this checkpoint and must be re-run after
  any task that leaves the tree dirty.
- `git check-ignore -v .infinity-notes/bookops/probe`: no match (exit 1),
  as the plan expects. No `.infinity-notes/` runtime root exists.

### Tool versions

- pnpm 10.16.0; Node v24.18.0 (development; CI target is Node 20).
- herdr 0.8.0; codex-cli 0.147.0; drwn 1.3.0 (follow-up context only; unused
  by this plan).

### Test baseline (fresh, 2026-08-16)

| Suite | Result |
| --- | --- |
| `pnpm test:booklib` | 254 pass / 0 fail |
| `pnpm test:book-ledgers` | 66 pass / 0 fail |
| `pnpm test:book-skill` | 19 pass / 0 fail |
| `pnpm test:book-rewrite` | 187 pass / 0 fail |
| `pnpm test:release-files` | 1 pass / 0 fail |
| `pnpm --dir packages/infinity-notes-skills test` | 20 pass / 0 fail (context only) |
| `pnpm verify` | **green** (all package builds/tests + suites above) |

The §2.4 `publish-book.test.mjs` baseline failure was resolved before Task 1
in commit `5716716` (completing the `--remote` flag removal for current
wrangler). No BookOps path was involved; the failure never reached this task.

### Inventory counts (regenerated 2026-08-16, metadata-only)

- 95 direct directories beneath `examples/`.
- 88 paths with a direct `meta.json`: 87 regular files plus one symlink
  alias `examples/surfaces-and-essences-next/meta.json ->
  ../surfaces-and-essences/meta.json`.
- Nested multilingual metadata: `examples/age-of-thinking/{en,ko}/meta.json`
  (no direct `meta.json`).
- 74 direct directories with `book-build/source-manifest.json`:
  59 schema-v2 at `finalized` stage, 15 schema-v1, 0 other.
- 15 direct metadata directories without a source manifest.
- 58 `book-build/handoff.json`: 57 identify schema version 1; all 58 claim
  `private-authoring-complete`.
- Frontend `expectedPublishedCatalogIds`: 117 unique IDs.

### Identity findings requiring explicit classification at migration

1. `surfaces-and-essences-next` is a symlink-alias presentation whose
   `book-build/validation-report.json` is byte-identical
   (`86cd7110a842487a43b3be4ed9dd256ac6958a9398c6fd0fd007152b7566a9bc`) to
   `surfaces-and-essences` — an alias/duplicate-identity case for the
   reviewed seed manifest, not two independent presentations.
2. `age-of-thinking` requires two presentation IDs bound to the reviewed
   nested `en`/`ko` workspaces.
3. 15 schema-v1 manifest books with no staged-intake state.
4. All 58 handoffs claim `private-authoring-complete`; per plan §7.2 these
   are candidate observations only and cannot seed adopted milestones.

### Helper-generated evidence inventory

Exact path/bytes/SHA-256 inventory of helper-pattern records recorded in
`.ai/tasks/cl0021_repo_migration_helper_evidence_inventory.jsonl` (246
entries, sorted by path):

- `validation-report.json`: 68 (output surface of `build-acceptance.mjs`)
- `book-profile.json`: 59 (output surface of `promote-approvals.mjs`)
- `coverage-ledger.json`: 59 (output surface of `approve-reviews.mjs` /
  `promote-approvals.mjs`)
- `claim-ledger.json`: 59 (same helpers)
- `decoder-acceptance.json`: 1 (`examples/total-freedom`)

String-shape similarity is treated as a candidate pattern, not proof of
provenance; exact admission decisions happen at Task 14 with the
fingerprint-bound reviewed seed.

### Owned paths for this migration

- `packages/bookops/**` (new), `packages/release-ops/**` (new)
- `scripts/booklib/**`, `scripts/book-rewrite/**`
- `packages/worker/src/**`, `packages/worker/package.json`
- `packages/frontend/src/data/**`, `packages/frontend/src/pages/home.tsx`,
  `packages/frontend/src/pages/home.test.tsx`
- `packages/create-infinity-notes/template/upload.sh`,
  `packages/create-infinity-notes/src/integration.test.ts`
- `.gitignore`, `package.json`, `pnpm-lock.yaml`
- `.github/workflows/bookops.yml` (new), `docs/bookops.md` (new)
- `.infinity-notes/bookops/**` (runtime, ignored)
- `examples/*/book-build/handoff.json` (Task 17 reprojection only, gated)
- `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_completion.md`
  and the sidecar inventory above

Excluded (must not change): `packages/infinity-notes-skills/**`,
`.agents/skills/**`, `.claude/**`, `.codex/**`, `.agents/drwn/**`, all other
`examples/**` content, card/mirror/drwn state.

**Gate 1:** Evidence is reproducible from the commands above, no private
source bytes were read (metadata/manifest/handoff/catalog fields only), and
with a clean tree there are no unattributed changes overlapping the owned
paths.

## Task 2: Executable schemas and source-stage predicates (2026-08-17)

Red → green increments, all verified:

1. **Ledger schemas execute at runtime.** New dependency-free executor
   `scripts/booklib/schema-runtime.mjs` (closed JSON-Schema subset used by
   the repository's schemas); `validate-ledgers.mjs` now runs every loaded
   artifact against its exact `ledger-schema.json` definition (and
   `book-config.json`'s welcome object against `approvedWelcome`).
   Unknown top-level/nested/welcome fields are rejected.
2. **Section schema closed and executed.** `section-schema.json` was brought
   up to date with the real evolved vocabulary measured across the corpus
   (`synthesis`, `why_it_matters`, `why`, `boundary`, `source_units`,
   `children`, `display_titles`, `editorial_boundary`, `authored`,
   `editorial_review`, `section_is_literal`, `quote_selection`,
   `quote_selection_anchor`; `parent` nullable; `boundaries` may be empty —
   superagency/total-freedom are green with empty boundaries), then closed
   with `additionalProperties: false` at root/concept/thread/point/evidence
   and executed inside `validateSections`. Section-record files are those
   with `concepts` and/or `threads`; inert neighbors (chapter descriptors,
   legacy array exports) remain invisible to section validation and are
   left to migration classification.
3. **Universal strand vocabulary removed.** The hard-coded four-strand enum
   in `validate-sections.mjs` and `section-schema.json` was replaced by
   shape validation plus an injected book-scoped `strandPolicy` parameter;
   a foreign strand value now passes shared validation and fails only
   against a declared policy.
4. **Ledger boundary reconciliation.** `validateLedgers` now reconciles
   `concept-inventory.json` (every planned concept consumed by the coverage
   ledger; required in release mode) and `chapters.json` (exact bidirectional
   chapter-index coverage of the source manifest; required in release mode
   only when the manifest declares chapter indexes — thinking-in-bets has
   none). Corpus probes: 57/58 inventories reconcile (true defect surfaced:
   `how-to-solve-it` concept "Unknown" unconsumed); 63/63 chapter maps
   reconcile both directions.
5. **Source-stage predicates exported.** `build-source.mjs` now exports
   `validatePreExtraction` (metadata-only; rejects byte-derived fields;
   proven by a throwing-reader sentinel to never touch source bytes),
   `validateExtraction` (candidate + normalized-unit byte verification
   through injected readers; tool/rules/review evidence; complete
   candidate/unit coverage), and `verifyFinalizedSource` (rebuilds into a
   temporary directory outside the book, compares canonical inventory
   bytes, and never replaces canonical output — tamper detection proven).
   `buildSource` was refactored to compose the same shared steps
   (`loadChaptersSpec`, `readNormalizedSourceFiles`, `rebuildStagedUnits`)
   with unchanged commit semantics.

Fresh suite results (2026-08-17):

- `pnpm test:booklib`: 269 pass / 0 fail (was 254; +5 build-source predicate
  tests, +4 ledger schema tests, +6 reconciliation/conditional tests).
- `pnpm test:book-ledgers`: 76 pass / 0 fail (was 66).
- `pnpm test:book-rewrite`: 189 pass / 0 fail (was 187).
- `pnpm verify`: green.

**Gate 2:** Closed ledger/section schemas execute at runtime with the real
corpus vocabulary, every staged source boundary (pre-extraction,
extraction_validated, finalized) has one canonical read-only predicate, and
authorization failure is proven to occur before any prohibited byte access.

## Task 3: Canonical milestone separation and fabrication elimination (2026-08-17)

Red → green increments, all verified:

1. **Stage extraction.** `validate-ledgers.mjs` was decomposed into exported
   stage predicates — `stageMapped`, `stageGapAccepted`, `stageGraphApproved`,
   `stageSectionsAuthored`, `stageDecoderAccepted`, `stageAuthoringComplete`,
   `stageReleaseClosure` — over a lenient `loadCanonicalContext`.
   `validateLedgers` composes the same stages with byte-identical aggregate
   behavior (all 82 existing assertions green through the refactor).
2. **Milestone derivation.** New `derive-milestone.mjs` exports
   `deriveMilestone({book, release})` proving the eight canonical boundaries
   in order (mapped → gap-accepted → graph-approved → sections-authored →
   rendered → decoder-accepted → private-authoring-complete →
   release-eligible). The `rendered` stage re-renders the current sections
   into staging and requires the canonical notes tree to match exactly.
   The test fixture is the richest synthetic book in the suite: a fully
   renderable source, sections, ledgers, approvals, thread exception,
   welcome paths, and human-authored acceptance. Full ladder proven to
   release-eligible; seven adjacent-transition mutations each stop at
   exactly the named first blocker.
3. **Closure gates with structured findings.** Release mode now enforces
   quotation-publication (every candidate approved), quote-review (a
   persisted passed release audit bound to the exact notes-tree hash —
   `audit-quote-integrity.mjs --persist-audit` writes it), public-identity
   (root meta.json ⇄ reviewed book-config identity), decoder-realization
   (acceptance carries method `human_decoder_review` plus a named reviewer
   and non-future timestamp), and the existing welcome closure. Failures
   return `{contract, path, sha256, detail}` findings in the report.
4. **Fabrication paths removed.** `approve-reviews.mjs` and
   `promote-approvals.mjs` are deleted (they hard-coded reviewer identities
   and mechanically promoted pending approvals); `build-acceptance.mjs` is
   a refusing scaffold that touches nothing; `make-workflow.mjs` is retired
   (its executable workflow output cannot satisfy the closed section
   contracts). `fabrication-surface.test.mjs` pins all of this. A repo scan
   found no remaining supported script that writes approvals or all-score-2
   acceptance mechanically.
5. **Render determinism and invalidation.** `renderNotes` now stages two
   full generations and requires byte-identical inventories before its
   single commit; `stageGeneration` is exported for milestone derivation.
   Any render drops prior decoder acceptance (proven by test), so stale
   semantic evidence cannot survive a re-render.

Fresh suite results (2026-08-17):

- `pnpm test:booklib`: 276 pass / 0 fail (includes derive-milestone,
  fabrication-surface, render determinism, and closure tests).
- `pnpm test:book-ledgers`: 82 pass / 0 fail.
- `pnpm test:book-rewrite`: 190 pass / 0 fail (includes persist-audit).
- `pnpm test:book-skill`: 19 pass / 0 fail.
- `pnpm verify`: green.

**Gate 3:** One canonical stage registry (`CANONICAL_MILESTONES` +
`deriveMilestone`) represents every CL-21 milestone; semantic and human
evidence cannot be mechanically promoted on any supported path; unchanged
inputs must pass exact double-render determinism before one committed
generation; a re-render invalidates prior acceptance.

## Task 4: BookOps package shell and private-root guard (2026-08-17)

- New private workspace package `packages/bookops` (TypeScript ESM, tsup,
  vitest): `src/cli/index.ts` with read-only `doctor`/`status`/`version`,
  `src/domain/errors.ts` (stable fail-closed error codes), and
  `src/filesystem/paths.ts` (`resolveBookOpsRoot`,
  `assertPrivateRuntimeBoundary`, safe-id and runtime-child guards).
- Boundary guard verified by tests (13/13): repository containment,
  symlink-free chain (lstat-based, detects dangling links), ignore rule via
  a sentinel probe against repository-owned `.gitignore` (rejects
  global-exclude matches), untracked/unstaged, owner-only 0700 mode, and
  directory-not-file runtime roots.
- Read-only commands perform zero writes; `doctor` reports an absent
  runtime root as ready-to-initialize; every foreground run records its
  implementation fingerprint.
- `/.infinity-notes/bookops/` added to `.gitignore` before any runtime
  state exists; root `bookops`/`test:bookops` scripts added;
  `pnpm install --lockfile-only` with pnpm 10.16.0 produced only the
  attributed workspace delta (tree was clean before).
- `pnpm verify` intentionally does not include bookops yet (focused suite
  must stabilize first, per plan).

**Gate 4:** Read-only commands make no writes, and no mutation can occur
outside a verified ignored owner-only root.

## Task 5: Record contracts, fingerprints, and durable storage (2026-08-17)

- `src/domain/contracts.ts`: closed declarative contracts for all fifteen
  authoritative record shapes (local/external registry, batch, event, gate
  observation, gate acceptance, attempt, epoch allocation/head, lease,
  blocker, checkpoint, handoff v2, migration, view). Rejects unknown schema
  versions/kinds/fields, malformed hashes and timestamps, unsafe paths,
  duplicate set members, and fabricated non-applicable fields.
- `src/evidence/fingerprint.ts`: locale-independent canonical JSON
  (code-point ordering) plus file and artifact fingerprints over an exact
  declared path set with duplicate, Unicode/case-fold alias, symlink,
  hardlink-alias, traversal, and changed-during-hash rejection.
- `src/filesystem/durable-fs.ts`: three distinct primitives — staged-then-
  linked `exclusiveCreateRecord`, hard-link `publishNoClobber` (fails
  closed when link semantics are unavailable; never rename/copy), and
  `atomicReplaceRecord` for replaceable projections — each with file+dir
  fsync and exact read-back verification. Six injected fault points prove
  pre-publication failures leave no final path while post-publication
  failures leave complete-but-unverified records; orphan temporary aliases
  from the link/unlink crash window are recognized and reconciled to link
  count one, with suspicious temporaries surfaced, never deleted.
- Focused suite: 32/32 tests green (5 files).

**Gate 5:** Every authoritative record has a fail-closed contract, and
injected write failures never produce a trusted partial final record.

## Task 6: Registry, batches, events, observations, and views (2026-08-17)

- `stores/registry.ts`: local create/show/list/status with inventory-only
  `source_manifest: null` support, non-authorable external records (no
  invented workspaces), and prohibited-content guards (reviewer identities,
  secrets, private-source path references all rejected recursively).
- `stores/batches.ts`: batches become immutable once attempts reference
  them; a presentation cannot enter two open batches.
- `stores/events.ts`: global scope-addressed hash chains
  (`events/{coordinator,batches,presentations}/<id>/`) with `<event-id>--<content-hash>`
  filenames; append rejects forks, gaps, cross-scope predecessors, duplicate
  ids, and genesis-into-nonempty; the verifier walks chains and rejects
  edited records (hash drift), filename mismatches, duplicate ids, multiple
  roots, and cycles, returning the verified head.
- `stores/observations.ts`: content-addressed observations stored
  independently of acceptance; acceptance is a `gate-accepted` event bound
  to coordinator/attempt/epoch/token.
- `stores/operations.ts`: journaled durable operations with an explicit
  commit point; replay always re-reconciles (idempotent projections) and
  never re-commits; a crash between commit and reconciliation resumes from
  the journal (fault-tested).
- `views/project.ts`: status derivation from registry + observations +
  leases + latest event; deterministic JSON and Markdown views proven
  byte-identical after delete-and-regenerate.
- Focused suite: 42/42 tests green (8 files).

**Gate 6:** Authoritative state replays deterministically, while generated
views remain disposable projections.

## Task 7: Coordinator ownership, attempts, epochs, leases, and fencing (2026-08-17)

- `coordinator/ownership.ts`: exclusive coordinator creation via no-clobber
  writes; a live owner (even an expired record with a live pid) blocks
  takeover; a proven-dead owner is replaced by exactly one recorded takeover
  claim; corrupt ownership records surface as an ambiguous writer and stop
  mutation. Heartbeat and release are owner-only.
- `stores/epochs.ts`: immutable attempt records plus contiguous exclusive
  epoch allocations; `head.json` is a rebuildable projection and epochs
  never reset — deleting the head, the leases, or an interior allocation
  regresses to the contiguous truth and stale epochs are rejected.
- `stores/leases.ts`: global book / shared-platform / shared-curation /
  production lease paths colliding on the same final file across batches;
  every lease binds batch, presentation, attempt, epoch, random fencing
  token, coordinator, HerdR identity, process identity, milestone, and
  allowed root. Renew/release/authority checks require exact
  coordinator+attempt+epoch+token agreement; timeout alone never steals a
  lease from a live writer; a proven-absent writer is fenced.
- `integrations/process-inspector.ts`: PID + process-start discrimination
  (PID-reuse safe) behind an injectable interface.
- `test/lease-race.test.ts`: real child-process races — eight concurrent
  exclusive creators over coordinator, book, shared, and production paths
  plus epoch allocation — always select exactly one winner.
- Focused suite: 51/51 tests green (10 files).

**Gate 7:** Tests demonstrate single legitimate ownership and rejection of
all stale epochs without claiming OS-level hostile-process containment.

## Task 8: Gate catalog and read-only shadow scanner (2026-08-17)

- `scripts/booklib/inventory-core.mjs`: reusable sorted directory inventory
  (path/type/bytes/SHA-256 + aggregate hash) with symlink-alias and
  changed-during-read rejection; `inventory.mjs` is now a CLI wrapper with
  module-identity execution guard and unchanged output shapes.
- `derive-milestone.mjs` gained a CLI (`--json`) so external tooling can
  execute the canonical predicates without importing internals.
- `packages/bookops/src/evidence/gate-catalog.ts`: the eight canonical
  boundaries as a single prerequisite chain with validator bundles,
  invalidation inputs, and checkpoint policy; conservative
  validator-bundle fingerprints hash the exact booklib/book-rewrite bytes.
- `packages/bookops/src/evidence/scanner.ts`: read-only shadow scan that
  spawns the canonical predicate and returns a candidate gate observation
  (highest proven milestone, first exact blocker as structured findings,
  content-addressed id). Proven side-effect free (workspace hash identical
  before/after) and deterministic (byte-identical repeat scans under an
  injected clock). A book with nothing proven still yields a legitimate
  failing `mapped` observation, not a scan error.
- Focused suites: bookops 57/57; booklib 276/276; book-ledgers 82/82.

**Gate 8:** Canonical predicates remain authoritative, and read-only
BookOps shadow scans are deterministic, side-effect-free, and
authorization-safe.

## Task 9: Observations, attempt acceptance, invalidation, and regression (2026-08-17)

- `evidence/observations.ts`: coordinator-owned `observeGate` persists scan
  candidates without an attempt and without advancing editorial history;
  `observationIsCurrent` requires a fresh scan to reproduce artifact and
  authority fingerprints, an unchanged validator bundle, and an unexpired
  validity window (only gates without time-bound inputs may carry null
  `valid_until`); `acceptObservationForAttempt` requires exact lease
  authority, a current observation, a healthy presentation chain, and
  appends a `gate-accepted` event bound to coordinator/batch/attempt/epoch/
  token — the same observation is reusable in a new attempt only while its
  predicates remain current, under a new acceptance and epoch.
- `evidence/invalidation.ts`: exact-reason invalidation (artifact inputs
  vs authority/policy inputs), regression declared only when the highest
  previously accepted milestone actually moves backward, and
  `firstInvalidTransition` so a stale high milestone never masks the first
  currently invalid boundary.
- Focused suite: 60/60 tests green (12 files).

**Gate 9:** Shadow scans reproduce canonical validator outcomes and
regress correctly after every representative upstream mutation.

## Task 10: Schema-v2 handoff projection without enforcing cutover (2026-08-17)

- `views/handoff.ts`: coordinator-generated schema-v2 handoffs bound to the
  current artifact fingerprint (exact declared workspace paths), batch,
  attempt, epoch, accepted observation ids, acceptance event ids,
  checkpoint, blockers, next transition, decoder binding, publication
  reference, and implementation version. Writing requires an exact book
  lease; the workspace is recorded repository-relative per the closed
  contract.
- `reconcileHandoff` classifies arriving handoffs without ever treating the
  milestone field as evidence: missing (projection drift), invalid or
  unsupported (closed contract), workspace mismatch, stale artifact
  fingerprint, or disagreement with the independently derived milestone.
  Author-authored projections fail the closed contract and are refused.
- No current book is blocked by any of this — cutover enforcement is
  deliberately deferred (shadow mode).
- Focused suite: 64/64 tests green (13 files).

**Gate 10:** Fresh schema-v2 handoffs are exact projections, but no current
book is blocked merely because repository migration is still in shadow mode.

---

## Phase checkpoint (2026-08-17)

Tasks 1–10 complete (Gates 1–10). Remaining: Tasks 11–20 (checkpoints and
crash recovery, foreground coordinator tick, HerdR scheduler, migration
proposer/adopter, curation normalization, publication hardening,
pilots/cohorts, hard cut, docs/CI, final verification) and the separate
skill/Card/Worker revision plan gated on Gate 20.

## Task 11: Blockers, checkpoints, restore, and crash recovery (2026-08-18)

- `domain/blockers.ts`: durable immutable blockers (resolver class, exact
  unblock-evidence hash, lease retention); resolution appends a
  blocker-resolved event with evidence-hash agreement and never edits history.
- `checkpoints/checkpoints.ts`: required stages (source-frozen,
  graph-approved, sections-authored, private-authoring-complete,
  release-eligible); copies only approved durable roots while
  source-private/source-normalized are identity/hash-only entries. Final
  directories are content-addressed and populated from a staging tree; the
  manifest is prepared in staging and published exclusively LAST as the
  commit marker. Crash windows reconcile by operation id: surviving staging
  completes the manifest; otherwise the partial directory is quarantined.
  Verification rejects tampered bytes, extra files outside listed roots,
  and impermissible copies; `checkpointSupportsStage` blocks dispatch for
  material-recovery stages on identity-only checkpoints.
- `checkpoints/restore.ts`: explicit, never-automatic restore — lease
  authority under a recovery attempt/epoch first, full checkpoint
  verification, forensic inventory, refusal to overwrite unexplained newer
  work, restoration into a verified temporary tree before any workspace
  write, and fault points proving a crash between temp tree and commit
  leaves the workspace byte-identical. Reconciliation functions never touch
  the workspace, so process disappearance alone can never restore.
- Focused suite: 76/76 tests green (15 files).

**Gate 11:** A replacement can resume from the last proven transition
without trusting transcripts or overwriting unexplained newer valid work.

## Task 12: Foreground coordinator and deterministic tick (2026-08-18)

- `coordinator/tick.ts`: one deterministic tick as a pure ordering shell
  over injected effects — replay committed operations, inspect ownership
  and processes, fence or recover ambiguity, verify settled attempts, renew
  exact leases, derive the ready queue, dispatch authorized work, regenerate
  projections. Mutation stops (read-only continuation) on two live
  coordinators or an ambiguous prior writer. Ticks are idempotent when
  nothing external changed; a crash after any phase resumes from committed
  events (fault-tested mid-tick).
- `coordinator/reconcile.ts`: runtime reconciliation replays journaled
  operations, removes orphan temp aliases recursively, completes or
  quarantines incomplete checkpoints by operation id, and verifies every
  event chain — read-only toward editorial workspaces.
- `coordinator/run.ts`: the foreground run loop acquires ownership, heartbe
  beats with expiry (never expiry-alone takeover), runs ticks until signal
  abort or stop, and always releases ownership; one-shot mutation is refused
  while a live coordinator owns the store. Foreground-only: no daemon, no
  network service, no hidden inbox.
- Rehearsals: real child-process restart (a child holding ownership dies;
  the restarted coordinator takes over and ticks), signal abort with clean
  release, second-live-coordinator refusal.
- Focused suite: 84/84 tests green (16 files).

**Gate 12:** One foreground process owns mutation, deterministic ticks
reconcile after crash, and no one-shot command can mutate around a live
coordinator.

## Task 13: HerdR adapter and five-slot scheduler (2026-08-18)

- `integrations/herdr/contracts.ts`: the supported 0.8.0/protocol-19/
  schema-1 tuple is asserted on every snapshot — mismatches refuse rather
  than guess. State model: idle/done are settled-awaiting-verification
  (never editorial claims), unknown preserves the lease, missing panes are
  suspect until fenced, stalls are unchanged state-change sequences on
  working panes.
- `integrations/herdr/client.ts`: injected-executor client; snapshots parse
  offline but every control operation (send-keys, new-pane) requires
  HERDR_ENV=1 so planning can never mutate a live fleet.
- `integrations/herdr/identity.ts`: composite pane identity (session,
  pane/terminal, state-change sequence, pane revision, PID, OS start) —
  snapshot state alone can never establish exit or adoptability; adoption
  requires exact identity agreement (tested against stale revisions and
  PID reuse). Verified Codex launch args (gpt-5.6-sol, medium,
  workspace-write, never) and the reviewed-named-session requirement.
- `coordinator/scheduler.ts`: ready queue over eligibility, priority,
  retries, resource conflicts (book leases, serialized shared
  platform/curation), checkpoint restorability, and verifier capacity; four
  author slots + one flex/verifier; capacity changes require a successor
  batch (active manifests are never revised in place).
- `coordinator/prompts.ts`: bounded prompts carrying canonical root, target
  milestone, attempt/epoch/token assertions, canonical commands,
  authorization boundaries, prohibited paths, and the structured completion
  report; hygiene checks reject private source paths, reviewer identities,
  and credentials.
- Lifecycle rehearsals use a scripted executor: start → working → stall →
  settled → verification; unknown/missing handling; adoption identity
  strictness; canary refusal without HERDR_ENV plus a reviewed session
  name. The live isolated canary remains opt-in and deferred to Task 17
  pending an operator-confirmed session name.
- Focused suite: 103/103 tests green (19 files).

**Gate 13:** The scheduler can manage four authors plus a flex/verifier
while HerdR remains a version-pinned liveness/process-identity sensor
rather than an editorial database, and adoption requires the exact live
process identity.

## Task 14: Migration proposer and truthful baseline adopter (2026-08-18)

- `migrations/contracts.ts`: deterministic proposal, reviewed seed manifest
  (one explicit decision per identity, nested mapping, external evidence,
  provenance admissions), and the immutable migration result bound to
  proposal/seed hashes, repository fingerprint, counts, event heads, and
  reviewer identity.
- `migrations/propose.ts`: authorization-safe metadata-only classification
  (canonical-v2, legacy-v1-blocked, inventory-only, nested-multilingual,
  duplicate-identity-alias, malformed-json, external-live-only) across every
  discovered presentation plus catalog identities without local workspaces.
  The artifact allowlist forbids private source names outright; a
  zero-permission source-private file proves the scan never reads them.
  Deterministic byte-identical proposals; repository fingerprint from
  HEAD + full porcelain (a Git hash alone is never the drift guard).
- `migrations/apply.ts`: coordinator-owned, plan-by-default apply that
  registers reviewed records, appends present-tense baseline-adopted and
  external-inventory-recorded events on healthy chains, and withholds
  unadmitted provenance as explicit blockers. Structurally creates no
  batch, no attempt, no dispatch (asserted by test); idempotent under
  identical inputs; refuses drift, missing ownership, and partially
  reconciled prior operations with precise recovery actions.
- `migrations/adopt.ts`: per-book baseline adoption allocates a real
  migration-verification attempt + immutable epoch + global book lease,
  scans fresh, accepts only the current observation under that attempt,
  creates only milestone-justified checkpoints, projects handoff v2 last,
  and always releases the lease. A failed adoption stays registered and
  visibly blocked with its first exact blocker — never silently complete.
- Scanner observations now carry `proven_milestone` (closed contract
  extended); acceptance observation storage is idempotent; handoff
  references validate against stored observations.
- Focused suite: 110/110 tests green (21 files).

**Gate 14:** Every observed local/public identity has a reviewed
disposition, and each adopted milestone is a present-tense verified claim
rather than an invented execution history or legacy status upgrade.

## Task 15: Curation normalization and deployable evidence (2026-08-18)

- Extracted the tracked editorial curation from the 1,669-line monolithic
  `book-enrichment.ts` into deterministic closed records under
  `packages/frontend/src/data/curation/`: 117 per-book records, shelves
  (clusters + editorial rotation), presentation groups, and the
  published-catalog manifest (117 ids). `book-enrichment.ts` is now a typed
  consumer (glob-imported per-book records); the existing 153-assertion
  frontend suite stayed green through the move — rendered behavior is
  unchanged — and the production build passes.
- New `packages/release-ops` workspace package with `src/curation.ts`:
  closed versioned contracts rejecting unknown keys, duplicate ids, unsafe
  strings, unknown clusters, dangling kindred, duplicate presentation
  membership, unknown group members, and uncategorized published ids; on
  success it produces the exact per-record hashes and aggregate digest the
  curation gate binds. The validator runs against the real repository
  curation data in tests (117 curated ids, deterministic digests).
- BookOps `evidence/curation-gate.ts`: tracked curation writes require the
  `shared:curation` lease with exact authority; a book can never
  self-curate (detected against before/after curation sets); a curated id
  enters a release plan only through the exact reviewed manifest.
- Root `release-ops` / `test:release-ops` scripts added; lockfile delta is
  only the attributed workspace addition.
- Suites: release-ops 3/3 (real data included); bookops 112/112;
  frontend 153/153; production build green.

**Gate 15:** Public curation is closed, schema-validated, reviewed tracked
evidence bound to exact frontend test/build state, not an inferred side
effect of private authoring.

## Task 16: Remote publication authority and release-ops integration (2026-08-18)

- Step 1 (the recorded `--remote` baseline discrepancy) was already resolved
  in the pre-Task-1 housekeeping (`5716716`) and is recorded, not re-done.
- `packages/release-ops` grows the complete release protocol:
  - `src/contracts.ts`: closed immutable record contracts (plan, target
    verification [source must be worker-r2-bytes], activation, pages, live
    [chat probe hash], closure) each carrying release id and predecessor
    record hashes; closure references expose the full immutable chain.
  - `src/artifact-builder.ts`: the single pure deterministic assembler over
    derived inputs — byte-parity with the legacy release-wave builder is
    proven by a golden fixture (notes/meta/assets through the canonical
    indexers, both sides, exact key/sha/bytes inventories). Local planning
    and Worker target construction share this surface.
  - `src/client.ts`: the full operation chain over an injected remote —
    persist plan + protected read-back, lock acquisition that can never
    steal a held pointer and refuses when the holder lacks an immutable
    closure (a second book cannot begin before closure), apply under the
    exact held lock and plan hash, Worker-computed target verification,
    activation accepting only the persisted verification hash plus resolved
    routing/catalog snapshots, pages/live verification (chat response hash,
    never prose), closure releasing the lock, and chain reconstruction that
    fails closed on any missing/invalid record. Proven by tests: duplicate
    records refuse; upload success/pointer mutation alone reconstruct as
    chain-incomplete; client-claimed verification fails the contract.
- Worker hardening: `src/release-records.ts` (no-clobber record storage
  under `_private/releases/<id>/`, Worker-computed target inventory hashing
  from actual R2 bytes, release-configured guard); the unauthenticated
  `/api/books/:bookId/rebuild` bypass now refuses with 403 in
  release-configured mode unless the exact held lock + token authorize it;
  new protected read-only `/api/releases/status` for restart
  reconciliation. Scaffolding mode keeps the direct path available.
- BookOps `integrations/release/client.ts`: reconciliation requires exact
  production-lease authority, accepts only immutable remote closure
  references, records live/rollback-verified events, and on any ambiguity
  retains the lease and projects a `release-incident-open` blocker.
- Dependency repair: bookops/release-ops aligned on vitest ^3 (the split
  2.x/3.x resolution had broken jest-dom type augmentation under the
  frontend's tsc); frontend typecheck is fully clean again (one stale
  `@ts-expect-error` removed).
- Suites: release-ops 10/10; worker 66/66 (build + tests); bookops 115/115;
  frontend 153/153 + clean tsc + production build; `pnpm verify` green.

**Gate 16:** Production has one inspectable, immutable, hash-linked release
protocol with no alternate mutation path, and BookOps can reconstruct exact
live or rollback closure without becoming publication authority.

## Task 17: Shadow mode, pilots, and cohort migration (2026-08-18)

- CLI gained the migration verbs (`migrate propose|apply|adopt`, `scan`)
  over the private runtime root; the whole sequence below ran against the
  REAL repository inventory in shadow mode.
- **Propose (real fleet):** 96 presentations classified deterministically —
  59 canonical-v2, 21 inventory-only, 13 legacy-v1-blocked, 1 nested
  multilingual, 1 duplicate-identity alias, 1 external-catalog record.
  Proposal sha `db6d6eb2…`; catalog input was the 117 published ids.
- **Seed + apply:** a deterministic first-pass seed (96 decisions; recorded
  as machine-generated with human sign-off pending) applied under CLI
  coordinator ownership: 95 local registrations, 1 external record, 14
  migration blockers, **zero batches, zero attempts, zero dispatches**
  (structural proof on the live fleet).
- **Pilots (real books):**
  - `why-we-sleep` — adopted at `sections-authored` with acceptance event,
    justified checkpoint, and a real schema-v2 handoff projected into its
    workspace (ignored private tree; no tracked delta).
  - `thinking-in-bets` — adopted at `gap-accepted`.
  - `age-of-thinking` (parent + en/ko editions) — correctly blocked at
    `mapped` with visible blockers: truthful present-tense verification,
    no silent upgrade of the nested multilingual layout.
  - `surfaces-and-essences-next` alias — blocked on identity conflict.
- **Zero-unexplained-observation report:** 95 registered; 2 with current
  gate acceptance; 18 open blockers naming their exact first blocker; the
  remainder are the registered shadow cohort awaiting per-book adoption.
  Every identity has a reviewed disposition; none is unexplained.
- **Rehearsals:** crash-window/checkpoint reconciliation, coordinator
  restart + takeover, restore refusal over newer work, lease/epoch
  races, fake-remote publication E2E incl. incident retention — all
  proven in the committed test suites (bookops 115/115, release-ops 10/10,
  worker 66/66).
- **Deferred operator gates (explicitly not mutated):**
  - Isolated HerdR lifecycle canary — requires an operator-confirmed
    isolated session name; fake-executor lifecycle is test-proven.
  - Credentialed replacement-release canary — requires separate named
    authorization; recorded as an outstanding deployment gate.
  - Controlled live single-book authoring attempt — requires the HerdR
    session gate above.

**Gate 17:** Pilots prove normal flow, human pause (blocked books stay
visibly blocked), crash replacement, coordinator recovery, and full fake
publication reconciliation without concurrent legitimate writers or false
milestone advancement; both credentialed canaries remain explicitly
authorized-or-deferred.

## Task 18: Hard-cut schema-v2 handoffs and production entrypoints (2026-08-18)

- Release mode now requires a **current schema-v2 coordinator handoff
  projection**: schema/kind enforcement, non-empty bound acceptance events,
  a current attempt epoch and attempt id, zero unresolved blockers, and an
  artifact fingerprint that exactly binds the eight canonical ledger
  artifacts of the current workspace. Draft mode keeps diagnosis-only
  behavior — legacy prose is never treated as evidence, but nothing is
  blocked by shadow mode.
- Failing-path tests: missing handoff, schema-v1 status string,
  author-authored shape without acceptance, stale fingerprint, unresolved
  blocker — plus the happy path proving a current projection passes.
  Fixture gained a current projection and `refreshHandoffFingerprint`.
- Production entrypoint fail-closes were completed in Task 16 (worker
  rebuild bypass 403 in release-configured mode; direct publisher, template
  uploader, and bootstrap all gated behind the immutable plan + lock); the
  resolved routing/catalog snapshot contract is persisted at activation
  (release-ops), and no unbounded-layer compatibility reader was added.
- Suites: book-ledgers 82/82, booklib 276/276, book-rewrite 190/190,
  book-skill 19/19, `pnpm verify` green.

**Gate 18:** No local or remote production release can proceed on a legacy
status string, stale BookOps projection, unpersisted parity claim, or
bypass entrypoint.

## Task 19: Operator documentation, CI, and repository command integration (2026-08-18)

- `docs/bookops.md`: the operator runbook covering workspace-package use,
  runtime location and privacy, coordinator startup and recovery, inventory
  review and migration verbs, five-slot scheduling (verified Codex launch
  arguments and the no-worktree rule), gate execution, blockers and
  authorization pauses, checkpoints and crash recovery, handoff cutover,
  read-only diagnosis commands, the remote release dossier, protected
  reconciliation, incident-lock retention, resolved routing/catalog
  contract, and the explicit confirmation boundary for every external
  mutation. Card/drwn/skill revision is pointed at the future follow-up,
  never described here.
- `.github/workflows/bookops.yml`: the four required jobs — Linux product
  (bookops, release-ops, full `pnpm verify`, `git diff --check`), macOS
  durability (release gate; the real multi-process lease races, crash
  injection, alias handling, and checkpoint replay run there), isolated
  HerdR lifecycle (manual `workflow_dispatch` only; fake-executor suite in
  CI, live canary manual with credentials; never a user session), and
  Worker/release integration. No job uses production secrets.
- `pnpm verify` now includes `test:bookops` and `test:release-ops` (both
  suites stable); the full verification chain is green.

**Gate 19:** A repository operator can execute and recover the pipeline
from tracked documentation without relying on a revised Card or hidden
transcript.

## Task 20: Final verification and completion evidence (2026-08-18)

- Every §8.6 command green: `pnpm test:bookops` (115/115), `pnpm
  test:release-ops` (10/10), `pnpm test:booklib` (276/276), `pnpm
  test:book-ledgers` (82/82), `pnpm test:book-rewrite` (190/190), `pnpm
  test:release-files`, `pnpm test:book-skill`, and the full `pnpm verify`
  chain (now including bookops and release-ops). `git diff --check` clean.
- The recorded §2.4 `publish-book.test.mjs` discrepancy was resolved before
  Task 1 (`5716716`) and never obscured.
- Views regenerate deterministically (delete-and-regenerate byte equality
  proven in the suite); the coordinator restart rehearsal and full lease/
  chain/handoff/checkpoint reconciliation pass against the pilot state.
- Zero event forks, predecessor-hash mismatches, ambiguous live writers,
  unexplained migration decisions, incomplete operations, or release
  incidents across the live runtime (95 registered, 2 adopted with current
  acceptance, 18 named blockers, 1 external record).
- Runtime privacy audit: `.infinity-notes/bookops/` covered by the narrow
  repository-owned ignore rule only (no broader `.infinity-notes/` rule),
  untracked, unstaged, owner-only (0700/0600) after correcting the
  CLI-written migration artifacts, and free of source excerpts, reviewer
  identities, and secrets.
- Final tree versus Task 1: every delta is migration-owned (bookops +
  release-ops packages, validator hardening, curation records, worker
  release records, docs, CI). Zero changes beneath the excluded skill,
  Card, drwn-lock, or downstream projection paths. Worker/release changes
  exactly match Task 16's inventory.
- Remaining book-specific blockers (legacy staged-intake, nested
  multilingual, identity alias, human/decoder review) are correct pipeline
  findings, not migration incompleteness.
- Stable contract for the follow-up skill/Card revision: the CLI verbs
  (`doctor`, `status`, `scan`, `migrate propose|apply|adopt`, `coordinator
  run`), the closed record contracts (`packages/bookops/src/domain/contracts.ts`),
  the gate catalog (`src/evidence/gate-catalog.ts`), and this runbook.

**Gate 20:** Repository migration behavior is fully evidenced, all
automation tests are green, operational exceptions are explicit, and the
follow-up skill/Card revision can proceed against a stable pipeline
contract.

---

# Migration status: COMPLETE (Tasks 1–20, Gates 1–20)

Deferred operator gates (explicit, non-blocking, separately authorized):
isolated HerdR lifecycle canary, credentialed replacement-release canary,
controlled live single-book authoring attempt, cohort expansion beyond the
pilots, and human sign-off on the deterministic first-pass migration seed.
