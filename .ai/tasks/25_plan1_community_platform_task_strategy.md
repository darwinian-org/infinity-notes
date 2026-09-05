<!-- ABOUTME: Execution-ready task strategy for deriving the Walgit and BookOps target architectures that make Infinity Notes a collaborative, book-type-flexible community platform. -->
<!-- ABOUTME: Grounds every task in the 2026-09-05 investigation, including a live gate experiment against a public-domain packet; the two architecture documents are its deliverables. -->

# Task 25: Community platform — task strategy (plan 1)

**Status**: Planning
**Created**: 2026-09-05
**Updated**: 2026-09-05 (amended the same day from `analyses/cl0349_community_platform_gaps_remediation_strategy.md` §6: tasks T0.0, T0.5, T0.6, T1.11–T1.15 added; T1.2 now depends on T0.2 and T0.6; issue assigned: I349)
**Assigned**: Remy (owner); execution by the operator-agent fleet under BookOps
**Priority**: High
**Estimated Effort**: One issue, **I349**, carrying the whole programme: G1 = PRD + target architecture (one document, Walgit and BookOps parts), G2 = plan document, G3 = implementation in phases (decided 2026-09-05: the five proposed rows are consolidated into I349)
**Dependencies**: Decisions DA, DB, DC, DD ratified 2026-09-05 (see §0); doc 15 Wave 0/1 is independent and not a dependency
**References**: [analyses/15_corpus_editorial_standards_strategy.md, analyses/16_community_and_polymorphic_books_research_strategy.md, analyses/cl0347_walgit_contributor_ingest_target_architecture.md, analyses/13_walgit_migration_program_target_architecture.md, analyses/00_walgit_program_index.md, knowledges/05_walgit_contributor_onboarding.md, knowledges/06_walgit_token_minting_runbook.md, knowledges/09_bookops_control_plane.md, knowledges/10_contributing_books_end_to_end.md, rules/01_git.md, rules/06_task_planning.md, rules/07_sdk_export_governance.md, scripts/walgit-publish/publish-from-walgit.mjs, scripts/walgit-publish/packet-contract.mjs, scripts/walgit-publish/bookops-events.mjs, scripts/walgit-publish/source-cache.mjs, scripts/walgit-publish/owner-rights.mjs, scripts/walgit-publish/rights-grants.schema.json, scripts/walgit-publish/stage-packet.mjs, scripts/walgit-publish/reconcile-packet.mjs, scripts/booklib/validate-ledgers.mjs, scripts/booklib/derive-milestone.mjs, scripts/booklib/ledger-schema.json, scripts/booklib/schema-runtime.mjs, scripts/booklib/source-fingerprint.mjs, scripts/booklib/build-source.mjs, scripts/book-rewrite/validate-notes.mjs, scripts/book-rewrite/gen-book.mjs, scripts/book-rewrite/section-schema.json, packages/bookops/src/evidence/gate-catalog.ts, packages/bookops/src/domain/contracts.ts, packages/bookops/src/migrations/adopt.ts, packages/bookops/src/views/handoff.ts, packages/release-ops/src/runner.ts, packages/release-ops/src/client.ts, packages/worker/src/index.ts, packages/note-processor/src/types.ts, packages/frontend/src/components/concept-dictionary.tsx, /Users/pureicis/dev/walgit/deploy/railway-edge/server.mjs, /Users/pureicis/dev/walgit/tests/railway_edge.py]

---

## 0. Reading guide

This document is the plan-1 iteration required by `rules/06_task_planning.md`: the target
state and success criteria, the complete evidence base, at least two solutions for every
design point, and the phased tasks with scaffolding. Its deliverable is **one target-architecture document in two parts** — Walgit and BookOps — reviewed as I349's G1. Implementation is planned as I349's G2 and executed as G3 phases.

**Terminology.** *Author* means the author of the book (`meta.authors`; Yuval Noah Harari
for *Nexus*). Writing the notes is *authoring* in the repository's vocabulary; this plan
says *note writer* or *contributor* for that.

The four decisions from doc 16 §7 were ratified on 2026-09-05 and are treated as fixed:

| Decision | Ratified answer |
| --- | --- |
| **DA** — what "community" means | Invited stewards as the near target; Track A designed so opening later is a policy change, not a redesign |
| **DB** — public-domain lane | Yes: PD lane as the first path that publishes a non-owner packet, **plus** a contributor staging record; P4 dry run first |
| **DC** — templates or node kinds | Decide from evidence: run the narrative probe both ways |
| **DD** — licence | Apache-2.0 for code and tooling, plus a content and rights statement for the corpus; done first |

Everything below assumes them. Where the investigation changed what a decision implies,
§3 says so explicitly.

---

## 1. Objective and target end state

### Objective

Produce two handoff-grade target-architecture documents, grounded in measured evidence,
such that Infinity Notes can be maintained as a collaborative community project whose
pipeline expresses more than one kind of book — and such that each document's G1 review
can proceed without further investigation.

### Target end state

**Walgit.** A named, invited steward can push a packet for a public-domain edition to
`books/<slug>.git` through the edge, and that packet reaches production through the
publish job and the release runner without the owner re-authoring it. Provenance of the
published bytes is bound to the steward's principal and the exact Walgit SHA. The rights
model records copyright status distinct from possession. The edge admits more than one
principal. The release rail's global critical section is the pointer write, not the whole
release. The repository is licensed, and a contributor can obtain the tooling.

**BookOps.** Every book declares a type at the earliest gate that needs it. The milestone
ladder, ledger schemas, section schemas, renderer, heading contract, and decoder rubric are
keyed by that type where they vary and shared where they do not. The invariants that make
the corpus trustworthy — every source unit accounted for, every published statement bound
to source evidence, every release signed by named humans — are stated as invariants and
hold for every type. `the-little-prince` is expressed honestly, or the reason it cannot yet
be is written down as a bounded follow-up.

**Shared.** The 60 preservation-tier books have a measured per-book recovery cost, and the
source library they depend on is materialised, not merely referenced.

---

## 2. Success criteria

For this task (the strategy and the two architecture documents):

