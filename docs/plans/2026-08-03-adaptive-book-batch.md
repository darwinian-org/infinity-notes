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
- `mapped` means the complete pass-one whole-book map; `gap-audited` means a non-lead reviewer has approved the mapped ledgers for deep extraction. Pass-two deep extraction then produces or corrects the canonical section records. Final graph approval is forbidden until those pass-two records and all changed ledgers receive renewed independent approval. Reader-facing Markdown generation is the later `authored` transition.
- Waves are editorial and review cadence only, never release transactions. Each book owns an independent curation commit, remote plan/approval, apply, parity, Pages deploy, and live-verification boundary. A failed book pauses only itself; already live-verified peers remain live. Before another peer proceeds, revert or deactivate any undeployed failed-book curation so the next reviewed build neither activates nor references the failed ID.
- Draft enrichment copy may be prepared privately, but a new book cannot enter `PUBLISHED_CATALOG_IDS`, an active shelf, presentation grouping, or deployed kindred relationship before its own one-book publication sequence. Activate and commit one book, publish/parity/deploy/live-verify it end-to-end, then activate the next. Every kindred ID must resolve at that intermediate live inventory; defer reciprocal links until both endpoints are active.
- Never claim “finished,” “published,” or “live” from an upload exit code or HTTP 200 alone. Require the complete local/public/catalog/chat evidence named below.
- All books in this batch use the currently implemented monolingual schema and routes. Do not introduce the planned multilingual metadata, language subtrees, `?lang=` behavior, or language selector as if they were deployed features.
- Production mutation is blocked until Tasks 4–5 ship a non-mutating, remote-aware, persisted publication plan and plan-bound independent approval. A local-only `--dry-run`, `--bootstrap`, or apply-time remote fetch is not a substitute.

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

The fourteen artifacts must satisfy these schemas; a filename without the listed evidence is not conformance:

| Artifact | Required evidence |
|---|---|
| `source-manifest.json` | Pre-extraction skeleton followed by finalized immutable source path, byte size, SHA-256, edition and volume identity, language, ordered source-unit metadata/classifications, extraction rules, corpus hash, and text/visual handling constraints. `authorization_scopes` separately records `private_processing`, `quotation_publication`, `source_visual_publication`, and `derived_diagram_publication`, each with status, admissible evidence basis/reference, authorizer or reviewer identity/role, confirmation time, permitted scope, constraints, and expiry/review date. |
| `source-unit-map.json` | Every ordered unit's stable ID, heading, textual role, visual references, cross-unit relationships, substantive classification, and mapping status. |
| `coverage-ledger.json` | Per-unit concepts, claims, reasoning, qualifications, objections, counterarguments, examples, conclusions, textual/visual evidence, note coverage, exclusions with source-specific reasons, gaps, and unit plus aggregate `review_status`. |
| `claim-ledger.json` | Stable `claim_id`, canonical claim, proposed note identity, evidence and source-unit locators, qualifications, reasoning steps, parent ID and explicit edge relationship, distinction from neighbors, supporting concepts, disposition, `independent_review_outcome`, and status. |
| `visual-inventory.json` | Every candidate visual's unit locator, source order, context, bytes, MIME, dimensions, SHA-256, argumentative role, target concepts/threads, rights decision and basis, caption/alt text, publication decision, and disposition. |
| `chapter-map.md` | Human-readable whole-book and source-order audit tied to the frozen unit IDs, including front/back matter, cross-unit dependencies, and deliberate exclusions. |
| `concept-inventory.json` | Stable concept ID, definition, boundaries, source units, recurrence, neighboring concepts, merge/split questions, disposition, and review outcome. |
| `thread-skeleton.json` | Stable claim IDs in one rooted argument tree, source support, explicit parent-edge relationship, depth, and approval status. |
| `book-profile.json` | `source_scale`, `adaptive_depth_rationale`, `thread_planning_band` or `thread_exception`, `welcome_path_minimum`, visual/formal obligations, primary-shelf proposal, and separate editorial/independent approval objects. Each approval requires explicit status and decision, reviewer identity and role, timestamp, rationale, frozen fingerprint, reviewed artifact hashes, and the precise approved/rejected exception or `exception: null`. Unknowns remain explicitly pending. |
| `book-config.json` | Publication metadata, monolingual language, root thread, approved Welcome paths and their claims/rationales, About context, deterministic generator inputs, and the approved profile reference/hash. |
| `sections/` | Deterministic concept/thread records with stable IDs, evidence locators and hashes, reasoning, qualifications, links, selected visuals, and source-manifest binding. |
| `quote-review.json` | Every warning's quote/locator identity, resolution or specific waiver, rationale, reviewer, and disposition; blanket waivers are invalid. |
| `image-manifest.json` | Publishable asset path, bytes, SHA-256, MIME, dimensions, provenance, rights basis, accessibility text, caption, placement, and explicit publication decision. |
| `validation-report.json` | Artifact hashes, deterministic test/review results, counts, warnings and resolutions, state-transition evidence, reviewer identities where required, and final disposition. |

Validators check structural evidence and frozen hashes; humans independently judge semantic distinctness, source adequacy, rights reasoning, and exceptions. Every claim and substantive unit remains pending until its required non-lead review is recorded.

## Reusable per-book execution contract

