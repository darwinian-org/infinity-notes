# Two-book EPUB BookOps target architecture

<!-- markdownlint-disable MD013 -->

**Issue:** I348
**Date:** 2026-08-30
**Status:** Little Prince checkpoint live-verified 2026-09-01; target architecture remains open for Doom Loop and ordered workflow review
**Decision:** Acquire one exact English-language EPUB candidate for each of
*The Doom Loop* and *The Little Prince* through a candidate-pinned PLibrary
flow, retain every source-derived artifact privately, author paraphrase-first
Infinity Notes presentations under the canonical BookOps contracts, and
publish the two books through separate rolling immutable releases.
**References:**
[`../rules/00_docs_usage.md`,
`../tasks/bookops_operations_handoff.md`,
`../../.codex/skills/author-infinity-notes-book/references/book-authoring-recipe.md`,
`../../.codex/skills/author-infinity-notes-book/references/note-decoder-contract.md`,
`../../.codex/skills/audit-infinity-notes-book/references/book-quality-contract.md`,
`../../.codex/skills/publish-infinity-notes-book/references/book-publication-runbook.md`,
`https://www.hachettebookgroup.com/titles/eswar-s-prasad/the-doom-loop/9781541705937/`,
`https://www.lepetitprince.com/en/the-book/`,
`https://www.antoinedesaintexupery.org/ouvrage/le-petit-prince-1943/`]

---

## Executive summary

I348 adds two independently governed presentation books:

| Presentation ID | Reader-facing identity | Acquisition query |
| --- | --- | --- |
| `the-doom-loop` | *The Doom Loop: Why the World Economic Order Is Spiraling into Disorder* by Eswar S. Prasad, first published by Basic Venture in 2026 | Exact title plus `Eswar S. Prasad`, English, EPUB only |
| `the-little-prince` | *The Little Prince* by Antoine de Saint-Exupéry | Exact title plus author, English, EPUB only; translator, publisher, publication date, and illustration set remain candidate-bound |

The books share execution policy but never share source identity, private
workspace evidence, graph approval, publication plan, release lock, or live
closure. Each follows the complete state machine:

```text
candidate resolved
→ authorization recorded
→ EPUB acquired
→ source frozen
→ mapped
→ gap-accepted
→ graph approved
→ authored
→ evidence validated
→ rendered
→ curated
→ immutable release planned
→ published
→ live verified
```

Public notes are original editorial paraphrases by default. Public quotations,
source illustrations, and derived diagrams remain independently blocked unless
their exact candidate and intended use receive current affirmative approval.
The private EPUB, normalized chapters, extracted images, evidence locators,
review identities, and durable authoring records never enter tracked public
content or R2 publication payloads.

The production sequence is serialized. The first book must close as
`live-verified` or `rollback-verified` before the second book may acquire a
production release lock. The private authoring phases may overlap only if a
later approved execution plan explicitly authorizes safe disjoint work; this
architecture does not depend on parallel execution.

### 2026-09-01 execution amendment

The Owner explicitly prioritized publication of `the-little-prince`. It is now
the first production release; `the-doom-loop` remains truthfully at `mapped`
and resumes only after the Little Prince release lock closes. This changes
release order, not release isolation, source identity, quality gates, or the
two-book I348 target end state.

That checkpoint is now achieved. Release `i348-little-prince-241543fd-r1`
closed `live-verified` from Walgit SHA
`241543fd9406d1c60c9baf58a528018278f21d03` and packet SHA-256
`bbeccac15aac3cad9393dab368c411f25a08d956f6abbebe0b178b561a69223b`.
Its immutable R2 layer contains only public notes and derived indexes; the
asset set is empty. The active Worker catalog, real chat stream, homepage,
reader, and desktop/mobile navigation all passed. No target-architecture
change is required: this is evidence that the selected Walgit → immutable R2
layer → active pointer → Pages design works for the first book.

The exact Little Prince candidate is the already finalized Mammoth 1991 EPUB at
SHA-256 `09e763cf6b2798df454f2f9ab9aa4b971147368403a97f39a70fb2725dba72c7`.
The canonical workspace and presentation ID remain
`examples/the-little-prince` / `the-little-prince`; no second intake or
workspace may be created.

