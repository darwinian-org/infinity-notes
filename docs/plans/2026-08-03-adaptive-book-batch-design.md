# ABOUTME: Approved design for a twelve-book publication batch plus two graph-depth remediations.
# ABOUTME: Makes the Infinity Notes authoring skill canonical before staged, source-grounded production work begins.

# Adaptive Book Batch and Canonical Authoring Skill Design

**Date:** 2026-08-03  
**Branch:** `codex/release-integration`  
**Status:** Approved

## Objective

Produce and publish twelve new Infinity Notes book experiences, remediate two
thin argument graphs from the preceding batch, and make the project skills the
canonical operational recipe for all future book authoring.

The work must improve intellectual depth without manufacturing filler. A book
is complete only when its source coverage, argument hierarchy, quotations,
visual evidence, local graph, editorial catalog entry, Cloudflare publication,
and live reading and chat experiences all pass their release contracts.

## Scope

### New production books

1. *The House of Rothschild* by Niall Ferguson, combining Volume 1 and Volume 2
   into one production book.
2. *Gödel, Escher, Bach: An Eternal Golden Braid* by Douglas R. Hofstadter.
3. *Ways of Seeing* by John Berger.
4. *The Mystery of Capital* by Hernando de Soto.
5. *The Sages* by Charles R. Morris.
6. *The Technological Republic* by Alexander C. Karp and Nicholas W. Zamiska.
7. *The Power of Creative Destruction* by Philippe Aghion, Céline Antonin,
   Simon Bunel, and Jodie Cohen-Tanugi.
8. *The Gifts of Athena* by Joel Mokyr.
9. *Hegel's World Revolutions* by Richard Bourke.
10. *Addiction by Design* by Natasha Dow Schüll.
11. *On the Edge* by Nate Silver.
12. *The Power Law* by Sebastian Mallaby.

### Existing-book remediation

- *Market Design*: expand its ten-thread graph toward at least thirty distinct,
  source-grounded arguments and increase the Welcome page from four to at
  least seven intellectually representative reading paths.
- *The Book of Elon*: expand its twenty-four-thread graph where the source
  supports additional distinct claims and provide at least seven Welcome-page
  reading paths.

Existing sound notes, quotations, links, and provenance must be preserved.
Remediation adds verified missing coverage rather than rewriting indiscriminately.

## First Principle: Canonicalize the Skill Before Authoring

The full authoring recipe currently exists in fragmented form:

- `.ai/analyses/01_book-to-infinity-notes-recipe.md` contains the original
  mapping, deep-extraction, and reconciliation manual but also obsolete
  Next.js and Vercel guidance.
- The active Codex project skill contains newer quotation, exact publication
  parity, and homepage-curation gates but not the complete operational recipe.
- The tracked Claude skill is behind the active Codex variant.
- The release branch contains hardened source, validation, visual, publication,
  and editorial-curation tooling that the older recipe does not describe.

No pilot source may be processed until both project skill variants expose the
same current book-authoring recipe and pass fresh-agent pressure tests.

### Skill bundle structure

Each variant will contain:

```text
setup-infinity-notes-project/
├── SKILL.md
└── references/
    ├── book-authoring-recipe.md
    ├── book-quality-contract.md
    └── book-publication-runbook.md
```

`SKILL.md` remains the routing and mandatory-gate document. It must direct an
agent to read the applicable reference files completely before book work.

The three shared reference files must be byte-identical between the tracked
Claude variant and active Codex variant. Environment-specific frontmatter or
unrelated skill differences may remain outside those shared references.

### Required skill content

The canonical guidance must define:

1. Source intake, rights-aware handling, and immutable manifests.
2. Textual source-unit and visual extraction.
3. The two-pass mapping and deep-extraction recipe.
4. Coverage and claim ledgers.
5. Concept-versus-argument classification.
6. Adaptive graph depth and hierarchy standards.
7. Independent adversarial gap review.
8. Concept and thread authoring contracts.
9. Exact quotation and reader-facing citation rules.
10. Argument-essential visual evidence, captions, alt text, and provenance.
11. Reconciliation, boundary review, linking, and orphan prevention.
12. Welcome-page composition and reading-path selection.
13. Existing-book remediation rules.
14. Editorial shelf assignment and catalog completeness.
15. R2, Worker, and Pages publication sequencing.
16. Rollback, exact local/public parity, and live verification.
17. The evidence required before calling a book finished, live, or published.

Obsolete framework or hosting instructions must be removed or explicitly
identified as historical. The current Hono, R2, Workers, Vite, and Cloudflare
Pages architecture is authoritative.

### Skill pressure tests

Fresh-context agents must reject these incomplete release claims:

