# Book Quality Contract

This contract defines when an Infinity Notes book may advance. Read it with
`book-authoring-recipe.md`, `note-decoder-contract.md`, and
`book-publication-runbook.md`. “Blocking” means
stop at the current state, repair the evidence or artifact, and rerun the gate;
schedule pressure, sunk effort, a passing count, and a successful upload do not
weaken the requirement.

## Human architecture and agent verification policy

New and eligible in-flight BookOps use `single_accountable_human_v2`. One
designated human decides only the two editorial architecture gates:
`graph-approved` and `private-authoring-complete`. Each requires a separate,
current, hash-bound decision. Source coverage and decoder realization use
independent agent verification instead. Agent records are supporting,
non-operative input; they never approve or apply canonical state. BookOps is
the single writer and projects them only under the exact held attempt and epoch,
then reruns the canonical oracle and rolls back on failure.

Graph evidence uses truthful `accountable_review_outcome` and
`accountable_approval` fields. Coverage uses `agent_verified` plus
`independent_agent_coverage_verification`; decoder acceptance uses
`independent_agent_decoder_verification`. Historical
`single_accountable_human_v1` and completed dual-person schema-v1 evidence
remain legacy-valid and are not silently rewritten.

The review policy changes reviewer topology only. It never grants a
publication scope, weakens source or semantic quality, converts validator
output into acceptance, authorizes production mutation, or relaxes immutable
release and rollback requirements.

## Canonical blocking requirements

These rows are the normative release contract.

