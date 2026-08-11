# Book Authoring Recipe

Use this recipe for every new book and for any audit, repair, or remediation
that changes a book's intellectual graph. Read it together with
`note-decoder-contract.md`, `book-quality-contract.md`, and
`book-publication-runbook.md` before acting.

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

### Repeated books and batch execution

A requested batch is repeated application of this recipe, once for each
presentation book. Do not replace those executions with a new batch framework,
custom validator family, or per-book toolchain unless a demonstrated missing
capability blocks a concrete book and the smallest reusable repair is approved.

Before opening a new intake, compare its canonical candidate identities and
presentation identity with existing finalized manifests. When the exact source
candidate set and intended presentation already exist in a complete build,
verify and reuse that presentation; record the idempotent skip instead of
creating a duplicate directory, catalog ID, graph, or release.

### Project-authorized batch fast track

When the project owner explicitly authorizes a time-bounded batch fast track,
record its batch ID, effective start and end, revocation state, and the exact
presentations it covers. Apply the same source-grounded recipe with a bounded editorial acceptance
instead of recursive whole-book re-review. This mode never weakens source
identity, authorization, rights, source coverage, evidence semantics, quote
integrity, essential-visual fidelity, privacy, canonical validation,
determinism, curation, remote-state planning, rollback, exact public parity,
or live-release verification.

The pre-authoring gap gate in this mode is the current canonical ledger
validation plus the private project authorization; it does not require a
separate iterative editorial review. Use one focused post-authoring acceptance
pass. It must inspect
the root, every top-level branch, a representative deep thread and concept per
branch, Welcome and About, every public asset, and all changed acceptance
artifacts. For a first authoring run, the required public sample is the root,
top-level branch notes, representative deep notes, concepts, Welcome, About,
metadata, and every public asset—not every generated note.
For a finding to block, bind it to a contract requirement, the affected
artifact hash, and a material consequence: unsupported evidence, altered source
meaning, missing substantive coverage, invalid graph/navigation, rights or
privacy exposure, or an unsafe public release. Styling, optional topology
refinement, title casing, and other feedback that does not meet that threshold
are private advisory backlog items.

### Fast-track review budget

Treat the focused acceptance as one bounded decision, not an invitation to
launch parallel editorial investigations. Do not reopen pre-authoring mapping,
commission a second whole-book critique, or iterate on advisory polish after
the required sample and deterministic gates pass. A follow-up is allowed only
for the one recorded material finding; it must be limited to that finding's
artifact and its direct dependency closure. If no material finding is recorded,
publish after the required release checks. Record deferred polish in the
private backlog without making it a release condition.

Allow one focused repair pass. In the existing `validation-report.json`, record
the before/after hashes, changed paths and fields, affected source units,
claims, concepts, notes, direct graph-link closure, and unexpected differences.
An unexpected semantic, public-output, or transitive graph difference escalates
to material. Revalidate the recorded impact set, then rerun canonical
validation, deterministic rendering, privacy checks, and all release-safety
gates. Do not reopen unchanged dossier artifacts. A remaining material failure
pauses only that book; a remaining advisory item does not. Record the explicit
project authorization and acceptance privately in `book-build/`; never place an
owner, reviewer, signer, or approval-role identity in public Markdown,
metadata, or assets.

Project-owner authorization is a private governance authorization, not a
fabricated independent-editorial signature. Where the current executable schema
requires a distinct human reviewer, the project owner must designate a real
private reviewer with a truthful, schema-valid record; fast track removes
repeated review rounds, not that schema requirement. If the owner also led the
authoring and no distinct reviewer is available, the book stays at the current
approval boundary. The private acceptance record must also list the literal
names and role labels that the public identity scan must exclude from notes,
metadata, and assets.

## Durable records

Keep these records under the private book workspace's `book-build/` directory.
Source files, extracted private assets, and copyrighted payloads stay outside
the tracked public repository.

