# Decoder Note Depth Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make source-grounded decoder records mandatory and generate concept and thread notes that explain mechanisms, evidence, limits, and consequences at a source-responsive depth.

**Architecture:** Enrich canonical `sections/*.json` records with stable identities, decoder roles, typed reasoning, boundaries, anchors, qualifications, consequences, and link roles. Validate those records before deterministic rendering, validate their reader-facing realization afterward, and teach the same rubric through a dedicated Infinity Notes skill reference. Existing deployed objects remain untouched; an affected book must satisfy the new contract before its next render or release.

**Tech Stack:** Node.js ESM, `node:test`, JSON Schema, deterministic Markdown generation, Markdown/source validators, local skill Markdown.

---

### Task 1: Preserve and characterize the existing authoring baseline

**Files:**
- Test: `scripts/book-rewrite/gen-book.test.mjs`
- Test: `scripts/book-rewrite/validate-sections.test.mjs`
- Test: `scripts/book-rewrite/validate-notes.test.mjs`
- Test: `scripts/booklib/render-notes.test.mjs`
- Test: `scripts/booklib/validate-ledgers.test.mjs`

**Step 1: Run the focused baseline**

Run:

```bash
node --test \
  scripts/book-rewrite/gen-book.test.mjs \
  scripts/book-rewrite/validate-notes.test.mjs \
  scripts/book-rewrite/validate-sections.test.mjs \
  scripts/booklib/render-notes.test.mjs \
  scripts/booklib/validate-ledgers.test.mjs
```

Expected: PASS with the existing paraphrase-only evidence, canonical source
order, derived render-config, and line-locator changes intact.

**Step 2: Record the baseline result**

Retain the command and exact pass count in the implementation handoff. Do not
stage or rewrite unrelated book artifacts or the existing Mill planning files.

### Task 2: Add RED tests for decoder section records

**Files:**
- Modify: `scripts/book-rewrite/validate-sections.test.mjs`
- Modify: `scripts/book-rewrite/section-schema.json`
- Modify: `scripts/book-rewrite/validate-sections.mjs`

**Step 1: Expand the rich fixture to express the wished-for contract**

Add stable identities and decoder fields to the fixture:

```js
const concept = {
  concept_id: "concept-map-territory",
  decoder_role: "central",
  name: "Map and Territory",
  definition: "A map is a selective representation of a more detailed territory.",
  operation: "Selection makes reasoning tractable while creating predictable omissions.",
  boundaries: [{
    neighbor: "Model Error",
    positive_distinction: "Map and Territory names the representational relation.",
    negative_distinction: "Model Error is a failure within that relation, not the relation itself.",
  }],
  key_examples: [sourceBackedExample],
  book_role: "The distinction explains why [[Models Must Remain Correctable]] follows from [[Evidence]].",
  source_chapters: [1],
};
```

Use a thread fixture with `claim_id`, `decoder_role`, `question`, typed
`reasoning_moves`, `concrete_anchors`, `qualification`, `consequence`, and
`link_roles`.

**Step 2: Write table-driven rejection tests**

Add one mutation per missing decoder function:

```js
for (const [label, mutate, pattern] of [
  ["concept identity", s => delete s.concepts[0].concept_id, /concept_id/],
  ["concept operation", s => delete s.concepts[0].operation, /operation/],
  ["concept boundary", s => s.concepts[0].boundaries = [], /boundar/],
  ["thread identity", s => delete s.threads[0].claim_id, /claim_id/],
  ["thread anchor", s => s.threads[0].concrete_anchors = [], /anchor/],
  ["thread qualification", s => delete s.threads[0].qualification, /qualification/],
  ["thread consequence", s => delete s.threads[0].consequence, /consequence/],
]) {
  // write mutation, run validator, assert failure and diagnostic
}
```

Add role tests proving root requires four moves and two anchors, major three and
one, supporting two and one, and leaf two and one. Add graph-position inputs so
a root cannot declare `leaf`.

**Step 3: Run the tests to verify RED**

Run:

```bash
node --test scripts/book-rewrite/validate-sections.test.mjs
```

Expected: FAIL because current schema and validator accept missing decoder
functions and do not understand decoder roles.