JGB is the distinct human reviewer and controls GitHub account `aalps-dev`.
GitHub may authenticate an optional tracked-code PR review, but it is not the
editorial acceptance boundary because the source, mapping dossier, decoder
scores, and approval records are private and ignored. A tested owner-side
review workflow prepares an immutable request, validates JGB's decision against
the current hashes, and applies only the mechanical approval projection. JGB
may delegate transcription to Remy only after personally performing the exact
review; the decision then records JGB as reviewer, Remy as authorized recorder,
and the delegation evidence. Neither the Owner nor an agent may operate
`aalps-dev` to simulate JGB's judgment.

Walgit is now the only sanctioned normal write lane. After private authoring
and audit pass, the Owner stages the complete public packet, fast-forwards the
existing `books/the-little-prince` repository, and binds its exact main SHA and
packet digest into the remote-aware release lock. The Worker continues to read
only the `infinity-notes/` R2 content plane; it never reads Git objects.

## 1. SCQA and decision

### Situation

Infinity Notes already has PLibrary acquisition, staged EPUB normalization,
canonical source and mapping ledgers, deterministic note generation, release
validation, frontend curation, immutable release layers, rollback, and live
verification machinery. Neither requested presentation currently exists in the
repository or published catalog.

### Complication

The request begins before exact source candidates exist. The BookOps quality
contract prohibits any source-byte read before candidate-bound
`private_processing` approval and a schema-v2 pre-extraction manifest. The
current PLibrary CLI can rank and download a title, but its public CLI does not
pin a selected result by stable identity. Re-running a title search can select a
different mirror result, format, edition, translation, or illustration set.

That ambiguity is material for both books and especially for *The Little
Prince*, where English translations and illustration programs differ. The
request also crosses production, so a local render or successful upload is not
completion. Curation, exact public parity, matching Pages deployment, book-local
chat, and verified remote lock closure are mandatory.

### Questions

1. How can PLibrary acquire the same exact candidate that the owner reviewed
   and authorized without opening bytes prematurely?
2. How should the two books share policy without collapsing their evidence or
   release boundaries?
3. How can a paraphrase-first publication account for source quotations and
   argument-essential visuals without inferring rights?
4. What must happen when one acquisition, audit, rights, or production gate
   fails?

### Answers and alternatives

#### Selected: candidate-pinned PLibrary acquisition plus two complete BookOps dossiers

PLibrary first resolves and displays metadata-only candidates. The operator
selects one EPUB result by stable provider identity, including source, mirror,
MD5 or equivalent provider identifier, found title, found author, language,
format, year, publisher, and advertised size. BookOps records the intended
canonical destination path and four authorization scopes with byte-derived
fields still null. PLibrary then downloads only the selected stable candidate
and refuses a changed identity, PDF response, or unpinned fallback.

**Pros:** exact authorization binding; deterministic retry; no silent edition
or format drift; reusable correction to the existing PLibrary boundary.
**Cons:** the current PLibrary CLI may need a small test-driven selector or
resolved-candidate manifest option before acquisition can proceed.

#### Rejected: ordinary title-based `plib download`

Run the existing command and accept whichever best result is selected at that
moment.

**Pros:** no PLibrary change.
**Cons:** candidate identity is learned only after source bytes are downloaded;
the chosen result can drift between review and acquisition; PDF fallback and
translation ambiguity violate the approved design and staged intake contract.

#### Rejected for this issue: manually supplied local EPUBs

Require the owner to place exact licensed files at known paths, then begin
BookOps from local intake.

**Pros:** simplest candidate identity and authorization boundary.
**Cons:** does not satisfy the explicit request to acquire through PLibrary and
does not exercise the intended acquisition workflow.

## 2. Goals

1. Resolve and acquire an exact English EPUB—not a PDF—for each title through
   PLibrary.
2. Keep candidate selection metadata-only until the exact private-processing
   authorization and pre-extraction source manifest exist.
3. Preserve edition, translator, publisher, date, language, volume, and
   illustration identity through normalized units and public About metadata.
4. Run the complete two-pass, source-grounded BookOps workflow independently
   for each presentation.
5. Generate public notes only from canonical private section records and prove
   every decoder function with hash-bound score-2 semantic acceptance.
6. Default to original paraphrase and concise source-unit references; publish
   no quotation or source asset without its own approved scope.
7. Account for every source visual, table, equation, and image-only unit and
   provide a lawful source visual, approved derived diagram, or faithful text
   substitute when the argument requires it.