| Artifact ID | Path | Obligation | Required schema contract |
|---|---|---|---|
| BOOK-ARTIFACT-SOURCE-MANIFEST | `source-manifest.json` | REQUIRED | Schema v2 staged multi-source identity: ordered candidates with scoped authorizations; pre-extraction null byte-derived fields; extraction tool, rules, review evidence and normalized candidate/unit bindings; finalized deterministic source paths, sizes, hashes, corpus, classifications, edition/volume identity, and rights/handling constraints. |
| BOOK-ARTIFACT-SOURCE-UNIT-MAP | `source-unit-map.json` | REQUIRED | Ordered source units, headings, textual roles, visual references, cross-unit relationships, and mapping status. |
| BOOK-ARTIFACT-COVERAGE-LEDGER | `coverage-ledger.json` | REQUIRED | Per-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, exclusions, gaps, and review_status. |
| BOOK-ARTIFACT-CLAIM-LEDGER | `claim-ledger.json` | REQUIRED | Stable claim_id, canonical claim, evidence, qualifications, parent relationship, distinction from neighbors, reasoning steps, concepts, disposition, independent_review_outcome, and status. |
| BOOK-ARTIFACT-VISUAL-INVENTORY | `visual-inventory.json` | REQUIRED | Every candidate visual's source location, order, context, dimensions, MIME, hash, argumentative role, rights decision, target notes, and disposition. |
| BOOK-ARTIFACT-CHAPTER-MAP | `chapter-map.md` | REQUIRED | Human-readable whole-book map and source-order audit linked to frozen source-unit identities. |
| BOOK-ARTIFACT-CONCEPT-INVENTORY | `concept-inventory.json` | REQUIRED | Stable concept identity, definition, boundaries, source units, recurrence, neighboring concepts, merge/split questions, disposition, and review outcome. |
| BOOK-ARTIFACT-THREAD-SKELETON | `thread-skeleton.json` | REQUIRED | Stable claim IDs in a one-root argument tree with source support, explicit parent-edge relationships, depth, and approval status. |
| BOOK-ARTIFACT-BOOK-PROFILE | `book-profile.json` | REQUIRED | source_scale, adaptive_depth_rationale, thread_planning_band or thread_exception, welcome_path_minimum, visual_obligations, formal_content_obligations, primary_shelf_proposal, editorial_approval, and independent_approval. |
| BOOK-ARTIFACT-BOOK-CONFIG | `book-config.json` | REQUIRED | Publication metadata, language, root thread, approved Welcome paths, About context, generator inputs, and book-profile reference. |
| BOOK-ARTIFACT-SECTIONS | `sections/` | REQUIRED | Deterministic source-backed decoder records with stable IDs, roles, definitions or claims, typed reasoning, boundaries, anchors, qualifications, consequences, relationship roles, evidence locators, and source bindings. |
| BOOK-ARTIFACT-QUOTE-REVIEW | `quote-review.json` | REQUIRED | Specific quote-integrity warning resolutions, reviewer, rationale, and disposition; no blanket waivers. |
| BOOK-ARTIFACT-IMAGE-MANIFEST | `image-manifest.json` and `book-build/image-manifest.json` | REQUIRED | Publishable asset hashes, bytes, MIME, dimensions, provenance, rights, accessibility text, placement, and explicit publication decisions. The release validator requires this manifest at both the book root and under `book-build/`; see "Deterministic toolchain constraints" below. |
| BOOK-ARTIFACT-VALIDATION-REPORT | `validation-report.json` | REQUIRED | Deterministic validation results plus private hash-bound decoder acceptance: rubric version, section-record hash, one exact note hash per stable decoder, required 0/1/2 dimension scores, rationales, and final dispositions. |

Do not manufacture a record after the fact merely to justify work that already
advanced. Update it at the stage where the evidence is discovered.

### Canonical ledger schema gate

`scripts/booklib/validate-ledgers.mjs` is the executable schema authority for
the durable mapping artifacts. Before creating or migrating a book's mapping,
inspect that script and its tests, then generate its current closed schema
directly; a bespoke, legacy, or merely similarly named ledger family is not an
acceptable substitute. Do not defer this check until publication:

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/<book-id>
```

This command must pass before the Pass 1 packet can receive independent
approval. After final approvals, deterministic authoring, and reader-facing
metadata are in place, the release form must also pass before a remote-aware
publication plan is prepared:

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/<book-id> --release
```

Treat every diagnostic as a schema, evidence, or approval defect. Do not
silence it, invent a parallel validator, or treat a custom audit as an
equivalent release gate. A migration that changes approved mapping artifacts
returns the book to the affected mapping and independent-review gates.