### Task 3: Enforce the canonical decoder schema

**Files:**
- Modify: `scripts/book-rewrite/section-schema.json`
- Modify: `scripts/book-rewrite/validate-sections.mjs`
- Modify: `scripts/book-rewrite/validate-sections.test.mjs`

**Step 1: Add closed schema definitions**

Define:

- `decoderRoleThread`: `root | major | supporting | leaf`
- `decoderRoleConcept`: `central | supporting`
- `reasoningMoveKind`: `premise | mechanism | evidence | inference | objection | reply | implication`
- `boundary`: neighbor plus positive and negative distinction
- `anchor`: label, explanation, optional public quote, citation, and private evidence
- `linkRole`: target plus `prerequisite | evidence | elaboration | qualification | counterpoint | application`
- `decoderException`: function, inherited-from target, and source-specific rationale

Require stable IDs and all role-required fields. Preserve explicitly empty
public quotations while requiring private evidence identity.

**Step 2: Add semantic validation helpers**

Implement a role-to-shape helper and validate stable ID uniqueness, meaningful
distinctions, typed move counts, anchor evidence, role-aware exceptions, link
roles, and source-backed examples. Reject generic placeholders using the
existing boilerplate discipline rather than a universal word threshold.

**Step 3: Verify GREEN**

Run:

```bash
node --test scripts/book-rewrite/validate-sections.test.mjs
```

Expected: PASS.

**Step 4: Commit schema and validator together**

```bash
git add scripts/book-rewrite/section-schema.json \
  scripts/book-rewrite/validate-sections.mjs \
  scripts/book-rewrite/validate-sections.test.mjs
git commit -m "[feat:decoder] enforce source-grounded decoder records"
```

### Task 4: Render complete decoder notes

**Files:**
- Modify: `scripts/book-rewrite/gen-book.test.mjs`
- Modify: `scripts/book-rewrite/gen-book.mjs`

**Step 1: Add RED rendering assertions**

For threads, assert the generated note includes the question and claim, each
typed reasoning move, evidence/cases, limits/counterpressure, consequences,
role-explained links, and source references.

For concepts, assert it includes definition and operation, examples,
boundaries/common confusions, book role, optional failure modes, and source
references. Assert empty public quotes render no blockquote while explanation
and source reference remain.

**Step 2: Run to verify RED**

```bash
node --test scripts/book-rewrite/gen-book.test.mjs
```

Expected: FAIL because current rendering omits decoder sections.

**Step 3: Implement deterministic rendering**

Render canonical fields without generating new prose. Keep source citations
deduplicated and KaTeX untouched. Render link roles in explanatory prose or
labeled entries; a bare child list is never evidence or reasoning.

**Step 4: Verify GREEN and commit**

```bash
node --test scripts/book-rewrite/gen-book.test.mjs
git add scripts/book-rewrite/gen-book.mjs scripts/book-rewrite/gen-book.test.mjs
git commit -m "[feat:decoder] render complete concept and thread decoders"
```

### Task 5: Validate realized Markdown depth

**Files:**
- Modify: `scripts/book-rewrite/validate-notes.test.mjs`
- Modify: `scripts/book-rewrite/validate-notes.mjs`
- Modify: `scripts/booklib/render-notes.test.mjs`
- Modify: `scripts/booklib/render-notes.mjs` only if pipeline wiring is missing

**Step 1: Add RED tests for shallow but structurally valid notes**

Create a fixture with a strong Welcome, a thread containing only a claim and
links, and a concept containing only a definition and backlinks. Assert
decoder-specific errors for missing/empty decoder sections and transit pages.
Also prove differently sized valid root, leaf, central, and supporting notes
pass without a universal word minimum.

**Step 2: Run to verify RED**

```bash
node --test scripts/book-rewrite/validate-notes.test.mjs scripts/booklib/render-notes.test.mjs
```

Expected: FAIL because note validation currently checks headings but not
decoder realization.

**Step 3: Implement mechanically decidable checks**

Require non-empty decoder sections, prose beyond link lists, at least one
source-specific anchor section, and role metadata consistent with the generated
record. Keep semantic `1` versus `2` scoring in bounded acceptance rather than
pretending a regex can judge explanatory quality.

