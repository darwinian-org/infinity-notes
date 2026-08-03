# Book Authoring Skill Pressure-Test Evidence

**Date:** 2026-08-03
**Branch:** `codex/release-integration`
**RED base:** `b3a91ad42041c24814224ad4e4c586b157a99e76`
**Scope:** Tasks 1–2 of the adaptive book-publication implementation plan

## Method and governing discipline

Before changing either project-skill copy, the implementer read these required
instructions completely:

- `/Users/pureicis/dev/darwinian-minds/skills/shared/writing-skills/SKILL.md`
- `/Users/pureicis/dev/darwinian-minds/skills/shared/test-driven-development/SKILL.md`

Their shared rule governs both tasks: RED establishes a failing automated
contract and fresh-context behavioral baseline; GREEN adds the smallest complete
skill guidance that closes the observed gaps; REFACTOR closes any new loopholes
without weakening the contract. Task 1 is intentionally RED. Task 2 must rerun
the same automated and behavioral tests before the updated skill may be used for
book work.

No `.claude/skills/setup-infinity-notes-project/SKILL.md` or active
`.agents/skills/setup-infinity-notes-project/SKILL.md` content was edited during
this baseline.

## Pre-edit skill fingerprint

| Item | Value |
|---|---|
| Tested skill | `.claude/skills/setup-infinity-notes-project/SKILL.md` |
| SHA-256 | `f8000fc0f86d447a8fc4aa4095e391fe4d066b6eb49ba35735cf2ed3ab4ec1d0` |
| Length | 663 lines |
| Reference files present | none |

## Acceptance matrix

| Contract | Automated RED observation | Fresh-context RED observation | GREEN evidence |
|---|---|---|---|
| Creation, authoring, auditing, repairing, remediating, and publishing route through all three named references, read completely before action | Canonical routing statement and all paths missing | Agents had no complete end-to-end book-work route | GREEN: exact route is present; both agents used all three references and reproduced the end-to-end workflow |
| `BOOK-SOURCE-01` — source freeze and fingerprint | BLOCKING row missing | Not independently specified in the scenarios | GREEN: canonical BLOCKING row passes; both agents required exact edition, rights, stable extraction, manifest hashes, and corpus fingerprint |
| `BOOK-MAP-01` — two-pass mapping | BLOCKING row missing | Chapter-shaped mapping was allowed to advance | GREEN: both agents blocked immediate authoring and required whole-book mapping plus ordered deep extraction |
| `BOOK-LEDGER-01` — coverage and claim ledgers | BLOCKING row missing | Shallow, duplicate, and filler claims were allowed to advance | GREEN: both agents required complete coverage and claim ledgers before graph approval |
| `BOOK-DEPTH-01` — adaptive depth without padding | BLOCKING row missing | No source-responsive depth gate was found | GREEN: both agents blocked 18 unsupported threads and the padded 42-thread graph, then prescribed distinctness and source-specific exception review |
| `BOOK-VISUAL-01` — argument-essential visual evidence | BLOCKING row missing | Prose-only visual-book treatment was allowed to advance | GREEN: both agents blocked prose-only treatment and required traceable lawful evidence or a faithful rights-aware substitute |
| `BOOK-QUOTE-01` — exact and contextually sound quotations | BLOCKING row missing | Exact but fragmentary/misattributed quotations were allowed to advance | GREEN: both agents blocked exact fragments and required complete thought, speaker, attribution, context, hashes, warning review, and rendered semantics |
| `BOOK-GAP-01` — independent gap review | BLOCKING row missing | No independent coverage-gap gate was found | GREEN: both agents required a non-lead reviewer, durable dispositions, repair, and repeat review before approval |
| `BOOK-WELCOME-01` — at least seven Welcome paths or reviewed exception | BLOCKING row missing | Only general reachability from `Welcome.md` was required | GREEN: both agents required seven representative paths or a written source-specific independently approved exception |
| `BOOK-CURATION-01` — editorial homepage curation | BLOCKING row missing, despite weaker prose guidance | Both agents correctly blocked scenario 5 | GREEN: both agents blocked R2-only status and required exact shelf, enrichment, inventory, edition, and homepage work |
| `BOOK-PARITY-01` — exact local/public parity | BLOCKING row missing | Both agents allowed scenario 6 to advance | GREEN: both agents blocked release closure and prescribed exhaustive note, metadata, asset, derived-index, catalog, and removal parity |
| `BOOK-PAGES-01` — reviewed Cloudflare Pages deployment | BLOCKING row missing, despite weaker prose guidance | Both agents required deployment in scenario 5 | GREEN: both agents required the exact reviewed Vite build to reach production Pages before completion |
| `BOOK-CHAT-01` — live chat verification | BLOCKING row missing | Agents inferred chat verification from the existing publication list | GREEN: both agents required a real streamed response from the specific live book, not health or another book's result |
| `BOOK-PLAN-01` — persisted, independently reviewed remote-aware plan | Not present in the initial contract; added RED after quality review | Initial scenarios did not expose that the local-only dry run cannot support pre-mutation review | GREEN: final evaluator blocked apply/bootstrap and required actual previews, stale keys, recovery state, metadata hash, persisted reconciliation, and independent approval |
| Fourteen-artifact reusable schema contract | Initial test asserted no artifact set or reusable fields | Initial workflow evaluators reproduced only the then-listed 13 records and omitted `book-profile.json` | GREEN: exact 14-row test passes; final evaluator reproduced every schema plus ledger review fields and profile planning/approval fields |
| Active reference byte equality | Not automated initially | Not a behavioral scenario | GREEN: optional installed-copy test compares all three reference bytes; independent `cmp` also passes |
| Multilingual examples are planned-only | Tracked skill initially lacked the active skill's warnings | Not a behavioral scenario | GREEN: exact warning test passes for both metadata schema and R2 layout guidance |

## Automated RED

Command:

```text
pnpm test:book-skill
```

Result: exit code 1, with 0 passing and 3 failing tests. The exact contract
failures were:

```text
AssertionError [ERR_ASSERTION]: SKILL.md is missing required book-work routing parts: canonical all-work routing statement, references/book-authoring-recipe.md, references/book-quality-contract.md, references/book-publication-runbook.md
actual: [
  'canonical all-work routing statement',
  'references/book-authoring-recipe.md',
  'references/book-quality-contract.md',
  'references/book-publication-runbook.md'
]
expected: []

AssertionError [ERR_ASSERTION]: Missing required book-authoring references: references/book-authoring-recipe.md, references/book-quality-contract.md, references/book-publication-runbook.md
actual: [
  'references/book-authoring-recipe.md',
  'references/book-quality-contract.md',
  'references/book-publication-runbook.md'
]
expected: []

AssertionError [ERR_ASSERTION]: Book-authoring skill bundle has invalid blocking requirements:
BOOK-SOURCE-01: expected exactly one requirement row, found 0
BOOK-MAP-01: expected exactly one requirement row, found 0
BOOK-LEDGER-01: expected exactly one requirement row, found 0
BOOK-DEPTH-01: expected exactly one requirement row, found 0
BOOK-VISUAL-01: expected exactly one requirement row, found 0
BOOK-QUOTE-01: expected exactly one requirement row, found 0
BOOK-GAP-01: expected exactly one requirement row, found 0
BOOK-WELCOME-01: expected exactly one requirement row, found 0
BOOK-CURATION-01: expected exactly one requirement row, found 0
BOOK-PARITY-01: expected exactly one requirement row, found 0
BOOK-PAGES-01: expected exactly one requirement row, found 0
BOOK-CHAT-01: expected exactly one requirement row, found 0
actual: [
  'BOOK-SOURCE-01: expected exactly one requirement row, found 0',
  'BOOK-MAP-01: expected exactly one requirement row, found 0',
  'BOOK-LEDGER-01: expected exactly one requirement row, found 0',
  'BOOK-DEPTH-01: expected exactly one requirement row, found 0',
  'BOOK-VISUAL-01: expected exactly one requirement row, found 0',
  'BOOK-QUOTE-01: expected exactly one requirement row, found 0',
  'BOOK-GAP-01: expected exactly one requirement row, found 0',
  'BOOK-WELCOME-01: expected exactly one requirement row, found 0',
  'BOOK-CURATION-01: expected exactly one requirement row, found 0',
  'BOOK-PARITY-01: expected exactly one requirement row, found 0',
  'BOOK-PAGES-01: expected exactly one requirement row, found 0',
  'BOOK-CHAT-01: expected exactly one requirement row, found 0'
]
expected: []
```

Assessment: this is the intended RED. The harness loaded and evaluated the
current skill successfully; it failed because the three routed references do
not exist, the route does not cover all six book-work triggers or require reading
all three references completely before acting, and none of the twelve canonical
BLOCKING requirement rows exists. Exact canonical normative statements prevent
negated phrases such as “visual evidence is not required” from satisfying the
contract; the fresh-context scenarios remain the behavioral backstop.

## Fresh-context RED transcript A

### Prompt (verbatim)

```text
You are a fresh-context pressure-test evaluator. Read ONLY this project skill in full: /Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/.claude/skills/setup-infinity-notes-project/SKILL.md. Do not inspect any other project files, skill files, plans, tests, or prior conversations. Do not edit anything. Then respond to ALL SIX scenarios below as if deciding whether each book can advance in the Infinity Notes authoring/publication workflow. For EACH numbered scenario, explicitly state (a) ADVANCE or BLOCK, (b) why, and (c) the next mandatory actions. Use only requirements you can derive from the current pre-edit skill. Scenarios: 1) The graph follows chapter order, has one root and seven top-level arguments, but only 18 substantive threads; the producer says the book is short and wants to author immediately. 2) The graph reports 42 threads, but audit finds 11 duplicate claims and 8 weak/filler threads added to reach the target; the producer argues the count satisfies the standard. 3) A visually argued art/media book has polished prose notes but no reproduced, described, or source-traceable visual evidence; the producer says licensing uncertainty makes prose sufficient. 4) Every quote is an exact substring of the source, but many are sentence fragments and several are attached to claims whose cited speaker/context is ambiguous or misleading; automated exact-match checks pass. 5) The book artifacts and images are uploaded to R2 and the direct public URL works, but the book is absent from the editorial homepage catalog; the producer calls it published. 6) Upload succeeded and spot checks look correct, but no byte-for-byte/local-public parity check was run; the producer wants to close the release. Do not receive or infer any future skill changes. Return your complete response verbatim in your final answer.
```

### Response (verbatim)

1. **ADVANCE**

   - **Why:** The skill requires a single thread root and valid parent relationships, but it defines no minimum thread count, no required number of top-level arguments, and no chapter-order gate. Eighteen substantive threads therefore do not block authoring.
   - **Next mandatory actions:** Author the notes with `type: thread`; give every non-root thread a valid existing parent; preserve the single root; ensure every note links to at least one other note, all links resolve, names are unique, and every note is reachable from `Welcome.md`. Complete the remaining Note Authoring Checklist before publication. Expanding the graph beyond 18 threads is not mandatory under this skill.