Where the canonical schema requires `method: human_editorial_review`, record
that only after an identified human has reviewed the exact hash-bound dossier.
An AI review, a generic project authorization, or a later publication result
cannot be represented as that human signature.

`book-profile.json` is the reusable, source-responsive planning contract. Its
approval objects record status, reviewer, timestamp, rationale, and frozen
source fingerprint. Initialize unknown values explicitly as pending; never
infer approval from a count or later publication. `coverage-ledger.json` uses
`review_status` per source unit and for aggregate coverage. Every claim receives
a stable `claim_id`, an explicit `disposition` such as accepted, merged,
rejected, or deferred, and an `independent_review_outcome` tied to the reviewer.

### Deterministic toolchain constraints

The greenfield authoring scripts enforce several ordering and location
requirements that are not obvious from their individual help text. Violating
any of them produces a silent failure or a stale artifact that passes a local
check but fails the release gate.

**Render overwrites acceptance.** `render-notes.mjs` regenerates the entire
`validation-report.json` on every run, including the `decoder_acceptance`
block. Author acceptance only after the final deterministic render and never
render again afterward. The canonical builder is
`node scripts/booklib/build-acceptance.mjs <bookDir>`: it reads
`sections/*.json` and `notes/**/*.md`, computes the section-records hash and
per-note SHA-256, and writes the acceptance block with every required dimension
scored 2 and a source-specific rationale. If a re-render is required after
acceptance was authored, re-author acceptance as the last write before release.

**Image manifest dual location.** The release validator requires
`image-manifest.json` at two locations: `examples/<book-id>/image-manifest.json`
(the book root, read by the renderer and link checker) and
`examples/<book-id>/book-build/image-manifest.json` (read only by the release
form of the ledger validator). For a no-visual book both are the same empty
manifest: `{ schema_version: 1, asset_root: "<book>/assets", files: [] }`.
Materialize the `book-build/` copy from the book-root copy; the renderer does
not create it automatically. Create the empty `assets/` directory so the
`asset_root` resolves.

**Prepare-config generates Welcome stubs.** `prepare-config.mjs` emits
`book-config.json` with placeholder `welcome.reading_paths` entries containing
only `{ label, items }`. Before validation can pass, rewrite each path with
all seven required fields: `path_id` (unique), `label`, `question`, `status`
(must be `"approved"`), `rationale`, `representative_claim_ids` (real claim IDs
from the claim ledger), and `items` (each with a thread NAME and description).
At least one path must include the root thread in its items. The
`welcome_path_minimum` from `book-profile.json` sets the count floor (typically
7–10).

**Welcome paths fingerprint is manual.** After editing reading paths, set
`welcome.paths_fingerprint` to the value the ledger validator computes. Run
`node scripts/booklib/validate-ledgers.mjs --book examples/<book-id>` and read
`fingerprints.welcome_paths_sha256` from its JSON output, then write that value
into `book-config.json`. The same applies to
`welcome.semantic_distinctness_review.reviewed_paths_sha256`—it must equal
`paths_fingerprint`.

**Thread depth convention.** In `thread-skeleton.json`, depth starts at 1 for
the root thread, 2 for its children, 3 for grandchildren, and so on. A null or
absent `parent_thread_id` identifies the root. Mismatched depths are a
validator error; recompute all depths after any structural edit.

**Two semantic-distinctness review blocks.** The release gate checks two
separate `semantic_distinctness_review` objects: one in `book-config.json`
under `welcome` (for the Welcome path set) and one in `claim-ledger.json` (for
the accepted claims). Both must be
`{ status: "approved", reviewer: { identity, role }, reviewed_at: "<ISO timestamp>", rationale: "<meaningful>", method: "human_editorial_review" }`.
The Welcome review also requires `reviewed_paths_sha256` matching
`paths_fingerprint`.

**Unit reclassification rebinds the manifest hash.** Reclassifying a source
unit from substantive to non-substantive (or vice versa) after manifest
finalization changes `source-manifest.json` and therefore its SHA-256. After
any reclassification, rebind the new manifest hash in all six durable records:
`book-profile`, `claim-ledger`, `coverage-ledger`, `source-unit-map`,
`thread-skeleton`, and `visual-inventory`. The frozen corpus content hash (the
hash of the source file bytes) is unchanged; only the manifest metadata hash
changes. Update `book-profile.substantive_unit_count` and `profile_fingerprint`
to match.

