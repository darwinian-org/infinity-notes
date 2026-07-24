# Book Detail Parity Complete Rewrite Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task. Use `author-notes` for content structure, `test-driven-development` for tooling changes, and `verification-before-completion` at every book gate.

**Goal:** Completely rewrite seven under-detailed Infinity Notes books from their verified original Markdown corpora and make the process reproducible, source-traceable, and enforceable.

**Architecture:** A repository-local Node.js pipeline first inventories and hashes each source corpus, validates source-grounded section JSON, generates Markdown, and audits the finished note graph. Each book then repeats a full mapping read and synthesis pass from the original Markdown; existing notes are comparison material only. Book-derived examples remain ignored local data, while reusable tooling and plans are committed to `infinity-notes`.

**Tech Stack:** Node.js ESM, `node:test`, JSON Schema, Markdown, Infinity Notes `[[wikilinks]]`, and the existing `infinity-notes-skills/skills/author-notes` implementation as read-only design reference.

---

## Repository and Safety Rules

- Main repository: `/Users/pureicis/dev/infinity-notes`
- Design: `/Users/pureicis/dev/infinity-notes/docs/plans/2026-07-24-book-detail-parity-complete-rewrite-design.md`
- Book outputs under `/Users/pureicis/dev/infinity-notes/examples/*` are intentionally ignored by the main repository. Do not force-add private or book-derived content.
- Put reusable tooling and tests under `scripts/book-rewrite/` in `infinity-notes`.
- Treat `/Users/pureicis/dev/infinity-notes-skills/skills/author-notes/` as read-only reference material.
- Commit reusable tooling, tests, plans, and sanitized documentation only in `infinity-notes`.
- Before regenerating a book, create a recoverable local backup of its current `notes/` and `book-build/` directories outside the book directory.
- Never publish `notes/source/` or external raw corpora through the book uploader.
- Existing generator summaries, concept arrays, and thread arrays are not evidence. Only the original Markdown corpus is evidence.

## Global Acceptance Contract

Every rewritten book must satisfy all of these:

1. A fresh `book-build/source-manifest.json` matches the current source corpus.
2. Every substantive source file appears in `book-build/chapter-map.md`.
3. Every concept and thread is supported by one or more source locators.
4. Every quotation matches the normalized source text.
5. Every concept has synthesis, named examples, implications, inline links, and descriptive source references.
6. Every thread reconstructs an argument rather than listing topics.
7. All links resolve, all parents exist, and the thread graph is acyclic.
8. Welcome/About counts and names match the generated filesystem.
9. No known legacy boilerplate remains.
10. The editorial review checklist is signed off in `book-build/validation-report.md`.

---

### Task 1: Add deterministic source-manifest generation

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Files:**
- Create: `scripts/book-rewrite/source-manifest.mjs`
- Create: `scripts/book-rewrite/source-manifest.test.mjs`
- Create: `docs/book-rewrite-authoring.md`
- Modify: `package.json`

**Step 1: Write failing tests**

Cover:

- stable ordering by relative path;
- SHA-256 per file;
- aggregate corpus SHA-256;
- byte and word counts;
- empty-file rejection;
- duplicate logical chapter-index rejection;
- include/exclude glob behavior;
- extracted YAML `chapter_index` and title when present;
- non-zero exit when no files match.

Use temporary fixtures created through `mkdtempSync` in the test.

**Step 2: Run the focused tests**

Run:

```bash
cd /Users/pureicis/dev/infinity-notes
node --test scripts/book-rewrite/source-manifest.test.mjs
```

Expected: FAIL because `source-manifest.mjs` does not exist.

**Step 3: Implement the manifest CLI**

CLI:

```bash
node scripts/book-rewrite/source-manifest.mjs \
  --root /absolute/source/root \
  --include 'epub_prefix_*.md' \
  --output /absolute/book/book-build/source-manifest.json
```

Output schema:

```json
{
  "schema_version": 1,
  "generated_at": "ISO-8601",
  "source_root": "/absolute/path",
  "include": "pattern",
  "corpus_sha256": "hex",
  "file_count": 1,
  "word_count": 100,
  "files": [{
    "path": "file.md",
    "bytes": 123,
    "words": 25,
    "sha256": "hex",
    "chapter_index": 1,
    "title": "Chapter title",
    "classification": "unclassified"
  }]
}
```

Use `createHash("sha256")`, `readFileSync`, `readdirSync`, and deterministic
path sorting. Do not add dependencies.

**Step 4: Document the source-manifest gate**

In `docs/book-rewrite-authoring.md`, make manifest generation the first action
before the chapter map. State that a changed corpus hash invalidates the
chapter map, inventories, section JSON, and generated notes.

Add root scripts:

```json
{
  "test:book-rewrite": "node --test scripts/book-rewrite/*.test.mjs"
}
```

**Step 5: Verify**

Run:

```bash
node --test scripts/book-rewrite/source-manifest.test.mjs
node --test scripts/book-rewrite/*.test.mjs
```

Expected: all tests pass.

**Step 6: Commit**

```bash
git add package.json docs/book-rewrite-authoring.md \
  scripts/book-rewrite/source-manifest.mjs \
  scripts/book-rewrite/source-manifest.test.mjs
git commit -m "feat(book-rewrite): add source corpus manifests"
```

---

### Task 2: Add source evidence and quote verification

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Files:**
- Create: `scripts/book-rewrite/section-schema.json`
- Create: `scripts/book-rewrite/validate-sections.mjs`
- Create: `scripts/book-rewrite/validate-sections.test.mjs`
- Modify: `docs/book-rewrite-authoring.md`

**Step 1: Extend the schema tests**

Require every example and thread point to carry:

```json
{
  "source": {
    "file": "epub_...md",
    "chapter_index": 8,
    "section": "Local heading",
    "quote": "Exact short source excerpt",
    "quote_sha256": "normalized-quote hash"
  }
}
```

Test rejection of:

- unknown source file;
- chapter mismatch;
- empty section locator;
- quote absent from normalized source;
- hash mismatch;
- synthesized prose placed in `quote`;
- source file not present in `source-manifest.json`.

**Step 2: Run the focused test and confirm failure**

```bash
node --test scripts/book-rewrite/validate-sections.test.mjs
```

Expected: new evidence tests fail.

**Step 3: Implement source-aware validation**

Add CLI options:

```bash
node scripts/book-rewrite/validate-sections.mjs \
  --manifest /absolute/book/book-build/source-manifest.json \
  --dir /absolute/book/book-build/sections
```

Normalize quote comparison by converting CRLF to LF and collapsing runs of
Unicode whitespace. Do not lowercase or strip punctuation. Report the section
file, note name, source filename, and locator for every failure.

**Step 4: Update authoring guidance**

Document that:

- quotes are short, exact, and attributed;
- paraphrase belongs in synthesis/setup/text, never in `quote`;
- translated quotes must be labeled and retain the original-language locator;
- absence of a useful quote is acceptable for a thread step, but never invent
  one.

**Step 5: Verify and commit**

```bash
node --test scripts/book-rewrite/*.test.mjs
git add docs/book-rewrite-authoring.md \
  scripts/book-rewrite/section-schema.json \
  scripts/book-rewrite/validate-sections.mjs \
  scripts/book-rewrite/validate-sections.test.mjs
git commit -m "feat(book-rewrite): verify note evidence against source"
```

---

### Task 3: Fix rich generation and prohibit skeletal root threads

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Files:**
- Create: `scripts/book-rewrite/gen-book.mjs`
- Create: `scripts/book-rewrite/gen-book.test.mjs`
- Reference only: `/Users/pureicis/dev/infinity-notes-skills/skills/author-notes/scripts/gen-book.mjs`

**Step 1: Add failing regression tests**

Tests must prove:

- root and part threads reject legacy string points;
- generated root threads use the same rich point structure as section threads;
- concept and thread Source References preserve the descriptive `, on ...`
  portion;
