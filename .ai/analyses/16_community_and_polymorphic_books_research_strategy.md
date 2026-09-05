<!-- ABOUTME: States honestly what is and is not execution-ready, then defines the next research round that derives a Walgit + BookOps target architecture. -->
<!-- ABOUTME: Scopes that architecture to two goals: Infinity Notes as a collaborative community project, and a pipeline flexible across book types. -->

# Community and polymorphic books: research strategy for the next architecture round

**Date**: 2026-09-05
**Author**: Claude + Remy
**Status**: Research plan; four owner decisions gate the start of two of the three tracks
**Predecessor**: `15_corpus_editorial_standards_strategy.md` (editorial standards; strategies S1–S18, decisions D1–D6)
**Corrections (2026-09-05, after the follow-on investigation)**: two claims below are superseded by `tasks/25_plan1_community_platform_task_strategy.md` §3.8 — §1.7 overstates ledger neutrality (the coverage and claim ledgers are argument-shaped down to their predicates), and §1.1 repeats a containment caveat that the production matrix retired on 2026-09-01. Decision DB's option 4 also under-counted the residual; the measured list is in doc 25 §3.3.
**References**: `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`, `.ai/analyses/13_walgit_migration_program_target_architecture.md`, `.ai/analyses/14_walgit_migration_gaps_remediation_strategy.md`, `.ai/knowledges/05_walgit_contributor_onboarding.md`, `.ai/knowledges/06_walgit_token_minting_runbook.md`, `.ai/knowledges/09_bookops_control_plane.md`, `.ai/knowledges/10_contributing_books_end_to_end.md`, `packages/bookops/src/evidence/gate-catalog.ts`, `packages/bookops/src/domain/contracts.ts`, `scripts/booklib/validate-ledgers.mjs`, `scripts/book-rewrite/gen-book.mjs`

---

## 0. Direct answer: what is execution-ready today

**Execution-ready now, blocked on nothing:** Wave 0 and most of Wave 1 from doc 15 — release
the existing 60-page delta (58 bylines, 52 Welcome covers), add the byline gate, render
reading paths as numbered lists, backfill `meta.language` for the packet-tier books that
lack it. These are release-and-renderer operations on a pipeline that already works.

**Not execution-ready:** everything else. Doc 15 produced *strategies* (S1–S18) and
*decisions* (D1–D6), not task-level actions with owners, gates, and acceptance evidence.
More importantly, it answered the question "how do we fix the presentation of the 146
books we have" — and you are asking a different question: **what should Walgit and BookOps
become so that a community can contribute many kinds of books?** Doc 15 does not attempt
that, and its recommendations would be premature inputs to it. Two examples of why:

- Doc 15 recommends adding `category` to `book-config.json` because only the generator
  needs it. That is correct for a single-owner pipeline and probably wrong for a community
  one, where a contributor must declare a book's type *before* any owner tooling runs.
- Doc 15 treats category as a set of extra headings layered on the concept/thread model.
  For a novel, the concept/thread model is not a base to extend — it is the thing that is
  wrong.

So this round's investigation deliberately went one layer down. What follows is what it
found, and the concrete research plan that turns it into a target architecture.

---

## 1. What this round found

### 1.1 The community axis: the lane exists, has been walked exactly once, and is closed

| Fact | Evidence |
| --- | --- |
| Exactly one contributor principal has ever existed: `rem-01`, **Remy himself** | `.infinity-notes/bookops/walgit-contributors/` contains one directory; dossier records `actual_identity: "Remy K"`, `same_person_as_i347_owner: true` |
| That proof ended in a durable refusal and the token was revoked | dossier `status: "proof-complete-revoked"`; `refusal-first.json` and `refusal-second.json` both `gate: owner-evidence-missing`, second recorded as `existing` (idempotent) |
| No outsider has ever been onboarded, by design | `cl0347` §8: "mint no outsider token… do not run an open contributor program" |
| Write tokens are still host-wide until the edge ACL passes its live hostile-path matrix | `cl0347` §8, described as "an incident-class limitation" |
| Contributor packets **cannot publish in v1** | `publish-from-walgit.mjs` refuses `owner-evidence-missing` at the owner-authority gate, before source binding; `release-denied` is the backstop |
| Contributor packets are assetless and may carry no human-review fields | `packet-contract.mjs:127,222,235` |
| Roles are defined but only one is operational | `cl0347` §"Roles": Steward, Independent reviewer, Contributor, Authoring agent, Reader |

