# ABOUTME: Full-scope remediation plan for excerpt integrity, semantic quote rendering, and production publication parity
# ABOUTME: Adds preventive authoring and release gates before repairing every affected deployed book

# Task 11: Quote Integrity and Publication Parity

> **For Codex:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this
> plan task-by-task. Use `test-driven-development` for every behavior change and
> `verification-before-completion` before each deployment claim.

**Status**: Planned  
**Created**: 2026-08-01  
**Updated**: 2026-08-01  
**Assigned**: Codex + Remy  
**Priority**: Critical  
**Dependencies**: Task 08 EPUB notes quality pipeline; the current per-book
source manifests and upload synchronization scripts  
**References**: [`.ai/tasks/08_epub-notes-quality-pipeline.md`,
`.agents/skills/setup-infinity-notes-project/SKILL.md`,
`packages/frontend/src/components/note-markdown.tsx`,
`packages/frontend/tailwind.config.cjs`, `scripts/book-rewrite/`,
`examples/*/book-build/source-manifest.json`]

---

## Goal

Repair every deployed book whose quotations, citations, or production inventory
are defective, and make recurrence a release-blocking failure rather than an
editorial surprise.

## Architecture

The repair has four mutually reinforcing layers:

1. A source-aware quote-integrity auditor checks final reader-facing Markdown,
   canonical evidence records, and source manifests. Mechanical failures block
   release; language-aware completeness risks require an explicit review ledger.
2. The frontend renders quotation text and citation metadata as distinct
   semantic elements rather than styling the entire block as one quotation.
3. A book-by-book editorial repair replaces orphaned fragments with the
   smallest self-contained source passage and separates citations from
   interpretation and internal provenance.
4. Publication parity compares the canonical local inventory and normalized
   bodies with the public Cloudflare API, including deletion of stale notes.

No global minimum quote length is a hard rule. Exactness is necessary but not
sufficient; completeness is a reader-facing editorial judgment. Mechanical
heuristics surface risks, while a checked-in ledger records justified exceptions.

## Audit baseline

The 2026-08-01 production audit covered all 14 catalog entries, 1,023 deployed
concept/thread notes, and 2,023 blockquotes. It found no UTF-8 replacement
characters or mojibake. The failures originate in excerpt selection, citation
composition, Markdown structure, rendering, and publication drift.

### Full production scope

| Classification | Book or edition | Evidence | Required disposition |
|---|---|---|---|
| Critical content repair | Sapiens | 211/244 quotes are at most 10 English words; all 244 attributions are longer than their quote; 233 repeat nearby editorial setup | Re-select all risky excerpts from original Markdown; shorten and separate citations |
| Critical content repair | Homo Deus | 164/196 quotes are at most 10 words; all 196 attributions are longer than their quote | Same full evidence pass as Sapiens |
| Critical content repair | Surfaces and Essences | 103/130 quotes are at most 10 words; many are labels rather than self-contained passages | Expand fragments from the original source and review every exception |
| High content repair | The Fabric of Reality | 78/150 quotes are at most 10 words; 80 attributions are longer than their quote | Expand fragmentary passages and simplify citations |
| High structural repair | Great Mental Models, Volume 3 | All 78 Volume 3 blockquotes omit adjacent attribution | Restore source citations and validate all four volumes by volume |
| Medium structural repair | The Age of Thinking, English | All 99 translated excerpts place source filename, locator, and Korean evidence inside the visual blockquote | Move provenance outside the quotation and use a concise visible citation |
| Medium editorial review | The Age of Thinking, Korean | Several excerpts are terminology labels rather than explanatory passages | Review flagged items with Korean-aware judgment; expand only incomplete evidence |
| Medium normalization | Nexus | 13 quotes embed `— Chapter` inline in the same paragraph | Normalize to the semantic quote/citation contract |
| Production reconciliation | Capital | Production has 154 concept/thread notes versus 40 canonical local notes; 114 are stale and all 40 shared bodies differ | Publish canonical tree, prune stale raw and derived objects, compare normalized bodies |
| Production reconciliation | Square and Tower | Production has 140 concept/thread notes versus 38 canonical local notes; 102 are stale and all 38 shared bodies differ | Publish canonical tree, prune stale raw and derived objects, compare normalized bodies |
| Catalog cleanup | Legacy `age-of-thinking` | Obsolete third entry remains beside the English and Korean editions | Retire the legacy catalog/R2 tree only after confirming homepage language grouping |
| Regression audit only | A World Appears | Median quote 33 words; no systemic defect | Run new gate; repair only specific warnings rejected by review |
| Regression audit only | Narrative and Numbers | Median quote 31 words; no systemic defect | Run new gate; repair only specific warnings rejected by review |
| Not applicable | Mastra Guidebook | No source-excerpt blockquotes | Require structural audit to pass with zero quote blocks |

