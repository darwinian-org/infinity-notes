# Infinity Notes BookOps Repository Migration Implementation Plan

> Execute through the plan-execution workflow in the primary repository
> checkout. This plan expressly forbids creating or using a new Git worktree.

**Status:** Planning
**Created:** 2026-08-16
**Updated:** 2026-08-16
**Goal:** Migrate the current Infinity Notes repository from manually recorded,
book-local authoring coordination to the BookOps pipeline defined in the
approved target architecture, while preserving canonical book contracts,
private-source boundaries, existing publication authority, and all unrelated
working-tree changes.
**Architecture:** A private `@infinity-notes/bookops` workspace package owns
the file-backed control plane and a foreground coordinator. Canonical book
predicates are hardened before BookOps consumes them; content-addressed gate
observations remain separate from attempt-bound acceptance; global
scope-addressed events, epochs, and leases preserve replay and exclusivity.
Publication remains an external authority, but its Worker/release protocol is
hardened to persist immutable plan, parity, activation, Pages, live, rollback,
and closure evidence before BookOps can project a terminal state.
**Tech Stack:** Node.js ESM/TypeScript where it improves contracts, Node test
runner and Vitest, pnpm 10.16.0, SHA-256 canonical JSON, exclusive-create plus
atomic-replace/fsync semantics, Hono/Cloudflare Worker and R2 release records,
HerdR 0.8.0 protocol 19, Codex CLI 0.147.0, and existing Infinity Notes
book/runtime packages.
**Primary Reference:**
`.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`

---

## 1. Scope boundary

This document covers only the repository pipeline migration. It includes:

- hardening the canonical source, ledger, section, render, semantic acceptance,
  rights, privacy, and aggregate gate authority before BookOps consumes it;
- the private BookOps package, CLI, and foreground coordinator;
- the private file-backed operational store;
- registry, batches, events, views, leases, observations, attempt acceptance,
  blockers, and recovery;
- reuse and refactoring of existing book validators into stage-specific
  canonical predicates without creating a parallel validator family;
- schema-v2 BookOps handoff generation as a projection and release-boundary
  freshness enforcement that never treats handoff as editorial authority;
- a HerdR adapter and scheduler for four author agents plus one flex/verifier;
- migration of current local book inventory into reviewed BookOps records;
- shadow-mode, pilot, cohort, and final repository cutover;
- tracked curation normalization and hash-bound curation evidence;
- Worker and release-client changes required to remove production bypasses and
  realize immutable remote parity, Pages, live, rollback, and closure evidence;
- repository scripts, tests, documentation, and completion evidence.

It explicitly excludes the following follow-up work:

- changes under `packages/infinity-notes-skills/`;
- changes to `.agents/skills/`, `.claude/skills/`, or `.codex/skills/`;
- creation, revision, publication, or installation of an Infinity Notes Card;
- changes to `.agents/drwn/card.lock` or other Worker intent;
- `drwn use`, `drwn write`, Card publication, or downstream materialization;
- revisions to agent-facing Infinity Notes skill instructions.

Those skill/Card changes require a separate follow-up analysis and task plan
after the repository pipeline exposes a stable, tested operating contract. The
follow-up must treat this migration's accepted CLI, schemas, and runbook as
evidence rather than designing them again. See
`.ai/analyses/cl0021_infinity_notes_bookops_skill_card_worker_revision_target_architecture.md`
and
`.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_task_plan.md`.
Worker runtime and release-protocol changes are not skill/Card changes and
remain in scope here because the current remote protocol cannot prove CL-21
publication closure.

## 2. Evidence-backed starting point

### 2.1 Repository and tools

- The repository uses `pnpm@10.16.0`; current book utilities are mostly
  dependency-free Node ESM, while long-lived application packages use typed
  workspace boundaries and Vitest.
- Current relevant versions are `codex-cli 0.147.0`, `herdr 0.8.0`, and
  `drwn 1.3.0`. `drwn` is recorded only as follow-up context; it is not used by
  this plan.
- The primary worktree is on `main`, ahead of `origin/main`, with substantial
  pre-existing modified, deleted, and untracked paths.
- At drafting time, planned migration-owned paths already containing user work
  include `pnpm-lock.yaml`,
  `packages/create-infinity-notes/src/integration.test.ts`,
  `packages/create-infinity-notes/template/upload.sh`,
  `packages/frontend/src/pages/home.tsx`,
  `packages/frontend/src/pages/home.test.tsx`, and
  `scripts/book-rewrite/publish-book.test.mjs`. Task 1 must attribute their exact
  pre-existing diffs. Later tasks may preserve and extend an aligned delta or
  stop for ownership resolution; they may not replace it with the plan's
  assumed baseline.
- No `.infinity-notes/` runtime root exists yet, and `.gitignore` does not yet
  ignore it.
- Private `examples/*` book trees are already ignored except for explicit
  sanitized examples and multilingual descriptors.

### 2.2 Canonical book and publication contracts

The migration must call or import the current implementations rather than
creating parallel validators:

- `scripts/booklib/build-source.mjs` owns staged source intake and exact
  authorization validation before source-byte access.
- `scripts/book-rewrite/validate-sections.mjs` exports `validateSections`.
- `scripts/book-rewrite/validate-notes.mjs` exports `validateBook`.
- `scripts/book-rewrite/audit-quote-integrity.mjs` exports `auditBook`.
- `scripts/booklib/validate-ledgers.mjs` exports `validateLedgers`.
- `scripts/booklib/render-notes.mjs` exports `renderNotes`.
- `scripts/booklib/link-check.mjs` exports `checkLinks`.
- `scripts/book-rewrite/release-wave.mjs` exports immutable plan, remote-lock,
  and exact-inventory primitives and uses the Worker release-lock endpoints.
- `scripts/booklib/inventory.mjs` contains useful directory-inventory logic but
  currently executes unconditionally and exposes no reusable functions.

The local BookOps `production` lease must supplement, never replace, the remote
release lock acquired and asserted by `release-wave.mjs`.

The implementations are reusable but not yet sufficient gate authority:

- `build-acceptance.mjs` mechanically assigns every decoder dimension score 2;
- `approve-reviews.mjs` and `promote-approvals.mjs` can hard-code identities and
  turn pending records into approvals;
- the ledger and section JSON schemas are not executed by their runtime
  validators;
- aggregate ledger validation cannot independently prove `mapped`,
  `gap-accepted`, and `graph-approved`;
- source intake lacks exported read-only predicates for every staged boundary;
- the generated concept/thread workflow emits legacy records that do not match
  current section requirements;
- render performs one committed generation and overwrites decoder acceptance;
- quotation-rights and public-identity closure are not complete aggregate
  release gates; and
- current release closure does not persist or expose Pages/live/chat evidence.

These are migration prerequisites, not reasons to create BookOps-owned
editorial semantics.

### 2.3 Local inventory evidence captured on 2026-08-16

- 95 direct directories exist beneath `examples/`.
- 88 paths have a direct `meta.json`: 87 regular files and one symlink alias at
  `examples/surfaces-and-essences-next/meta.json` whose identity must be
  classified explicitly.
- `age-of-thinking` instead has independently published `en` and `ko`
  metadata beneath nested directories.
- 74 direct directories have `book-build/source-manifest.json`.
- 59 manifests are schema-v2 at the `finalized` stage.
- 15 manifests are legacy schema-v1 records with no staged-intake state.
- 15 direct metadata directories have no source manifest.
- 58 books have `book-build/handoff.json`; 57 identify as schema version 1,
  while all 58 claim `private-authoring-complete`.
- The frontend explicitly lists 117 published catalog IDs. Published catalog
  identity and local workspace identity are not one-to-one.

These counts are evidence for migration design, not hardcoded acceptance
values. Task 1 must regenerate them because private inventory can change.

### 2.4 Test baseline captured on 2026-08-16

- `pnpm test:booklib`: 254 passed, 0 failed.
- `pnpm test:book-skill`: 19 passed, 0 failed.
- `pnpm --dir packages/infinity-notes-skills test`: 20 passed, 0 failed.
  This result is contextual only; that package is outside this plan's scope.
- `pnpm test:book-rewrite`: 186 passed, 1 failed.
- The existing failure is
  `apply initializes a missing recovery marker while preserving fail-closed
  preview inventory` in `scripts/book-rewrite/publish-book.test.mjs`. The
  current command log contains `r2 object put --remote ...`, while the modified
  test expects the older substring without `--remote`.

The migration must not hide or normalize that failure. Task 1 records it as a
pre-existing baseline; it must be resolved as an explicit publication-tooling
increment before remote release work begins, not deferred until final closure.

### 2.5 Repository migration and target-architecture learnings

The task order encodes the following findings from the repository audit. They
are constraints on implementation, not optional documentation commentary:

1. **Evidence hardening is the first migration phase.** Current helpers can
   mechanically fabricate records that structural validators accept as human
   approval or semantic acceptance. BookOps cannot import or schedule against
   that evidence until the canonical predicates and provenance boundary are
   repaired.
2. **Discovery does not establish intent.** Filesystem roots, metadata, public
   catalog entries, and legacy handoffs are candidate observations. Only a
   reviewed seed manifest decides registration, external-only disposition, or
   exclusion.
3. **Adoption records present truth, not imagined history.** Migration creates a
   `baseline-adopted` event and a real verification attempt; it does not enroll
   the whole fleet, backfill fictional attempts, or reinterpret legacy handoff
   prose as historical execution.
4. **Private dirty state is part of proposal identity.** Proposal drift checks
   bind the exact relevant tracked, modified, untracked, ignored, alias, and
   catalog inventory. A Git commit hash alone is insufficient.
5. **Atomic files do not make an atomic operation.** Every compound transition
   names its commit point and replay rule. Immutable/exclusive create is used
   for authority and ownership; atomic replace is used only for replaceable
   records and projections.
6. **Global authority requires global paths.** Presentation event history spans
   batches, while book, shared-platform, shared-curation, and production leases
   must collide across every open batch.
7. **Observing a gate and accepting it are distinct.** Content-addressed current
   evidence may survive an identical replacement attempt, but advancement must
   be reaccepted under the new coordinator, attempt, epoch, and fencing token.
8. **The coordinator must stay alive.** A foreground deterministic tick owns
   heartbeat, reconciliation, HerdR/process inspection, verification, renewal,
   scheduling, dispatch, and projection; disconnected one-shot commands cannot
   provide those guarantees.
9. **Handoffs and views are repaired last.** Their absence or staleness is
   projection drift, not editorial regression, and neither may prove its own
   milestone.
10. **Recovery and publication claims must match their evidence.** Hash-only
    checkpoints are non-restorable, and publication is non-terminal until an
    inspectable immutable chain proves exact parity, activation, resolved
    routing/catalog, matching Pages, live/chat verification, and closure or
    rollback.
11. **Shadowing is temporary.** Shadow, pilot, and cohort phases reduce migration
    risk; they do not create a permanent legacy reader, compatibility mode, or
    alternate production path.
12. **The stable boundary is a package API.** `packages/bookops` and
    `packages/release-ops` own long-lived domain logic; root scripts and existing
    validators remain thin operator/canonical adapters.