8. Prepare curation without prematurely registering either title as published.
9. Release and verify one book at a time through immutable production layers.
10. Retain enough private evidence to reproduce, audit, resume, refuse, or roll
    back every transition.

## 3. Non-goals

I348 will not:

- create a new bulk authoring framework or alternative ledger family;
- infer that possession, archive provenance, public-domain status in one
  jurisdiction, or the user's request grants source or publication rights;
- publish the EPUB, normalized chapters, extracted evidence, review identities,
  provider URLs, hashes, or local paths;
- treat a translation of *The Little Prince* as interchangeable with another;
- treat illustrations as decorative merely because source-image publication is
  blocked;
- force quotations, images, diagrams, concept counts, thread counts, Welcome
  paths, or word lengths to meet a quota;
- let a successful PLibrary download, local render, HTTP 200, R2 upload, or
  Pages deployment stand in for the complete gate sequence; or
- publish the two books as one production wave with a shared rollback boundary.

## 4. Authority and identity model

### 4.1 Presentation identity

The presentation ID is stable reader-facing identity; it is not source
identity. Each book has exactly one ordered non-empty `candidates[]` array in
`book-build/source-manifest.json`. A replacement edition or translation starts
a new staged intake and invalidates downstream source-bound evidence.

For *The Doom Loop*, bibliographic resolution begins with the official title,
subtitle, author identity, 2026 Basic Venture publication, and the official
hardcover ISBN `9781541705937`. The acquired ebook's own ISBN and edition
metadata must be discovered from the selected candidate and later confirmed
from the authorized EPUB; the hardcover ISBN is not silently copied onto a
different ebook edition.

For *The Little Prince*, the candidate record must additionally capture:

- source language and presentation language;
- translator name and translation copyright when present;
- publisher, edition date, and candidate ISBN;
- whether illustrations are Saint-Exupéry's originals or a later program;
- whether front matter, dedication, translator notes, and illustration-only
  units belong to the presentation candidate; and
- the exact visual and textual authorization status for that edition.

### 4.2 Authorization model

Every exact candidate carries four independent records:

| Scope | Required before | Default in this design |
| --- | --- | --- |
| `private_processing` | Any download body, size/hash check, ZIP test, extraction, or text/image access | Must be explicitly approved for the selected candidate before acquisition |
| `quotation_publication` | Any verbatim source wording in public notes | Pending; public render uses paraphrase unless approved |
| `source_visual_publication` | Any EPUB cover, illustration, table image, or other source asset in public content | Pending; no source asset is public by default |
| `derived_diagram_publication` | Any public diagram derived from source structure or evidence | Pending; use only after specific approval |

Authorization evidence stays private. A denied or pending public scope does not
block private mapping, but it blocks that class of public artifact. A live
paraphrase-first release still requires every public scope to be explicit and
every argument-essential visual to receive a lawful, source-faithful treatment.

### 4.3 Authority table

| Question | Authority |
| --- | --- |
| Which remote result may be downloaded? | Owner-approved resolved PLibrary candidate record |
| Which bytes are the source? | Finalized schema-v2 source manifest and exact candidate hash |
| What does the source argue? | Source-unit map, coverage ledger, claim ledger, concept inventory, and approved thread skeleton |
| What public notes exist? | Validated canonical section records plus deterministic renderer |
| What may be public? | Per-candidate authorization records, image manifest, quote review, and privacy scans |
| What is release-ready? | Canonical `validate-ledgers --release`, deterministic audit evidence, curation readiness, and reviewed remote-aware plan |
| What is live? | Active immutable release pointer, exact parity, matching Pages deployment, complete live matrix, and closed release lock |

## 5. System and data flow

```mermaid
flowchart TD
    A["PLibrary metadata-only search"] --> B["Resolve one stable EPUB candidate"]
    B --> C{"Owner authorizes exact candidate for private processing?"}
    C -- "No" --> X["Record blocked intake; read no bytes"]
    C -- "Yes" --> D["Create schema-v2 pre-extraction manifest"]
    D --> E["Candidate-pinned EPUB download"]
    E --> F{"Identity, EPUB, and ZIP validation pass?"}
    F -- "No" --> X
    F -- "Yes" --> G["Private PLibrary normalization and extraction review"]
    G --> H["Finalize immutable source fingerprint"]
    H --> I["Pass 1 map and JGB hash-bound gap acceptance"]
    I --> J["Pass 2 canonical decoder records"]
    J --> K["Deterministic render, audit, and semantic acceptance"]
    K --> L["Private curation readiness"]
    L --> W["Owner stages exact public packet through Walgit"]
    W --> M["Remote-aware immutable release plan bound to Walgit provenance"]
    M --> N["Single-book apply, parity, Pages, and live verification"]
    N --> O{"Release closure valid?"}
    O -- "No" --> P["Repair in scope or restore and verify rollback"]
    O -- "Yes" --> Q["Close lock; next book becomes production-eligible"]
```