The current local Sapiens example proves the data-flow boundary. The original
source contains the sentence “Such myths give Sapiens the unprecedented ability
to cooperate flexibly in large numbers,” while canonical section JSON stores
only “cooperate flexibly in large numbers.” The local note and public API then
faithfully reproduce the fragment. This is not EPUB, encoding, Markdown-parser,
or upload corruption.

## Non-negotiable content contract

### Reader-facing quotation

- It is an exact passage from the declared source, or is explicitly labeled as
  a translation.
- It carries enough syntax and context to stand on its own without the setup
  paragraph completing its grammar or changing its meaning.
- A term, title, heading, formula, or aphorism may be short when the short form
  itself is the evidence. The review ledger must state why it is sufficient.
- It does not contain internal filenames, hashes, byte offsets, source anchors,
  or editorial analysis.

### Reader-facing citation

- It identifies the source unit and a concise topic: for example,
  `— Chapter 2: The Tree of Knowledge, on shared myths and cooperation`.
- It does not repeat the setup paragraph or describe the editor's conclusion as
  if it were the author's words.
- It is represented separately from the quoted prose in the rendered DOM.

### Internal provenance

- Source file, exact local anchor, source index, excerpt hash, translation
  lineage, and reviewer decision remain in canonical build records or a
  provenance line outside the blockquote.
- Exact-source validation proves fidelity, not completeness. Passing it cannot
  waive the reader-facing review.

### Translation contract

Use one reader-facing translated quote and a concise citation. Put the original
language evidence and internal locator outside the visual quotation, for example:

```markdown
> Metaphor is the first tool of thought. *(English translation)*
>
> — Chapter 5, on metaphor as an originating tool of thought

Original-language evidence: “은유는 첫 번째 생각의 도구”
```

The source filename and exact locator stay in canonical provenance data or the
Source References section, not inside the blockquote.

## Release policy

### Hard failures

- Missing source file, missing excerpt, excerpt absent from source, or stale hash
- Missing reader-facing attribution for a source quotation
- Citation or provenance metadata parsed as quotation text
- Editorial interpretation embedded in the citation
- Malformed or ambiguous quote/citation Markdown
- Unreviewed quote-integrity warning
- Local/public path-set mismatch after deployment
- Local/public normalized-body or content-hash mismatch after deployment
- Derived search/previews/catalog counts inconsistent with canonical notes

### Reviewable warnings

- English quote has 10 words or fewer
- Attribution is longer than the quotation
- Quote lacks sentence-ending punctuation or begins mid-sentence
- Citation tail substantially duplicates preceding setup or argument text
- Quote is a heading, label, isolated noun phrase, or reused fragment
- Translation excerpt is materially shorter or broader than its original

Warnings do not automatically reject valid aphorisms, formulas, titles, or
non-English passages. Every warning must be resolved by expanding the passage,
correcting the structure, or recording a reasoned waiver in
`book-build/quote-review.json`.

---

## Implementation plan

### Phase 1: Pin the quote-integrity contract with failing tests

**Files:**

- Create: `scripts/book-rewrite/audit-quote-integrity.test.mjs`
- Create: `scripts/book-rewrite/fixtures/quote-integrity/`
- Create later in GREEN: `scripts/book-rewrite/audit-quote-integrity.mjs`

1. RED: add a fixture containing an exact five-word mid-sentence fragment and
   assert that it produces a completeness warning.
2. RED: add a Sapiens-shaped citation that repeats the setup and assert that it
   produces a duplication warning.
3. RED: add a missing attribution and assert a hard failure.
4. RED: add English translation metadata inside the blockquote and assert a
   hard structural failure.
5. RED: add Korean term, formula, title, and aphorism fixtures with ledger
   waivers and assert that they pass.
6. RED: add an unwaived warning and assert that release mode exits non-zero.
7. Run `node --test scripts/book-rewrite/audit-quote-integrity.test.mjs` and
   confirm failure because the auditor does not exist.

### Phase 2: Implement the reusable quote-integrity auditor

**Files:**

- Create: `scripts/book-rewrite/audit-quote-integrity.mjs`
- Modify: `package.json`
- Test: `scripts/book-rewrite/audit-quote-integrity.test.mjs`

1. Parse concept and thread Markdown recursively while preserving nested-list
   indentation.
2. Separate quote paragraphs, `—` attribution paragraphs, and provenance lines.
3. Emit stable issue identifiers derived from note path, line, and rule.
4. Load optional `book-build/quote-review.json`; reject unknown, stale, or
   unreasoned waivers.