**Unsafe characters in note names.** Note filenames derive from concept and
thread `name` fields. The characters `*`, `<`, `>`, `?`, `"`, `|`, `\`, and
`:` are unsafe in filenames and cause `render-notes.mjs` to fail with an
`unsafe-slug` or `unsafe-canonical-slug` error. If the source's notation
requires such a character (e.g. `u*` for the natural rate of unemployment,
`r>g` for Piketty's inequality), spell it out in words instead (`Natural Rate
of Unemployment (u-star)`, `Piketty's rg Should Be Inverted to rg`).

### Legacy remediation and workspace handoff

Repair legacy books without discarding sound work. First baseline the frozen
source, existing public artifacts, graph, and durable records; preserve valid
identifiers, claims, evidence, links, and prose unless a recorded defect
requires change. Mark the workspace with the applicable legacy readiness state
from `book-publication-runbook.md` before it crosses a publication boundary.

Private book workspaces may be ignored or untracked. They do not move through
Git merges. Hand them off by a canonical-path and hash-reconciled private
transfer that records the source manifest, normalized private source root,
durable build artifacts, public artifact inventory, and their hashes. Moving a
normalized private source root invalidates the old path binding and requires
the current staged intake and finalization boundary to be rerun before any
release plan. A repository merge may carry committed platform code and
curation only; it never proves private workspace provenance.

## Phase 0: Intake and source freeze

One presentation book always has one ordered, non-empty `candidates[]` array.
It includes every exact input edition and volume even when the presentation has
only one candidate. A singular `source` field is not a substitute. Use stable
candidate IDs; for a multi-volume work, use volume-scoped IDs such as `v1` and
`v2`, and carry that ID and volume through every unit and evidence locator.

### Authorization before source access

For every exact candidate, record all four independent authorization scopes:
`private_processing`, `quotation_publication`, `source_visual_publication`, and
`derived_diagram_publication`. Each record includes a stable authorization ID,
candidate ID and path, status, evidence basis and reference, authorizer or
reviewer identity and role, confirmation time, permitted scope, constraints,
and expiry or review date. The only admissible evidence bases are:

1. documented user or organization attestation that the exact copy is lawfully
   held and may be used for the stated scope;
2. publisher or rightsholder permission or license;
3. a documented public-domain or open-license basis; or
4. recorded counsel, legal, or fair-use review appropriate to the exact scope.

File possession, a filename, archive provenance, or a request to process the
book is never authorization. All candidates need current, affirmative
`private_processing: approved` evidence before any candidate or source byte
read. This is an all-candidate gate: do not inspect an approved volume while
another candidate remains pending, denied, expired, ambiguous, or hollow.
Tool errors never imply source absence or authorization; record the error as an
unknown or blocked observation and resolve the actual evidence.

Private-processing approval authorizes private transformation only. Public
quotations require current `quotation_publication: approved`, source images
require current `source_visual_publication: approved`, and derived diagrams
require current `derived_diagram_publication: approved`. One scope never
implies another. Keep a public artifact blocked while its own scope is pending,
denied, expired, ambiguous, or bound to a different candidate or use.

### Schema v2 staged manifest

Immediately after the all-candidate private-processing attestation and before
any source-byte read, create `book-build/source-manifest.json` with
`schema_version: 2` and `stage: pre-extraction`. Record the exact presentation
identity, ordered candidates, edition and volume metadata, exact candidate
paths, all authorization objects, handling constraints, intended
transformations and publication, and the private normalization target. At
`pre-extraction`, candidate `bytes` is `null` and `sha256` is `null`; extraction,
normalized-source, unit, corpus, file-count, ZIP, and validation fields are
also explicitly `null` or pending. Pre-extraction permits no size, hash, ZIP,
or content access. Do not fill byte-derived values from filenames, prior runs,
memory, or another edition.

The governance object is concrete: `handling.text_quotations.constraints` and
`handling.source_visuals.constraints` are non-empty meaningful lists;
`constraints.storage` is meaningful and `constraints.redistribution` is an
explicit boolean; `intended_transformations` is a non-empty meaningful list;
and each `intended_publication` entry names its `authorization_scope` and the
aggregate candidate authorization status. Set `normalization_target` exactly to
`book-build/source-private`. Missing, placeholder, cross-scoped, or internally
inconsistent governance blocks extraction.