### 5.1 Metadata-only candidate resolution

PLibrary search may fetch provider metadata and present candidates, but it may
not download a book body or inspect an existing file. The selected resolution
record is private and immutable. At minimum it binds:

- requested title, author, and language;
- provider and mirror;
- stable provider result identity, preferably MD5;
- found title and author;
- extension exactly `epub`;
- advertised language, publisher, year, size, and candidate URLs as private
  evidence;
- intended canonical destination; and
- resolution timestamp and PLibrary revision.

The acquisition command must accept that resolution record or stable ID and
must refuse all fallback candidates. If current PLibrary cannot do so, the
smallest in-scope TDD change adds this boundary; it does not create a new
downloader.

### 5.2 Staged intake and acquisition

After the owner approves the exact candidate for private processing, create
`examples/<book-id>/book-build/source-manifest.json` at
`stage: pre-extraction`. Candidate bytes, SHA-256, ZIP result, extraction,
normalized source, units, corpus, and validation fields remain null or pending.
The manifest names the exact planned destination and
`book-build/source-private` normalization target.

Only then may PLibrary download the pinned result. The acquisition boundary
must:

1. write through a sibling partial file and publish the final path atomically;
2. enforce a viable non-zero payload;
3. reject an extension or response that is not EPUB;
4. verify that provider identity still matches the selected resolution;
5. leave retry evidence without accepting partial bytes as a candidate; and
6. preserve idempotent exact-destination and exact-identity behavior.

After acquisition, the authorized extractor validates ZIP integrity, computes
candidate fingerprints, normalizes every source unit and private asset, binds
candidate/unit identity, and advances through `extraction_validated`. The
deterministic source build then recomputes the normalized corpus and advances
the exact unchanged binding to `finalized`.

### 5.3 Private BookOps workspaces

Each book uses its own ignored workspace under `examples/<book-id>/`:

```text
examples/<book-id>/
├── book-build/
│   ├── source-private/
│   ├── sections/
│   ├── source-manifest.json
│   ├── source-unit-map.json
│   ├── coverage-ledger.json
│   ├── claim-ledger.json
│   ├── concept-inventory.json
│   ├── thread-skeleton.json
│   ├── book-profile.json
│   ├── book-config.json
│   ├── visual-inventory.json
│   ├── quote-review.json
│   ├── image-manifest.json
│   └── validation-report.json
├── notes/
├── assets/
└── meta.json
```

Ignored authoring artifacts are never entrusted to a disposable Git worktree.
Before any workspace movement or cleanup, the private backup and hash
reconciliation procedure must prove a second recoverable copy.

### 5.4 Mapping and graph design

Pass 1 reads every substantive source unit in order and creates the whole-book
map, coverage ledger, concept inventory, claim ledger, visual inventory, and
one-root thread skeleton. The graph follows reasoning rather than table-of-
contents order. Counts remain diagnostic; neither a short allegorical novella
nor a full-length geopolitical economics book is padded to a common target.

Pass 2 rereads every source unit against the accepted map and authors complete
canonical section records. Each stable concept and accepted claim becomes
exactly one decoder. The renderer formats validated state but invents no prose,
claim, evidence, boundary, or relationship.

The two books require different source-responsive shapes:

- *The Doom Loop* is expected to organize causal feedback among the global
  economy, domestic politics, geopolitics, institutions, and missing
  stabilizers. The map must preserve Prasad's qualifications, evidence, policy
  mechanisms, and any tables or formal comparisons actually present in the
  selected EPUB.
- *The Little Prince* is expected to organize a narrative and allegorical
  argument rather than imitate its short chapter order. It must preserve the
  narrator/prince relationship, planetary encounters, the rose, fox, desert,
  responsibility, perception, loss, and return only where the exact candidate
  supports those roles. Illustration sequence and text-image interplay receive
  explicit visual inventory treatment.

