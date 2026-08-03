# Adaptive Book Batch Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Canonicalize and pressure-test the Infinity Notes book-authoring skill, then use that skill to remediate two existing books and publish twelve new, source-grounded, visually supported books in five independently verifiable waves.

**Architecture:** The tracked Claude skill and active Codex skill share three byte-identical book references. A private, resumable book workspace freezes each EPUB into immutable source units and build ledgers; deterministic validators enforce source coverage, graph structure, quotations, visuals, links, and publication parity. Generated book content remains ignored and private, while reusable tooling, skill guidance, editorial catalog records, tests, and verification evidence are committed on `codex/release-integration`.

**Tech Stack:** Markdown skills, Node.js ESM, `node:test`, JSZip, the existing `scripts/book-rewrite` validators and synchronized R2 publisher, Vite/React/Vitest, Cloudflare R2/Workers/Pages, and the local PLibrary EPUB normalizer.

---

## Execution invariants

- Work only in `/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration` on `codex/release-integration`, except for the explicitly named active skill at `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project` and read-only/private source staging.
- Preserve the user's dirty `/Users/pureicis/dev/infinity-notes` worktree. Do not stage it, mass-copy over it, or rewrite existing private book directories there.
- Finish Tasks 1–3 before opening, copying, normalizing, or mapping any EPUB. This is the user's explicit “update the skills first and then use it” boundary.
- Use `apply_patch` for hand-edited repository and skill files. Generated ledgers, rendered notes, extracted assets, and mechanical directory copies may be produced by their tested generators.
- Raw EPUBs, normalized source text, extracted source images, generated notes, workflow journals, manifests that reveal source content, and private verification captures remain ignored/private.
- Never use thread counts as a generation quota. The planning bands below are review triggers. Every retained thread must be a distinct source-grounded claim with a defensible parent relationship.
- Freeze a book's source manifest before mapping. If source bytes or source-unit boundaries change, invalidate all downstream artifacts and remap.
- At most two heavy mapping/authoring workflows may run concurrently. Publication applies one book at a time.
- A book advances only through: `source frozen → mapped → gap-audited → graph approved → authored → evidence validated → rendered → curated → published → live verified`.
- A wave does not publish partially. A failed member remains private and pauses that wave until fixed or explicitly removed from scope by the user.
- Never claim “finished,” “published,” or “live” from an upload exit code or HTTP 200 alone. Require the complete local/public/catalog/chat evidence named below.

## Working locations

```text
RELEASE_WORKTREE=/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration
ACTIVE_SKILL=/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project
EPUB_ROOT=/Users/pureicis/Library/Mobile Documents/com~apple~CloudDocs/epub_books
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary
PRIVATE_BOOK_ROOT=/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/examples
```

The Addiction by Design source is at `/Users/pureicis/Downloads/Addiction by Design _ Machine Gambling in Las Vegas -- Natasha Dow Schüll -- New in Paper, 2014 -- Princeton University Press -- 9780691127552 -- 52b2318d32ddaee56e80ca8558430835 -- Anna’s Archive (1).epub`.

Resolve the remaining sources under `EPUB_ROOT` by these exact filenames; fail
if any name returns zero or multiple files:

```text
[The House of Rothschild 1] Rothschild family._ Ferguson, Niall - The House of Rothschild_ Volume 1_ Money's Prophets_ 1798-1848 (1999_1998, Penguin Group_PENGUIN USA) - libgen.li.epub
Niall Ferguson - The House of Rothschild_ Volume 2_ The World's Banker_ 1849-1999 (2000, Penguin (Non-Classics)) - libgen.li.epub
Hofstadter, Douglas, R - Gödel, Escher, Bach_ An Eternal Golden Braid (1999, Basic Books) - libgen.li.epub
John Berger - Ways of Seeing (2008, Penguin Books Ltd) - libgen.li.epub
Hernando De Soto - The Mystery of Capital_ Why Capitalism Triumphs in the West and Fails Everywhere Else (2000, Basic Books) - libgen.li.epub
The sages _ Warren Buffett, George Soros, Paul Volcker, and -- Charles R_ Morris -- 2011 -- Schwartz Publishing Pty, Limited -- 9780786747412 -- 9165f346d73c28416250851b27c7ed4c -- Anna’s Archive.epub
The Technological Republic_ Hard Power, Soft Belief, and the -- Alexander C_ Karp, Nicholas W_ Zamiska -- 2025 -- Crown -- 9780593798706 -- bf86380d67520417f376e884d382309f -- Anna’s Archive.epub
The Power of Creative Destruction - Economic Upheaval and -- Philippe Aghion; Céline Antonin; Simon Bunel; Jodie -- 1, 20210420 -- The Belknap Press -- 9780674258662 -- af4460aac77bc9747ee0adbb3415120c -- Anna’s Archive.epub
The gifts of Athena _ historical origins of the knowledge -- Mokyr, Joel -- Princeton University Press, Princeton N_J_, 2005 -- Princeton University -- 9780691094830 -- fc740729e473a75a3dca7df98dabfd8e -- Anna’s Archive.epub
Hegel’s World Revolutions -- Richard Bourke -- Princeton University Press, Princeton, New Jersey, 2023 -- Princeton University Press -- 9780691250182 -- 4d139c45e0d82c9ede9e5b7fdb2fe2a1 -- Anna’s Archive.epub
On the Edge_ The Art of Risking Everything -- Nate Silver -- 2024 -- Penguin Publishing Group -- 50b77ea260b628f2cdebdbb303cc26c2 -- Anna’s Archive.epub
The power law _ venture capital and the making of the new -- Sebastian Mallaby -- Penguin Random House LLC, New York, 2022 -- Penguin Publishing -- 9780241356524 -- 443ee302fdf055b62103a8998be27c33 -- Anna’s Archive (2).epub
```