### 2.6 SCQA amendment rationale

#### SCQA A — Canonical evidence before orchestration

- **Situation:** Existing book artifacts and validators are the approved
  editorial authority and already cover much of the required pipeline.
- **Complication:** Runtime schemas and intermediate predicates are incomplete,
  while supported helpers can mechanically create records that appear to prove
  human approval or score-2 semantic acceptance.
- **Questions:** Which evidence can baseline adoption trust? How can BookOps
  project intermediate milestones without creating a second validator family?
  When may rendering and decoder acceptance advance?
- **Answers:** Tasks 2–3 execute the closed schemas, expose each canonical
  read-only predicate, retire fabrication paths, require exact double-render
  determinism, and make semantic/human evidence subject to explicit provenance
  admission. BookOps consumes one gate registry over those predicates.

#### SCQA B — Durable authority in a file-backed store

- **Situation:** A private file-backed store fits one local coordinator and is
  easier to inspect and recover than a service or binary database.
- **Complication:** Per-file rename does not atomically commit related records;
  batch-local histories split presentation truth; batch-local leases allow the
  same global resource to be acquired twice; mutable predecessors and epoch
  heads can hide edits or resets.
- **Questions:** What record commits each transition? Where do global resources
  collide? How are historical edits, crashes, and epoch resets detected?
- **Answers:** Tasks 4–7 introduce distinct exclusive-create/atomic-replace
  primitives, scope-addressed hash-chained events, immutable attempts and epoch
  allocations, global leases, explicit operation commit points, and idempotent
  replay. Replaceable heads and views are projections only.

#### SCQA C — Executable coordination and truthful recovery

- **Situation:** HerdR can start and observe a five-slot Codex fleet, and
  canonical artifacts can be reverified after interruption.
- **Complication:** A one-shot CLI cannot own heartbeats or scheduling; HerdR
  snapshot lacks complete process identity; timeout alone cannot fence a writer;
  identity-only checkpoints cannot restore bytes.
- **Questions:** Who owns mutation between commands? What proves an attempt is
  still the same live process? Who owns restore/projection writes? When must the
  scheduler stop instead of claiming recovery?
- **Answers:** Tasks 11–13 implement a foreground deterministic coordinator,
  bind HerdR session/pane/revision to OS PID/start identity, require global book
  leases for every book-root write, and expose checkpoint restorability as a
  scheduling predicate.

#### SCQA D — Honest fleet adoption and publication closure

- **Situation:** The repository has a mixed local/private fleet and a working
  rolling-release foundation with a remote lock.
- **Complication:** Filesystem/catalog discovery cannot establish inventory
  intent; legacy handoffs overstate completion; current remote state overwrites
  lock history, trusts client parity, lacks Pages/live/chat evidence, and retains
  direct mutation paths.
- **Questions:** What history may migration truthfully create? How are
  external-only identities represented? What makes `live-verified` or rollback
  reconstructable after a restart? When is hard cut safe?
- **Answers:** Tasks 14–18 use a fingerprint-bound reviewed seed, present-tense
  baseline verification, explicit external records/exclusions, normalized
  tracked curation, immutable remote dependency records, protected inspection,
  persisted parity, resolved routing/catalog, Pages/live/chat verification, and
  zero-bypass enforcement after shadow and pilot gates.

## 3. Target repository state

The repository migration is complete only when all of the following are true:

1. `pnpm bookops` exposes the accepted BookOps command surface.
2. All runtime records live beneath `.infinity-notes/bookops/`, are ignored,
   owner-only, atomic, schema-validated, and free of source excerpts and
   secrets.
3. A single coordinator and exclusive resource leases serialize legitimate
   writers without claiming hostile-process isolation.
4. Book state is derived from canonical artifacts, current authorization
   dispositions, validator results, and exact fingerprints; state can regress.
5. Agent completion and HerdR terminal state never advance editorial evidence
   without a current content-addressed gate observation and a separate
   attempt-bound acceptance event.
6. An expired lease cannot be stolen until the prior process is proven absent
   or explicitly terminated and fenced.
7. Replacement agents receive verified artifacts, current gate observations,
   attempt-acceptance history, checkpoints, and the first invalid transition
   rather than predecessor transcripts.
8. `book-build/handoff.json` is coordinator-generated schema-v2 state bound to
   the current workspace, artifact hashes, attempt, epoch, gate observations,
   and acceptance events.
9. Schema-v1 handoffs are rejected at the final release boundary after eligible
   workspaces have been migrated or explicitly blocked.
10. Local publication serialization supplements a hardened remote release
    protocol whose immutable records prove the plan, target parity, activation,
    Pages deployment, live matrix including book chat, rollback when needed,
    and exact closure.
11. Every discovered local and published presentation is accounted for by an
    accepted registry record, an explicit external/live-only record, or a
    reviewed exclusion.
12. Four Codex Sol/medium author slots plus one flex/verifier slot can be
    scheduled without worktrees or concurrent writes to a book/shared resource.
13. Operator views reconstruct exactly from authoritative records and can be
    deleted and regenerated without loss of state.
14. Repository documentation explains normal operation, authorization pauses,
    crash recovery, reconciliation, and publication incidents.
15. Production has no direct upload or rebuild path that bypasses the immutable
    plan and remote lock, and the active release binds an immutable resolved
    routing map and catalog snapshot.
16. Existing workspaces enter BookOps through present-tense baseline adoption;
    helper-generated approval, semantic acceptance, and handoff prose do not
    become trusted evidence without explicit provenance review.
17. No Card, agent-skill, or skill-distribution state changes as part of this
    plan.

## 4. Selected migration strategy

### 4.1 Alternatives considered

#### Alternative A: Big-bang conversion and immediate enforcement

Implement BookOps, import all books, replace all handoffs, and turn on the
release guard in one change. This appears shorter but would combine software
correctness, ambiguous inventory classification, private-state migration, and
release enforcement into one failure domain. A defect could block every book
or incorrectly bless legacy state.

#### Alternative B: Staged shadow migration with explicit cutover gates

Implement the control plane behind read-only and explicit-apply boundaries,
reconcile current books in shadow mode, pilot representative cases, migrate
cohorts, and enforce schema-v2 handoffs only after a zero-ambiguity cutover
audit. This keeps canonical artifacts authoritative and makes rollback a matter
of stopping BookOps mutation rather than reversing editorial bytes.

#### Decision

Use Alternative B. It is the only strategy consistent with the observed mixed
inventory, the dirty primary worktree, legacy handoffs, crash recovery goals,
and the existing independent release lock.

### 4.2 Migration phases

```text
evidence-authority hardening
  -> BookOps durable foundation
  -> read-only shadow derivation
  -> offline migration proposal
  -> reviewed registry import
  -> baseline verification adoption
  -> checkpoint/manual coordinator pilot
  -> controlled authoring pilot
  -> HerdR one/two/four-plus-flex canaries
  -> cohort migration
  -> schema-v2 handoff reprojection
  -> curation normalization
  -> remote publication hardening
  -> replacement-release pilot
  -> release-boundary enforcement
  -> repository closure
  -> separate skill/Card revision plan
```

No phase advances merely because implementation code exists. Each phase has an
evidence gate and a reversible stopping point.

## 5. Safety and execution constraints

- **Do not create or use a Git worktree.** Execute only in the current primary
  checkout.
- Preserve all pre-existing changes. Capture and compare `git status --short`
  before and after every task that touches tracked files.
- Do not stage, commit, push, deploy, publish, or mutate external state unless
  the user separately authorizes that exact action. Local Worker source changes
  and tests are within implementation scope; production deployment is not
  implied.
- Add the narrow `/.infinity-notes/bookops/` rule to `.gitignore` before
  creating the runtime root.
- Fail before mutation if the runtime root or any contained path is tracked,
  staged, outside the repository, symlink-aliased, group/world-readable, or not
  covered by the ignore rule.
- Mutating BookOps commands default to planning output and require explicit
  `--apply`. Remote actions require a distinct confirmation boundary.
- Read-only inspection remains available when the coordinator lease or a
  resource scope is blocked.
- Never copy candidate source books, normalized source bytes, authorization
  evidence, reviewer identities, or secrets into BookOps events or views.
- Never interpret BookOps registry membership as source-processing or
  publication permission.
- Never edit canonical artifacts merely to preserve a derived milestone.
- Never reassign a book on timeout alone.
- Never allow an author agent to modify shared validators, generators,
  repository configuration, frontend curation, or publication state.
- Never accept current human/semantic evidence solely because its schema and
  hashes pass; baseline adoption requires the evidence-admission policy.
- Run all Codex agents in the same repository with exact book-root scopes and
  the batch's `no_worktrees: true` invariant.

## 6. Proposed code and runtime layout

### 6.1 Tracked repository implementation

```text
packages/bookops/
├── package.json
├── tsconfig.json
├── tsup.config.ts
├── src/
│   ├── cli/
│   ├── domain/
│   ├── filesystem/
│   ├── evidence/
│   ├── stores/
│   ├── checkpoints/
│   ├── coordinator/
│   ├── views/
│   └── integrations/
│       ├── herdr/
│       └── release/
└── test/
    └── fixtures/
packages/release-ops/
├── package.json
├── src/
│   ├── curation.ts
│   ├── contracts.ts
│   ├── artifact-builder.ts
│   ├── client.ts
│   └── cli.ts
└── test/
packages/worker/src/
├── release-contracts.ts
└── release-records.ts
scripts/booklib/
├── inventory-core.mjs
└── inventory.mjs
scripts/book-rewrite/
└── canonical gate and renderer entrypoints backed by shared predicates
scripts/bookops.mjs             # optional thin CLI wrapper
docs/
└── bookops.md
```

`packages/bookops` is private and may remain dependency-light. The package
boundary is selected for a long-lived control plane with approximately thirty
modules, a foreground process, schemas, persistence, and external adapters; it
does not imply publication to npm. Existing book entrypoints may remain as thin
canonical adapters while skill revision is deferred. `packages/release-ops`
owns publication orchestration but never replaces Worker/R2 authority.

### 6.2 Private runtime state

```text
.infinity-notes/bookops/
├── coordinator/active.json
├── registry/books/<presentation-id>.json
├── registry/external/<presentation-id>.json
├── batches/<batch-id>/manifest.json
├── events/coordinator/<scope-id>/<event-id>--<event-sha256>.json
├── events/batches/<batch-id>/<event-id>--<event-sha256>.json
├── events/presentations/<presentation-id>/<event-id>--<event-sha256>.json
├── observations/<presentation-id>/<gate-id>/<observation-id>.json
├── attempts/<resource-id>/<attempt-id>.json
├── epochs/<resource-id>/allocations/<epoch>.json
├── epochs/<resource-id>/head.json
├── leases/books/<presentation-id>.json
├── leases/shared-platform.json
├── leases/shared-curation.json
├── leases/production.json
├── migrations/<migration-id>/proposal.json
├── migrations/<migration-id>/seed-manifest.json
├── migrations/<migration-id>/result.json
├── views/batches/<batch-id>/status.json
├── views/batches/<batch-id>/status.md
├── views/status.json
├── views/status.md
└── recovery/<presentation-id>/<checkpoint-id>/
    ├── manifest.json
    └── files/
```