These are planning hypotheses, not approved source claims. The finalized
source and two-pass mapping own the actual graph.

The independent review is a two-stage human boundary. Before authoring, JGB
reviews the complete frozen mapping dossier and records unit coverage, claim
distinctness, graph, short-book exception, and visual-treatment findings. After
deterministic rendering, JGB reads every concept and thread decoder, records
the required 0/1/2 dimensions against exact note hashes, and separately checks
Welcome/About, paraphrase fidelity, privacy, and visual substitutes. Any score
below 2 or unresolved material finding returns only the affected artifacts and
their direct dependencies for repair.

### 5.5 Paraphrase-first public rendering

Public concepts and threads use original editorial prose plus concise source-
unit references. No public quotation is required. When
`quotation_publication` is pending or denied, canonical records keep exact
private evidence while the renderer emits no verbatim source wording.

The visual inventory classifies every extracted candidate. A pending or denied
`source_visual_publication` status prohibits the bytes from `assets/` and from
the image manifest's publishable set. For an argument-essential visual, the
book must do one of the following:

1. publish the exact asset under approved source-visual rights;
2. publish a source-faithful original diagram under approved derived-diagram
   rights; or
3. provide an accessible textual substitute that preserves the specific
   relationship, order, contrast, or evidence.

If none is lawful and faithful, that book stops below release-ready. *The Little
Prince* must not classify its illustrations as optional solely to make a
text-only release possible.

### 5.6 Curation and serialized publication

Private authoring finishes with a curation-readiness proposal: year, essence,
synthesis, one primary shelf, kindred candidates, and presentation grouping.
The proposal does not add the ID to `PUBLISHED_CATALOG_IDS`.

Production promotion occurs separately per book:

1. promote only the current book's reviewed curation and exact catalog ID;
2. run focused and full frontend tests plus the production build;
3. pass the canonical release ledger gate;
4. stage and verify the exact owner-authorized packet at one Walgit main SHA;
5. prepare and review a remote-aware immutable release plan bound to that SHA;
6. acquire the one-book release lock and apply into a new inactive layer;
7. prove exact target parity and activate the layer;
8. deploy the matching reviewed Pages build;
9. verify health, catalog, shelf, search, Welcome, representative deep notes,
   graph, visuals, mobile, and a real book-specific chat response; and
10. close the lock only as `live-verified` or after a complete verified rollback.

The second book remains in private curation readiness until the first release
lock is closed.

## 6. Determinism, validation, and acceptance

### 6.1 PLibrary gates

The acquisition boundary needs focused tests for:

- candidate resolution serializes a stable source identity without a download;
- a pinned EPUB candidate is the only eligible download;
- changed or missing provider identity fails closed;
- PDF or unknown-format fallback fails closed;
- destination duplicate detection compares exact candidate evidence;
- retries never expose partial final files;
- rerunning the same resolution is idempotent; and
- metadata records an external absolute destination without breaking ingest.

Existing PLibrary acquisition, destination, tag, duplicate, and ranking tests
remain required.

### 6.2 Per-book BookOps gates

Each book independently proves:

- schema-v2 candidate completeness, authorization, identity, staged extraction,
  normalized unit bindings, and finalized source fingerprint;
- every substantive unit mapped and independently gap-accepted;
- every accepted claim and covered concept reconciled to exactly one canonical
  decoder;
- one valid root, source-grounded hierarchy, no cycles, no duplicate stable
  identities, resolved links, useful backlinks, and no orphans;
- every quote exact or absent from public output, with every warning resolved;
- every visual inventoried and every public asset explicitly rights-approved;
- no reviewer, owner, signer, local path, provider URL, or private evidence in
  public content;
- all required concept dimensions and thread dimensions score 2 against exact
  rendered note hashes;
- `Welcome.md` and `About.md` faithfully reconcile the approved graph;
- two renders from unchanged canonical inputs have identical path sets and
  bytes; and
- the canonical normal and `--release` ledger commands pass at their required
  boundaries.

### 6.3 Repository and live gates

The execution plan must inspect current package scripts and tests rather than
copy remembered commands. At minimum it retains focused book validators,
frontend curation tests, full relevant package tests, production frontend build,
release planner tests, local/public parity, Pages deployment identity, and the
complete live verification matrix.