Each book-authoring task below instantiates this contract with its exact ID, sources, planning band, and evidence focus.

### A. Freeze and inspect the source

1. Resolve each exact local source path without opening or reading its bytes. Create four separate authorization records: `private_processing`, `quotation_publication`, `source_visual_publication`, and `derived_diagram_publication`. Admissible evidence bases are limited to: (a) documented user or organization attestation that the exact copy is lawfully held and may be used for the stated scope; (b) publisher/rightsholder permission or license; (c) a documented public-domain or open-license basis; or (d) recorded counsel/legal/fair-use review appropriate to the exact intended scope. File possession, filename/provenance, or the request to process the book is never sufficient by itself.
2. `private_processing` must be affirmatively `approved` before the first byte read. If authority or scope is unknown, ambiguous, expired, denied, or insufficient, persist the blocked status, report it, ask the user or responsible organization for evidence/clarification, and stop that source before ZIP validation, size/hash reads, normalization, inspection, or extraction. The three publication scopes may remain pending during private mapping, but pending `quotation_publication` blocks public quotations, pending `source_visual_publication` blocks source-image publication, and pending `derived_diagram_publication` blocks publication of derived diagrams.
3. Immediately after private-processing approval and before ZIP validation, normalization, or extraction, create a pre-extraction `source-manifest.json` skeleton containing exact candidate identity, edition/volume, all four authorization records, text quotation handling constraints, visual handling constraints, intended transformations/publication scope, and pending byte/hash/unit/corpus fields. Bind every later source operation to this skeleton.
4. Validate the authorized EPUB with `unzip -t`, then normalize it privately through PLibrary without changing the original EPUB. Preserve the preliminary byte hash for comparison but do not mark the manifest frozen yet.
5. Review the validated extraction's spine, table of contents, front/back matter, chapter boundaries, word counts, formulas/tables, and image order. Combine only mechanically split units; do not omit substantive introductions, conclusions, appendices, dialogues, captions, notes carrying argument, or the second Rothschild volume.
6. Finalize `source-manifest.json` only after validated extraction: record byte size and SHA-256, ordered unit identities/classifications and hashes, extraction rules/tool identity, corpus fingerprint, unchanged authorization/handling records, and validation outcome. Generate `source-unit-map.json`, `chapter-map.md`, the initial `visual-inventory.json`, and a pending `book-profile.json` against that finalized fingerprint.
7. Run the source and image-manifest tests. Record `source frozen` only after private-processing authorization, extraction validation, final hashes/fingerprint, unit counts, and handling constraints are stable. Publication later checks the applicable quotation/visual/diagram authorization separately.

### B. Map every unit before synthesis

For each substantive source unit, read it in full and populate the source-unit map and coverage ledger with synopsis, role, concepts, mechanisms, claims, complete reasoning, qualifications, objections/replies, counterarguments, examples, conclusions, textual/visual evidence anchors, cross-unit dependencies, gaps, and source-specific exclusions. Maintain `concept-inventory.json` and a provisional `thread-skeleton.json` in parallel. Run unit mapping in bounded groups; never ask one context window to infer a whole large book from summaries. Aggregate mapping cannot pass while a substantive unit is pending, disputed, or weakly covered.

### C. Synthesize, deduplicate, and run the pass-one gap audit

1. Reconcile unit candidates into canonical concepts and claim-ledger entries.
2. Build one root, normally 6–9 top-level claims, and a 2–4-level supports/elaborates hierarchy.
3. Record why every neighboring claim differs; concepts define things, while threads make claims.
4. Run a fresh non-lead independent gap review against the frozen manifest, book profile, source-unit map, coverage ledger, concept inventory, claim ledger, provisional thread skeleton, and visual inventory. It must identify missing reasoning, qualifications, objections/replies, counterarguments, cross-unit synthesis, visual arguments, duplicate claims, chapter-shaped threads, weak parent relationships, underrepresented periods/voices/formal work, and unsupported exclusions or exceptions.
5. Resolve every blocker. Record a pass-one `gap-audited` decision and per-claim `independent_review_outcome`, bound to the exact artifact hashes. This is permission to begin pass-two deep extraction, not final graph approval and not permission to generate reader-facing notes.

### D. Complete pass-two deep extraction, then approve and generate the graph

1. Re-read every source unit in order with the gap-audited ledgers open. Expand or correct concepts, claims, reasoning, qualifications, objections, examples, exclusions, cross-unit dependencies, and visual roles. Capture the smallest self-contained evidence that supports each material claim and produce deterministic `sections/` records with stable IDs, source locators, source hashes, and approved relationships.
2. New or changed claims must re-enter the claim ledger and distinctness discipline. When pass two changes the graph, profile, coverage, exception, visual obligation, or evidence boundary, return to mapping and a fresh non-lead gap review; never smuggle the discovery into a note.
3. Only after pass two is complete, close every unit and aggregate review status, rerun independent review over the final artifact hashes, and record both editorial and independent approvals in `book-profile.json`. Each approval object explicitly records status, decision, reviewer identity and role, timestamp, rationale, frozen fingerprint, all reviewed artifact hashes, and the exact exception approved/rejected or `exception: null`; a missing field remains pending. Set `graph approved` only when the final claim ledger, concept inventory, thread skeleton, visual inventory, sections, and profile are approved together. Then freeze `book-config.json` with publication metadata, monolingual language, root, approved Welcome claims/paths/rationales, About context, generator inputs, and the exact approved profile hash.
4. Generate reader-facing Markdown only from those final approved pass-two records and the frozen config. Concept notes require a bounded definition, meaningful inline links, source-grounded examples, why-it-matters reasoning, and only visuals that do argumentative work. Thread notes require a distinct claim, exact parent, multiple reasoning steps, meaningful concept links, material qualifications, and evidence for each step. Never hand-fix generated Markdown without changing its canonical input.
5. For every quotation, validate exact normalized substring, complete grammatical and semantic thought, qualifications, correct speaker/voice, surrounding context, concise separate reader-facing attribution, locator, and deterministic hash. Resolve every boundary, shortness, punctuation, repetition, or citation warning individually in `quote-review.json`; rendered quotation marks must enclose source prose only.

