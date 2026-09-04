<!-- ABOUTME: I359 G1 — reconcile validate-notes and validate-bilingual onto one canonical required-heading contract. -->
<!-- ABOUTME: Small carved-out bug from the I357 docs audit; a shared definition plus a drift guard. -->

# I359 target architecture: note-validator heading reconciliation

**Status**: G1 for I359 (surfaced by the I357 docs audit, 2026-09-02). Owner reviews as both.

## Problem

Two validators run over the same note trees and required mutually exclusive section headings for concept and thread notes:

- `scripts/book-rewrite/validate-notes.mjs` (the publication gate, wired into `render-notes.mjs` and `link-check.mjs`) requires the canonical set — concept: `Examples in the Book` / `Boundaries and Common Confusions` / `Why the Book Needs It` / `Source References`; thread: `How the Argument Works` / `Evidence and Cases` / `Limits and Counterpressure` / `What Follows` / `Connections` / `Source References` (with Korean equivalents).
- `scripts/book-rewrite/validate-bilingual.mjs` required an older set — concept: `Key Examples` / `Why It Matters` / `Source References`; thread: `The Argument` / `Source References`.

A note that satisfies the gate could not satisfy the bilingual parity check. `validate-bilingual` has no caller in the pipeline (only its own test), so the contradiction was latent, not blocking — a stale heading vocabulary rather than a live gate conflict.

## Decision

`validate-notes` governs publication and is **canonical** (the issue's presumptive winner). `validate-bilingual` is a parity checker; it legitimately compares only a subset of headings for EN↔KO structural equivalence, but that subset must use the canonical names.

## Design

- `validate-notes.mjs` exports `requiredHeadings(language, type)` — the one contract.
- `validate-bilingual.mjs` checks a **documented parity subset** whose names are canonical (concept: `Examples in the Book`, `Why the Book Needs It`, `Source References`; thread: `How the Argument Works`, `Source References`), and its semantic-coverage map and argument-section regex use the canonical names.
- A **load-time guard** asserts every parity-subset heading is a member of `requiredHeadings` for its language and type, and a test asserts the same, so the two validators can never require different names again. Because the subset is a subset of the canonical set, any note that passes `validate-notes`' heading requirement necessarily satisfies `validate-bilingual`'s.

## Migration (out of scope for this issue)

The existing bilingual books `age-of-thinking-en/ko` use the **old** headings (`Key Examples`, `The Argument`, `핵심 사례` …). They therefore already fail the canonical gate and are frozen (part of the 60). Migrating their headings to the canonical contract is legacy-recovery work owned by **I351**, not this reconciliation; I359 changes no book content.

## Success criteria

Both validators derive their required headings from one shared definition (or the difference is documented in code) — met by the export + guard; a note built with the canonical headings satisfies both validators' heading checks; no existing published book loses content or fails its canonical gate as a result (I359 touches no book and does not change `validate-notes`).
