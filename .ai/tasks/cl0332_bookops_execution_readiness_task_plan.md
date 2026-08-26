# I332 BookOps Execution Readiness Implementation Plan

> Execute via the plan-execution skill (`executing-plans` or
> `subagent-driven-development`) after G1 and G2 pass.

**Goal:** Restore Infinity Notes BookOps as one safe, idempotent,
execution-ready source-to-immutable-closure factory and prove it before
enrolling the 29-book political-philosophy cohort.

**Architecture:** Preserve the existing closed editorial schemas, milestone
oracle, deterministic renderer, and quality contract. Compose one BookOps CLI
for private runtime/orchestration and one Worker-authoritative release protocol
owned by `@infinity-notes/release-ops`; compatibility scripts become strict
wrappers rather than independent state machines.

**Tech Stack:** TypeScript, Node.js ESM, pnpm workspaces, Vitest, Node test
runner, Hono, Cloudflare Workers/R2/Pages, filesystem-backed BookOps runtime,
HerdR 0.8.0, Notion Issue Tracker v0.4.

**Issue:** [I332](https://app.notion.com/p/3c5f1fbef8c281fd876fec010f0ecc4b)<br>
**G1 artifact:** `.ai/analyses/cl0332_bookops_execution_readiness_target_architecture.md`<br>
**Branch:** `codex/i332-bookops-execution-readiness`<br>
**Current gate state:** G1 artifact committed; Reviewer unassigned; G2 planning
is provisional and may not be submitted before G1 passes.

> **Reviewer-governance execution amendment — approved 2026-08-25:**
> `.ai/tasks/cl0332_bookops_single_accountable_human_task_plan.html` supersedes
> every implementation step, fixture, denial case, batch field, canary
> precondition, and reviewer-topology statement below that requires a lead plus
> a different independent reviewer. The amendment introduces one designated
> accountable human, one separate decision per gate, truthful v2 evidence, and
> explicit legacy-v1 compatibility. No other I332 task authority is changed.

---

## Delivery constraints

1. Do not implement on the dirty `main` workspace. Use the I332 worktree.
2. Do not delete, rewrite, or renumber the existing private runtime history.
3. Do not read source bytes unless the exact candidate has current private-
   processing authority.
4. Do not create human approval, reviewer identity, rights evidence, or all-2
   decoder acceptance on behalf of a human.
5. Do not mutate production until local integration is green and a separate
   credentialed canary window is explicitly approved.
6. Do not use direct active-prefix upload, unauthenticated rebuild, raw
   Wrangler fallback, or force-unlock as a recovery path.
7. Preserve the user's current uncommitted changes in the primary workspace,
   especially:
   - `packages/worker/src/index.ts`
   - `packages/worker/src/index.test.ts`
   - `packages/worker/src/test/fakes.ts`
   - `scripts/book-rewrite/release-wave.mjs`
   - `.ai/tasks/bookops_dashboard.html`
   - `.infinity-notes/bookops/views/fleet-status.json`
8. Before tasks touching those files, inspect and reconcile the primary
   workspace diff. Never overwrite or silently duplicate it.
9. Production release remains one book at a time even if private authoring uses
   four author slots and one verifier.

### User-authorized generated-view acceleration — 2026-08-23

After the first remediation batch, the user explicitly requested precise
updates to both generated BookOps HTML views. This pulls only the evidence-view
portions of Tasks 4, 8, and 12 forward:

- establish the capability catalog required to label current versus planned
  command surfaces truthfully;
- add release-mode fleet evidence so W6 and release-ready counts are real;
- remove the unsafe W5 suggestion that treated adoption as registration;
- generate the execution atlas and control-room dashboard together from fresh,
  read-only evidence; and
- retire the prose-parsing Python graph generator that could overwrite the
  evidence-backed view.

This does not declare Tasks 4, 8, or 12 complete. Their remaining CLI,
coordinator, compatibility-script, documentation-contract, and integration
requirements stay open in the original order. It does not authorize runtime or
production mutation, and it preserves the modified primary-workspace dashboard.

## Baseline observation

A clean I332 worktree was created at:

```text
/Users/pureicis/.config/superpowers/worktrees/infinity-notes/i332-bookops-execution-readiness
```

`pnpm install` succeeds. `pnpm verify` currently fails before I332 behavior
changes:

```text
FAIL packages/release-ops/test/artifact-builder.test.ts
Cannot find package '@infinity-notes/note-processor'

FAIL packages/bookops/test/cli.test.ts
ENOENT packages/bookops/dist/index.js
```

Root cause: `packages/release-ops/test/artifact-builder.test.ts` imports the
workspace package, but `packages/release-ops/package.json` declares no
dependency on it. Independently, BookOps CLI tests execute the built entry but
the package test lifecycle does not build it first; the dirty primary workspace
masked this with pre-existing `dist/` bytes. Task 1 restores both dependency
edges and a reproducible green baseline before any behavioral change.

## Testing strategy (TDD contract)

### Behaviors and invariants

- A plan-only command does not mutate authoritative local or remote state.
- Every mutation refuses an unsafe BookOps runtime before acquiring ownership.
- Every attempt terminates as settled or quarantined; epoch numbers never
  reset.
- Registration/adoption/retry/blocker resolution are idempotent and evidence-
  bound.
- Work queue and scheduler use one ascending priority definition.
- Release-eligible/W6 state comes from an actual release-mode oracle result.
- Milestone names that imply acceptance require truthful current review
  evidence.
- Authorized mapping reads only the assigned private source and cannot modify
  or leak it.
- `book-build/image-manifest.json` is the only asset-publication authority.
- Local curated IDs equal live IDs or explicit edition aliases before release.
- Worker and Pages deployments bind to the reviewed clean commit.
- The Worker persists one immutable release chain.
- Pages and book-specific live/chat evidence are mandatory before live closure.
- Rollback restores pointer, Pages, exact parity, and live behavior before
  rollback closure.
- A second release cannot begin before terminal closure.

### Layer ownership

| Layer | Ownership | Behaviors |
|---|---|---|
| Unit | Vitest / Node tests | contracts, hashes, priority, parsers, pure transitions |
| Integration | Vitest subprocess + temp Git/runtime | CLI commands, modes, ownership, attempts, blockers, recovery, generated docs |
| Worker integration | Hono request tests + conditional fake/local R2 | plan persistence, lock, upload, target verification, activation, evidence, closure, rollback |
| Local smoke | built CLI + local Worker/frontend | complete private flow and release protocol without credentials |
| Production E2E | separately approved credentialed job | curation parity, clean commit identity, Pages, 12-surface matrix, chat, rollback |

No unit test may substitute for a supported CLI or Worker-boundary integration
test when the requirement is operator execution readiness.

### TDD sequence

1. Restore clean-checkout dependency correctness.
2. Make plan mode and runtime boundary tests RED; centralize the mutation guard.
3. Make unregistered/repeated adoption tests RED; add terminal attempts and
   evidence-bound blockers.
4. Make actual CLI command/help tests RED; compose batch, coordinator,
   recovery, review, and reconciliation commands.
5. Make pending human evidence milestone tests RED; strengthen stage gates and
   add stage-local validation.
6. Make mapping access/scaffold/visual-freeze tests RED; implement safe
   authoring support.
7. Make split-manifest tests RED; migrate to one manifest.
8. Make priority and real-W6 tests RED; compose release-aware scheduling.
9. Make plan-mutation and missing-record-chain tests RED; implement Worker-
   authoritative release transitions.
10. Make Pages/live/rollback omission tests RED; implement mandatory evidence
    and recovery.
11. Make live-catalog/deployment-drift tests RED; add production preflight.
12. Make stale-command documentation tests RED; generate the runbook and graph.
13. Execute non-production canaries, then separately approved production
    canaries, then enroll the 29 books.

### Case catalog

#### Runtime and CLI

- missing tracked ignore rule;
- globally ignored but not repository-owned rule;
- tracked/staged/symlinked/permissive runtime;
- plan command with absent runtime;
- plan command with initialized runtime;
- apply command without explicit `--apply`;
- ownership acquired only after boundary proof;
- crash before and after durable write commit;
- generated view file mode is `0600`.

#### Registration, attempts, blockers

- successor migration retaining existing registrations;
- registering exactly one new presentation;
- adoption before registration;
- first failed adoption;
- unchanged failed retry;
- changed-artifact retry;
- crash after attempt, epoch, lease, observation, acceptance, checkpoint, or
  handoff boundary;
- blocker resolution with stale, foreign, failing, and current passing
  observations;
- quarantine of legacy unsettled attempts without deleting epochs.

#### Editorial gates

- scaffold produces pending—not passing—records;
- `--through mapped` ignores downstream absence but catches mapping defects;
- pending gap/graph/Welcome/decoder review stops advancement;
- same-person independent review fails;
- stale artifact/review hash fails;
- fast-track record missing covered presentations or dates fails;
- render invalidates acceptance;
- private reviewer identity scan blocks public leakage.

#### Authoring boundaries

- mapping reads assigned private source;
- mapping cannot write private source;
- assignment cannot read another presentation;
- source excerpt in prompt/report/runtime is rejected;
- output outside allowed artifact roots is rejected;
- visual inventory covers all candidates and differentiates PDF page renders.

#### Asset authority

- canonical build manifest succeeds;
- root-only manifest fails outside migration;
- root/build byte drift fails;
- selected visual absent from canonical manifest fails;
- rights-only manifest change invalidates plan.

#### Fleet scheduling

- P1 precedes P7;
- four authors plus one verifier;
- blocked, leased, unrestorable, and exhausted candidates defer;
- draft PAC plus failed release mode yields closure work;
- draft PAC plus passed release mode yields W6;
- synthetic release-eligible injection is not the only W6 test.

#### Release protocol

- plan performs reads and output-file write only;
- plan review rejection requires no unlock;
- begin detects pointer/target drift before locking;
- begin persists exact plan then acquires one lock;
- abort before apply proves no mutation and closes rollback-verified;
- upload rejects unplanned key, altered bytes, foreign book, and wrong commit;
- target verification comes from actual remote bytes;
- activation rejects pointer drift and unverified target;
- close rejects missing Pages, live matrix, chat, routing, catalog, or predecessor
  evidence;
- rollback restores pointer and Pages, then proves parity/live state;
- lock remains held after ambiguous failure;
- second release is refused until closure.

#### Production preflight and documentation

- local/live catalog equality;
- live-only `total-freedom` is surfaced;
- dirty Worker/Pages worktree is rejected;
- deployed commit mismatch is rejected;
- directory-as-book-ID is rejected;
- every documented command exists and supports help/dry-run;
- code-ready and operational labels are generated from capability evidence.

### Harness, fixtures, and test data

- Use `mkdtemp` temporary Git repositories for runtime-boundary and CLI tests.
- Use the existing BookOps deterministic clock and process-inspector fakes.
- Add a `fixtureReleaseEligibleBook` derived from the canonical ledger fixture.
- Use `why-we-sleep` only for read-only local planning and the later authorized
  replacement-release canary.
- Use `the-communist-manifesto` only after its private workspace is registered;
  stop at private authoring complete while public scopes remain pending.
- Use a local Hono Worker with conditional fake R2 for release integration.
- Parameterize the Chrome DevTools smoke harness by book ID, routes, shelf, and
  expected notes; do not keep hard-coded canary-only assertions.
- Store no production token, source excerpt, reviewer identity, or chat prose in
  fixtures. Store hashes/redacted outcomes where the contract requires them.

### Commands and environment

Focused commands:

```bash
pnpm --filter @infinity-notes/release-ops test
pnpm test:bookops
pnpm test:release-ops
pnpm test:book-rewrite
pnpm test:book-ledgers
pnpm test:booklib
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend smoke:mobile -- <url> <book-id>
```

Definition of local green:

```bash
pnpm install --frozen-lockfile
pnpm verify
```

Credentialed verification is separate and opt-in:

```bash
pnpm verify:production -- --worker <url> --pages <url> --book <id>
```

The production command must require explicit credentials and confirmation. It
must never run as part of hermetic `pnpm verify`.

### Required CI jobs and definition of green

- `bookops-unit-integration`
- `book-ledger-render`
- `release-ops-worker-integration`
- `frontend-curation-build`
- `generated-docs-check`
- existing complete `pnpm verify`

Production canary is a manual protected job and records immutable evidence; it
is not a merge prerequisite for tasks that do not change production behavior.

Green means:

- clean checkout install succeeds;
- all required jobs pass with no skips in affected cases;
- generated files are byte-identical;
- no unexplained runtime, workspace, catalog, or deployment drift remains; and
- canary gates applicable to the current rollout stage are closed.

### Non-goals, manual checks, and residual risk

Non-goals:

- bulk summarization of the 29 books;
- automatic legal/rights decisions;
- automated human signatures;
- public publication of a pending-scope book;
- multilingual platform redesign;
- rewriting sound legacy editorial content to raise counts; and
- simultaneous production releases.

Manual checks:

- assign I332 Reviewer;
- G1/G2/G3 review;
- decide `total-freedom` curation versus retirement;
- designate book reviewers;
- approve fast-track/parallel batch record;
- approve release and rollback windows;
- inspect full-resolution argument-essential visuals; and
- exercise responsive Pages surfaces and book-specific chat.

Residual risks:

- Cloudflare conditional-write and deployment behavior differs from fakes;
- live book chat depends on external model availability;
- PDF page-image inventory is large and requires source-responsive review;
- primary-workspace dirty release changes must be reconciled rather than
  discarded; and
- the Issue Tracker lacks an `infinity-notes` Repo option and I332 lacks a
  Reviewer at plan-authoring time.

## Implementation tasks

### Task 1: Restore a reproducible clean baseline

**Files:**

- Modify: `packages/release-ops/package.json`
- Modify: `packages/bookops/package.json`
- Verify: `pnpm-lock.yaml` only if `pnpm install` changes it
- Test: `packages/release-ops/test/artifact-builder.test.ts`
- Test: `packages/bookops/test/cli.test.ts`

**Step 1: Reproduce RED**

Run in a clean worktree:

```bash
pnpm install --frozen-lockfile
pnpm --filter @infinity-notes/release-ops test
```

Expected: FAIL resolving `@infinity-notes/note-processor`.

**Step 2: Declare the workspace dependency**

Add:

```json
{
  "dependencies": {
    "@infinity-notes/note-processor": "workspace:*"
  }
}
```

Do not add a root-level resolution workaround.

**Step 3: Reproduce the independent BookOps lifecycle RED**

From a clean worktree with no `packages/bookops/dist/`:

```bash
pnpm --filter @infinity-notes/bookops test
```

Expected: CLI tests fail because `dist/index.js` is absent.

**Step 4: Declare the BookOps test build dependency**

Add a package-local pretest build:

```json
{
  "scripts": {
    "pretest": "pnpm build"
  }
}
```

Do not depend on a root command or pre-existing untracked build output.

**Step 5: Verify GREEN**

```bash
pnpm install --frozen-lockfile
pnpm --filter @infinity-notes/release-ops test
pnpm --filter @infinity-notes/bookops test
pnpm verify
```

Expected: all pass.

**Step 6: Commit**

```bash
git add packages/release-ops/package.json packages/bookops/package.json pnpm-lock.yaml
git commit -m "[build] make clean-worktree verification reproducible"
```

### Task 2: Enforce the private runtime boundary for every mutation

**Files:**

- Modify: `.gitignore`
- Create: `packages/bookops/src/cli/runtime-context.ts`
- Modify: `packages/bookops/src/cli/index.ts`
- Modify: `packages/bookops/src/views/fleet-scan.ts`
- Test: `packages/bookops/test/cli.test.ts`
- Test: `packages/bookops/test/private-root.test.ts`
- Test: `packages/bookops/test/views.test.ts`

**Step 1: Write RED CLI integration cases**

Add subprocess tests proving every mutating command rejects:

- missing narrow rule;
- global-ignore-only match;
- tracked or staged runtime;
- symlinked runtime;
- `0755` runtime; and
- a runtime file not written as `0600`.

Add a snapshot test hashing the runtime before/after plan mode.

**Step 2: Run RED**

```bash
pnpm --filter @infinity-notes/bookops test -- cli.test.ts private-root.test.ts views.test.ts
```

Expected: mutation and mode cases fail.

**Step 3: Add the narrow tracked rule**

```gitignore
/.infinity-notes/bookops/
```

**Step 4: Add one mutation context**

Implement a shared boundary:

```ts
export interface MutationContext {
  repositoryRoot: string;
  runtimeRoot: string;
  coordinatorInstanceId: string;
}

export function withMutationContext<T>(
  options: {apply: boolean},
  action: (context: MutationContext) => T,
): T;
```

When `apply` is false, do not acquire ownership or write runtime state.

**Step 5: Make view writes durable and private**

Use the existing durable filesystem writer for runtime views; never plain
default-mode `writeFileSync`.

**Step 6: Run GREEN**

```bash
pnpm test:bookops
```

**Step 7: Commit**

```bash
git add .gitignore packages/bookops/src/cli packages/bookops/src/views packages/bookops/test
git commit -m "[other] enforce the BookOps runtime boundary"
```

### Task 3: Make registration, adoption, attempts, and blockers idempotent

**Files:**

- Modify: `packages/bookops/src/migrations/contracts.ts`
- Modify: `packages/bookops/src/migrations/apply.ts`
- Modify: `packages/bookops/src/migrations/adopt.ts`
- Modify: `packages/bookops/src/stores/epochs.ts`
- Modify: `packages/bookops/src/domain/contracts.ts`
- Modify: `packages/bookops/src/domain/blockers.ts`
- Create: `packages/bookops/src/migrations/repair-history.ts`
- Test: `packages/bookops/test/baseline-adoption.test.ts`
- Test: `packages/bookops/test/migration-proposal.test.ts`
- Test: `packages/bookops/test/invalidation.test.ts`
- Test: `packages/bookops/test/recovery-crash.test.ts`

**Step 1: Write RED cases**

Cover:

- `retain-existing` seed decision;
- adopt rejects an unregistered book before attempt allocation;
- failed attempt settles;
- unchanged retry reuses blocker and does not allocate another epoch;
- changed evidence allocates a new attempt;
- blocker v2 requires fresh passing observation;
- legacy 30 attempts plan as quarantine without deletion.

**Step 2: Run RED**

```bash
pnpm --filter @infinity-notes/bookops test -- baseline-adoption.test.ts migration-proposal.test.ts invalidation.test.ts recovery-crash.test.ts
```

**Step 3: Add terminal attempt APIs**

```ts
export function settleAttempt(
  runtimeRoot: string,
  attemptId: string,
  state: "verified" | "settled" | "quarantined",
  settledAt: string,
): void;
```

Every adoption path calls it in `finally` after releasing its lease.

**Step 4: Add blocker v2 and resolver predicate**

Resolution must bind the fresh passing observation ID and artifact
fingerprint into the `blocker-resolved` event.

**Step 5: Add repair-history plan/apply**

The plan enumerates exact attempt IDs, epochs retained, file modes, and events
to append. Apply refuses plan/runtime drift.

**Step 6: Run GREEN**

```bash
pnpm test:bookops
```

**Step 7: Commit**

```bash
git add packages/bookops/src packages/bookops/test
git commit -m "[other] make BookOps adoption and blocker recovery idempotent"
```

### Task 4: Expose the complete operator CLI and capability catalog

**Files:**

- Create: `packages/bookops/src/cli/commands/*.ts`
- Create: `packages/bookops/src/cli/capabilities.ts`
- Modify: `packages/bookops/src/cli/index.ts`
- Modify: `packages/bookops/tsup.config.ts`
- Test: `packages/bookops/test/cli.test.ts`
- Create: `packages/bookops/test/cli-capabilities.test.ts`

**Step 1: Write RED command/help tests**

Require supported help/dry-run for runtime, migrate, batch, coordinator,
assignment, blocker, checkpoint, review, views, and release-reconcile
families.

**Step 2: Run RED**

```bash
pnpm --filter @infinity-notes/bookops test -- cli.test.ts cli-capabilities.test.ts
```

**Step 3: Split command parsing from domain behavior**

Each command module exports:

```ts
export interface BookOpsCommand {
  capability: OperatorCapability;
  run(argv: string[], context: CommandContext): Promise<number>;
}
```

Generate usage from these records.

**Step 4: Build all production entry points**

Ensure coordinator, recovery, review, and publication reconciliation code is
reachable in the built artifact rather than tree-shaken test-only code.

**Step 5: Run GREEN**

```bash
pnpm test:bookops
pnpm bookops --help
```

**Step 6: Commit**

```bash
git add packages/bookops/src/cli packages/bookops/tsup.config.ts packages/bookops/test
git commit -m "[other] expose the BookOps operator command surface"
```

### Task 5: Align milestones with truthful acceptance and stage-local validation

**Files:**

- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/ledger-schema.json`
- Modify: `scripts/booklib/derive-milestone.mjs`
- Modify: `packages/bookops/src/evidence/gate-catalog.ts`
- Test: `scripts/booklib/validate-ledgers.test.mjs`
- Test: `scripts/booklib/derive-milestone.test.mjs`
- Test: `packages/bookops/test/scanner.test.ts`

**Step 1: Add RED approval cases**

Prove pending or missing gap, graph, Welcome, and decoder provenance stops at
the prior milestone. Preserve explicit fast-track cases only when their exact
authorization and truthful reviewer records pass.

**Step 2: Add RED `--through` cases**

Mapped validation must not emit missing graph/config diagnostics, but it must
catch every map schema, identity, and source-binding defect.

**Step 3: Implement argument parsing**

```text
validate-ledgers.mjs --book <root> [--through <milestone> | --release]
```

Reject incompatible or duplicate options.

**Step 4: Move acceptance predicates to their named boundaries**

Release mode reuses/revalidates them; it does not introduce them for the first
time.

**Step 5: Run GREEN**

```bash
pnpm test:book-ledgers
pnpm test:booklib
pnpm test:bookops
```

**Step 6: Commit**

```bash
git add scripts/booklib packages/bookops/src/evidence packages/bookops/test
git commit -m "[other] bind BookOps milestones to accepted evidence"
```

### Task 6: Add safe authoring scaffolds, review packets, and visual freeze

**Files:**

- Create: `packages/bookops/src/authoring/scaffold.ts`
- Create: `packages/bookops/src/reviews/packets.ts`
- Create: `packages/bookops/src/reviews/records.ts`
- Create: `scripts/booklib/freeze-visuals.mjs`
- Modify: `packages/bookops/src/coordinator/prompts.ts`
- Modify: `packages/bookops/src/domain/contracts.ts`
- Test: `packages/bookops/test/authoring-scaffold.test.ts`
- Test: `packages/bookops/test/review-packets.test.ts`
- Test: `packages/bookops/test/scheduler.test.ts`
- Test: `scripts/booklib/freeze-visuals.test.mjs`

**Step 1: Write RED scaffold cases**

Scaffolds must be closed-schema and explicitly pending, preserve source-unit
order, and never generate source-derived prose or passing approvals.

**Step 2: Write RED prompt capability cases**

Permit assigned read-only `source-private`; reject modification, cross-book
read, prompt excerpt, runtime excerpt, or public-note source copy.

**Step 3: Write RED review cases**

Packets bind exact artifact hashes. Decision templates have null/empty reviewer
and scores. Verification rejects AI/default signatures, generic rationales,
same-person independence, and drift.

**Step 4: Write RED visual cases**

Inventory every candidate, record image facts, classify candidate type, and
require individualized editorial disposition later.

**Step 5: Implement minimally and run GREEN**

```bash
pnpm test:bookops
pnpm test:booklib
```

**Step 6: Commit**

```bash
git add packages/bookops/src packages/bookops/test scripts/booklib
git commit -m "[other] add source-safe BookOps authoring and review support"
```

### Task 7: Establish one canonical image manifest

**Files:**

- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/render-notes.mjs`
- Modify: `scripts/book-rewrite/validate-sections.mjs`
- Modify: `scripts/book-rewrite/validate-notes.mjs`
- Modify: `scripts/book-rewrite/release-wave.mjs` temporarily, then wrapper
- Create: `scripts/booklib/migrate-image-manifest.mjs`
- Test: corresponding `*.test.mjs` files

**Step 1: Write RED split-authority cases**

Root-only, build-only drift, and rights-only drift must behave according to the
target contract.

**Step 2: Make build manifest canonical**

All consumers resolve `book-build/image-manifest.json`. No runtime fallback to
root is allowed outside the explicit migration command.

**Step 3: Add migration plan/apply**

Plan reports byte equality and references. Apply copies/removes only after
review and fails on any drift.

**Step 4: Run GREEN**

```bash
pnpm test:book-rewrite
pnpm test:book-ledgers
pnpm test:booklib
```

**Step 5: Commit**

```bash
git add scripts/booklib scripts/book-rewrite
git commit -m "[other] make the build image manifest authoritative"
```

### Task 8: Compose release-aware scheduling and the foreground coordinator

**Files:**

- Modify: `packages/bookops/src/views/fleet-scan.ts`
- Modify: `packages/bookops/src/views/work-queue.ts`
- Modify: `packages/bookops/src/coordinator/scheduler.ts`
- Modify: `packages/bookops/src/coordinator/run.ts`
- Create: `packages/bookops/src/coordinator/effects.ts`
- Modify: `packages/bookops/src/integrations/herdr/client.ts`
- Test: `packages/bookops/test/dashboard.test.ts`
- Test: `packages/bookops/test/scheduler.test.ts`
- Test: `packages/bookops/test/coordinator-tick.test.ts`
- Test: `packages/bookops/test/herdr-lifecycle.test.ts`

**Step 1: Write RED real-W6 test**

Use an actual release-eligible filesystem fixture and the real oracle runner.

**Step 2: Write RED priority test**

Feed generated work items into the scheduler and require P1 before P7.

**Step 3: Add dual derivation fields**

Draft and release status are distinct observations with distinct fingerprints.

**Step 4: Implement real coordinator effects**

Compose runtime reconciliation, ownership/process inspection, attempt
verification, lease renewal, scheduling, HerdR dispatch, and view regeneration.

**Step 5: Add bounded foreground CLI integration**

Use `coordinator step` and a finite `--max-ticks` test before continuous mode.

**Step 6: Run GREEN**

```bash
pnpm test:bookops
```

**Step 7: Commit**

```bash
git add packages/bookops/src packages/bookops/test
git commit -m "[other] compose release-aware BookOps scheduling"
```

### Task 9: Make release-ops the single release protocol

**Files:**

- Create: `packages/release-ops/src/cli.ts`
- Create: `packages/release-ops/src/http-client.ts`
- Modify: `packages/release-ops/src/client.ts`
- Modify: `packages/release-ops/src/contracts.ts`
- Modify: `packages/release-ops/src/artifact-builder.ts`
- Modify: `packages/release-ops/package.json`
- Modify: `packages/release-ops/tsup.config.ts`
- Test: `packages/release-ops/test/release-protocol.test.ts`
- Test: `packages/release-ops/test/http-client.test.ts`
- Test: `packages/release-ops/test/cli.test.ts`

**Step 1: Reconcile primary-workspace release diffs**

Inspect the user's changes before editing overlapping paths. Port accepted
plan-bound upload and lock inspection behavior; do not overwrite it.

**Step 2: Write RED plan/begin/abort cases**

Plan must not lock. Begin rechecks drift, persists plan, then locks.
Abort-before-apply must prove no mutation and close rollback-verified.

**Step 3: Write RED chain cases**

Close must reject missing or stale plan, target, activation, routing/catalog,
Pages, live, chat, rollback, or predecessor hashes.

**Step 4: Implement one CLI grammar**

```text
release-ops plan|begin|apply|verify-target|activate|verify-pages|verify-live|close|rollback|abort-before-apply|status
```

**Step 5: Build library and CLI entries**

Do not tree-shake `client.ts` from production output.

**Step 6: Run GREEN**

```bash
pnpm test:release-ops
```

**Step 7: Commit**

```bash
git add packages/release-ops
git commit -m "[other] unify immutable release operations"
```

### Task 10: Enforce the immutable protocol in the Worker

**Files:**

- Modify: `packages/worker/src/index.ts`
- Modify: `packages/worker/src/release-records.ts`
- Modify: `packages/worker/src/releases.ts`
- Modify: `packages/worker/src/config.ts`
- Modify: `packages/worker/src/types.ts`
- Modify: `packages/worker/src/test/fakes.ts`
- Test: `packages/worker/src/index.test.ts`
- Test: `packages/worker/src/release-hardening.test.ts`
- Test: `packages/worker/src/releases.test.ts`

**Step 1: Reconcile user-owned dirty Worker changes**

Compare the primary-workspace diff to I332. Preserve accepted protected lock
inspection and upload semantics in reviewed commits.

**Step 2: Write RED pointer/lock status cases**

Layered active pointer with no lock must report `lock: null`; lock state uses
the dedicated lock key.

**Step 3: Write RED transition cases**

Each protected endpoint validates the exact predecessor and conditionally
persists its immutable record. Close reconstructs all required records.

**Step 4: Implement Worker-authoritative upload and target verification**

All production bytes pass through the authenticated plan-bound endpoint. The
Worker computes inventory hashes from R2 bytes.

**Step 5: Implement activation, Pages/live evidence, closure, and rollback**

Do not accept a disposition string as terminal evidence.

**Step 6: Embed deployment identity**

Expose reviewed Worker commit/build identity through protected status/health.

**Step 7: Run GREEN**

```bash
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
pnpm test:release-ops
```

**Step 8: Commit**

```bash
git add packages/worker
git commit -m "[workers] enforce immutable publication closure"
```

### Task 11: Add curation/live parity, Pages identity, and reusable live verification

**Files:**

- Modify: `packages/release-ops/src/curation.ts`
- Create: `packages/release-ops/src/live-verification.ts`
- Create: `packages/release-ops/src/deployment-identity.ts`
- Modify: `packages/frontend/scripts/mobile-smoke.mjs`
- Modify: `packages/frontend/package.json`
- Modify: root `package.json`
- Test: `packages/release-ops/test/curation.test.ts`
- Test: `packages/release-ops/test/live-verification.test.ts`
- Test: `packages/frontend/src/data/book-enrichment.test.ts`

**Step 1: Write RED live catalog case**

Local 117 versus live 118 must fail and name `total-freedom`.

**Step 2: Add explicit owner decision input**

Do not silently curate or retire `total-freedom`. The command reports the two
valid remediation paths and blocks release until one is applied and reviewed.

**Step 3: Parameterize live verification**

Accept book ID, shelf, representative routes, assets, search terms, and chat
prompt. Record URL/time/status/body hashes and screenshots where required;
never full chat prose.

**Step 4: Add clean commit/Pages identity checks**

Reject dirty source and deployed commit mismatch.

**Step 5: Add `verify:production`**

Make it credentialed, explicit, and separate from hermetic verification.

**Step 6: Run GREEN**

```bash
pnpm test:release-ops
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend build
```

**Step 7: Commit**

```bash
git add packages/release-ops packages/frontend package.json
git commit -m "[other] add production parity and live evidence gates"
```

### Task 12: Retire parallel publication paths and generate current documentation

**Files:**

- Modify: `scripts/book-rewrite/release-wave.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Modify: `docs/bookops.md`
- Modify: `.ai/tasks/bookops_operations_handoff.md`
- Modify: `.ai/tasks/bookops_factory_blueprint.html` through its generator
- Modify: `.ai/tasks/bookops_operations_execution_graph.html` through its generator
- Create: `scripts/check-bookops-doc-commands.mjs`
- Modify: `package.json`
- Test: `scripts/check-bookops-doc-commands.test.mjs`
- Test: `scripts/book-skill-contract.test.mjs`

**Step 1: Write RED documentation cases**

Every current command must exist. Directory-as-ID, direct upload, batch release,
force unlock, and unauthenticated rebuild examples must fail the docs contract.

**Step 2: Convert compatibility scripts**

They validate legacy arguments and exec the canonical release-ops CLI. Reject
slashes/mismatched `meta.json.id` before inventory creation.

**Step 3: Generate capability-derived docs**

Operational labels require CLI exposure plus integration proof. Mark the August
handoff obsolete and retain it only as historical context.

**Step 4: Run GREEN**

```bash
pnpm test:book-skill
pnpm test:book-rewrite
node scripts/check-bookops-doc-commands.mjs
pnpm verify
```

**Step 5: Commit**

```bash
git add scripts docs .ai/tasks package.json
git commit -m "[docs] align BookOps guidance with executable commands"
```

### Task 13: Repair private runtime history and register the 29 books

**Preconditions:** G1/G2 passed; Tasks 1–12 green; current runtime inventory
captured; reviewed successor migration seed available.

**Files:**

- Runtime only: `.infinity-notes/bookops/` through CLI apply commands
- Private book workspaces: `examples/<29 ids>/book-build/handoff.json` only
  through coordinator projection
- Evidence: `.ai/tasks/cl0332_bookops_execution_readiness_completion.md` later,
  not during this task

**Step 1: Produce read-only plans**

```bash
pnpm bookops runtime audit
pnpm bookops runtime repair --plan <private-plan-path>
pnpm bookops migrate propose --examples examples --catalog <catalog-file> --out <proposal>
```

**Step 2: Review exact effects**

Confirm:

- 30 historical attempts quarantine;
- epochs retained;
- no source/private bytes included;
- existing registrations retained;
- exactly 29 new registrations; and
- no editorial artifact writes.

**Step 3: Apply runtime repair and successor migration**

Require explicit `--apply`, current fingerprints, and coordinator ownership.

**Step 4: Adopt baselines once**

Each should settle truthfully at the first mapping blocker without duplicate
attempts or blockers.

**Step 5: Verify**

```bash
pnpm bookops runtime audit
pnpm bookops fleet scan --refresh
pnpm bookops work --summary
```

Expected: the 29 are registered W1 mapping work, not W5.

### Task 14: Execute the private authoring canary

**Preconditions:** real reviewer designated; explicit canary authorization;
Tasks 1–13 green.

**Target:** `the-communist-manifesto`

**Step 1: Create a one-book batch and checkpoint**

Use the canonical CLI. Do not use a manual unbound HerdR prompt.

**Step 2: Advance each milestone under TDD-like gate discipline**

- mapped;
- gap accepted;
- graph approved;
- sections authored;
- rendered;
- decoder accepted; and
- private authoring complete.

**Step 3: Rehearse recovery**

Restore one checkpoint into a verified temporary tree, compare hashes, and
return to the canonical workspace only with current fencing authority.

**Step 4: Stop before publication**

Quotation, source-visual, and derived-diagram scopes remain pending unless a
human separately approves them.

**Step 5: Record evidence in I332 and completion working notes**

Do not call the book published or release eligible unless the exact gates say
so.

### Task 15: Execute replacement-release and rollback canaries

**Preconditions:** credentialed production approval; `total-freedom` decision
closed; local/live catalog parity; clean reviewed commit; Task 14 green.

**Target:** `why-we-sleep`, currently release eligible with approved quotation
authority.

**Step 1: Plan without locking**

Persist local plan, inventory, pointer observation, rollback snapshot, Pages
snapshot, and commit identity.

**Step 2: Obtain plan review**

Record the exact plan hash and reviewer evidence privately.

**Step 3: Execute one replacement release**

Begin, apply, verify target, activate, deploy Pages, verify 12 surfaces and
book-specific chat, then close live-verified.

**Step 4: Execute a separate rollback rehearsal**

Use a new release ID and inactive target. Activate, trigger the planned failure
condition, restore pointer/Pages, prove parity/live state, and close rollback-
verified.

**Step 5: Verify serialization**

Attempting a second release before either closure must fail.

### Task 16: Authorize and enroll the 29-book batch

**Preconditions:** Tasks 1–15 complete; human reviewer topology and batch
authorization recorded.

**Step 1: Record batch authorization**

Include batch ID, effective dates, revocation state, exact 29 IDs, public
identity-scan terms, reviewer truth, and one-repair budget.

**Step 2: Create the immutable 4+1 batch**

Four author slots and one verifier slot; no cross-book writes.

**Step 3: Advance private authoring in bounded cohorts**

Use source-responsive workload, not the obsolete ten-minute estimate. Regenerate
views after each settled cohort.

**Step 4: Keep production rolling and serial**

Only books with separately approved publication scopes and release eligibility
may enter one-book release planning.

**Step 5: Stop on any shared-platform or release incident**

Retain the relevant lease, resolve/rollback, verify closure, then resume.

## GATE 2 exit criteria

The plan is ready for G2 review when:

- G1 has passed and downstream assumptions are reconciled;
- I332 has a named Reviewer;
- all tasks name exact files, commands, RED/GREEN evidence, and commit scopes;
- the clean-baseline failure is explicitly Task 1;
- production and human-authority steps remain separately approved;
- primary-workspace dirty changes have a reconciliation step; and
- no task relies on undocumented direct state mutation.

## GATE 3 evidence requirements

The implementation PR must include a `Testing & CI evidence` section with:

- plan task → test path mapping;
- RED failures observed and GREEN results;
- focused and full rerun commands;
- clean-worktree install/verify result;
- integration tests using real CLI boundaries;
- Worker release-chain and rollback results;
- documentation-command verification;
- canary evidence links when applicable;
- skipped production actions and why; and
- residual risks/follow-up issues.

## Completion artifact

After implementation, create:

```text
.ai/tasks/cl0332_bookops_execution_readiness_completion.md
```

It must record shipped behavior, verification, runtime migration effects,
canary dispositions, test deltas, documentation deltas, remaining rights/human
decisions, and follow-up issue IDs. Owner Status reaches Knowledge-captured only
after that document and the CL Knowledge Base are updated.