### E. Reconcile boundaries, links, and visuals

Run the concept/thread boundary review, semantic-duplicate review, reserved-name normalization, exact link resolution, backlink usefulness, concept-in-argument usage, orphan prevention, quote review, image selection, captions, alt text, provenance, rights classification, non-duplicative placement, and source-sequence preservation. Finalize `quote-review.json` and `image-manifest.json` from that review; every warning and candidate visual has an explicit disposition. A selected visual must have an explicit publication basis. If an essential visual cannot lawfully publish, investigate a permitted source, an original rights-cleared diagram that faithfully preserves structure, or an accessible textual substitute that preserves the actual argument; otherwise leave the book blocked. AI-generated art is decoration/editorial illustration only and may never impersonate or replace source evidence.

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

Run the production-mode frontend locally against the rendered staging tree and inspect the DOM at desktop and mobile widths. Verify quote/citation semantic separation, Welcome paths, breadcrumbs, backlinks, dictionary entries, deep stacks, every selected visual's route/MIME/order/caption/alt text/responsive behavior, and no private provenance in reader-facing output. Record screenshots where layout or visual sequence carries evidence; structural validators alone do not set `rendered`.

### G. Compose the Welcome page and editorial record

Choose at least the profile's minimum number of intellectually representative reading paths. Paths must span the root argument, major branches, tensions, and the book's characteristic visual or formal reasoning. Generate or exhaustively reconcile `About.md` against the exact edition, editorial method, and complete concept/thread inventories.

Prepare draft enrichment privately, but activate exactly one book per release unit: add/update that book's frontend enrichment record, one approved primary shelf, `PUBLISHED_CATALOG_IDS` entry, edition grouping where applicable, resolvable kindred IDs, year, essence, and synthesis. Do not activate or deploy a wave peer. Every kindred target must exist in the current intermediate production inventory; defer links or reciprocity to a later book activation if necessary. Compare current live `/api/books` with the currently deployed inventory, then compare the intended post-apply inventory with the one-book curation diff. Run catalog-completeness, exact shelf-mapping, presentation grouping, kindred, feed, homepage rendering, production frontend build, and full repository tests. Commit the one-book activation before its R2 apply, but do not deploy that frontend build until this book's content parity passes.

For every one-book activation, run at minimum:

```bash
pnpm --filter @infinity-notes/frontend exec vitest run src/data/book-enrichment.test.ts src/data/feed-helpers.test.ts src/pages/home.test.tsx
pnpm --filter @infinity-notes/frontend build
pnpm verify
```

### H. Plan, approve, apply, and verify publication