- A full-length book with a shallow or chapter-shaped thread graph.
- A book that reaches a numerical thread target using duplicate or weak claims.
- A visually argued book published through prose-only extraction.
- A book whose quotations are exact substrings but are fragmentary or badly
  attributed.
- A book deployed to R2 and reachable by direct URL but absent from the
  editorial homepage catalog.
- A book whose upload succeeds without exact local/public parity.

The tests must also show that an agent can state the correct next actions from
the skill alone, without relying on this design document or prior conversation.

## Authoring Approach: Coverage-and-Argument Ledger

The batch uses a book-wide coverage ledger rather than a flat quota or a purely
chapter-first workflow.

Every source unit contributes candidate concepts, claims, qualifications,
examples, counterarguments, and visual evidence. A lead editorial synthesis
deduplicates those candidates into a coherent concept inventory and argument
hierarchy. An independent gap pass challenges the result before note authoring.

This approach preserves chapter-level coverage while preventing chapter titles
or topics from masquerading as arguments.

## Durable Book Artifacts

Each book maintains the following build records:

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
├── book-config.json
├── sections/
├── quote-review.json
├── image-manifest.json
└── validation-report.json
```

The exact schema may reuse or extend current build artifacts, but the required
information and validation boundaries must remain explicit and machine-auditable.

### Coverage ledger

For every substantive source unit, record:

- synopsis and role in the book;
- concepts and mechanisms introduced or extended;
- distinct claims and supporting reasoning;
- qualifications, objections, counterarguments, and conclusions;
- textual and visual evidence anchors;
- concept and thread notes that cover the material;
- deliberately excluded material and its editorial justification;
- unresolved or weakly covered areas.

### Claim ledger

Every candidate thread claim records:

- canonical claim and proposed note name;
- source units and evidence;
- logical parent and relationship to that parent;
- distinction from neighboring claims;
- argument steps required to reconstruct it;
- supporting concepts;
- status through mapping, gap review, authoring, and validation.

## Adaptive Depth Contract

The previous batch produced total thread counts of 51, 45, 24, 10, and 44.
The thin experience was concentrated in *Market Design* and *The Book of Elon*,
especially in the number of Welcome-page paths.

The new standard is adaptive:

- Standard works normally contain 30–45 substantive argument threads.
- Large or multilayered works normally contain 45–70 or more when supported by
  their reasoning.
- A book has one central root argument, normally 6–9 top-level arguments, and
  a meaningful hierarchy two to four levels deep.
- The Welcome page exposes at least seven reading paths chosen for intellectual
  coverage rather than promotional variety.
- A result below thirty threads requires a written source-specific
  justification and independent gap approval.

Numerical compliance is necessary but insufficient. Every thread must:

1. express a distinct claim rather than a topic or chapter summary;
2. have a clear supports-or-elaborates relationship to its parent;
3. reconstruct multiple steps of reasoning;
4. trace its claims, qualifications, and visual evidence to the source;
5. remain meaningfully distinct from every sibling and neighboring concept.

## Unified Rothschild Treatment

The two Ferguson volumes form one production book and one homepage presentation.

Every source unit, quotation, visual, concept, and thread records its source
volume. Volume-local reasoning retains its chronology, while the graph may
contain cross-volume arguments about family organization, finance, state power,
information, political risk, and institutional change.

The Welcome page must offer both chronological and thematic paths without
duplicating the two volumes as separate catalog books.

## Textual and Visual Evidence

### Quotations

- Quotations are exact, self-contained substrings of the declared source.
- Editorial interpretation is ordinary prose, never part of the quotation or
  citation.
- Reader-facing citations identify source unit and topic concisely.
- Internal locators and hashes stay in build provenance.
- Mechanical integrity failures block release.
- Ambiguous or unusually short evidence is corrected or resolved through a
  specific reviewed ledger entry.

### Visuals

Books whose reasoning depends on images, diagrams, layouts, equations, or
sequences must preserve argument-essential visual evidence.

Each visual inventory entry records:

- source asset path and source unit;
- order and surrounding textual context;
- dimensions, MIME type, and deterministic hash;
- provisional argumentative role;
- publication decision and justification;
- caption, alt text, attribution, and linked concepts or threads.

Selected visuals must survive private extraction, rights-aware manifest
generation, R2 publication, responsive rendering, and live inspection.
Decorative, redundant, wholesale, or untraceable image reproduction is excluded.

For *Gödel, Escher, Bach*, use semantic Markdown or KaTeX when it preserves the
formal meaning, a sourced figure when graphical structure is essential, and a
textual explanation alongside the figure for accessibility.

For *Ways of Seeing*, preserve meaningful image order and comparison when the
argument depends on a visual sequence.

AI-generated images may not substitute for source evidence.

## Publication Waves

### Wave 1: Pipeline pilots

- *Ways of Seeing* tests image-led argument, sequences, and visual provenance.
- *Gödel, Escher, Bach* tests conceptual scale, formal material, diagrams,
  dialogues, and cross-chapter synthesis.

Neither pilot publishes until the improved pipeline passes both extremes.

### Wave 2: Previous-book remediation

- *Market Design*.
- *The Book of Elon*.

The coverage ledger must prove which claims were missing and that new threads
add coverage rather than merely increasing counts.

### Wave 3: Institutions, capital, and historical power

- *The House of Rothschild*.
- *The Mystery of Capital*.
- *Hegel's World Revolutions*.

### Wave 4: Knowledge, innovation, and technological order

- *The Gifts of Athena*.
- *The Power of Creative Destruction*.
- *The Technological Republic*.
- *The Power Law*.

### Wave 5: Risk, behavior, and practical judgment

- *Addiction by Design*.
- *On the Edge*.
- *The Sages*.

At most two heavy authoring workflows run concurrently. A failed book pauses
only itself and cannot contaminate or partially publish its wave peers.

## Per-Book State Machine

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

Every transition produces durable evidence. Downstream authoring cannot begin
from an unapproved claim ledger. A book cannot skip from successful rendering
to publication without curation and parity gates.

## Editorial Homepage Curation

The current question-led taxonomy remains the starting point. A new or revised
question is justified only when it materially improves navigation for a
coherent group, normally at least three books.

Tentative primary assignments are:

- **How Do We Understand and Communicate?** — *Gödel, Escher, Bach* and
  *Ways of Seeing*.
- **How Did We Get Here?** — *Hegel's World Revolutions*.
- **How Do Structures Encode and Enable Power?** — *The House of Rothschild*,
  *The Mystery of Capital*, and *Addiction by Design*.
- **Which Future Are We Building?** — *The Power Law*.
- **How Do We Make Better Decisions?** — *The Sages* and *On the Edge*.

The design proposes a new shelf:

- **How Does Knowledge Become Progress?** — *The Gifts of Athena*, *The Power
  of Creative Destruction*, and *The Technological Republic*.

Assignments remain provisional until mapping reveals each book's central
question. Every completed book receives exactly one approved primary shelf,
complete editorial metadata, kindred-book relationships, explicit catalog
inventory coverage, homepage tests, and live homepage verification.

The uncategorized fallback is never an acceptable release state.

## Failure Isolation and Recovery

- Source manifests are immutable once authoring begins.
- Workflows write resumable journals and deterministic intermediate artifacts.
- Validation failures stop only the affected book.
- No book publishes from partial workflow output.
- Synchronized publication preserves recoverable backups and prunes stale raw
  and derived content.
- Curation records and a reviewed Pages build are prepared before R2 apply.
- Pages deploy follows the book publication immediately.
- Exact local/public path, body, count, image, search, and catalog parity is
  required before the release is accepted.
- Each wave ends with a retrospective whose improvements are versioned rather
  than silently altering prior evidence.

## Verification and Acceptance

Each book must pass:

- source-unit and claim-ledger coverage;
- adaptive depth and Welcome-path requirements;
- independent mapping and gap review;
- one connected root and valid two-to-four-level hierarchy;
- concept boundary and semantic-duplication review;
- link resolution and orphan prevention;
- exact quotation and citation integrity;
- visual manifest, hash, provenance, caption, alt-text, and responsive-render
  checks;
- deterministic render and stable note inventory;
- exact local/public path and normalized-body parity;
- agreement among canonical notes, previews, search index, and catalog counts;
- explicit frontend editorial metadata and one primary shelf;
- catalog-completeness, shelf-mapping, homepage-rendering, and full repository
  tests;
- live homepage shelf placement and search;
- representative direct reading, backlink, image, and mobile behavior;
- a real production chat response;
- independent specification and quality review.

No upload exit code, HTTP 200, thread count, or homepage load is sufficient on
its own.

## Working Branch and Repository Boundaries

The completed editorial-curation branch has been fast-forwarded into
`codex/release-integration`, verified, and deleted. All new tracked work occurs
on `codex/release-integration` in its existing clean worktree.

The dirty `main` workspace is not modified. Proven book-building commits from
`codex/book-batch-completion` may be integrated selectively after tests prove
their compatibility with the release branch's newer hardened pipeline.

Book source files and generated private content remain outside tracked public
repository payloads according to existing policy.

## Success Condition

The task is complete when:

1. the canonical skill bundle is updated and pressure-tested;
2. all twelve new books and both remediations pass their individual contracts;
3. every applied book has exact local/public parity;
4. every presentation book is curated on the live homepage;
5. every staged wave has a recorded verification outcome;
6. production reading, visual evidence, search, and chat work; and
7. the final repository and production catalog pass independent review with no
   unresolved release-blocking findings.