| ID | Obligation | Normative requirement |
|---|---|---|
| BOOK-INTAKE-01 | BLOCKING | MUST represent every presentation book as one ordered non-empty candidates[] array, including every volume and edition; singular-only or unused candidates block source freeze. |
| BOOK-AUTH-01 | BLOCKING | MUST record all four authorization scopes for every exact candidate using only admissible evidence; missing, hollow, expired, or ambiguous private_processing approval blocks every source-byte read. |
| BOOK-STAGE-01 | BLOCKING | MUST enforce pre-extraction → extraction_validated → finalized source-manifest stages; byte-derived fields before extraction validation or finalization before deterministic build validation blocks advancement. |
| BOOK-IDENTITY-01 | BLOCKING | MUST bind canonical absolute candidate paths and normalized units without traversal, symlink, hardlink, realpath aliases, duplicates, or unbound candidates; any identity ambiguity blocks intake. |
| BOOK-RIGHTS-01 | BLOCKING | MUST separately gate public quotations, source visuals, and derived diagrams by their corresponding current approved scope; private_processing approval never authorizes publication. |
| BOOK-SOURCE-01 | BLOCKING | MUST freeze and fingerprint every source before mapping; missing source freeze evidence blocks advancement. |
| BOOK-MAP-01 | BLOCKING | MUST complete two-pass mapping before authoring; missing pass-one structure mapping or pass-two deep extraction blocks advancement. |
| BOOK-LEDGER-01 | BLOCKING | MUST maintain both coverage ledger and claim ledger; incomplete ledgers block advancement. |
| BOOK-LEDGER-SCHEMA-01 | BLOCKING | MUST pass the current `scripts/booklib/validate-ledgers.mjs --book examples/<book-id>` closed-schema gate before agent coverage verification and its exact `--release` form before the remote publication plan; bespoke or legacy artifact schemas do not substitute. |
| BOOK-DEPTH-01 | BLOCKING | MUST apply adaptive depth without duplicate, weak, or filler claims; unsupported shallowness or padding blocks advancement. |
| BOOK-DECODER-01 | BLOCKING | MUST represent every covered concept and accepted claim as exactly one stable source-grounded decoder, render every required concept or thread function, and record one exact hash-bound independent-agent verification per public note using the required 0/1/2 rubric. Every required dimension MUST score 2. Missing records, source/graph drift, hollow sections, stale hashes, scores 0 or 1, or transit pages block release; a strong Welcome never substitutes. |
| BOOK-VISUAL-01 | BLOCKING | MUST preserve argument-essential visual evidence with source traceability or a documented rights-aware substitute; unaccounted essential visuals block advancement. |
| BOOK-QUOTE-01 | BLOCKING | MUST validate exact quotations for source substring, complete thought, speaker, attribution, and context; any failure blocks advancement. |
| BOOK-GAP-01 | BLOCKING | MUST pass an independent-agent coverage verification after mapping and before graph approval; the verifier record is supporting non-operative input bound to its exact attempt, epoch, source, map, and ledger hashes. BookOps alone projects it under the held lease and rolls back on failed canonical re-scan. Unresolved material gaps block advancement. |
| BOOK-GRAPH-01 | BLOCKING | MUST preserve exactly one root, one valid parent for every other thread, complete accepted-claim coverage, explicit logical parent relationships, source-grounded distinctness, and no cycles or unreachable nodes; any graph-integrity defect blocks advancement. |
| BOOK-FAST-TRACK-01 | BLOCKING | MAY use fast track only with explicit project authorization and a private hash-bound acceptance record. That record MUST include its batch ID, effective dates, revocation state, covered presentations, truthful schema-valid accountable reviewer evidence where required, and public identity-scan terms. It MUST retain every other blocking obligation, identify material findings by contract ID, artifact hash, and consequence, permit no more than one focused repair pass, and record non-material polish as advisory. A repair MUST record before/after hashes, exact field/path differences, and direct dependency closure in `validation-report.json`; unexpected semantic, public-output, or transitive graph drift escalates. Project-owner authorization is a governance authorization, never a fabricated accountable-human signature. |
| BOOK-WELCOME-01 | BLOCKING | MUST provide an elastic, independently intelligible Welcome latent map that preserves the book's central model, major relationships, diagnostic stories or cases, material qualifications, and meaningful decode paths into the graph. The source-specific `welcome_path_minimum` is a planning aid, not a universal quota. Materially misleading or missing compression blocks advancement; optional polish after the second editorial iteration does not. |
| BOOK-CURATION-01 | BLOCKING | MUST complete editorial homepage curation before publication; a direct URL alone never advances the book. |
| BOOK-PARITY-01 | BLOCKING | MUST prove exact local/public parity for every reviewed public artifact; missing or mismatched parity blocks release closure. |
| BOOK-PAGES-01 | BLOCKING | MUST deploy the reviewed frontend through Cloudflare Pages after content publication; an undeployed catalog blocks completion. |
| BOOK-CHAT-01 | BLOCKING | MUST verify live chat for the published book; failed or unverified live chat blocks completion. |
| BOOK-PLAN-01 | BLOCKING | MUST persist and obtain an accountable human review of a remote-aware publication plan before apply; a local-only dry run, bootstrap workaround, or unknown previews, stale keys, recovery marker, or metadata hash blocks mutation. |
| BOOK-WAVE-01 | BLOCKING | When versioned release support is configured, MUST publish through an immutable inactive release prefix and a persisted release manifest. The manifest book IDs, curated catalog additions, local inventory, remote plan, exact post-write inventory, active-pointer delta, and rollback pointer MUST be set-equal and hash-bound. Public content endpoints MUST not cache a response across an active-pointer change. Direct application to the active content prefix is prohibited for a planned wave. |
| BOOK-WORKSPACE-01 | BLOCKING | MUST hand off an ignored or untracked private book workspace through a canonical-path and hash-reconciled private transfer, never a Git merge; moving its normalized private source root invalidates the previous binding and requires the staged intake and finalization boundary to be rerun before any release plan. |
| BOOK-ROLLING-01 | BLOCKING | MUST serialize production release as one book, one immutable target, one remote-aware plan, one rollback boundary, and one verified live closure at a time; no subsequent book may cross the production boundary until the current release is closed or rolled back and verified. |