## Book profiles and staged waves

The minimum and maximum thread values are planning bands, not invitations to pad. A book below thirty threads requires a source-specific justification and independent gap approval even when its nominal band starts at thirty.

| Wave | Book ID | Presentation title | Thread planning band | Welcome paths | Provisional primary shelf | Visual/formal focus |
|---|---|---|---:|---:|---|---|
| 1 | `ways-of-seeing` | Ways of Seeing | 30–40 | 7–9 | How Do We Understand and Communicate? | Image order, comparison, reproduction, gaze |
| 1 | `godel-escher-bach` | Gödel, Escher, Bach | 55–75+ | 8–10 | How Do We Understand and Communicate? | Formal notation, diagrams, dialogues, recursion |
| 2 | `market-design` | Market Design | 30–40 total | 7–9 | Existing assignment | Mechanisms, examples, formal claims; preserve valid notes |
| 2 | `the-book-of-elon` | The Book of Elon | 30–40 total | 7–9 | Existing assignment | Aphorisms versus editorial claims; preserve valid notes |
| 3 | `house-of-rothschild` | The House of Rothschild | 60–90 | 9–12 | How Do Structures Encode and Enable Power? | Two-volume chronology, networks, correspondence, finance |
| 3 | `mystery-of-capital` | The Mystery of Capital | 30–45 | 7–9 | How Do Structures Encode and Enable Power? | Property diagrams and institutional mechanisms |
| 3 | `hegels-world-revolutions` | Hegel's World Revolutions | 35–50 | 7–9 | How Did We Get Here? | Conceptual history and chronology |
| 4 | `gifts-of-athena` | The Gifts of Athena | 40–60 | 7–10 | How Does Knowledge Become Progress? | Propositional/prescriptive knowledge and institutions |
| 4 | `power-of-creative-destruction` | The Power of Creative Destruction | 45–65 | 8–10 | How Does Knowledge Become Progress? | Economic mechanisms, figures, policy evidence |
| 4 | `technological-republic` | The Technological Republic | 30–45 | 7–9 | How Does Knowledge Become Progress? | Technical capacity, institutions, public purpose |
| 4 | `power-law` | The Power Law | 35–50 | 7–9 | Which Future Are We Building? | Venture networks, outliers, institutional history |
| 5 | `addiction-by-design` | Addiction by Design | 35–50 | 7–9 | How Do Structures Encode and Enable Power? | Machine interface, environment, behavioral loops |
| 5 | `on-the-edge` | On the Edge | 35–50 | 7–9 | How Do We Make Better Decisions? | Risk domains, probability, decision cultures |
| 5 | `the-sages` | The Sages | 30–45 | 7–9 | How Do We Make Better Decisions? | Comparative biography and judgment |

Primary shelves remain provisional until each mapping and gap audit establishes the central question. Changing an assignment requires a recorded editorial reason, not silent drift.

## Required private artifact contract

Every new book directory and each remediation workspace must contain:

```text
book-build/
├── source-manifest.json
├── source-unit-map.json
├── coverage-ledger.json
├── claim-ledger.json
├── visual-inventory.json
├── chapter-map.md
├── concept-inventory.json
├── thread-skeleton.json
├── book-profile.json
├── book-config.json
├── sections/
├── quote-review.json
├── image-manifest.json
└── validation-report.json
```

`coverage-ledger.json` must account for every substantive source unit with `role`, `synopsis`, `concepts`, `claims`, `qualifications`, `counterarguments`, `text_evidence`, `visual_evidence`, `covered_by`, `excluded`, `exclusion_reason`, and `review_status`.

`claim-ledger.json` must give every candidate and retained claim a stable ID, canonical claim, proposed note name, source-unit and evidence locators, parent claim ID, relationship, distinctness statement, reasoning steps, supporting concepts, disposition, and independent-review outcome.

`visual-inventory.json` must give every extracted asset a source-unit locator, order, surrounding context, MIME type, dimensions, SHA-256, provisional role, publication decision and reason, caption, alt text, attribution/rights status, and linked concepts/threads.

`book-profile.json` records the planning band, source-derived scale rationale, minimum Welcome paths, visual/formal obligations, primary-shelf proposal, any below-standard justification, and both editorial approvals. Validators check the evidence fields and structure; humans independently judge semantic distinctness and adequacy.