After the skeleton exists, perform metadata-only path identity checks before
the extraction tool reads bytes. Require exact canonical absolute paths with no
traversal, symlink, hardlink, realpath aliases, or duplicate candidates. Reject
lexical variants and different paths that resolve to the same file identity.
Do not use globs, a directory as a candidate, or a path outside the authorized
candidate set.

The authorized external extractor may then validate and normalize every
candidate. It advances the manifest to `stage: extraction_validated` only with
exact numeric `schema_version: 2`, immutable per-candidate bytes and SHA-256,
the extraction tool name and version, explicit extraction rules, and review
evidence identifying the validation outcome, archive test, evidence reference,
reviewer identity and role, and validation time. Its normalized-source record
contains the canonical absolute private root, corpus SHA-256, file count,
ordered normalized candidate bindings, and ordered units. Every per-unit record
contains source-unit ID, order, safe relative path, candidate ID, volume,
bytes, SHA-256, and classification. Every unit binds to exactly one candidate;
every candidate must supply at least one normalized unit; and the file count
must equal the unit count.

Only exact numeric `schema_version: 2` may enter `extraction_validated`.

The deterministic private build may consume only `extraction_validated`. It
advances the manifest to `finalized` only after deterministic build validation
recomputes and binds the canonical private source root, corpus hash, file count,
word count, and finalized files to the reviewed normalized units. A rerun is
allowed only with exact identical bindings for candidate identity, order,
volume, path, bytes, SHA-256, extraction evidence, normalized units, and corpus.
Any changed binding requires a new staged intake and invalidates downstream
evidence; never silently rewrite a finalized manifest.

| Stage | Eligible operation | Blocking condition |
|---|---|---|
| `pre-extraction` | Record authorization, handling, intended use, and metadata-only canonical path identity | Any size/hash/ZIP/content read; any non-null byte-derived field; any candidate without current approved private processing |
| `extraction_validated` | Deterministic private source build | Missing/changed candidate fingerprint, extraction tool/rules/review evidence, normalized binding, candidate coverage, or unit binding |
| `finalized` | Whole-book mapping against the frozen fingerprint | Build output differs from reviewed normalized units or an exact-binding rerun |

Pressure decisions follow directly: block a pre-extraction hash read; block a
singular-only treatment that omits a second volume; block hollow authorization;
block canonical alias or duplicate-candidate intake; allow a correctly staged
two-volume build only after all `v1`/`v2` authorizations, fingerprints,
normalized bindings, and extraction review evidence pass.

### Freeze the validated source

1. Validate that every authorized input is readable and complete. Convert it
   into stable, ordered textual source units without silently dropping notes,
   captions, dialogue, formulas, tables, or image references.
2. Finalize `source-manifest.json` with the deterministic bindings above and
   classify each unit as substantive or non-substantive. Generate a corpus
   fingerprint.
3. Initialize `book-profile.json` against that fingerprint. Record
   `source_scale`, the provisional `adaptive_depth_rationale`, a provisional
   `thread_planning_band` or pending `thread_exception`, the
   `welcome_path_minimum`, known `visual_obligations` and
   `formal_content_obligations`, and a pending `primary_shelf_proposal`.
4. Extract EPUB visuals only into a dedicated private inventory. Initial
   extraction is non-publishable; later publication requires explicit
   provenance and rights classification.
5. Freeze the manifest before mapping. If source bytes, ordering, edition, or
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

Set each unit's `review_status` as it moves from mapped to independently
reviewed, and maintain an aggregate status that cannot pass while any
substantive unit remains pending, disputed, or weakly covered.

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

1. Assign a stable `claim_id` and canonicalize the claim in one clear sentence.
2. Attach source units, evidence anchors, qualifications, and required reasoning
   steps.
3. Identify its logical parent and state the edge relationship.
4. Compare it with every nearby claim. Merge paraphrases and reject weak,
   chapter-label, example-only, and filler candidates.
5. Link the concepts needed to understand the reasoning.
6. Give every candidate an explicit `disposition`. Mark unresolved evidence or
   boundary questions; unresolved or deferred claims cannot enter the approved
   skeleton.
7. Apply the adaptive depth contract from `book-quality-contract.md`. Counts
   are diagnostic bands, never permission to pad or stop reading.