Directories use mode `0700` and files use mode `0600`. Immutable records and
ownership claims use verified no-clobber creation; replaceable records use
same-directory temporary write, flush, rename, parent flush, and read-back.
Every multi-record operation declares a commit point and idempotent
reconciliation rule. The normal state transition commits at its hash-chained
event; ownership acquisition commits at its exclusive ownership record. Epoch
allocations are immutable and `head.json` is a rebuildable projection.
Handoffs and views are always written last.

### 6.3 Public programmatic seams

At minimum, modules should expose testable functions corresponding to:

```js
resolveBookOpsRoot({ repositoryRoot })
assertPrivateRuntimeBoundary({ repositoryRoot, runtimeRoot, gitInspector })
readValidatedRecord(path, contract)
atomicWriteJson(path, value, { mode })
exclusiveCreateRecord(path, value, { mode })
fingerprintArtifacts({ workspace, paths })
appendEvent({ scope, predecessorId, predecessorSha256, event })
observeGate({ gateId, workspace, context })
acceptObservation({ observationId, attempt, epoch, token })
derivePresentationState({ registry, events, leases, scan, observations })
acquireCoordinatorLease(input)
acquireResourceLease(input)
runCoordinatorTick(input)
reconcilePresentation(input)
buildHandoffProjection(input)
createCheckpoint(input)
inspectHerdr(snapshot)
buildReadyQueue(input)
proposeMigration(input)
adoptBaseline(input)
reconcilePublication(input)
```

Time, process inspection, filesystem mutation, HerdR execution, Git
inspection, and remote publication observation must be injected at their
boundaries so tests do not depend on a live agent fleet, real PIDs, credentials,
or production services.

### 6.4 Key contract scaffolding

The implementation may refine names, but it must preserve these separations in
its public domain API:

```ts
type Sha256 = `sha256:${string}`
type ResourceId =
  | `book:${string}`
  | 'shared:platform'
  | 'shared:curation'
  | 'production'

interface GateObservation {
  schemaVersion: 1
  observationId: Sha256
  presentationId: string
  gateId: string
  canonicalWorkspace: string
  artifactFingerprint: Sha256
  validatorBundleFingerprint: Sha256
  executionEnvironmentFingerprint: Sha256
  authorityBindingsFingerprint: Sha256
  externalStateFingerprint: Sha256 | null
  checkedAt: string
  validUntil: string | null
  status: 'passed' | 'failed'
  findings: readonly StructuredFinding[]
}

interface GateAcceptance {
  observationId: Sha256
  coordinatorInstanceId: string
  batchId: string
  presentationId: string
  attemptId: string
  epoch: number
  fencingTokenSha256: Sha256
  acceptedAt: string
}

interface ProcessIdentity {
  herdrVersion: '0.8.0'
  herdrProtocol: 19
  herdrSchema: 1
  agentSessionId: string
  paneId: string
  terminalId: string
  stateChangeSequence: number
  paneRevision: number
  pid: number
  processStartedAt: string
}
```

Compound writes declare their authority explicitly rather than relying on a
generic transaction helper:

```ts
interface DurableOperation<Input, Payload> {
  operationType: string
  validate(input: Input, current: StoreSnapshot): Promise<void>
  prepare(input: Input): Promise<Payload> // immutable payloads only
  commit(payload: Payload): Promise<CommitReference>
  reconcile(commit: CommitReference): Promise<void> // idempotent projections
}

type CommitReference =
  | {kind: 'event'; eventId: string; eventSha256: Sha256}
  | {kind: 'ownership'; path: string; recordSha256: Sha256}
```

One tick is a pure ordering shell over injected effects:

```ts
interface CoordinatorTick {
  reconcileCommittedOperations(): Promise<void>
  inspectOwnershipAndProcesses(): Promise<void>
  fenceOrRecoverAmbiguity(): Promise<void>
  verifySettledAttempts(): Promise<void>
  renewExactLeases(): Promise<void>
  deriveReadyQueue(): Promise<readonly Assignment[]>
  dispatchAuthorizedWork(assignments: readonly Assignment[]): Promise<void>
  regenerateProjections(): Promise<void>
}
```

The release client returns immutable remote references, never a boolean
`published` result:

```ts
interface ReleaseClosureReference {
  releaseId: string
  planSha256: Sha256
  targetVerificationSha256: Sha256
  activationSha256: Sha256
  resolvedRoutingSha256: Sha256
  resolvedCatalogSha256: Sha256
  pagesVerificationSha256: Sha256
  liveOrRollbackVerificationSha256: Sha256
  closureSha256: Sha256
  disposition: 'live-verified' | 'rollback-verified'
}
```

## 7. Core migration rules

### 7.1 Inventory classifications

The importer must classify rather than upgrade:

| Observed state | Migration disposition |
| --- | --- |
| Direct schema-v2 staged manifest | Propose canonical presentation and current evidence scan |
| Finalized schema-v2 manifest | Propose active or completed presentation based on fresh gates, not handoff status |
| Schema-v1 manifest | Register only after review with blocker `legacy-staged-intake-migration-required` |
| Metadata with no manifest | Propose inventory-only record with `source_manifest: null` |
| Published ID without local workspace | Propose a separate external inventory observation or reviewed exclusion; never invent a registry workspace |
| Nested multilingual metadata | Propose separate presentation IDs bound to reviewed nested workspaces |
| Handoff without exact supporting evidence | Treat as legacy evidence to reconcile, never as completion authority |
| Conflicting identities or paths | Block import until a human resolves the exact presentation mapping |

The proposal may read metadata, staged manifests, handoffs, tracked frontend
catalog identity, and filesystem path/type/hash information. It must not read
source candidate or normalized source contents merely to classify inventory.

### 7.2 Evidence admission and enforcement order

1. Quarantine known mechanically generated acceptance and helper-promoted
   approval patterns as legacy-unverified; schema validity alone cannot admit
   them.
2. Rederive mechanically reproducible observations with the hardened canonical
   gates.
3. Require explicit provenance review for human and semantic evidence; missing
   proof becomes `awaiting-human-review` or `decoder-acceptance-required`.
4. Run shadow reconciliation without creating attempts or durable acceptance.
5. Import only an explicit reviewed seed manifest and present-tense
   `baseline-adopted` events.
6. Allocate real migration-verification attempts/epochs and global book leases
   before accepting observations, creating checkpoints, or generating handoff
   v2. Baseline adoption does not create an execution batch or dispatch work.
7. Keep schema-v1 source books blocked from new source work until they pass the
   canonical staged-intake migration.
8. Produce a zero-unexplained-record cutover audit, then replace the legacy
   release behavior in one hard cut. Do not add a permanent dual-read or runtime
   bypass.

This ordering avoids false completion while keeping construction in shadow
mode. It does not implement backward compatibility as a product feature.

### 7.3 No dual authority

- Canonical book files and validators own editorial evidence.
- BookOps owns coordination history, leases, attempts, blockers, views, and
  handoff projection.
- HerdR owns live pane/process observation and input delivery.
- The remote release lock owns publication serialization across operators.
- Immutable remote release records own publication evidence and closure;
  BookOps stores only verified references and local coordination history.
- Schema-validated tracked frontend curation owns public curation identity.
- Manual `.ai/tasks` progress notes become historical evidence, not mutable
  BookOps state.

## 8. Testing strategy (TDD contract)

### 8.1 Behaviors and invariants

- Runtime paths cannot escape the configured repository or private root.
- Every accepted record passes its exact schema contract.
- Atomic-write interruption leaves either the old record or the complete new
  record, never a trusted partial record.
- Event chains reject missing predecessors, forks, cycles, duplicate IDs, and
  cross-scope predecessors.
- Views are disposable and deterministic.
- Registry state never implies editorial progress.
- A presentation belongs to no more than one open execution batch.
- Coordinator and resource acquisition are exclusive.
- Lease expiry alone never permits reassignment.
- Old epochs and fencing tokens cannot settle, renew, or complete work.
- Source authorization is checked before any prohibited byte read.
- Gate observations bind presentation, workspace, artifact set, validator
  bundle, execution environment, authorization/review predicates, external
  state, and validity window. Attempt acceptance separately binds coordinator,
  attempt, epoch, and token.
- Any changed upstream artifact, validator, environment, authority, expiry, or
  external state invalidates dependent observations and acceptances.
- HerdR `idle`, `done`, `blocked`, `unknown`, missing, or stalled states do not
  independently advance editorial evidence.
- Checkpoint restore is explicit, fenced, path-limited, and gate-verified.
- Schema-v2 handoffs are coordinator-generated and current-hash-bound.
- The local production lease never substitutes for the remote release lock.
- Events, views, prompts, and logs do not contain tokens or source excerpts.
- Helper-generated approval or all-score-2 decoder acceptance cannot enter
  baseline adoption as trusted human/semantic evidence without explicit
  provenance review.
- Production cannot mutate through a direct uploader, unauthenticated rebuild,
  bootstrap bypass, or release path lacking the exact immutable plan and remote
  lock.
- `live-verified` requires immutable parity, routing/catalog, Pages, full live
  matrix, book-specific chat, and closure evidence.

### 8.2 Layer ownership (unit / integration / smoke / E2E)

- **Unit:** contracts, identifiers, canonical JSON, path safety, fingerprints,
  event reduction, gate dependency invalidation, scheduler predicates, and
  prompt construction.
- **Filesystem integration:** atomic writes, permissions, lock acquisition,
  event branches, orphan temporary files, checkpoints, and view regeneration
  in `mkdtemp` fixtures.
- **Repository integration:** canonical validator adapters against generated
  small book fixtures, Git ignore/tracking inspection, strict handoff release
  validation, and importer dry runs.
- **HerdR contract:** fake executor tests for every response; read-only live
  smoke test only when a HerdR server is already available.
- **Publication integration:** fake R2/Worker/Pages services plus Worker tests,
  release-client tests, and exact artifact-builder equivalence. No credentialed
  production mutation in automated tests.
- **Manual pilot:** one structurally current book and one intentionally blocked
  case, followed by a controlled crash/replacement rehearsal.

### 8.3 TDD sequence (ordered red → green increments)

1. Make current evidence defects visible and fail adoption.
2. Execute closed artifact schemas and separate every canonical milestone.
3. Prove authorization-before-read and double-render determinism.
4. Add private-root and durable filesystem primitives.
5. Add global hash-chained events, observations, attempts, epochs, and leases.
6. Add read-only scanner and deterministic shadow projections.
7. Add baseline adoption without fabricated history.
8. Add checkpoints, recovery lease ordering, and operation-level crash replay.
9. Add foreground coordinator and deterministic tick.
10. Add HerdR identity/adoption/fencing in an isolated session.
11. Normalize curation and bind it to Git/test/build evidence.
12. Persist immutable remote release evidence and remove mutation bypasses.
13. Add publication orchestration and rollback/reconcile.
14. Run synthetic, private-authoring, and replacement-release canaries.
15. Hard-cut legacy handoff and production entrypoints.

