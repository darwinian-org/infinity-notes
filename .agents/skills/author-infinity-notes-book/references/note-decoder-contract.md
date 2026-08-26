# Note Decoder Contract

Use this contract for every source-grounded concept and thread note. A strong
`Welcome.md` does not compensate for thin decoder notes: Welcome is the latent
map, while concept and thread notes are the layers that let a reader reconstruct
the book's definitions, reasoning, evidence, limits, and consequences.

## Contents

1. [Outcome](#outcome)
2. [Canonical records before prose](#canonical-records-before-prose)
3. [Elastic depth by decoder role](#elastic-depth-by-decoder-role)
4. [Thread decoder rubric](#thread-decoder-rubric)
5. [Concept decoder rubric](#concept-decoder-rubric)
6. [Evidence, mathematics, and visuals](#evidence-mathematics-and-visuals)
7. [Deterministic rendering](#deterministic-rendering)
8. [Bounded semantic verification](#bounded-semantic-verification)
9. [Welcome-to-decoder test](#welcome-to-decoder-test)
10. [Two-iteration ceiling](#two-iteration-ceiling)
11. [Batch and model allocation](#batch-and-model-allocation)
12. [Anti-rationalization rules](#anti-rationalization-rules)
13. [Source-grounded example](#source-grounded-example)

## Outcome

Write each note so a reader can answer, without returning to the source:

- What does this idea or claim mean?
- How does it work or follow?
- What in the book makes it credible or concrete?
- Where does it stop applying or meet counterpressure?
- What changes if the reader accepts it?
- How does it connect to the book's larger model?

Optimize for decompression fidelity, not note length. Different books and
different graph roles need different amounts of explanatory state. Never use a
universal word count, paragraph count, or quotation quota as a proxy for
quality.

## Canonical records before prose

Author private `book-build/sections/*.json` records before generating public
Markdown. Treat those records as the only prose-bearing source of generated
concept and thread notes. Do not ask the renderer to invent missing reasoning.

Every concept record requires:

- stable `concept_id` and `decoder_role`;
- self-contained `definition` and causal or operational `operation`;
- positive and negative `boundaries` against close neighbors;
- source-backed `key_examples` with explanation and exact private evidence;
- `book_role` linking the concept to the argument that needs it;
- source-unit coverage and, when material, `failure_modes`;
- approved images or semantic formal content when they carry the idea.

Every thread record requires:

- stable `claim_id` and `decoder_role`;
- the motivating `question` and one clear explanatory or contestable `claim`;
- ordered, typed `points` such as premise, mechanism, evidence, inference,
  objection, reply, or implication;
- source-backed `concrete_anchors` whose explanations say what the case proves;
- a material `qualification` and a specific `consequence`;
- `link_roles` that explain why each prerequisite, evidence note,
  qualification, counterpoint, elaboration, or application is connected;
- the approved parent relationship and exact source-unit coverage.

Repeated physical section records may contribute evidence to one stable ID.
They must agree on canonical identity, role, definition or claim, and graph
position. Rendering merges evidence; it must never create two public notes for
one stable decoder.

## Elastic depth by decoder role

Use role floors to prevent empty structure, then add whatever the source needs:

| Decoder role | Minimum source-responsive structure |
|---|---|
| Root thread | Four typed reasoning moves and two concrete anchors; reconstruct the whole book's central answer and major counterpressure. |
| Major thread | Three typed moves and one concrete anchor; explain a distinct branch mechanism and how it supports the root. |
| Supporting thread | Two typed moves and one concrete anchor; resolve one dependency, qualification, mechanism, or application. |
| Leaf thread | Two typed moves and one concrete anchor; terminate in evidence or a concrete implication rather than a transit page. |
| Central concept | Definition, operation, boundaries, book role, and at least two source-backed examples across its material recurrence. |
| Supporting concept | The same functions with at least one source-backed example; expand when the concept recurs or carries several distinctions. |

These are floors, not targets. Add moves, cases, objections, equations, or
examples when removing them would prevent a reader from reconstructing the
source's reasoning. Do not split a coherent claim merely to satisfy a role or
count.

## Thread decoder rubric

Render thread notes in this reader-facing order unless the source demands a
clearly better local sequence:

1. **Question and claim.** State the problem the thread resolves and its answer.
   Scope the claim precisely enough that a qualification can meaningfully limit
   it.
2. **How the argument works.** Present typed moves in logical order. Each move
   must advance the inference rather than restate the title, repeat the claim,
   or point at a link.
3. **Evidence and cases.** Explain each source-specific case, episode,
   comparison, experiment, derivation, or institutional example. Say what
   feature of the anchor supports which move.
4. **Limits and counterpressure.** State a real boundary, objection,
   trade-off, exception, or rival mechanism. “The issue is complex” is not a
   qualification.
5. **What follows.** Explain the consequence for prediction, action,
   interpretation, design, or the next argument. Avoid generic statements that
   the topic is important.
6. **Connections.** Name the relationship of every useful linked note and
   explain the dependency in prose. A bare child list remains navigation, not
   reasoning.

Reject a thread when its body could be moved unchanged under a different title.
Reject a thread whose quotation or links carry more meaning than its editorial
explanation.

## Concept decoder rubric

Render concept notes with these functions:

1. **Definition.** Identify what kind of thing the concept is and the smallest
   set of properties that make an instance count.
2. **Operation.** Explain what the concept does in the book's model: its causal
   mechanism, inferential use, institutional behavior, mathematical relation,
   or diagnostic function.
3. **Examples in the book.** Use source-specific examples to illuminate the
   definition or operation. Explain the mapping; never let a quote stand alone.
4. **Boundaries and common confusions.** For each nearest neighbor, state both
   the positive distinction and what the concept is not. Merge synonyms instead
   of manufacturing false boundaries.
5. **Failure modes.** Include plausible misuse, breakdown, or misleading
   extension when the source or likely interpretation makes one material.
6. **Why the book needs it.** Explain which claims become intelligible through
   the concept and why the argument would lose information without it.

Reject isolated examples, chapter headings, people, or events promoted into
concepts without reusable explanatory behavior. Reject dictionary definitions
that never reconnect to the book.

## Evidence, mathematics, and visuals

Keep exact evidence private while rendering concise source references publicly.
A public quotation may be empty when publication is not approved or paraphrase
is editorially better; the explanatory setup, private source binding, and
reader-facing source reference remain required.

For every anchor, verify the exact source unit and locator, then explain its
evidentiary role. A fact, anecdote, or quotation is not self-interpreting.

Infinity Notes supports KaTeX. Preserve argument-bearing mathematics using
this Markdown:

```markdown
The formal relation is $x^2$.

$$
E = mc^2
$$
```

Do not wrap a mathematical expression in an inline code span; code takes
precedence and prevents KaTeX from rendering. Preserve notation, assumptions,
domains, constraints, and material steps. Follow each retained expression with
prose explaining what it establishes in the argument.

Insert approved source figures or editorial diagrams where spatial structure,
sequence, comparison, geometry, or data materially improves decompression.
Provide useful alt text, an evidentiary caption, provenance, rights, and a
textual explanation. Images may support a decoder function; they never replace
it.

## Deterministic rendering

Generate public Markdown only from validated canonical records. The renderer
may format, merge stable evidence, deduplicate citations, and place approved
assets. It may not synthesize missing prose, choose new claims, or silently
repair a weak record.

Require generated frontmatter to carry `concept_id` or `claim_id`,
`decoder_role`, `type`, and source-unit metadata. Require the standard decoder
headings and explanatory prose beyond labels, quotations, images, and link
lists. Regenerate unchanged inputs twice and compare the complete path set and
bytes.

Never hand-edit generated notes. Correct the canonical record, revalidate, and
regenerate atomically.

## Bounded semantic verification

After mechanical validation, dispatch a fresh independent agent for one focused
semantic verification pass over
every generated decoder. Score each required dimension:

| Score | Meaning | Disposition |
|---|---|---|
| 0 | Missing, contradicted by the source, or assigned to the wrong note. | Block and repair. |
| 1 | Present but generic, under-explained, weakly anchored, or insufficient to decode the source. | Focused repair required. |
| 2 | Source-specific, explanatory, coherent, and sufficient for this decoder role. | Accept. |

Score concepts on `definition`, `operation`, `source_grounding`, `boundaries`,
and `book_role`. Score threads on `claim`, `reasoning`, `source_grounding`,
`qualification`, `consequence`, and `connections`. Every required dimension
must score 2 before release. Record a meaningful source-specific rationale;
never infer semantic verification from word count, link count, embeddings, or a
mechanical validator.

Store the supporting agent record privately in
`book-build/decoder-verification.json`, then let BookOps settlement validate its
attempt, epoch, hashes, completeness, and rationales before projecting
`book-build/validation-report.json.decoder_acceptance` with:

- exact `rubric_version: 1` and `status: passed`;
- `section_records_sha256` for the complete sorted canonical section set;
- one record per stable decoder ID with kind, public path, exact note SHA-256,
  `disposition: accepted`, and the required dimension records;
- `method: independent_agent_decoder_verification` with the exact attempt,
  epoch, record path, record hash, and verification timestamp;
- no reviewer, signer, owner, or approval-role identity in public Markdown.

The agent record is supporting, non-operative input; it cannot approve or apply
canonical state. Any record, note, or section change invalidates the affected
hashes and returns that decoder to verification. The canonical release-ledger validator must
reconcile accepted claims, covered concepts, source bindings, rendered hashes,
and all score-2 dispositions before publication planning.

## Welcome-to-decoder test

Test compression in both directions:

1. Read only Welcome. Write down its central answer, major regions,
   relationships, diagnostic cases, and qualifications.
2. Follow every major decode path. Confirm the linked thread or concept explains
   the promised mechanism or evidence rather than merely repeating the label.
3. Read the root and major threads without Welcome. Confirm they reconstruct
   the same central model without contradiction or material omission.
4. Sample deep notes. Confirm descent adds evidence, mechanism, boundary, or
   consequence rather than narrower repetition.

Repair the canonical decoder when a Welcome promise cannot be decoded. Repair
Welcome when the decoder is sound but its compressed representation is
misleading.

## Two-iteration ceiling

Cap editorial drafting at two iterations for the whole decoder set:

1. **Iteration one:** author complete canonical records, render deterministically,
   and run mechanical validation.
2. **Acceptance and iteration two:** score the exact rendered hashes once and
   repair only dimensions scored 0 or 1 plus their direct dependencies.

After iteration two, do not launch another whole-book critique, stylistic
polish cycle, or speculative topology review. Record non-material improvements
as private advisory backlog. Objective failures—source mismatch, missing
decoder function, broken link, unsafe asset, privacy leak, stale hash, or
release-gate failure—still require a dependency-scoped correction and rerun;
that is not permission for a third editorial rewrite.

## Batch and model allocation

For a batch, run this same contract once per book. Parallelize source-independent
books only when explicitly authorized and keep one canonical workspace per
presentation. Do not replace repeated execution with a weaker bulk summarizer.

Allocate the strongest available source-synthesis capability to canonical
decoder records and independent-agent semantic verification. Use deterministic code for rendering,
hashing, reconciliation, and mechanical checks. A faster model may handle
clerical extraction only when its output is source-bound and later consumed by
the strong authoring pass. Never let a low-detail draft become public merely
because the Welcome, file count, or validator output looks polished.

## Anti-rationalization rules

- A strong Welcome never excuses thin threads or concepts.
- A correct heading never proves that its section explains anything.
- A quotation never substitutes for explaining what the evidence establishes.
- A link never substitutes for a premise, inference, boundary, or connection
  role.
- More threads never compensate for weak decoder bodies.
- Longer prose never compensates for missing source specificity.
- Repeated generic templates are not efficient compression; they are lost
  information.
- Mechanical validation proves structure and integrity, not semantic depth.
- The two-iteration ceiling prevents churn; it does not waive score-0 or score-1
  decoder defects.
- Editorial acceptance records stay private and hash-bound; public notes contain
  no owner, signer, reviewer, or approval-role names.

## Source-grounded example

For a source arguing that a metric distorts behavior unless paired with a
counter-metric, do not write:

> Metrics have trade-offs. See [[Guardrails]].

Write the canonical thread so it decodes the chain:

- **Premise:** measured targets redirect attention and effort;
- **Mechanism:** unmeasured values become invisible to the optimizing system;
- **Anchor:** explain the source's concrete counter-metric case and which loss it
  exposes;
- **Inference:** pair the target with a protected value or stopping rule before
  optimization begins;
- **Qualification:** guardrails cannot anticipate every externality and require
  observation;
- **Consequence:** metric design must specify what success is not allowed to
  sacrifice;
- **Connection:** `[[Guardrail Design]]` is a prerequisite because it defines
  the constraint mechanism, not merely because both notes discuss metrics.

The corresponding concept defines a guardrail, explains how it constrains an
optimizer, distinguishes it from the goal itself, gives the source's
counter-metric and stopping-rule examples, names likely misuse, and explains
which argument depends on it. That compact decoder is longer than a transit
page and shorter than a chapter summary because its size follows the source's
explanatory state.
