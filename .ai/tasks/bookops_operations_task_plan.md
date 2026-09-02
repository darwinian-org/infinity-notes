# Infinity Notes BookOps Operational Task Plan

> The recurring procedures for operating the Infinity Notes book platform
> after the CL-21 migration. Each task is an operational step an operator
> or agent executes; each phase has an exit gate. This plan is the source
> of truth for the execution graph board.

**Status:** Active — post-migration operations
**Created:** 2026-08-18
**Architecture:** `.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`
**Runbook:** `.ai/knowledges/09_bookops_control_plane.md`

---

## Phase A: Pre-Deployment Gates

Before any book reaches production, it must pass every gate in this phase.

### Task A1: Derive canonical milestone

Run `node scripts/booklib/derive-milestone.mjs examples/<book-id>`
to determine the highest consecutively proven milestone. The book must
reach `release-eligible` before deployment.

**Deps:** none
**Exit evidence:** derive-milestone reports `release-eligible` with no blocker
**Status:** operational

### Task A2: Quote-format audit

Run `node scripts/book-rewrite/audit-quote-integrity.mjs --release examples/<book-id>`.
Must report 0 hard failures and 0 unresolved warnings. Persist the audit
with `--persist-audit` to bind the outcome to the exact notes tree.

**Deps:** A1
**Exit evidence:** audit exits 0; quote-review.json carries a current passed audit
**Status:** operational (fleet-wide: 79/79 clean)

### Task A3: Curation verification

Confirm the book appears in
`packages/frontend/src/data/curation/published-catalog.json` and has a
per-book curation record with a known cluster and valid kindred.

**Deps:** A1
**Exit evidence:** `validateCuration` passes; book id in catalog_ids
**Status:** operational (117 curated books)

### Task A4: Schema-v2 handoff validation

Release mode validates the handoff as a current schema-v2 coordinator
projection: exact kind, non-empty acceptance events, current epoch and
attempt, zero unresolved blockers, and an artifact fingerprint that binds
the eight canonical ledger artifacts.

**Deps:** A1, A2
**Exit evidence:** `validate-ledgers --release` passes the handoff gate
**Status:** operational

### Task A5: Closure gates

Release mode enforces five closure gates: quotation-publication (every
source candidate approved), quote-review (persisted passed audit bound to
the notes-tree hash), public-identity (root meta.json matches reviewed
book-config identity), decoder-realization (acceptance carries method
`human_decoder_review` with a named reviewer and non-future timestamp),
and welcome binding.

**Deps:** A1, A2, A3, A4
**Exit evidence:** derive-milestone --release reports release-eligible
**Status:** operational

---

## Phase B: Deployment

The immutable release protocol. Upload success, HTTP 200, pointer
mutation, or a client status field are never terminal states.

### Task B1: Persist release plan

Build the deterministic inventory from the book's canonical artifacts
using the pure assembler (`packages/release-ops/src/artifact-builder.ts`).
Persist the immutable plan record to R2 with a protected read-back.

**Deps:** A5
**Exit evidence:** plan record exists in `_private/releases/<id>/`; read-back matches
**Status:** code-ready (golden-parity proven); not yet executed against live R2

### Task B2: Acquire release lock

Acquire the conditional active-lock pointer. Refuses when another release
holds the lock without an immutable closure; a held lock is never stolen.

**Deps:** B1
**Exit evidence:** lock pointer acquired with plan hash
**Status:** code-ready; not yet executed against live R2

### Task B3: Apply inventory to R2

Upload every object in the plan to R2 under the exact held lock and plan
hash. The Worker computes and persists target verification from actual
R2 bytes — never a client-side claim.

**Deps:** B2
**Exit evidence:** all objects uploaded; Worker-computed target verification persisted
**Status:** code-ready; canary deployed via sequential wrangler upload

### Task B4: Activate with resolved state

Activation accepts only the persisted verification hash. Persists the
immutable resolved routing map and catalog snapshot for the
post-activation state.

**Deps:** B3
**Exit evidence:** activation record + resolved-routing.json + resolved-catalog.json persisted
**Status:** code-ready; not yet executed against live R2

### Task B5: Verify Pages deployment

Pages evidence binds the reviewed frontend commit to the exact
deployment URL.

**Deps:** B4
**Exit evidence:** pages-verification record with deployment URL and commit hash
**Status:** code-ready; not yet executed

