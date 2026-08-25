---
name: audit-infinity-notes-book
description: Use when auditing, repairing, quality-checking, or remediating a book — the blocking quality contract, release gates, decoder realization test, graph integrity, and remediation states.
---

# Auditing an Infinity Notes Book

## Observation versus acceptance

- A validator result is an **observation**; advancement is a separate
  **acceptance** decision that requires current evidence and an explicit
  authority. Observing a passing gate never equals accepting it.
- Advisory findings (warnings, suggestions) never block release; blocking
  findings do. Record which class each finding belongs to.
- Legitimate remediation edits the artifact and re-runs the gate.
  Fabricating or editing evidence records (approvals, acceptance,
  audits) to make a gate pass is never remediation.
- Human architecture review and independent-agent semantic verification require provenance-bound evidence;
  a schema-valid record with matching hashes alone admits nothing.

## Mandatory references

Before approving a graph, remediating an existing book, or describing a book as quality-ready, you MUST read this reference completely:

1. `references/book-quality-contract.md` — the normative blocking contract: 25 canonical blocking requirements (BOOK-INTAKE-01 through BOOK-ROLLING-01), 5 canonical staged-intake pressure decisions, adaptive intellectual depth bands, thread distinctness test (6 criteria), editorial specificity review, decoder realization test, concept quality, argument hierarchy/graph integrity (exactly one root), textual evidence/quotation rules, visual evidence rules, Welcome/About quality, deterministic validation requirements, and the "Red flags: stop and repair" list of 15 rationalizations that indicate a skipped gate.

This is a blocking prerequisite. Its requirements supersede abbreviated examples and checklists in this file.

## Related skills

Book work follows a gated sequence: `setup-infinity-notes-project` → `author-infinity-notes-book` → **audit** (this skill) → `publish-infinity-notes-book`. The audit skill must pass before publishing. The `author-infinity-notes-book` skill's `references/note-decoder-contract.md` defines the per-note quality rubric used by this audit.

## KaTeX integrity — blocking

Treat `math-in-code-span` and `latex-in-code-span` as release-blocking content
errors. Run the canonical generator/validators against the final canonical
inputs; do not accept an edited generated note as evidence of repair. For each
math-bearing book, inspect rendered KaTeX in a full note, a preview or backlink,
the concept dictionary, and a wiki-link alias where one exists. The audit fails
if any formula is literal code, raw LaTeX, a KaTeX error, a broken link, or a
truncated delimiter sequence.

## Failure modes

Common failure modes that must be caught during audit:

- **Skipped source freeze** — notes drafted before the source is frozen and verified
- **Broken graph** — thread hierarchy has zero or multiple roots, or parent links are broken
- **Missing decoder roles** — concept/thread notes lack the required `decoder_role` or `concept_id`/`claim_id`
- **Depth floor violations** — notes fall below the elastic depth floor for their decoder role
- **Source-grounding failures** — quotations are inexact, lack citations, or editorial interpretation bleeds into citations
- **Duplicate note names** — two notes resolve to the same flat name despite different paths
- **Orphan notes** — notes unreachable from Welcome through any link chain
- **Non-deterministic generation** — hand-edited generated notes that would not reproduce byte-identically
- **Trapped mathematics** — `$…$` or raw LaTeX inside inline code, which bypasses KaTeX and may hide graph links
- **Privacy leaks** — owner/reviewer/signer identities appear in public Markdown, metadata, or assets

## Remediation states

When auditing existing books, identify the current remediation state (from `references/book-publication-runbook.md`):

| State | Meaning |
|---|---|
| `legacy-private-remediation` | Private content needs repair before any release work |
| `legacy-live-unverified` | Live but parity/quality not yet proven against the current contract |
| `legacy-release-ready` | Ready for rolling publication but not yet re-released |
| `legacy-live-verified` | Re-released and verified against the current contract |

## Audit checklist

- [ ] All 25 blocking requirements from `references/book-quality-contract.md` are met
- [ ] Thread hierarchy has exactly one root
- [ ] All concept notes have `concept_id` and `decoder_role` frontmatter
- [ ] All thread notes have `claim_id` and `decoder_role` frontmatter
- [ ] Every note meets the elastic depth floor for its decoder role
- [ ] All source quotations pass the quote-integrity release gate
- [ ] No duplicate note names across the `notes/` tree
- [ ] No orphan notes — all reachable from Welcome
- [ ] Generated notes are deterministic (would reproduce byte-identically)
- [ ] No privacy leaks in public Markdown, metadata, or assets
- [ ] Canonical JSON records drive generated Markdown (no hand-edited generated notes)
- [ ] `node scripts/booklib/validate-ledgers.mjs --book examples/<book-id>` passes
- [ ] No `math-in-code-span` or `latex-in-code-span` validation errors remain
- [ ] Rendered KaTeX, preview/backlink snippets, dictionary snippets, and math-bearing wiki-link aliases have been inspected
- [ ] No red-flag rationalizations from the quality contract are present
