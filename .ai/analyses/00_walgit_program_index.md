<!-- ABOUTME: Repo-side index for the Walgit migration program — maps each issue to its authority doc(s) and a dated status snapshot. -->
<!-- ABOUTME: Live per-issue status is the I350 master program tracker in Notion; this file is the code-anchored document map. -->

# Walgit Migration Program — repo index

**Live status:** the **I350 master program tracker** in Notion (`[I350]` in the CL Issue Tracker v0.4) is the single source of truth for per-issue gate status. This file is the code-anchored map: which repo document is the authority for each issue, plus a dated snapshot. Snapshot date: **2026-09-03**.

## Program authorities (Layer 1)

| Doc | Holds |
| --- | --- |
| `13_walgit_migration_program_target_architecture.md` | The objective, the six ratified decisions **D1–D6**, and the workstream definitions of done **W1–W7**. |
| `14_walgit_migration_gaps_remediation_strategy.md` | The gap-by-gap remediation (GAP-01…GAP-05, S1–S5) and the dated evidence/execution register. (Renamed 2026-09-03 from the `cl0347_` prefix; it is a program doc, not I347.) |

## The issues (Layer 2)

| Issue | P | One line | Repo authority | Status (2026-09-03) |
| --- | --- | --- | --- | --- |
| **I350** | — | Master program tracker (this program's container) | this index + Notion I350 | live tracker |
| **I347** | P1 | Contributor ingest + provenance publication lane | `cl0347_walgit_contributor_ingest_target_architecture.md`, `.../tasks/cl0347_walgit_contributor_ingest_task_plan.md`, `.../completion.md` | **done** — G1–G3 passed |
| **I348** | P1 | Two-book EPUB (Doom Loop + Little Prince) | `cl0348_two_book_epub_bookops_target_architecture.md` (+ task_plan, completion) | Little Prince **live**; Doom Loop frozen; open (reviewer JGB) |
| **I351** | P1 | Legacy source recovery of the 60 | `14_..._remediation.md` §GAP-03 + `13_...` W4/D1 | Created; needs G1 (D1 registry field) |
| **I352** | P2 | Six-record release chain to production | `cl0352_release_runner_target_architecture.md` (+ task_plan) | G1 passed, **staging proven**; prod deferred |
| **I356** | **P0** | Contain bucket + private Walgit store | `14_..._remediation.md` §GAP-01 + `13_...` W1/D2 | Phase A **shipped**; Phase B before G1 |
| **I357** | P2 | Streamline usage docs | `12_docs_usage_docs_streamlining_strategy.md` | Phases 0–1 **landed**; 2–4 open |
| **I358** | P2 | Skills-package version invariant | `13_...` W6 + `12_...` Q3 | Created |
| **I359** | P2 | Note-validator heading divergence | `13_...` W6 + `12_...` audit | Created |
| **I360** | P2 | Preserve every published book | `cl0360_preservation_registration_target_architecture.md` (+ task_plan) | **done** — 60 in `preserved/` |

## Ratified decisions (see `13_...` §5)

- **D1** — the 42 source-absent books are terminal-by-default with a defined unfreeze path (owns: I351).
- **D2** — Walgit's Phase-B store is a dedicated private bucket with a scoped token; old copy retained (I356).
- **D3** — the 47 existing release layers are grandfathered via `release/pre-chain` records (I352).
- **D4** — two rollback topologies (abort-before-apply, post-activation); a third, abandon-after-partial-apply, was added at the I352 G1 pass.
- **D5** — proportional reviewer independence; superseded for I352/I360 by explicit owner decision (owner reviews as both).
- **D6** — off-machine backup via git bundles before any push.

## Production state (snapshot 2026-09-03)

- **Catalog:** 146 books live on `ohmybeliefs.com`.
- **Walgit:** 86 book packets in `books/`, 60 preservation records in `preserved/` (I360). 47 active release layers; last `i348-little-prince-241543fd-r1`.
- **Storage:** public bucket delivery contained (I356 Phase A); dedicated private bucket (Phase B) not yet done.
- **Release runner:** built and proven on a release-configured staging Worker (`infinity-notes-api-staging.dev-726.workers.dev`); production checkpoints deferred; the wave remains the production path.
- **Inventory generation:** `fb505f32…` (registry `9a73a178…`, evidence `366d019c…`).

## Archived 2026-09-03 (`00_archive/`, `tasks/00_archive_legacy_plans/`)

`cl0347_walgit_blocker_resolution_strategy` (superseded), `cl0347_walgit_completion_gates_strategy` (executed), `cl0347_review01_walgit_contributor_ingest_plan`, the pre-Walgit `bookops_live_dashboard_strategy` and `09_legacy-remediation-execution-graph`, and the untracked `cl0347_walgit_powered_bookops_target_architecture.html` (redundant handoff, pending disposition).