### Task B6: Verify live matrix

Live evidence covers the full endpoint/asset/UI matrix plus a real
response from the named book chat. Stores status/body hashes and redacted
findings, never full chat prose.

**Deps:** B4
**Exit evidence:** live-verification record with matrix hash and chat response hash
**Status:** code-ready; not yet executed

### Task B7: Close release

Closure validates and hash-binds the complete dependency chain
(plan → verification → activation → routing/catalog → pages → live).
Releases the lock pointer. Only this step yields a terminal
publication state.

**Deps:** B5, B6
**Exit evidence:** closure record exists; lock pointer free
**Status:** code-ready; not yet executed

---

## Phase C: Post-Deployment

### Task C1: Reconcile publication

BookOps accepts only immutable remote closure references. On success,
records a `publication-live-verified` event. On ambiguity, retains the
local production lease and opens a `release-incident` blocker.

**Deps:** B7
**Exit evidence:** closure reference recorded; or incident blocker open with lease retained
**Status:** operational (tested with fake remote)

### Task C2: Release incident handling

Retain the local production lease. Inspect the immutable remote chain
via `/api/releases/status`. Reconcile with the hardened rollback path.
Never force the pointer.

**Deps:** C1 (on failure)
**Exit evidence:** incident resolved with `blocker-resolved` event and evidence hash
**Status:** operational (tested)

---

## Phase D: Fleet Audit

Recurring quality and status checks across the entire book inventory.

### Task D1: Fleet-wide quote audit

Run `audit-quote-integrity.mjs --release` across every book with rendered
notes. Categorize as clean, warnings-only, or failing.

**Deps:** none (standalone)
**Exit evidence:** audit summary with per-book results
**Status:** operational (79/79 clean as of 2026-08-18)

### Task D2: Fleet milestone derivation

Run `derive-milestone.mjs` across every registered presentation to
surface the highest proven milestone and first exact blocker per book.

**Deps:** none (standalone)
**Exit evidence:** milestone report; zero unexplained observations
**Status:** operational (95 registered in BookOps runtime)

### Task D3: Curation validation

Run `validateCuration` over the tracked curation records to reject
unknown keys, duplicate IDs, dangling kindred, and uncategorized
published IDs.

**Deps:** none (standalone)
**Exit evidence:** zero problems; inventory with exact record hashes
**Status:** operational (117 curated IDs)

### Task D4: BookOps runtime health

Verify the private runtime root is owner-only, narrow-ignored, and
contains no source excerpts, reviewer identities, or secrets. Check
event chains for forks, gaps, or predecessor-hash mismatches.

**Deps:** none (standalone)
**Exit evidence:** runtime audit clean; all chains healthy
**Status:** operational

---

## Phase E: Book Authoring

The five-slot agent workflow for authoring new books.

### Task E1: Register presentation

Register the book in the BookOps runtime with a reviewed seed decision.
Allocates a presentation id and workspace root.

**Deps:** none
**Exit evidence:** registry record exists; baseline-adopted event on healthy chain
**Status:** operational

### Task E2: Build source

Create the source manifest with authorization scopes, then build the
normalized source using `build-source.mjs`. Authorization is checked
before any prohibited byte read.

**Deps:** E1
**Exit evidence:** finalized source manifest with corpus hash and word count
**Status:** operational

### Task E3: Map source units

Map every source unit to its editorial role, heading, synopsis, and
visual references. Coverage ledger must reconcile every unit.

**Deps:** E2
**Exit evidence:** source-unit-map + coverage-ledger pass validation
**Status:** operational

### Task E4: Author claims and graph

Author the claim ledger, thread skeleton, and book profile. Every claim
requires evidence, editorial form review, and independent review.

**Deps:** E3
**Exit evidence:** claim-ledger + thread-skeleton + book-profile pass validation
**Status:** operational

### Task E5: Author sections and render

Author decoder section records (concepts and threads with full rich
shape). Render deterministically; the canonical notes tree must match a
fresh render exactly.

**Deps:** E4
**Exit evidence:** sections validate; notes tree matches deterministic render
**Status:** operational (double-render determinism enforced)

### Task E6: Decoder acceptance

A human reviewer reads each rendered note against the decoder dimensions,
records per-dimension scores and rationales, and signs the acceptance
block with method `human_decoder_review`.