1. Run `publish-book.sh <id> --dry-run` only as a supplemental local inventory. It is local-only and cannot authorize mutation.
2. Use the Task 5 remote-aware, non-mutating planner and persist `book-build/publication-plan.json`. The plan identity must include `schema_version`, `plan_author` identity and role, positional `book_id`, `meta_id`, explicit `environment_id`, `bucket`, `prefix`, `worker_rebuild_target`, `created_at`, `remote_observed_at`, `freshness_policy`, source/image manifest hashes, local canonical inventory hash, target git commit/build identity, and a proven first-publish boolean. The positional ID, `book_id`, `meta_id`, local directory identity, and remote prefix identity must all agree.
3. Persist a complete remote prefix inventory or authoritative export, not previews alone: raw notes and metadata; active asset manifest and every active asset; derived hydrated notes; previews; search index; shared catalog entries/references; all book-scoped control, activation, prune, and recovery markers; and any other object under the book prefix. Record sorted keys, bytes, content hashes and ETags/version IDs where available, observation source/command, and the shared-object slices relevant to this book. From that complete observation compute exact stale raw, asset, derived, control, and orphan keys. Unknown objects or an incomplete/expired observation block the plan.
4. Export recoverable copies of affected raw notes, metadata, active asset manifest/assets, derived notes/previews/search/catalog, book-scoped controls, and the matching frontend release. Persist their hashes plus the tested restore procedure in the release dossier.
5. A reviewer other than the plan author compares the complete remote-aware plan with the local dry run, authorization scopes, manifests, backups, one-book curation diff, identities, target, and freshness. Persist `book-build/publication-plan-approval.json` with reviewer identity/role, timestamp, decision, rationale, exact plan SHA-256, environment/target identity, and permitted exception or `null`. Any unknown/incomplete/stale remote state, identity mismatch, drift, unsafe path, unapproved quotation/visual/diagram use, missing recovery data, orphan, or discrepancy blocks apply.
6. Apply with `publish-book.sh <id> --apply --plan <absolute-plan> --approval <absolute-approval>`. Before its first mutation, apply must verify positional ID equals plan `book_id` and metadata ID; recompute every local/metadata/asset/manifest hash; re-observe the same complete remote prefix and shared-object slices; verify environment, bucket, prefix, Worker/rebuild target, plan/approval hash, timestamps/freshness, ETags/versions where available, control markers, and exact remote inventory; and refuse any drift, missing object, new orphan, or unknown key. `--bootstrap` never bypasses planning and is permitted only when the approved complete observation proves first publication; it is prohibited for existing IDs.
7. Apply one book at a time: write the recovery marker, upload approved inactive assets, upload the canonical raw notes and metadata, prune only reviewed stale raw/asset/control keys, atomically activate the asset manifest, rebuild the Worker, prune only reviewed stale derived keys, then clear the marker only after synchronized success. A failure pauses this book only and preserves the marker/evidence; do not deploy its curation. Previously live-verified peers remain live. Revert/deactivate the failed book's undeployed activation before preparing any later peer's Pages build.
8. Prove exhaustive parity: normalized `meta.json`; raw note paths and normalized bodies; active asset paths/bytes/SHA-256/MIME; absence of removed raw/asset/derived/control/orphan keys; preview, hydrated-note, search-index, and canonical note path/count agreement; correct catalog metadata/count; and exact live `/api/books` versus the one-book committed curated inventory including edition aliases. Retain both complete inventories, identities, hashes/ETags, mismatches, and the final report.
9. After this book's content parity passes, rebuild from its exact reviewed curation commit, record the build identity, and deploy that one-book frontend activation through production Cloudflare Pages even when a remediation did not change curation. Prove production serves that build, not a preview or stale commit; no unapplied peer may appear.
10. Run the complete live matrix for this book with fresh requests and desktop/mobile browser evidence: Worker health/chat readiness; catalog; exactly one intended homepage shelf card and no uncategorized fallback; homepage search by title/author/essence/relevant terms; edition routes; Welcome and every curated path; representative root/deep thread/concept/source-heavy notes; breadcrumbs/children/backlinks/dictionary; all selected visuals; mobile layout/navigation; book-local search excluding removed paths; and a real substantive streamed chat response for this specific book.
11. Record URLs, timestamps, hashes/counts, build/deployment IDs, test results, chat evidence, and screenshots immediately in the verification document and commit this book's evidence before activating the next book. On apply, rebuild, parity, Pages, or live failure, stop this book and execute its recorded stage-appropriate restore; rerun parity and the full live matrix against the restored state. Before another ready peer proceeds, commit a tested revert/deactivation of the paused ID if its activation was committed; the next independent curation diff and build must neither activate nor reference it. Only then may this book set `published` and `live verified`.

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
- Modify only for conformance fixes: `docs/plans/2026-08-03-adaptive-book-batch.md`

**Step 1: Read the updated skill as the operating authority**

The primary implementing agent must reread the active `SKILL.md` and all three active reference files completely after Task 2. Do not rely on memory of the draft or design.

**Step 2: Audit the implementation plan**

Create a requirement-by-requirement table mapping routing, source freeze, all fourteen artifacts, two-pass mapping, adaptive depth, independent review, quotes, visuals, remediation, Welcome/About, render, curation, remote-aware plan/apply, exact parity, Pages, live chat, rollback, and current monolingual scope to this plan's exact sections and tasks. The updated skill is authoritative: resolve mismatches in this plan, never by weakening the skill, and do not process a source while the table has an open item.

**Step 3: Verify the prerequisite boundary**

```bash
pnpm test:book-skill
git status --short
git diff --check
```

Expected: the test passes; only the conformance document and this conformance patch are uncommitted; no observed private EPUB-derived artifact or user-source/private-example modification/staging exists in the release worktree; and the source-processing boundary remains closed. Record the implementing agent's attestation about source reads separately, without claiming filesystem-access proof when no access audit exists.

**Step 4: Commit conformance evidence**

