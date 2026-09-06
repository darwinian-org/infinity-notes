<!-- ABOUTME: Repo-side index for the Walgit migration program — maps each issue to its authority doc(s) and a dated status snapshot. -->
<!-- ABOUTME: Live per-issue status is the I350 master program tracker in Notion; this file is the code-anchored document map. -->

# Walgit Migration Program — repo index

**Live status:** the **I350 master program tracker** in Notion (`[I350]` in the CL Issue Tracker v0.4) is the single source of truth for per-issue gate status. This file is the code-anchored map: which repo document is the authority for each issue, plus a dated snapshot. Snapshot date: **2026-09-05**.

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
| **I348** | P1 | Two-book EPUB (Doom Loop + Little Prince) | `cl0348_two_book_epub_bookops_target_architecture.md` (+ task_plan, completion) | closed on shipped scope (Little Prince live, In Review pending push); Doom Loop → I363 |
| **I351** | P1 | Legacy source recovery of the 60 | `14_..._remediation.md` §GAP-03 + `13_...` W4/D1 | Re-scoped 2026-09-05 to source binding from the local EPUB library (54 candidates); rail placement moved to I369 |
| **I352** | P2 | Six-record release chain to production | `cl0352_release_runner_target_architecture.md` (+ task_plan) | **production proven 2026-09-05** — Worker `25b72560`, 47 pre-chain records, canary `i352-little-prince-241543fd-r1` live-verified; G2/G3 review pending |
| **I356** | **P0** | Contain bucket + private Walgit store | `14_..._remediation.md` §GAP-01 + `13_...` W1/D2 | closed on shipped P0 scope (Phase A, In Review pending push); Phase B → I364 |
| **I357** | P2 | Streamline usage docs | `12_docs_usage_docs_streamlining_strategy.md` | Phases 0–1 **landed**; 2–4 open |
| **I358** | P2 | Skills-package version invariant | `13_...` W6 + `12_...` Q3 | **done** — invariant enforced (0.1.7), doc-path guard `b3f78da` |
| **I359** | P2 | Note-validator heading divergence | `13_...` W6 + `12_...` audit | **done** — one canonical heading contract |
| **I360** | P2 | Preserve every published book | `cl0360_preservation_registration_target_architecture.md` (+ task_plan) | **done** — 60 in `preserved/`; amended 2026-09-05: storage captures registered as the second commit (API captures were lossy), never-releasable rule revoked (see I369) |
| **I363** | P1 | Publish The Doom Loop (carved from I348) | `cl0348_...` docs inherited | Building — mapped; awaiting independent gap review (JGB) |
| **I364** | P1 | Dedicated private Walgit bucket (Phase B, carved from I356) | `13_...` §4.1 + D2 | Created — needs owner bucket, scoped token, write-pause window |
| **I368** | P1 | Packet-versus-live parity audit (read-only) | `cl0368_packet_live_parity_audit_target_architecture.md` (+ task_plan, report) | **done 2026-09-05** — 1 of 86 reproducible, 85 source drift measured; report `bb738311…` |
| **I369** | **P0** | Every published book on the Walgit rail | `cl0369_all_books_on_the_rail_target_architecture.md` (+ task_plan with execution record) | **done 2026-09-05** — 85 packets reconciled and released, the 60 re-captured from storage and released as preservation layers; final audit 146/146 reproducible; docs in the working tree |

## Successor programme — I349 (community platform)

The migration programme's objective was met on 2026-09-05 (I369). Its successor is a
single issue, **I349**, whose G1 is one target-architecture document in two parts (Walgit;
BookOps) for a collaborative, book-type-flexible Infinity Notes. Document map:

| Doc | Holds |
| --- | --- |
| `15_corpus_editorial_standards_strategy.md` | The four editorial concerns measured against the live corpus; S1–S18; D1–D6 |
| `16_community_and_polymorphic_books_research_strategy.md` | The research plan; DA–DD (ratified 2026-09-05) |
| `../tasks/25_plan1_community_platform_task_strategy.md` | Plan-1 task strategy: design points D-1…D-8, phases, scaffolds |
| `cl0349_community_platform_gaps_remediation_strategy.md` | The ten-gap investigation with options; decisions D-9…D-20 |
| `cl0349_community_platform_target_architecture.md` | **G1 deliverable — written 2026-09-05, in review**: PRD, the four invariants, the Walgit target architecture (Part B), the BookOps book-type model (Part C), migration and open owner decisions (Part D), evidence and execution registers |
| `../tasks/cl0349_community_platform_task_plan.md` | **G2 deliverable — not yet written** |

## Ratified decisions (see `13_...` §5)

- **D1** — the 42 source-absent books are terminal-by-default with a defined unfreeze path (owns: I351).
- **D2** — Walgit's Phase-B store is a dedicated private bucket with a scoped token; old copy retained (I356).
- **D3** — the 47 existing release layers are grandfathered via `release/pre-chain` records (I352).
- **D4** — two rollback topologies (abort-before-apply, post-activation); a third, abandon-after-partial-apply, was added at the I352 G1 pass.
- **D5** — proportional reviewer independence; superseded for I352/I360 by explicit owner decision (owner reviews as both).
- **D6** — off-machine backup via git bundles before any push.

## Production state (snapshot 2026-09-05)

- **Catalog:** 146 books live on `ohmybeliefs.com`.
- **Walgit:** 86 book packets in `books/`, 60 preservation records in `preserved/` (I360). 48 active release layers; last `i352-little-prince-241543fd-r1` (runner canary); all 47 earlier layers carry `release/pre-chain` records.
- **Storage:** public bucket delivery contained (I356 Phase A); dedicated private bucket (Phase B) tracked as I364.
- **Release runner:** the production path since 2026-09-05 — Worker `25b72560` (from `b3f78da`), Pages `f19a70d4`, 47 pre-chain records, canary `i352-little-prince-241543fd-r1` live-verified with an exact no-op rerun; the wave is the documented fallback.
- **Inventory generation:** `fb505f32…` (registry `9a73a178…`, evidence `366d019c…`).

## Archived 2026-09-03 (`00_archive/`, `tasks/00_archive_legacy_plans/`)

`cl0347_walgit_blocker_resolution_strategy` (superseded), `cl0347_walgit_completion_gates_strategy` (executed), `cl0347_review01_walgit_contributor_ingest_plan`, the pre-Walgit `bookops_live_dashboard_strategy` and `09_legacy-remediation-execution-graph`, and the untracked `cl0347_walgit_powered_bookops_target_architecture.html` (redundant handoff, pending disposition).