**Step 4: Verify GREEN and commit**

```bash
node --test scripts/book-rewrite/validate-notes.test.mjs scripts/booklib/render-notes.test.mjs
git add scripts/book-rewrite/validate-notes.mjs \
  scripts/book-rewrite/validate-notes.test.mjs \
  scripts/booklib/render-notes.mjs \
  scripts/booklib/render-notes.test.mjs
git commit -m "[feat:decoder] block shallow generated note bodies"
```

### Task 6: Bind decoder evidence to release readiness

**Files:**
- Modify: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `scripts/booklib/validate-ledgers.mjs`

**Step 1: Add RED release-gate tests**

In a complete release fixture, assert failure when sections are absent, an
accepted claim or concept lacks exactly one decoder record, source bindings
disagree with ledgers, or the validation report omits decoder acceptance hashes
and dispositions. Default mapping validation remains read-only; `--release`
requires final decoder evidence.

**Step 2: Run to verify RED**

```bash
node --test scripts/booklib/validate-ledgers.test.mjs
```

Expected: FAIL because release validation does not reconcile decoder records.

**Step 3: Implement release reconciliation**

Read canonical section JSON deterministically, bind stable IDs to the ledgers,
compare source units, and require a private decoder-acceptance record in the
final validation report. Never publish reviewer identities or rubric records.

**Step 4: Verify GREEN and commit**

```bash
node --test scripts/booklib/validate-ledgers.test.mjs
git add scripts/booklib/validate-ledgers.mjs scripts/booklib/validate-ledgers.test.mjs
git commit -m "[feat:decoder] bind decoder records to release approval"
```

### Task 7: Teach the exact decoder rubric through the skill

**Files:**
- Create: `.claude/skills/setup-infinity-notes-project/references/note-decoder-contract.md`
- Modify: `.claude/skills/setup-infinity-notes-project/SKILL.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md`

**Step 1: Record the RED baseline**

Use the deployed Bayesian/Frequentist artifact as the concrete failing skill
scenario: strong Welcome, shallow thread median, absent canonical sections, and
structural validation marked passed. Record the behavior, not a narrative about
a particular agent.

**Step 2: Add the focused reference**

Write a concise, imperative contract covering decoder roles, thread and concept
rubrics, 0/1/2 bounded acceptance scoring, Welcome-to-decoder testing, one draft
plus one focused repair, model allocation, anti-rationalization rules, and one
source-grounded example. Add a table of contents because it exceeds 100 lines.

**Step 3: Route and align the skill**

Add `note-decoder-contract.md` to mandatory book-work routing. Add a canonical
blocking ID for decoder realization, require acceptance evidence in validation,
and sample root/major/deep/concept notes in live verification without reopening
a whole-book polish cycle.

**Step 4: Validate and commit**

Run the available skill validator, scan for contradictory guidance, and commit:

```bash
git add .claude/skills/setup-infinity-notes-project
git commit -m "[doc:decoder] teach elastic note decompression"
```

### Task 8: Full verification and active-skill synchronization

**Files:**
- Update only after verification: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/`

**Step 1: Run all focused authoring tests**

```bash
node --test \
  scripts/book-rewrite/gen-book.test.mjs \
  scripts/book-rewrite/validate-notes.test.mjs \
  scripts/book-rewrite/validate-sections.test.mjs \
  scripts/booklib/render-notes.test.mjs \
  scripts/booklib/validate-ledgers.test.mjs
```

Expected: PASS with zero failures.

**Step 2: Run repository verification**

Inspect `package.json` for the current verification command, then run the
focused package suite and the full test/build command appropriate to the
changed files. Record unrelated pre-existing failures separately.

**Step 3: Review diffs and regenerate twice**

Run `git diff --check`, review every changed file, and generate the rich fixture
twice to prove byte-identical output.

**Step 4: Synchronize the active project skill**

Apply the exact verified tracked-skill changes to the active `.agents` copy and
compare the files in scope. Do not copy unrelated `.claude` content.

**Step 5: Final status**

Report commits, tests, preserved pre-existing files, and that no book or
Cloudflare production state changed in this feature.