## Canonical staged-intake pressure decisions

These rows are normative applications of the blocking requirements. A scenario
has exactly one decision; prose elsewhere cannot negate, swap, or broaden it.
`ALLOW_PRIVATE_MAPPING` authorizes only private mapping from the finalized
source and never weakens a separately pending publication scope.

| Scenario ID | Decision | Blocking IDs | Rationale | Publication gate |
|---|---|---|---|---|
| BOOK-PRESSURE-PRE-EXTRACTION-BYTE-READ | BLOCK | BOOK-AUTH-01 + BOOK-STAGE-01 | All candidates need current approved private_processing and pre-extraction null byte fields before size, hash, ZIP, or content access. | No source-derived public use can advance. |
| BOOK-PRESSURE-MULTI-VOLUME-OMISSION | BLOCK | BOOK-INTAKE-01 | Every edition and volume must appear in one ordered candidates[] array before source freeze; a singular source or deferred volume is incomplete. | No source-derived public use can advance. |
| BOOK-PRESSURE-HOLLOW-AUTHORIZATION | BLOCK | BOOK-AUTH-01 | File possession and a processing request are inadmissible; every candidate and scope needs complete current evidence. | Each public use still requires its own approved scope. |
| BOOK-PRESSURE-CANONICAL-ALIAS | BLOCK | BOOK-IDENTITY-01 | Canonical absolute paths and file identities must be unique; traversal, symlink, hardlink, realpath alias, or duplicate intake is blocked. | No source-derived public use can advance. |
| BOOK-PRESSURE-VALID-TWO-VOLUME | ALLOW_PRIVATE_MAPPING | NONE | Schema v2 must complete pre-extraction → extraction_validated → finalized for ordered v1/v2 bindings and deterministic validation before private mapping. | Pending publication scopes block public quotations, source visuals, and derived diagrams, but not private mapping. |

## Adaptive intellectual depth

Depth responds to the source rather than to a quota:

- Standard full-length works normally support 30–45 substantive threads.
- Large, multilayered, multi-volume, or unusually synthetic works normally
  support 45–70 or more when the source's reasoning warrants it.
- A short or tightly focused source may support fewer than 30 only with a
  written source-specific justification and accountable human approval.
- Use one central root, normally 6–9 top-level arguments, and a meaningful
  hierarchy two to four levels deep.
- `Welcome.md` uses a source-specific path minimum sufficient to decode its
  material regions; path count is diagnostic rather than a universal quota.

These are diagnostic bands, not targets to hit mechanically. If the source
supports more distinct reasoning, include it. If it supports less, explain and
record the exception in the accountable human decision. Never split one claim, rename a chapter,
promote examples, or retain duplicates to satisfy a number.

Record the source scale, adaptive rationale, planning band or exception,
Welcome minimum, visual and formal-content obligations, primary shelf proposal,
review-policy binding, and `accountable_approval` in `book-profile.json`. A
profile with pending approval or an exception that lacks artifact-bound human
evidence cannot approve the graph. Legacy schema-v1 profiles retain their
completed editorial and independent approvals without conversion.

### Thread distinctness test

Every thread must pass all of these tests:

1. **Claim:** it can be stated as a contestable or explanatory proposition,
   not merely a topic, person, period, chapter, or question.
2. **Reasoning:** it reconstructs multiple source-grounded steps, including
   material qualifications or objections.
3. **Evidence:** its ledger names the source units and textual or visual
   evidence that support it.
4. **Parent:** its relationship to its parent is explicit and logical, not “is
   related to.”
5. **Distinctness:** a reader can explain how it differs from every sibling and
   semantically neighboring claim.
6. **Usefulness:** it creates a meaningful level of understanding rather than
   a thin transit page or filler branch.

Run semantic duplicate review in addition to filename and link checks. A graph
with a compliant raw count still fails if removing duplicate or weak threads
pushes its substantive coverage below the justified depth.