- [ ] The target-architecture document exists — `analyses/cl0349_community_platform_target_architecture.md`, one document in a Walgit part and a BookOps part — with its own success criteria, carrying every evidence item in §3 and in `analyses/cl0349_community_platform_gaps_remediation_strategy.md` that bears on it, cited to the file and line or the artifact it came from
- [ ] Every design point in §4 is resolved in the documents with the chosen option and the rejected options' trade-offs recorded
- [ ] Every task in §6 has an owner, a method, a test-first target, acceptance evidence, and the files it touches
- [ ] The P4-b reproducibility experiment has run and its result is recorded (pass or fail changes the Walgit document's seeding design)
- [ ] The narrative probe (P1) has been expressed both ways and the DC outcome is recorded in the BookOps document
- [ ] The two corrections to doc 16 (§3.5) are folded into the documents so no reader inherits them
- [ ] The programme entry in `analyses/00_walgit_program_index.md` names I349 as the successor programme and maps its documents

For the programme these documents start (verified at the implementation issues' G3s, not here):

- [ ] A steward's PD packet publishes end to end with a contributor-class provenance record in the release chain
- [ ] `on-liberty` (or the chosen probe) carries `copyright_status: public_domain_edition` and no redistribution prohibition
- [ ] The edge serves at least two contributor principals with per-principal rotation and revocation, and the 27-case pytest matrix plus the live matrix pass
- [ ] A release's pointer critical section is measured at under two seconds while target-verification runs concurrently for a second book
- [ ] A book of a second type passes `derive-milestone --release` with type-specific ledgers and a type-specific rubric
- [ ] `LICENSE`, `CONTRIBUTING`, `GOVERNANCE`, and the corpus rights statement are committed and the packages' `license` fields agree

---

## 3. Investigation results — the evidence base

Every number below was measured on 2026-09-05 against the live pointer `c180fada2788…`,
the working tree at `d35e7bd`, the Walgit overlay `codex/i347-walgit-edge` at `20474c8`,
and the owner-only runtime under `.infinity-notes/bookops/`. Test suites were green at the
time: booklib 342, walgit-publish 191, book-rewrite 211, zero failures.

### 3.1 Walgit as it stands

**Deployment.** Walgit runs as one Railway service (deployment `78d258db…`, image
`sha256:9315fccf…`) on the overlay branch `codex/i347-walgit-edge` at `20474c8`, 13 commits
ahead of upstream `main`, working tree clean. Its store is `carto-captures` under prefix
`walgit/` with a 500 MB volume (40 MB used). Its former direct domain
`walgit-production.up.railway.app` returns 404 (verified 2026-09-01); `public_domains: []`.
The only public ingress is the edge at `walgit-edge-production.up.railway.app`.

**Edge.** `~/dev/walgit/deploy/railway-edge/server.mjs`, 327 lines. `loadConfig()` reads
**exactly one** contributor: `WALGIT_EDGE_CONTRIBUTOR_PRINCIPAL`, `_SLUG`, `_ACTIVE_TOKEN`,
optional `_NEXT_TOKEN`, plus `WALGIT_EDGE_OWNER_TOKEN` and `WALGIT_EDGE_HOP_TOKEN`.
`authenticate()` returns `owner` or the single contributor; `contributorTargets()` is that
one slug's four smart-HTTP endpoints. Bodies are spooled to disk up to 100 MiB with at most
four in flight (configurable 1–16). Test harness: `~/dev/walgit/tests/railway_edge.py`
(27 pytest cases, including hostile paths, spoofed forwarding, spool bounds, and
entrypoint fail-closed) and `live-smoke.sh` (145 lines).

**Principals.** `me` (admin) and `edge-hop` (write, non-admin, the sole trusted
forwarder). Per-repository `policy.json` v1 protects `main` from force-push and delete
(bypass `me`), restricts `main` create/update to `[me, <principal>]`, and reserves every
other ref.

**Containment is proven, not pending.** Staging matrix 10/10 (2026-09-01T03:11Z).
Production refresh at `20474c8` (2026-09-01T09:44Z): owner 200, active and next
contributor 200, revoked 401, direct host 404, credential-log matches 0, historical
hostile-path matrix passed, request-buffered large packet passed. The `rem-01` proof
(2026-09-01T10:44Z) adds 18 assertions: cross-slug 403, spoofed principal 403, policy
mutation 403, repository delete 403, encoded path 403, extra query 403, unknown token 401,
non-main and force push refused, active/next rotation, retired tokens 401, owner intact
after revocation. **`cl0347` §8's statement that write tokens are host-wide until the
matrix passes is stale.** The reason no outsider has been minted is policy (DA), and the
edge's single-principal configuration.

**Repositories.** `books/<slug>.git` × 86, `preserved/<slug>.git` × 60.

**The one contributor ever.** `rem-01` — Remy, `same_person_as_i347_owner: true`,
`proof-complete-revoked`. The packet was **eight files**: `meta.json`, `notes/Welcome.md`,
`notes/About.md`, one concept note, `book-build/source-manifest.json`,
`source-unit-map.json`, `coverage-ledger.json`, `rights/grants.json`. No claim ledger, no
sections. It refused at `owner-evidence-missing`, twice, idempotently.

### 3.2 The packet contract and where it is (and is not) enforced

`packet-contract.mjs` `validatePacketTree` admits root entries `.git`, `assets`,
`book-build`, `image-manifest.json`, `meta.json`, `notes`, `rights`; fifteen `book-build`
artifacts; forbids `book-build/source-private`, `notes/source`, `.env*`, `wrangler.toml`,
and any `.epub/.pdf/.mobi/.azw*/.doc*`. `meta.json` may carry **only** `id`, `title`,
`authors`, `description` — in both modes. The source manifest must be schema 2, finalized,
without `source_root`, with every candidate declaring all four scopes. `rights/grants.json`
must be a valid mirror with `private_processing` per candidate. Contributor mode adds:
assetless, no `handoff.json`, and no string `accepted|approved|passed` under any key path
containing `review|approval|acceptance` in `book-build/*.json` (except `quote-review.json`
and `source-manifest.json`).

**Enforcement.** `validatePacketTree` is called by the publish job, by `stage-packet.mjs`
(operator staging), and by `contributor-proof.mjs`. **The rail does not call it**:
`batch-release.mjs` → `release-adapter.mjs` → runner consumes a dossier directly.
`stage-packet.mjs:420` strips `meta.json` to the four fields on the way in, and
`reconcile-packet.mjs` (`reconcileMeta`, D-A rule "production wins for meta.json") wrote
production's `meta.json` — with `language` and `coverImage` — back into the packets it
reconciled. **The 85 reconciled packets in Walgit therefore fail the contract they were
staged under**, and re-publishing any of them through the publish job would refuse at
`packet-lint`. This is a governance debt, not a live defect; it is carved out in §5.

### 3.3 The publish job, decomposed, and the live experiment against it

Gates run in order: `fetch-inspect` → `packet-lint` → `owner-authority` → `source-bind` →
`quote-audit` → `ledger-validation` → `milestone-derivation`, then `reconcileHandoff`,
`assertNoActiveBlockers`, and `releaseSeam` (a dossier in `awaiting-production-approval`).
Contributor mode is refused by **one explicit line** (`publish-from-walgit.mjs:231`)
immediately after `owner-authority` returns `contributor-authority-refused`, before any
substantive check.

The substantive owner dependencies, from the code:

| # | Dependency | Where | What it needs |
| --- | --- | --- | --- |
| 1 | Grants mirror | `assertOperatorPacketOwnerEvidence` | `rights/grants.json` canonically equal to `.infinity-notes/bookops/rights-grants/<slug>.json` |
| 2 | Grant binding | same | every approved packet grant bound field-for-field to the owner record |
| 3 | **Staging provenance** | same | event `walgit-operator-packet-staged` with `principal: "me"` and matching `packet_sha256` |
| 4 | **Source bytes** | `bindSourcePrivate` | cache `<cacheRoot>/<corpus_sha256>`; on miss, seed only from an operator workspace's `source-private` |
| 5 | Quote evidence | `runOwnerQuoteAudit` | contributor mode: none required; audit runs against the bound source |
| 6 | Human signatures | `validateLedgers`/`deriveMilestone` `release: true` | six signature classes (§3.7) |
| 7 | Handoff | `assertOperatorAuthority` | coordinator-generated `handoff.json` v2 bound to BookOps observations, acceptance events, and the eight-file `artifact_fingerprint` |

**The experiment (P4-a).** A contributor-shaped copy of `on-liberty` was built in a temp
root — only contract-allowed entries, `meta.json` reduced to four fields, `rights/grants.json`
copied from the owner registry, `handoff.json` and `source-private` omitted, and every
approved human field reset to `pending` using the contract's own detector inverted (**104
fields across 6 files**: `claim-ledger` 39, `validation-report` 41, `thread-skeleton` 19,
`book-profile` 3, `book-config` 1, `coverage-ledger` 1). Each gate was then run directly
with temp runtime, rights, and cache roots. Results:

| Gate | Outcome | Exact message |
| --- | --- | --- |
| packet-lint (contributor) | **PASS** | — |
| owner-authority | FAIL on **one** condition | `operator packet has no matching me staging event` (mirror and bindings validated) |
| source-bind, cold cache, no operator workspace | FAIL | `source cache miss; a trusted operator workspace is required to seed private bytes` |
| source-bind, cache seeded from the owner workspace | **PASS** | `corpusSha256 06ecdb48…`, 15 files — binding is indifferent to who wrote the packet once the bytes are present |
| quote-audit (contributor mode) | **PASS** | 0 quotes, 0 waivers |
| ledgers + milestone, draft | stops at `graph-approved` (milestone `gap-accepted`) | — |
| ledgers + milestone, release | 191 errors, first blocker `graph-approved` | — |
| control: owner workspace, release | `release-eligible`, no blocker | — |

Two conclusions and one defect follow.

**The residual for a public-domain lane is exactly two things**: a provenance record for
the bytes (dependency 3) and a way to put the source bytes in the cache without an operator
workspace (dependency 4). Rights, lint, and the quote audit are already satisfiable.

**Everything from `graph-approved` upward is owner-side work by construction**: six
signature classes and a coordinator projection. Under DA this is correct — stewards sign on
the owner machine after adoption — and it is why the lane's shape is *adoption*, not
*trust*.

**Defect — the contributor contract and the claim ledger are mutually exclusive.** The
detector treats `editorial_form_review.disposition: "accepted"` as an approved human field
(the key contains `review`; the value is `accepted`). The ledger schema requires that field
to be one of `accepted | merged | rejected | deferred`, and `stageGapAccepted` requires the
editorial form disposition to match the claim disposition. `on-liberty`'s 19 claims are all
`accepted`. So no contributor can carry a claim ledger with an accepted claim, which is
precisely why the real `rem-01` packet stopped at eight files. The detector is conflating
an editorial classification with a reviewer's authority. Resolved in §4 D-3.

### 3.4 The rights model and the public-domain evidence

Four scopes, `basis` free text; the only bases on record are
`documented_lawful_copy_user_or_organization_attestation` (119 grants), `null` (232), and
one free-text string. Per book across the 86 with a grants file: `private_processing` 86
approved; `quotation_publication` 28; `source_visual_publication` 4;
`derived_diagram_publication` 0.

`on-liberty`'s source is the Standard Ebooks 2017 edition. Its own `source-private` tree
contains `14-15-uncopyright.md`, which states the writing is "believed to be in the U.S.
public domain" and that the edition is released under the **CC0 1.0 Universal Public
Domain Dedication**. Against that, the source manifest records
`constraints.redistribution: false`, the grant constraint reads "Redistribution of the
source itself remains prohibited", and `book-profile.visual_obligations` says to keep
visuals private "regardless of the edition's own public-domain statements (units 012/015)".
The authors saw the licence and the model gave them nowhere to record it.

Sizing: 21 books published before 1930, 20 in the packet tier; 18 hold quotation approval
(18 of the corpus's 28); **17 of the 20 are paraphrase-first with zero published quotes**,
so the quote audit is trivially satisfied for them. `the-art-of-war` (Cleary translation)
and `on-war` have no quote review; `discourse-on-the-origin-of-inequality` carries 91
quotes.

### 3.5 Source binding, reproducibility, and the library that is not local

The owner's `source-private` for `on-liberty` verifies against its manifest (15 files,
corpus `06ecdb48…`). But the chain that produces `corpus_sha256` has **two** tools:
plibrary ingest (`ebooklib 0.18` / PyMuPDF, output under
`~/dev/plibrary/books/<slug>/content/chapters/`) and then `build-source.mjs`, which
re-normalises and renames into `NN-MM-<slug>.md` units. **Zero of the 15 manifest files
are byte-identical to plibrary's output.** Reproducing `corpus_sha256` from a public EPUB
therefore requires both steps to be deterministic and version-pinned. That is P4-b, and it
gates the seeding design.

The iCloud library the reproduction would start from is not on disk: of 634 files in
`epub_books`, **632 are dataless** (3,968 MB logical, 5 MB resident);
`mill-on-liberty.epub` has 0 allocated bytes and hashes to the empty-input digest.
`brctl` is available to materialise files. This also bears directly on I351's re-scope,
which counted 54 matches in that library.

### 3.6 The release rail: where the time goes

Runner phases: `plan` → `target-verification` → `activation` → `pages-verification` →
`live-verification` → `closure`. The lock is acquired at `begin`, before any upload, and is
bound to `pointer_before_sha256`/`_etag`. The Worker lock is an R2 conditional put
(`etagDoesNotMatch: '*'` to create, `etagMatches` to restore); `activate` writes the pointer
with `onlyIf: {etagMatches: lock.pointer_before_etag}` and returns 409 if the pointer moved.
Uploads go to a release-specific prefix and cannot collide.

Measured from twelve I369 releases' six records (median seconds between consecutive
records): target-verification **22.0**, activation **0.8**, pages-verification 0.4,
live-verification **9.9**, closure 0.4. Batch median 55 s per book. **The pointer-critical
section is under one second of a ~55-second release.** Live-verification runs after
activation and reads per-book routing, so it is safe under a concurrent activation of a
different book.