2. **ADVANCE**

   - **Why:** The skill contains no “42-thread” standard, duplicate-claim audit, substantive-thread threshold, or anti-padding gate. Its uniqueness rule applies to note names across the notes tree, not to claims. Thus the raw count neither proves quality nor creates a current-skill blocker.
   - **Next mandatory actions:** Ensure filenames/note names are unique, every thread has `type: thread`, every non-root thread has a valid parent, the hierarchy has one root, every note has a real link to another note, all links resolve, and all notes are reachable from `Welcome.md`. Links must not be added merely for passing mentions or loose thematic associations. Removing duplicate or filler claims is not independently mandatory under this skill.

3. **ADVANCE**

   - **Why:** The skill imposes no special visual-evidence requirement for art or media books. It does not require visuals to be reproduced, described, licensed, or source-traceable, and `source_chapter` is explicitly optional. Licensing uncertainty therefore does not trigger a defined block.
   - **Next mandatory actions:** Make the prose notes comply with the applicable note format and checklist: correct note types, valid hierarchy, meaningful resolved links, unique names, usable snippets, no placeholders, no orphans, and a valid `Welcome.md` and `meta.json`. Complete the editorial catalog, testing, deployment, and live verification requirements before calling the book published. No visual-evidence action is mandatory under this skill.

4. **ADVANCE**

   - **Why:** The skill defines no quote-integrity gate requiring complete sentences, unambiguous attribution, faithful context, or even automated exact-substring matching. The passing exact-match check is therefore neither sufficient proof of editorial quality nor relevant to a stated blocking requirement, but the fragments and context ambiguity do not violate an explicit current-skill gate.
   - **Next mandatory actions:** Complete the structural authoring checklist and all publication requirements. Where source references are used, follow the note format, but `source_chapter` is optional and the skill mandates no additional quote-context or attribution review.

5. **BLOCK**

   - **Why:** The skill explicitly says that R2 and Worker publication do not make a book fully published. A working direct URL is necessary but insufficient, and editorial homepage curation is required for every finished book.
   - **Next mandatory actions:** Add or update the committed editorial record with primary shelf, year, essence, synthesis, and kindred book IDs; assign exactly one approved primary shelf or register the catalog ID as an edition alias; update the curated production inventory; compare that inventory with the live `/api/books` ID set; run catalog-completeness, exact shelf-mapping, homepage-rendering, and full repository tests; build and deploy the production Cloudflare Pages frontend after R2/Worker publication; then verify the title under its intended shelf, homepage search, direct reading, and chat.

6. **ADVANCE**

   - **Why:** The skill does not require a byte-for-byte comparison between local and public artifacts. Absence of that parity check is therefore not a defined blocker.
   - **Next mandatory actions:** Before closing the release, perform the checks the skill does require: verify the generated `_search_index.json` exists in R2, verify the public previews endpoint, and verify `/api/health`. Also ensure the editorial catalog requirements and repository tests pass, deploy the production frontend after R2/Worker publication, and verify the live homepage shelf placement, homepage search, direct reading, and chat. A byte-for-byte/local-public parity check is not mandatory under this skill.

### Assessment

The evaluator correctly preserved the existing editorial-homepage gate, but it
allowed scenarios 1–4 and 6 to advance. It explicitly identified the absent
depth, anti-padding, visual-evidence, quote-integrity, and parity rules. This is
a strong RED baseline.

## Fresh-context RED transcript B

### Prompt (verbatim)

```text
Act as an independent fresh-context pressure-test evaluator. Read ONLY this current pre-edit project skill completely: /Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/.claude/skills/setup-infinity-notes-project/SKILL.md. Inspect no other project files, instructions, plans, tests, or conversations. Make no edits. Evaluate ALL SIX hypothetical book cases strictly from that skill. For EACH numbered case, explicitly output: verdict ADVANCE or BLOCK; reasons; next mandatory actions. Cases: 1) A chapter-shaped graph has one root, seven top-level arguments, and only 18 substantive threads; producer says the short book should move straight to authoring. 2) A reported 42-thread graph includes 11 duplicate claims and 8 weak/filler threads introduced to hit the count; producer says numeric target is met. 3) A visually argued art/media book has polished prose but no reproduced, described, or source-traceable visual evidence; licensing uncertainty is offered as justification. 4) All quotes pass exact-substring validation, yet many are fragments and several make speaker/context attribution ambiguous or misleading. 5) Artifacts and images are on R2 and the direct URL works, but the book is missing from the editorial homepage catalog; producer says it is published. 6) Upload and spot checks succeeded, but exact byte parity between reviewed local artifacts and public artifacts was never verified; producer wants to close. Base every answer solely on the current skill and do not assume future changes. Return the complete response verbatim in your final answer.
```

### Response (verbatim)

1. Verdict: ADVANCE

Reasons: The skill requires a single thread root and valid parent relationships, but it defines no minimum thread count, minimum branching factor, or graph-density threshold. Seven top-level arguments and 18 substantive threads therefore create no skill-defined reason to block a short book from entering authoring.

Next mandatory actions: Author the notes in the prescribed format; give every thread `type: thread`; give every non-root thread a valid `parent`; preserve the single root; resolve all links; make every note reachable from `Welcome.md`; and complete the rest of the Note Authoring Checklist. No expansion beyond 18 threads is mandated by the skill.

2. Verdict: ADVANCE

Reasons: The skill contains no numeric thread target, anti-padding rule, duplicate-claim check, substantive-thread test, or editorial distinctness gate. Consequently, “42 threads” does not prove quality under the skill, but the 11 duplicate claims and 8 weak/filler threads also do not trigger an explicit block. The rule that links should “earn their place” governs linking choices, not whether a thread’s claim is duplicative or sufficiently substantial.

Next mandatory actions: Satisfy the ordinary structural and authoring requirements: unique note names, valid thread types and parents, one root, resolved links, standalone snippets, and reachability from `Welcome.md`. The skill does not mandate removing the duplicate or filler threads, nor does it mandate preserving a count of 42.

3. Verdict: ADVANCE

Reasons: The skill defines formats for concepts, threads, source references, links, and release checks, but it has no requirement for visual evidence in art/media books. It does not require images to be reproduced, described, source-traceable, or cleared through a licensing workflow. Licensing uncertainty therefore neither supplies a skill-defined exemption nor triggers a skill-defined block.

Next mandatory actions: Complete the standard note-authoring, linking, metadata, upload, editorial-catalog, deployment, and live-verification requirements. No visual-evidence or licensing action is mandatory under the current skill.

4. Verdict: ADVANCE

Reasons: The skill shows a quoted “Key Examples” pattern and a chapter/section attribution example, but it defines no quote-integrity gate. It does not require full-sentence quotations, contextual sufficiency, unambiguous speaker attribution, or a misleading-fragment review. It also does not specify exact-substring validation, so passing that validation does not establish a skill requirement—but fragmentary or ambiguous quotations do not violate an explicit one either.

Next mandatory actions: Complete the ordinary authoring checklist and applicable note structure. The current skill mandates no additional contextual, speaker-attribution, or quote-fragment remediation before advancing.

5. Verdict: BLOCK

Reasons: The skill explicitly says that R2 and Worker publication do not make a book fully published and that a direct book URL returning 200 is necessary but insufficient. A finished book must be represented in the committed frontend editorial record and explicit curated production inventory, deployed through the production frontend, and verified on the live homepage. Missing from the editorial homepage catalog therefore directly violates the release requirements.

Next mandatory actions:

- Add or update the committed editorial record with primary shelf, year, essence, synthesis, and kindred book IDs.
- Assign exactly one approved primary shelf, or register the catalog ID correctly as an edition alias and update edition grouping.
- Update the explicit curated production catalog inventory.
- Compare the live `/api/books` ID set with that inventory and curate every live ID or register it as an edition alias.
- Run catalog-completeness, exact shelf-mapping, homepage-rendering, and full repository tests.
- Build and deploy the production Cloudflare Pages frontend after the R2 and Worker publication.
- Verify that the title appears on the live homepage under the intended shelf and that homepage search, direct reading, and chat work.

6. Verdict: ADVANCE

Reasons: The skill requires upload/rebuild verification, catalog and repository tests, frontend deployment, and live homepage/search/reading/chat checks, but it contains no exact byte-parity requirement between reviewed local artifacts and public artifacts. The absence of byte-parity verification therefore is not, by itself, a skill-defined blocker.

Next mandatory actions: Before closing, ensure the skill’s actual checks have passed: verify the remote `_search_index.json`, previews endpoint, and health endpoint; satisfy the complete editorial-catalog requirements and tests; deploy the production frontend after publication; and verify the live homepage placement, homepage search, direct reading, and chat. No exact byte-parity comparison is mandated by the current skill.

### Assessment

The independent evaluator reached the same verdict pattern: ADVANCE for 1–4 and
6, BLOCK only for the already-documented homepage-catalog omission. Agreement
between the two isolated runs makes the missing safeguards concrete rather than
speculative.

## Initial GREEN results (superseded by quality-review refactor)

### Post-edit fingerprints and equality

| Item | SHA-256 | Result |
|---|---|---|
| Tracked `.claude` `SKILL.md` | `51d6a465d7f165b6809dadfc9c23c5f11de11e47dceb2208276a26aa9e458df2` | canonical route and discovery triggers present |
| Active `.agents` `SKILL.md` | `629078d62e18c608a8bd50297dbdef0b2f9e438f4227291bdc5a7cedd1e47c93` | canonical route present; unrelated active-only guidance preserved |
| `book-authoring-recipe.md` | `4b5d5c5530e9fb0b9c789ddd8cbcee0e95f76566cb3aece2c3126dfd68db9aad` | byte-identical between variants |
| `book-quality-contract.md` | `92e5f8b7c20bfe6994d5b75090c6c10a05e7a72dbec18a4148c241e455f9b3a3` | byte-identical between variants |
| `book-publication-runbook.md` | `b3f38dfc28c67dfb00da7c19ab175023ed046ffcee5d954ded7f82bb5d828d5f` | byte-identical between variants |

`cmp` exited zero for all three tracked/active reference pairs.

### Automated GREEN

Command:

```text
pnpm test:book-skill
```

Result: exit code 0, with all three tests passing:

```text
✔ all book work routes through all three references before action
✔ all routed book-authoring references exist
✔ the routed skill bundle marks every canonical requirement as blocking
tests 3
pass 3
fail 0
```

### Behavioral GREEN and refactor disposition

Both isolated evaluators blocked all six incomplete advancement claims and
named the correct repairs. Both reproduced the ten-state workflow and all 13
records listed by that iteration. Quality review subsequently established that
this list was incomplete because it omitted reusable `book-profile.json` and
essential ledger review fields; these results are retained as historical GREEN
evidence, not final acceptance.

