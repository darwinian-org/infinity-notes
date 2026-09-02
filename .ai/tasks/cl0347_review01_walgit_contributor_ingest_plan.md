<!-- ABOUTME: Owner-side review and remediation record for the amended I347 architecture and plan. -->
<!-- ABOUTME: Records verified facts, the closed Welcome-byline blocker, authority state, and review handoff. -->

# I347 Review 01 — Amended Architecture and Plan

**Canonical issue:** [I347] Walgit contributor ingest and provenance-bound publication lane
**Issue page:** `https://app.notion.com/p/3ccf1fbef8c2811cbedcdcdb9060fa4b`
**Owner:** Remy K
**Reviewer:** Remy K (same person as Owner; review and acknowledgement transitions recorded separately)
**Review state:** Amended GATE 1 passed; GATE 2 passed; Owner acknowledged into Building
**Disposition:** Architecture and plan approved, prior fleet blocker closed, and the primary I347 checkout baseline passes. The plan is execution-ready; later external mutations retain their named approval checkpoints.

**References:**

- `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`
- `.ai/tasks/cl0347_walgit_contributor_ingest_task_plan.md`
- `.ai/knowledges/05_walgit_contributor_onboarding.md`
- `scripts/book-rewrite/gen-book.mjs`
- `scripts/booklib/render-notes.mjs`
- `scripts/booklib/derive-milestone.mjs`
- `scripts/book-rewrite/audit-quote-integrity.mjs`
- `https://github.com/tobi/walgit`

---

## 1. Verified at review time — recheck at the named execution gates

Mutable repository, live-service, and upstream facts remain subject to the plan's same-day stop conditions.

| # | Claim | Evidence | Result |
|---|---|---|---|
| V1 | Canonical workflow identity | CL Issue Tracker unique ID | I347; Owner Remy; Reviewer Remy |
| V2 | Upstream walgit pin | `git ls-remote https://github.com/tobi/walgit.git` | `6d8fa54ba0f83072a1a50317bb6c8c1afa5a3cd1` at plan review |
| V3 | Admin separation | Upstream source | Repo DELETE and policy/settings mutation require admin; repo creation remains write-gated, so the edge is still load-bearing |
| V4 | Catalog identity | Live Worker API plus committed curation | 131 live IDs and exact committed/live set equality at review |
| V5 | Campaign readiness | Fresh `derive-milestone --release` over all 29 books after byline remediation | 26 `release-eligible`; 3 `rendered` awaiting decoder acceptance |
| V6 | Eligible membership | Live catalog membership over the 26 eligible books | 13 live and 13 unpublished |
| V7 | Replacement candidate | Fresh derivation plus image-manifest comparison | `politics-as-a-vocation` is live, release-eligible, text-only, and has byte-identical empty image manifests |
| V8 | Blocker history baseline | Private BookOps runtime count | 47 blocker records and zero resolution events before Task 1 reconciliation |
| V9 | CI runtime | `.github/workflows/bookops.yml` | Node 20; new code must remain Node-20 compatible |
| V10 | Skill ownership | Projection map and contract tests | Canonical source is `packages/infinity-notes-skills/skills/`; card and `.agents` copies are generated |
| V11 | Walgit deployment identity | Live `/readyz` | Revision is empty; Task 0.2 must pin and redeploy a provable build |
| V12 | Dry-run refusal | Fresh clone of `books/onboard-dry-run` at `9911f1b…` | `mapped`, blocked at `gap-accepted`, exact independent-review error |
| V13 | Normal repository gate | Fresh `pnpm verify` after the byline generator commit | Passes despite private fleet drift, proving a fleet-derivation follow-up gate is needed |

Catalog source-gap counts remain provisional until Task 7.1 generates the canonical migration inventory. They are planning observations, not completion evidence.

---

## 2. R1 closure — Welcome-byline generator migration

### Situation

Commit `d6d9159` changed generated `Welcome.md` output by adding the author to its snippet and body. Private example notes are ignored, so the generator commit could pass unit/full repository tests while canonical workspaces were only partially regenerated and release audit hashes became stale.

### Remediation performed