**The refusal is not a bug.** `owner-evidence-missing` fires because binding a packet to a
source requires private owner evidence that a contributor structurally cannot supply. The
architecture is honest; it simply has no answer yet for "what evidence could a contributor
supply instead?"

### 1.2 The rights model has no vocabulary for the one case that would unblock community work

Across all 86 grant files, the recorded `basis` values are only:

| Basis | Grants |
| --- | --- |
| `documented_lawful_copy_user_or_organization_attestation` | 119 |
| `null` (pending) | 232 |
| one free-text string, for the EPUB figure authorization | 1 |

Every approval therefore asserts **lawful possession of a copy**, never **copyright status
of the work**. There is no `public_domain`, no `open_license`, no edition-versus-work
distinction. Yet the corpus already leans on exactly that case:

- **21 of 146 books were published before 1930** (20 of them in the regenerable packet
  tier): Plato, Aristotle, Augustine, Machiavelli ×2, Spinoza, Locke, Montesquieu,
  Rousseau ×2, Burke, Clausewitz, Tocqueville, Marx ×2, Mill, Nietzsche, Lenin, Weber,
  Sun Tzu.
- **18 of those 20 hold `quotation_publication` approval — 18 of only 28 such approvals in
  the entire corpus.** The rights-clear part of the corpus is overwhelmingly the classics.

One nuance must not be lost: the corpus works from **specific editions and translations**,
and a translation can be in copyright when the underlying work is not (`the-art-of-war` is
Thomas Cleary's translation, and it is one of the two pre-1930 books whose quotation grant
is still pending). Any public-domain lane must be defined on the edition, not the work.

### 1.3 Review capacity, not review rigour, is the community constraint

Two human signatures gate a release, and both are bound to hashes:

- **Decoder review** — a per-note rubric (5 concept dimensions, 6 thread dimensions in
  `decoder-review.mjs`) with every score bound to the exact section and rendered-note hash.