### Editorial specificity review

Review rendered bodies, not only ledger fields and counts. Every thread must
explain its own mechanism or evidence, consequence, and material qualification
or counterargument. Search across the presentation for repeated sentence
templates and generic explanatory scaffolding; rewrite any passage that could
be moved unchanged to another claim. Every concept boundary must name its
nearest neighbors and express meaningful positive and negative distinctions
rather than merely repeat identifiers or say “not X.” Mechanical compliance
with headings, links, or hashes does not satisfy this review.

In project-authorized batch fast track, this review blocks only where a
repeated frame obscures or changes a claim's source support, mechanism,
qualification, or distinction. Non-deceptive repetition, optional reciprocal
topology, title case, and similar polish are advisory after objective graph and
evidence gates pass.

### Decoder realization test

Apply `note-decoder-contract.md` after graph approval and before release. Source
records must contain the complete explanatory state; deterministic rendering
must expose that state; mechanical validation must reject missing metadata,
missing sections, or sections containing only labels, links, quotations, or
images; and independent-agent semantic verification must grade the exact rendered hashes.

Concepts require score 2 for definition, operation, source grounding,
boundaries, and book role. Threads require score 2 for claim, reasoning, source
grounding, qualification, consequence, and connections. Scores 0 and 1 identify
the exact repair scope. Word counts, link counts, embeddings, file counts, and
generic prose cannot raise a score.

Use the role floors only as anti-emptiness constraints: root threads need at
least four typed reasoning moves and two concrete anchors; major threads three
and one; supporting and leaf threads two and one; central concepts at least two
source-backed examples; supporting concepts at least one. Add more whenever the
source needs more state to decode faithfully. Complete the first draft, one
focused semantic verification, and at most one repair iteration; defer
non-material polish after the second iteration.

## Concept quality

A concept is a reusable term, mechanism, model, institution, or distinction,
not a claim or isolated example. Each concept note must:

- define what the concept is and what it is not in self-contained prose;
- distinguish it from close neighbors and merge genuine synonyms;
- include source-backed examples or evidence that illuminate the definition;
- explain its role in the book's larger argument;
- link only dependencies that help the current reader;
- identify every source unit where it is materially developed; and
- be invoked by at least one substantive thread.

Reject concepts created only to distribute content, inflate a dictionary, or
mirror headings.

## Argument hierarchy and graph integrity

The graph must have exactly one root thread. Every other thread has one valid
parent, there are no parent cycles, and every child supports, elaborates,
qualifies, counters, or operationalizes its parent. Cross-cutting similarities
use contextual links, not false ancestry.

Every link must resolve to one unique stable note identity. Link aliases may
improve visible prose but never change graph identity. No concept or thread may
be orphaned: each must be reachable from `Welcome.md`, and each concept must be
used in an argument. About inventories and any declared counts must exactly
match the generated filesystem.

Reading only the root and top-level threads should yield an honest compressed
model of the book. Descending a branch should add reasoning rather than repeat
the parent in narrower words.

## Textual evidence and quotations

Separate four things:

1. the author's exact words;
2. a concise reader-facing source-unit and topic citation;
3. editorial interpretation in ordinary prose; and
4. internal provenance such as filenames, hashes, anchors, and translation
   lineage in build records.

A quotation must be the smallest self-contained source passage that supports
the claim, not merely the shortest exact substring. It must:

- normalize to an exact substring of the frozen declared source;
- preserve qualifications that materially limit the meaning;
- express a complete grammatical and semantic thought for the language;
- identify the correct speaker or attributed voice;
- remain faithful to its surrounding context;
- have a concise reader-facing attribution distinct from quoted prose; and
- match its recorded locator and deterministic hash.