### 3.7 BookOps as it stands

**Records and events.** Fifteen closed record contracts in a declarative field-spec DSL
(`registry/book/local`, `registry/external`, `batch`, `event`, `observation/gate`,
`acceptance/gate`, `attempt`, `epoch/allocation`, `epoch/head`, `lease`, `blocker`,
`checkpoint`, `handoff`, `migration`, `view`). Six event payload types plus
`walgit-gate-refused`. Registry on disk: 122 local, 1 synthetic external. **There is no
registry kind for a Walgit-sourced book**; the migration inventory is the de facto one.
`handoff.json` is a coordinator projection that requires a book lease and refuses
author-authored copies — a contributor can never produce one. `adoptBaseline` (`migrate
adopt`) takes a local `workspaceRoot` and runs the ladder; that is the bridge a contributor
packet must cross.

**The ladder and its shape.** From `gate-catalog.ts` (predicate, invalidation inputs):

| Gate | Invalidates on | Shape |
| --- | --- | --- |
| mapped | source-manifest, source-unit-map | **neutral** — identity, classification, heading, synopsis, role, visual refs, relationships |
| gap-accepted | coverage-ledger, concept-inventory | **argument-shaped** — per unit `concepts, claim_ids, reasoning, qualifications, objections, examples, evidence`; claims need ≥2 `reasoning_steps`, `distinction_from_neighbors`; **rejects "topic/chapter-shaped placeholder" claims** |
| graph-approved | claim-ledger, thread-skeleton, book-profile | argument-shaped; reviewer independence enforced |
| sections-authored | sections, chapters | `section-schema`: concept 10 required fields, thread 12 |
| rendered | notes | `gen-book` fixed templates; `validate-notes` `LANGUAGE_RULES` en/ko |
| decoder-accepted | validation-report, notes | `DIMENSIONS` concept 5 / thread 6; `human_decoder_review` |
| private-authoring-complete | visual-inventory, book-config, image-manifest, meta | welcome ≥7 approved paths with independent distinctness review |
| release-eligible | quote-review, meta | closure: passed audit, approved public-quote policy, identity match, decoder realization; graph and authoring re-proven strict |

Draft derivation stops at `private-authoring-complete`; release re-proves graph-approved and
authoring-complete under `release: true` and adds closure.

**Six human-signature classes** gate release: coverage units `independently_reviewed` plus
`aggregate_review`; per-claim `independent_review_outcome` plus the claim ledger's
`semantic_distinctness_review`; `book-profile` `editorial_approval` and
`independent_approval` (different identities) plus `thread_exception.independent_approval`;
Welcome `semantic_distinctness_review` (independent of the lead editor); decoder acceptance
(`human_decoder_review`, named reviewer); and the quote review's `public_quote_policy`.
`reviewer_separation_exception` is a per-book, per-hash escape hatch bound to eight
artifact hashes. Measured workload: 30 workspaces scored, 2,479 notes, mean 83 per book,
roughly 450 dimension judgments per book with written rationale.

**The declaration home that already exists.** `book-profile.json` carries per-book
editorial parameters — `source_scale.classification` (free text), `thread_planning_band`
or `thread_exception`, `welcome_path_minimum`, `visual_obligations[]`,
`formal_content_obligations[]`, `primary_shelf_proposal` — and is doubly reviewed and
hash-bound. It lands at `graph-approved`, **after** `gap-accepted` has already demanded a
concept inventory. Its `primary_shelf_proposal.shelf_id` is free text: 37 distinct values
across profiles, of which 4 match a cluster id. Free-text declarations drift; a type field
must be a closed enum validated by `schema-runtime.mjs`, which is a generic closed-subset
JSON Schema executor and the natural host for type-specific ledger schemas.

