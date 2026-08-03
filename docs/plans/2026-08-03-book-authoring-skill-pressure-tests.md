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
| Creation, authoring, auditing, repairing, remediating, and publishing route through all three named references, read completely before action | Canonical routing statement and all paths missing | Agents had no complete end-to-end book-work route | Pending Task 2 |
| `BOOK-SOURCE-01` — source freeze and fingerprint | BLOCKING row missing | Not independently specified in the scenarios | Pending Task 2 |
| `BOOK-MAP-01` — two-pass mapping | BLOCKING row missing | Chapter-shaped mapping was allowed to advance | Pending Task 2 |
| `BOOK-LEDGER-01` — coverage and claim ledgers | BLOCKING row missing | Shallow, duplicate, and filler claims were allowed to advance | Pending Task 2 |
| `BOOK-DEPTH-01` — adaptive depth without padding | BLOCKING row missing | No source-responsive depth gate was found | Pending Task 2 |
| `BOOK-VISUAL-01` — argument-essential visual evidence | BLOCKING row missing | Prose-only visual-book treatment was allowed to advance | Pending Task 2 |
| `BOOK-QUOTE-01` — exact and contextually sound quotations | BLOCKING row missing | Exact but fragmentary/misattributed quotations were allowed to advance | Pending Task 2 |
| `BOOK-GAP-01` — independent gap review | BLOCKING row missing | No independent coverage-gap gate was found | Pending Task 2 |
| `BOOK-WELCOME-01` — at least seven Welcome paths or reviewed exception | BLOCKING row missing | Only general reachability from `Welcome.md` was required | Pending Task 2 |
| `BOOK-CURATION-01` — editorial homepage curation | BLOCKING row missing, despite weaker prose guidance | Both agents correctly blocked scenario 5 | Pending Task 2 |
| `BOOK-PARITY-01` — exact local/public parity | BLOCKING row missing | Both agents allowed scenario 6 to advance | Pending Task 2 |
| `BOOK-PAGES-01` — reviewed Cloudflare Pages deployment | BLOCKING row missing, despite weaker prose guidance | Both agents required deployment in scenario 5 | Pending Task 2 |
| `BOOK-CHAT-01` — live chat verification | BLOCKING row missing | Agents inferred chat verification from the existing publication list | Pending Task 2 |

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

## GREEN placeholders (Task 2)

- Updated tracked-skill hash: pending
- Updated active-skill hash: pending
- Three reference-file hashes and byte-equality evidence: pending
- `pnpm test:book-skill` GREEN transcript: pending
- Fresh-context GREEN transcript A: pending
- Fresh-context GREEN transcript B: pending
- Loopholes found during GREEN/REFACTOR: pending
- Final acceptance-matrix disposition: pending
