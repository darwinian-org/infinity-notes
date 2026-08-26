# 09 — Legacy Remediation Execution-Graph Strategy

**Date:** 2026-08-06
**Status:** Active — authoring continues; publication is now authorized for individually release-eligible books
**Scope:** The 29 remaining books in Task 17's 36-book cohort (3 already complete; the pilot + 3 approval-paused are outside this count). The 21 "unauthored remainder" books are a separate, later program. The production lane remains one book at a time.

This document is the systematic execution strategy for taking the 29 books to
`private-authoring-complete`. It is written from the proven per-book recipe
established on `intellectuals-and-society`, `changing-world-order`, and
`thinking-in-systems` (all three at `private-authoring-complete`, all gates
green). It exists so any future session inherits the strategy without
rediscovery.

## 1. Objective and terminal boundary

Bring all 29 remaining remediation-cohort books to `private-authoring-complete`:
canonical decoder records authored from frozen source, deterministic render
proven (byte-identical double render), one exact-hash semantic acceptance with
every required dimension at score 2, and the release validator passing with
zero errors outside the (correctly) pending current approvals.

**Publication boundary (updated 2026-08-06):** the project owner has authorized
the production lane. This does not turn private completion into publication:
each book still needs truthful current, hash-bound approval evidence; a passing
canonical release validator; committed curation; a reviewed remote-aware plan;
immutable R2/Worker parity; a Wrangler Pages deployment of the bound frontend
commit; and the full live-verification matrix. The authoring sink remains
`private-authoring-complete`; the publication sink is independently
`legacy-live-verified`.

## 2. Two decoupled lanes

```
AUTHORING LANE                         PUBLICATION LANE (authorized when eligible)
29 independent pipelines             serial, approval-gated, one book at a time
→ private-authoring-complete         → release-eligible → … → published
parallelizable up to 3 concurrent    requires renewed human approvals
```

Authoring remains independent across books. Publication adds one deliberate
cross-book dependency: the durable production lock serializes curation, R2
activation, Pages deployment, and live closure.

## 3. Per-book execution DAG (fixed template, applied 29×)

```
T1 handoff → T2 rebind+triage ─┬─[Class A]→ T3 author → T4 render²+accept → T5 gates → ✓
                               ├─[Class B]→ mapping-repair → (later wave, back to T3)
                               └─[Class C]→ BLOCKED → exit to blocked-list
```

| Stage | Action | Gate / output | Tooling |
|---|---|---|---|
| T1 handoff | origin→canonical copy, exact-hash equality | `handoff.json` (`handoff-verified`) | `scripts/booklib/inventory.mjs` |
| T2 rebind | path rebind, frozen-corpus retention, 6-record hash rebind, approvals→pending | draft `validate-ledgers` passes | `scripts/booklib/rebind-source-root.mjs` |
| T2 triage | link-check + quote-audit + class | class A/B/C | link-check, audit-quote-integrity |
| T3 author | source-grounded concepts + threads (skeleton names, exact source bindings) | `validate-sections` 0 errors | dispatched subagent + main agent |
| T4 render² | double render, byte-identical inventory | determinism proven | render-notes, note-inventory helper |
| T4 accept | one hash-bound acceptance, all dims score 2 | `decoder_acceptance` authored **last** | build-acceptance helper |
| T5 gates | link-check 0; quote-audit --release 0; release validator 0 non-approval errors | `private-authoring-complete` | validate-ledgers --release |

**Operational pitfall in the DAG:** `render-notes.mjs` overwrites
`validation-report.json` on every run, so acceptance must be authored *after
the final render* and never followed by another render. This ordering is part
of stage T4, not an ad-hoc remember-later.

## 4. Triage branching (the graph's only fork)

- **Class A (decoder-only):** proceed linearly. Expected default.
- **Class B (mapping repair):** exits the wave into a repair queue; the
  mapping/coverage/graph defect is fixed at its boundary, then the book
  re-enters a later wave at T3. Does not stall its wave.
- **Class C (source/rights/path blocked):** exits the graph to a blocked-list
  with the exact contract ID and failing artifact hash. No further work;
  recorded in the progress log.