**Coupling, corrected.** The concept/thread shape appears in 46 non-test files: booklib 18,
walgit-publish 6, book-rewrite 6, frontend 6 source components plus pages, note-processor
3, bookops 3 (five references), worker 2, release-ops 1 (a test helper). Walgit and the
rail are shape-free. The frontend degrades rather than breaks: the concept dictionary
returns null with no concepts, the thread breadcrumb returns null off a thread, chat
starters and the type badge simply absent. The closed union `type?: 'concept' | 'thread'`
in `note-processor/src/types.ts:5` and `GET /api/books/:bookId/concepts` are the two hard
platform seams.

**Tooling.** `infinity-notes-skills` v0.1.7 is MIT and `private: true`; its skills
reference repository scripts by path (`validate-ledgers.mjs` ×8, `derive-milestone.mjs`,
`source-manifest.mjs`, `extract-epub-images.mjs`, and the retired `release-wave.mjs`), so
they need the repository checkout. `create-infinity-notes` is MIT. The other packages and
the root declare no licence. The repository is public.

### 3.8 Corrections to doc 16 that the architecture documents must carry

1. **§1.7 overstated ledger neutrality.** Only `sourceUnitMap`, `sourceBinding`,
   `visualInventory`, and the reviewer/approval shapes are neutral. `coverageLedger` and
   `claimLedger` are argument-shaped down to their predicates, and the gap-accepted
   predicate actively rejects chapter-shaped structure.
2. **§1.1 repeated a stale caveat.** The edge ACL matrix passed in production on
   2026-09-01. What remains is policy and the single-principal configuration.
3. **DB's option 4 under-counted the residual.** The staging record is one of two
   substantive gaps; the source-cache seed is the other, and the contributor contract has a
   defect that blocks any accepted claim.

---

## 4. Design points — options considered

Rule 06 requires at least two solutions per point. Each is stated with the recommended
option first; the architecture documents make the final call and record the rejected
options.

### D-1 — Provenance record for a non-owner packet

**Situation.** `assertOperatorPacketOwnerEvidence` requires a `walgit-operator-packet-staged`
event with `principal: "me"`, so the owner personally vouches for the exact bytes. Its
purpose is to bind published bytes to a SHA so a later force-push cannot silently replace
them.

- **(a) Fetch-observed record.** The publish job's `fetch-inspect`, run by the owner or a
  steward, appends `walgit/contributor-packet-observed` carrying `{principal, walgit_sha,
  packet_sha256, source_corpus_sha256, repository}`. Provenance means "this principal's
  bytes at this SHA were observed by the job"; it never asserts authority. Pro: preserves
  the anti-replacement property exactly; small; no contributor-side action. Con: the
  observer is still the owner machine, so the record is only as strong as that job's
  integrity.
- **(b) Steward staging.** A steward runs `stage-packet.mjs` under their own principal
  after adoption. Pro: reuses the existing path. Con: requires a local workspace first, so
  it cannot bind the packet as pushed — only the adopted copy.

**Recommendation:** (a) for provenance and (b) for authority after adoption. They are
complementary, not alternatives.

### D-2 — Seeding the source cache for a public-domain edition

**Situation.** `bindSourcePrivate` seeds only from an operator workspace. cl0347 decision
#2 already anticipates "a hash-keyed local cache keyed by `corpus_sha256`" for community
packets and forbids fetching manuscripts from Walgit.

- **(a) Public-source seeder.** Given a candidate `{url, sha256}` from the manifest, fetch
  the public edition, run the pinned normalisation chain, verify `corpus_sha256`, seed the
  cache. Pro: no contributor-supplied bytes; verification is intrinsic. Con: requires P4-b
  to prove the chain reproducible; pins two tool versions.
- **(b) Contributor-supplied normalised source through a private channel.** Pro: no
  reproduction needed. Con: violates decision #2's spirit, adds a private transport, and is
  unnecessary for a public edition.
- **(c) Owner materialises from the iCloud library.** The current path. Pro: works today.
  Con: owner-mediated; the library is 99.7% dataless.

**Recommendation:** (a), with (c) as the documented fallback when reproduction fails.

### D-3 — The contributor contract's authority detector

**Situation.** The detector flags any `accepted|approved|passed` under a `review|approval|
acceptance` path, which includes the schema-required `editorial_form_review.disposition`.

- **(a) Explicit authority-path allowlist.** Flag only reviewer-signed authority:
  `*_approval`, `independent_review_outcome`, `independent_approval`,
  `semantic_distinctness_review`, `decoder_acceptance`, `aggregate_review`,
  `approval_status`, and any object carrying a `reviewer` identity. Exclude
  `editorial_form_review.disposition`. Pro: fixes the conflict with a bounded, testable
  change; keeps the contributor from carrying authority. Con: the allowlist must be kept in
  step with the ledger schema.
- **(b) Let contributors carry signed reviews with identity binding.** Pro: the long-run
  shape under an open programme. Con: needs the reviewer identity model (B4) first.

**Recommendation:** (a) now; (b) is a later policy change once B4 exists.

### D-4 — Where `book_type` is declared

**Situation.** `gap-accepted` is the first gate whose shape varies, so the type must be
known by then. `book-profile.json` is the existing declaration home but lands at
`graph-approved`.

- **(a) `book-profile.json.book_type`, with profile creation moved before `gap-accepted`
  and that gate reading it.** Pro: reuses the reviewed, hash-bound home; keeps the
  eight-hash `reviewedArtifactHashes` set unchanged. Con: reorders when the profile is
  authored; the gate catalog's invalidation inputs for gap-accepted gain `book-profile`.
- **(b) `source-manifest.json.edition.book_type`.** Pro: stage 1, available everywhere.
  Con: the manifest is frozen and its hash is bound into every ledger; any existing book
  that declares a type re-fingerprints all of them.
- **(c) A new `book-build/book-type.json` read at `mapped`.** Pro: additive. Con: a ninth
  bound artifact in `HANDOFF_BOUND_FILES`, `reviewedArtifactHashes`, and the packet
  contract.

**Recommendation:** (a). This supersedes doc 15's D2 (`book-config.json`) for the
community case, because a contributor declares type in the reviewed profile, not in the
generator's config.

### D-5 — Release lock granularity

**Situation.** One global lock held from `begin` through `closure`; measured pointer
critical section 0.8 s of ~55 s.

- **(a) Keep the global lock.** Pro: zero change. Con: ~65 books/hour ceiling; an incident
  holds everything.
- **(b) Global lock only around the pointer read-and-CAS; target-verification and
  live-verification outside it; re-plan on 409.** Pro: ~25× headroom on measured numbers;
  uploads already isolated by prefix; live-verification is per-book. Con: runner and Worker
  lock semantics change — the lock must bind the pointer at activation time, not at plan
  time — and resume/rollback paths need re-proving.
- **(c) Per-book locks with pointer merge.** Pro: maximal concurrency. Con: the pointer is
  one object; merge on a single JSON under concurrent writers is a new failure class.

**Recommendation:** (b).

### D-6 — Edge multi-principal ACL

**Situation.** One principal, one slug, one active/next pair, all in scalar env vars.

- **(a) One JSON variable `WALGIT_EDGE_CONTRIBUTORS`** — an array of `{principal, slug,
  active_token, next_token?}` validated at startup exactly as the scalars are today. Pro:
  same deployment mechanism, same fail-closed validation, per-principal rotation and
  revocation by editing one entry. Con: a larger secret in one variable.
- **(b) Mounted ACL file.** Pro: readable diff. Con: a new mount and a new secret path on
  Railway.
- **(c) Numbered env-var sets.** Pro: minimal code. Con: unbounded variable sprawl.

**Recommendation:** (a).

### D-7 — Registry kind for Walgit-sourced books

- **(a) New `registry/book/walgit`** with `presentation_id`, `repository`, `walgit_sha`,
  `packet_sha256`, `principal`, `observed_at`, `status`, `status_reason`, and a nullable
  `adopted_workspace_root`. Pro: honest about origin; adoption links it to a local record.
  Con: a new contract and view.
- **(b) Reuse `registry/external`** with a new disposition. Pro: no new kind. Con: external
  means "seen in the remote catalog", which is a different fact.

**Recommendation:** (a).

### D-8 — Licence consistency