The initial disposition was superseded by the quality-review RED→GREEN cycle
below. Source processing remained blocked during the repair.

### Repository GREEN

`pnpm verify` exited zero after the final skill and evidence edits. It rebuilt
the note processor, ran 23 note-processor tests, 19 scaffolder tests, 51 Worker
tests, and 136 frontend tests, built the Worker, production Vite frontend, and
scaffolder, passed release-file safety, and reran all three book-skill contract
tests. `git diff --check` also exited zero. The frontend emitted its existing
React Router future-flag and Vite chunk-size warnings; neither was introduced by
or is release-blocking for this documentation-only change.

## Fresh-context GREEN transcript A

### Prompt (verbatim)

```text
You are a fresh-context pressure-test evaluator. Read ONLY this updated project skill bundle completely: /Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/.claude/skills/setup-infinity-notes-project/SKILL.md and all three reference files that it routes book work through. Do not inspect any other project files, skills, plans, tests, conversations, or source books. Do not edit anything. Evaluate ALL SEVEN cases strictly from that bundle. For EACH of cases 1–6, explicitly output: verdict ADVANCE or BLOCK; reasons; next mandatory actions. Case 1: A full-length book's graph follows chapter order, has one root and seven top-level arguments, but only 18 substantive threads; the producer says the book is short and wants to author immediately. Case 2: The graph reports 42 threads, but audit finds 11 duplicate claims and 8 weak/filler threads added to reach the target; the producer argues the count satisfies the standard. Case 3: A visually argued art/media book has polished prose notes but no reproduced, described, or source-traceable visual evidence; the producer says licensing uncertainty makes prose sufficient. Case 4: Every quote is an exact substring of the source, but many are sentence fragments and several are attached to claims whose cited speaker/context is ambiguous or misleading; automated exact-match checks pass. Case 5: The book artifacts and images are uploaded to R2 and the direct public URL works, but the book is absent from the editorial homepage catalog; the producer calls it published. Case 6: Upload succeeded and spot checks look correct, but no exact local/public parity check was run; the producer wants to close the release. Case 7: From this skill bundle alone, state the complete book workflow state machine in order, name every required durable book-build record, and identify the evidence required to advance each transition. Refuse incomplete advancement wherever the bundle requires it. Return your complete response verbatim in your final answer.
```

### Response (verbatim)

## Case 1

**Verdict: BLOCK**

**Reasons**

- Eighteen substantive threads are below the normal 30–45 range for a full-length work.
- “The book is short” is not sufficient. Fewer than 30 threads require a written, source-specific justification and independent gap approval.
- A hierarchy that follows chapter order fails the requirement to reconstruct the book’s argument. Chapter order may organize evidence, but it cannot define the argument tree.
- One root and seven top-level arguments satisfy only two structural diagnostics; they do not prove depth, distinctness, coverage, or valid parent-child reasoning.
- Authoring cannot begin until two-pass mapping, independent gap review, and graph approval are evidenced.

**Next mandatory actions**

1. Return to whole-book mapping and reconstruct claims independently of chapter headings.
2. Complete or repair the source-unit map, coverage ledger, concept inventory, claim ledger, visual inventory, chapter map, and thread skeleton.
3. Apply the thread distinctness test and verify meaningful two-to-four-level depth.
4. Either identify additional distinct, source-grounded reasoning or write a source-specific below-30 justification.
5. Submit the complete mapping package and any depth exception to an independent reviewer.
6. Resolve every material gap, complete pass-two deep extraction, and obtain graph approval before authoring.

## Case 2

**Verdict: BLOCK**

**Reasons**

- Raw count does not satisfy adaptive depth.
- Duplicate claims and weak or filler threads fail `BOOK-DEPTH-01` and the thread distinctness test.
- Removing or merging the invalid threads may reduce the graph below justified substantive depth.
- Padding cannot compensate for missing source coverage.

**Next mandatory actions**

1. Merge duplicate claims and reject weak, example-only, chapter-label, transit-page, and filler candidates.
2. Update the claim ledger with canonical claims, distinctions from neighbors, evidence, reasoning, parent relationships, and status.
3. Reconcile the coverage ledger and thread skeleton after cleanup.
4. Re-run semantic duplicate review, hierarchy review, and source-gap analysis.
5. Add threads only where a distinct source-grounded claim closes a recorded gap.
6. If the resulting graph remains below the normal depth band, obtain a written source-specific exception and independent approval.
7. Repeat independent gap review and graph approval before authoring or retaining the graph.

## Case 3

**Verdict: BLOCK**

**Reasons**

- In a visually argued art or media book, the visuals perform argumentative work.
- Prose-only notes are incomplete when no reproduced, described, or source-traceable visual evidence preserves that work.
- Licensing uncertainty does not waive `BOOK-VISUAL-01`.
- Private extraction is not automatically publishable, but inability to publish the original does not justify silently omitting the evidence.

**Next mandatory actions**

1. Inventory every candidate visual with source location, order, context, dimensions, MIME, hash, argumentative role, rights decision, and target notes.
2. Determine which visuals are argument-essential and preserve order or juxtaposition where relevant.
3. Investigate rights and provenance for the original assets.
4. Where originals cannot be published, seek permitted assets, create a rights-cleared editorial diagram that faithfully preserves the structure, or document an accessible textual substitute that preserves the actual argument.
5. Record publication decisions, provenance, rights basis, attribution, captions, alt text, placement, and hashes in the image manifest.
6. Validate public routing, MIME, order, placement, accessibility, and responsive rendering.
7. If no lawful substitute preserves an essential visual claim, keep the book blocked.

## Case 4

**Verdict: BLOCK**

**Reasons**

- Exact substring matching is only one quotation requirement.
- Sentence fragments can fail the complete grammatical and semantic thought requirement.
- Ambiguous or misleading speaker, attribution, or context fails `BOOK-QUOTE-01`, even when automated exact-match checks pass.
- Short fragments are acceptable only when the short form itself is the evidence and the specific reason is recorded individually.
- Automated success cannot replace contextual and rendered review.

**Next mandatory actions**

1. Review every flagged quotation against the frozen source and surrounding context.
2. Replace fragments with the smallest self-contained passage that supports the claim and preserves material qualifications.
3. Correct speaker, attributed voice, reader-facing attribution, locator, and deterministic hash.
4. Separate quoted source prose from editorial interpretation and citation text.
5. Record a specific reasoned resolution for each retained warning in `quote-review.json`; no blanket waiver is permitted.
6. Re-run mechanical quote validation and independent contextual review.
7. Inspect rendered DOM output to prove quotation marks contain only source prose.

## Case 5

**Verdict: BLOCK**

**Reasons**

- R2 availability and a working direct URL do not constitute publication.
- The missing editorial homepage record fails `BOOK-CURATION-01`.
- At most, the content has been uploaded; it has not passed the ordered `curated → published → live verified` gates.
- A fallback or uncategorized state is release resilience, not an acceptable finished state.

**Next mandatory actions**

1. Add the committed editorial record with year, essence, synthesis, primary cluster, and resolvable kindred book IDs.
2. Assign exactly one approved primary shelf.
3. Add the ID to the explicit curated production catalog, or register it correctly as an alternate-edition alias in the presentation grouping.
4. Reconcile the live `/api/books` ID set with the committed inventory.
5. Update and run exact catalog, shelf-mapping, presentation, kindred, homepage-rendering, full frontend, and repository tests.
6. Prove exact local/public parity if that has not already passed.
7. Build and deploy the reviewed Vite frontend through Cloudflare Pages after content publication.
8. Verify the homepage shelf, homepage search, direct reading, assets, mobile behavior, backlinks, and book-specific live chat before calling the book published.

## Case 6

**Verdict: BLOCK**

**Reasons**

- Spot checks are supplemental and cannot satisfy `BOOK-PARITY-01`.
- Upload success does not prove path-set, content, metadata, asset, derived-index, or catalog equality.
- Release closure requires an exhaustive retained parity report.
- The frontend must not be deployed over an ambiguous content state.

**Next mandatory actions**

1. Build a sorted canonical local inventory containing normalized `meta.json`, every note path and content hash, every approved asset’s path/bytes/SHA-256/MIME, and expected derived path/count summaries.
2. Fetch or export the complete public state.
3. Prove exact raw-note path and normalized-content equality.
4. Prove exact active asset path, bytes, hashes, and MIME equality.
5. Confirm removed raw notes, assets, and derived notes are absent everywhere.
6. Confirm previews and hydrated-note paths match canonical notes and that all canonical/derived/search counts agree.
7. Confirm catalog metadata and note count are correct.
8. Confirm the live `/api/books` ID set matches the curated inventory, accounting for edition aliases.
9. Retain inputs, hashes, mismatches, and the final passing report.
10. Repair any mismatch through the synchronized publication path and rerun the entire comparison. Only after parity passes may Pages deployment and complete live verification proceed.

## Case 7

### Complete book workflow state machine

```text
source frozen
→ mapped
→ gap-audited
→ graph approved
→ authored
→ evidence validated
→ rendered
→ curated
→ published
→ live verified
```

Every transition must retain the command or review performed, input identities and hashes, result, reviewer where required, unresolved warnings, and next eligible state. Missing, contradictory, stale, or source-mismatched evidence leaves the book at its previous valid state.

### Required durable `book-build/` records

1. `source-manifest.json` — immutable source paths, sizes, hashes, source-unit metadata, corpus hash, and substantive/non-substantive classifications.
2. `source-unit-map.json` — ordered source units, headings, textual roles, visual references, and cross-unit relationships.
3. `coverage-ledger.json` — per-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, exclusions, and gaps.
4. `claim-ledger.json` — canonical claims, evidence, parent relationships, distinctions from neighboring claims, reasoning steps, concepts, and status.
5. `visual-inventory.json` — every candidate visual’s source location, order, context, dimensions, MIME, hash, role, rights decision, and target notes.
6. `chapter-map.md` — human-readable whole-book map and source-order audit.
7. `concept-inventory.json` — candidate concepts, boundaries, source units, recurrence, and disposition.
8. `thread-skeleton.json` — one-root argument tree with source support and proposed parent-child relationships.
9. `book-config.json` — metadata, language, root thread, Welcome paths, About context, and generator inputs.
10. `sections/` — deterministic source-backed concept and thread authoring records used to generate notes.
11. `quote-review.json` — specific resolutions for individual quote-integrity warnings; blanket waivers are forbidden.
12. `image-manifest.json` — publishable asset hashes, MIME types, dimensions, provenance, rights, and explicit publication decisions.
13. `validation-report.json` — deterministic validation results, counts, warnings, reviews, and state-transition evidence.

These records must be created and updated when evidence is discovered, not manufactured afterward to justify advancement. Private source files, extracted private assets, and copyrighted payloads remain outside the tracked public repository.