## Reusable per-book execution contract

Each book-authoring task below instantiates this contract with its exact ID, sources, planning band, and evidence focus.

### A. Freeze and inspect the source

1. Validate each EPUB archive with `unzip -t` and compute its SHA-256.
2. Normalize it privately through PLibrary without changing the original EPUB.
3. Review the spine, table of contents, front/back matter, chapter boundaries, word counts, and image order. Combine only mechanically split source units; do not omit substantive introductions, conclusions, appendices, dialogues, captions, notes carrying argument, or the second Rothschild volume.
4. Generate `source-manifest.json`, `source-unit-map.json`, and the initial `visual-inventory.json`.
5. Run the source and image-manifest tests. Record a `source frozen` transition only after hashes and unit counts are stable.

### B. Map every unit before synthesis

For each source unit, read it in full and populate the coverage ledger with synopsis, role, concepts, mechanisms, claims, qualifications, counterarguments, examples, conclusions, and textual/visual evidence anchors. Run unit mapping in bounded groups; never ask one context window to infer a whole large book from summaries.

### C. Synthesize, deduplicate, and challenge the graph

1. Reconcile unit candidates into canonical concepts and claim-ledger entries.
2. Build one root, normally 6–9 top-level claims, and a 2–4-level supports/elaborates hierarchy.
3. Record why every neighboring claim differs; concepts define things, while threads make claims.
4. Run a fresh independent gap review against the source-unit and coverage ledgers. It must identify missing reasoning, qualifications, counterarguments, cross-unit synthesis, visual arguments, duplicate claims, chapter-shaped threads, and weak parent relationships.
5. Resolve every blocker and set `graph approved` before prose authoring.

### D. Author concepts and threads from the approved ledgers

Concept notes require a definition/synthesis, meaningful inline links, source-grounded examples, why-it-matters reasoning, and only visuals that do argumentative work. Thread notes require a distinct claim, exact parent, multiple reasoning steps, meaningful concept links, and evidence for each material step. Use exact, self-contained quotations copied character-for-character from the frozen source; editorial interpretation stays outside quote blocks.

### E. Reconcile boundaries, links, and visuals

Run the concept/thread boundary review, semantic-duplicate review, reserved-name normalization, exact link resolution, orphan prevention, quote review, image selection, captions, alt text, provenance, rights classification, and responsive placement. AI-generated art may explain editorial synthesis but may never replace source evidence.

### F. Render and validate deterministically

Run, in order:

```bash
pnpm test:booklib
node scripts/book-rewrite/validate-sections.mjs --manifest "<absolute-book-dir>/book-build/source-manifest.json" --dir "<absolute-book-dir>/book-build/sections" --image-manifest "<absolute-book-dir>/book-build/image-manifest.json"
node scripts/booklib/validate-ledgers.mjs "<absolute-book-dir>" --release
node scripts/booklib/render-notes.mjs "<absolute-book-dir>"
node scripts/booklib/make-welcome.mjs "<absolute-book-dir>"
node scripts/book-rewrite/validate-notes.mjs --book "<absolute-book-dir>" --manifest "<absolute-book-dir>/book-build/source-manifest.json" --image-manifest "<absolute-book-dir>/book-build/image-manifest.json" --report "<absolute-book-dir>/book-build/validation-report.json"
node scripts/booklib/link-check.mjs "<absolute-book-dir>"
```

Expected: all commands exit 0; one root; valid depth and top-level structure; no broken links, orphans, ambiguous/fabricated quotes, unclassified assets, manifest drift, unsafe paths, or unexplained coverage gaps. Render twice and compare inventories and hashes to prove determinism.

### G. Compose the Welcome page and editorial record

Choose at least the profile's minimum number of intellectually representative reading paths. Paths must span the root argument, major branches, tensions, and the book's characteristic visual or formal reasoning. Add/update the frontend enrichment record, exactly one primary shelf, the explicit production catalog inventory, kindred IDs, year, essence, and synthesis. Run catalog-completeness, shelf-mapping, feed, homepage, and full repository tests before publication.

### H. Dry-run, apply, and verify publication

1. Run `publish-book.sh <id> --dry-run`; inspect note, asset, stale-raw, and stale-derived inventories.
2. Capture a recoverable pre-apply R2 inventory/backup.
3. Apply one explicit book publication. Use `--bootstrap` only after proving it is the first publication for that ID.
4. Rebuild the Worker, then build and deploy the reviewed Cloudflare Pages frontend for the wave.
5. Compare exact local/public path sets, normalized bodies, counts, image bytes/hashes, previews, search index, and catalog inventory.
6. Verify the live homepage shelf and search, representative direct reading, backlinks, asset rendering, desktop/mobile layout, and a real production chat response grounded in the book.
7. Record URLs, timestamps, hashes/counts, test results, and screenshots in the wave verification document. Only then set `live verified`.

---

### Task 1: Establish a RED skill-contract baseline

**Files:**
- Create: `scripts/book-skill-contract.test.mjs`
- Modify: `package.json`
- Create: `docs/plans/2026-08-03-book-authoring-skill-pressure-tests.md`

