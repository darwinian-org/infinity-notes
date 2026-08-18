# BookOps Live Dashboard Strategy

**Status:** Draft — 2026-08-18
**Goal:** A self-updating work-dispatch surface that any orchestrator or AI
worker can read to discover pending tasks, pick one up, execute it using
the appropriate skill, and have the status update automatically from the
BookOps runtime.

---

## 1. Problem

The CL-21 migration built the control plane (BookOps runtime, milestone
oracle, quote audit, release protocol, four skills, HerdR agent fleet),
but there is no single surface where a worker sees *what needs doing right
now* and *how to do it*. The runtime knows the state; the skills know the
procedures; nothing connects them into an actionable queue.

**Without this:** an orchestrator must manually run `derive-milestone`
across 89 books, correlate blockers with skills, decide what to dispatch,
and track completion by hand.

**With this:** an orchestrator opens the dashboard, sees 30 books blocked
at `mapped` with their exact blockers, picks one, follows the linked skill
procedure, runs the commands, and the dashboard regenerates showing
progress.

---

## 2. Current State Inventory

### What we have (live, working)

| Component | Location | State |
|---|---|---|
| BookOps runtime | `.infinity-notes/bookops/` | 93 registered books, 18 blockers, 60 event scopes |
| Registry | `runtime/registry/books/` | 95 active registrations |
| Blockers | `runtime/blockers/` | 18 open with exact reasons |
| Milestone oracle | `scripts/booklib/derive-milestone.mjs` | Works per-book, `--json` output |
| Quote audit | `scripts/book-rewrite/audit-quote-integrity.mjs` | Fleet-wide 79/79 clean |
| Curation validator | `packages/release-ops/src/curation.ts` | 117 curated IDs validated |
| Skills | `.agents/skills/{setup,author,audit,publish}-*` | 4 procedure manuals |
| CLI | `pnpm bookops {doctor,status,scan,migrate}` | Read-only + migration verbs |
| Events | `runtime/events/presentations/<id>/` | Hash-chained per-book history |
| Observations | `runtime/observations/<id>/` | Gate observations per book |
| Frontend catalog | `packages/frontend/src/data/curation/` | 117 published IDs |

### Fleet milestone distribution (measured 2026-08-18)

| Milestone | Count | Meaning |
|---|---|---|
| release-eligible | 0 | No book passes all gates yet |
| private-authoring-complete | 1 | why-we-sleep (our canary) |
| decoder-accepted | 1 | Needs closure gates only |
| graph-approved | 1 | Needs sections + render |
| sections-authored | 13 | Need render + acceptance |
| gap-accepted | 43 | Need claims + graph |
| null (blocked at mapped) | 30 | Need source-unit-map or manifest fix |

### What we're missing (the gaps this strategy fills)

| Gap | Priority | Description |
|---|---|---|
| Fleet milestone scan | HIGH | Reusable command that runs derive-milestone across all books and caches results |
| Work-item generator | HIGH | Computes pending tasks from live state (milestones, blockers, audits) |
| Dashboard HTML | HIGH | Renders the work queue + fleet status as an actionable board |
| Task claim mechanism | MEDIUM | How workers mark tasks as claimed/in-progress in the runtime |
| Regeneration trigger | MEDIUM | Single command workers run to refresh the dashboard |
| Command-to-skill mapping | LOW | Each work item links to the skill section that covers it |

---

## 3. Work Item Taxonomy

The dashboard generates work items from live state. Each type maps to a
skill and has a specific "done" condition.

### Type W1: Advance Milestone

**Trigger:** A book's highest proven milestone is below `release-eligible`
AND its blocker is fixable by editorial work (not a rights or identity issue).

**Skill:** `author-infinity-notes-book` (for content work) or
`audit-infinity-notes-book` (for gate-verification work).

**Done condition:** `derive-milestone` reports a higher milestone than
when the task was generated.