Every increment follows: focused failing test → verify expected failure →
minimal implementation → focused pass → affected regression suite. A task does
not begin its next behavioral increment while the current one is red.

### 8.4 Case catalog

- every milestone and every adjacent first-invalid transition;
- pre-extraction, extraction, and finalized source stages, including a source
  reader sentinel that must not be called before authorization;
- unknown fields, wrong schema versions, book-specific policy leakage, missing
  concept inventory, and stale chapter map;
- helper-generated approval/acceptance taint and explicit provenance adoption;
- render-after-acceptance invalidation and byte-identical double render;
- absent/ignored/tracked/staged/over-permissive runtime roots;
- path traversal, symlink, hardlink, inode, Unicode normalization, case-fold,
  portable-name, and changed-during-hash failures;
- exclusive-create and replace races across real processes;
- edited event predecessor, branch, gap, duplicate ID, monotonic epoch after
  lease removal, and multi-record crash points;
- shadow observation without attempt versus accepted observation under a live
  epoch;
- restorable versus identity-only checkpoint and recovery lease-before-write;
- HerdR server absent, version/protocol mismatch, start, stall, blocked,
  unknown, settle, exit, adoption, and fencing;
- schema-v2, schema-v1, inventory-only, external-only, nested multilingual,
  symlink alias, duplicate identity, and dirty-proposal drift migration cases;
- direct uploader/rebuild/bootstrap bypasses;
- no remote lock, stale pointer, missing persisted parity, mismatched Pages,
  failed book chat, ambiguous release, rollback, and restart reconciliation.

### 8.5 Harness, fixtures, and test data

- Use synthetic schema-v2 book fixtures; never commit private source bytes,
  authorization evidence, or reviewer identities.
- Use `mkdtemp` temporary repositories for Git, permission, alias, race, and
  crash tests; clean them in test teardown.
- Use injected clocks, process inspectors, ID generators, filesystem fault
  points, HerdR executors, and release services.
- Keep captured HerdR protocol-19/schema-1 responses free of terminal content;
  run real lifecycle tests only in an isolated named macOS session.
- Use fake R2, Worker, Pages, browser/live-matrix, and chat responses in CI.
- Maintain one golden release fixture proving the local artifact builder and
  Worker rebuild produce exact identical inventories.

### 8.6 Commands and environment

Add the following root scripts:

```json
{
  "bookops": "pnpm --filter @infinity-notes/bookops build --silent && pnpm --filter @infinity-notes/bookops bookops",
  "test:bookops": "pnpm --filter @infinity-notes/bookops test",
  "release-ops": "pnpm --filter @infinity-notes/release-ops build --silent && pnpm --filter @infinity-notes/release-ops release-ops",
  "test:release-ops": "pnpm --filter @infinity-notes/release-ops test"
}
```

`pnpm verify` must include `pnpm test:bookops` before final cutover. The focused
and full evidence commands are:

```text
pnpm test:bookops
pnpm test:release-ops
pnpm test:booklib
pnpm test:book-ledgers
pnpm test:book-rewrite
pnpm test:release-files
pnpm test:book-skill
pnpm verify
git diff --check
git status --short --branch
```

The pre-existing book-rewrite failure must either remain identically
documented during evidence-only work or be resolved in the publication
hardening phase before any release pilot.

Use Node 20 and pnpm 10.16 in CI. The local implementation may run on the
repository's newer development Node, but cross-version-sensitive observations
must record the runtime fingerprint. Filesystem race/crash and HerdR lifecycle
release gates run on macOS, the architecture's initial target platform.

### 8.7 Required CI jobs and definition of green

- Linux product job: frozen install, BookOps/release-ops/book packages, Worker,
  frontend, root verification, release-file safety, and `git diff --check`.
- macOS BookOps durability job: real multi-process lease races, directory
  flush behavior, Unicode/case aliases, crash injection, and checkpoint replay.
- macOS isolated HerdR job: explicit opt-in/release-gate lifecycle canary with
  no user session reuse.
- Worker/release integration job: fake remote records, activation, Pages/live,
  rollback, reconciliation, and direct-bypass rejection.

Green means all focused suites and `pnpm verify` pass with zero unexplained
skips, zero unexpected migration records, zero event forks/hash mismatches,
zero ambiguous live writers, and zero release incidents. Credentialed production
deployment is a separately authorized manual action, not a CI requirement.

### 8.8 Non-goals, manual checks, and residual risk

- Automated tests do not prove hostile OS-user containment; fencing remains a
  cooperative correctness boundary.
- They do not create lawful authority or human/semantic approval.
- They do not deploy the Worker, Pages, a book, a Card, or skills.
- A human reviews the seed manifest, evidence-admission decisions, curation,
  production plan, and live visual evidence.
- Identity-only checkpoints may be non-restorable; the scheduler must expose
  that limitation rather than claim recovery.
- The file-backed store remains single-host/single-coordinator by design.

## 9. Detailed implementation plan

## Task 1: Capture pre-change evidence and establish path ownership

**Files:**

- Create during execution:
  `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_completion.md`
- Read: `.gitignore`
- Read: `package.json`
- Read: `examples/**/meta.json`
- Read: `examples/**/book-build/source-manifest.json`
- Read: `examples/**/book-build/handoff.json`
- Read: `examples/**/book-build/{book-profile,coverage-ledger,claim-ledger,validation-report}.json`
- Read: `scripts/booklib/ledger-schema.json`
- Read:
  `scripts/booklib/{validate-ledgers,build-source,build-acceptance,approve-reviews,promote-approvals}.mjs`
- Read: `scripts/booklib/inventory.mjs`
- Read: `scripts/book-rewrite/section-schema.json`
- Read: `scripts/book-rewrite/validate-sections.mjs`
- Read: `packages/frontend/src/data/book-enrichment.ts`

1. Record Git branch, HEAD, upstream divergence, porcelain status, staged
   paths, ignored-state evidence, and the exact pre-existing changed paths.
2. Record tool versions and the complete relevant test baseline.
3. Regenerate the inventory counts from metadata, manifests, handoffs, approval
   records, decoder-acceptance records, and frontend catalog IDs without reading
   source contents.
4. Record nested, missing, duplicate, unsafe, and conflicting presentation
   identities separately from aggregate counts.
5. Record that `git check-ignore -v .infinity-notes/bookops/probe` currently has
   no match. Task 4 adds and verifies the rule; do not create a probe file or
   runtime state in this task.
6. Record the existing `publish-book.test.mjs` failure output and confirm no
   BookOps path is involved.
7. Inventory helper-generated evidence patterns without treating a string
   match as final proof of provenance. Record exact affected paths/hashes for
   later reviewed admission decisions.
8. Record the 87 regular direct metadata files and the
   `surfaces-and-essences-next` symlink alias separately.
9. Establish an explicit owned-path list for this migration. Refuse to edit an
   owned path if it contains overlapping unexplained user changes.
10. Do not stage or commit the completion artifact without explicit approval.

**Gate 1:** Evidence is reproducible, private source bytes were not read, and
the migration-owned paths are distinct from unrelated working-tree changes.

## Task 2: Harden executable artifact schemas and source-stage predicates

**Files:**

- Modify: `scripts/booklib/ledger-schema.json`
- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `scripts/booklib/build-source.mjs`
- Modify: `scripts/booklib/make-welcome.test.mjs`
- Modify: `scripts/book-rewrite/section-schema.json`
- Modify: `scripts/book-rewrite/validate-sections.mjs`
- Modify: `scripts/book-rewrite/validate-sections.test.mjs`

1. Add a failing ledger test that injects an unknown top-level and nested field.
   Run `pnpm test:book-ledgers`; expect failure because runtime validation does
   not execute the closed schema.
2. Wire the declared ledger schema into the canonical validator without
   weakening semantic checks. Rerun the focused test; expect pass.
3. Repeat the red → green cycle for unknown section fields and
   `section-schema.json`.
4. Add a failing test proving shared section validation rejects book-specific
   strand policy encoded as a universal enum. Move source-specific strand
   obligations into book records/profile predicates.
5. Add failing tests for missing/stale `concept-inventory.json` and
   `chapter-map.md`/canonical chapter-map evidence, then add their reconciliation
   to the canonical ledger boundary.
6. Add failing metadata-only tests for `pre-extraction`: every candidate must be
   represented, private-processing authority must be current, and all
   byte-derived fields must remain null. Inject a reader that throws if called.
7. Export `validatePreExtraction` only after the sentinel test fails for the
   expected missing function; implement it and prove the reader is never called.
8. Add `validateExtraction` tests for candidate bytes/hashes, normalized
   bindings, extraction tool/rules/review, and complete candidate/unit coverage.
9. Add `verifyFinalizedSource` tests that rebuild into staging, compare exact
   inventories, and never replace canonical bytes.
10. Preserve the existing mutating `buildSource` path by composing the same
    predicates; do not implement weaker BookOps-specific authorization logic.
11. Run `pnpm test:book-ledgers`, `pnpm test:booklib`, and
    `pnpm test:book-rewrite` and record exact results.

**Gate 2:** Closed schemas execute at runtime, every staged source boundary has
one canonical read-only predicate, and authorization failure is proven to occur
before prohibited byte access.

## Task 3: Separate canonical milestones and eliminate evidence fabrication

**Files:**

- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `scripts/booklib/render-notes.mjs`
- Modify: `scripts/booklib/render-notes.test.mjs`
- Modify: `scripts/book-rewrite/audit-quote-integrity.mjs`
- Modify: `scripts/book-rewrite/audit-quote-integrity.test.mjs`
- Modify: `scripts/book-rewrite/validate-notes.mjs`
- Modify: `scripts/book-rewrite/validate-notes.test.mjs`
- Modify or retire from supported paths: `scripts/booklib/build-acceptance.mjs`
- Remove from supported migration paths: `scripts/booklib/approve-reviews.mjs`
- Remove from supported migration paths: `scripts/booklib/promote-approvals.mjs`
- Modify/retire: `scripts/booklib/make-workflow.mjs`
- Modify/retire: `scripts/booklib/collect-sections.mjs`

1. Add one fixture per `mapped`, `gap-accepted`, `graph-approved`,
   `sections-authored`, `rendered`, `decoder-accepted`,
   `private-authoring-complete`, and `release-eligible` boundary.
2. Write adjacent-transition tests proving each fixture stops at its first
   missing predicate. Run `pnpm test:book-ledgers`; expect the new intermediate
   assertions to fail under the current aggregate validator.
3. Extract stage-specific predicates from the canonical validator and keep the
   aggregate draft/release commands as compositions of those predicates.
4. Add failing quotation-publication, quote-review, public-identity, Welcome,
   and decoder-realization closure tests; implement structured contract IDs and
   affected path/hash findings.
5. Add a failing test proving `build-acceptance.mjs` cannot turn canonical fields
   directly into passing all-score-2 semantic evidence. Replace it with a
   non-passing scaffold or remove it from supported execution.
6. Add failing tests proving no supported command can add a reviewer identity
   or move pending human evidence to approved. Remove the approval helpers from
   supported BookOps/operator paths.