**Step 1: Read the skill-writing discipline before editing any skill**

Read `/Users/pureicis/dev/darwinian-minds/skills/shared/writing-skills/SKILL.md` completely. Record in the pressure-test evidence that its RED/GREEN and pressure-testing requirements govern Tasks 1–2.

**Step 2: Write the failing automated contract test**

The test must assert that the tracked skill routes book creation, remediation, and publication work to these three references:

```text
references/book-authoring-recipe.md
references/book-quality-contract.md
references/book-publication-runbook.md
```

It must also assert required contract markers for source freezing, two-pass mapping, coverage and claim ledgers, adaptive depth, visual evidence, exact quotations, independent gap review, Welcome paths, homepage curation, exact local/public parity, Pages deployment, and live chat.

Add:

```json
"test:book-skill": "node --test scripts/book-skill-contract.test.mjs"
```

and include `pnpm test:book-skill` in `verify` without weakening existing commands.

**Step 3: Run RED**

```bash
pnpm test:book-skill
```

Expected: FAIL because the three reference files and routing contract do not exist.

**Step 4: Run fresh-context RED pressure scenarios**

Give fresh-context agents only the current pre-edit skill and the six scenarios from the approved design: shallow chapter graph; padded count; prose-only visual book; exact-but-fragmentary quotes; direct/R2 publication without catalog curation; upload without parity. Require each response to state whether the book can advance and the next mandatory actions.

Record prompts and verbatim responses. RED passes as a baseline when at least one required safeguard or next action is omitted in each known gap class; do not reinterpret an unexpectedly strong answer as failure.

**Step 5: Save the evidence skeleton**

The evidence document must contain the acceptance matrix, pre-edit skill hash, RED transcripts, assessments, and placeholders for GREEN transcripts. Do not edit the skill yet in this task.

### Task 2: Canonicalize and pressure-test the book-authoring skill

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/SKILL.md`
- Create: `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Create: `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Create: `.claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md`
- Modify active: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/SKILL.md`
- Create active: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Create active: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Create active: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-publication-runbook.md`
- Modify: `docs/plans/2026-08-03-book-authoring-skill-pressure-tests.md`

**Step 1: Write the shared references**

Use the approved design, the still-useful two-pass material in `/Users/pureicis/dev/infinity-notes/.ai/analyses/01_book-to-infinity-notes-recipe.md`, and the hardened release-branch tooling. The recipe covers intake through authoring; the quality contract defines adaptive depth, evidence, visuals, hierarchy, and acceptance; the publication runbook covers curation through exact live verification and rollback.

Remove or explicitly label historical Next.js/Vercel instructions. Current Hono, R2, Workers, Vite, and Cloudflare Pages behavior is authoritative. Do not copy obsolete commands merely because they were in the older manual.

**Step 2: Add explicit routing to both `SKILL.md` variants**

For creation, authoring, auditing, repairing, remediating, or publishing a book, require the agent to read all three reference files completely before acting. Preserve unrelated differences between the Claude and Codex top-level skills.

**Step 3: Make the shared references byte-identical**

Copy only the three completed reference files from the tracked skill to the active skill. Verify:

```bash
for reference in book-authoring-recipe.md book-quality-contract.md book-publication-runbook.md; do
  cmp ".claude/skills/setup-infinity-notes-project/references/$reference" "/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/$reference"
done
```

Expected: all three comparisons exit 0.

**Step 4: Run automated GREEN**

```bash
pnpm test:book-skill
```

Expected: PASS.

**Step 5: Run fresh-context GREEN pressure scenarios**

Repeat the same six scenarios with fresh agents given only the updated skill bundle. A passing answer must refuse incomplete advancement and name the correct next actions. Add a seventh scenario asking the agent to outline a new-book workflow from the skill alone; it must reproduce the state machine and durable evidence without this plan or conversation.

Record verbatim responses, hashes of all three references, and the acceptance matrix. Repair the skill and rerun a scenario whenever an agent exploits a loophole or cannot state the next action.

**Step 6: Run repository verification**

```bash
pnpm verify
git diff --check
```

Expected: PASS and no whitespace errors.

**Step 7: Commit the canonical tracked skill and evidence**

```bash
git add package.json scripts/book-skill-contract.test.mjs \
  .claude/skills/setup-infinity-notes-project/SKILL.md \
  .claude/skills/setup-infinity-notes-project/references \
  docs/plans/2026-08-03-book-authoring-skill-pressure-tests.md