```bash
git add docs/plans/2026-08-03-book-batch-skill-conformance.md docs/plans/2026-08-03-adaptive-book-batch.md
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
- Modify: `scripts/book-rewrite/publish-book.test.mjs`
- Modify: `package.json`

**Step 1: Write compatibility tests before porting**

Extend the upstream generator tests so they use the current section schema, rich evidence objects, image objects, multiline quotes, complete reading-path claims, aliased links, reserved-name handling, and current renderer output. Add a test that rejects the old `run-audit.mjs` dependency on missing `audit-quote-integrity.mjs`.

Also add a publisher characterization test proving the existing `--dry-run` makes no remote reads and therefore cannot know actual previews, stale raw/derived keys, or recovery state. Name that limitation explicitly so Task 5 cannot mistake dry-run output for a publication plan. Inspect the current publisher and its tests rather than assuming flag behavior.

With respect to publication tooling, Task 4 changes only the characterization test; do not modify `publish-book.sh` or implement remote planning/apply behavior here. Task 5 owns that RED/GREEN implementation.

**Step 2: Run RED**

```bash
node --test scripts/booklib/*.test.mjs
node --test scripts/book-rewrite/publish-book.test.mjs
```

Expected: generator tests FAIL because the selected generators are not present; the publisher characterization passes and documents the remote-plan gap.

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
git add package.json scripts/booklib scripts/book-rewrite/publish-book.test.mjs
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
- Create: `scripts/book-rewrite/publication-plan.schema.json`
- Create: `scripts/book-rewrite/publication-plan.mjs`
- Create: `scripts/book-rewrite/publication-plan.test.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Modify: `scripts/book-rewrite/publish-book.test.mjs`
- Modify: `package.json`

**Step 1: Write failing fixtures and tests**

Cover: missing source unit; unreasoned exclusion; claim without evidence; duplicate canonical claim; topic/chapter-shaped placeholder without editorial disposition; multiple roots; top-level count outside 6–9 without justification; depth outside 2–4; fewer than seven Welcome paths; below-thirty graph without justification and independent approval; visually essential source unit with no selected visual or explicit exclusion; source/image manifest hash drift; incomplete approval objects or stale reviewed hashes; and a valid large-book fixture.

For publication planning, use a fake Wrangler/R2 fixture and write failing tests that require a non-mutating planner to persist:

- `schema_version`, `plan_author` identity/role, positional `book_id`, `meta_id`, local book identity, `environment_id`, `bucket`, `prefix`, `worker_rebuild_target`, `created_at`, `remote_observed_at`, `freshness_policy`, target commit/build identity, source/image manifest hashes, and first-publish status;
- exact local metadata/note/asset inventories with paths, destination keys, normalized hashes, bytes/MIME, authorization scope decisions, and one canonical local inventory hash; and
- a complete remote prefix inventory or authoritative export covering raw notes/metadata, asset activation manifest/assets, hydrated notes, previews, search, book-relevant catalog slices, control/activation/prune/recovery markers, and unknown/orphan objects, with hashes plus ETags/version IDs where available.

Test computed stale raw/asset/derived/control keys and orphan detection. Test that ambiguous listing/get errors, partial pagination, missing shared-object slices, unknown objects, mismatched positional/book/meta IDs, environment/bucket/prefix/Worker targets, missing plan-author identity/role, invalid creation/observation times, or an observation outside its freshness policy fail closed rather than becoming an empty or approval-capable plan.

Write publisher tests that refuse `--apply` when the plan or independent approval is absent, unknown, rejected, written by the plan author, hash-stale, stale by time policy, identity/target-mismatched, locally drifted, remotely drifted, recovery/control-marker-drifted, rights-scope-incomplete for selected public material, orphaned/unknown, or unsafe. Require apply to re-observe and compare the complete remote prefix plus catalog/shared slices before its first write, including hashes and ETags/versions where available. Test that `--bootstrap` cannot bypass the plan and is rejected for an existing book.

**Step 2: Run RED**

```bash
node --test scripts/booklib/validate-ledgers.test.mjs scripts/booklib/make-welcome.test.mjs
node --test scripts/book-rewrite/publication-plan.test.mjs scripts/book-rewrite/publish-book.test.mjs
```

Expected: FAIL on unimplemented ledger/adaptive Welcome behavior and the missing remote-aware plan/apply gate.

**Step 3: Implement the minimum durable gates**

Make the mapping workflow produce `source-unit-map.json`, `coverage-ledger.json`, `claim-ledger.json`, and `visual-inventory.json` candidates before synthesis. Require an explicit independent-review block before `--release` passes. Keep semantic review visible as signed evidence; do not pretend string similarity proves intellectual distinctness.

Make Welcome generation consume approved paths rather than inventing paths solely from thread order. Each path stores its representative claim IDs and rationale.

**Step 4: Implement the non-mutating remote-aware plan and plan-bound apply**

Implement `publication-plan.mjs` as a read-only command that uses the explicit `environment_id`, bucket, prefix, Worker/rebuild target, canonical public book directory, manifests, full R2 prefix listing/export, and book-relevant shared catalog state to write a schema-validated plan with all named identity/author/time fields, local inventories, complete remote observation, hashes/ETags/versions, computed stale/orphan sets, and freshness policy required above. It must not write R2, call rebuild, or deploy. A confirmed first publish is an explicit result of a complete successful absence observation across raw, asset, derived, catalog, and control state, never the consequence of an error or `--bootstrap` flag.

Require a separate `publication-plan-approval.json` with a non-author reviewer identity/role, timestamp, `approved` decision, rationale, environment/target, exact plan SHA-256, and exception or `null`. Change `publish-book.sh --apply` to require `--plan` and `--approval`, verify positional/plan/meta/local/remote identities, recalculate canonical local/metadata/asset/manifest hashes, re-observe the same complete prefix plus shared catalog slices, enforce observation freshness, and compare keys/hashes/ETags/versions/control state before writing the recovery marker. Fail closed on any difference, partial observation, new orphan, or unknown key. Preserve local `--dry-run` as supplemental output and clearly label it `LOCAL-ONLY`; it never creates an approval-capable plan. Existing IDs may never use `--bootstrap`, and bootstrap for a proven first publish does not relax any plan, approval, backup, authorization, or hash check.

Use this exact pre-apply pattern after GREEN:

```bash
node scripts/book-rewrite/publication-plan.mjs --book "<absolute-book-dir>" --output "<absolute-book-dir>/book-build/publication-plan.json"
# A non-lead reviewer writes publication-plan-approval.json bound to the plan SHA-256.
bash scripts/book-rewrite/publish-book.sh <id> --dry-run
bash scripts/book-rewrite/publish-book.sh <id> --apply --plan "<absolute-book-dir>/book-build/publication-plan.json" --approval "<absolute-book-dir>/book-build/publication-plan-approval.json"
```

Until both focused publication test suites pass and an actual plan has independent approval, every wave remains publication-blocked.

**Step 5: Run GREEN and regression tests**

```bash
pnpm test:booklib
pnpm test:book-rewrite
pnpm verify
```

Expected: PASS.

**Step 6: Commit**

```bash
git add package.json scripts/booklib scripts/book-rewrite/publication-plan.schema.json \
  scripts/book-rewrite/publication-plan.mjs scripts/book-rewrite/publication-plan.test.mjs \
  scripts/book-rewrite/publish-book.sh scripts/book-rewrite/publish-book.test.mjs
git commit -m "feat: enforce book ledgers and reviewed publication plans"
```

### Task 6: Freeze the twelve-book source inventory

**Files (private/ignored):**
- Create: `examples/.book-batch/book-build/batch-source-manifest.json`
- Create per new book: `examples/<id>/meta.json`
- Create per new book: `examples/<id>/book-build/source-manifest.json`
- Create per new book: `examples/<id>/book-build/source-unit-map.json`
- Create per new book: `examples/<id>/book-build/visual-inventory.json`
- Create per new book: `examples/<id>/book-build/chapter-map.md`
- Create per new book: `examples/<id>/book-build/book-profile.json`

**Step 1: Resolve exactly thirteen EPUB files into twelve presentation books**

Use the filenames supplied by the user only to resolve exact candidate paths without opening them. `house-of-rothschild` has two ordered source volumes; every other ID has one source. Reject an ambiguous glob, missing file, or duplicate path without opening candidates. Initialize a private batch-manifest record for every candidate with separate pending `private_processing`, `quotation_publication`, `source_visual_publication`, and `derived_diagram_publication` authorizations.

**Step 2: Establish the private-processing authorization gate**

For each exact source, accept only a documented lawful-copy user/organization attestation, publisher/rightsholder permission/license, public-domain/open-license basis, or recorded counsel/legal/fair-use review appropriate to the scope. Record status, evidence basis/reference, authorizer or reviewer identity/role, confirmation time, permitted scope, constraints, and expiry/review date for all four scopes. File possession, filename/archive provenance, or the user's processing request alone is insufficient. If private-processing authority is missing or ambiguous, record the blocker, report it, and ask the user/responsible organization for the missing evidence; do not inspect size, hash, ZIP contents, or source structure. The other scopes may remain pending but block their corresponding public output.

**Step 3: Create pre-extraction source-manifest skeletons**

Immediately after `private_processing.status: approved` and before the first byte read, create each per-book `source-manifest.json` skeleton. Include candidate path/identity, presentation ID, edition/volume metadata known without source inspection, all four authorization objects, text quotation and visual handling constraints, intended transformations, normalization target, and pending byte-size/hash/ZIP/unit/corpus fields. For the private batch manifest, record `source_count: 13` and `presentation_count: 12`; counts never imply authorization or intake eligibility.

**Step 4: Validate, normalize privately, and inspect structure**

For eligible sources, reject a zero-byte or failed ZIP only after the skeleton exists, then use `/Users/pureicis/dev/plibrary/.venv/bin/python` and PLibrary's `ingest_epub` for text and image extraction into private staging under `/Users/pureicis/dev/plibrary/books`. Copy normalized units/assets mechanically into ignored release-worktree book directories. Review the EPUB spine/TOC and validated extraction before creating explicit unit maps. Never normalize or inspect a blocked source while another source proceeds.

For the Rothschild books, prefix stable unit IDs with `v1-` or `v2-` and preserve volume metadata in every downstream locator.

**Step 5: Finalize immutable manifests after validated extraction**

After validated extraction, finalize byte size/SHA-256, ZIP result, ordered unit metadata/hashes/classifications, extraction tool/rules, corpus fingerprint, authorization scopes, and handling constraints in each source manifest. Generate the source-unit/chapter/visual artifacts only from that finalized identity. Run the current source/image manifest tools and verify no public note path includes `notes/source`.

**Step 6: Gate and record**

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

Run the complete deterministic validation sequence. Stop at `rendered`; do not publish before Task 9 activates and commits this book's one-book curation diff.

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

Wave 1 is a cadence label. Complete these release units in order; a paused unit does not roll back an already live-verified unit.

**Step 1: Activate and publish `ways-of-seeing` only**

Add RED tests for exactly 19 presentation cards, a complete/searchable `ways-of-seeing` record under `understand-communicate` unless its approved profile records a different shelf, and no active `godel-escher-bach` record. Kindred IDs must resolve within the 19-book inventory. Add the one record and inventory entry, run focused frontend tests plus `pnpm verify`, and commit only this activation:

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate ways of seeing"
```

Execute contracts G–H for `ways-of-seeing` through remote plan/approval, apply, exact parity, deployment of this 19-book Pages build, and its complete live matrix. Append and commit its evidence before continuing:

```bash
git add docs/plans/2026-08-03-wave-1-verification.md
git commit -m "docs: verify ways of seeing publication"
```

**Step 2: Activate and publish `godel-escher-bach` only after Step 1 live-verifies or is fully restored and deactivated**

On the nominal successful path, add RED tests for exactly 20 presentation cards and the new complete/searchable `godel-escher-bach` record. Activate only this second ID; now-safe reciprocal kindred links may be added because both endpoints resolve. If Ways is paused/deactivated and GEB is independently rescheduled first, test current deployed count plus one (19), omit every Ways reference, and record the cadence deviation; Ways later becomes the 20th card. Run focused frontend tests plus `pnpm verify`, then commit:

```bash
git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts packages/frontend/src/pages/home.test.tsx
git commit -m "feat: curate godel escher bach"
```

Execute contracts G–H for `godel-escher-bach` through its independent plan/approval, apply, parity, deployment of the tested intermediate Pages build (20 books nominally; 19 only under the recorded paused-Ways path), and live matrix. Append and commit its evidence:

```bash
git add docs/plans/2026-08-03-wave-1-verification.md
git commit -m "docs: verify godel escher bach publication"
```

**Step 3: Pilot retrospective**

Compare the two pilot extremes only after both individual records are live verified. Record shortcomings and fix shared tooling/skill with RED/GREEN tests before later books. If the second book pauses, retain the valid 19-book deployment and report its separate blocker.

### Task 10: Remediate Market Design without replacing valid work

**Files (private/ignored):** `examples/market-design/**`

Copy the existing private book into the release worktree without modifying the dirty main copy. Freeze the exact source, then inventory its 55 concepts, 10 threads, 4 Welcome paths, quotes, images, links, source hashes, current remote raw/derived/asset inventories, catalog record, and live route state before editing. Preserve a recoverable local and public baseline.

Reverse-map every existing note into the source-unit, coverage, concept, claim, thread, visual, and quote records, marking valid notes as retained and approvals pending. Independently map the source for omitted mechanisms, assumptions, qualifications, counterarguments, comparisons, and conclusions. Expand toward 30–40 total distinct threads only where the source supports them; preserve sound filenames and links where possible. Increase Welcome to 7–9 representative paths.

Run the complete per-book validation contract and produce a before/after report proving coverage gained, notes preserved, and no filler introduced. Stop at `rendered`.

### Task 11: Remediate The Book of Elon without replacing valid work

**Files (private/ignored):** `examples/the-book-of-elon/**`

Copy and freeze the exact source, then inventory the existing 43 concepts, 24 threads, 6 Welcome paths, quotes, assets, local graph, current remote raw/derived/asset inventories, catalog record, and live route state. Preserve a recoverable baseline. Reverse-map every existing note into all applicable ledgers with approvals pending. Distinguish Musk/Jorgenson source statements from editorial inferences; an aphorism is evidence, not automatically a standalone argument.

Map missing cross-cutting claims, tensions, qualifications, and clusters. Expand toward 30–40 total distinct threads where supported, retain valid notes and exact quotes, and provide 7–9 representative Welcome paths. Produce the same before/after preservation and coverage report. Stop at `rendered`.

### Task 12: Publish and review the remediation wave

**Files:**
- Modify only if justified: `packages/frontend/src/data/book-enrichment.ts`
- Modify only if justified: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify only if justified: `packages/frontend/src/pages/home.test.tsx`
- Create: `docs/plans/2026-08-03-remediation-wave-verification.md`

Complete `market-design` end-to-end before starting `the-book-of-elon`. For `market-design`, run focused tests proving its existing active inventory, shelf, metadata, grouping, and kindred IDs remain exact. If correction is required, commit only that correction as `fix: preserve market design curation`; otherwise record the reviewed existing curation commit. Execute contract H with a complete new remote plan/approval (`--bootstrap` prohibited), apply, parity, the exact reviewed Pages deploy, and the complete Market Design live matrix. Commit its evidence immediately:

```bash
git add docs/plans/2026-08-03-remediation-wave-verification.md
git commit -m "docs: verify remediated market design"
```

After Market Design live-verifies—or, if it fails, after its content is restored, its undeployed correction is reverted/deactivated, and its blocker is durably recorded—repeat the full curation review, any isolated `fix: preserve book of elon curation` commit, independent remote plan/apply, parity, Pages deploy, and live matrix for `the-book-of-elon`; commit its evidence separately:

```bash
git add docs/plans/2026-08-03-remediation-wave-verification.md
git commit -m "docs: verify remediated book of elon"
```

A failed remediation pauses only that ID. It cannot alter or roll back the already verified peer, and the next ID may proceed only from an independently reviewed frontend state that does not depend on the paused change.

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

Wave 3 is three independent release units:

| Order | Activate only | Expected presentation count | Provisional shelf | Curation commit |
|---:|---|---:|---|---|
| 1 | `house-of-rothschild` | 21 | `structures-power` | `feat: curate house of rothschild` |
| 2 | `mystery-of-capital` | 22 | `structures-power` | `feat: curate mystery of capital` |
| 3 | `hegels-world-revolutions` | 23 | `history` | `feat: curate hegels world revolutions` |

For each row, in order: write RED tests for exactly that intermediate count and record; activate only that book in enrichment, shelf, and `PUBLISHED_CATALOG_IDS`; keep every kindred relation resolvable at that count; run focused/full frontend tests and `pnpm verify`; and commit the isolated curation using the listed message. Then execute contracts G–H through its complete remote plan/approval, apply, exact parity, deployment of that intermediate Pages build, and complete live matrix. Append and commit that book's live evidence before the next row using `docs: verify <book-id> publication`; on failure, instead commit blocker/rollback evidence and a tested revert/deactivation before a later ready row proceeds.

Do not commit or deploy records for later rows. If a row pauses, its already live-verified predecessors remain deployed; a later independently ready row may proceed only without activating or referencing the paused ID.

The table counts are the nominal successful listed order. If a paused ID is deliberately skipped, the next independent activation must test `current deployed presentation count + 1`, document the deviation, and omit the paused ID; the nominal final count is reached only when the paused book later completes its own release unit.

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

Wave 4 is four independent release units:

| Order | Activate only | Expected presentation count | Active shelf expectation after this activation | Curation commit |
|---:|---|---:|---|---|
| 1 | `gifts-of-athena` | 24 | Create `knowledge-progress` / “How Does Knowledge Become Progress?” with exactly Gifts; distinct blurb/hue | `feat: curate gifts of athena` |
| 2 | `power-of-creative-destruction` | 25 | `knowledge-progress` contains exactly Gifts and Creative Destruction | `feat: curate power of creative destruction` |
| 3 | `technological-republic` | 26 | `knowledge-progress` contains exactly its three mapped books | `feat: curate technological republic` |
| 4 | `power-law` | 27 | Activate Power Law under `future-building` provisionally; knowledge shelf remains its approved three | `feat: curate power law` |

For each row, write RED tests for that exact intermediate count, shelf contents, complete/searchable record, and resolvable kindred IDs. Activate and commit only the row's ID, run focused/full frontend tests plus `pnpm verify`, then execute contracts G–H through its independent complete remote plan/approval, apply, exact parity, deployment of that intermediate Pages build, and complete live matrix including mobile/visual evidence. Append and commit the book's live evidence before the next row using `docs: verify <book-id> publication`; on failure, instead commit blocker/rollback evidence and a tested revert/deactivation before a later ready row proceeds.

Do not encode the eventual three-book knowledge shelf in the 24- or 25-book inventories. Defer reciprocal kindred links until their targets are active. A paused row affects only itself; already verified counts remain live.

The table counts and shelf contents are the nominal successful listed order. If a paused ID is deliberately skipped, the next independent activation must test `current deployed presentation count + 1`, derive shelf contents only from active IDs, document the deviation, and omit the paused ID; the nominal final state is reached when that book later completes.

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

Wave 5 is three independent release units:

| Order | Activate only | Expected presentation count | Provisional shelf | Curation commit |
|---:|---|---:|---|---|
| 1 | `addiction-by-design` | 28 | `structures-power` | `feat: curate addiction by design` |
| 2 | `on-the-edge` | 29 | `decisions` | `feat: curate on the edge` |
| 3 | `the-sages` | 30 | `decisions` | `feat: curate the sages` |

For each row, write RED tests for that exact intermediate count, shelf state, complete/searchable record, and resolvable kindred IDs; record any mapping-based shelf change. Activate and commit only that ID, run focused/full frontend tests plus `pnpm verify`, then execute contracts G–H through its complete remote plan/approval, apply, exact parity, deployment of that intermediate Pages build, and full live matrix. Append and commit the book's live evidence before the next row using `docs: verify <book-id> publication`; on failure, instead commit blocker/rollback evidence and a tested revert/deactivation before a later ready row proceeds.

Never activate the 29th or 30th presentation while its content remains unapplied. A paused row affects only itself and does not undo an already live-verified intermediate inventory.

The table counts are the nominal successful listed order. If a paused ID is deliberately skipped, the next independent activation must test `current deployed presentation count + 1`, document the deviation, and omit the paused ID; the nominal count of 30 is reached only after every release unit completes.

### Task 26: Perform final independent specification, quality, and production review

**Files:**
- Create: `docs/plans/2026-08-03-adaptive-book-batch-final-verification.md`
- Modify as required by reviewed defects: skill, tooling, frontend tests/data, or private book artifacts

**Step 1: Run independent specification review**

Give a fresh reviewer the approved design, this plan, updated skill bundle, commit list, all wave evidence, and machine reports. Require a matrix for twelve new books plus two remediations against every acceptance condition. Fix all blocking omissions.

**Step 2: Run independent editorial/quality review**

Sample every book's root, top-level branches, deepest paths, concepts, quotes, visuals, Welcome routes, and chat. Review 100% of thread names/parents for duplicate, topic-shaped, chapter-shaped, or filler claims. For books below the normal band, review the written justification and source gap audit in full.

**Step 3: Run exact production reconciliation**

Compare the live `/api/books` catalog with the explicit frontend production inventory. Require every live ID to be curated or an explicit edition alias, every one of the 30 presentation books to render exactly once, and all twelve new IDs plus both remediations to have exact metadata/raw-note/asset/preview/hydrated-note/search/catalog parity and verified stale-object absence.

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
