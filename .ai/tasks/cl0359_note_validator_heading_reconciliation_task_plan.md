<!-- ABOUTME: I359 G2 — RED/GREEN task to reconcile the two note validators onto one canonical heading contract. -->
<!-- ABOUTME: Single-task fix with an execution record; design in analyses/cl0359_..._target_architecture.md. -->

# I359 task plan: note-validator heading reconciliation

**Status**: G1–G3 done 2026-09-04, owner-reviewed as both. Design: `cl0359_note_validator_heading_reconciliation_target_architecture.md`.

## Task — one canonical heading contract, guarded

- Files: `scripts/book-rewrite/validate-notes.mjs` (export), `validate-bilingual.mjs`, `validate-bilingual.test.mjs`.
- **RED**: point the bilingual test fixtures at the canonical headings; the suite fails (8 tests), because `validate-bilingual` still requires the old `Key Examples` / `The Argument` set.
- **GREEN**: export `requiredHeadings(language, type)` from `validate-notes`; replace `validate-bilingual`'s heading source with a canonical parity subset (`PARITY_HEADINGS`); move the semantic-coverage map and the argument-section regex to canonical names; add a load-time guard and a test that the subset is always a member of the canonical set.
- **Verify**: `pnpm test:book-rewrite`; `validate-bilingual` 25/25, `validate-notes` 46/46; `pnpm verify` green.

## Execution record

| Step | Commit | Note |
| --- | --- | --- |
| RED→GREEN | d405071 | canonical `requiredHeadings` shared; `validate-bilingual` verifies a guarded canonical subset; agreement enforced at load and in a test. `validate-bilingual` 25/25, `validate-notes` 46/46. |

Migration follow-up (I351, not this issue): `age-of-thinking-en/ko` use the old headings and need migration to the canonical contract to publish.