## 5. Parallelization model and wave plan

**Model:** waves of up to 3 books. Each book's source-read+author is dispatched
to a subagent (3 concurrent); the main agent coordinates and runs gates serially
per returned book. This is the mode Task 16 §"Remediation lane" authorizes
("up to three independent books in editorial remediation when explicitly using
parallel agents").

**Why 3:** the dominant cost is source-reading (~100–200k words/book). Three
concurrent source-reading subagents give ~3× wall-clock throughput on the
bottleneck without exceeding sane concurrency; gate-running stays serial.

**Wave plan** (size-balanced using Task 17 §4 baselines; counts are concepts/
threads/notes):

| Wave | Books |
|---|---|
| 1 | working-backwards (14/31/47), finite-and-infinite-games (14/31/47), complexity (13/33/48) |
| 2 | on-task (15/31/48), how-to-solve-it (15/32/49), the-art-of-war (16/31/49) |
| 3 | who-gets-what-and-why (16/32/50), devil-take-the-hindmost (15/33/50), on-war (18/41/61) |
| 4 | fault-lines (15/34/51), mastery (16/33/51), trillion-dollar-triage (17/33/52) |
| 5 | secrets-of-sand-hill-road (16/36/54), algorithms-to-live-by (13/41/56), the-price-of-tomorrow (13/41/56) |
| 6 | strategy-a-history (15/41/58), the-soros-lectures (22/34/58), constitution-of-knowledge (16/41/59) |
| 7 | efficiently-inefficient (22/38/62), philosophy-of-science (24/37/63), range (24/43/69) |
| 8 | the-contrarian (24/44/70), the-end-of-the-free-market (25/43/70), the-future-of-money (28/41/71) |
| 9 | the-art-of-thinking-clearly (24/46/72), the-man-who-solved-the-market (27/43/72), big-debt-crises (28/42/72) |
| 10 | structures (28/45/75), analysing-and-interpreting-the-yield-curve (33/44/79) |

(9 waves × 3 + 1 wave × 2 = 29.) Each wave's books occupy separate canonical
workspaces → zero workspace contention.

## 6. Critical path and throughput

- **Bottleneck:** source-grounded authoring (T3), specifically the source-read.
- **Per-book bounded effort:** two-iteration ceiling + fixed role floors → each
  book is a bounded node, no open-ended revision.
- **Realistic throughput:** ~6–8 books per working session in wave mode
  (3 books were completed serially in the founding session). The 29-book
  program is therefore ~4–5 sessions, not one.

## 7. State machine and durable tracking

Each book's state is derived from artifacts, not asserted:

```
legacy-local-unverified → handoff-verified → (A/B/C) → decoder-remediation
→ private-authoring-complete → release-eligible → … → legacy-live-verified
```

Tracking is durable with no new infrastructure:
- Per-book `book-build/handoff.json`: exact hashes, class, section/inventory
  hashes, precise next boundary.
- `.ai/tasks/17_remaining-legacy-book-remediation-handoff.md` §9: cohort
  rollup — one line per completed book with hashes and state, plus the
  reusable-learnings block.
- A wave's status = conjunction of its books' `handoff.json` statuses.

## 8. Resource and model allocation

- **T3 authoring + T4 acceptance:** strongest available source-synthesis
  capability (this is where score-2 dimensions live or die).
- **T1, T2, T5, render, hashes:** deterministic code / faster model.
- **Dispatch + coordination + log updates:** main agent, fast model.

## 9. Risk and failure isolation

- **Within a wave:** a Class B/C book drops out immediately; the wave
  continues. No retry storm.
- **Across waves:** waves are independent; failure in wave *n* does not block
  wave *n+1*.
- **Stop conditions (Task 17 §7), per book:** frozen-corpus drift, authorization
  gaps, unsatisfiable coverage bindings, hard quote failures, non-deterministic
  render, or any release error other than pending approvals → that book stops
  and records evidence; the wave proceeds.
- **Two-iteration ceiling:** iteration 1 authors complete records; iteration 2
  repairs only score-0/1 dimensions; after that, non-material polish is
  deferred. No book consumes unbounded effort.

## 10. Shared-resource serialization

The only mutable shared state is committed curation
(`packages/frontend/src/data/book-enrichment.ts`, `PUBLISHED_CATALOG_IDS`,
frontend tests). It is the serial chokepoint of the authorized publication
lane and must be edited by the primary agent only. No book enters a remote
plan until its exact curation is committed and its release validator passes.

## 11. Relationship to the 21-book "create" program

The 21 to-be-created books share the publication lane and the same T4/T5 gates,
but their authoring lane is heavier: first-draft whole-book mapping (concept
inventory, claim ledger, thread skeleton, gap review) *before* any decoder
records — not remediation. They should run as a **separate program after the 29
remediation books are stable**, reusing this wave/DAG/tracking infrastructure
but with an expanded T3 (mapping → gap-review → author). Mixing the two in one
wave is inadvisable: create-books' T3 is longer and unbounded by an existing
graph.

## 12. Reusable tooling (already in place)

- `scripts/booklib/rebind-source-root.mjs` — path rebind + build-source +
  6-record hash rebind + approvals→pending + fingerprint update, in one call.
- `scripts/booklib/inventory.mjs` — sorted path/byte/SHA inventory +
  `--compare` for exact-equality proof + aggregate hash.
- `/tmp/build-acceptance.mjs` — authors `decoder_acceptance` from records +
  note hashes (run after the final render, never before).
- `/tmp/note-inventory.mjs` — deterministic note-inventory hash for the
  double-render determinism proof.

## 13. Reusable learnings (from Books 1–3)

These are the non-obvious rules that recur and must be applied at T3/T4:

- **Thread names** must match `thread-skeleton.json` `thread_name` exactly
  (the curated Welcome paths and link targets depend on them). Author under
  those names; do not invent new titles.
- **Source binding rule:** a concept's `key_examples[].source.file` set MUST
  exactly equal the coverage-ledger's source-unit set for that concept; a
  thread's evidence `source.file` set MUST equal the claim-ledger evidence
  source-unit set. `decoderSourceFiles` reads only `key_examples` (concepts)
  and `points`+`concrete_anchors` (threads).
- **`chapter_index`** in every evidence record must equal the unit number in
  the `source.file` name (unit-NNN → NN).
- **Every thread `point.text`** needs ≥1 inline `[[link]]`; every `chapter_ref`
  must match `^.+,\s+on\s+.+$`.
- **Role floors:** root ≥4 moves + 2 anchors; major ≥3 moves + 1 anchor;
  supporting/leaf ≥2 moves + 1 anchor; central concept ≥2 source-backed
  examples; supporting concept ≥1.
- **Acceptance is authored LAST:** `render-notes.mjs` overwrites
  `validation-report.json` on every run.

## Progress

### Release-readiness audit — 2026-08-06

The canonical `validate-ledgers --release` scan found **zero current release
passes** across the 36-book cohort. Eighteen books have durable
`private-authoring-complete` handoffs and no non-approval release errors:

`intellectuals-and-society`, `changing-world-order`,
`thinking-in-systems`, `working-backwards`, `finite-and-infinite-games`,
`complexity`, `on-task`, `how-to-solve-it`, `the-art-of-war`,
`who-gets-what-and-why`, `devil-take-the-hindmost`, `on-war`, `fault-lines`,
`mastery`, `trillion-dollar-triage`, `secrets-of-sand-hill-road`,
`algorithms-to-live-by`, and `the-price-of-tomorrow`.

Seventeen of those need the two current profile approvals. `the-art-of-war`
also needs its current hash-bound thread-exception independent approval. These
approvals must be truthful new attestations of the current artifacts; historical
`prior_approval` records are provenance, not an approval shortcut.

The scan also found that the release validator did not previously inspect a
present legacy `handoff.json`. It now fail-closes a release when that record is
not `private-authoring-complete`; this keeps handoff-only workspaces out of the
approval and publication queue.

Waves completed and per-book state are recorded in
`.ai/tasks/17_remaining-legacy-book-remediation-handoff.md` §9.