7. Add a failing double-render test that stages two generations, compares exact
   path/type/length/SHA-256 inventories, and leaves canonical output untouched
   on mismatch.
8. Refactor render into stage, compare, validate, and single commit. Confirm any
   render invalidates prior decoder acceptance.
9. Add a failing test showing generated concept/thread workflow output cannot
   satisfy current section records. Replace per-book executable workflow output
   with bounded assignment payload schemas, or retire those generators from the
   supported BookOps path.
10. Run all booklib/book-rewrite suites and scan for any remaining supported
    path that can fabricate human or semantic acceptance.

**Gate 3:** One canonical gate registry can represent every CL-21 milestone,
semantic/human evidence cannot be mechanically promoted, and unchanged inputs
must pass exact double-render determinism before one generation is committed.

## Task 4: Add the BookOps package shell and private-root guard with TDD

**Files:**

- Modify: `.gitignore`
- Modify: `package.json`
- Modify carefully after Task 1 attribution: `pnpm-lock.yaml`
- Create: `packages/bookops/package.json`
- Create: `packages/bookops/tsconfig.json`
- Create: `packages/bookops/tsup.config.ts`
- Create: `packages/bookops/src/cli/index.ts`
- Create: `packages/bookops/src/domain/errors.ts`
- Create: `packages/bookops/src/filesystem/paths.ts`
- Create: `packages/bookops/test/cli.test.ts`
- Create: `packages/bookops/test/private-root.test.ts`

1. Write a failing test proving a mutating command refuses to create state when
   `/.infinity-notes/bookops/` is not ignored by the repository-owned rule.
2. Write failing tests for repository escape, symlink alias, tracked/staged
   runtime paths, unsafe IDs, group/world permissions, and a runtime root that
   is a file.
3. Add `/.infinity-notes/bookops/` to `.gitignore` before the first real runtime
   write; reject a global-exclude-only match and avoid a broader ignore.
4. Implement canonical repository/root resolution and a Git-inspection adapter.
5. Implement `bookops doctor`, `bookops status --json`, and `bookops version`
   as read-only commands.
6. Make all future mutating verbs plan-only by default and require `--apply`.
7. Configure an ESM tsup build and package `bookops` script over the built CLI.
   Add the root build-then-run `bookops` and `test:bookops` scripts, and test
   argument/exit-code forwarding. A foreground run records the exact built
   implementation fingerprint it started with. Do not add BookOps to `verify`
   until the focused suite exists and passes.
8. Run `pnpm install --lockfile-only` with pnpm 10.16.0, then prove the lockfile
   delta retains every pre-existing Task 1 byte/entry change and adds only the
   attributed BookOps workspace resolution. Stop on an unexplained overlap.
9. Verify `doctor` reports an absent runtime root as ready-to-initialize, not as
   an error or implicit mutation.

**Gate 4:** Read-only commands make no writes, and no mutation can occur
outside a verified ignored owner-only root.

## Task 5: Implement record contracts, fingerprints, and durable storage

**Files:**

- Create: `packages/bookops/src/domain/contracts.ts`
- Create: `packages/bookops/src/domain/ids.ts`
- Create: `packages/bookops/src/evidence/fingerprint.ts`
- Create: `packages/bookops/src/filesystem/durable-fs.ts`
- Create: `packages/bookops/test/contracts.test.ts`
- Create: `packages/bookops/test/fingerprint.test.ts`
- Create: `packages/bookops/test/durable-fs.test.ts`

1. Write failing table tests for local registry, external registry, batch, event,
   gate observation, attempt acceptance, attempt, epoch allocation/head, lease,
   blocker, checkpoint, handoff, migration, and view record shapes.
2. Reject unknown schema versions, unsafe paths, duplicate set members,
   fabricated non-applicable fields, invalid timestamps, and malformed hashes.
3. Define stable, locale-independent canonical JSON and sorted path ordering.
4. Implement file and artifact fingerprints as path, type, byte length, and
   SHA-256 over an exact declared path set.
5. Implement distinct primitives for no-clobber immutable create,
   no-clobber ownership create, and atomic replace. For no-clobber publication,
   flush a private same-directory temporary file, atomically link it to the
   absent final path, flush, unlink the temporary name, flush again, and read
   back exact bytes/schema/mode/link count. Fail closed when tested link
   semantics are unavailable; never substitute ordinary rename or copy.
6. Test overwrite races and failure before write, during write, before publish,
   after publish, during directory flush, and during read-back verification.
7. Ensure orphan temporary files are ignored and surfaced diagnostically. A
   crash after link publication leaves complete bytes but blocks mutation until
   reconciliation removes the recognized temporary alias and proves the final
   record has link count one.
8. Use `fstat` before/after hashing and reject changed files, unsafe types,
   symlinks, hardlink aliases, Unicode/case aliases, traversal, and containment
   escapes.
9. Avoid platform claims that Node/macOS cannot prove; record degraded
   directory-flush behavior explicitly if encountered.

**Gate 5:** Every authoritative record has a fail-closed contract, and injected
write failures never produce a trusted partial final record.

## Task 6: Implement registry, immutable batches, event chains, observations, and views

**Files:**

- Create: `packages/bookops/src/stores/registry.ts`
- Create: `packages/bookops/src/stores/batches.ts`
- Create: `packages/bookops/src/stores/events.ts`
- Create: `packages/bookops/src/stores/observations.ts`
- Create: `packages/bookops/src/stores/operations.ts`
- Create: `packages/bookops/src/views/project.ts`
- Create: `packages/bookops/test/events.test.ts`
- Create: `packages/bookops/test/operations.test.ts`
- Create: `packages/bookops/test/views.test.ts`

1. Write failing tests for local registry create/show/list/pause/retire behavior
   and for non-authorable external records with exact remote evidence.
2. Permit `source_manifest: null` for inventory-only records and prohibit
   source candidates, excerpts, reviewer identities, and secrets.
3. Write failing tests proving a batch manifest becomes immutable when its
   first attempt starts and a presentation cannot enter two open batches.
4. Implement global presentation, batch, and coordinator event paths with exact
   predecessor ID and predecessor content hash.
5. Reject edited predecessors, two events claiming the same predecessor, a
   cross-scope predecessor, gaps, duplicate IDs, hash/filename mismatch, and
   invalid payload contracts.
6. Add content-addressed observation storage independent of attempt acceptance.
7. Define and fault-test commit/reconciliation protocols for registry+event,
   observation+acceptance event, lease+attempt+epoch, checkpoint+event, and
   migration import. A committed event is the normal state-transition commit
   point; exclusive coordinator/resource acquisition commits at its ownership
   record. Projections are completed idempotently after replay.
8. Derive status from registry, valid events, global leases, scans, observations,
   and acceptance events.
9. Generate deterministic JSON and Markdown views, delete them, regenerate
   them, and prove byte equality.
10. Expose CLI commands for inventory, batch, event diagnostics, observation
    diagnostics, and status; mutation requires a coordinator lease once Task 7
    lands.

**Gate 6:** Authoritative state replays deterministically, while generated
views remain disposable projections.

## Task 7: Implement coordinator ownership, attempts, epochs, resource leases, and fencing

**Files:**

- Create: `packages/bookops/src/coordinator/ownership.ts`
- Create: `packages/bookops/src/stores/attempts.ts`
- Create: `packages/bookops/src/stores/epochs.ts`
- Create: `packages/bookops/src/stores/leases.ts`
- Create: `packages/bookops/src/integrations/process-inspector.ts`
- Create: `packages/bookops/test/ownership.test.ts`
- Create: `packages/bookops/test/lease-race.test.ts`

1. Write failing tests for exclusive coordinator creation, live-owner
   collision, expired-but-live ownership, PID reuse, corrupt records, and safe
   recovery after a proven-dead process.
2. Record host, coordinator instance, PID, process-start discriminator, HerdR
   session identity when known, heartbeat, expiry, and implementation version.
3. Implement global book, shared-platform, shared-curation, and production
   resource paths; two batches must race on the same final file.
4. Persist immutable attempts and exclusive immutable epoch allocation records
   independently of active leases. Rebuild `head.json` from the highest
   contiguous allocation and prove lease/head removal cannot reset an epoch.
5. Bind each lease to batch, presentation when applicable, attempt, epoch,
   random fencing token, coordinator instance, full HerdR/session/pane identity
   when assigned, process identity, assigned milestone, and exact allowed root.
6. Require exact epoch/token/attempt/coordinator agreement for renew, settle,
   gate acceptance, checkpoint, release, and completion.
7. Prove that timeout alone cannot steal a lease.
8. Implement macOS process-start inspection behind an injected interface and
   test with fixtures rather than the real process table.
9. Add an exclusive takeover-claim protocol and fault tests; two recovery
   contenders cannot both replace an expired coordinator.
10. Run real child-process races for coordinator, book, shared, and production
    acquisition; exactly one process succeeds for each resource.
11. Stop all mutation when two live coordinators or an ambiguous prior writer
   are observed; retain read-only diagnostics.

**Gate 7:** Tests demonstrate single legitimate ownership and rejection of all
stale epochs without claiming OS-level hostile-process containment.

## Task 8: Implement the gate catalog and read-only shadow scanner

**Files:**

- Create: `scripts/booklib/inventory-core.mjs`
- Modify: `scripts/booklib/inventory.mjs`
- Modify: relevant existing `scripts/booklib/*.test.mjs`
- Create: `packages/bookops/src/evidence/gate-catalog.ts`
- Create: `packages/bookops/src/evidence/scanner.ts`
- Create: `packages/bookops/test/scanner.test.ts`
- Create: `packages/bookops/test/fixtures/milestones/**`

1. Write failing tests for reusable sorted file inventory and aggregate hash
   behavior before moving logic from `inventory.mjs`.
2. Export inventory functions from `inventory-core.mjs`, retain the existing
   CLI output/exit behavior, and guard CLI execution by module identity.
3. Harden inventory to report path, type, byte length, and SHA-256 while
   rejecting aliases and changed-during-read files; do not use it as a weaker
   substitute for staged source identity rules.
4. Encode each amended CL-21 gate's prerequisite, exact input/output paths,
   read authorization, canonical predicate, validator bundle, invalidation
   closure, finding adapter, and checkpoint policy.
5. Add a failing side-effect-sentinel test proving a read-only scan never calls
   a generator, renderer, approval/acceptance helper, repair utility,
   observation store, event append, lease mutation, or handoff write.
6. Run every milestone fixture and prove the scanner returns the highest
   consecutively valid predicate and the first exact blocker.
7. Prove staged-manifest scans reuse Task 2 predicates and do not read candidate
   or normalized bytes before the applicable authorization boundary.
8. Run the scanner twice against identical fixtures and compare canonical JSON
   output byte-for-byte.
9. Run `pnpm test:bookops`, `pnpm test:booklib`,
   `pnpm test:book-ledgers`, and `pnpm test:book-rewrite`.

**Gate 8:** Canonical predicates remain authoritative, and read-only BookOps
shadow scans are deterministic, side-effect-free, and authorization-safe.

## Task 9: Implement observations, attempt acceptance, invalidation, and regression

**Files:**