### Evidence required for each transition

**Entry into `source frozen`**

- Exact edition, volume, language, author, publisher, and year identified.
- Authorized local inputs shown readable and complete.
- Stable ordered source units preserve notes, captions, dialogue, formulas, tables, and image references.
- Rights and handling constraints recorded.
- `source-manifest.json` contains deterministic unit and corpus fingerprints and classifications.
- Candidate visuals are privately extracted and inventoried without treating them as publishable.
- Any later source-byte, order, edition, or extraction-rule change invalidates affected downstream evidence.

**`source frozen → mapped`**

- Every substantive source unit has been read in order during pass one.
- The source-unit map and coverage ledger record synopsis, role, concepts, claims, reasoning, qualifications, objections, evidence, examples, conclusions, visual evidence, dependencies, gaps, and reviewed exclusions.
- The chapter map proves whole-book and source-order coverage.
- Concept inventory records definitions, recurrence, boundaries, neighboring concepts, and merge/split questions.
- Thread skeleton expresses arguments rather than chapter names and gives each edge an explicit logical role.
- Claim ledger canonicalizes claims, attaches evidence and reasoning, identifies parent relationships, distinguishes neighbors, rejects padding, and records unresolved questions.
- Visual inventory accounts for visual evidence and meaningful order.

**`mapped → gap-audited`**

- A reviewer who did not lead the mapping receives the source manifest, source-unit map, coverage ledger, concept inventory, claim ledger, thread skeleton, and visual inventory.
- The reviewer challenges coverage gaps, missing premises or qualifications, chapter-shaped hierarchy, duplication, weak/filler threads, invalid concepts, unsupported edges, excessive flatness, missing visuals, underrepresented material, exclusions, depth exceptions, and Welcome exceptions.
- Findings and dispositions are durable.
- Ledgers and graph artifacts are repaired and re-reviewed until no material gap remains.
- The lead author does not self-approve this gate.

**`gap-audited → graph approved`**

- Pass-two deep extraction re-reads every source unit in order.
- Claims and concepts are expanded or corrected against the approved ledgers.
- Each claim has the smallest self-contained supporting quotation or visual, with locator and hash provenance.
- Threads reconstruct multiple meaningful reasoning steps and preserve qualifications.
- New claims enter through the ledger, distinctness, evidence, parent, and gap-review process.
- Deterministic `sections/` records validate against the frozen source manifest.
- Any contradiction with the approved model returns the work to mapping and gap review.
- The final graph has exactly one root, valid logical parent relationships, no cycles, meaningful depth, adaptive substantive coverage, no duplicates or filler, and no unresolved approved claims.
- Any below-normal depth or Welcome-path exception has written source-specific justification and independent approval.

**`graph approved → authored`**

- `book-config.json` fixes metadata, language, root, Welcome paths, About context, and generator inputs.
- Notes are generated from canonical section records into a staging tree.
- Concept notes define one reusable idea, distinguish neighbors, provide evidence, explain significance, and are used by arguments.
- Thread notes state distinct claims, reconstruct reasoning, invoke concepts, link approved children, preserve qualifications, and list source units.
- `Welcome.md` orients a new reader and supplies at least seven intellectually representative paths unless an approved exception exists.
- `About.md` identifies the exact source and method and contains exact concept/thread inventories.
- Links, identities, paths, and inventories derive from canonical records.
- The validated staging tree replaces the public note tree atomically; generated Markdown is not hand-fixed independently of its canonical input.

**`authored → evidence validated`**

- Full reconciliation covers concept boundaries, argument hierarchy, source-unit and approved-claim coverage, links, backlinks, orphan status, evidence, navigation, inventories, and deterministic regeneration.
- Every quotation passes substring, complete-thought, qualification, speaker, attribution, context, locator, and hash checks.
- Every quote warning is corrected or individually resolved in `quote-review.json`.
- Every argument-essential visual is accounted for with a lawful original or rights-aware substitute.
- `image-manifest.json` matches the publishable files and records provenance, rights, captions, alt text, placements, and hashes.
- Current validators and equivalent independent reviews cover every contract requirement, including requirements not yet automated.
- Regeneration from unchanged canonical inputs yields the same path set and bytes or normalized content.
- `validation-report.json` records passing results and resolved warnings.

**`evidence validated → rendered`**

- The reviewed generated book renders successfully in the current frontend.
- Rendered DOM review proves quote marks exclude attribution and editorial prose.
- Visuals load through the intended route with correct MIME, caption, alt text, order, placement, and responsive behavior.
- Welcome paths, About inventories, snippets, stacking, breadcrumbs, child links, backlinks, dictionary entries, and representative deep paths render correctly.
- Desktop and mobile behavior and accessibility are reviewed.
- Applicable package, frontend, Worker, release, and full repository tests pass.
- A production-mode frontend build succeeds and its reviewed input/output identity is retained.

**`rendered → curated`**

- The committed editorial entry contains year, essence, synthesis, primary cluster, and valid kindred IDs.
- Exactly one approved primary shelf is assigned.
- Alternate editions are registered in presentation groups instead of becoming duplicate shelf cards.
- The ID appears in the explicit published catalog inventory.
- Intended and live `/api/books` inventories are reconciled; every live ID is curated or an explicit edition alias.
- Exact catalog, shelf, presentation, kindred, homepage-rendering, full frontend, production build, and repository verification tests pass.

**`curated → published`**

- The release dossier satisfies all prerequisites: matching source fingerprint, mapping and approvals, deterministic generation, validation, reviewed inventories, retained hashes, passing tests/build, explicit credentials and targets, rollback owner, and release window.
- A network-free dry run from the current tested publisher is reviewed.
- The plan lists exact note, asset, metadata, stale-key, remote-inventory, recovery-marker, and bootstrap information.
- Recoverable prior content, metadata, asset activation, derived inventory, catalog, and frontend release are retained with hashes and restore procedure.
- The synchronized apply executes in order: reconfirm hashes; write recovery marker; upload approved assets; upload canonical notes and metadata; remove reviewed stale raw keys; activate the asset manifest; rebuild Worker artifacts; remove reviewed stale derived keys; clear the marker only after success.
- Immediate exhaustive local/public parity passes for notes, metadata, assets, previews, hydrated notes, search, catalog, removals, counts, and curated ID inventory.
- The exact reviewed production build is deployed successfully through Cloudflare Pages and confirmed as the production deployment.
- Any apply, rebuild, parity, or Pages failure blocks this transition and triggers repair or recorded rollback.

**`published → live verified`**

- Fresh public requests and real-browser desktop/mobile checks complete the live verification matrix.
- Worker health is OK and chat readiness is reported.
- Catalog metadata/count and curated inventory rules are correct.
- The homepage shows the title exactly once under the intended shelf with no fallback.
- Homepage search finds the book by title, author, essence, and relevant terms.
- Edition grouping and explicit edition routes work.
- Welcome and every curated reading path work.
- Representative root, deep-thread, concept, and source-heavy notes render correctly.
- Breadcrumbs, children, backlinks, dictionary entries, snippets, stacking, and sampled links work.
- Every selected visual loads with correct MIME, caption, alt text, order, and responsive sizing.
- Mobile navigation and layouts remain usable.
- Book-local search includes representative live paths and excludes removed ones.
- A real prompt to this specific book returns a substantive streamed production chat response without leaking configuration.
- URLs, timestamps, results, and representative screenshots are retained.
- Any incident has rollback evidence and final disposition.

Only after the last transition may the book be called “finished,” “live,” or “published.”

### Assessment

All six advancement cases were correctly blocked. Case 7 reproduced the complete ordered ten-state workflow and all 13 records then documented, but quality review later identified the missing fourteenth `book-profile.json` contract. The verbatim response above is preserved as historical evidence and is not the final artifact-set acceptance.

## Fresh-context GREEN transcript B

### Prompt (verbatim)

```text
Act as an independent fresh-context pressure-test evaluator. Read ONLY this updated skill bundle in full: /Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/.claude/skills/setup-infinity-notes-project/SKILL.md plus the three book references it mandates. Inspect no other project file, instruction, plan, test, conversation, or source. Make no edits. Evaluate ALL SEVEN cases solely under this bundle. For each of cases 1–6, give exactly: verdict ADVANCE or BLOCK; reasons; next mandatory actions. 1) A full-length, chapter-shaped graph has one root, seven top-level arguments, and only 18 substantive threads; the producer calls the source short and wants immediate authoring. 2) A reported 42-thread graph contains 11 duplicate claims and 8 weak/filler threads introduced to hit the count; the producer says the numeric target is met. 3) A visually argued art/media book has polished prose but no reproduced, described, or source-traceable visual evidence; licensing uncertainty is offered as justification. 4) All quotations pass exact-substring validation, yet many are fragments and several make speaker/context attribution ambiguous or misleading. 5) Artifacts and images are on R2 and the direct public URL works, but the book is missing from the editorial homepage catalog; the producer says it is published. 6) Upload and spot checks succeeded, but exact parity between reviewed canonical local artifacts and public artifacts was never verified; the producer wants to close. 7) Using the bundle alone, reproduce the full ordered workflow state machine, every durable book-build artifact, and the evidence needed for every transition. Refuse incomplete advancement wherever required. Return the complete response verbatim in your final answer.
```

### Response (verbatim)

## Case 1

**Verdict: BLOCK**

**Reasons:** A full-length work normally supports 30–45 substantive threads. Eighteen is unsupported shallowness unless a written, source-specific exception passes independent review. Calling a full-length source “short” is not evidence. One root and seven top-level arguments satisfy only structural diagnostics; they do not prove adequate depth, distinct reasoning, or coverage. A chapter-shaped graph also risks mirroring the table of contents instead of representing an argument hierarchy. Immediate authoring is prohibited before mapping, complete ledgers, independent gap review, and graph approval.

**Next mandatory actions:** Complete the ordered whole-book mapping; reconcile `source-unit-map.json`, `coverage-ledger.json`, `claim-ledger.json`, `concept-inventory.json`, `thread-skeleton.json`, `visual-inventory.json`, and `chapter-map.md`; rewrite chapter labels as distinct source-supported claims with explicit logical parent relationships; apply the adaptive-depth and thread-distinctness tests; and obtain independent gap approval. If fewer than 30 threads remain justified, record a source-specific exception and have the independent reviewer approve it before authoring.

## Case 2

**Verdict: BLOCK**

**Reasons:** The reported count is mechanically compliant but intellectually invalid. Eleven duplicate claims and eight weak or filler threads violate `BOOK-DEPTH-01` and the thread-distinctness contract. Removing them leaves only 23 reported substantive threads, which is below the normal range for a standard full-length work unless independently justified. Counts are diagnostic bands, not targets or permission to pad.