DD is decided. Two packages already carry MIT under "Copyright (c) 2026 Remy Kim". Because
no outside contribution has yet been accepted, this is the one window in which relicensing
is a unilateral owner action. **Recommendation:** Apache-2.0 uniformly (root, every
package, the skills bundle), with the change recorded in each package's `license` field and
the skills bundle's `LICENSE`. Flag for Remy: this is a legal choice; the technical
boundary (pipeline in the repository, corpus outside it) is clean either way.

---

## 5. Core strategy and programme shape

**Strategy.** One issue, **I349**, carries the whole programme. Its G1 is a single
target-architecture document in two parts (Walgit; BookOps) supported by the gap
investigation; its G2 is the plan document; its G3 is implementation in the phases below.
The five rows proposed earlier are consolidated into I349 as phases (decided 2026-09-05).

**I349 scope, by phase**

| Phase | Scope | Deliverable |
| --- | --- | --- |
| **0 — Shell and safety** | T0.0 runtime-root archive; DD licence, `CONTRIBUTING`, `GOVERNANCE`, corpus rights statement; T0.2/T0.5 source-library materialisation and match list; T0.3 packet-contract conformance measurement; T0.6 manifest drift rule | committed shell; archives; reports |
| **1 — Walgit** | Track A: D-1, D-2, D-3, D-5, D-6, D-7, D-9, D-10, D-11, D-13, D-14, D-16, D-19, D-20; A2 rights vocabulary; P4-b; the PD lane; steward onboarding | Walgit part of `cl0349_community_platform_target_architecture.md` |
| **2 — BookOps** | Track B: B1 variance table, D-4, D-12, D-15, D-17; B4 rubric and reviewer identity; B5 drift disposition; B6 reader surface; P1 both ways | BookOps part of the same document |
| **3 — Implementation** | the G3 phases in §6 Phase 3, including the packet-contract conformance repair and the compaction verb | `cl0349_community_platform_task_plan.md` (G2), then code |

**Document names under I349.** G1: `analyses/cl0349_community_platform_target_architecture.md`.
G2: `tasks/cl0349_community_platform_task_plan.md` (this plan-1 iteration is its predecessor).
Evidence: `analyses/cl0349_community_platform_gaps_remediation_strategy.md`.

**Relationship to I350.** This is a successor programme, not a workstream of the migration
programme. `analyses/00_walgit_program_index.md` gains a "Successor programme" section
naming these issues once their IDs exist.

---

## 6. Implementation plan — phases and tasks

Each task: **ID · deliverable · method · test-first target · acceptance evidence · files ·
size · depends on**. Sizes: S one session, M a few, L its own gated issue.

### Phase 0 — Unblocked now

- [ ] **T0.0 Runtime-root archive** · an encrypted off-machine archive of `.infinity-notes/bookops/` (161 MB; holds no source excerpts or secrets by construction) on a stated cadence, and a decision for `.infinity-notes/source-cache/` (84 MB of private source bytes; doc 13 §8 constraint 6) · method: archive, verify digest, rehearse a restore into a temp root and run `bookops doctor` against it · evidence: archive digest recorded beside the D6 bundle digests · **S** · — · *rationale: the control plane is in no backup; its loss makes every book refuse at `owner-evidence-missing` permanently (cl0349 §3.1)*
- [ ] **T0.1 Licence and community shell** · `LICENSE` (Apache-2.0), `CONTRIBUTING.md`, `GOVERNANCE.md`, `CORPUS_RIGHTS.md` · write the rights statement to mirror the four grant scopes and the preservation tier's `NON_CLAIM` verbatim ("These are published outputs, not source…"); set `license` in root and every `packages/*/package.json`; replace the skills `LICENSE` · test: `scripts/check-release-files.test.mjs` gains a case that the packaged tarball carries the licence and no corpus content; `pnpm test:release-files` · evidence: `gh repo view` shows `licenseInfo`; `git ls-files examples` unchanged at 12 · files: root, `packages/*/package.json`, `packages/infinity-notes-skills/LICENSE` · **S** · —
- [ ] **T0.2 Source library materialisation** · a read-only report of which `epub_books` files I351's 54 matches need, then `brctl download` for that set only; re-hash and compare to each manifest's candidate sha256 · test: none (operational); evidence: a JSON report under `.infinity-notes/bookops/source-library/` with logical vs allocated bytes before and after, and per-file digest match · **S** · —
- [ ] **T0.3 Packet contract conformance measurement** · fetch each of the 85 reconciled packets' `meta.json` through `fetchAndMaterializePacket` and run `validatePacketTree` in operator mode; tabulate failures by rule · test: extend `packet-contract.test.mjs` with a fixture that reproduces the reconciled shape · evidence: report under `walgit-migration/contract-conformance.json` · files: none in repo (tool run) · **S** · —
- [ ] **T0.5 Persist the I351 source-library match list** · regenerate the 54-of-60 EPUB match against `epub_books` and write it to `.infinity-notes/bookops/source-library/matches.json` with per-file logical/allocated bytes and candidate digests · **S** · — · *(cl0349 §3.11)*
- [ ] **T0.6 Manifest drift rule** · make `intended_publication.<scope>.status` derive from the candidate scope statuses, or relax `build-source`'s equality check to a warning when the scope is approved; test-first in `build-source.test.mjs` with `on-liberty`'s exact drift · **S** · — · *(cl0349 §3.3: the workspace cannot re-run its own intake today)*
- [ ] **T0.4 Lock concurrency analysis** · a section of the Walgit architecture document: per-phase timings (§3.6), the critical-section boundary, the 409 re-plan loop, and what changes in `runner.ts` and the Worker's `lockBindsActivePointer` · desk work · **S** · —

### Phase 1 — Walgit research (→ Walgit G1)