An exact fragment can still mislead and therefore blocks advancement. A short
term, heading, formula, title, or aphorism is acceptable only when that short
form itself is the evidence and the specific reason is recorded in
`quote-review.json`. Do not use blanket length, chapter, language, or book
waivers. Translation records must preserve the original-language evidence and
lineage outside the visual quotation.

Mechanical quote failures are blocking. Warnings for abrupt boundaries,
missing punctuation, repetition of setup, suspicious shortness, or oversized
citations require either corrected evidence or an individually reviewed,
reasoned resolution. Rendered DOM review must prove quotation marks enclose the
source prose only, not its attribution or editorial explanation.

## Visual evidence

If an image, diagram, layout, equation, table, artwork comparison, or sequence
does argumentative work in the source, prose-only extraction is incomplete.
The visual inventory must account for every candidate and preserve source
order when order or juxtaposition carries meaning.

Inspect every extracted candidate visually at usable or full resolution and
with its surrounding source-unit context. Explicitly challenge classifications
of page images, tables, image-only units, apparatus, and paratext; filenames,
small thumbnails, extraction order, and nearby generic text are not sufficient
evidence for exclusion. Record bytes, hash, MIME, dimensions, and an
individualized disposition for each candidate.

For each selected visual, record and validate:

- original source asset and source unit;
- surrounding textual context and argumentative role;
- deterministic hash, bytes, MIME type, and dimensions;
- publication decision, provenance, rights basis, and attribution;
- accurate, useful alt text and a caption that explains the evidentiary role;
- target concepts or threads and non-duplicative placement; and
- responsive rendered behavior through the public asset route.

Private extraction is non-publishable by default. Licensing uncertainty does
not make omission acceptable: investigate rights, seek a permitted asset, use
an original rights-cleared editorial diagram when it can faithfully preserve
the relevant structure, or document an accessible textual substitute that
preserves the actual argument. If no lawful substitute preserves an essential
visual claim, leave the book blocked rather than calling prose sufficient.
Each textual substitute must preserve the specific information, relationships,
sequence, or comparison carried by that visual; clipped surrounding prose or a
generic reusable description is not a substitute.

AI-generated imagery is decoration or editorial illustration, never source
evidence. Do not use it to impersonate a source artwork, diagram, document, or
historical artifact. For formulas, use semantic Markdown or KaTeX when that
preserves meaning; use a sourced figure when spatial or graphical structure is
essential, always with a textual explanation.

Equations must preserve their material assumptions, notation, variables,
domains, constraints, and qualifications. KaTeX expressions must render without
errors and be accompanied by prose explaining their role in the argument.
Rasterized formulas and formula-shaped decoration do not satisfy formal-content
coverage when semantic mathematics is available.

`math-in-code-span` and `latex-in-code-span` are blocking rendered-output
failures. Inline code takes precedence over KaTeX, so a formula written as
`` `$x^2$` `` remains literal code rather than semantic mathematics. Validate
canonical source fields before generation, regenerate deterministically, and
inspect the rendered note, preview, dictionary, and any math-bearing wiki-link
alias. A passing full-note render does not waive a broken snippet or graph edge.

## Welcome and About quality

`Welcome.md` is the book's elastic latent-information layer. It must orient a
reader who has not read the source and provide a compact but decodable model of
the central problem and answer, major argumentative regions, relationships and
mechanisms, diagnostic stories or cases, important evidence, and material
tensions or qualifications. A structured map in prose is the baseline; use a
short editorial narrative when the source's natural architecture calls for it.

Each major item must give a compressed explanation before linking deeper. When
applicable, it should convey the claim or story, mechanism, consequence, and
relationship to the larger map. Cases demonstrate arguments rather than serve
as decoration. Curated paths should cover the root and intellectually distinct
regions, methods, evidence, or alternative entrances; a list of bare links or
near-synonymous teasers fails.