- Create: `packages/bookops/src/evidence/observations.ts`
- Create: `packages/bookops/src/evidence/acceptance.ts`
- Create: `packages/bookops/src/evidence/invalidation.ts`
- Create: `packages/bookops/test/observations.test.ts`
- Create: `packages/bookops/test/invalidation.test.ts`

1. Build a conservative validator-bundle fingerprint from relevant BookOps,
   booklib, book-rewrite, and lockfile bytes. Prefer safe broad invalidation to
   unsafe semantic guessing.
2. Persist immutable content-addressed observations bound to presentation,
   workspace, artifacts, validator bundle, execution environment,
   authorization/review fingerprints, external state, and `valid_until`.
   Permit null `valid_until` only for gates with no time-bound authority,
   review, external-state, or policy input.
3. Write failing tests proving a read-only shadow scan only returns a candidate
   observation, while an explicit coordinator-owned `gate observe --apply` may
   persist it without an attempt but cannot advance durable history.
4. Accept an observation only through a `gate-accepted` event carrying current
   coordinator, attempt, epoch, and fencing-token hash.
5. Prove exact observations can be reused in a new attempt only while every
   observation predicate remains current; record a new acceptance for the new
   epoch.
6. Invalidate downstream observations/acceptances after changed source,
   mapping, sections, notes, assets, approvals, authority expiry, environment,
   external state, or validator bytes.
7. Emit `milestone-regressed` only when the previously proven consecutive
   milestone actually moves backward.
8. Prove a stale high milestone never masks the first currently invalid
   transition.

**Gate 9:** Shadow scans reproduce canonical validator outcomes and correctly
regress after every representative upstream mutation.

## Task 10: Implement schema-v2 handoff projection without enforcing cutover

**Files:**

- Create: `packages/bookops/src/views/handoff.ts`
- Create: `packages/bookops/test/handoff.test.ts`

1. Write failing schema tests for presentation/workspace identity, source and
   artifact fingerprints, milestone, observations/acceptances, checkpoint, authorization
   dispositions, batch/attempt/epoch, blockers, next transition, decoder
   binding, publication references, and implementation version.
2. Compute the underlying milestone without reading handoff, then generate the
   projection only after current accepted evidence exists for the exact lease
   epoch.
3. Refuse author-authored, copied, stale, path-mismatched, or unsupported
   projections.
4. Reconcile an arriving handoff against canonical paths and bytes without
   treating its milestone field as evidence.
5. Write handoffs atomically and verify read-back.
6. Prove missing/stale handoff reports projection drift and does not lower the
   independently derived editorial milestone.
7. Require a global book lease for the handoff write. Reprojection after lease
   release uses a bounded coordinator-owned projection attempt and new epoch;
   it never revives an old author lease.
8. Expose a read-only command that explains why a legacy handoff is or is not
   eligible for reprojection.

**Gate 10:** Fresh schema-v2 handoffs are exact projections, but no current book
is blocked merely because repository migration is still in shadow mode.

## Task 11: Implement blockers, checkpoints, restore, and crash recovery

**Files:**

- Create: `packages/bookops/src/domain/blockers.ts`
- Create: `packages/bookops/src/checkpoints/checkpoints.ts`
- Create: `packages/bookops/src/checkpoints/restore.ts`
- Create: `packages/bookops/test/checkpoints.test.ts`
- Create: `packages/bookops/test/recovery-crash.test.ts`

1. Test durable blockers with resolver class, exact unblock evidence, affected
   contract/artifact hash, and lease-retention policy.
2. Implement required checkpoints at `source-frozen`, `graph-approved`,
   `sections-authored`, `private-authoring-complete`, and `release-eligible`.
3. Copy only the approved durable authoring/generated paths. Represent source
   candidates, `source-private/`, and `source-normalized/` by identity/hash
   unless their handling records expressly permit copies.
4. Mark the checkpoint and exact path set `restorable` or identity-only. Block
   dispatch when a stage requires material recovery that policy forbids the
   checkpoint from preserving.
5. Exclusively create the absent content-addressed final directory, populate it
   from the verified staging directory, flush durable files, and publish the
   manifest last as an exclusive commit marker. Treat a final directory without
   that manifest as incomplete and reconcile it by operation ID/inventory; do
   not claim ordinary directory rename is no-clobber.
6. Reject incomplete manifests, unsafe paths, mismatched bytes, stale evidence,
   and impermissible files.
7. Implement compare and verify before restore.
8. Require fencing, then allocate a recovery attempt/epoch and acquire the
   global book lease before any restore write. Require forensic inventory,
   explicit restorable path selection, temporary-tree restore, current gate
   rerun, new observation/acceptance, and committed recovery event.
9. Inject crashes between observation/event, lease/attempt/epoch,
   checkpoint/event, restore/verification, and handoff/view operations; replay
   must finish or quarantine each operation deterministically.
10. Rehearse process disappearance, partial artifact write, coordinator restart,
   stale agent return, corrupt control record, and ambiguous newer work.
11. Never auto-restore merely because a process disappeared.

**Gate 11:** A replacement can resume from the last proven transition without
trusting transcripts or overwriting unexplained newer valid work.

## Task 12: Implement the foreground coordinator and deterministic tick

**Files:**

- Create: `packages/bookops/src/coordinator/run.ts`
- Create: `packages/bookops/src/coordinator/tick.ts`
- Create: `packages/bookops/src/coordinator/reconcile.ts`
- Create: `packages/bookops/test/coordinator-tick.test.ts`
- Create: `packages/bookops/test/coordinator-restart.test.ts`
- Extend: `packages/bookops/src/cli/index.ts`

1. Write a failing CLI test for
   `bookops coordinator run --batch <batch-id>` and for a second live
   coordinator refusing ownership.
2. Implement one deterministic tick in this order: replay/reconcile operations,
   inspect ownership/processes, fence/recover ambiguity, verify settled work,
   renew leases, derive ready queue, dispatch authorized work, regenerate views.
3. Write a failing test proving one-shot mutators fail while the foreground
   coordinator owns the store; read-only commands must continue.
4. Add injected clock/poll/signal interfaces and test graceful termination,
   abrupt crash, stale ownership, takeover claim, and restart replay.
5. Prove a tick is idempotent when no external state changes and that a crash
   after any tick phase resumes from committed events rather than repeating an
   external mutation.
6. Keep the coordinator foreground-only in the initial version; do not add a
   daemon, network service, or hidden mutation inbox.
7. Add heartbeat/expiry tests without allowing expiry alone to authorize
   takeover or writer reassignment.
8. Run `pnpm test:bookops` including a child-process restart rehearsal.

**Gate 12:** One foreground process owns mutation, deterministic ticks reconcile
after crash, and no one-shot command can mutate around a live coordinator.

## Task 13: Implement the HerdR adapter and five-slot scheduler

**Files:**

- Create: `packages/bookops/src/integrations/herdr/client.ts`
- Create: `packages/bookops/src/integrations/herdr/contracts.ts`
- Create: `packages/bookops/src/integrations/herdr/identity.ts`
- Create: `packages/bookops/src/coordinator/scheduler.ts`
- Create: `packages/bookops/src/coordinator/prompts.ts`
- Create: `packages/bookops/test/herdr.test.ts`
- Create: `packages/bookops/test/herdr-lifecycle.test.ts`
- Create: `packages/bookops/test/scheduler.test.ts`

1. Write a failing contract test for the supported HerdR
   `0.8.0`/protocol-19/schema-1 tuple, `server_not_running`, malformed JSON, and
   a version/protocol/schema mismatch. Reject an unsupported tuple instead of
   guessing compatible semantics.
2. Define an injected HerdR executor and parse structured `herdr api snapshot`
   output. Require `HERDR_ENV=1` before control operations; offline planning and
   fixture-backed read-only inspection remain available without it.
3. Write a failing identity test proving snapshot state alone cannot establish
   an exited or adoptable process. Compose agent session, pane and terminal IDs,
   state-change sequence, pane revision, `pane process-info` PID, and an OS
   process-start discriminator into one exact identity.
4. Model `working`, `idle`, `done`, `blocked`, `unknown`, missing pane, confirmed
   process exit, and prompt stall. Treat `idle`/`done` only as
   settled-awaiting-verification; preserve the lease for `unknown`; mark
   missing/exited work suspect until fencing completes.
5. Build Codex launch arguments from the verified current flags: model
   `gpt-5.6-sol`, medium reasoning, exact repository cwd, `workspace-write`
   sandbox, and `never` approval. Preserve the explicit cooperative boundary:
   workspace-write covers the repository, while the prompt and lease constrain
   legitimate writes to one canonical book root.
6. Require an operator-reviewed named session and pane identity before starting
   an agent. Never infer identity from sidebar order, pane position, or prose.
7. Implement the ready queue from eligibility, gate dependencies, priority,
   retry policy, global resource conflicts, checkpoint restorability, and
   verifier capacity.
8. Allocate four ordinary author slots and one flex/verifier slot by default.
   Capacity changes require a successor batch; an active manifest is never
   revised in place.
9. Generate bounded prompts containing presentation, canonical root, target
   milestone, attempt/epoch/token assertion, canonical commands, authorization
   and public-use constraints, prohibited paths, and a structured completion
   report. Do not embed source content, reviewer identity, or credentials.
10. Use fake-executor tests for every response and crash/replacement outcome,
    including rejection of stale output. Add a read-only live smoke that skips
    cleanly when HerdR is absent.
11. Add an opt-in isolated named-session lifecycle canary that starts a test
    agent, observes work, stalls a prompt, enters blocked/unknown/settled states,
    confirms exit, rehearses exact adoption, and fences a replacement. It must
    never attach to, move, or close the user's existing session or panes.

**Gate 13:** The scheduler can manage four authors plus a flex/verifier while
HerdR remains a version-pinned liveness/process-identity sensor rather than an
editorial database, and adoption requires the exact live process identity.

## Task 14: Build the non-destructive migration proposer and truthful baseline adopter

**Files:**

- Create: `packages/bookops/src/migrations/contracts.ts`
- Create: `packages/bookops/src/migrations/propose.ts`
- Create: `packages/bookops/src/migrations/apply.ts`
- Create: `packages/bookops/src/migrations/adopt.ts`
- Create: `packages/bookops/test/migration-proposal.test.ts`
- Create: `packages/bookops/test/baseline-adoption.test.ts`
- Create: `packages/bookops/test/fixtures/migration/**`
- Extend: `packages/bookops/src/cli/index.ts`

1. Write fixtures for schema-v2, schema-v1, inventory-only, live-only, nested
   multilingual, missing metadata, duplicate identity, unsafe path, malformed
   JSON, stale/legacy handoff, symlink alias, helper-generated evidence, and
   conflicting catalog cases.
2. Implement `bookops migrate propose` as an authorization-safe scan that emits
   deterministic proposal JSON and reads no candidate or normalized-source
   content. Writing an optional proposal file is an explicit non-authoritative
   private output, not an import or event.
3. Define a reviewed seed-manifest contract. Require one explicit decision for
   every local mapping, nested presentation, external-only identity, exclusion,
   legacy status, conflicting path, and evidence-provenance question.