- [ ] **T1.1 Evidence-substitution table** · the §3.3 table extended with the contributor form of each dependency and its residual · already measured; write it · **S** · —
- [ ] **T1.2 P4-b reproducibility experiment** · with the materialised `mill-on-liberty.epub`: hash it against the manifest candidate; run plibrary ingest with pinned versions; run `build-source.mjs`; compare the 15 unit digests and `corpus_sha256` to `06ecdb48…` · test-first: a `source-fingerprint.test.mjs` case asserting `normalizedCorpusSha256` is order- and byte-stable is the regression guard · evidence: a signed record of tool versions, input digest, and outcome; **if it fails, D-2 falls back to (c) and the document says so** · files: `scripts/booklib/build-source.mjs` (read), plibrary (read) · **M** · T0.2, T0.6
- [ ] **T1.3 Rights vocabulary** · extend `rights-grants.schema.json` and the manifest candidate shape with `copyright_status` and `licence` (§7.3); classify the 21 pre-1930 books **by edition**; re-record `on-liberty` as `public_domain_edition` with the CC0 evidence reference · test-first: `owner-rights.test.mjs` cases for the new enum, for a PD edition needing no `quotation_publication` grant, and for a translation that still does · files: `rights-grants.schema.json`, `owner-rights.mjs`, `packet-contract.mjs` · **M** · —
- [ ] **T1.4 Provenance record design (D-1)** · specify `walgit/contributor-packet-observed` (§7.1) and how `assertOperatorPacketOwnerEvidence` accepts either record class under a policy flag · test-first: `bookops-events.test.mjs` cases for append, idempotence, and refusal of `principal: "me"` on the contributor kind · files: `bookops-events.mjs`, `publish-from-walgit.mjs` · **M** · —
- [ ] **T1.5 Public-source seeder design (D-2)** · specify `seedCacheFromPublicSource` (§7.2), its verification against the manifest, and its refusal when `copyright_status` is not a public-domain edition · test-first: `source-cache.test.mjs` cases with a fake fetcher and a fake normaliser · files: `source-cache.mjs` · **M** · T1.2, T1.3
- [ ] **T1.6 Contract detector narrowing (D-3)** · replace the regex detector with an authority-path allowlist (§7.4) · test-first: `packet-contract.test.mjs` cases: an accepted `editorial_form_review.disposition` passes; an `independent_review_outcome.status: approved` fails; a nested `reviewer` object fails · files: `packet-contract.mjs` · **S** · —
- [ ] **T1.7 Edge multi-principal design (D-6)** · specify `WALGIT_EDGE_CONTRIBUTORS` (§7.5), startup validation, per-principal targets, rotation, revocation · test-first: extend `tests/railway_edge.py` — two principals, cross-principal 403, per-principal rotation, reserved-principal rejection, distinct-token rule across the whole set · files: `~/dev/walgit/deploy/railway-edge/server.mjs`, `tests/railway_edge.py`, `live-smoke.sh`, `06_walgit_token_minting_runbook.md` · **M** · —
- [ ] **T1.8 Registry kind and adoption bridge (D-7)** · specify `registry/book/walgit` (§7.6) and the `bookops migrate adopt --from-walgit <slug>@<sha>` path: fetch → observe (T1.4) → register → adopt · test-first: `packages/bookops` contract tests for the new kind; an adoption test with a fixture packet · files: `contracts.ts`, `migrations/adopt.ts`, `cli` · **M** · T1.4
- [ ] **T1.9 Lock granularity design (D-5)** · from T0.4, specify the runner change: `begin` reads the pointer but does not lock; `activate` acquires, re-reads, re-plans on mismatch, CAS, releases; `live-verification` runs unlocked · test-first: `packages/release-ops` tests for two interleaved releases where the second re-plans; Worker tests for `lockBindsActivePointer` at activation time · files: `runner.ts`, `client.ts`, `worker/src/index.ts` · **L** (I349 G3 phase) · T0.4
- [ ] **T1.11 Principal registry and event actor (D-10 part 1)** · an owner-maintained closed registry `{principal, display, roles, active}`; `reviewer.principal` required and validated; independence by principal; an `actor` field on the BookOps `event` contract; any approval whose actor is an agent principal is invalid · test-first: `validate-ledgers.test.mjs` (unknown principal refused; string-equal identities under different principals are independent), `contracts.test.ts` (actor required) · files: `ledger-schema.json`, `validate-ledgers.mjs`, `contracts.ts`, `bookops-events.mjs` · **M** · —
- [ ] **T1.12 Attestation design (D-10 part 2)** · reviews pushed under the reviewer's *human* edge principal to a review ref or `reviews/<slug>.git`; the publish job verifies principal + SHA + artifact hashes; agent principals cannot push reviews · test-first: `publish-from-walgit.test.mjs` (review under an agent principal refused; under a human principal accepted) · files: `publish-from-walgit.mjs`, `git-client.mjs`, edge ACL (T1.7), `06_walgit_token_minting_runbook.md` · **M** · T1.7, T1.11
- [ ] **T1.13 Curation payload design (D-13)** · `uncategorized` added to `ROW_ORDER` now; then curation fields carried in the packet, `cluster` validated against the shelves vocabulary at packet-lint, folded into `_catalog.json` by the indexer, preferred by the frontend over bundled JSON; cluster assignment gated by owner approval under the `shared:curation` lease · test-first: `packet-contract.test.mjs`, `indexer.test.ts`, `book-enrichment.test.ts` (API fields win; bundled JSON overrides only when present) · files: `packet-contract.mjs`, `indexer.ts`, `types.ts`, `book-enrichment.ts`, `home.tsx` · **M** · T2.2 (profile proposal), conformance issue (meta contract)
- [ ] **T1.14 Compaction verb (D-14)** · `release-runner compact` per doc 21 with the wave replaced by the runner: server-side copy into a consolidated prefix, pointer shrink through a Worker `compact` endpoint, six-record chain, soak before any GC · test-first: `packages/release-ops` and `worker` tests · files: `runner.ts`, `client.ts`, `worker/src/index.ts` · **L** (I349 G3 phase) · owner decision on deletion
- [ ] **T1.15 Conveyor norms as validators (D-15)** · each "unwritten corpus norm" in `tasks/plib_canon_authoring_campaign.md` becomes a `validate-ledgers` rule or a gate check: coverage concepts must survive into the inventory (no silent pruning), thread/concept name disjointness, path-separator ban, the three schema traps, set-equality bindings · test-first per rule · files: `validate-ledgers.mjs`, `scripts/bookops-campaign/*` (retire or wrap) · **M** · —
- [ ] **T1.16 Contributor credit (D-20)** · `meta.contributors: [{name, role}]` admitted by the widened `meta.json` contract and kept by `stage-packet`; `renderWelcome` emits a second byline line `*Notes by <names>*`; `renderAbout` emits a "Contributors" section; the byline gate validates both lines; packet-lint refuses a contributor name equal to any `meta.authors` entry; the publish job requires owner approval of the credit; once D-10 exists the name must match the registry display for the pushing principal; the 86 packet-tier books gain `contributors: [{name: "Infinity Notes editorial", role: "notes"}]` in the Wave 0/1 re-render · test-first: `gen-book.test.mjs` (two byline lines; About section), `validate-notes.test.mjs` (gate), `packet-contract.test.mjs` (author-name collision refused; field admitted) · files: `packet-contract.mjs`, `stage-packet.mjs`, `gen-book.mjs`, `validate-notes.mjs`, `note-processor/src/types.ts` (`contributors?`), feed components · **M** · D-19
- [ ] **T1.10 Write the Walgit target architecture** · §10 outline; every §3 Walgit item cited; D-1…D-7 and D-9…D-16, D-19, D-20 resolved · **M** · T1.1–T1.9, T1.11–T1.16

### Phase 2 — BookOps research (→ BookOps G1)

- [ ] **T2.1 Variance table (B1)** · for each of the 8 gates and 18 ledger `$defs`: invariant, parameterised, or type-specific, with the §3.7 evidence · desk work · **S** · —
- [ ] **T2.2 Type declaration (D-4)** · specify `book_type` in `book-profile.json` as a closed enum validated by `schema-runtime`, profile creation before `gap-accepted`, and the gate catalog's invalidation-input change · test-first: `validate-ledgers.test.mjs` cases: unknown type refused; missing type refused at gap-accepted; a `treatise` profile passes · files: `ledger-schema.json`, `validate-ledgers.mjs`, `gate-catalog.ts` · **M** · —
- [ ] **T2.3 Narrative probe both ways (P1, DC)** · (i) express `the-little-prince` under templates-only: add narrative headings to its concept and thread pages and record what the gap-accepted predicate rejects; (ii) express it under new node kinds: draft `entity-inventory`, `scene-ledger`, and `arc-skeleton` records against the same 30 source units and the same `coverage-ledger` coverage guarantee · evidence: both artifacts under `book-build/probes/` (private), a comparison table, and the DC recommendation · files: none in repo (probe artifacts) · **L** · T2.1
- [ ] **T2.4 Heading contract keyed by type** · `requiredHeadings(language, type, bookType)` (§7.7) with `default` equal to today's contract; renderer selection in `gen-book.mjs` by the same key · test-first: `validate-notes.test.mjs` and `validate-bilingual.test.mjs` cases proving the I359 guard still holds per type · files: `validate-notes.mjs`, `validate-bilingual.mjs`, `gen-book.mjs` · **M** · T2.2
- [ ] **T2.5 Rubric and reviewer identity (B4)** · `DIMENSIONS` keyed by type; a reviewer identity record with independence proven between two non-owner identities · test-first: `decoder-review.test.mjs` per-type dimension sets; `independent-review.test.mjs` cases for identity binding · files: `decoder-review.mjs`, `independent-review.mjs`, `ledger-schema.json` · **M** · T2.2
- [ ] **T2.6 Drift disposition (B5)** · cluster the 65 concept and 113 thread signatures from the live corpus capture; label each cluster retire / map-to-type / grandfather · desk work over `.infinity-notes/bookops/corpus-audit/live/` · **M** · —
- [ ] **T2.7 Reader surface (B6)** · specify how `NotePreview.type` opens (`string` with a registered vocabulary), what replaces `/concepts` (a `/nodes?kind=` endpoint or per-type preview groups), and what the dictionary and breadcrumb do for a type without concepts or threads · test-first: `note-processor` parse tests for a new kind; worker route test; frontend tests that the panels render null cleanly · files: `note-processor/src/types.ts`, `parse.ts`, `worker/src/index.ts`, `concept-dictionary.tsx`, `thread-breadcrumb.tsx`, `book-notes-page.tsx` · **M** · T2.3
- [ ] **T2.8 Write the BookOps target architecture** · §10 outline; the invariants stated as invariants; the DC outcome; every §3 BookOps item cited · **M** · T2.1–T2.7