Do not enforce a universal word target, section count, path count, or case
quota. The source-specific `welcome_path_minimum` records the planned shape,
and rendered counts must match `About.md`, configuration, and validation
evidence. The stopping test is reconstructive: after reading Welcome, a reader
should be able to explain the overall model, relate its major parts, recall its
most diagnostic evidence, and know where to descend for detail.

Welcome receives at most two editorial iterations: the complete initial draft
and one focused revision for material omissions, misleading compression,
incoherent relationships, or weak decode paths. After that, stylistic and
optional optimization is advisory. Objective link, inventory, source-support,
privacy, rights, or release-safety failures still require dependency-scoped
correction and deterministic revalidation, but they do not reopen a third
whole-page editorial review.

`About.md` must identify the exact source edition and describe the method,
concept model, and thread organization. Its concept and thread inventories are
generated or exhaustively reconciled, never manually stale.

## Deterministic validation

Before a graph or render advances, run current repository validators and retain
their reports. The validation evidence must cover:

- the canonical closed-schema command
  `node scripts/booklib/validate-ledgers.mjs --book examples/<book-id>` before
  agent coverage verification, and its exact `--release` form before a
  production plan;

- ordered candidate completeness for every edition and volume, four scoped
  authorization records per exact candidate, and the all-candidate
  private-processing gate before source-byte access;
- schema v2 `pre-extraction`, `extraction_validated`, and `finalized` transition
  evidence, including null pre-extraction byte fields, extraction review,
  immutable candidate fingerprints, normalized candidate/unit bindings, and
  exact-binding deterministic rerun results;
- canonical absolute candidate and source-root identity, rejecting traversal,
  symlink, hardlink, realpath aliases, duplicate candidates, unbound units, and
  candidates with no normalized unit;
- source-manifest integrity and substantive-unit coverage;
- complete coverage and claim ledgers with reviewed exclusions;
- independent-agent coverage verification bound to source, map, ledger, attempt, and epoch;
- adaptive depth, distinctness, hierarchy depth, one root, parent validity,
  and absence of cycles;
- stable safe slugs, unique titles, resolved links, useful backlinks, and no
  orphans;
- required note sections, exact About inventories, Welcome paths, and no stale
  declared counts;
- exact quotations, citations, warning resolutions, and rendered semantics;
- visual manifest/file equality, hashes, provenance, rights, captions, alt
  text, placements, and responsive rendering;
- deterministic regeneration and exact canonical path/content inventory; and
- all applicable package, frontend, worker, and release tests.

Render the same unchanged canonical inputs twice and compare the complete note
path, byte-length, and hash inventory. Any difference, warning, stale count, or
implicit rights state keeps the book below `rendered`.

Inspect the current scripts and their tests before invoking them. Never infer
that a validator checks a contract merely because its name sounds relevant.
Where automation does not yet enforce a requirement, perform and record the
equivalent proportionate verification; missing tooling is not a waiver. Agents
verify coverage and decoder realization; the designated accountable human
decides graph and reader architecture. Rights and production mutations remain
separate human authority. Project-authorized batch fast track never treats a
missing mechanical check as advisory.

## Red flags: stop and repair

- “I can hash it before the pre-extraction record because hashing is harmless.”
- “The second volume can be added after we map the first.”
- “Possessing the file and receiving a processing request proves authorization.”
- “These two paths look different, so they cannot be aliases.”
- “Private processing approval also covers public quotations and images.”
- “The source is short, so mapping can wait.”
- “The count is high enough even though some threads repeat.”
- “The chapter titles already provide the structure.”
- “Our book-local audit passed, so the repository's canonical ledger validator
  can wait until release.”
- “The quote is exact, so context cannot be wrong.”
- “Licensing is unclear, so the visual argument can become prose.”
- “The direct URL works, therefore the book is published.”
- “Upload succeeded and spot checks are close enough.”
- “We can curate or deploy Pages later.”
- “Chat probably works because another book works.”

Each is evidence of a skipped blocking gate. Return to the last valid state and
produce the missing evidence.
