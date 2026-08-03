# Book Authoring Recipe

Use this recipe for every new book and for any audit, repair, or remediation
that changes a book's intellectual graph. Read it together with
`book-quality-contract.md` and `book-publication-runbook.md` before acting.

## Core rule and state machine

Treat a book as a source-grounded editorial system, not a pile of chapter
summaries. The workflow is:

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

Each transition requires durable evidence. Never begin downstream work because
a count, upload, build, or spot check looks plausible.

## Durable records

Keep these records under the private book workspace's `book-build/` directory.
Source files, extracted private assets, and copyrighted payloads stay outside
the tracked public repository.

| Record | Required contents |
|---|---|
| `source-manifest.json` | Immutable source paths, sizes, hashes, source-unit metadata, corpus hash, and classifications |
| `source-unit-map.json` | Ordered source units, headings, textual role, visual references, and cross-unit relationships |
| `coverage-ledger.json` | Per-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, exclusions, and gaps |
| `claim-ledger.json` | Canonical claim, evidence, parent relationship, distinction from neighbors, reasoning steps, concepts, and status |
| `visual-inventory.json` | Every candidate visual's source location, order, context, dimensions, MIME, hash, role, rights decision, and target notes |
| `chapter-map.md` | Human-readable whole-book map and source-order audit |
| `concept-inventory.json` | Candidate concepts, boundaries, source units, recurrence, and disposition |
| `thread-skeleton.json` | One-root argument tree with source support and proposed parent-child relationships |
| `book-config.json` | Metadata, language, root thread, Welcome paths, About context, and generator inputs |
| `sections/` | Source-backed concept and thread authoring records used to generate notes |
| `quote-review.json` | Specific resolutions for quote-integrity warnings; no blanket waivers |
| `image-manifest.json` | Publishable asset hashes, MIME, dimensions, provenance, rights, and explicit publication decisions |
| `validation-report.json` | Deterministic validation results, counts, warnings, reviews, and state-transition evidence |

Do not manufacture a record after the fact merely to justify work that already
advanced. Update it at the stage where the evidence is discovered.

## Phase 0: Intake and source freeze

1. Identify the exact source edition, volume, language, author, publisher, and
   year. For multi-volume treatment, give every unit and evidence record a
   volume identifier while retaining one presentation-book identity.
2. Work from an authorized local source. Do not commit the source or private
   extraction. Record rights and handling constraints before extracting assets.
3. Validate that every input is readable and complete. Convert it into stable,
   ordered textual source units without silently dropping notes, captions,
   dialogue, formulas, tables, or image references.
4. Generate `source-manifest.json` with deterministic hashes and classify each
   unit as substantive or non-substantive. Generate a corpus fingerprint.
5. Extract EPUB visuals only into a dedicated private inventory. Initial
   extraction is non-publishable; later publication requires explicit
   provenance and rights classification.
6. Freeze the manifest before mapping. If source bytes, ordering, edition, or
   extraction rules change, invalidate downstream evidence and restart from the
   affected boundary.

Current tooling includes `scripts/book-rewrite/source-manifest.mjs` and
`scripts/book-rewrite/extract-epub-images.mjs`. Inspect their current CLI and
tests before use; do not rely on remembered flags.

## Pass 1: Whole-book mapping

Read every substantive source unit in order. This is a complete read whose
output is a map, not a skim or a chapter-title transcription.

For each unit, update the source-unit map and coverage ledger with:

- a synopsis and the unit's role in the whole book;
- concepts or mechanisms introduced, sharpened, qualified, or rejected;
- distinct claims and the reasoning steps offered for them;
- evidence, examples, counterexamples, objections, replies, and conclusions;
- qualifications that limit a claim's scope;
- visual evidence, including order and comparison when sequence matters;
- cross-unit dependencies and unresolved questions;
- deliberate exclusions with source-specific editorial reasons.

Maintain two book-wide synthesis artifacts in parallel:

### Concept inventory

A concept says what a reusable term, mechanism, institution, distinction, or
model is. Record its proposed name, concise definition, source units,
recurrence, neighboring concepts, and merge/split questions.

Do not promote a one-off example into a concept merely to increase counts. Do
not leave two concepts whose boundaries a reader could not distinguish.

### Thread skeleton

A thread states a claim the author supports. Name it as an argument, not a
topic or chapter. Build one central root, major argumentative branches, and
supporting or elaborating children. Chapter order may supply evidence, but it
does not define the argument hierarchy.

For every parent-child edge, write the relationship explicitly: the child must
support, qualify, operationalize, counter, or elaborate the parent. Mere
thematic similarity belongs in contextual links, not in the hierarchy.

## Lead synthesis and claim ledger

After the mapping read, synthesize all candidate claims into
`claim-ledger.json`:

1. Canonicalize each claim in one clear sentence.
2. Attach source units, evidence anchors, qualifications, and required reasoning
   steps.
3. Identify its logical parent and state the edge relationship.
4. Compare it with every nearby claim. Merge paraphrases and reject weak,
   chapter-label, example-only, and filler candidates.