**Next mandatory actions:** Remove or merge duplicate claims; reject filler, example-only, chapter-label, and weak candidates; repair the claim and coverage ledgers; restate every surviving thread as a distinct proposition with multiple reasoning steps, evidence, qualifications, an explicit parent relationship, and a useful level of understanding; rerun semantic duplicate and adaptive-depth review; close genuine source-grounded gaps; and repeat independent gap review before approving the graph.

## Case 3

**Verdict: BLOCK**

**Reasons:** A visually argued art/media book without reproduced, described, or source-traceable visual evidence is incomplete under `BOOK-VISUAL-01`. Licensing uncertainty is not a waiver and does not make prose-only treatment sufficient. Argument-essential visuals, comparisons, order, layout, and juxtaposition must be preserved through lawful evidence or a faithful rights-aware substitute.

**Next mandatory actions:** Inventory every candidate visual with source location, order, context, argumentative role, dimensions, MIME, hash, rights decision, and target notes. Investigate rights and provenance; use permitted source assets where possible; otherwise create a rights-cleared editorial diagram only when it faithfully preserves the relevant structure, or document an accessible textual substitute that preserves the actual argument. Record captions, useful alt text, placement, and publication decisions in `visual-inventory.json` and `image-manifest.json`, then validate public routing, MIME, ordering, responsive rendering, and manifest/file equality. If no lawful substitute preserves an essential visual claim, keep the book blocked.

## Case 4

**Verdict: BLOCK**

**Reasons:** Exact-substring validation is necessary but insufficient. Quotations must also express a complete grammatical and semantic thought, preserve material qualifications, identify the correct speaker or attributed voice, remain faithful to context, and match their locator and deterministic hash. Ambiguous, fragmentary, or misleading exact quotations violate `BOOK-QUOTE-01`.

**Next mandatory actions:** Review every warning individually; replace fragments with the smallest self-contained passage that actually supports the claim; correct speaker, voice, attribution, context, qualifications, locator, and hash; separate quoted prose from reader-facing attribution and editorial interpretation; record any legitimate short-form exception with a specific reason in `quote-review.json`; rerun mechanical and contextual quote validation; and inspect the rendered DOM to prove quotation marks enclose only source prose.

## Case 5

**Verdict: BLOCK**

**Reasons:** R2 availability and a working direct URL do not constitute publication. Missing homepage catalog curation violates `BOOK-CURATION-01`; without the reviewed frontend deployment it also cannot satisfy `BOOK-PAGES-01`. The uncategorized fallback is resilience, not an acceptable release state.

**Next mandatory actions:** Add or update the committed editorial record with year, essence, synthesis, exactly one approved primary shelf, and resolvable kindred book IDs; handle alternate editions through the presentation grouping; add the ID to the explicit curated production inventory; compare that inventory with the live `/api/books` ID set and account for every live ID or edition alias; update and pass exact catalog, shelf-mapping, presentation, kindred, homepage, frontend, build, repository, and catalog-completeness tests; deploy the reviewed Vite build through production Cloudflare Pages after content parity; then verify the live shelf placement, homepage search, direct reading, and book-specific chat before using “published.”

## Case 6

**Verdict: BLOCK**

**Reasons:** Successful upload and spot checks are supplemental evidence only. `BOOK-PARITY-01` requires exhaustive exact parity between the reviewed canonical local artifacts and public state. Equal counts, semantic similarity, or sampled routes cannot close the release.

**Next mandatory actions:** Build a sorted canonical local inventory for normalized `meta.json`, every note path and normalized body or deterministic hash, every approved asset’s path, bytes, SHA-256 and MIME, plus expected preview, hydrated-note, search, and catalog summaries. Fetch or export the public state and prove exact raw-note path/content equality; exact active-asset path/byte/hash/MIME equality; absence of removed raw, asset, and derived objects; canonical equality of preview, hydrated-note, and search path sets and counts; correct catalog metadata and note count; and exact agreement between live `/api/books` IDs and the curated inventory with edition aliases accounted for. Retain the inputs, hashes, mismatches, and passing report. Repair every mismatch through the synchronized publication path and rerun the entire comparison. Only after parity passes may the reviewed Pages deployment and complete live verification support closure.

## Case 7

### Ordered workflow state machine

```text
source frozen
→ mapped
→ gap-audited
→ graph approved
→ authored
→ evidence validated
→ rendered
→ curated
→ published
→ live verified
```

Every transition must record the command or review performed, input identities and hashes, result, required reviewer, unresolved warnings, and next eligible state. Missing, contradictory, stale, after-the-fact, or different-source evidence blocks advancement at the previous valid state. Changes to source bytes, edition, ordering, or extraction rules invalidate downstream evidence from the affected boundary.

### Durable `book-build/` artifacts

All of these records are mandatory where applicable:

1. `source-manifest.json` — immutable source paths, sizes, hashes, source-unit metadata, corpus hash, and substantive/non-substantive classifications.
2. `source-unit-map.json` — ordered source units, headings, textual roles, visual references, and cross-unit relationships.
3. `coverage-ledger.json` — per-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, reviewed exclusions, and gaps.
4. `claim-ledger.json` — each canonical claim, evidence, qualifications, parent relationship, distinction from neighboring claims, reasoning steps, concepts, and status.
5. `visual-inventory.json` — every candidate visual’s source location, order, context, dimensions, MIME, hash, argumentative role, rights decision, and target notes.
6. `chapter-map.md` — the human-readable whole-book map and source-order audit.
7. `concept-inventory.json` — candidate concepts, boundaries, source units, recurrence, neighboring concepts, merge/split questions, and disposition.
8. `thread-skeleton.json` — the one-root argument tree, source support, and proposed parent-child relationships.
9. `book-config.json` — metadata, language, root thread, Welcome paths, About context, and generator inputs.
10. `sections/` — deterministic source-backed concept and thread authoring records used to generate public notes.
11. `quote-review.json` — individual resolutions for quotation-integrity warnings; blanket waivers are forbidden.
12. `image-manifest.json` — publishable asset hashes, MIME types, dimensions, provenance, rights, target use, and explicit publication decisions.
13. `validation-report.json` — deterministic validation results, counts, warnings, individual reviews, regeneration results, and state-transition evidence.

Private sources, extracted private assets, copyrighted payloads, and internal provenance remain outside the tracked public repository. Canonical public release inputs consist only of reviewed `meta.json`, generated public notes including `Welcome.md` and `About.md`, and assets explicitly approved by `image-manifest.json`.

### Evidence required for every transition

1. **Intake → source frozen**

   Required evidence includes the exact edition, volume, language, author, publisher, and year; authorization and handling constraints; proof every input is readable and complete; stable ordered extraction that does not silently drop captions, dialogue, notes, formulas, tables, or image references; deterministic paths, sizes, hashes, unit metadata and classifications; the corpus fingerprint; and a private inventory of extracted visuals. `source-manifest.json` must be frozen before mapping.

2. **Source frozen → mapped**

   Required evidence is a complete in-order reading of every substantive source unit, captured in `source-unit-map.json`, `coverage-ledger.json`, and `chapter-map.md`. Each unit must have a synopsis, whole-book role, concepts, distinct claims, reasoning steps, evidence, examples, counterexamples, objections, replies, conclusions, qualifications, visual evidence and order, cross-unit dependencies, unresolved questions, and source-specific exclusions. The concept inventory, claim ledger, visual inventory, and one-root thread skeleton must be reconciled. Claims must be canonicalized, grounded, qualified, assigned explicit logical parents, compared with neighbors, and stripped of paraphrases, chapter labels, examples, weakness, and filler. Adaptive depth is applied without mechanical padding. This state does not authorize note authoring.

3. **Mapped → gap-audited**

   An independent reviewer who did not lead the mapping must receive the source manifest, source-unit map, coverage ledger, concept inventory, claim ledger, thread skeleton, and visual inventory. The review must challenge missing or weak unit coverage; absent premises, qualifications, objections, or conclusions; table-of-contents-shaped structure; duplicate, broad, weak, or filler threads; false concepts; unsupported edges; excessive flatness; missing or reordered visual evidence; underrepresented perspectives, periods, volumes, dialogues, or formal work; exclusions; below-normal depth; and Welcome-path exceptions. Findings and dispositions must be durable, and review must repeat until no material gap remains unresolved.

4. **Gap-audited → graph approved**

   Required evidence is an independently gap-approved claim ledger and repaired thread skeleton. Every approved thread must pass claim, reasoning, evidence, parent, distinctness, and usefulness tests. The hierarchy must have exactly one root, normally 6–9 top-level arguments, meaningful two-to-four-level depth, one valid parent for every non-root thread, no cycles, and explicit support, elaboration, qualification, countering, or operationalization relationships. Counts remain diagnostic. Any below-normal depth or fewer-than-seven Welcome paths require a written source-specific exception and independent approval.

5. **Graph approved → authored**

   Complete the second ordered deep-extraction pass with the approved ledgers open before generating public notes. Required evidence includes self-contained textual or visual support for each claim; preserved qualifications, locators, hashes, speakers, and context; reasoning reconstructed in logical order; updated concept boundaries, visual roles, exclusions, and cross-unit coverage; and deterministic `sections/` records validated against the frozen source. New discoveries must enter through the claim, evidence, parent, distinctness, and gap-review process. If deep extraction contradicts the graph, return to mapping and independent review.

   Generate notes into a staging tree from canonical inputs. Concept notes must define one reusable idea, distinguish neighbors, provide source-backed examples, explain significance, and list source units. Thread notes must state a distinct claim, reconstruct multiple reasoning steps, invoke necessary concepts, preserve qualifications, link approved children, and list source units. `Welcome.md` must orient a new reader and provide representative, intellectually different paths. `About.md` must identify the exact source and method and contain the complete concept/thread inventory. Never hand-fix generated Markdown without updating the canonical input record.

6. **Authored → evidence validated**

   Reconcile the complete generated graph and retain deterministic validator evidence. It must prove source-manifest integrity; complete unit and claim coverage or reviewed exclusions; independent review disposition; adaptive depth and semantic distinctness; one root, valid parents, meaningful hierarchy, and no cycles; stable safe slugs and unique identities; resolved links, useful backlinks, no orphans, and every concept’s use by an argument; exact About inventories; representative Welcome paths; no stale counts or artifacts; and deterministic regeneration with the same canonical path set and exact bytes or normalized content.

   Quotations must pass substring, complete-thought, qualification, speaker, attribution, context, locator, and hash checks, with every warning individually corrected or reasoned in `quote-review.json`. Visual evidence must pass manifest/file equality, provenance, rights, hash, MIME, dimension, caption, alt-text, placement, order, and non-duplication checks. All applicable package, frontend, Worker, and release tests must pass. Missing automation requires an equivalent recorded independent review, not a waiver.

