# Decoder Note Depth Design

## Problem

Infinity Notes currently has a strong contract for whole-book mapping and for
`Welcome.md` as an elastic latent representation, but that contract is not
fully carried into the individual notes that decode the map. A book can pass
structural, evidence, graph, and publication checks while many thread and
concept bodies remain compressed summaries.

The observed failure has four layers:

1. Canonical claim and concept records can contain only a short claim,
   mechanism, inference, qualification, definition, and boundary.
2. A book can bypass the required source-backed `book-build/sections/` records
   and still reach a release ledger approval.
3. The generator renders whatever prose is present but does not require a
   complete decoder packet.
4. Validators measure paths, headings, links, source references, and word
   counts without establishing that a note actually decompresses its parent or
   Welcome representation.

The public release faithfully preserves the resulting shallow notes, so this
is an authoring-contract and executable-gate problem rather than a deployment
problem.

## Goal

Make every generated concept and thread a source-grounded decoder: a reader
following a Welcome path should receive the mechanism, reasoning, evidence,
scope, and implications needed to reconstruct that region of the book.

Depth remains elastic. The contract specifies required explanatory functions,
not universal word counts. A concise leaf may be valid; a root or major thread
must carry substantially more of the book's reasoning.

## Non-goals

- Do not impose a single word target on every note.
- Do not make every note use the same prose shape or heading count.
- Do not require public quotations when quotation publication is not approved.
- Do not turn optional stylistic polish into repeated review rounds.
- Do not let an evaluator invent evidence or repair source mapping implicitly.
- Do not change publication, R2, Worker, or Pages behavior in this feature.

## Chosen architecture

Use a hybrid contract with four aligned layers:

```text
frozen source and approved ledgers
            ↓
source-backed decoder records in sections/
            ↓
deterministic Markdown rendering
            ↓
mechanical validation + bounded semantic acceptance
```

The skill owns source-responsive judgment. The section schema makes the
required decoder functions explicit. The generator renders only canonical
records. Deterministic validators reject missing functions and source drift.
One bounded acceptance pass grades book-specific explanatory quality and
allows at most one focused repair iteration.

## Decoder roles

### Thread roles

Each thread declares one role:

- `root`: the central argument and its major causal or logical structure;
- `major`: a top-level argumentative region needed to decode the root;
- `supporting`: a substantial mechanism, case, qualification, or application;
- `leaf`: the narrowest useful explanatory claim in a branch.

Role is derived from the approved thread skeleton and validated against graph
position. A root cannot call itself a leaf to evade depth requirements.

### Concept roles

Each concept declares one role:

- `central`: a model, distinction, mechanism, or institution used across major
  regions of the book;
- `supporting`: a reusable idea needed by at least one substantive thread.

Role follows recurrence and graph use in the concept inventory rather than
editor preference alone.

## Thread decoder contract

Every thread record carries these functions:

1. **Claim and scope** — the distinct proposition and the question it answers.
2. **Reasoning sequence** — typed moves such as premise, mechanism, evidence,
   inference, objection, reply, and implication. Each move has source evidence
   and explains its role in the inference.
3. **Concrete anchor** — at least one source-specific case, episode, model,
   formal relation, comparison, or other diagnostic evidence. A source footer
   alone is not an anchor.
4. **Qualification or counterpressure** — a scope condition, objection,
   uncertainty, or failure mode that prevents overclaiming.
5. **Consequence** — what changes in the book's interpretation, explanation,
   or practical implications if the claim holds.
6. **Graph function** — the role of each material concept, child, parent, or
   contextual link in the present explanation.

The role controls the minimum logical shape:

| Role | Reasoning moves | Concrete anchors | Qualification | Consequence |
|---|---:|---:|---|---|
| Root | at least 4 | at least 2 | required | required |
| Major | at least 3 | at least 1 | required | required |
| Supporting | at least 2 | at least 1 | required | required |
| Leaf | at least 2 | at least 1 | required unless inherited explicitly | required unless inherited explicitly |

An inherited leaf exception names the parent function that supplies the
qualification or consequence and explains why repeating it would add no new
understanding. It is a specific exception, not a book-wide waiver.

## Concept decoder contract

Every concept record carries:

1. **Definition** — what the concept is in self-contained language.
2. **Operation** — how it works in the reasoning or world described by the
   book.
3. **Boundaries** — its nearest neighbors, with a positive and negative
   distinction for each.
4. **Concrete example** — source-backed evidence showing the concept in use.
5. **Book role** — why this book requires the concept and which substantive
   threads use it.
6. **Failure mode** — a likely misuse, confusion, or limit when the source
   materially supplies one.

Central concepts require at least two independently useful examples or one
example plus a formal or visual demonstration. Supporting concepts require at
least one. Public quotation remains optional; private evidence provenance is
mandatory.

## Canonical section records

The section schema becomes the sole rich authoring input for generated notes.
It should preserve existing evidence and image records while adding:

### Threads

- `claim_id`
- `decoder_role`
- `question`
- `claim`
- `reasoning_moves[]`, each with `kind`, `label`, `text`, `concept_links`, and
  source evidence
- `concrete_anchors[]`, with explanation and source evidence
- `qualification`
- `consequence`
- `link_roles[]`
- optional `decoder_exception`