4. Bind the proposal and reviewed seed to the exact relevant repository inventory:
   tracked blob/tree identity, modified/staged/untracked/ignored file
   path/type/length/hash entries, symlink/hardlink/inode and case/Unicode alias
   findings, frontend catalog/routing fingerprint, BookOps version, and reviewed
   decision set. Record HEAD as context, not as the sole drift guard.
5. Define `registry/external` records with public presentation identity, exact
   remote catalog/routing evidence, observation time, fingerprint, reviewed
   disposition, and retention policy. They contain no invented workspace and
   are never schedulable. Reviewed exclusions remain in the immutable migration
   result.
6. Add a failing apply test proving migration cannot create a batch, enroll the
   fleet, dispatch an author, import a historical attempt, or rewrite source,
   ledgers, sections, notes, metadata, handoffs, or public curation.
7. Implement `bookops migrate apply --proposal <path> --seed <path>
   --apply` under coordinator ownership. Create reviewed local/external
   registry records, exact blockers, one migration result, one
   `external-inventory-recorded` event per external record, and one present-tense
   `baseline-adopted` event per local presentation.
   Retain the immutable seed/result; bind the result to proposal/seed hashes,
   relevant dirty inventory, created record hashes, blockers, and event heads.
8. Implement baseline verification as a separate per-book operation: allocate
   a migration-verification attempt and immutable epoch, acquire the global book
   lease, rerun mechanically reproducible gates, store observations, and accept
   only those current observations under that attempt.
9. Admit human or semantic evidence only after an explicit provenance decision
   bound to its exact bytes. Otherwise stop at `awaiting-human-review` or
   `decoder-acceptance-required` even when the existing schema/hashes pass.
10. Create only the checkpoints justified by the proven current milestone,
    generate handoff v2 and views last, and release the migration-verification
    lease. A failed adoption remains registered and visibly blocked.
11. Make proposal, apply, and per-book adoption idempotent under the same exact
    inputs; reject drift or a partially reconciled prior operation and report
    the precise recovery action.
12. Produce a zero-unexplained-observation report without requiring every book
    to be authorable or complete.

**Gate 14:** Every observed local/public identity has a reviewed disposition,
and each adopted milestone is a present-tense verified claim rather than an
invented execution history or legacy status upgrade.

## Task 15: Normalize tracked curation and bind deployable evidence

**Files:**

- Create: `packages/frontend/src/data/curation/books/*.json`
- Create: `packages/frontend/src/data/curation/shelves.json`
- Create: `packages/frontend/src/data/curation/presentations.json`
- Create: `packages/frontend/src/data/curation/published-catalog.json`
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify only if the normalized consumer contract requires it, preserving Task
  1's attributed delta: `packages/frontend/src/pages/home.tsx`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Create: `packages/release-ops/package.json`
- Create: `packages/release-ops/tsconfig.json`
- Create: `packages/release-ops/tsup.config.ts`
- Create: `packages/release-ops/src/curation.ts`
- Create: `packages/release-ops/test/curation.test.ts`
- Modify carefully after Task 1 attribution: `pnpm-lock.yaml`

1. Capture the current monolithic enrichment, shelf, multilingual-presentation,
   and expected-publication behavior with failing normalization tests before
   moving data.
2. Define closed, versioned contracts for per-book editorial enrichment,
   shelves/rotation, presentation grouping, and the intended published catalog.
   Reject unknown keys, duplicate IDs, dangling kindred references, duplicate
   presentation membership, unsafe strings, and uncategorized published IDs.
3. Migrate current tracked curation into deterministic per-book and aggregate
   JSON records without changing rendered editorial behavior. Keep fallback
   copy visibly non-curated and ineligible for release evidence.
4. Refactor `book-enrichment.ts` into a typed consumer of those records and run
   the existing data/home behavior suites.
5. Implement a read-only curation gate that binds the intended presentation,
   exact curation record hashes, presentation/shelf/catalog closure, relevant
   frontend source tree, focused tests, production build output, reviewed Git
   commit, and exact relevant dirty-path inventory.
6. Require `shared:curation` before BookOps coordinates any tracked curation
   write. Suggestions and generated drafts remain non-authoritative until the
   reviewed tracked records pass the gate.
7. Prove a private-authoring-complete book cannot add itself to curation, and a
   curated ID absent from the exact release manifest cannot enter a plan.
8. Update the workspace lockfile with pnpm 10.16.0 and inspect the exact
   release-ops importer/package delta against Task 1; preserve unrelated
   pre-existing lockfile changes.
9. Run the frontend unit suite, production build, release-ops curation tests,
   and the BookOps curation adapter tests.

**Gate 15:** Public curation is closed, schema-validated, reviewed tracked
evidence bound to the exact frontend test/build/Git state, not an inferred side
effect of private authoring.

## Task 16: Harden remote publication authority and integrate release-ops

**Files:**