- Discovered 109 Welcome surfaces.
- Found 29 already migrated by the campaign work.
- Staged the remaining generator-backed workspaces without mutation and required the proposed tree to differ only at `notes/Welcome.md`.
- Migrated 59 additional proven-safe workspaces. Each post-write comparison proved only `notes/Welcome.md` changed; `a-history-of-religious-ideas` used a private derived config to preserve its current public metadata.
- Retained private rollback copies and machine-readable evidence under `.infinity-notes/bookops/byline-migration/`.
- Classified 21 legacy/demo/rollback surfaces as non-owned by the current generator. They are explicit Task 7 migration-inventory inputs, not silent failures or forced rewrites.
- Ran all 29 existing release-grade quote audits first without persistence; all passed.
- Regenerated those 29 audits through `audit-quote-integrity.mjs --release --persist-audit`; every audit passed and every waiver count was preserved.

### Verification

- 88 current generator-owned Welcome pages carry the byline.
- No migrated workspace is blocked at the `rendered` milestone.
- Campaign release derivation is 26 release-eligible plus 3 rendered/decoder-pending.
- `politics-as-a-vocation` is release-eligible with no blocker.
- Private preflight, apply, audit, post-verification, and rollback evidence is retained under `.infinity-notes/bookops/byline-migration/`.

### Scope boundary

The byline migration is not I347 implementation. Its generator code landed separately as `[bookops]`; I347 only consumes the restored baseline. A future fleet-derivation CI check belongs to a separate follow-up issue.

---

## 3. Decision and authority status

| Decision | Owner decision | Review state |
|---|---|---|
| A — exact edge containment | Ratified 2026-08-30 | Submitted in amended G1 |
| B — proven release wave behind resumable adapter | Ratified 2026-08-30 | Submitted in amended G1 |
| C — inventory-first staged migration | Re-ratified 2026-08-30 after source-gap evidence | Submitted in amended G1 |
| D — private owner-evidence boundary | Ratified 2026-08-30 | Submitted in amended G1 |
| E — review/pin upstream `6d8fa54` on a local-only overlay branch, contributor `admin=false`, no fork/push | Re-ratified 2026-08-30 | Owner-directed execution correction recorded after G2 |
| F — `politics-as-a-vocation` replacement proof | Ratified 2026-08-30 as the lowest-variance parity proof | Submitted in amended G1 |

Decision F is deliberate rather than forced: 13 eligible unpublished campaign books now exist. The replacement remains selected because it avoids combining the first ingest/release exercise with reader-visible catalog activation and new-book curation.

---

## 4. Pre-implementation checks completed

GATE 1 and GATE 2 are complete, and the primary execution checkout is prepared:

1. `codex/i347-walgit-contributor-ingest` is checked out in the primary repository directory at `/Users/pureicis/dev/infinity-notes`; no auxiliary I347 worktree remains.
2. `pnpm install --frozen-lockfile` and `pnpm verify` pass in that primary checkout.
3. Ignored private workspaces remain at their canonical `/Users/pureicis/dev/infinity-notes/examples` paths; no source or owner evidence is copied or rebound to satisfy checkout topology.
4. Primary-worktree verification no longer relies on stale build artifacts: BookOps builds before CLI tests and release-ops declares/builds note-processor without racing parallel readers.
5. The 145-book live/committed curation and exact test oracles agree.
6. Task 0.2 still rechecks/pins upstream and the local-only overlay before any Railway mutation; the exact local commit is deployed through the Railway CLI and is never pushed upstream or to a fork.
7. Every later Railway, contributor-token, bulk-push, and production-release mutation retains its explicit approval and rollback checkpoint with Remy as execution and rollback owner.

---

## 5. Secondary corrections retained

- `/Users/pureicis/dev/walgit/.git/info/exclude` contains `live-smoke.sh`; Task 0.2 must remove or explicitly supersede that silent local exclude when adopting `deploy/railway-edge/live-smoke.sh`.
- Upstream repo creation remains write-gated, so unknown edge paths/methods must stay deny-by-default even after admin separation.
- Contributor quote waivers remain inert: the owner job deletes the packet ledger, restores only owner-held waivers, and regenerates the audit.
- The canonical Worker API is `https://infinity-notes-api.dev-726.workers.dev/api`; `https://ohmybeliefs.com/api/*` is the SPA fallback and must not replace it in operator tooling.

**Final disposition:** R1 is closed, issue identity is canonical, Decisions A–F are ratified, Remy passed amended GATE 1 and GATE 2 as the recorded Reviewer, and the primary-worktree baseline passes. I347 is execution-ready.