### Concepts

- `concept_id`
- `decoder_role`
- `definition`
- `operation`
- `boundaries[]`, with neighbor and positive/negative distinctions
- `key_examples[]`
- `book_role`
- optional `failure_modes[]`
- `source_chapters`

The generator never creates missing explanation from a claim label. It renders
the approved canonical fields, preserving KaTeX, evidence, images, and links.

## Reader-facing rendering

Headings communicate function without forcing a universal essay template.

A typical thread renders:

```text
Claim and orientation
How the argument works
Concrete evidence or cases
Limits and counterpressure
What follows
Sub-threads and source references
```

A typical concept renders:

```text
Definition and operation
Examples in the book
Boundaries and common confusions
Why the book needs it
Source references
```

The generator may omit a section only when the canonical role contract allows
an explicit, validated exception. Links are integrated into explanatory prose;
lists of backlinks do not satisfy examples, reasoning, or book role.

## Decoder rubric

Bounded semantic acceptance grades every required dimension on a three-state
scale:

- `0 — absent`: the function is missing, unsupported, or contradictory;
- `1 — present but thin`: it is stated but generic, circular, or insufficient
  to reconstruct the reasoning;
- `2 — explanatory`: it is source-specific, coherent, and independently useful.

A note passes when every role-required dimension scores `2`. A `0` is always
material. A `1` is material when it prevents decompression of a major Welcome
region, mechanism, source case, qualification, or formal argument; otherwise
it is recorded as advisory. This keeps the release decision tied to reader
understanding rather than prose preference.

The acceptance record stores dimension, score, rationale, exact note hash,
source IDs, and disposition. It never appears in public Markdown.

## Deterministic gates

### Section validation

Reject:

- a missing or empty `sections/` directory;
- absent stable claim or concept IDs;
- decoder roles inconsistent with approved graph position;
- too few reasoning moves or anchors for the declared role;
- reasoning moves without a supported inference role;
- anchors without private source evidence;
- absent boundaries, qualification, consequence, or book role;
- link targets without a declared local role;
- formal obligations without semantic KaTeX and adjacent explanation;
- fields containing generic placeholder prose.

### Generated-note validation

Verify that every canonical decoder field appears in the generated note,
required sections are non-empty, evidence and source references are preserved,
and the note is not merely frontmatter plus navigation. Word counts and repeated
phrases are warnings that route notes to acceptance review; they are never
sufficient proof of quality.

### Cross-artifact reconciliation

For every accepted claim and concept:

- exactly one canonical decoder record exists;
- its stable ID, source units, reasoning, qualifications, and examples reconcile
  with the approved ledgers;
- the rendered note path and hash are recorded;
- Welcome decode paths point to notes that add at least one explanatory level;
- About inventories match the rendered graph.

A release ledger cannot pass when required section records or decoder
acceptance evidence are absent.

## Welcome-to-decoder test

Each material Welcome item declares the claims and concepts it compresses. Its
linked notes must add mechanism, evidence, and qualification rather than repeat
the Welcome description.

The acceptance question is:

> After following this link, can a reader reconstruct materially more of the
> source's explanation, including why the claim holds and where it stops?

A negative answer blocks the affected decode path.

## Two-iteration authoring budget

The decoder workflow preserves the existing review ceiling:

1. Iteration one produces complete canonical decoder records and deterministic
   notes for the entire graph.
2. One focused acceptance pass identifies rubric failures. Iteration two
   repairs only failed notes and their direct graph/evidence dependencies.

After iteration two, optional prose polish is advisory. Remaining missing
evidence, misleading logic, failed decompression, privacy, rights, graph, or
deterministic validation remains blocking because it is an objective contract
failure, not a request for further stylistic review.

## Model allocation

Use capable long-context reasoning for mapping, evidence selection, and the
initial decoder records. Rendering and mechanical validation remain
deterministic. The focused acceptance pass evaluates the rendered note against
its evidence packet and rubric; it does not rewrite the note or infer missing
source support.

Changing the model cannot substitute for this contract. The same structured
packet should remain auditable across model versions.

## Migration and rollout

1. Add a failing regression fixture modeled on a structurally valid but shallow
   book: strong Welcome, thin threads, and link-list concepts.
2. Extend section and release schemas, validators, and generator under TDD.
3. Update the skill references with the decoder contract and bounded rubric.
4. Keep currently deployed releases readable, but require decoder-compliant
   authoring records before any affected book is republished.
5. Remediate the Bayesian/Frequentist book as the first real end-to-end proof.
6. Apply the strengthened pipeline to unfinished batch books only after the
   pilot passes deterministic generation and bounded acceptance.

## Success criteria

- A Bayes-style thin section fixture fails before generation or release.
- A source-specific root, major thread, leaf, central concept, and supporting
  concept fixture all pass with different valid lengths and shapes.
- Removing a mechanism, anchor, boundary, qualification, or consequence causes
  the appropriate focused test to fail.
- Public quotation can remain empty while private evidence remains exact.
- Unchanged canonical decoder inputs regenerate byte-identical Markdown.
- Welcome decode paths reconcile with materially deeper child notes.
- The skill explicitly teaches the rubric and the executable gates enforce its
  mechanically decidable parts.
- Authoring still stops after one draft and one focused repair iteration.