**Deps:** E5
**Exit evidence:** validation-report with passed decoder_acceptance and review provenance
**Status:** operational

### Task E7: Dispatch agent fleet (HerdR)

Start four author slots plus one flex/verifier in an isolated HerdR
session. Codex agents run with `gpt-5.6-sol`, workspace-write sandbox,
`never` approval. Prompts carry attempt/epoch/token assertions and
prohibited paths.

**Deps:** E1
**Exit evidence:** agents dispatched; lifecycle monitored via composite pane identity
**Status:** operational (live-tested with 4 parallel agents)

### Task E8: Checkpoint and recovery

Create material checkpoints at milestone boundaries. On agent crash:
verify checkpoint, refuse to overwrite unexplained newer work, restore
through a temporary tree, re-run gates, and issue a new epoch.

**Deps:** E7
**Exit evidence:** checkpoint with manifest-last commit marker; recovery rehearsed
**Status:** operational (crash windows tested)

---

## Phase F: Migration and Onboarding

Bringing existing or external books into the BookOps pipeline.

### Task F1: Propose migration

Run the deterministic, metadata-only proposer across the inventory.
Classifies every presentation: canonical-v2, legacy-v1-blocked,
inventory-only, nested-multilingual, duplicate-identity-alias,
malformed-json, external-live-only.

**Deps:** none
**Exit evidence:** proposal JSON with repository fingerprint
**Status:** operational (96 presentations classified)

### Task F2: Review and apply seed

Review every disposition in the proposal. Write a seed manifest with one
explicit decision per identity. Apply under coordinator ownership.

**Deps:** F1
**Exit evidence:** migration result with created records, blockers, and event heads
**Status:** operational (95 registered + 1 external)

### Task F3: Adopt baseline per book

For each registered book: allocate a migration-verification attempt and
epoch, acquire the global book lease, rerun mechanically reproducible
gates, store observations, accept only current observations. Failed
adoptions stay registered and visibly blocked.

**Deps:** F2
**Exit evidence:** per-book adoption report with milestone and acceptance status
**Status:** operational (2 adopted, 18 blocked with named blockers)

---

## Phase G: Skill and Card Management

Maintaining the agent-facing skill surface.

### Task G1: Validate skill surface

Run `validate:skills`, `check:identity`, `lint:md`, and `sync:projections --check`
over the canonical skill package.

**Deps:** none
**Exit evidence:** 4 valid skills; projections in sync
**Status:** operational (4 modern skills)

### Task G2: Publish capability card locally

Publish the package-owned capability card to the local immutable store
with a reviewed version bump.

**Deps:** G1
**Exit evidence:** `drwn card validate` passes; card show confirms content
**Status:** operational (@darwinian-org/infinity-notes@0.1.3)

### Task G3: Compose and publish Worker Blueprint

Compose the Blueprint with the exact published capability card ref and
publish to the local immutable store.

**Deps:** G2
**Exit evidence:** `drwn card validate` passes; composedFrom has exactly one ref
**Status:** operational (@darwinian-org/infinity-notes-worker@1.0.0)

### Task G4: Project cutover (drwn apply/write)

Replace the raw capability card root with the Blueprint. Materialize
downstream .claude and .codex trees via drwn.

**Deps:** G3
**Exit evidence:** drwn apply + write complete; managed paths regenerated
**Status:** deferred (needs explicit approval)

---

## Dependency Summary

```
A1 → A2 → A4 → A5 → B1 → B2 → B3 → B4 → B5 ∨ B6 → B7 → C1 → C2
A1 → A3 ↗ A5
D1, D2, D3, D4 (standalone)
E1 → E2 → E3 → E4 → E5 → E6
E1 → E7 → E8
F1 → F2 → F3
G1 → G2 → G3 → G4
```

## Phase Overview

| Phase | Name | Tasks | Status |
|---|---|---|---|
| A | Pre-Deployment Gates | 5 | All operational |
| B | Deployment | 7 | Code-ready; B3 canary-tested |
| C | Post-Deployment | 2 | Operational (tested) |
| D | Fleet Audit | 4 | All operational |
| E | Book Authoring | 8 | Operational; E7 live-tested |
| F | Migration & Onboarding | 3 | Operational |
| G | Skill & Card Management | 4 | 3 operational, 1 deferred |