5. When a source manifest and evidence record exist, verify source file,
   excerpt occurrence, local anchor, and stored hash.
6. Add `pnpm audit:quotes -- <book-dir>` and release-mode documentation.
7. GREEN: run the focused test, then `pnpm verify`.
8. Commit the auditor and fixtures independently from book content repairs.

### Phase 3: Render quotes and citations semantically

**Files:**

- Create: `packages/frontend/src/components/note-quote.tsx`
- Create: `packages/frontend/src/components/note-quote.test.tsx`
- Modify: `packages/frontend/src/components/note-markdown.tsx`
- Modify only if required: `packages/frontend/src/styles.css`
- Test: `packages/frontend/src/components/note-markdown.test.tsx`

1. RED: render a two-paragraph Markdown quote and assert that source prose is in
   `<blockquote>` while attribution is outside it in `<figcaption>` or an
   equivalent semantic citation element.
2. RED: assert that quotation marks enclose only source prose.
3. RED: cover nested quotes inside ordered thread steps.
4. RED: cover mobile styling and long citations without overflow.
5. GREEN: introduce `NoteQuote`; recognize a final paragraph beginning with an
   em dash as attribution without treating arbitrary paragraphs as citations.
6. Preserve ordinary Markdown blockquotes that are not source quotations.
7. Run `pnpm --filter @infinity-notes/frontend test` and `pnpm verify`.

### Phase 4: Repair Sapiens

**Files:**

- Modify: `examples/sapiens/book-build/sections/*.json`
- Regenerate: `examples/sapiens/notes/concepts/*.md`
- Regenerate: `examples/sapiens/notes/threads/*.md`
- Create: `examples/sapiens/book-build/quote-review.json`
- Extend: `examples/sapiens/book-build/audit-locators.mjs`

1. Generate the warning inventory and group duplicate excerpt selections so a
   source passage is repaired consistently everywhere it appears.
2. Re-open the original Markdown for every flagged excerpt; select the smallest
   self-contained sentence or passage that supports the note's claim.
3. Replace generated `chapter_ref` commentary with concise citation topics.
4. Keep editorial interpretation in setup/body prose only.
5. Regenerate notes and run source, graph, quote, duplication, and depth audits.
6. Manually review every remaining waiver; zero inherited blanket waivers.

### Phase 5: Repair Homo Deus

Repeat Phase 4 against:

- `examples/homo-deus/book-build/sections/*.json`
- `examples/homo-deus/notes/{concepts,threads}/*.md`
- `examples/homo-deus/book-build/refresh-evidence.mjs`
- New `examples/homo-deus/book-build/quote-review.json`

Acceptance: all 196 evidence records are source-valid; no citation contains
editorial interpretation; every completeness warning is resolved or reviewed.

### Phase 6: Repair Surfaces and Essences and The Fabric of Reality

Work in separate commits and run independent gates.

**Surfaces and Essences:**

- `examples/surfaces-and-essences/book-build/sections/*.json`
- `examples/surfaces-and-essences/notes/{concepts,threads}/*.md`
- New `examples/surfaces-and-essences/book-build/quote-review.json`

**The Fabric of Reality:**

- `examples/fabric-of-reality/book-build/sections/*.json`
- `examples/fabric-of-reality/notes/{concepts,threads}/*.md`
- New `examples/fabric-of-reality/book-build/quote-review.json`

For both books, headings and isolated terminology must not masquerade as
explanatory quotations unless the ledger establishes that the term itself is
the evidence.

### Phase 7: Targeted structural normalization

1. Great Mental Models Volume 3: add visible source attribution to all 78
   blockquotes using `book-build/vol3/source-evidence.json` and
   `provenance-ledger.md`; then audit all four volumes separately.
2. Age of Thinking English: move original-language evidence and filenames
   outside all 99 blockquotes; keep translation labels and concise citations.
3. Age of Thinking Korean: manually review short terminology evidence with a
   Korean-aware ledger; do not apply English token thresholds mechanically.
4. Nexus: normalize the 13 inline `"quote" — Chapter` blocks to the common
   quote/citation contract.
5. Run full graph, bilingual parity, quote-integrity, and frontend-render tests.

### Phase 8: Regression-audit currently healthy books

Run the new auditor against A World Appears, Capital, Narrative and Numbers,
Nexus, Square and Tower, all Great Mental Models volumes, and both Age of
Thinking editions. Inspect every warning rather than bulk-waiving by book.
Mastra Guidebook must pass cleanly with zero source-excerpt blocks.

### Phase 9: Add production-parity verification