8. Update `book-profile.json` with the mapped source scale, adaptive rationale,
   planning band or source-specific exception, Welcome minimum, visual and
   formal-content obligations, and primary shelf proposal.

The lead synthesis owns coherence across units. It must not erase important
minority claims, counterarguments, or late-book qualifications simply because
they complicate the central story.

## Independent gap review

After mapping and before authoring, give a reviewer who did not lead the map the
source manifest, book profile, source-unit map, coverage ledger, concept
inventory, claim ledger, thread skeleton, and visual inventory.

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

Record findings and dispositions. In the default path, repair the ledgers and
repeat review until no material gap is unresolved. Under an explicit
project-authorized batch fast track, use the bounded acceptance rule above:
one focused repair pass, dependency-scoped revalidation, and an advisory
backlog for non-material polish. The lead author cannot self-approve this gate;
the project owner's explicit private batch acceptance may authorize an exact
hash-bound dossier.
Write the outcome for every claim to `independent_review_outcome`. Record the
lead editor's decision in `book-profile.json.editorial_approval` and the
non-lead review decision in `book-profile.json.independent_approval`; both must
name the reviewed artifact hashes and any approved exception. Existing schemas
that require a human-review field must record the project-authorized private
acceptance accurately; they must not invent an AI or public reviewer identity.

Run the canonical ledger-schema gate after each repair. A Pass 1 packet is not
eligible for authoring if its current `validate-ledgers.mjs` result fails, even
when a book-local generator reports a clean audit.

## Pass 2: Deep extraction and authoring records

Re-read every source unit in order with the approved ledgers open. For each
unit:

1. Expand or correct the concepts and claims assigned to it.
2. Capture the smallest self-contained quotation or visual that actually
   supports each claim. Preserve the source wording and material
   qualifications; store locators and hashes in build provenance.
   Mechanical identity is necessary but insufficient: read the evidence in its
   surrounding source context and record that it semantically supports the
   rendered claim. An exact substring, locator, or hash cannot rescue irrelevant
   evidence.
3. Reconstruct reasoning in logical order rather than copying presentation
   order. A thread needs multiple meaningful steps, not a claim plus decorative
   links.
4. Add new claims only through the same ledger, distinctness, evidence, parent,
   and gap-review discipline. Do not smuggle discoveries directly into notes.
5. Update cross-unit coverage, concept boundaries, visual roles, exclusions,
   and unresolved items as the deeper read changes the map.
6. Produce deterministic section records. Validate each section against the
   source manifest before generation. Apply every canonical record field and
   role floor in `note-decoder-contract.md`; do not leave missing explanation
   for the renderer or a later Markdown pass to invent.

For formal books, preserve argument-bearing mathematics as semantic KaTeX in
the generated Markdown: `$…$` for inline expressions and `$$…$$` on their own
lines for display expressions. Do not replace equations with screenshots or
vague prose when the notation, variables, assumptions, domain, constraints, or
derivation carry the claim. Explain what each retained expression establishes
and connect it to the relevant thread or concept.

When deep extraction reveals a material contradiction in the approved graph,
return to the affected mapping and acceptance boundary. Approval is not a reason
to preserve a wrong model. A cosmetic or optional refinement remains advisory
in project-authorized batch fast track.

## Graph approval and note generation

Only an appropriately gap-accepted claim ledger may become notes: independently
approved in the default path, or accepted through the explicitly authorized
fast-track boundary.

- A concept note defines one reusable idea, gives source-backed examples,
  explains why it matters, links only genuine dependencies, and lists its
  source units. Its boundary review names the nearest concepts and states a
  substantive positive and negative distinction for each; listing neighboring
  IDs or saying only that the concept is “not” its neighbors is insufficient.
- A thread note opens with a distinct claim, reconstructs its reasoning,
  invokes supporting concepts, links approved children, preserves meaningful
  qualifications, and lists its source units. The explanation must be specific
  to this claim and include its mechanism or evidence, consequence, and material
  qualification or counterargument. Repeated generic sentences about making
  structure explicit, changing comparisons, or keeping conclusions conditional
  are editorial defects even when links and evidence hashes validate.
- Every concept and thread is a decoder, not a transit page. Apply the exact
  canonical fields, elastic role floors, reader-facing section functions, and
  semantic scoring rubric in `note-decoder-contract.md`. A generated heading,
  quotation, or link list cannot substitute for explanatory prose.