- source descriptions are merged when multiple examples use one chapter;
- generator failure is atomic and does not delete the previous notes tree;
- `Welcome.md` and `About.md` are generated only from validated context.

**Step 2: Run focused tests**

```bash
node --test \
  scripts/book-rewrite/gen-book.test.mjs
```

Expected: regression tests fail against the current fallback behavior.

**Step 3: Implement strict rich generation**

Remove the legacy string-point fallback from production generation. Build
output in a temporary sibling directory, validate it, then replace the target
generated directories only after success.

Preserve full reader-facing source descriptions, for example:

```markdown
- Chapter 8: The Working Day — the conflict over limits on labor time
```

**Step 4: Verify and commit**

```bash
node --test scripts/book-rewrite/*.test.mjs
git add scripts/book-rewrite/gen-book.mjs \
  scripts/book-rewrite/gen-book.test.mjs
git commit -m "feat(book-rewrite): generate rich source-grounded notes"
```

---

### Task 4: Validate the generated Markdown graph

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Files:**
- Create: `scripts/book-rewrite/validate-notes.mjs`
- Create: `scripts/book-rewrite/validate-notes.test.mjs`
- Modify: `docs/book-rewrite-authoring.md`
- Modify: `packages/create-infinity-notes/template/upload.sh`
- Modify: `packages/create-infinity-notes/src/integration.test.ts`

**Step 1: Write failing graph-validator tests**

Fixtures must cover:

- duplicate titles;
- unresolved wikilinks;
- thread parent missing;
- thread parent cycle;
- orphan concepts;
- missing required headings;
- mismatched filename/title;
- stale Welcome/About counts;
- source chapter referenced by frontmatter but absent from the manifest;
- substantive manifest chapter absent from the coverage report;
- forbidden boilerplate phrases;
- `notes/source/` publication warning.
- upload template including a content note while excluding `notes/source/**`.

**Step 2: Run the failing test**

```bash
node --test scripts/book-rewrite/validate-notes.test.mjs
```

Expected: FAIL because the validator does not exist.

**Step 3: Implement the CLI**

```bash
node scripts/book-rewrite/validate-notes.mjs \
  --book /absolute/book \
  --manifest /absolute/book/book-build/source-manifest.json \
  --report /absolute/book/book-build/validation-report.json
```

The JSON report must include `errors`, `warnings`, per-note metrics, link
counts, source coverage, and a final `status`.

**Step 4: Make deployment input explicit**

Update the tracked upload template so its Markdown inventory includes generated
content notes but excludes `notes/source/**`. Add an integration assertion that
the exclusion is present. Source manifests and section JSON remain under
`book-build/` and are never upload inputs.

Use a deployment-safe find expression equivalent to:

```bash
find notes -type f -name '*.md' ! -path 'notes/source/*'
```

**Step 5: Verify and commit**

```bash
node --test scripts/book-rewrite/*.test.mjs
pnpm --filter create-infinity-notes test
git add docs/book-rewrite-authoring.md \
  scripts/book-rewrite/validate-notes.mjs \
  scripts/book-rewrite/validate-notes.test.mjs \
  packages/create-infinity-notes/template/upload.sh \
  packages/create-infinity-notes/src/integration.test.ts
git commit -m "feat(book-rewrite): validate generated note graphs"
```

---

### Task 5: Add bilingual semantic-parity validation

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Files:**
- Create: `scripts/book-rewrite/validate-bilingual.mjs`
- Create: `scripts/book-rewrite/validate-bilingual.test.mjs`
- Modify: `docs/book-rewrite-authoring.md`

**Step 1: Write failing parity tests**

Compare two note trees using their stable relative slugs. Test:

- missing note in either language;
- mismatched `type`, `parent`, and `source_chapter`;
- mismatched concept/thread link targets;
- mismatched argument-step count;
- missing localized headings;
- large body-size ratio warning;
- missing original-language evidence locator for a translated quote.

**Step 2: Implement and document**

CLI:

```bash
node scripts/book-rewrite/validate-bilingual.mjs \
  --source-language ko \
  --source-notes /absolute/book/ko/notes \
  --target-language en \
  --target-notes /absolute/book/en/notes \
  --report /absolute/book/book-build/bilingual-validation.json
```

Structure mismatches are errors. Body-size and semantic-coverage heuristics are
warnings requiring editorial sign-off.

**Step 3: Verify and commit**

```bash
node --test scripts/book-rewrite/*.test.mjs
git add docs/book-rewrite-authoring.md \
  scripts/book-rewrite/validate-bilingual.mjs \
  scripts/book-rewrite/validate-bilingual.test.mjs
git commit -m "feat(book-rewrite): validate bilingual note parity"
```

---

### Task 6: Rewrite Sapiens as the pilot

**Repository:** `/Users/pureicis/dev/infinity-notes`

**Source:**
- Root: `/Users/pureicis/dev/personal-assistant/v1_1/refineries/harari/06_raw_data`
- Include: `epub_2026-03-22_sapiens_*.md`
- Verified baseline: 34 files, 143,473 words

**Files:**
- Replace: `examples/sapiens/book-build/**`
- Replace: `examples/sapiens/notes/concepts/**`
- Replace: `examples/sapiens/notes/threads/**`
- Replace: `examples/sapiens/notes/Welcome.md`
- Replace: `examples/sapiens/notes/About.md`
- Replace or retire: `examples/harari/scripts/generate-harari-notes.js`

**Step 1: Back up the existing book**

Run:

```bash
backup_dir=$(mktemp -d /tmp/sapiens-rewrite.XXXXXX)
cp -R examples/sapiens/notes "$backup_dir/notes"
cp -R examples/sapiens/book-build "$backup_dir/book-build"
```

Record the printed backup path in the execution log.

**Step 2: Generate the source manifest**

Run the Task 1 CLI with the Sapiens root and include pattern. Confirm 34 files,
143,473 words, zero empty files, and the expected corpus hash from the design
snapshot unless the corpus has intentionally changed.

**Step 3: Classify sources**

Update `source-manifest.json` classifications. Mark title/copyright/contents and
index-like files as non-substantive; preserve the timeline, chapters, and
afterword as substantive when they carry argument or evidence.

**Step 4: Perform the full mapping read**

Read every substantive Markdown file. Create:

- `book-build/chapter-map.md`
- `book-build/example-inventory.md`
- `book-build/concept-inventory.md`
- `book-build/thread-skeleton.md`
- `book-build/coverage-plan.md`

The maps must reconstruct cognition/fiction, agriculture/welfare,
hierarchy/order, money/empire/religion, and
science/capital/industry/biotechnology.

**Step 5: Editorial checkpoint**

Compare the new inventories with the old ones only after the source-derived
versions are complete. Record keep/rename/merge/add/drop decisions in
`book-build/migration-map.md`. Stop for review before note writing.

**Step 6: Write section JSON chapter by chapter**

For each substantive chapter:

1. Re-read the original Markdown.
2. Add or expand the approved concepts.
3. Add the chapter's contribution to approved threads.
4. Attach exact source locators and verified short excerpts.
5. Run the source-aware section validator.
6. Correct all errors before moving to the next chapter.

**Step 7: Generate and validate**

Run:

```bash
node scripts/book-rewrite/validate-sections.mjs \
  --manifest examples/sapiens/book-build/source-manifest.json \
  --dir examples/sapiens/book-build/sections
node scripts/book-rewrite/gen-book.mjs \
  examples/sapiens/book-build/book-config.json
node scripts/book-rewrite/validate-notes.mjs \
  --book examples/sapiens \
  --manifest examples/sapiens/book-build/source-manifest.json \
  --report examples/sapiens/book-build/validation-report.json
```

Expected: zero errors.

**Step 8: Perform editorial review**

Read every root/top-level thread, every central concept, and a stratified 20%
sample of remaining notes. Record reviewed filenames and findings in
`book-build/validation-report.md`.