### Phase 3 — Implementation (I349 G3, planned at G2 after the G1)

Named here so the G1s can size them; not planned in detail until then: **Walgit lane v2
implementation** (T1.4, T1.5, T1.6, T1.8), **edge multi-principal** (T1.7), **release
concurrency** (T1.9), **book-type model implementation** (T2.2, T2.4, T2.5, T2.7),
**packet contract conformance**, and **doc 15 Wave 0/1** (already scoped there).

---

## 7. Code scaffoldings

Sketches only — every one is written test-first in its task. Names follow the domain, not
the mechanism.

### 7.1 Contributor provenance event (`scripts/walgit-publish/bookops-events.mjs`)

```js
// The observed identity of a non-owner packet: which principal's bytes, at which
// Walgit SHA, the publish job fetched. It asserts observation, never authority.
export function appendContributorObservationEvent({
  runtimeRoot, slug, principal, walgitSha, packetSha256, sourceCorpusSha256, now = () => new Date(),
}) {
  if (principal === "me" || principal === "edge-hop") {
    throw new Error("contributor observation events require a contributor principal");
  }
  if (!SHA1.test(walgitSha) || !SHA256.test(packetSha256) || !SHA256.test(sourceCorpusSha256)) {
    throw new Error("contributor observation requires the Walgit SHA and packet and source digests");
  }
  const identity = {
    kind: "walgit/contributor-packet-observed",
    packet_sha256: packetSha256,
    presentation_id: slug,
    principal,
    source_corpus_sha256: sourceCorpusSha256,
    walgit_sha: walgitSha,
  };
  const eventId = sha256(canonicalJson(identity));
  const result = appendBookOpsEvent({
    eventId, payload: {schema_version: 1, ...identity},
    payloadType: "walgit-contributor-packet-observed",
    recordedAt: now().toISOString(), runtimeRoot, slug,
  });
  return {eventId, status: result.status === "appended" ? "appended" : "existing"};
}
```

`assertOperatorPacketOwnerEvidence` gains a `provenance: "owner" | "contributor"` argument
and looks for the matching event kind; the publish job selects it from the packet's
`rights/grants.json` `copyright_status` and the principal class.

### 7.2 Public-source seeder (`scripts/walgit-publish/source-cache.mjs`)

```js
// Seeds the hash-keyed cache from a public edition rather than an operator
// workspace. Refuses unless the manifest's candidate is a public-domain edition,
// and refuses unless the reproduced corpus digest equals the manifest's.
export async function seedCacheFromPublicSource({
  cacheRoot, manifest, candidate, fetchBytes, normalize,
}) {
  if (candidate.copyright_status !== "public_domain_edition") {
    throw new Error("public seeding requires a public-domain edition candidate");
  }
  const bytes = await fetchBytes(candidate.public_source.url);
  if (sha256(bytes) !== candidate.sha256) throw new Error("public source digest mismatch");
  const staged = await normalize({bytes, manifest});          // plibrary + build-source, pinned
  const verification = verifySourceRoot(staged, manifest);   // existing per-file + corpus check
  if (verification.corpusSha256 !== manifest.corpus_sha256) {
    throw new Error("reproduced corpus digest does not match the manifest");
  }
  return seedCache({cacheRoot, manifest, sourceRoot: staged});
}
```

### 7.3 Rights vocabulary (`scripts/walgit-publish/rights-grants.schema.json`, candidate shape)

```json
{
  "copyright_status": {
    "enum": ["in_copyright", "public_domain_work", "public_domain_edition", "open_licence"]
  },
  "licence": {
    "type": ["object", "null"],
    "required": ["identifier", "evidence_reference"],
    "properties": {
      "identifier": {"type": "string", "minLength": 1},
      "url": {"type": ["string", "null"]},
      "evidence_reference": {"type": "string", "minLength": 1}
    }
  },
  "basis": {
    "enum": [
      "documented_lawful_copy_user_or_organization_attestation",
      "public_domain_edition_statement",
      "open_licence_statement",
      null
    ]
  }
}
```

Rule: a `public_domain_edition` candidate needs no `quotation_publication` grant to publish
quotations and no `source_visual_publication` grant for its own artwork; a
`public_domain_work` (translation or apparatus in copyright) keeps today's rules.

### 7.4 Authority-path allowlist (`scripts/walgit-publish/packet-contract.mjs`)

```js
// Reviewer authority, not editorial classification. A contributor packet may
// classify a claim as accepted; it may not carry a reviewer's approval of it.
const AUTHORITY_KEYS = new Set([
  "editorial_approval", "independent_approval", "independent_review_outcome",
  "semantic_distinctness_review", "decoder_acceptance", "aggregate_review",
  "approval_status", "reviewer_separation_exception",
]);
function carriesAuthority(value, key = null) {
  if (Array.isArray(value)) return value.some((entry) => carriesAuthority(entry));
  if (value === null || typeof value !== "object") return false;
  if (AUTHORITY_KEYS.has(key) && APPROVED.has(String(value.status ?? "").toLowerCase())) return true;
  if (typeof value.reviewer === "object" && value.reviewer?.identity) return true;
  return Object.entries(value).some(([k, v]) => carriesAuthority(v, k));
}
```

### 7.5 Edge multi-principal configuration (`~/dev/walgit/deploy/railway-edge/server.mjs`)

```js
// WALGIT_EDGE_CONTRIBUTORS: JSON array of {principal, slug, active_token, next_token?}.
// Validated at startup exactly like today's scalars; the listener starts only if every
// entry is well-formed, no principal is reserved, and every token is distinct.
function loadContributors(raw) {
  const entries = JSON.parse(required("WALGIT_EDGE_CONTRIBUTORS"));
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("contributors must be a non-empty array");
  const byToken = new Map();
  for (const entry of entries) {
    if (RESERVED_PRINCIPALS.has(entry.principal)) throw new Error("contributor principal is reserved");
    if (!validIdentifier(entry.principal) || !validIdentifier(entry.slug)) throw new Error("contributor principal or slug is unsafe");
    for (const token of [entry.active_token, entry.next_token].filter(Boolean)) {
      if (!validToken(token) || byToken.has(token)) throw new Error("edge tokens must be distinct");
      byToken.set(token, {kind: "contributor", principal: entry.principal, slug: entry.slug});
    }
  }
  return byToken;
}
function authenticate(config, authorization) {
  const token = bearer(authorization);
  if (token === null) return null;
  if (equalSecret(token, config.ownerToken)) return {kind: "owner", principal: "me"};
  for (const [candidate, identity] of config.contributors) if (equalSecret(token, candidate)) return identity;
  return null;
}
const contributorTargets = ({slug}) => new Set([/* four smart-HTTP endpoints for slug */]);
```

### 7.6 Registry kind (`packages/bookops/src/domain/contracts.ts`)

```ts
export const WALGIT_REGISTRY: RecordContract = {
  kind: "registry/book/walgit",
  schemaVersion: 1,
  fields: {
    presentation_id: {type: "nonblank"},
    repository: {type: "nonblank"},                 // books/<slug>.git
    principal: {type: "nonblank"},
    walgit_sha: {type: "nonblank"},
    packet_sha256: {type: "sha256"},
    observed_at: {type: "iso8601"},
    status: {type: "enum", values: ["observed", "adopted", "refused", "retired"]},
    status_reason: {type: "nonblank"},
    adopted_workspace_root: {type: "relative-path", nullable: true},
  },
};
```

### 7.7 Heading contract keyed by type (`scripts/book-rewrite/validate-notes.mjs`)