**Card data:** current milestone, blocker milestone, first blocker error,
workspace root, the command to run.

### Type W2: Fix Quote Warnings

**Trigger:** Quote audit reports >0 warnings or failures for a book.

**Skill:** `audit-infinity-notes-book`.

**Done condition:** Quote audit reports 0 hard failures and 0 unresolved
warnings (or all warnings have recorded waivers).

### Type W3: Legacy Schema Migration

**Trigger:** Book has a schema-v1 source manifest (blocker:
`legacy-staged-intake-migration-required`).

**Skill:** `setup-infinity-notes-project` (source building).

**Done condition:** Source manifest upgraded to schema-v2 with finalized
stage.

### Type W4: Identity Resolution

**Trigger:** Book has an identity blocker (duplicate alias, workspace
mismatch, nested multilingual needing mapping).

**Skill:** `setup-infinity-notes-project` (inventory resolution).

**Done condition:** Blocker resolved via `blocker-resolved` event.

### Type W5: Register Unregistered Book

**Trigger:** Book exists in `examples/` but not in the BookOps registry.

**Skill:** `setup-infinity-notes-project` (migration).

**Done condition:** `baseline-adopted` event exists for the book.

### Type W6: Deploy to Production

**Trigger:** Book at `release-eligible` and not yet deployed (no closure
reference in events).

**Skill:** `publish-infinity-notes-book`.

**Done condition:** `publication-live-verified` event exists.

### Type W7: Operational Gate (deferred)

**Trigger:** A known deferred gate (HerdR canary, credentialed release,
drwn cutover) that needs authorization.

**Skill:** varies by gate.

**Done condition:** The gate is explicitly authorized and executed.

---

## 4. Task Card Contract

Every card on the dashboard carries the same fields:

```
┌─────────────────────────────────────────────────────────┐
│  [TYPE] [PRIORITY] [BOOK-ID]                    [claim] │
│                                                          │
│  Description: one-sentence what needs doing              │
│  Current state: milestone=X, blocker=Y                   │
│  First error: exact error from derive-milestone          │
│                                                          │
│  Skill: .agents/skills/author-infinity-notes-book        │
│  Workspace: examples/<book-id>                           │
│  Verify command: node scripts/booklib/derive-milestone.mjs examples/<book-id> │
│  Report command: pnpm bookops scan examples/<book-id>   │
│                                                          │
│  Dependencies: [list of prerequisite book IDs]           │
│  Status: pending | claimed | in-progress | done | blocked │
└─────────────────────────────────────────────────────────┘
```

**Key invariant:** every card includes the *exact command to verify* the
work is done. A worker never has to figure out how to check their own work.

---

## 5. Status Lifecycle

```
pending ──(worker claims)──▶ claimed ──(worker starts)──▶ in-progress
   │                                                         │
   │                                                    (completes)──▶ done
   │                                                         │
   └──(superseded by state change)──▶ cancelled          (fails)──▶ blocked
                                                              │
                                                    (unblocked)──▶ pending
```

**Where status lives:** in the BookOps runtime as events. A `work-claimed`
event on the book's presentation scope records who claimed it and when.
A `work-completed` event records the outcome. The dashboard derives status
from events — it never stores its own state.

**Anti-staleness:** the dashboard always recomputes from live state. If a
book's milestone advanced while a task card was showing "pending," the
card disappears on the next regeneration. There is no cache to invalidate.

---

## 6. Worker Interaction Model

An AI worker (Codex agent, human operator, or external orchestrator)
interacts with the dashboard in a standard loop:

```
1. DISCOVER
   Read the dashboard HTML (or its JSON feed).
   Filter for cards with status=pending and no unmet dependencies.

2. CLAIM
   Append a `work-claimed` event to the book's presentation scope
   via `pnpm bookops scan --presentation <id>` or directly.
   (Or: write a claim marker in the runtime, leaving presentation
   events purely editorial.)

3. EXECUTE
   Read the linked skill's SKILL.md for the procedure.
   Run the commands specified in the card.
   Write changes to the book's workspace.

4. VERIFY
   Run the card's verify command (always derive-milestone or the
   relevant audit).
   Confirm the result meets the done condition.

5. REPORT
   Append a `work-completed` event (or `work-blocked` if failed).
   Regenerate the dashboard: `python3 .ai/tasks/bookops_dashboard_build.py`

6. REPEAT
   Pick the next card.
```

**The dashboard is always regenerable.** Nothing on it is hand-edited.
A stale dashboard is refreshed by running the build script.

---

## 7. Regeneration Model

**Trigger:** Manual — any worker runs the build script after completing
work. No daemon, no auto-refresh, no hidden watcher.

**Command:** `python3 .ai/tasks/bookops_dashboard_build.py`

**Cost:** The expensive part is the fleet milestone scan (89 × derive-milestone
≈ 2-5 minutes). To keep regeneration fast:

1. Cache milestone results in `.infinity-notes/bookops/views/fleet-status.json`
2. Cache is invalidated by: any `work-completed` event, or a `--refresh` flag
3. Quote audit results are cached in each book's `quote-review.json`

**Staleness bound:** the dashboard is at most one work-cycle behind. If a
worker forgets to regenerate, the next worker's regeneration catches up.

---

## 8. Technical Implementation

### New scripts needed

| Script | Purpose |
|---|---|
| `.ai/tasks/bookops_fleet_scan.py` | Runs derive-milestone across all books, caches to fleet-status.json |
| `.ai/tasks/bookops_work_queue.py` | Reads fleet status + BookOps runtime + audit results → generates work items JSON |
| `.ai/tasks/bookops_dashboard_build.py` | Reads work items JSON + fleet status → renders HTML dashboard |

### Data flow

```
examples/*/book-build/          (book artifacts)
        │
        ▼  derive-milestone (per book)
.infinity-notes/bookops/views/fleet-status.json     (cached scan)
        │
        ▼  + registry + blockers + events
.infinity-notes/bookops/views/work-queue.json       (computed work items)
        │
        ▼  + curation + audit results
.ai/tasks/bookops_dashboard.html                    (rendered board)
```

### HTML format

Same house CSS as the execution graph (paper background, Manrope/Newsreader/
Inter/JetBrains Mono, light+dark themes). Sections:

1. **Fleet Overview** — milestone distribution bar chart, counts by status
2. **Work Queue** — actionable task cards, sorted by priority and type
3. **Book Directory** — per-book status with milestone, blocker, last event
4. **Operational Gates** — deferred items needing authorization

### Priority ordering

1. `release-eligible` books needing deployment (W6) — highest value
2. Books one gate from release-eligible (W1 with milestone ≥ decoder-accepted)
3. Books with fixable blockers (W1 with editorial blockers)
4. Books with quote issues (W2)
5. Legacy migrations (W3)
6. Identity resolutions (W4) — may need human decision
7. Unregistered books (W5)
8. Deferred gates (W7) — needs authorization, lowest priority

---

## 9. What We Do NOT Build

- **No web server.** The dashboard is a static HTML file, opened in a
  browser or read as JSON by an AI worker.
- **No authentication.** It reads from local runtime state only.
- **No task database.** Work items are computed, never stored. The BookOps
  runtime events are the only durable record.
- **No auto-dispatch.** Workers pick tasks; the dashboard doesn't push.
- **No editing from the dashboard.** Status changes happen through the
  runtime (events, scans), never through the HTML.

---

## 10. Success Criteria

1. An AI worker with no prior context can open the dashboard, understand
   what to do, and complete a task without asking a human.
2. After the worker completes and regenerates, the dashboard accurately
   reflects the new state (their task disappeared, progress counts updated).
3. The full regeneration (fleet scan + work queue + HTML) completes in
   under 10 minutes.
4. The dashboard never shows a task for work that's already done.