- **Welcome semantic-distinctness review** — bound to `paths_fingerprint`, and required to
  be **independent of the lead editor** (`make-welcome.mjs` rejects a reviewer whose
  identity matches `book-profile.json`'s editorial approver).

There is no identity model for a community reviewer, no way to prove independence between
two strangers, and no capacity model. D5 in the program architecture ("proportional
reviewer independence") was already superseded for I352 and I360 by the owner reviewing as
both — a workaround that does not generalise past one person.

### 1.4 The release rail serialises globally

The lock is a single key — `infinity-notes/releases/_private/active-release.lock.json`
(`runner.ts:204`, `worker-remote.ts:52`). One book releases at a time, corpus-wide. At the
measured 55 s per book that is comfortable for one owner; for N contributors it is a
queue, and an incident **holds the lock until a human resumes** (three incidents occurred
during the I369 batch). No per-book or per-contributor lock scope exists.

### 1.5 There is no way for a contributor to obtain the tooling, and no legal shell

| Fact | Evidence |
| --- | --- |
| The authoring pipeline is unpublished | `infinity-notes-skills` is `"private": true` at v0.1.7; its four skills *are* the pipeline |
| The scaffold points at a non-hosted path | `create-infinity-notes` generates `upload.sh`, which the README states is not the hosted route |
| **The repository is public and has no license** | `gh repo view darwinian-org/infinity-notes` → `visibility: PUBLIC`, `licenseInfo: null` |
| No community documents exist | no `LICENSE`, `CONTRIBUTING`, `CODE_OF_CONDUCT`, or `GOVERNANCE` at root |

A public repository with no license grants no reuse or contribution rights by default.
This is the cheapest and most blocking gap in the entire investigation.

### 1.6 The polymorphism axis: the coupling is concentrated, but it is not only in the pipeline

The concept/thread shape appears in **46 non-test files**. It concentrates heavily in the
authoring layer, but it is not confined there:

| Area | Files | Character of the coupling |
| --- | --- | --- |
| `scripts/booklib` | 18 | The bulk of it — `validate-ledgers.mjs` (128 references), `finalize-sections`, `collect-sections`, `normalize-sections`, `make-welcome`, `prepare-config`, `render-notes`, `independent-review` |
| `scripts/book-rewrite` | 6 | `gen-book.mjs` (127), `validate-sections.mjs` (97), `validate-notes.mjs` (79), `section-schema.json` |
| `packages/frontend` | 6 source components + pages | **A real reader-facing feature surface** — see below |
| `scripts/walgit-publish` | 6 | The packet contract and staging, which validate the packet's tree shape |
| `packages/bookops` | 3 | 5 references in total — genuinely thin |
| `packages/worker` | 1 source file | The `/api/books/:bookId/concepts` endpoint (`index.ts:293`) |
| `packages/note-processor` | 3 | The closed union `type?: 'concept' \| 'thread'` (`types.ts:5`) |
| `packages/release-ops` | 1 | A test helper only |

Three conclusions follow, and the third corrects an assumption worth stating plainly.

**Walgit itself is entirely shape-agnostic.** It stores and serves a git tree and has no
opinion about what a book contains. So is the release rail: `packages/release-ops` carries
the shape only in a test helper. Neither needs to change for book-type polymorphism.

**BookOps observes rather than defines.** `packages/bookops/src/evidence/gate-catalog.ts`
names eight `booklib:derive-milestone/*` predicates and the files that implement them, and
its header states outright that BookOps "observes, never redefines". Its record contracts
are a declarative field-spec DSL (`domain/contracts.ts`), not hard-coded types. Five
references across three files is the whole coupling. BookOps is already close to ready for
a type axis.

**But the reader-facing surface is more coupled than expected.** The frontend has built
real features on the concept/thread distinction — `concept-dictionary.tsx` (26 references)
and `concept-dictionary-helpers.ts`, a `thread-breadcrumb.tsx`, and shape-aware handling in
`notes.tsx`, `notes-browser.tsx`, `notes-browser-item.tsx`, `notes-fallback.tsx`, and
`book-notes-page.tsx`. A book type with different node kinds does not just need new
templates; it needs an answer for what the concept dictionary and the thread breadcrumb
become. Two further seams sit alongside it: the closed union in `note-processor` and the
dedicated `concepts` endpoint in the worker.

So the honest scope is: **the pipeline is where the work is, the control plane is nearly
free, Walgit and the rail are free — and the frontend is a real second front that a
templates-only change would avoid and a node-kind change would not.** That asymmetry is
exactly what decision DC turns on, and it is why B2 should answer DC with evidence rather
than assumption.

One structural advantage is worth naming: the single canonical heading contract that I359
established and guarded — `requiredHeadings(language, type)` at `validate-notes.mjs:19-97`
— is the natural place to introduce the type axis, because I359 already proved that one
definition can drive both validators without drifting.

### 1.7 What the ledgers do and do not assume

`ledger-schema.json` defines 18 shapes. They separate cleanly along the axis that matters:

- **Shape-specific:** `threadSkeleton`, and the concept/thread halves of `claimLedger` and
  `approvedWelcome`.
- **Shape-neutral:** `sourceUnitMap`, `coverageLedger`, `sourceBinding`, `visualInventory`,
  `reviewer`, `approval`, `reviewedArtifactHashes`, `reviewerSeparationException`.

The neutral half is the project's real invariant — *every source unit is accounted for, and
every published statement is bound to source evidence*. That invariant should survive any
book type. The shape-specific half is what varies. The one live counter-example proves the
point: `the-little-prince` is forced into 33 "concepts" (*Adult Literalism*, *Baobab
Problem*, *Ephemerality*) and 26 argumentative "threads", losing character, scene,
chronology, and voice, while its source coverage remains perfectly well modelled.

---

## 2. The two questions the next round must answer

**Q1 (Walgit).** What evidence, identity, and rights model lets a person who is not the
owner contribute a book that actually publishes — without the owner redoing the work, and
without the project asserting rights it does not hold?

**Q2 (BookOps).** What is the minimal type system over books that lets the pipeline
express a novel, a mathematical text, and a political treatise natively — while preserving
the source-coverage and evidence-binding invariants that make the corpus trustworthy?

Everything below serves one of those two questions, or the corpus debt that both inherit.

---

## 3. The research plan

Each item states its question, the method, the artifact it must produce, the decision it
unblocks, and its size. Sizes are indicative: **S** = one focused session, **M** = a few
sessions, **L** = its own issue with gates.

### Track A — Walgit: the community contribution architecture

| ID | Question | Method | Artifact | Unblocks | Size |
| --- | --- | --- | --- | --- | --- |
| **A1** | What evidence could a contributor supply in place of private owner evidence? | Trace `owner-authority` and `source-bind` in `publish-from-walgit.mjs` and enumerate every input; for each, ask whether a public-domain edition could satisfy it publicly (edition hash, public scan, library identifier) | Evidence-substitution table: input → owner form → contributor form → residual gap | DB, and the whole contributor lane | **M** |
| **A2** | What does the rights model need to express copyright status as distinct from possession? | Design a `basis` vocabulary and an edition-versus-work distinction; test it against the 21 pre-1930 books, especially the two whose quotation grant is still pending | Extended rights model + a defined public-domain lane, with the 21 books classified by *edition* | D1 (doc 15), DB | **M** |
| **A3** | Can the edge ACL and token scoping actually support outsiders now? | Re-run the documented hostile-path smoke matrix (`06_walgit_token_minting_runbook.md` §5) against current production; record which assertions pass | Live containment matrix result + a go/no-go on minting a real outsider token | Any outsider onboarding; closes the `cl0347` §8 caveat | **M** |
| **A4** | Does one global release lock survive N contributors? | Model queue behaviour at 55 s/book against plausible contribution rates; analyse whether per-book lock scope is safe given the pointer's single-writer invariant; review the three I369 incidents for lock-hold duration | Concurrency analysis + a recommendation on lock granularity | Release architecture for community scale | **S** |
| **A5** | How does a contributor obtain the tooling, legally and practically? | Decide the licence; determine what of `infinity-notes-skills` can be published and under what terms; define the contributor's supported install path | `LICENSE`, `CONTRIBUTING`, `GOVERNANCE`, and a tooling-distribution decision | DD; everything community-facing | **S** |

### Track B — BookOps: the book-type model

| ID | Question | Method | Artifact | Unblocks | Size |
| --- | --- | --- | --- | --- | --- |
| **B1** | What varies by book type and what is invariant? | For each of the 8 milestone predicates in `gate-catalog.ts` and each of the 18 ledger `$defs`, classify as invariant, parameterised, or type-specific | The variance table — the spine of the target architecture | Q2 entirely | **M** |
| **B2** | Does the node model itself need to vary, or only the page templates? | Run the probe-book method in §4; attempt to express each probe under (a) extra headings only, (b) new node kinds | A finding: templates-only, or node-kind polymorphism | DC | **L** |
| **B3** | Where does book type get declared, and by whom? | Trace the earliest point each consumer needs it: `prepare-config`, `gen-book`, `validate-notes`, the decoder rubric, the worker, the frontend | Type-declaration placement decision, superseding doc 15's D2 for the community case | D2 (doc 15), DC | **S** |
| **B4** | How do rubric dimensions and reviewer independence generalise? | Extend `DIMENSIONS` per type; design a reviewer identity model that can prove independence between non-owner parties | Rubric extension + reviewer identity model | Community review capacity | **M** |
| **B5** | What is the migration story for the ~50% of pages that already do not match the canonical shape? | Cluster the 65 concept and 113 thread heading signatures; determine which are legacy noise and which are unrecognised type signal | Drift disposition: retire, map to a type, or grandfather | D3 (doc 15) | **M** |
| **B6** | What do the reader-facing features become under a second node model? | Trace `concept-dictionary.tsx`, `thread-breadcrumb.tsx`, the `notes-browser*` components, the closed union in `note-processor/types.ts`, and the `concepts` endpoint; determine which generalise and which are concept/thread-specific by nature | Reader-surface impact assessment — the cost side of DC | DC | **M** |

### Track C — The debt both systems inherit

| ID | Question | Method | Artifact | Unblocks | Size |
| --- | --- | --- | --- | --- | --- |
| **C1** | What does recovering a preservation-tier book actually cost? | Take two of the 60 through a full workspace rebuild end to end and measure; one with a matched EPUB, one without | Per-book recovery cost + a prioritised recovery order | D5 (doc 15), I351 | **M** |
| **C2** | Is the corpus's type assignment stable enough to build on? | Review the first-pass assignment in `category-firstpass.json` against the type model from B1/B2 | Confirmed type vocabulary and per-book assignment | D2, D3, D6 (doc 15) | **S** |

---

## 4. The probe-book method (how B1 and B2 get real answers)

Designing a type system in the abstract will produce a plausible model that breaks on
contact. Instead, take four books that stress the current model in different directions and
try to express each one. What breaks is the finding.

| Probe | Book | Why this one | What it should expose |
| --- | --- | --- | --- |
| **P1 — narrative** | `the-little-prince` | Already live, already forced into 33 concepts + 26 threads, so the wrong answer is on record as a control | Whether node kinds must vary (character, scene, chronology, voice) or headings suffice |
| **P2 — mathematical** | `trades-quotes-and-prices` | 116 math spans and all 16 published figures; the corpus has only 2 display-math blocks in total | Whether formal statement, derivation, and figure placement need first-class slots |
| **P3 — political theory** | `a-theory-of-justice` | 88 concepts, 28 threads, dense `boundaries[]`; the type you named first | Whether rival-thinker comparison is expressible via existing `boundaries[]` and `link_roles[]`, or needs cross-book reference |
| **P4 — contributor lane** | `on-liberty` or `the-social-contract` | Pre-1930, packet tier, `quotation_publication` already approved | Whether a public-domain edition can clear `owner-evidence-missing` with public evidence alone |

P4 is the highest-value probe in the plan. It is the only one that can convert
"contributor packets cannot publish in v1" from a standing limitation into a measured,
specific list of what is missing — and it can be run entirely with owner credentials as a
dry run, without minting any outsider token.

---

## 5. Sequencing

**Now, independent of every decision below:** doc 15's Wave 0 and Wave 1, plus **A5**
(licence and community documents) and **A4** (lock analysis, pure desk work). A5 in
particular should not wait — a public repository with no licence is a live gap.

**First research block, after DA and DD:** A1, A2, A3 in Track A; B1 and B3 in Track B.
These are parallel and independent.

**Second block:** B2 via the probe method, informed by B1; A-track findings converge into
the contributor-lane design. C1 and C2 run alongside.

**Then:** write the two target-architecture documents (§6), take them through G1, and only
then plan implementation.

Doc 15's Wave 2 (linked overviews across 86 books) is deliberately *not* sequenced against
this research. It needs no fresh human review, changes no architecture, and can proceed in
parallel as editorial work whenever there is capacity for it.

---

## 6. What the research must produce

Two documents, both at the same layer as `13_walgit_migration_program_target_architecture.md`:

**Walgit community contribution — target architecture.** The principal and identity model;
the evidence-substitution table from A1; the extended rights model and public-domain lane
from A2; the token and edge ACL disposition from A3; lock granularity from A4; the
governance and distribution shell from A5; and an explicit statement of what remains
owner-only and why.

**BookOps book-type model — target architecture.** The variance table from B1; the node
model decision from B2; type declaration and propagation from B3; per-type rubric and
reviewer independence from B4; the drift disposition from B5; and — stated as sharply as
the invariants themselves — what does *not* vary by type, so the corpus keeps one standard
of source coverage and evidence binding regardless of what kind of book it holds.

Each should carry its own success criteria and be reviewable as a G1 on its own.

---

## 7. Decisions needed before the research starts

### DA — What does "collaborative community project" mean operationally?

**Situation.** The architecture defines five roles, but only Steward is operational. One
contributor principal has ever existed and it was Remy. `cl0347` §8 explicitly forbids
running an open contributor program until the edge ACL is proven.

**Complication.** The three plausible readings imply materially different architectures.
Invited stewards need identity and review capacity but little else. An open contributor
program needs abuse resistance, rate limiting, an untrusted-input threat model, and a
review pipeline that scales past one person. A read-and-fork community needs a licence and
publication but almost no Walgit change at all.

**Question.** Which is the target: invited stewards, open contribution, or an open corpus
with closed contribution?

**Answers.**
- *Invited stewards.* Pro: reachable from where the system is; review independence works
  between a handful of known people; A3's containment matrix is sufficient. Con: not
  really a community project, and it does not test the model against strangers.
- *Open contribution.* Pro: the stated goal, and the only path that makes the corpus grow
  faster than one owner can author. Con: needs everything in Track A plus an abuse model
  the current design has not attempted; review capacity becomes the binding constraint
  almost immediately.
- *Open corpus, closed contribution.* Pro: cheapest by far — licence plus publication, no
  Walgit change; readers and forkers benefit immediately. Con: the contribution lane stays
  closed, and the `rem-01` refusal remains the end of the story.

**Recommendation.** Invited stewards as the near target, with Track A designed so that
opening it later is a policy change rather than a redesign. This is the reading that makes
P4 worth running and does not require solving abuse resistance first.

### DB — Is the public-domain lane the community entry point?

**Situation.** `owner-evidence-missing` blocks contributor publication because source
binding needs private owner evidence. 21 corpus books are pre-1930 and 18 of them already
hold quotation approval.

**Complication.** For a public-domain *edition*, the private evidence may be unnecessary in
principle — the text is public. But the rights model has no vocabulary to say so, and
translations complicate the classification, as `the-art-of-war` shows.

**Question.** Do we build a public-domain contribution lane as the first path that actually
publishes a contributor packet?

**Answers.**
- *Yes, as the first lane.* Pro: removes the hardest blocker by sidestepping it rather than
  weakening it; the classics are where the corpus is already rights-clear; P4 can prove it
  as a dry run with no new token. Con: needs the A2 vocabulary work and per-edition
  classification, and it narrows what a contributor may first bring.
- *No — solve general contributor evidence first.* Pro: one model for all books. Con: it is
  the hardest version of the problem, and there is no evidence anyone can currently pass it.
- *Neither; keep contribution owner-mediated.* Pro: no new architecture. Con: contradicts DA
  under any reading but the third.

**Recommendation.** Yes. It is the only route this investigation found that converts the
standing refusal into something a non-owner could actually clear.

### DC — Is book type a variation of the current model, or a second model?

**Situation.** The concept/thread shape is referenced in 46 non-test files. Most of it is
in the authoring pipeline, BookOps and the release rail are nearly free of it, and Walgit
is entirely free of it — but the frontend has built a concept dictionary and a thread
breadcrumb on the distinction. `the-little-prince` demonstrates a real mismatch.

**Complication.** Extending the current model is far cheaper but may not reach narrative
works at all. A second model doubles the surface that every validator, rubric, and renderer
must cover — and, per §1.6, it is the only option that also opens a front in the frontend,
because new node kinds require an answer for the concept dictionary and the thread
breadcrumb.

**Question.** Do types parameterise the existing node model, or introduce new node kinds?

**Answers.**
- *Parameterise only.* Pro: bounded; the heading contract and rubric already have the right
  shape for it; ships within the existing gates. Con: probably cannot express a novel
  honestly, which was the original motivation.
- *New node kinds behind a shared invariant.* Pro: expresses narrative properly while
  keeping source coverage and evidence binding universal. Con: substantially larger, and
  it needs the invariant boundary drawn correctly first.
- *Decide from evidence.* Pro: B2's probe method answers it with a real artifact rather
  than a prediction. Con: defers the decision by one research block.

**Recommendation.** Decide from evidence — run P1 both ways. This is precisely the
question the probe method exists to answer, and guessing it wrong is expensive in either
direction.

### DD — Repository licence

**Situation.** `darwinian-org/infinity-notes` is public with `licenseInfo: null`, and there
is no `LICENSE`, `CONTRIBUTING`, `CODE_OF_CONDUCT`, or `GOVERNANCE`.

**Complication.** Without a licence, default copyright applies: no one may reuse or
contribute under clear terms, and a contributor's own submission has no defined disposition.
This blocks every reading of DA, including the cheapest one.

**Question.** What licence, and what contribution terms?

**Answers.**
- *Permissive code licence plus a separate content statement.* Pro: standard, well
  understood, and correctly separates the pipeline from the corpus — which matters here,
  since the corpus derives from third-party sources under owner-held grants. Con: two
  documents and a boundary to define.
- *Single licence covering both.* Pro: simpler. Con: wrong — the notes are derivative of
  sources the project does not own, and a code licence cannot speak for them.
- *Keep unlicensed and make the repository private.* Pro: consistent with the current
  operational posture. Con: abandons the community goal outright.

**Recommendation.** Permissive licence for code and tooling, plus an explicit content and
rights statement for the corpus that mirrors the existing grant scopes and the preservation
tier's `non_claim`. Do this first; it is small and it blocks everything else.

---

## 8. Effort summary

| Track | Items | Aggregate | Gated on |
| --- | --- | --- | --- |
| A — Walgit community | A1 M, A2 M, A3 M, A4 S, A5 S | I349 Phase 1 (consolidated 2026-09-05) | DA, DB, DD |
| B — BookOps book types | B1 M, B2 L, B3 S, B4 M, B5 M, B6 M | I349 Phase 2, probe method at its centre | DC (or DC decided by B2) |
| C — inherited debt | C1 M, C2 S | I349 Phase 0; feeds I351 and doc 15's D5 | D5 |
A5 and A4 are unblocked today. Everything else in Track A waits on DA and DB; Track B can
begin at B1 and B3 immediately, since the variance table and the type-declaration trace are
useful under every answer to DC.

---

## 9. What this plan deliberately does not do

- It does not implement doc 15's S6 (linked overviews across 86 books). That is editorial
  work, needs no architecture, and should not be sequenced behind research.
- It does not design the narrative model (doc 15's D6). P1 investigates whether one is
  needed and what shape it would take; designing it is downstream.
- It does not reopen the preservation tier's disposition. C1 measures the cost so D5 can be
  decided with a number instead of an estimate.
- It does not assume the community goal. DA is the first decision for a reason: three of
  the five Track A items have materially different scope depending on the answer.