```js
// One canonical contract, keyed by language, note type, and book type. The
// "default" book type is today's contract, so every existing book is unchanged.
const BOOK_TYPE_RULES = {
  default: LANGUAGE_RULES,
  treatise: extend(LANGUAGE_RULES, {en: {headings: {concept: [..., "Where Thinkers Differ"], thread: [..., "Objections and Replies"]}}}),
  "formal-text": extend(LANGUAGE_RULES, {en: {headings: {concept: [..., "Formal Statement"], thread: [..., "Derivation"]}}}),
};
export function requiredHeadings(language, type, bookType = "default") {
  const rules = BOOK_TYPE_RULES[bookType];
  if (!rules) throw new Error(`unknown book type: ${bookType}`);
  return rules[language]?.headings?.[type] ?? [];
}
```

The I359 load-time guard runs per book type so the bilingual subset can never diverge from
any type's contract.

### 7.8 Book-type declaration (`scripts/booklib/ledger-schema.json`, `bookProfile`)

```json
"book_type": {
  "enum": ["treatise", "formal-text", "history", "practice", "narrative"]
}
```

Required on `bookProfile`; `stageGapAccepted` receives it and selects the ledger schema
set; the gate catalog's `gap-accepted.invalidationInputs` gains `book-build/book-profile.json`.

---

## 8. Testing strategy

- **Every code task is test-first** against the suite that owns the file: `pnpm
  test:booklib`, `pnpm test:book-rewrite`, `pnpm walgit-publish:test`, `pnpm
  test:bookops`, `pnpm test:release-ops`, and the package suites for worker,
  note-processor, and frontend. Baseline on 2026-09-05: booklib 342, walgit-publish 191,
  book-rewrite 211, all green; bookops 26 files / ~151 cases, release-ops 14 / ~116, worker
  14 / ~127, frontend 28 / ~149, note-processor 1 / ~30.
- **The edge** is tested by `tests/railway_edge.py` (27 cases today) and proven live by
  `live-smoke.sh` and the runbook's hostile-path matrix before any real principal is
  minted.
- **Experiments produce records, not opinions.** P4-a's script and results are reproducible
  from §3.3; P4-b writes a signed record of tool versions and digests; P1 leaves both probe
  artifacts under a private `probes/` directory.
- **Parity after any re-release.** The read-only parity audit is the acceptance check for
  any book touched by the packet-conformance phase.
- **No test asserts mocked behaviour.** Fakes stand in for the network (fetcher, upstream)
  only; every digest, schema, and gate decision is exercised for real.

---

## 9. Risks and mitigation

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| P4-b shows the normalisation chain is not reproducible | medium | D-2 falls back to owner materialisation; the PD lane still works, owner-mediated | Run T1.2 first in Phase 1; the document states both outcomes |
| The iCloud library cannot be materialised in bulk (quota, eviction on write) | medium | I351 and T1.2 stall | T0.2 materialises only the needed set and records digests immediately |
| Narrowing the authority detector (D-3) admits something it should not | low | a contributor packet carries an approval | Allowlist tested against every `approved`, `accepted`, and `passed` occurrence in all 86 workspaces before merge |
| Lock change (D-5) breaks resume or rollback | medium | incident recovery regresses | Own issue with staging crash tests; the global-lock path stays as fallback behind a flag until the exact rerun proves out |
| Edge change (D-6) regresses containment | low | outsider reaches another slug | The 27-case pytest matrix plus the live matrix are the merge gate; no real principal minted before both pass |
| Review capacity remains the binding constraint under DA | high | stewards' packets queue at the six signatures | T2.5's identity model lets a second steward sign; the workload (≈450 judgments/book) is reported per book by `bookops fleet` |
| The 85 non-conformant packets are "fixed" by loosening the contract | medium | the four-field rule was protecting something (identity) | The conformance phase's SCQA states what each extra field protects before choosing repair or relaxation |
| Relicensing to Apache-2.0 after MIT | low | none while no outside contribution exists | T0.1 now, before the first steward |

---

## 10. What the target-architecture document will contain (one document, two parts)

**`cl0349_community_platform_target_architecture.md` — Walgit part**

1. Purpose and non-goals under DA.
2. Current system, verified (§3.1–§3.6 here, cited).
3. Principals and identity: `me`, `edge-hop`, N stewards; the edge ACL (D-6); rotation and revocation per principal; what stays owner-only and why.
4. The packet contract v2: the authority-path allowlist (D-3); `copyright_status` in the manifest and grants (T1.3); the four-field `meta.json` rule's disposition (from the conformance issue).
5. Provenance and evidence: the observation event (D-1); the evidence-substitution table (T1.1); the adoption bridge and registry kind (D-7).
6. Source binding for public-domain editions: the seeder (D-2), the reproducibility record (T1.2), the fallback.
7. The publish job v2: gate order, refusals, and the policy flag that admits contributor provenance.
8. Release rail: lock granularity (D-5), the critical-section measurement, the re-plan loop, incident behaviour.
9. Rights model v2: vocabulary, PD rules, the 21-book edition classification.
10. Governance and distribution: licence, contribution terms, tooling access, skills publication under `07_sdk_export_governance`.
11. Success criteria, verification standard, and the first-steward walkthrough end to end.

**`cl0349_community_platform_target_architecture.md` — BookOps part**

1. Purpose and the invariants, stated first: source coverage, evidence binding, named human signatures, deterministic render.
2. Current system, verified (§3.7 here, cited); the coupling map.
3. The variance table (T2.1).
4. Type declaration (D-4), vocabulary, validation, propagation to every consumer.
5. Per-type ledgers via `schema-runtime`; the gap-accepted predicate keyed by type.
6. Per-type sections, renderer, and heading contract (T2.4), preserving the I359 guard.
7. Per-type rubric and the reviewer identity model (T2.5).
8. The narrative outcome (T2.3): templates-only or node kinds, with the probe artifacts as evidence.
9. Reader surface (T2.7): what opens, what degrades, what is added.
10. Drift disposition (T2.6) and the grandfather rule.
11. Coordinator and skills: type-aware canonical commands and authoring guidance.
12. Success criteria and verification standard.

---

## 11. Sequencing and critical path

```
T0.0 archive the runtime root ─── first, independent of everything below
T0.1 licence ─────────────────────────────────────────────┐
T0.2 materialise ─┬► T1.2 P4-b ──► T1.5 seeder ──┐         │
T0.6 drift rule ──┘                              │         │
T1.3 rights ──────────────────────► T1.5         ├─► T1.10 Walgit doc ─► Walgit G1
T1.4 provenance ──► T1.8 registry/adopt ─────────┤
T1.6 detector ───────────────────────────────────┤
T1.7 edge ───────────────────────────────────────┤
T0.4 ──► T1.9 lock design ───────────────────────┤
T1.11 principal registry ──► T1.12 attestation ──┤   (T1.12 also needs T1.7)
T1.13 curation payload ──────────────────────────┤   (needs T2.2 and the meta contract)
T1.15 conveyor norms ────────────────────────────┘
T2.1 variance ──► T2.2 type ──► T2.4 headings ──┐
                          └────► T2.5 rubric ───┼─► T2.8 BookOps doc ─► BookOps G1
T2.1 ──► T2.3 narrative probe ──► T2.7 reader ──┤
T2.6 drift ─────────────────────────────────────┘
T0.3 conformance ───────────────────────► (after G1) conformance phase
```

The two tracks are independent and run in parallel. The Walgit critical path is
T0.2/T0.6 → T1.2 → T1.5 → T1.10, with T1.11 → T1.12 in parallel; the BookOps critical path is T2.1 → T2.3 → T2.7 → T2.8.
Nothing in either track is blocked on a decision.

---

## 12. Notes

- The gate experiment (P4-a) ran in a `mkdtemp` root that was removed afterwards; it wrote
  nothing under `examples/` or `.infinity-notes/`. It is reproducible from §3.3 and should
  be re-run against the contributor-shaped packet the first steward actually pushes.
- Commit prefixes follow the repository's live practice (`[walgit-publish]`, `[bookops]`,
  `[release-ops]`, `[booklib]`), which is what `rules/01_git.md`'s table is standing in
  for; the card's `repo-wide/` paths do not exist in this repository.
- `.ai/` documents, including this one and the two architecture documents, are committed
  only on explicit instruction.
- `rules/06_task_planning.md` requires at least two solutions per design point; §4 gives
  two or three for each of D-1 through D-8.