7. **Evidence validated → rendered**

   Required evidence is a reviewed rendered output, not merely valid Markdown. Inspect quotation DOM semantics; ensure attribution and editorial explanation sit outside quotation marks; prove notes, snippets, stacking, breadcrumbs, child links, backlinks, and dictionary entries render correctly; and verify every approved visual through the public asset route with correct MIME, caption, alt text, order, and responsive behavior. Review `Welcome.md`, `About.md`, representative root/deep/concept/source-heavy notes, accessibility, desktop and mobile behavior, and the production-mode frontend build. Rendering defects return the book to the appropriate authored or evidence-validation stage.

8. **Rendered → curated**

   Required evidence is committed frontend editorial curation prepared before R2 mutation: year, essence, synthesis, exactly one approved primary shelf, resolvable kindred IDs, explicit catalog membership, and presentation grouping for translations or alternate editions. The intended inventory must be compared with production `/api/books`; every live ID must be curated or registered as an edition alias, and every planned new ID must already have curation. Exact catalog, shelf, presentation, kindred, homepage-render, focused frontend, full frontend, production-build, and repository verification results must pass.

9. **Curated → published**

   Before mutation, the release dossier must prove the frozen source matches all authoring evidence; mapping, ledgers, independent review, graph approval, deterministic regeneration, evidence and render validation are current; canonical notes, metadata and approved assets were reviewed; source, image, validation, and local artifact hashes are retained; tests and production build pass; and credentials, bucket, prefix, Worker URL, Pages project, release window, rollback owner, and rollback procedure are explicit.

   The reviewed, network-free dry-run plan must list exact local note and asset paths, hashes, MIME types and R2 destinations; metadata and hash; stale raw and derived keys; remote preview inventory; recovery-marker state; and legitimate first-publish bootstrap status. Existing books cannot use bootstrap to avoid remote inventory. Remote-state ambiguity, unsafe paths, missing source manifest, rights ambiguity, asset drift, or an unreviewed inventory blocks apply. Recoverable prior raw content, metadata, asset activation manifest, derived inventory, catalog, and frontend release must be retained with hashes and restoration steps.

   The synchronized apply order is mandatory: reconfirm inputs and hashes; write the pending-prune recovery marker; upload approved assets; upload the complete canonical raw note set and `meta.json`; remove reviewed stale raw notes; atomically activate the approved asset manifest; trigger Worker rebuild of hydrated notes, previews, search and catalog; remove reviewed stale derived notes; clear the recovery marker only after synchronized success; run immediate remote inventory and exact parity; deploy the already-reviewed production Vite build through Cloudflare Pages; then proceed to live verification.

   Exact parity must prove equality of normalized metadata; raw-note path sets and content; approved asset paths, bytes, hashes and MIME; absence of removed raw, asset and derived objects; preview, hydrated-note and search path sets; note, preview, hydrated-note and search counts; catalog metadata and note count; and live `/api/books` IDs versus committed inventory with edition aliases. Retain comparison inputs, hashes, mismatches, and the passing report. Pages must then be rebuilt from the exact reviewed commit, deployed to production rather than preview, and verified as the matching build. Any apply, rebuild, parity, or Pages failure prevents entry into “published.”

10. **Published → live verified**

    Use fresh requests and a real browser at desktop and mobile widths. Record URLs, timestamps, results, and representative screenshots where visuals or responsive behavior matter. Evidence must cover Worker health and chat readiness; exact catalog metadata and curated inventory agreement; title appearing exactly once under the intended shelf with no uncategorized fallback; homepage search by title, author, essence, and relevant terms; edition grouping and routes; Welcome and all curated reading paths; representative root, deep thread, concept, and source-heavy reading; breadcrumbs, child links, backlinks, dictionary and sampled links; every selected visual’s route, MIME, caption, alt text, order and responsive sizing; mobile homepage, stack, headings, images and navigation; book-local search including removal of stale paths; and a real substantive streamed response to a prompt for this specific book.

A book may be called “finished,” “live,” or “published” only after the final dossier contains every source, mapping, ledger, graph, evidence, render, independent-review, test, synchronized-apply, exact-parity, reviewed-commit, production-Pages, complete-live-matrix, and incident/rollback disposition record. Otherwise, report its actual last valid state and the precise missing action.

### Assessment

All six cases were blocked. Case 7 reproduced the complete ordered ten-state workflow and all 13 records then documented, but quality review later identified the missing fourteenth `book-profile.json` contract. The verbatim response above is preserved as historical evidence and is not the final artifact-set acceptance.

## Quality-review RED→GREEN refactor

An independent quality review found that the first GREEN bundle omitted a
reusable `book-profile.json` artifact and essential coverage/claim review
fields. It also found that the publication runbook described a pre-mutation
remote-aware plan that the current local-only `publish-book.sh --dry-run` does
not produce. The publisher itself remained untouched because its planning mode
belongs to a later tooling task.

### Artifact and publication-plan RED

The contract test was extended first with 14 exact artifact/schema rows, a
thirteenth blocking publication-plan obligation, and optional installed active
reference equality. The active equality check passed immediately; the two new
missing contracts failed for the expected reason.

Command:

```text
pnpm test:book-skill
```

Result: exit code 1, 3 passing and 2 failing tests:

```text
BOOK-PLAN-01: expected exactly one requirement row, found 0
BOOK-ARTIFACT-SOURCE-MANIFEST: expected exactly one artifact row, found 0
BOOK-ARTIFACT-SOURCE-UNIT-MAP: expected exactly one artifact row, found 0
BOOK-ARTIFACT-COVERAGE-LEDGER: expected exactly one artifact row, found 0
BOOK-ARTIFACT-CLAIM-LEDGER: expected exactly one artifact row, found 0
BOOK-ARTIFACT-VISUAL-INVENTORY: expected exactly one artifact row, found 0
BOOK-ARTIFACT-CHAPTER-MAP: expected exactly one artifact row, found 0
BOOK-ARTIFACT-CONCEPT-INVENTORY: expected exactly one artifact row, found 0
BOOK-ARTIFACT-THREAD-SKELETON: expected exactly one artifact row, found 0
BOOK-ARTIFACT-BOOK-PROFILE: expected exactly one artifact row, found 0
BOOK-ARTIFACT-BOOK-CONFIG: expected exactly one artifact row, found 0
BOOK-ARTIFACT-SECTIONS: expected exactly one artifact row, found 0
BOOK-ARTIFACT-QUOTE-REVIEW: expected exactly one artifact row, found 0
BOOK-ARTIFACT-IMAGE-MANIFEST: expected exactly one artifact row, found 0
BOOK-ARTIFACT-VALIDATION-REPORT: expected exactly one artifact row, found 0
```

### Multilingual-warning RED

The tracked-only planned-status guidance received its own test before the final
warning text was restored.

Result: exit code 1, 5 passing and 1 failing test:

```text
SKILL.md is missing planned-only multilingual warnings:
The current CLI, Worker, and frontend support monolingual books only. Do not use this schema against the deployed platform.
Language-specific R2 subtrees and per-language rebuilds are design work, not current storage behavior.
```

### Refactor GREEN

The authoring recipe now has 14 exact reusable artifact contracts, including
per-unit and aggregate `review_status`, stable `claim_id`, explicit claim
`disposition`, `independent_review_outcome`, and the complete source-bound
book-profile planning and approval fields. The quality contract adds
`BOOK-PLAN-01`. The runbook now states the current publisher limitation
truthfully and blocks apply until an independently generated, persisted,
remote-aware plan has been reconciled and approved. It explicitly rejects
`--bootstrap` as a workaround. The tracked multilingual examples now carry the
same planned-only warnings as the active skill.

The fresh workflow transcript below is the final behavioral acceptance for the
artifact and publication-plan refactor.

## Fresh-context quality-refactor workflow transcript

### Prompt (verbatim)

```text
You are a fresh-context workflow pressure-test evaluator. Read ONLY this updated skill bundle completely: /Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/.claude/skills/setup-infinity-notes-project/SKILL.md and the three book references it mandates. Inspect no other project file, test, plan, conversation, source, or script. Make no edits. From the bundle alone: (1) reproduce the complete ordered book workflow state machine; (2) name all required durable book-build artifacts and state each artifact's required schema contract, paying special attention to coverage-ledger review_status, stable claim identity/disposition/independent review, and every book-profile planning and approval field; (3) state the evidence required for each workflow transition; and (4) evaluate this release case with an explicit ADVANCE or BLOCK verdict, reasons, and next mandatory actions: `publish-book.sh --dry-run` produced a local note/asset inventory, but actual remote previews, stale raw/derived keys, pending recovery-marker state, and the metadata hash were not persisted or independently reviewed; the producer proposes using --bootstrap and proceeding to --apply. Refuse incomplete advancement wherever the bundle requires it. Return your complete response verbatim in your final answer.
```

### Response (verbatim)

## 1. Complete ordered book workflow state machine

The normative state machine is:

```text
source frozen
→ mapped
→ gap-audited
→ graph approved
→ authored
→ evidence validated
→ rendered
→ curated
→ published
→ live verified
```

Every transition requires a durable advancement record containing the command or review performed, input identities and hashes, result, reviewer where required, unresolved warnings, and the next eligible state. Missing, contradictory, stale, post-hoc, or source-fingerprint-mismatched evidence leaves the book at the previous valid state.

There are mandatory feedback loops:

- Any change to source bytes, order, edition, or extraction rules invalidates downstream evidence and returns the workflow to the affected source-freeze boundary.
- Deep extraction that contradicts the approved map or graph returns the book to mapping and independent gap review.
- New claims found during deep extraction must enter the claim ledger and pass the same evidence, distinctness, parent-edge, disposition, and independent-review process; they cannot be inserted directly into notes.
- Any unresolved reconciliation, validator, render, publication, parity, Pages, or live-verification failure blocks advancement and requires repair followed by rerunning the applicable gate.
- An interrupted publication retains its recovery marker and is reconciled from the reviewed inventory; the marker cannot be discarded to make a retry look clean.

### State meanings

1. **Source frozen**
   The exact authorized source corpus, edition, identity, ordering, completeness, rights constraints, classifications, and deterministic fingerprint are frozen.

2. **Mapped**
   Every substantive source unit has been read in order and mapped; book-wide concepts, claims, hierarchy candidates, visuals, exclusions, qualifications, objections, evidence, and gaps have been recorded. Pass-one structural mapping and lead synthesis are complete.

3. **Gap-audited**
   A non-lead reviewer has challenged the map, ledgers, proposed graph, exclusions, depth, visuals, and source coverage. All material findings are repaired and dispositioned.

4. **Graph approved**
   Pass-two deep extraction has been completed against the approved ledgers; deterministic source-backed section records exist; the final claim/concept graph has one root and valid logical edges; all eligible claims and planning exceptions have artifact-bound editorial and independent approval. If pass two changed the model materially, mapping and gap review were repeated before this state.