5. Link the concepts needed to understand the reasoning.
6. Mark unresolved evidence or boundary questions; unresolved claims cannot
   enter the approved skeleton.
7. Apply the adaptive depth contract from `book-quality-contract.md`. Counts
   are diagnostic bands, never permission to pad or stop reading.

The lead synthesis owns coherence across units. It must not erase important
minority claims, counterarguments, or late-book qualifications simply because
they complicate the central story.

## Independent gap review

After mapping and before authoring, give a reviewer who did not lead the map the
source manifest, source-unit map, coverage ledger, concept inventory, claim
ledger, thread skeleton, and visual inventory.

The reviewer must challenge:

- uncovered or weakly covered substantive units;
- claims missing a premise, qualification, objection, or conclusion;
- a tree that mirrors the table of contents;
- duplicate, overly broad, weak, or filler threads;
- concepts that are examples or arguments in disguise;
- unsupported parent-child edges or an overly flat hierarchy;
- missing argument-essential visuals or lost sequence;
- underrepresented perspectives, periods, volumes, dialogues, or formal work;
- proposed exclusions and any below-normal depth or Welcome-path exception.

Record findings and dispositions. Repair the ledgers and repeat review until no
material gap is unresolved. The lead author cannot self-approve this gate.

## Pass 2: Deep extraction and authoring records

Re-read every source unit in order with the approved ledgers open. For each
unit:

1. Expand or correct the concepts and claims assigned to it.
2. Capture the smallest self-contained quotation or visual that actually
   supports each claim. Preserve the source wording and material
   qualifications; store locators and hashes in build provenance.
3. Reconstruct reasoning in logical order rather than copying presentation
   order. A thread needs multiple meaningful steps, not a claim plus decorative
   links.
4. Add new claims only through the same ledger, distinctness, evidence, parent,
   and gap-review discipline. Do not smuggle discoveries directly into notes.
5. Update cross-unit coverage, concept boundaries, visual roles, exclusions,
   and unresolved items as the deeper read changes the map.
6. Produce deterministic section records. Validate each section against the
   source manifest before generation.

When deep extraction contradicts the approved graph, return to mapping and gap
review. Approval is not a reason to preserve a wrong model.

## Graph approval and note generation

Only an independently gap-approved claim ledger may become notes.

- A concept note defines one reusable idea, gives source-backed examples,
  explains why it matters, links only genuine dependencies, and lists its
  source units.
- A thread note opens with a distinct claim, reconstructs its reasoning,
  invokes supporting concepts, links approved children, preserves meaningful
  qualifications, and lists its source units.
- `Welcome.md` explains the book for a new reader and offers representative
  curated paths, including the root and intellectually different entrances.
- `About.md` identifies the exact source and explains the editorial method and
  complete concept/thread inventory.

Generate into a staging tree, validate it, and replace the public note tree
atomically. Never hand-fix generated Markdown without updating its canonical
input record. Current generation and validation live under
`scripts/book-rewrite/`; inspect the current scripts and tests before running.

## Reconciliation

Before publication, audit the complete generated graph:

1. **Concept boundaries:** merge synonyms, split compound concepts, distinguish
   neighbors, and verify self-contained snippets and definitions.
2. **Argument hierarchy:** confirm one root, valid parent relationships, no
   cycles, meaningful depth, and compressed understanding at each level.
3. **Coverage:** reconcile every substantive source unit and every approved
   claim with its note coverage or reviewed exclusion.
4. **Links:** resolve every link, remove loose associations, confirm backlinks
   are useful, and prove every concept is used by an argument.
5. **Evidence:** rerun source, quotation, citation, visual, and rendered-output
   checks; resolve every warning individually.
6. **Navigation:** make `Welcome.md` representative and `About.md` inventories
   exact; remove stale counts, names, paths, and generated artifacts.
7. **Determinism:** regenerate from unchanged canonical inputs and compare the
   resulting path set and bytes or normalized content.

## Existing-book remediation

Repair an existing book without discarding sound work:

1. Freeze the exact source and baseline the current notes, graph, quotes,
   images, paths, and public state.
2. Reverse-map existing notes into the coverage and claim ledgers.
3. Preserve valid claims, wording, evidence, identifiers, and links unless a
   recorded defect requires change.
4. Run the whole-book mapping and independent gap review against the source.
5. Add only distinct missing coverage; remove or merge duplication and padding.
6. Reconcile changed Welcome paths, About inventories, editorial metadata,
   stale R2 objects, and exact local/public parity.

A remediation is not complete because its thread count increased. The ledger
must show what source-grounded gap each change closes.

## Advancement evidence

At every state transition, record the command or review, inputs and hashes,
result, reviewer where required, unresolved warnings, and next eligible state.
If evidence is missing, contradictory, stale, or produced against different
source bytes, stop at the previous valid state.

The historical `.ai/analyses/01_book-to-infinity-notes-recipe.md` contains
useful lineage but obsolete Next.js and Vercel deployment material. It is not
the operational authority. The current platform is Hono on Cloudflare Workers,
R2 content storage, a Vite React frontend, and Cloudflare Pages.