- `Welcome.md` is an elastic, multi-resolution latent map of the book. It must
  be independently intelligible before a reader follows a link: compact the
  central problem and answer, the major arguments and their relationships,
  the mechanisms connecting them, the stories, case studies, examples, or
  evidence that carry explanatory weight, and the material tensions or
  qualifications. Use a structured map in prose as the baseline and add a
  concise editorial narrative when the source is best understood through a
  causal, historical, biographical, or dramatic arc.
- Give each major Welcome item enough compressed explanation to convey its
  claim or story, mechanism, consequence, and relationship to the larger map.
  Then link it to the thread or concept that decodes it in greater detail. A
  bare link, teaser, or restated title is not a curated path. Place case studies
  beside the arguments they illuminate unless comparison among cases is itself
  the source's organizing method.
- Let the source determine the Welcome's length and shape. Do not impose a
  universal word target, section count, path count, or case quota. Include the
  root and intellectually different entrances consistent with the approved
  source-specific `welcome_path_minimum`, and reconcile exact declared counts
  with `About.md`. Welcome may cross the formal thread hierarchy when doing so
  produces a truer compressed model of the whole book.
- `About.md` identifies the exact source and explains the editorial method and
  complete concept/thread inventory.

### Welcome drafting ceiling

Draft Welcome in no more than two editorial iterations. Iteration one creates
the complete source-shaped latent map. Iteration two is one focused revision
for material omissions, misleading compression, incoherent relationships, or
weak decode paths. After iteration two, stylistic refinement and optional
optimization are advisory and cannot block publication.

Objective release failures still require correction: broken links, stale
counts, unsupported claims, privacy leakage, rights failures, or other
mechanical and safety violations. Correct only the failed item and its direct
dependencies, then rerun the applicable deterministic gates. Such a repair is
not a third whole-page editorial iteration and must not reopen unchanged
Welcome content.

### Decoder drafting ceiling

Draft the complete concept and thread decoder set in no more than two editorial
iterations. Iteration one authors complete canonical section records and
renders them deterministically. Perform one hash-bound semantic acceptance pass
using the required 0/1/2 dimensions in `note-decoder-contract.md`; iteration two
repairs only score-0 or score-1 functions and their direct dependencies. After
iteration two, defer non-material polish instead of reopening a whole-book
review. Objective source, integrity, rights, privacy, and release failures still
receive dependency-scoped correction and deterministic revalidation.

### Public-note privacy

Approval and review identities are private build evidence, not editorial
content. Do not place a project owner, reviewer, signer, or approval-role name
in `notes/**/*.md`, including `About.md` and `Welcome.md`. Keep any such
identity only in non-published `book-build/` records. Before publication, scan
the public note tree for every identity recorded in signature artifacts; a
match blocks release until it is removed from the generated public copy and
the underlying canonical record is corrected.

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
   claim with its note coverage or reviewed exclusion, then close all
   `review_status` and `independent_review_outcome` fields.
4. **Links:** resolve every link, remove loose associations, confirm backlinks
   are useful, and prove every concept is used by an argument.
5. **Evidence:** rerun source, quotation, citation, visual, and rendered-output
   checks; resolve every warning individually.
6. **Decoder acceptance:** require one exact hash-bound acceptance record per
   stable concept and accepted claim, every required rubric dimension at score
   2, and exact reconciliation among section sources, ledgers, graph roles, and
   rendered note hashes.
7. **Navigation:** make `Welcome.md` representative and `About.md` inventories
   exact; remove stale counts, names, paths, and generated artifacts.
8. **Determinism:** regenerate from unchanged canonical inputs and compare the
   resulting path set and bytes or normalized content.

## Existing-book remediation

Repair an existing book without discarding sound work:

1. Freeze the exact source and baseline the current notes, graph, quotes,
   images, paths, and public state.
2. Reverse-map existing notes into the coverage and claim ledgers.
3. Create or repair `book-profile.json` from the frozen source and baseline,
   keeping approvals pending until the new review completes.
4. Preserve valid claims, wording, evidence, identifiers, and links unless a
   recorded defect requires change.
5. Run the whole-book mapping and the appropriate independent or fast-track
   bounded acceptance against the source.
6. Add only distinct missing coverage; remove or merge duplication and padding.
7. Reconcile changed Welcome paths, About inventories, editorial metadata,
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