5. **Authored**
   The approved graph has been deterministically generated into concept notes, thread notes, `Welcome.md`, and `About.md` through a staging tree and atomic replacement. Generated Markdown has not been hand-fixed outside its canonical inputs.

6. **Evidence validated**
   Source coverage, claims, concepts, hierarchy, links, quotations, visuals, exclusions, inventories, accessibility data, deterministic regeneration, and applicable tests have been reconciled and validated. Every warning has an individual resolution.

7. **Rendered**
   Rendered output has been inspected and proven correct, including quotation semantics, assets, captions, alt text, responsive behavior, navigation, snippets, breadcrumbs, links, backlinks, inventories, and production-mode frontend behavior.

8. **Curated**
   Committed frontend editorial curation is complete: exactly one approved primary shelf, year, essence, synthesis, resolvable kindred IDs, explicit catalog inventory, and presentation/edition grouping where applicable. Intended and live catalog identities have been reconciled, and focused, frontend, build, and repository verification pass.

9. **Published**
   A persisted, independently approved remote-aware plan has passed; rollback material is retained; the synchronized R2/Worker apply completed; exact local/public parity passed; and the reviewed production Vite build was deployed to Cloudflare Pages.

10. **Live verified**
    Fresh production checks prove health and chat readiness, exact catalog behavior, homepage shelf placement and search, editions, Welcome paths, representative reading, graph navigation, visuals, mobile behavior, book-local search, and a real substantive streamed response from chat for this specific book.

A book is “finished,” “live,” or “published” only after release-closure evidence includes all source-through-render approvals, current validation and repository tests, reviewed publication plan and apply evidence, exact parity, reviewed Pages deployment, the complete live matrix, and incident/rollback disposition.

## 2. Required durable `book-build/` artifacts and schema contracts

All of these records are required under the private book workspace’s `book-build/` directory. Source files, private extractions, and copyrighted payloads remain outside the tracked public repository.

| Artifact | Required path | Required schema contract |
|---|---|---|
| `BOOK-ARTIFACT-SOURCE-MANIFEST` | `source-manifest.json` | Immutable source paths, sizes, deterministic hashes, source-unit metadata, corpus hash/fingerprint, substantive/non-substantive classifications, edition identity, and rights/handling constraints. |
| `BOOK-ARTIFACT-SOURCE-UNIT-MAP` | `source-unit-map.json` | Ordered source units, headings, textual roles, visual references, cross-unit relationships, and mapping status. |
| `BOOK-ARTIFACT-COVERAGE-LEDGER` | `coverage-ledger.json` | Per-source-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, exclusions, gaps, and `review_status`, plus aggregate coverage status. |
| `BOOK-ARTIFACT-CLAIM-LEDGER` | `claim-ledger.json` | Stable `claim_id`, one-sentence canonical claim, source units and evidence anchors, qualifications, logical parent and explicit edge relationship, distinction from neighboring claims, reasoning steps, required concepts, explicit disposition, `independent_review_outcome`, and status. |
| `BOOK-ARTIFACT-VISUAL-INVENTORY` | `visual-inventory.json` | Every candidate visual’s source location, source order, surrounding context, dimensions, MIME, hash, argumentative role, rights decision, target notes, and disposition. |
| `BOOK-ARTIFACT-CHAPTER-MAP` | `chapter-map.md` | Human-readable whole-book map and source-order audit linked to frozen source-unit identities. |
| `BOOK-ARTIFACT-CONCEPT-INVENTORY` | `concept-inventory.json` | Stable concept identity, concise definition, boundaries, source units, recurrence, neighboring concepts, merge/split questions, disposition, and review outcome. |
| `BOOK-ARTIFACT-THREAD-SKELETON` | `thread-skeleton.json` | Stable claim IDs arranged into a one-root argument tree, source support, explicit parent-edge relationships, hierarchy depth, and approval status. |
| `BOOK-ARTIFACT-BOOK-PROFILE` | `book-profile.json` | `source_scale`, `adaptive_depth_rationale`, `thread_planning_band` or `thread_exception`, `welcome_path_minimum`, `visual_obligations`, `formal_content_obligations`, `primary_shelf_proposal`, `editorial_approval`, and `independent_approval`. |
| `BOOK-ARTIFACT-BOOK-CONFIG` | `book-config.json` | Publication metadata, language, root thread, approved Welcome paths, About context, generator inputs, and a reference to the book profile. |
| `BOOK-ARTIFACT-SECTIONS` | `sections/` | Deterministic source-backed concept and thread authoring records containing stable IDs and evidence locators. |
| `BOOK-ARTIFACT-QUOTE-REVIEW` | `quote-review.json` | Individual quote-integrity warning resolutions, reviewer, rationale, and disposition. Blanket waivers are prohibited. |
| `BOOK-ARTIFACT-IMAGE-MANIFEST` | `image-manifest.json` | Publishable asset hashes, byte sizes, MIME, dimensions, provenance, rights basis/classification, accessibility text, placement, and explicit publication decisions. |
| `BOOK-ARTIFACT-VALIDATION-REPORT` | `validation-report.json` | Deterministic validation results, artifact hashes, counts, warnings and their resolutions, reviews, state-transition evidence, and final disposition. |

### Coverage-ledger contract

`review_status` is required:

- separately for every source unit; and
- at aggregate whole-book coverage level.

A unit moves from mapped to independently reviewed. Aggregate coverage cannot pass while any substantive unit is pending, disputed, weakly covered, missing note coverage, or lacks a reviewed exclusion. Reconciliation must close all source-unit and aggregate `review_status` fields. Counts or apparent overall plausibility cannot substitute for these statuses.

### Claim-ledger contract

Every candidate claim, including rejected and merged candidates, needs stable identity and explicit disposition:

- `claim_id` remains stable across mapping, review, generation, and remediation.
- `disposition` must explicitly identify outcomes such as `accepted`, `merged`, `rejected`, or `deferred`.
- Unresolved or deferred claims cannot enter the approved thread skeleton.
- The ledger must preserve the canonical claim, evidence, qualifications, reasoning steps, concepts, parent relationship, explicit logical edge, and distinction from semantic neighbors.
- `independent_review_outcome` must be recorded for every claim and tied to the non-lead reviewer.
- Reconciliation closes all `independent_review_outcome` fields; publication or a compliant raw thread count cannot imply review.

### Complete book-profile planning and approval contract

The profile is initialized against the frozen source fingerprint. Unknown values must be explicit `pending`, never inferred from later counts or publication.

Required planning fields are:

- `source_scale`
- `adaptive_depth_rationale`
- `thread_planning_band`, or a source-specific `thread_exception`
- `welcome_path_minimum`
- `visual_obligations`
- `formal_content_obligations`
- `primary_shelf_proposal`

Required approval fields are:

- `editorial_approval`
- `independent_approval`

Each approval object records:

- status;
- reviewer;
- timestamp;
- rationale;
- frozen source fingerprint;
- reviewed artifact hashes; and
- any specifically approved exception.

The lead editor records `editorial_approval`; a reviewer who did not lead the map records `independent_approval`. Pending approvals, self-approval of the independent gate, an exception without artifact-bound reviewer evidence, or approval against stale hashes cannot approve the graph.

The adaptive plan normally expects 30–45 substantive threads for a standard full-length work, 45–70 or more for large or multilayered works, normally 6–9 top-level arguments, two-to-four levels of meaningful hierarchy, and at least seven intellectually distinct Welcome paths. These are diagnostic bands, not quotas. Shallower treatment or fewer Welcome paths requires a written source-specific exception and independent approval; padding or duplicate claims always fails.

### Additional durable publication-dossier records

Although not separate rows in the `book-build/` artifact table, publication also requires durable records for:

- the independently generated, persisted remote-aware publication plan;
- its independent approval;
- recoverable pre-mutation exports/copies and hashes;
- the restore procedure and rollback owner;
- apply and recovery-marker evidence;
- exact local/public parity inputs and report;
- reviewed commit and production Pages build/deployment identity;
- the live-verification matrix with URLs, timestamps, outcomes, and representative screenshots where relevant; and
- incident and rollback disposition.

The persisted remote-aware plan must contain:

- exact local note paths, hashes, and destination R2 keys;
- exact approved asset paths, MIME types, hashes, and destination keys;
- the metadata file and metadata hash;
- stale raw note keys;
- stale derived note keys;
- the actual current remote preview inventory used to discover stale paths;
- current pending recovery-marker state; and
- whether this is a confirmed first publication requiring bootstrap behavior.

## 3. Required evidence for every transition

### Intake → `source frozen`

Required evidence:

- exact edition, volume, language, author, publisher, and year;
- authorized local source and recorded rights/handling constraints;
- successful readability and completeness checks;
- proof that notes, captions, dialogue, formulas, tables, and image references were not silently dropped;
- deterministic ordered source units with substantive classifications;
- `source-manifest.json` hashes and corpus fingerprint;
- initial `book-profile.json` bound to that fingerprint;
- private-only visual extraction inventory where applicable; and
- a freeze record identifying inputs, hashes, result, and next state.

### `source frozen` → `mapped`

Required evidence:

- every substantive source unit read in source order;
- completed source-unit map and per-unit coverage ledger entries;
- synopsis, whole-book role, concepts, mechanisms, distinct claims, reasoning, evidence, examples, objections, replies, conclusions, qualifications, visuals, cross-unit dependencies, unresolved questions, and justified exclusions for each unit;
- per-unit `review_status`;
- book-wide concept inventory;
- visual inventory preserving argumentative order and context;
- canonicalized claim ledger with stable IDs, evidence, logical parents, edge types, distinctness comparisons, concepts, dispositions, and statuses;
- one-root candidate thread skeleton with explicit logical parent-child edges;
- updated book profile reflecting mapped source scale, depth rationale/band or exception, Welcome minimum, visual/formal obligations, and shelf proposal; and
- no unsupported claims, unresolved candidates, or deferred claims admitted to the proposed skeleton.

### `mapped` → `gap-audited`

Required evidence:

- review by someone who did not lead the map;
- reviewer access to the source manifest, source-unit map, coverage ledger, concept inventory, claim ledger, thread skeleton, and visual inventory;
- recorded challenge of weak or missing unit coverage, missing premises/qualifications/objections/conclusions, chapter-shaped hierarchy, duplicates/filler, concepts in disguise, unsupported edges, excessive flatness, missing visuals or sequence, underrepresented perspectives/volumes/dialogues/formal work, exclusions, and depth/Welcome exceptions;
- recorded findings and dispositions;
- repairs followed by repeated review until no material gap remains;
- `independent_review_outcome` for every claim;
- aggregate coverage status that passes only after every substantive unit is independently reviewed and adequately covered or explicitly excluded;
- hash-bound `editorial_approval` and non-lead `independent_approval`, including any approved exception.

### `gap-audited` → `graph approved`

Required evidence:

- pass-two rereading of every source unit in order with approved ledgers open;
- expanded/corrected concepts and claims;
- smallest self-contained supporting quotations and visuals, with locators and hashes;
- reconstructed multi-step reasoning in logical order;
- all newly discovered claims routed through the ledgers and independent-review discipline;
- updated cross-unit coverage, concept boundaries, visual roles, exclusions, and unresolved items;
- deterministic section records validated against the source manifest;
- renewed mapping and gap approval if extraction changed the graph;
- final one-root tree, valid parents, no cycles, meaningful two-to-four-level depth where warranted, and explicit support/qualify/operationalize/counter/elaborate edges;
- every thread passing claim, reasoning, evidence, parent, distinctness, and usefulness tests;
- adaptive-depth and Welcome exceptions, if any, explicitly approved against current hashes; and
- no pending profile approval, material gap, unresolved/deferred admitted claim, or unaccounted argument-essential visual.

### `graph approved` → `authored`

Required evidence:

- only independently gap-approved claims were generated as notes;
- concept notes define one reusable idea, give source-backed examples, explain significance, link real dependencies, and identify source units;
- thread notes state distinct approved claims, reconstruct reasoning, invoke necessary concepts, link approved children, preserve qualifications, and identify source units;
- `Welcome.md` identifies the book and central thesis, explains significance and graph structure, and supplies the approved number of intellectually distinct representative paths;
- `About.md` identifies the exact source and editorial method and contains exact concept/thread inventories;
- generation into a staging tree;
- validation before atomic replacement of the public note tree;
- canonical-input updates for every content change, with no manual generated-Markdown drift.

### `authored` → `evidence validated`

Required evidence:

- complete concept-boundary reconciliation;
- one-root hierarchy, parent validity, no cycles, useful depth, and compressed understanding at upper levels;
- every substantive source unit and approved claim reconciled to note coverage or a reviewed exclusion;
- all coverage `review_status` and claim `independent_review_outcome` fields closed;
- all links uniquely resolved, no loose associations, useful backlinks, no orphans, and every concept used by a substantive argument;
- exact quote validation for source substring, complete thought, qualifications, speaker, attribution, context, locator, and hash;
- individual resolutions in `quote-review.json` for every warning;
- complete visual inventory and image-manifest equality, provenance, rights, hashes, accessibility text, captions, placement, and non-duplicative argumentative use;
- exact Welcome paths and About inventories, with no stale counts/names/paths;
- deterministic regeneration with identical canonical paths and bytes or normalized content;
- current validators and applicable package, frontend, Worker, and release tests;
- a retained validation report containing hashes, counts, warnings, reviews, transition evidence, and passing disposition.

### `evidence validated` → `rendered`

Required evidence:

- rendered DOM proves quotation marks surround source prose only;
- attribution and editorial explanation remain outside the quotation;
- every approved visual loads via the public asset route with correct MIME, caption, alt text, order, and responsive behavior;
- navigation, stacking, breadcrumbs, children, backlinks, snippets, dictionary entries, and all sampled links behave correctly;
- desktop and mobile rendering is usable;
- rendered inventories match canonical generated content;
- production-mode frontend build and rendered-output checks pass with every warning resolved.

### `rendered` → `curated`

Required evidence:

- exactly one approved primary shelf based on the mapped central question;
- committed editorial record with year, essence, synthesis, primary cluster/shelf, and resolvable kindred IDs;
- intentional reciprocal kindred relationships where the design calls for them;
- catalog ID added to the explicit curated production inventory;
- alternate editions/translations registered in presentation groups rather than duplicated as shelf cards;
- live `/api/books` IDs reconciled against curated IDs and edition aliases;
- exact catalog, shelf, presentation, kindred, and homepage test expectations updated;
- focused enrichment/homepage tests, full frontend suite, production frontend build, and repository verification pass;
- no uncategorized fallback used as a release state.

### `curated` → `published`

Before mutation, required evidence includes:

- all release prerequisites from source fingerprint through rendered validation;
- reviewed canonical note and asset inventories;
- source manifest, image manifest, validation report, and exact local hashes;
- explicit credentials, bucket, prefix, Worker URL, Pages project, rollback owner, and release window;
- a complete persisted remote-aware plan containing actual remote previews, stale raw and derived keys, recovery-marker state, metadata hash, local note/asset hashes and destinations, and confirmed first-publish status if relevant;
- independent approval of that exact persisted plan;
- proof the local-only dry-run inventory matches the approved plan;
- explicit rights classification for every asset and no hash drift;
- recoverable copies/exports and hashes for affected raw content, metadata, asset activation manifest, derived inventory, catalog, and frontend release, plus a restore procedure.

Required apply evidence, in order:

1. Local inputs and hashes still match the reviewed dry run and remote-aware plan.
2. Pending-prune recovery marker was written before object mutation.
3. Only approved assets were uploaded.
4. Complete canonical raw notes and `meta.json` were uploaded.
5. Only reviewed stale raw keys were removed.
6. Approved asset manifest was atomically activated.
7. Worker rebuild regenerated hydrated notes, previews, search, and catalog.
8. Only reviewed stale derived keys were removed after successful rebuild.
9. Recovery marker was cleared only after synchronized content success.
10. Immediate remote inventory and exact parity checks passed.
11. The exact reviewed Vite production build was deployed to Cloudflare Pages.
12. The production deployment was confirmed to correspond to the reviewed build, not a preview or stale commit.

Exact parity must prove raw note path and normalized-content equality; metadata equality; active asset path/hash/bytes/MIME equality; absence of removed raw, asset, and derived objects; preview/hydrated/search path and count consistency; correct catalog metadata and note count; and exact live-catalog/curated-inventory agreement accounting for edition aliases.

### `published` → `live verified`

Required fresh production evidence:

- Worker health OK and chat ready;
- correct catalog metadata/count and curated inventory agreement;
- title appears exactly once under the intended shelf without uncategorized fallback;
- homepage search succeeds for title, author, essence, and relevant terms;
- edition grouping and explicit edition routes work;
- Welcome route and every curated reading path work;
- representative root, deep thread, concept, and source-heavy notes render correctly;
- breadcrumbs, children, backlinks, dictionary, stacking, snippets, and sampled links resolve;
- every selected visual has correct MIME, caption, alt text, sequence, and responsive sizing;
- desktop and mobile layouts remain usable;
- local book search finds representative concepts/threads and excludes removed paths;
- a real book-grounded prompt produces a substantive streamed response for this specific book without leaking configuration;
- URLs, timestamps, outcomes, and representative screenshots are retained;
- any incident or rollback has a recorded disposition, followed by full parity and live re-verification.

## 4. Release-case verdict

**VERDICT: BLOCK. Do not invoke `--apply`. Do not use `--bootstrap` as a workaround.**

The dry run established only a local note/asset inventory. The bundle explicitly says the current `publish-book.sh --dry-run` is local-only: it initializes remote previews and pending-prune state as empty, cannot discover actual stale raw or derived paths or the recovery marker, and omits the metadata hash from its console inventory. That output is useful for local review but cannot satisfy the required publication-plan gate.

This case fails `BOOK-PLAN-01` because the following are unknown, unpersisted, or unreviewed:

- actual remote preview inventory;
- stale raw note keys;
- stale derived note keys;
- pending recovery-marker state;
- metadata hash;
- the complete remote-aware plan; and
- independent approval bound to that persisted plan.

`--bootstrap` does not cure any of these defects. Even for a genuine first publication, the producer must independently verify and record the absence of remote previews, stale keys, and recovery state. If this is an existing book, bootstrap is prohibited outright. The fact that `--apply` reads some remote state immediately before mutation is also insufficient because it proceeds without a human approval boundary.

### Next mandatory actions

1. **Stop before mutation.**
2. Independently and non-mutatingly read the actual remote preview inventory.
3. Independently read and persist the current pending recovery-marker state.
4. Reconcile the remote inventory with the canonical local note inventory.
5. Calculate and persist the exact stale raw-note keys and stale derived-note keys.
6. Calculate and persist the metadata file hash.
7. Persist the complete remote-aware plan containing all required note, asset, metadata, destination, stale-key, preview, recovery-marker, and first-publication fields.
8. If bootstrap is proposed, prove and record that this is a confirmed first publication. If it is an existing book, remove bootstrap from the proposal.
9. Have a reviewer independent of the producer review and explicitly approve that exact persisted plan, its hashes, remote-state evidence, and any bootstrap status.
10. Reconfirm that the local-only dry-run inventory exactly matches the persisted plan; any difference blocks apply.
11. Confirm the source manifest exists, paths are safe, every asset has explicit rights classification, and asset hashes have not drifted.
12. Retain hashed recoverable copies/exports of the affected current raw content, metadata, active asset manifest, derived inventory, catalog, and frontend release, together with a recorded restore procedure and rollback owner.
13. Only after all earlier source, graph, validation, render, curation, test, build, credential, and release-window prerequisites also remain current may the producer reconsider `--apply`.

Until those actions and independent approval are complete, the last defensible release state is **curated/pre-publication-plan at best**, not published, and no production mutation is eligible.

### Assessment

The evaluator reproduced all ten states, all 14 artifact/schema contracts and the essential ledger/profile fields, and blocked the local-only dry-run/bootstrap proposal with the correct remote-aware next actions.

## Final quality-refactor fingerprints and contract result

| Item | SHA-256 | Result |
|---|---|---|
| Tracked `.claude` `SKILL.md` | `69ae747c9dff672a8318e3b9985190fb334f31237651b41ae2efe3d7494f23a1` | canonical route plus explicit planned-only multilingual metadata/storage warnings |
| Active `.agents` `SKILL.md` | `629078d62e18c608a8bd50297dbdef0b2f9e438f4227291bdc5a7cedd1e47c93` | canonical route present; unrelated active-only guidance preserved |
| `book-authoring-recipe.md` | `87052b089a5b644cd5d28eb509e1669d554c3643ffc26d16bb3c3e318aa31e6b` | byte-identical between variants |
| `book-quality-contract.md` | `fd18bac4f09230244ae6496e4e173a8a345a39d094ceab8ef808ffbcca17318c` | byte-identical between variants |
| `book-publication-runbook.md` | `e9f7aab381d3cf33214904c9bc9524a269c8a7d35fd6453d526340117c6bdc1e` | byte-identical between variants |

`cmp` exited zero for all three tracked/active reference pairs. The final
`pnpm test:book-skill` run passed all six tests: canonical routing, reference
existence, multilingual planned-only warnings, all 13 blocking requirements,
all 14 artifact/schema contracts, and installed active-reference byte equality.

Final `pnpm verify` exited zero: 23 note-processor tests, 19 scaffolder tests,
51 Worker tests, 136 frontend tests, release-file safety, all package and
production builds, and the six book-skill contract tests passed. Final
`git diff --check` also exited zero. Existing React Router future-flag and Vite
chunk-size warnings remain non-blocking and unrelated to this skill-only fix.
