# I332 Agent-Verified Editorial Gates Implementation Plan

> Execute via the plan-execution skill (executing-plans or subagent-driven-development).

**Goal:** Replace human coverage and decoder attestations with independent fenced agent verification while retaining humans for graph architecture, reader architecture, rights, and production mutations.

**Architecture:** Add explicit agent-verification records as supporting, non-operative inputs; BookOps settlement is the single writer that projects them under an exact lease, re-runs the oracle, and rolls back on failure. The milestone oracle accepts current agent evidence or valid legacy human evidence. Human review policy becomes versioned and scopes new policies only to graph and reader architecture.

**Tech Stack:** TypeScript, Node.js ESM, JSON Schema, React, Vitest, Node test runner, BookOps runtime stores, deterministic SHA-256 evidence.

---

## Testing strategy (TDD contract)

### Behaviors & invariants

- Agent verification never invents scores, rationales, identities, rights, or approvals.
- Agent-facing tooling is plan-only; a verifier cannot directly apply canonical acceptance state.
- Every accepted verification binds exact source/section/note hashes, a fresh attempt, a positive epoch, and a non-future timestamp.
- Decoder acceptance requires every expected note and dimension exactly once; score 0/1 cannot pass.
- Coverage verification requires every substantive source unit exactly once; blockers cannot pass.
- Settlement rejects attempt/epoch drift even when the workspace record is otherwise valid.
- Failed projection or canonical scan restores exact pre-settlement bytes and keeps the attempt non-accepted.
- Graph and reader architecture remain human-gated.
- Rights and production mutations remain human-authorized.
- Legacy human decoder and coverage evidence remains valid without silent conversion.
- The workbench never renders a human DecisionBuilder for agent gates.

### Layer ownership (unit / integration / smoke / E2E)

- Contract unit tests: review-policy v1/v2 and agent-verification record validation.
- Script unit tests: explicit input application, stale hashes, incomplete coverage, scores, rationales, and no-fabrication behavior.
- Ledger integration tests: agent and legacy evidence through `gap-accepted`, `decoder-accepted`, and release closure.
- BookOps tests: gate catalog, verifier prompts, allowed outputs, lease-bound settlement, and workbench session projection.
- UI tests: read-only agent status and DecisionBuilder only for human gates.
- Canary E2E: independent agent record → deterministic apply → settlement → canonical milestone → next human architecture gate.

### TDD sequence (ordered red → green increments)

1. RED policy v2 scope tests; GREEN dual-version review contracts.
2. RED agent verification planning/projector tests; GREEN explicit-input-only plans and internal projections.
3. RED ledger tests for agent coverage and decoder evidence; GREEN dual legacy/new validator paths.
4. RED BookOps prompt/catalog/settlement tests; GREEN agent-gate dispatch and lease matching.
5. RED workbench test proving decoder sessions have no human decision controls; GREEN decision-required projection and read-only views.
6. RED drift checks in canonical skills/docs tests; GREEN canonical and projected guidance.
7. Run all targeted suites, builds, document command checks, and the canary E2E.

### Case catalog

Positive cases:

- historical human decoder evidence;
- new all-score-2 independent agent decoder evidence;
- new complete independent agent coverage evidence;
- graph and reader architecture human decisions;
- rights-approved, technically release-eligible bundle.

Negative cases:

- missing, duplicate, stale, or extra decoder;
- missing, duplicate, or extra dimension;
- generic or blank rationale;
- score 0/1 projected as passed;
- coverage omission or unresolved blocker;
- authoring-attempt reuse or lease mismatch;
- future timestamp, unsafe path, source excerpt, identity, or credential leakage;
- agent attempt granting rights, graph approval, reader architecture approval, or production mutation;
- DecisionBuilder rendered for an agent-only gate.
- direct agent-side `--apply`, projection without a held lease, or failed rollback;

### Harness, fixtures & test data

Extend current temporary book fixtures and existing Communist Manifesto canary records. Use synthetic prose and hashes in tests; never copy private source text. Reuse BookOps attempt, epoch, lease, scanner, and settlement fixtures.

### Commands & environment

```bash
pnpm --filter @infinity-notes/review-contracts test
pnpm --filter @infinity-notes/bookops exec vitest run
pnpm --filter @infinity-notes/review-workbench exec vitest run
pnpm --filter @infinity-notes/review-workbench build
pnpm --filter @infinity-notes/review-workbench build:server
pnpm test:book-ledgers
pnpm test:booklib
pnpm test:book-skill
pnpm check:review-workbench
node scripts/booklib/derive-milestone.mjs /Users/pureicis/dev/infinity-notes/examples/the-communist-manifesto
```

### Required CI jobs / definition of green

All targeted suites, TypeScript builds, canonical ledger tests, skill contract tests, and document-command checks exit 0. The canary reaches `decoder-accepted` from a fresh agent record whose attempt/epoch settlement is accepted, and its workbench opens the next human reader-architecture gate without asking for decoder scores.

### Non-goals, manual checks & residual risk

Do not automate graph or Welcome/curation architecture, rights approval, release mutation, rollback, or human identity. Agent semantic judgment remains probabilistic, so a score-0/1 finding blocks and receives one bounded repair pass. Legacy human policy remains readable until an explicit versioned migration is separately authorized.

## Task 1: Version human policy scope

**Files:**