**Step 9: Pilot retrospective**

Write `book-build/rewrite-retrospective.md` covering schema gaps, recurring
editorial failures, average revision count, and changes needed before Homo
Deus. Apply reusable fixes to the shared skill with tests before Task 7.

**Step 10: Preserve ignored-content policy**

Run:

```bash
git check-ignore examples/sapiens/notes/Welcome.md
git check-ignore examples/sapiens/book-build/source-manifest.json
```

Expected: both paths are ignored. Do not force-add them.

---

### Task 7: Rewrite Homo Deus

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/harari/06_raw_data/epub_2026-03-22_homo-deus_*.md`
**Verified baseline:** 33 files, 146,462 words

**Files:**
- Replace: `examples/homo-deus/book-build/**`
- Replace: `examples/homo-deus/notes/**`

Repeat Task 6's backup, manifest, classification, mapping, checkpoint, section
writing, generation, automated validation, and editorial review.

The source-derived thread design must explicitly test coverage for:

- the new human agenda;
- dominion and animal suffering;
- science and religion as institutions;
- the modern growth covenant;
- humanism and experience;
- the experiential versus narrative self;
- intelligence versus consciousness;
- automation and the useless-class argument;
- techno-humanism;
- Dataism.

Expected result: every link resolves and the central thread explains the
causal transition from humanist goals to technologies that undermine humanist
authority.

---

### Task 8: Rewrite The Age of Thinking in Korean, then English

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/yg-kim/06_raw_data/epub_2026-04-15_age-of-thinking_*.md`
**Verified baseline:** 33 files, 78,243 whitespace-delimited words

**Files:**
- Create/replace: `examples/age-of-thinking/book-build/**`
- Replace: `examples/age-of-thinking/ko/notes/**`
- Replace: `examples/age-of-thinking/en/notes/**`
- Modify: `examples/age-of-thinking/README.md`
- Modify or remove after review: `examples/age-of-thinking/deploy-korean.sh`
- Modify: `examples/age-of-thinking/upload.sh`

**Step 1: Back up both language trees and build artifacts**

Use a single `mktemp -d` backup containing `ko/`, `en/`, and any existing
`book-build/`.

**Step 2: Create the shared source manifest and Korean planning artifacts**

Perform the full mapping read in Korean. Create a shared canonical graph and
language-neutral source locators.

**Step 3: Write and validate Korean section JSON and notes**

Localize all structural headings. Remove leftover English `Related Notes`
headings. Verify every quote against the Korean source.

**Step 4: Produce English adaptation records**

Translate/adapt the approved Korean graph without changing stable slugs.
Translated quotations must include the Korean source locator and be labeled as
translations.

**Step 5: Generate both note trees**

Generate language-specific Welcome and About notes with identical graph
coverage but natural prose in each language.

**Step 6: Run bilingual validation**

Run `validate-notes.mjs` on both trees, then `validate-bilingual.mjs`. Resolve
all structural errors and review every size/coverage warning.

**Step 7: Fix project metadata**

- Correct the corrupted README title `���각의 시대`.
- Remove or update the Korean-only deployment path so it cannot bypass
  language-aware metadata.
- Ensure upload excludes raw source and sends both language trees.

---

### Task 9: Rewrite Narrative and Numbers

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/damodaran/06_raw_data/epub_2026-04-15_narrative-and-numbers_*.md`
**Verified baseline:** 24 files, 92,185 words

**Files:**
- Replace: `examples/narrative-and-numbers/book-build/**`
- Replace: `examples/narrative-and-numbers/notes/**`
- Create: `examples/narrative-and-numbers/book-build/valuation-bridge-map.md`
- Replace or retire: `examples/narrative-and-numbers/scripts/generate-full-run-notes.js`

Repeat the global rewrite workflow, adding these gates:

1. Every qualitative claim in the central framework maps to a value driver.
2. Every technical concept records formula, units, dependencies, limitations,
   and a compact worked example.
3. Company cases have dated timelines connecting story, assumptions,
   valuation, new information, and revision.
4. Historical financial values are labeled with their source date.
5. The final note graph offers separate reading paths for valuation learners,
   investors, and managers/founders.

Run the formula/math rendering checks already used by the Infinity Notes
KaTeX pipeline where expressions are added.

---

### Task 10: Rewrite The Fabric of Reality

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/deutsch/06_raw_data/epub_2026-04-15_fabric-of-reality_*.md`
**Verified baseline:** 25 files, 135,298 words

**Files:**
- Replace: `examples/fabric-of-reality/book-build/**`
- Replace: `examples/fabric-of-reality/notes/**`
- Replace or retire: `examples/deutsch/scripts/generate-fabric-notes.js`

During the mapping checkpoint:

- decide whether `Quantum-Probability` is supported and belongs in the graph;
- merge or sharply distinguish `Reality Criterion` and
  `Criteria for Reality`;
- tag every central thread with the four strands it uses;
- inventory every major thought experiment and explanatory dispute;
- distinguish Deutsch's claims from generic textbook summaries.

Editorial review must include a technically careful reader pass over quantum
interference, universality, computation, Popperian epistemology, evolution,
time travel, and the Omega Point discussion.

---

### Task 11: Rewrite Surfaces and Essences

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/hofstadter/06_raw_data/epub_2026-04-15_surfaces-and-essences_*.md`
**Verified baseline:** 25 files, 322,676 words

**Files:**
- Replace: `examples/surfaces-and-essences/book-build/**`
- Replace: `examples/surfaces-and-essences/notes/**`
- Create: `examples/surfaces-and-essences/book-build/example-family-map.md`
- Replace or retire: `examples/surfaces-and-essences/scripts/generate-full-run-notes.js`
- Sync or deprecate: `examples/surfaces-and-essences-next/notes/**`

**Step 1: Normalize the extraction**

Resolve generic filenames such as `chapter-13.md`, `chapter-16.md`,
`chapter-23.md`, and `chapter-24.md` against internal headings before mapping.

**Step 2: Build the example-family map**

Track each recurring example, where it appears, and what inferential work it
does. Include the major everyday, linguistic, translation, expertise, and
scientific analogy families.

**Step 3: Reconstruct argument progressions**

Threads must show how examples accumulate into the analogy/categorization
thesis. The epidialogue becomes an objection/reply branch with fair
representations of both positions.

**Step 4: Generate and validate canonical content once**

After `surfaces-and-essences` passes, either:

- make `surfaces-and-essences-next` sync from the canonical output; or
- deprecate the wrapper if it is no longer used.

Do not maintain two editable content copies.

---

### Task 12: Rewrite The Great Mental Models, Volume 1

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol1_*.md`
**Verified baseline:** 78 files, 44,901 words

**Files:**
- Create/replace: `examples/great-mental-models/book-build/vol1/**`
- Replace the Volume 1 portion of: `examples/great-mental-models/notes/**`

Complete the global workflow for Volume 1. Every model note must include:

- definition and mechanism;
- appropriate use;
- source-grounded example;
- counterexample or misuse;
- boundary with neighboring models;
- cross-volume links marked as provisional until Task 16.

Validate the volume independently before proceeding.

---

### Task 13: Rewrite The Great Mental Models, Volume 2

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol2_*.md`
**Verified baseline:** 107 files, 93,577 words

**Files:**
- Create/replace: `examples/great-mental-models/book-build/vol2/**`
- Replace the Volume 2 portion of: `examples/great-mental-models/notes/**`

Repeat Task 12. Emphasize causal mechanisms and scope limits when translating
physics, chemistry, and biology models into general decision tools.

---

### Task 14: Rewrite The Great Mental Models, Volume 3

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol3_*.md`
**Verified baseline:** 90 files, 86,306 words

**Files:**
- Create/replace: `examples/great-mental-models/book-build/vol3/**`
- Replace the Volume 3 portion of: `examples/great-mental-models/notes/**`

Repeat Task 12. Require worked examples for mathematical models and explicit
system boundaries, feedback, delay, and emergence explanations for systems
models.

---

### Task 15: Rewrite The Great Mental Models, Volume 4

**Source:** `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol4_*.md`
**Verified baseline:** 76 files, 100,268 words

**Files:**
- Create/replace: `examples/great-mental-models/book-build/vol4/**`
- Replace the Volume 4 portion of: `examples/great-mental-models/notes/**`

Repeat Task 12. Preserve the different evidentiary standards of economics and
art instead of flattening both into generic decision heuristics.

---

### Task 16: Build the cross-volume Mental Models synthesis

**Files:**
- Create/replace: `examples/great-mental-models/book-build/concept-inventory.md`
- Create/replace: `examples/great-mental-models/book-build/thread-skeleton.md`
- Create: `examples/great-mental-models/book-build/cross-volume-map.md`
- Create/replace: `examples/great-mental-models/book-build/sections/**`
- Create/replace: `examples/great-mental-models/notes/Welcome.md`
- Create/replace: `examples/great-mental-models/notes/About.md`
- Replace or retire: `examples/mental-models/scripts/generate-four-volume-notes.js`

**Step 1: Deduplicate concepts across volumes**

Record aliases, merges, and intentionally distinct near-neighbors. Preserve
source provenance from every contributing volume.

**Step 2: Add synthesis threads**

Cover:

- choosing a model;
- combining models;
- resolving conflicting models;
- checking model scope;
- avoiding model monoculture;
- moving between physical, systemic, mathematical, economic, and artistic
  lenses.

**Step 3: Validate the combined graph**

Run the section and generated-note validators over the combined book. Verify
that every volume remains independently traceable.

---

### Task 17: Apply targeted fixes to the already-detailed books

**Books:**
- `examples/a-world-appears`
- `examples/capital`
- `examples/square-and-tower`

**Files:**
- Modify each root thesis thread.
- Modify each `notes/About.md`.
- Modify relevant source references and frontmatter.
- Restore missing A World Appears build artifacts and section JSON.

For each book:

1. Expand the root thesis to five to seven source-backed rich steps.
2. Run source-coverage reconciliation.
3. Fix missing descriptive references.
4. Ensure About describes the actual graph and publishing policy.
5. Ensure upload excludes `notes/source/`.
6. Run the generated-note validator.

Do not broadly rewrite subordinate notes that already pass.

---

### Task 18: Final cross-book verification and handoff

**Files:**
- Create: `.ai/analyses/08_book-rewrite-validation-summary.md`

**Step 1: Run shared tooling tests**

```bash
cd /Users/pureicis/dev/infinity-notes
node --test scripts/book-rewrite/*.test.mjs
```

Expected: zero failures.

**Step 2: Run every book validator**

Run source-aware section validation and generated-note validation for:

- Sapiens
- Homo Deus
- The Age of Thinking, both languages
- Narrative and Numbers
- The Fabric of Reality
- Surfaces and Essences
- The Great Mental Models
- A World Appears
- Capital
- The Square and the Tower

Expected: zero errors. Document warnings and their editorial disposition.

**Step 3: Verify source publishing exclusions**

Inspect every uploader. Confirm no uploader sends:

- external raw corpus files;
- `notes/source/**`;
- `book-build/sections/**`;
- source manifests containing absolute local paths.

**Step 4: Produce the validation summary**

Include:

- source corpus hash and file count per book;
- concept/thread count;
- source coverage;
- link and hierarchy results;
- quote-verification results;
- editorial sample size and findings;
- bilingual parity results;
- outstanding warnings;
- explicit deployment readiness per book.

**Step 5: Commit non-book-specific summary**

Book-derived details may be sensitive. Before committing the summary, confirm
it contains only sanitized counts and quality findings, not source excerpts,
absolute raw-source paths, or private book content.

```bash
cd /Users/pureicis/dev/infinity-notes
git add .ai/analyses/08_book-rewrite-validation-summary.md
git commit -m "docs: summarize source-grounded book rewrite validation"
```
