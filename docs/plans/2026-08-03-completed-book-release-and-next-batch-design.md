# ABOUTME: Approved continuation design for releasing twelve completed books and authoring the next twenty-nine.
# ABOUTME: Captures the lean skill refinement, text-only release boundary, and repeatable per-book workflow.

# Completed Book Release and Next Batch Design

**Date:** 2026-08-03  
**Branch:** `codex/release-integration`  
**Status:** Approved

## Objective

Refine the existing Infinity Notes book-authoring skill with the concrete lessons
from the completed twelve-book batch, publish those twelve books to
`ohmybeliefs.com` as a quotation-authorized text-only release, and then apply
the refined skill independently to twenty-nine new books. The already-finalized
edition of *The Power Law* is verified and reused rather than produced twice.

## Decisions

- Keep the current skill bundle and authoring pipeline. Do not introduce a new
  batch framework, custom orchestrator, or per-book toolchain unless a proven
  missing capability blocks a specific book.
- Refine the skill guidance directly and do not spend time building or running
  dedicated hardened-skill tests for this continuation.
- Preserve the adaptive depth standard. Thread counts respond to the density of
  the source's arguments; they are review triggers, never padding quotas.
- Treat private authoring completion, curation readiness, publication approval,
  successful upload, and live verification as separate states.
- Add a curation-readiness decision when private authoring finishes. Activate a
  book in the public catalog only when its publication rights and release are
  approved.
- Publish the completed twelve books before processing the new batch.

## Lean Skill Refinement

The existing authoring recipe, quality contract, and publication runbook remain
canonical. Their guidance will be tightened around the failure modes observed
in the preceding batch:

1. Batch work means running the skill once per presentation. An exact finalized
   source/presentation match is verified, reused, and skipped.
2. Thread prose must be claim-specific. Each thread reconstructs its mechanism
   or evidence, consequence, and material qualification; repeated generic
   explanatory templates are editorial defects.
3. Concept boundaries name neighboring concepts and state meaningful positive
   and negative distinctions rather than mechanically citing identifiers.
4. Evidence review is semantic as well as mechanical. An exact substring and
   matching hash do not establish that a quotation supports the rendered claim.
5. Every extracted visual is inspected at usable resolution and in surrounding
   source context. Table, image-only, apparatus, and paratext classifications
   are actively challenged, and essential unpublished visuals receive unique,
   content-preserving textual substitutes.
6. Welcome paths are individually reasoned, materially distinct, and reconciled
   with the exact count stated on the About page.
7. Completion requires two byte-stable renders, complete coverage/link/note
   checks, explicit rights states, and precise status language.

The tracked skill references and active project skill references remain aligned.
No dedicated pressure-test or automated skill-contract cycle is part of this
continuation, by explicit project-owner direction.

## Rights and Release Boundary

The project owner confirmed lawful private processing authorization for all
twenty-nine new exact source copies on 2026-08-03.

For the twelve completed presentations, the project owner separately confirmed
public quotation authorization for the exact source candidates on 2026-08-03.
The source manifests will record that attestation for
`quotation_publication`. `source_visual_publication` and
`derived_diagram_publication` remain pending and excluded.

The release is therefore text-only:

- reader-facing quotations may publish;
- source images may not publish;
- derived diagrams may not publish;
- no note may contain a broken, indirect, or unclassified asset reference;
- image manifests must activate an empty public asset set.

## Twelve-Book Release

The release covers:

1. *Ways of Seeing*
2. *Gödel, Escher, Bach*
3. *The House of Rothschild* (one presentation from two volumes)
4. *The Mystery of Capital*
5. *Hegel's World Revolutions*
6. *The Power of Creative Destruction*
7. *The Gifts of Athena*
8. *The Technological Republic*
9. *Addiction by Design*
10. *On the Edge*
11. *The Sages*
12. *The Power Law*

Before production mutation, each presentation receives a local release audit:
rights, empty public asset activation, deterministic note inventory, complete
links, metadata, curation, and publication target identity. Actual remote
previews, recovery state, metadata, and book-prefix objects are read before
apply so stale state is not inferred from a local-only dry run.

Publication proceeds one book at a time in three observable waves:

- Canary: *Ways of Seeing* and *The Power Law*.
- Wave two: five presentations selected after the canary passes.
- Wave three: the remaining five.

Every book is rebuilt and checked for exact local/live path and note-count
parity, representative note bodies, search, catalog metadata, and chat before
the next apply. Once all twelve content releases pass, the curated frontend is
built from the reviewed commit and deployed once to the Cloudflare Pages
production branch. The final live review covers the homepage shelves, search,
direct routes, mobile/desktop reading, and representative chat requests.

No Worker deployment is expected because this release changes book content and
frontend curation, not the Worker contract. A runtime deployment is introduced
only if verification exposes an actual dependency.

## Editorial Curation

Each completed book receives a complete enrichment record: title/year context,
essence, synthesis, one primary question-led shelf, and kindred relationships
that resolve against the intended live catalog. The twelve IDs enter
`PUBLISHED_CATALOG_IDS` only as part of the approved release.

Shelf decisions follow the existing question-led taxonomy while remaining open
to editorial evolution. Assignment is based on the book's central intellectual
question rather than its marketing category. Presentation grouping keeps the
two Rothschild volumes as one public book.

## New Batch

The new batch contains twenty-nine presentations after skipping the exact
finalized *Power Law* source. Every presentation gets its own source manifest,
coverage and claim ledgers, visual inventory, notes, validation report,
curation-readiness record, and rights state.

The revised skill is applied independently to each book. Work is organized in
small editorial waves for review and recovery, but no shared shortcut may merge
source identity, evidence, graph design, or release decisions across books.
Dense works should normally rise into the higher adaptive thread band when
their distinct reasoning warrants it; short or focused works remain governed by
source coverage and distinctness rather than a fixed number.

## Acceptance

This continuation is complete only when:

- the lean skill refinement is synchronized;
- all twelve completed books are text-only, curated, published, and live
  verified on `ohmybeliefs.com`;
- *The Power Law* duplicate is documented as an exact reuse;
- all twenty-nine new books have independently completed the private authoring
  state using the refined recipe;
- each new book has an explicit curation-readiness and publication-rights state;
- no private source bytes or unpublished visual assets enter the tracked
  repository or public deployment.