- Modify: `packages/release-ops/package.json`
- Modify: `packages/release-ops/tsconfig.json`
- Modify: `packages/release-ops/tsup.config.ts`
- Create: `packages/release-ops/src/contracts.ts`
- Create: `packages/release-ops/src/artifact-builder.ts`
- Create: `packages/release-ops/src/client.ts`
- Create: `packages/release-ops/src/cli.ts`
- Create: `packages/release-ops/test/artifact-builder.test.ts`
- Create: `packages/release-ops/test/release-protocol.test.ts`
- Create: `packages/worker/src/release-contracts.ts`
- Create: `packages/worker/src/release-records.ts`
- Modify: `packages/worker/package.json`
- Modify: `packages/worker/src/index.ts`
- Modify: `packages/worker/src/index.test.ts`
- Modify: `packages/worker/src/releases.ts`
- Modify: `packages/worker/src/releases.test.ts`
- Modify: `scripts/book-rewrite/release-wave.mjs`
- Modify: `scripts/book-rewrite/release-wave.test.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Modify: `scripts/book-rewrite/publish-book.test.mjs`
- Modify: `packages/create-infinity-notes/template/upload.sh`
- Modify: `packages/create-infinity-notes/src/integration.test.ts`
- Create: `packages/bookops/src/integrations/release/client.ts`
- Create: `packages/bookops/src/integrations/release/reconcile.ts`
- Create: `packages/bookops/test/publication.test.ts`
- Modify: `package.json`
- Modify carefully after Task 1 attribution: `pnpm-lock.yaml`

1. Resolve the recorded `publish-book.test.mjs` `--remote` baseline discrepancy
   as its own red → green increment before changing release semantics. Preserve
   unrelated publication behavior while establishing a green starting suite.
2. Extract one pure deterministic artifact builder and prove with a golden
   fixture that local planning and Worker target construction yield identical
   exact path/type/length/SHA-256 inventories. Keep the Worker-imported contract
   and builder surface free of Node-only filesystem/process dependencies.
3. Define closed immutable schemas for release manifest, plan, target
   verification, activation, resolved routing/catalog, Pages verification,
   live verification, rollback verification, and closure. Every record carries
   its release ID and the hashes of its required predecessors.
4. Store historical records beneath
   `<releases-root>/_private/releases/<release-id>/...` through conditional
   no-clobber writes. Keep only a conditional mutable active-lock pointer; a new
   acquisition must never overwrite prior attempt or closure evidence.
5. Split local plan construction from remote persistence and lock acquisition.
   `publication-planned` requires the immutable plan to be persisted, the exact
   remote lock to be acquired, and both to be read back through protected
   inspection.
6. Require every apply/rebuild operation to carry the exact held lock and plan
   hash. Have the Worker compute and immutably persist target verification from
   actual R2 bytes; activation accepts that persisted verification hash, never
   a mutable client-side `status: verified` field.
7. Build and persist an immutable resolved book-to-prefix routing map and one
   resolved catalog snapshot for the complete post-activation state. Change
   readers to use the active resolved snapshot so request cost does not grow
   with historical layer count.
8. Add protected read-only endpoints for lock, release record, dependency-chain,
   and current resolved-state inspection. Reconciliation after a client or
   BookOps restart must not depend on local plan files.
9. Add explicit release-ops operations for plan, persist, acquire, apply,
   verify-target, activate, verify-pages, verify-live, rollback,
   verify-rollback, reconcile, and close. Pages evidence binds the reviewed
   frontend commit to the exact deployment; live evidence binds the full
   endpoint/asset/UI matrix and a real response from the named book chat. Store
   safe status/body hashes and redacted findings, not full chat prose.
10. Make Worker closure validate and hash-bind the complete dependency chain.
    `live-verified` requires activated parity, resolved routing/catalog,
    matching Pages, live matrix, and chat; `rollback-verified` requires the
    restored pointer/snapshot, parity, Pages state, and restored live matrix.
11. Remove production bypasses. In release-configured mode, reject the
    unauthenticated `/api/books/:bookId/rebuild`, direct R2 publisher, template
    uploader, bootstrap, or client path unless it participates in the exact
    immutable plan and remote lock. Non-production scaffolding must be
    structurally incapable of targeting the configured production release root.
12. Make `release-wave.mjs` and any retained shell entrypoint thin adapters to
    release-ops. Secrets remain environment/header inputs and never appear in
    arguments, records, BookOps events, or logs.
13. Integrate BookOps: require current `release-eligible`, `curated`, local
    `production`, and remote lock evidence; accept only immutable remote record
    references; retain the local lease and project `release-incident-open` on
    any ambiguous failure.
14. Prove through Worker/release-ops/BookOps tests that upload success, HTTP 200,
    pointer mutation, a local event, or a client status field cannot produce a
    terminal publication state, and that a second book cannot begin before
    immutable closure.
15. Add the root `test:release-ops` command, update the lockfile with pnpm
    10.16.0 while preserving Task 1's pre-existing delta, and run release-ops,
    Worker, BookOps publication, book-rewrite, create-infinity-notes, and release
    file-safety suites.

**Gate 16:** Production has one inspectable, immutable, hash-linked release
protocol with no alternate mutation path, and BookOps can reconstruct exact
live or rollback closure without becoming publication authority.

## Task 17: Run shadow mode, pilots, and cohort migration

**Files:**

- Runtime only: `.infinity-notes/bookops/**`
- Portable private projections after verification only:
  `examples/*/book-build/handoff.json`
- Record results in:
  `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_completion.md`

1. Run the accepted proposer, review every decision, apply the seed, and inspect
   the complete status view without creating an execution batch or dispatching
   agents.
2. Compare BookOps-derived milestones with canonical validator outputs for all
   registered local workspaces.
3. Resolve implementation defects; do not edit books solely to eliminate
   expected legacy/authorization/editorial blockers.
4. Select a representative pilot set including:
   - one finalized schema-v2 book with current evidence;
   - one book that should remain human/authorization blocked;
   - one legacy schema-v1 book that must not be silently upgraded;
   - one multilingual or nonstandard path case when safely available.
5. Run a no-write scheduling rehearsal for four authors plus flex/verifier, then
   run the isolated HerdR lifecycle canary without touching the user's session.
6. Run one controlled single-book authoring attempt, verify it independently,
   produce a checkpoint and schema-v2 handoff, and compare all hashes.
7. Rehearse a crash after partial work: mark suspect, prove/fence absence,
   reconcile bytes, issue a new epoch, and let a replacement continue from the
   first invalid transition.
8. Rehearse coordinator restart/adoption with one exact live attempt and one
   deliberately ambiguous attempt.
9. Expand baseline adoption and, when needed, controlled author work through
   small cohorts ordered by lowest ambiguity and no shared-file requirements.
   Keep shared platform or curation work serialized separately.
10. Reproject each eligible schema-v1 handoff only after current gates pass.
11. Leave legacy staged-intake books, missing authorization, missing truthful
    human review, or defective artifacts visibly blocked.
12. Run the complete fake Worker/R2/Pages/live/chat publication E2E and a local
    release-incident reconciliation rehearsal.
13. If separately authorized for a named presentation and immutable plan, run
    one replacement-release canary through plan, target verification,
    activation, matching Pages, live/chat verification, read-back closure, and
    BookOps reconciliation. Otherwise record the credentialed canary as an
    outstanding deployment gate without mutating external state.

**Gate 17:** Pilots prove normal flow, human pause, crash replacement,
coordinator recovery, isolated HerdR lifecycle, and full fake publication
reconciliation without concurrent legitimate writers or false milestone
advancement; any credentialed canary has explicit named authorization.

## Task 18: Hard-cut schema-v2 handoffs and production entrypoints

**Files:**

- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `packages/bookops/test/handoff.test.ts`
- Modify: `packages/release-ops/test/release-protocol.test.ts`
- Modify: `packages/worker/src/index.test.ts`

1. Generate a cutover report covering every schema-v1, missing, invalid, or
   stale handoff among active and release-relevant local presentations.
2. Require zero unexplained records. Explicitly blocked legacy books may remain
   blocked but cannot be release-eligible.
3. Write failing release tests for schema-v1, author-authored, stale hash,
   mismatched workspace, unsupported version, missing observation/acceptance,
   old epoch, and unresolved release blocker.
4. Replace the status-only `validateLegacyHandoff` behavior with strict BookOps
   handoff validation in release mode.
5. Preserve draft-mode diagnosis without falsely treating a legacy handoff as
   current evidence.
6. Accept only a schema-v2 projection whose bound artifacts, observations, and
   acceptance events match the current release inputs.
7. Remove or fail-close every legacy production entrypoint identified in Task
   16. In release-configured mode, there is no direct uploader, unauthenticated
   rebuild, legacy active-pointer writer, or mutable-plan activation fallback.
8. Generate the one-time reviewed resolved routing/catalog snapshot required by
   the new active-pointer contract. Do not retain an unbounded-layer reader as a
   compatibility fallback after cutover.
9. Run all ledger, booklib, book-rewrite, BookOps, release-ops, Worker, frontend,
   and create-infinity-notes tests.
10. Do not add an undocumented environment variable, permanent legacy reader,
    or production bypass for schema-v1/release-protocol compatibility.

**Gate 18:** No local or remote production release can proceed on a legacy
status string, stale BookOps projection, unpersisted parity claim, or bypass
entrypoint.

## Task 19: Add operator documentation, CI, and repository command integration

**Files:**

- Create: `docs/bookops.md`
- Modify: `package.json`
- Create: `.github/workflows/bookops.yml`
- Extend: `packages/bookops/test/cli.test.ts`
- Extend: `packages/release-ops/test/release-protocol.test.ts`

1. Document workspace-package use, runtime location, privacy, coordinator
   startup/recovery, inventory review, batch creation, five-slot scheduling,
   gate execution, blockers, checkpoints, crash replacement, reconciliation,
   handoff cutover, and publication incidents.
2. Clearly distinguish observation, proposed local mutation, applied local
   mutation, external mutation, and verified terminal state.
3. Include exact commands for read-only diagnosis while mutation is blocked.
4. Include the required Codex Sol/medium launch arguments and no-worktree rule.
5. Explain that source authorization and publication rights are independent,
   and that BookOps evaluates but never grants them.
6. Document the remote release dossier, protected reconciliation, incident lock
   retention, resolved routing/catalog contract, Pages/live/chat requirements,
   and explicit confirmation boundary for every external mutation.
7. Add `pnpm test:bookops` and `pnpm test:release-ops` to `pnpm verify` only
   after both focused suites are stable.
8. Add the Linux product, macOS durability, isolated HerdR, and Worker/release
   jobs from Section 8.7 with explicit release-gate versus optional/manual
   labels. No job may use the operator's HerdR session or production secrets.
9. Add CLI usage snapshot and documentation command tests so runbook and
   behavior do not drift.
10. Keep Card, drwn projection, and agent-skill revision instructions out of
    this document; link only to the future follow-up work item when it exists.

**Gate 19:** A repository operator can execute and recover the pipeline from
tracked documentation without relying on a revised Card or hidden transcript.

## Task 20: Final verification and completion evidence

**Files:**

- Complete:
  `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_completion.md`

1. Run every command in Section 8.6 and every required CI-equivalent job in
   Section 8.7; record exact pass/fail counts and any authorized manual gate.
2. Resolve or separately authorize the pre-existing book-rewrite failure before
   claiming the aggregate `pnpm verify` gate is green.
3. Delete generated views, regenerate them, and compare bytes.
4. Restart/recover the coordinator against the final pilot state and reconcile
   all leases, event chains, handoffs, and checkpoints.
5. Confirm zero event-chain forks, predecessor-hash mismatches, ambiguous live
   writers, unexplained migration decisions, incomplete operations, or release
   incidents.
6. Confirm `.infinity-notes/bookops/` is covered by the narrow repository-owned
   ignore rule, untracked, unstaged, owner-only, and contains no source excerpts,
   reviewer identities, or secrets. Confirm no broader `.infinity-notes/`
   ignore was introduced.
7. Compare final Git status to Task 1 and explain every migration-owned delta.
8. Prove no changes occurred beneath excluded skill, Card, drwn lock, or
   downstream projection paths. Worker/release source changes are expected and
   must match Task 16's owned-path inventory.
9. Run `git diff --check` and inspect every changed file.
10. Record remaining book-specific blockers without calling the repository
    migration incomplete when the pipeline correctly identifies them.
11. Record the stable CLI/schema/runbook surfaces that the later skill/Card
    revision must consume.
12. Do not stage, commit, push, deploy, or publish without explicit separate
    authorization.

**Gate 20:** Repository migration behavior is fully evidenced, all automation
tests are green, operational exceptions are explicit, and the follow-up
skill/Card revision can proceed against a stable pipeline contract.

## 10. Rollout and rollback model

### 10.1 Rollout controls

- Tasks 1–13 use synthetic/temporary fixtures and do not create repository
  runtime state. Task 14 proposal output remains non-authoritative until a
  reviewed seed is explicitly applied.
- Shadow scan does not dispatch agents or rewrite handoffs.
- Import applies only a fingerprint-bound proposal plus its reviewed seed
  manifest.
- Pilot begins with one book writer despite the eventual five-slot capacity.
- Concurrency expands only after fencing and recovery rehearsals pass.
- Release enforcement is last, after schema-v2 reprojection and cutover audit.

### 10.2 Rollback controls

- Before final enforcement, stop BookOps mutation, fence active attempts, and
  continue using canonical validators directly; no editorial artifact is made
  valid only by BookOps.
- Do not delete events, leases, observations, acceptance history, or checkpoints
  to roll back. Preserve them as forensic evidence and open a successor batch
  if policy changes.
- Restore a book artifact only through the explicit checkpoint policy.
- If release integration becomes ambiguous, retain the local production lease,
  inspect the immutable remote dependency chain, and use the hardened
  reconcile/rollback path.
- After final schema-v2 enforcement, rollback of the release guard is a tracked
  code change requiring explicit authorization and a written incident basis;
  there is no hidden runtime bypass.

## 11. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Existing dirty worktree is overwritten | Exact owned-path inventory, pre/post status comparison, no worktree creation, precise edits only |
| Legacy status is mistaken for completion | Fresh canonical observations plus attempt acceptance; schema-v1 handoffs never become authority |
| Source bytes are read without permission | Reuse canonical staged-intake preflight; tests inject a source reader and prove it is not called |
| Two agents write one book | Exclusive book lease, exact roots, attempt epochs, fencing tokens, process proof before reassignment |
| JSON lease is mistaken for a security sandbox | Document cooperative boundary; stop/fence actual process before issuing a new writer |
| Validator changes leave stale success | Validator-bundle fingerprint and downstream observation/acceptance invalidation |
| Agent crash loses good work | Material checkpoints plus forensic comparison; no transcript dependency |
| Recovery overwrites newer work | No automatic restore; compare current and checkpoint inventories and require explicit path selection |
| Inventory importer guesses identities | Deterministic proposal, explicit decisions, fingerprint-bound apply, zero unexplained exceptions |
| Runtime records leak private material | Minimal schemas, redaction tests, owner-only modes, ignored/tracked checks |
| Local lease weakens remote release safety | Remote lock remains independently required; local lease cannot release or override it |
| Migration blocks all releases prematurely | Shadow/pilot/cohort order; strict release guard lands only after cutover audit |
| Current publication endpoints bypass release authority | Conditional immutable remote records, protected inspection, persisted parity, and fail-closed configured-production entrypoints |
| Repository and agent skills diverge | Complete and verify the stable CLI/schema/runbook contract, then create a separate skill/Card revision plan |

## 12. Definition of done

- [ ] All twenty task gates are satisfied with recorded evidence.
- [ ] `pnpm verify` passes, including the BookOps and release-ops suites.
- [ ] The pre-existing book-rewrite discrepancy is explicitly resolved rather
      than obscured.
- [ ] Closed ledger/section schemas and every canonical stage predicate execute
      at runtime; supported commands cannot fabricate human or semantic
      acceptance; exact double-render determinism gates one committed render.
- [ ] BookOps can reconstruct inventory, state, blockers, and views after
      restart.
- [ ] Every observed local/public presentation has a reviewed local, external,
      or excluded disposition, and baseline adoption contains no fabricated
      history.
- [ ] Crash replacement and stale-agent fencing have been rehearsed.
- [ ] Eligible current books use verified schema-v2 handoffs.
- [ ] Legacy or ambiguous books are explicitly blocked or classified.
- [ ] Tracked curation is schema-validated and bound to exact frontend
      test/build/Git evidence.
- [ ] Release mode rejects legacy/stale handoffs.
- [ ] Local publication coordination preserves the remote release lock, and
      immutable remote records reconstruct plan, parity, activation, resolved
      routing/catalog, Pages, live/chat, rollback, and closure state.
- [ ] No configured-production uploader, rebuild, bootstrap, pointer writer, or
      client path can bypass the exact immutable plan and remote lock.
- [ ] No runtime private state is tracked or staged.
- [ ] No source excerpts, authorization evidence, reviewer identity, or secret
      appears in BookOps operational records.
- [ ] No worktree was created or used.
- [ ] No excluded skill, Card, drwn lock, or downstream projection path changed.
- [ ] The stable repository contract is ready to inform a separately approved
      skill/Card revision plan.