**Files:**

- Create: `scripts/book-rewrite/audit-production-parity.mjs`
- Create: `scripts/book-rewrite/audit-production-parity.test.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Update affected per-book upload tests where they wrap the shared publisher

1. RED: fixture where local has 40 paths and production has 150; assert 110
   stale paths are reported.
2. RED: fixture with equal paths but different normalized Markdown bodies;
   assert a content mismatch.
3. GREEN: compare local publishable path set with public previews.
4. Fetch every shared hydrated note, normalize frontmatter/body boundaries,
   and compare deterministic hashes.
5. Confirm removed raw notes and derived notes are absent after rebuild.
6. Confirm preview, search-index, catalog, and canonical inventory counts agree.
7. Make post-deployment parity a mandatory final publisher phase; a mismatch
   must return non-zero and preserve retry state.

### Phase 10: Reconcile Capital, Square and Tower, and legacy Age of Thinking

1. Dry-run Capital publication and verify the plan identifies exactly the
   remote-only raw and derived objects expected from the current API inventory.
2. Apply, rebuild, prune, and run normalized path/body parity. Expected
   canonical concept/thread count: 40.
3. Repeat for Square and Tower. Expected canonical concept/thread count: 38.
4. Confirm no legitimate source-owned note is in the deletion set before apply.
5. Verify the homepage, search, direct note routes, backlinks, and chat after
   pruning.
6. Confirm the English/Korean Age of Thinking grouping is healthy, then retire
   the obsolete `age-of-thinking` R2/catalog entry through an explicit,
   recoverable deletion procedure.

### Phase 11: Update reusable authoring guidance

**Files:**

- Modify: `.agents/skills/setup-infinity-notes-project/SKILL.md`
- Test through pressure scenarios before and after the edit

The skill must encode the non-negotiable content contract, language-aware
review policy, semantic Markdown format, quote-integrity command, and exact
post-deployment parity evidence. It must explicitly reject the rationalizations
“the excerpt is exact,” “the validator passed,” “the homepage loads,” and
“shorter is safer.” Mechanical rules belong in the auditor; the skill retains
the editorial judgments and release workflow.

### Phase 12: Final verification and deployment

1. Run every book's existing validation suite.
2. Run `pnpm audit:quotes -- <book-dir>` for every canonical production book.
3. Run `pnpm verify`.
4. Deploy frontend semantic rendering and verify desktop/mobile quote examples.
5. Publish repaired books in small recoverable batches; run production parity
   after every book, not only after the whole batch.
6. Re-fetch the full production catalog and all concept/thread notes; confirm
   zero hard failures and zero unreviewed warnings.
7. Record Cloudflare version IDs, book inventory counts, and representative
   public URLs in this document before changing status to Completed.

---

## Acceptance criteria

- [ ] Source quotations are exact and self-contained, or explicitly reviewed
      as a legitimate short term, title, formula, or aphorism.
- [ ] Citation, editorial interpretation, translation provenance, and internal
      source locator are separate data with separate presentation.
- [ ] The closing quotation mark never visually encloses citation metadata.
- [ ] Every production book passes the shared quote-integrity release gate.
- [ ] Sapiens, Homo Deus, Surfaces and Essences, and The Fabric of Reality have
      complete book-wide evidence reviews rather than sampled fixes.
- [ ] Great Mental Models Volume 3 has zero unattributed source blockquotes.
- [ ] Both Age of Thinking editions satisfy the translation contract.
- [ ] Nexus has no inline quote/citation conflation.
- [ ] Capital and Square and Tower public path sets and normalized bodies match
      their canonical local trees exactly.
- [ ] The legacy Age of Thinking catalog/R2 entry is retired without affecting
      the English/Korean editions.
- [ ] No mojibake, replacement characters, malformed Markdown, unresolved
      links, or source-provenance failures remain.
- [ ] Post-deployment verification proves paths, bodies, derived indexes,
      homepage behavior, and chat—not merely a successful upload command.

## Skill pressure-test record

Baseline scenarios were run before updating the project-local skill:

- Quote-fragment scenario: the agent rejected publication but did not require
  semantic DOM/render verification or a checked-in warning ledger.
- Translation scenario: the agent explicitly required the English translation,
  Korean original, filename, and locator to remain inside one blockquote. This
  reproduces the visual/semantic defect and is the primary RED failure.
- Deployment scenario: the agent required exact path and body parity, showing
  that this behavior should be preserved and made explicit in the skill.

The updated skill must be re-tested with the same scenarios. GREEN requires all
three answers to enforce semantic separation, source-aware editorial review,
and exact public parity without relying on a successful build or homepage load.