- Modify: `packages/review-contracts/src/index.mjs`
- Modify: `packages/review-contracts/src/index.d.ts`
- Modify: `packages/review-contracts/test/review-contracts.test.mjs`
- Modify: `packages/bookops/src/reviews/policy.ts`
- Test: `packages/bookops/test/review-policy.test.ts`

Write failing tests for historical v1 scope and canonical v2 graph/reader scope. Implement dual-version validation and emit v2 for new policies. Verify both old and new hashes remain deterministic.

## Task 2: Add explicit agent verification plans and internal projectors

**Files:**

- Create: `packages/bookops/src/verifications/agent.ts`
- Create: `packages/bookops/test/agent-verification.test.ts`
- Modify: `scripts/booklib/fabrication-surface.test.mjs`

Write failing tests proving the planner rejects missing input, inferred all-score-2 evidence, blank/generic rationale, stale hashes, incomplete identities, and attempt/epoch mismatch. Implement pure `coverage` and `decoder` plans plus an internal transactional projector. No standalone agent-facing command accepts `--apply`; only lease-bound BookOps settlement may invoke projection.

## Task 3: Accept agent evidence in the milestone oracle

**Files:**

- Modify: `scripts/booklib/ledger-schema.json`
- Modify: `scripts/booklib/validate-ledgers.mjs`
- Modify: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `scripts/booklib/derive-milestone.test.mjs`

Add failing coverage and decoder fixtures for the new methods while retaining legacy human fixtures. Implement exact dual-path validation, release closure, drift invalidation, and failure messages. Remove the decoder human-provenance release requirement without weakening score, rationale, note, section, or hash checks.

## Task 4: Dispatch and settle agent-verifiable gates

**Files:**

- Modify: `packages/bookops/src/evidence/gate-catalog.ts`
- Modify: `packages/bookops/src/coordinator/prompts.ts`
- Modify: `packages/bookops/src/coordinator/settlement.ts`
- Modify: `packages/bookops/test/scheduler.test.ts`
- Modify: `packages/bookops/test/assignment-settlement.test.ts`
- Modify: `packages/bookops/test/cli-capabilities.test.ts`

Write failing tests proving gap and decoder targets dispatch as verifier assignments, use bounded read/write scopes, and cannot settle when verification provenance differs from the held attempt/epoch. Prove projection rollback on scanner failure and idempotent retry. Implement specialized prompts, outputs, canonical commands, settlement-only projection, and authority checks. Keep graph, reader architecture, and release mutation non-dispatchable.

## Task 5: Make the workbench authority-aware

**Files:**

- Modify: `packages/bookops/src/reviews/gate-adapters.ts`
- Modify: `packages/bookops/src/reviews/prepare.ts`
- Modify: `packages/bookops/src/domain/contracts.ts`
- Modify: `packages/review-workbench/src/types.ts`
- Modify: `packages/review-workbench/src/server/launcher.ts`
- Modify: `packages/review-workbench/src/app.tsx`
- Modify: `packages/review-workbench/src/views/decoder-review-view.tsx`
- Modify: corresponding BookOps and workbench tests

Write failing tests proving agent gates expose no human decision contract or controls. Add an explicit `humanDecisionRequired` projection, render agent verification read-only, and retain DecisionBuilder only for graph and reader architecture. Delete the decoder-specific human rationale warning and interactive score defaults.

## Task 6: Reconcile policy migration and compatibility

**Files:**

- Modify: `packages/bookops/src/reviews/migrate-policy.ts`
- Modify: `packages/bookops/src/reviews/finish.ts`
- Modify: `packages/bookops/test/review-policy-migration.test.ts`
- Modify: `packages/bookops/test/review-finish.test.ts`

Prove a first graph decision can establish v2 policy after agent gap verification, existing v1 policies remain valid, and migration never rewrites agent verification as human approval.

## Task 7: Update canonical operating guidance

**Files:**

- Modify: `.codex/skills/setup-infinity-notes-project/SKILL.md`
- Modify: `.codex/skills/author-infinity-notes-book/references/book-authoring-recipe.md`
- Modify: `.codex/skills/author-infinity-notes-book/references/note-decoder-contract.md`
- Modify: canonical `.agents` and packaged projections through the repository's projection workflow
- Modify: `docs/bookops.md`
- Modify: relevant command/skill contract tests

Replace human decoder provenance with independent agent verification, document the two human editorial gates, retain rights/release authority, and regenerate projections. Historical task documents remain historical.

## Task 8: Run the Communist Manifesto canary

**Files:**

- Private: `/Users/pureicis/dev/infinity-notes/examples/the-communist-manifesto/book-build/decoder-verification.json`
- Private projection: `/Users/pureicis/dev/infinity-notes/examples/the-communist-manifesto/book-build/validation-report.json`

Create a fresh fenced verifier assignment, have an independent agent inspect the required bounded sample and complete decoder set, apply only its explicit record, settle through the canonical oracle, and confirm `decoder-accepted`. Restart the workbench at `private-authoring-complete`; the next human action must concern Welcome/navigation/curation architecture only.

## Checkpoints and commits

Use `[other]` for contracts/control-plane changes, `[ui]` for workbench behavior, and `[docs]` for canonical non-`.ai` guidance. Stage exact files and commit only after explicit repository authorization; never include unrelated user changes or `.ai` artifacts without separate approval.