## 7. Failure, recovery, and stopping rules

| Failure | Required response |
| --- | --- |
| No exact English EPUB candidate | Record acquisition blocked; do not accept PDF or another language |
| Candidate changes between resolution and download | Refuse download; resolve and authorize a new candidate |
| Private-processing approval absent or incomplete | Read no candidate bytes; remain at resolved intake |
| Partial, zero-byte, non-ZIP, or invalid EPUB | Discard only the incomplete acquisition artifact; retain failure evidence; do not advance manifest |
| Finalized source or normalized binding drifts | Invalidate downstream evidence and restart staged intake |
| Mapping or decoder gate fails | Repair only the affected canonical record and dependency closure, then revalidate |
| Public quote or visual lacks rights | Remove that public use from canonical inputs or obtain specific approval; never waive by implication |
| Essential visual has no lawful faithful treatment | Keep that book below release-ready |
| Remote plan observes unknown state or recovery marker | Do not acquire release lock or apply |
| Apply, parity, Pages, or live verification fails | Stop, preserve evidence, repair or execute recorded rollback, and verify closure |
| First book release remains open | Second book cannot enter production |

Acquisition and private authoring failures are isolated per presentation. A
blocked book does not corrupt the other workspace, but it does not weaken or
skip its own gates.

## 8. Security and privacy boundaries

- Candidate URLs, provider identifiers, downloads, normalized text, extracted
  images, exact quotations, evidence locators, hashes, authorizations, and
  reviewer identities are private operational data.
- Public publication includes only canonical `notes/`, `meta.json`, and assets
  explicitly allowlisted by the canonical image manifest.
- Candidate source paths are canonical absolute paths without symlink,
  hardlink, traversal, alias, or duplicate identity.
- Secrets and release tokens never appear in commands, logs, Markdown, plans,
  issue threads, or public assets. Release tooling uses its current protected
  token path and exact canonical inputs.
- Public identity scans use the literal names and roles from private signature
  records and block any match in notes, metadata, or assets.
- Worktree cleanup never touches ignored private book workspaces; backup and
  hash reconciliation precede any authorized cleanup.

## 9. Implementation boundaries

The implementation plan may modify the PLibrary repository only where current
read-only inspection proves that exact candidate pinning or EPUB-only refusal is
missing. That change must be the smallest tested extension to the existing
search/download pipeline.

Infinity Notes work uses existing `scripts/booklib/`,
`scripts/book-rewrite/`, BookOps, curation, release-wave, and verification
machinery. A concrete failure may justify a minimal tested repair; it does not
authorize a parallel toolchain or weaker validator.

Book content is authored directly in the canonical ignored
`examples/<book-id>/` workspace, not in a disposable worktree. Shared tracked
code and curation changes remain precisely staged and never include unrelated
dirty-worktree files.

## 10. Success criteria

I348 is complete only when all of the following are true:

1. The Notion issue, G1 architecture, G2 plan, implementation evidence, and
   completion artifact all use canonical identity I348 / `cl0348_`.
2. Both exact candidate records are owner-authorized before any source-byte
   read, and both acquired files are pinned English EPUBs.
3. Both source manifests reach `finalized` with exact deterministic bindings.
4. Both books pass whole-book mapping, appropriate gap acceptance, graph
   approval, canonical decoder authoring, score-2 semantic acceptance,
   deterministic rendering, and the full audit contract.
5. Public content contains original paraphrase by default, no unauthorized
   quotation or source image, no private identity or provenance, and faithful
   treatment of every argument-essential visual.
6. Each book has reviewed curation, a passing release ledger, a persisted
   remote-aware plan, an immutable target, exact parity, matching Pages
   deployment, complete live matrix, and a closed remote lock.
7. The first production release closes before the second begins.
8. Relevant tests and repository verification pass against the final tracked
   changes, and all private authoring artifacts have a hash-reconciled backup.
9. No unrelated pre-existing worktree change is staged, committed, overwritten,
   or represented as part of I348.

## 11. Approved next step

Amend `.ai/tasks/cl0348_two_book_epub_bookops_task_plan.md` as the GATE 2
artifact, prepare the exact private JGB gap-review request, and implement the
review projection through RED/GREEN tests. Owner implementation may remain
stacked while G1/G2 await JGB, but canonical decoder authoring cannot cross the
independent gap boundary until JGB personally approves the current hashes.