git commit -m "docs: canonicalize the book authoring skill"
```

Do not stage anything under `/Users/pureicis/dev/infinity-notes/.agents`; that active copy is outside this worktree and remains a narrow local skill update.

### Task 3: Reload the updated skill and audit this plan against it

**Files:**
- Create: `docs/plans/2026-08-03-book-batch-skill-conformance.md`

**Step 1: Read the updated skill as the operating authority**

The primary implementing agent must reread the active `SKILL.md` and all three active reference files completely after Task 2. Do not rely on memory of the draft or design.

**Step 2: Audit the implementation plan**

Create a requirement-by-requirement table mapping the updated skill to this plan's tasks and gates. Any mismatch is resolved in the skill first, then reflected in this plan/evidence; no source processing begins while the table has an open item.

**Step 3: Verify the prerequisite boundary**

```bash
pnpm test:book-skill
git status --short
```

Expected: the test passes; only the new conformance document is uncommitted; no private EPUB-derived artifact exists in the release worktree yet.

**Step 4: Commit conformance evidence**

```bash
git add docs/plans/2026-08-03-book-batch-skill-conformance.md
git commit -m "docs: verify batch conformance to authoring skill"
```

### Task 4: Port the proven book generators onto the hardened release pipeline

**Files:**
- Create selectively from `codex/book-batch-completion`: `scripts/booklib/build-source.mjs`
- Create selectively: `scripts/booklib/collect-sections.mjs`
- Create selectively: `scripts/booklib/finalize-sections.mjs`
- Create selectively: `scripts/booklib/link-check.mjs`
- Create selectively: `scripts/booklib/make-welcome.mjs`
- Create selectively: `scripts/booklib/make-workflow.mjs`
- Create selectively: `scripts/booklib/normalize-sections.mjs`
- Create selectively: `scripts/booklib/prepare-config.mjs`
- Create selectively: `scripts/booklib/render-notes.mjs`
- Create selectively: `scripts/booklib/repair-quotes.mjs`
- Create selectively: `scripts/booklib/make-welcome.test.mjs`
- Create selectively: `scripts/booklib/render-notes.test.mjs`
- Modify: `package.json`

**Step 1: Write compatibility tests before porting**

Extend the upstream generator tests so they use the current section schema, rich evidence objects, image objects, multiline quotes, complete reading-path claims, aliased links, reserved-name handling, and current renderer output. Add a test that rejects the old `run-audit.mjs` dependency on missing `audit-quote-integrity.mjs`.

**Step 2: Run RED**

```bash
node --test scripts/booklib/*.test.mjs
```

Expected: FAIL because the selected generators are not present on this branch.

**Step 3: Port only compatible reusable files**

Use commits `ebe949c`, `e7851cf`, `d023d88`, `bb7f106`, and `a20eb16` as provenance, but do not cherry-pick them wholesale. Omit old per-book workflow copies, old `.ai` handoff files, `wrangler-noremote`, and `run-audit.mjs`. Bind quote and image checks to current `validate-sections.mjs` and `validate-notes.mjs`.

**Step 4: Run focused GREEN**

```bash
pnpm test:book-rewrite
pnpm test:booklib
```

Expected: PASS.

**Step 5: Run full verification and commit**

```bash
pnpm verify
git diff --check
git add package.json scripts/booklib
git commit -m "feat: integrate hardened book batch generators"
```

### Task 5: Add ledger, adaptive-depth, and visual-coverage gates with TDD

**Files:**
- Create: `scripts/booklib/ledger-schema.json`
- Create: `scripts/booklib/validate-ledgers.mjs`
- Create: `scripts/booklib/validate-ledgers.test.mjs`
- Modify: `scripts/booklib/make-workflow.mjs`
- Modify: `scripts/booklib/make-welcome.mjs`
- Modify: `scripts/booklib/make-welcome.test.mjs`
- Modify: `package.json`

**Step 1: Write failing fixtures and tests**

Cover: missing source unit; unreasoned exclusion; claim without evidence; duplicate canonical claim; topic/chapter-shaped placeholder without editorial disposition; multiple roots; top-level count outside 6–9 without justification; depth outside 2–4; fewer than seven Welcome paths; below-thirty graph without justification and independent approval; visually essential source unit with no selected visual or explicit exclusion; source/image manifest hash drift; and a valid large-book fixture.

**Step 2: Run RED**

```bash
node --test scripts/booklib/validate-ledgers.test.mjs scripts/booklib/make-welcome.test.mjs
```

Expected: FAIL on unimplemented ledger validation and adaptive Welcome behavior.

**Step 3: Implement the minimum durable gates**

Make the mapping workflow produce `source-unit-map.json`, `coverage-ledger.json`, `claim-ledger.json`, and `visual-inventory.json` candidates before synthesis. Require an explicit independent-review block before `--release` passes. Keep semantic review visible as signed evidence; do not pretend string similarity proves intellectual distinctness.

Make Welcome generation consume approved paths rather than inventing paths solely from thread order. Each path stores its representative claim IDs and rationale.

**Step 4: Run GREEN and regression tests**

```bash
pnpm test:booklib
pnpm test:book-rewrite
pnpm verify
```

Expected: PASS.

**Step 5: Commit**

```bash
git add package.json scripts/booklib
git commit -m "feat: enforce adaptive book coverage ledgers"
```

### Task 6: Freeze the twelve-book source inventory

**Files (private/ignored):**
- Create: `examples/.book-batch/book-build/batch-source-manifest.json`
- Create per new book: `examples/<id>/meta.json`
- Create per new book: `examples/<id>/book-build/source-manifest.json`
- Create per new book: `examples/<id>/book-build/source-unit-map.json`
- Create per new book: `examples/<id>/book-build/visual-inventory.json`

**Step 1: Resolve exactly thirteen EPUB files into twelve presentation books**

Use the filenames supplied by the user. `house-of-rothschild` has two ordered source volumes; every other ID has one source. Reject an ambiguous glob, missing file, duplicate match, zero-byte file, or failed ZIP test.

**Step 2: Create the private batch manifest**

For each source record absolute path, presentation ID, volume, title, author, year/edition, byte size, SHA-256, ZIP-test result, and normalization target. Record `source_count: 13` and `presentation_count: 12`.

**Step 3: Normalize privately and inspect structure**

Use `/Users/pureicis/dev/plibrary/.venv/bin/python` and PLibrary's `ingest_epub` for text and image extraction into private staging under `/Users/pureicis/dev/plibrary/books`. Copy normalized source units and assets mechanically into the ignored release-worktree book directories. Create explicit `chapters.json`/source-unit maps only after reviewing the EPUB spine and TOC.

For the Rothschild books, prefix stable unit IDs with `v1-` or `v2-` and preserve volume metadata in every downstream locator.

**Step 4: Build immutable manifests**

Run the current source/image manifest tools and verify no public note path includes `notes/source`.

**Step 5: Gate and record**

```bash
pnpm test:book-rewrite
pnpm test:booklib
git status --short
```

Expected: tests pass; private book directories remain ignored; no EPUB, source markdown, or extracted image is staged.

### Task 7: Author the Ways of Seeing pilot from the updated skill

**Files (private/ignored):** `examples/ways-of-seeing/**`

Execute the reusable per-book contract for `ways-of-seeing`, planning for 30–40 distinct threads and 7–9 Welcome paths. The visual inventory is a release-critical artifact: preserve source order and comparisons where Berger's reasoning depends on them, and document exclusions without reproducing decorative or redundant images wholesale.

The independent gap reviewer must explicitly test whether prose alone has flattened an image-led argument. Do not approve the graph until every visually essential source unit maps to selected evidence or a defensible exclusion.

Run the complete deterministic validation sequence. Stop at `rendered`; do not publish before Task 9 curates the wave.

### Task 8: Author the Gödel, Escher, Bach pilot from the updated skill

**Files (private/ignored):** `examples/godel-escher-bach/**`

Execute the reusable contract for `godel-escher-bach`, planning for 55–75+ distinct threads and 8–10 Welcome paths. Treat dialogues, formal systems, strange loops, recursion, proof, music, and visual constructions as interlocking argument forms rather than disconnected chapter topics.

Use semantic Markdown/KaTeX when it preserves formal meaning; use a sourced figure when graphical structure is essential; always add a textual explanation and accessible alt text. The independent gap review must sample the beginning, middle, and end of the book and challenge whether the hierarchy genuinely integrates them.

Run the complete deterministic validation sequence. Stop at `rendered`.

### Task 9: Curate, publish, and review Wave 1

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-wave-1-verification.md`

**Step 1: Add failing catalog tests**

Require both IDs in the explicit production inventory, complete metadata, exactly one presentation card each, approved shelf mapping, searchable title, and kindred links. Expected presentation count becomes 20.

**Step 2: Add editorial records**

Place both books under `understand-communicate` unless their approved ledgers justify a recorded change. Write source-faithful essence/synthesis copy and kindred relationships.

**Step 3: Run frontend and repository GREEN**

```bash
pnpm --filter @infinity-notes/frontend exec vitest run src/data/book-enrichment.test.ts src/data/feed-helpers.test.ts src/pages/home.test.tsx
pnpm verify
```

Expected: PASS.

**Step 4: Commit the reviewed catalog before external publication**

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate the visual and formal book pilots"
```

**Step 5: Dry-run and apply both books sequentially**

Use `scripts/book-rewrite/publish-book.sh ways-of-seeing --dry-run`, then explicit production `--apply --bootstrap`; complete parity before applying `godel-escher-bach`. Never use `--bootstrap` if remote inventory proves the ID already exists.

**Step 6: Deploy Pages and verify live behavior**

Deploy the reviewed production frontend, then verify both shelf cards, search, direct reading, representative source figures, backlinks, mobile layout, and one real grounded chat per book. Capture visual evidence in the verification document.

**Step 7: Retrospective and commit evidence**

Record the two pilot extremes, shortcomings, and any reusable corrections. Fix shared tooling/skill with RED/GREEN tests before later waves.

```bash
git add docs/plans/2026-08-03-wave-1-verification.md
git commit -m "docs: verify the visual and formal book pilots"
```

### Task 10: Remediate Market Design without replacing valid work

**Files (private/ignored):** `examples/market-design/**`

Copy the existing private book into the release worktree without modifying the dirty main copy. Inventory its 55 concepts, 10 threads, 4 Welcome paths, quotes, images, links, and source hashes before editing.

Build coverage and claim ledgers that mark existing valid notes as retained. Independently map the source for omitted mechanisms, assumptions, qualifications, counterarguments, comparisons, and conclusions. Expand toward 30–40 total distinct threads only where the source supports them; preserve sound filenames and links where possible. Increase Welcome to 7–9 representative paths.

Run the complete per-book validation contract and produce a before/after report proving coverage gained, notes preserved, and no filler introduced. Stop at `rendered`.

### Task 11: Remediate The Book of Elon without replacing valid work

**Files (private/ignored):** `examples/the-book-of-elon/**`

Copy and inventory the existing 43 concepts, 24 threads, and 6 Welcome paths. Distinguish Musk/Jorgenson source statements from editorial inferences; an aphorism is evidence, not automatically a standalone argument.

Map missing cross-cutting claims, tensions, qualifications, and clusters. Expand toward 30–40 total distinct threads where supported, retain valid notes and exact quotes, and provide 7–9 representative Welcome paths. Produce the same before/after preservation and coverage report. Stop at `rendered`.

### Task 12: Publish and review the remediation wave

**Files:**
- Modify only if justified: `packages/frontend/src/data/book-enrichment.ts`
- Modify only if justified: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify only if justified: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-remediation-wave-verification.md`

Run focused frontend tests to prove existing shelf assignments remain exact. Dry-run and apply `market-design`, complete parity/live reading/chat, then repeat for `the-book-of-elon`. Deploy Pages only if committed editorial data or frontend code changed. Verify the homepage reflects updated Welcome/previews without duplicate cards.

If a tested catalog correction is required, commit it before publication. Commit
the verification report only after both live checks pass:

```bash
git add docs/plans/2026-08-03-remediation-wave-verification.md
git commit -m "docs: verify the remediated argument graphs"
```

Use a separate pre-publication `fix: preserve remediated book curation` commit
for any changed frontend paths; omit unchanged frontend paths entirely.

### Task 13: Author the unified House of Rothschild

**Files (private/ignored):** `examples/house-of-rothschild/**`

Execute the reusable contract with both EPUBs as one 60–90-thread presentation book and 9–12 Welcome paths. Every source, quote, visual, concept, and claim locator must retain `volume: 1|2`. The graph may synthesize across volumes, but chronological claims must not erase period-specific evidence.

Welcome must offer both chronological and thematic routes through family organization, information, sovereign finance, political access, risk, philanthropy, antisemitism, war, and institutional change. Stop at `rendered`.

### Task 14: Author The Mystery of Capital

**Files (private/ignored):** `examples/mystery-of-capital/**`

Execute the reusable contract for 30–45 threads and 7–9 paths. Challenge the claim hierarchy around formal property, representation, extralegal arrangements, fungibility, political transition, and the book's comparative evidence. Preserve diagrams only when they clarify a mechanism or source argument. Stop at `rendered`.

### Task 15: Author Hegel's World Revolutions

**Files (private/ignored):** `examples/hegels-world-revolutions/**`

Execute the reusable contract for 35–50 threads and 7–9 paths. Distinguish Bourke's historical interpretation, Hegel's positions, later receptions, and editorial synthesis. Preserve chronology without using chapter order as the thread hierarchy. Stop at `rendered`.

### Task 16: Curate, publish, and review Wave 3

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-wave-3-verification.md`

Add failing tests for three complete editorial records and an expected 23 presentation cards. Assign House and Mystery to `structures-power`, Hegel to `history`, unless a mapped central-question decision is recorded. Run focused/full tests.

Commit the reviewed catalog before publication:

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate the institutions and historical power wave"
```

Dry-run and apply in this order: `house-of-rothschild`, `mystery-of-capital`, `hegels-world-revolutions`; require complete parity before the next apply. Deploy Pages once after all three backend applies, then verify shelf/search/direct/image/mobile/chat behavior for each. Commit evidence with:

```bash
git add docs/plans/2026-08-03-wave-3-verification.md
git commit -m "docs: verify the institutions and historical power wave"
```

### Task 17: Author The Gifts of Athena

**Files (private/ignored):** `examples/gifts-of-athena/**`

Execute the reusable contract for 40–60 threads and 7–10 paths. Make the distinction and interaction between propositional and prescriptive knowledge structurally visible, including institutions, access costs, useful knowledge, technique, and industrial change. Stop at `rendered`.

### Task 18: Author The Power of Creative Destruction

**Files (private/ignored):** `examples/power-of-creative-destruction/**`

Execute the reusable contract for 45–65 threads and 8–10 paths. Treat empirical figures and policy mechanisms as evidence with appropriate captions and context; do not convert correlation or model output into stronger claims than the source makes. Stop at `rendered`.

### Task 19: Author The Technological Republic

**Files (private/ignored):** `examples/technological-republic/**`

Execute the reusable contract for 30–45 threads and 7–9 paths. Distinguish diagnosis, normative argument, institutional proposal, and historical example. Record the 2025 publication date and verify metadata against the local EPUB; do not use current-web claims as source evidence. Stop at `rendered`.

### Task 20: Author The Power Law

**Files (private/ignored):** `examples/power-law/**`

Execute the reusable contract for 35–50 threads and 7–9 paths. Separate the statistical logic of outliers from the history, institutions, incentives, networks, and personalities of venture capital. Stop at `rendered`.

### Task 21: Curate, publish, and review Wave 4

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-wave-4-verification.md`

Add RED tests for four records, 27 total presentation cards, and the new `knowledge-progress` shelf named “How Does Knowledge Become Progress?” The new shelf must have a distinct blurb/hue and exactly the three mapped titles unless mapping justifies a recorded adjustment. Assign `power-law` to `future-building` provisionally.

Run focused/full tests and commit the reviewed catalog before publication:

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate the knowledge and technological progress wave"
```

Then dry-run/apply sequentially: `gifts-of-athena`, `power-of-creative-destruction`, `technological-republic`, `power-law`. Deploy Pages and verify all four books and the new shelf, including mobile layout and visual evidence. Commit evidence:

```bash
git add docs/plans/2026-08-03-wave-4-verification.md
git commit -m "docs: verify the knowledge and technological progress wave"
```

### Task 22: Author Addiction by Design

**Files (private/ignored):** `examples/addiction-by-design/**`

Execute the reusable contract for 35–50 threads and 7–9 paths. The visual audit must examine machine interfaces, casino space, diagrams, and behavioral sequences as designed mechanisms. Link individual experience to institutional and technical structure without overstating causal claims. Stop at `rendered`.

### Task 23: Author On the Edge

**Files (private/ignored):** `examples/on-the-edge/**`

Execute the reusable contract for 35–50 threads and 7–9 paths. Reconcile distinct risk cultures and domains without treating colorful examples as universal laws. Preserve probability/calibration material accurately. Stop at `rendered`.

### Task 24: Author The Sages

**Files (private/ignored):** `examples/the-sages/**`

Execute the reusable contract for 30–45 threads and 7–9 paths. Build a comparative argument across Buffett, Soros, Volcker, and the relevant historical institutions; do not produce four disconnected biographies. Stop at `rendered`.

### Task 25: Curate, publish, and review Wave 5

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-wave-5-verification.md`

Add RED tests for three complete records and 30 total presentation cards. Provisionally assign Addiction to `structures-power` and On the Edge/The Sages to `decisions`; record mapping-based changes explicitly.

Run focused/full tests and commit the reviewed catalog before publication:

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate the risk behavior and judgment wave"
```

Then dry-run/apply sequentially: `addiction-by-design`, `on-the-edge`, `the-sages`; deploy Pages; verify shelf/search/direct/image/mobile/chat for each. Commit evidence:

```bash
git add docs/plans/2026-08-03-wave-5-verification.md
git commit -m "docs: verify the risk behavior and judgment wave"
```

### Task 26: Perform final independent specification, quality, and production review

**Files:**
- Create: `docs/plans/2026-08-03-adaptive-book-batch-final-verification.md`
- Modify as required by reviewed defects: skill, tooling, frontend tests/data, or private book artifacts

**Step 1: Run independent specification review**

Give a fresh reviewer the approved design, this plan, updated skill bundle, commit list, all wave evidence, and machine reports. Require a matrix for twelve new books plus two remediations against every acceptance condition. Fix all blocking omissions.

**Step 2: Run independent editorial/quality review**

Sample every book's root, top-level branches, deepest paths, concepts, quotes, visuals, Welcome routes, and chat. Review 100% of thread names/parents for duplicate, topic-shaped, chapter-shaped, or filler claims. For books below the normal band, review the written justification and source gap audit in full.

**Step 3: Run exact production reconciliation**

Compare the live `/api/books` catalog with the explicit frontend production inventory. Require every live ID to be curated or an explicit edition alias, every one of the 30 presentation books to render exactly once, and all twelve new IDs to have exact note/preview/search/image parity.

**Step 4: Run final tests and production smoke suite**

```bash
pnpm test:book-skill
pnpm test:booklib
pnpm test:book-rewrite
pnpm verify
git diff --check
```

Expected: PASS. Then repeat live homepage, search, representative direct reading, asset, mobile, and chat smoke checks across the complete new batch.

**Step 5: Record final evidence and commit fixes/report**

The final document lists source hashes, final concept/thread/path counts, hierarchy stats, selected visual counts, validator results, public parity counts, shelf assignments, URLs, chat evidence, independent findings, resolutions, and any non-blocking follow-up.

```bash
git add docs/plans/2026-08-03-adaptive-book-batch-final-verification.md
git commit -m "docs: verify the adaptive book publication batch"
```

If review required code, skill, or catalog fixes, commit each tested logical correction separately before the final evidence commit.

## Completion condition

The implementation is complete only when the canonical skill passes automated and fresh-agent pressure tests; all twelve new books and both remediations satisfy their source, ledger, graph, evidence, visual, rendering, curation, parity, homepage, mobile, and chat contracts; the live catalog shows 30 presentation books exactly once; every staged wave has durable verification evidence; all repository tests pass; and independent review has no unresolved release-blocking finding.
