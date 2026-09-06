<!-- ABOUTME: I349 G1 — the PRD and target architecture, in a Walgit part and a BookOps part, for Infinity Notes as a collaborative community project whose pipeline expresses more than one kind of book. -->
<!-- ABOUTME: Every design statement cites the measurement or experiment behind it; every decision names the options it rejected; the invariants are stated before anything that varies. -->

# I349: Community platform — PRD and target architecture

**Date**: 2026-09-05
**Author**: Claude + Remy
**Status**: G1 draft, complete; review requested from the owner
**Issue**: I349 — `https://app.notion.com/p/curation-labs/I349-Issue-Name-3cdf1fbef8c2815f82b1fbc4d20fa768`
**Evidence base**: `cl0349_community_platform_gaps_remediation_strategy.md` (the ten-gap investigation), `../tasks/25_plan1_community_platform_task_strategy.md` (design points D-1…D-8, scaffolds), `16_community_and_polymorphic_books_research_strategy.md` (DA–DD), `15_corpus_editorial_standards_strategy.md` (the corpus measured), and the execution record in Appendix B
**References**: [analyses/cl0349_community_platform_gaps_remediation_strategy.md, tasks/25_plan1_community_platform_task_strategy.md, analyses/16_community_and_polymorphic_books_research_strategy.md, analyses/15_corpus_editorial_standards_strategy.md, analyses/13_walgit_migration_program_target_architecture.md, analyses/cl0347_walgit_contributor_ingest_target_architecture.md, analyses/cl0352_release_runner_target_architecture.md, analyses/00_walgit_program_index.md, knowledges/05_walgit_contributor_onboarding.md, knowledges/06_walgit_token_minting_runbook.md, knowledges/09_bookops_control_plane.md, knowledges/10_contributing_books_end_to_end.md, tasks/21_perf_release-layer-compaction_strategy.md, tasks/plib_canon_authoring_campaign.md, scripts/walgit-publish/publish-from-walgit.mjs, scripts/walgit-publish/packet-contract.mjs, scripts/walgit-publish/bookops-events.mjs, scripts/walgit-publish/source-cache.mjs, scripts/walgit-publish/owner-rights.mjs, scripts/walgit-publish/rights-grants.schema.json, scripts/booklib/build-source.mjs, scripts/booklib/validate-ledgers.mjs, scripts/booklib/derive-milestone.mjs, scripts/booklib/ledger-schema.json, scripts/booklib/schema-runtime.mjs, scripts/booklib/decoder-review.mjs, scripts/book-rewrite/validate-notes.mjs, scripts/book-rewrite/gen-book.mjs, scripts/book-rewrite/section-schema.json, packages/bookops/src/evidence/gate-catalog.ts, packages/bookops/src/domain/contracts.ts, packages/bookops/src/stores/events.ts, packages/bookops/src/stores/leases.ts, packages/bookops/src/migrations/adopt.ts, packages/release-ops/src/runner.ts, packages/release-ops/src/client.ts, packages/release-ops/src/curation.ts, packages/worker/src/index.ts, packages/worker/src/indexer.ts, packages/note-processor/src/types.ts, packages/frontend/src/data/book-enrichment.ts, packages/frontend/src/pages/home.tsx, /Users/pureicis/dev/walgit/deploy/railway-edge/server.mjs, /Users/pureicis/dev/walgit/tests/railway_edge.py, /Users/pureicis/dev/walgit/walgit.railway.toml]

---

## 0. How to read this document

This is one document in two architectural parts because the two systems share their
invariants and their identity model, and a steward's first book crosses both. **Part A** is
the PRD: the problem, the requirements, the decisions already in force, the success
criteria, and the four invariants that hold for every kind of book. **Part B** is the
Walgit target architecture — everything between a steward's keyboard and a live book.
**Part C** is the BookOps target architecture — everything between a source and a signed,
release-eligible packet. **Part D** is the migration from today to the target and the
decisions that remain the owner's. **Appendix A** is the evidence register; **Appendix B**
is what was executed on 2026-09-05 while this document was being derived, with commit
and artifact identities.

Conventions: `D-n` refers to the decision register (doc 25 for D-1…D-8, the gaps document
for D-9…D-20); `§3.n` alone refers to the gaps document; "measured" means read from
production, the runtime, or an experiment with a recorded artifact, never from a
description. *Author* means the book's author (Yuval Noah Harari for *Nexus*); writing the
notes is *authoring* in the repository's vocabulary, and this document says *note writer*
or *steward* for that.

---

# Part A — PRD

## A.1 The problem

All 146 published books moved onto the Walgit release rail on 2026-09-05 (I369). Measured
against what production serves and what the runtime holds, the system is a single-owner,
single-machine pipeline with one hard-coded book shape. The two goals set for it —
maintainable as a collaborative community project, and flexible across kinds of books —
are architectural, not incremental. The verified facts, each carried in full in the gaps
document:

1. **Nobody but the owner can publish.** One contributor principal has ever existed
   (`rem-01`, the owner, revoked after the proof). A contributor packet is refused at
   `owner-evidence-missing` by design. A live walk of the owner gates against a
   contributor-shaped public-domain packet (§3.3) shows the residual is exactly two
   things — a provenance record for the bytes and a way to seed the source cache without
   an operator workspace — plus a contract defect that forbids any contributor from
   expressing an accepted claim.
2. **Every human gate is a string.** Six signature classes bind to a free-text
   `reviewer.identity`; `welcome-gate.py:28` hardcodes `"Remy (project owner)"`; there is
   no key, no signature, and no actor on events. An authoring agent has forged its own gate
   with a fabricated timestamp; fabricated quotations are the campaign's dominant defect
   class, and "nothing in the machine contract checks for them at any phase" (§3.2).
3. **The control plane had no backup** until this afternoon (§3.1; Appendix B). Its loss
   would have left production serving and every book permanently unre-publishable.
4. **One book shape.** The concept/thread model is wired into 46 files; a novel is forced
   into 33 "concepts" and 26 argumentative "threads"; the gap-accepted gate rejects
   chapter-shaped structure outright; no type, category, or genre field exists (§3.4).
5. **Discoverability is a code commit.** Curation is frontend JSON pinned by tests; the
   packet-side shelf proposal has no consumer; an uncurated book is live but on no shelf
   (§3.5).
6. **Rights cannot say "public domain".** The only basis on record is lawful-copy
   attestation; a CC0 edition is recorded with a redistribution prohibition (§3.4 of the
   gaps document, §B.7 here).
7. **Editorial standards drifted** — 112 of 146 Welcome pages without the author byline,
   134 of 146 overviews without a link, 65 concept and 113 thread heading signatures, 26
   figures and zero editorial diagrams (doc 15).
8. **Scale limits.** One edge principal; a global release lock held ~70× longer than the
   pointer write needs; 199 layers with no compaction; 85 packets non-conformant with the
   contract they were staged under; a source library that is not cloud-backed on this
   machine (§3.6, §3.8, §3.11, §3.12).

## A.2 Requirements and non-goals

| ID | Requirement | Met by |
| --- | --- | --- |
| **R1** | A target architecture for the entire Walgit system | Part B |
| **R2** | A target architecture for the entire BookOps system | Part C |
| **R3** | Maintainable as a collaborative community project — invited stewards first, openable later without redesign (DA) | B.3, B.5, B.9, B.12, C.11 |
| **R4** | Flexible across book types (DC: decided from evidence) | C.3–C.9 |
| **R5** | The four editorial concerns delivered through the architecture: author byline and contributor credit, linked overviews, category-canonical styles, editorial diagrams | C.12, B.4 |
| **R6** | Handoff-ready: every statement cited, every option recorded | this document's form |

**Non-goals.** An open, unauthenticated contributor programme (DA defers it; B.3 keeps it a
policy change). A hosted multi-user control plane (D-9 rejects it). A second node model for
the five argument-shaped categories (D-12). Any change to the six-record release chain's
record set (I352 is proven and stays). Any deletion of R2 objects without an explicit owner
decision (D-14). Publishing a source manuscript, ever.

## A.3 Decisions in force

Ratified 2026-09-05. The gaps document records the options each rejected.

| ID | Decision | Resolved in |
| --- | --- | --- |
| DA | Invited stewards as the near target; opening later is a policy change | B.3, B.8 |
| DB | Public-domain lane first, plus a contributor provenance record | B.5, B.6, B.7 |
| DC | Decide narrative from evidence → two models, one invariant | C.8 |
| DD | Apache-2.0 for code plus a corpus rights statement (done, `02d37d6`) | B.13 |
| D-1 | Fetch-observed provenance record; steward staging for authority | B.5 |
| D-2 / D-11 | Public-source seeder, pinned reproduction, owner fallback (P4-b: reproducible) | B.6 |
| D-3 | Authority-path allowlist replaces the regex detector | B.4 |
| D-4 | `book_type` in `book-profile.json`, declared before gap-accepted | C.4 |
| D-5 | Global lock only around the pointer read-and-CAS | B.10 |
| D-6 | One JSON variable for N edge principals | B.3 |
| D-7 | `registry/book/walgit` | B.5 |
| D-8 | Apache-2.0 uniformly (done) | B.13 |
| D-9 | Owner-mediated now; evidence-bundle import as the architecture | B.12 |
| D-10 | Principal registry, then Walgit-anchored attestation under human principals; agent approvals invalid | B.9 |
| D-12 | Templates for five categories, node kinds for narrative, one invariant | C.8 |
| D-13 | Visible default shelf now; curation as release payload; owner-approved cluster | B.11 |
| D-14 | Compaction verb now; per-book prefixes if D-5; GC needs an owner decision | B.10 |
| D-15 | Stewards as reviewers, then note writers, then signers | C.11 |
| D-16 | Upstream the one server commit; deploy-only overlay; automated bundles | B.14 |
| D-17 | Diagrams rendered from text sources by a pinned single-binary renderer | C.12 |
| D-18 | Measure chat, then cap; per-book flag on the curation payload | B.11 |
| D-19 | `meta.json` contract widened to admit `language`, `coverImage`, `contributors` | B.4 |
| D-20 | Contributor credit as `meta.contributors`; author-name guard; owner approval | B.4, C.12 |

## A.4 Success criteria

The I349 page carries the authoritative checklist by gate. In summary:

- **G1** — this document: one document in two parts; every evidence item from the gaps
  document cited; D-1…D-20 resolved with rejected options recorded; P4-b run and recorded
  (**done — reproducible**, Appendix B); the narrative probe expressed both ways with
  artifacts (**done**, Appendix B); the invariants stated and universal.
- **G2** — `tasks/cl0349_community_platform_task_plan.md` (not yet written; its predecessor is the plan-1 iteration `tasks/25_plan1_community_platform_task_strategy.md`): every task with owner,
  test-first target, acceptance evidence, files, dependencies; Phase 0 executed
  (Appendix B records four of its six items done today, one blocked on the machine).
- **G3** — per phase: the control plane archived with a rehearsed restore (**done**); the
  licence committed and visible (**done**); a steward's public-domain packet published end
  to end with parity `reproducible` and a contributor provenance record; two edge
  principals under both matrices; a sub-two-second pointer critical section under
  concurrent target-verification; a second-type book passing release strictness; author
  byline and contributor credit on all 86 packet-tier books; the 85 packets conformant
  without byte change; one editorial diagram published under an approved grant.

## A.5 The invariants

These hold for every book of every type, under every principal, in both parts. Nothing
below may weaken them; several designs exist only to preserve them.

1. **Every source unit is accounted for.** The source-unit map lists every unit of the
   frozen source with an identity, a classification, and a mapping status; the coverage
   record — whatever its shape for the type — names every unit and gives each exclusion a
   reason (`validate-ledgers.mjs` `stageMapped`, `stageGapAccepted`).
2. **Every published statement is evidence-bound.** Every claim, scene, or theme carries
   a locator into a specific source unit; every quotation reproduces source bytes and is
   audited against them (`audit-quote-integrity`, `stageReleaseClosure`).
3. **Every release is signed by named, attributable humans.** The six signature classes
   remain; what changes is that a signature binds to an authenticated principal, and an
   approval written by an agent principal is invalid by construction (B.9).
4. **The published tree is a deterministic render of the signed records.** The `rendered`
   gate requires byte identity between the notes tree and a re-render of the section
   records; the parity audit requires byte identity between the packet's rebuild and what
   production serves. A source manifest binds its bytes wherever the book lives
   (`7cb6114`).

A fifth property is not an invariant but a boundary the invariants depend on: **source
manuscripts never enter Walgit, this repository, or a packet.**

---

# Part B — Walgit: the community contribution architecture

## B.1 Purpose, scope, non-goals

Walgit is the private git host and the edge in front of it; in this document "the Walgit
system" means everything from a steward's push to a live book: the edge and its
principals, the repositories and their policy, the packet contract, the publish job and
its evidence, the rights model, the source cache, the release rail, discoverability, the
control plane's locus, and governance. The server itself — a pinned upstream Rust service
with a deploy overlay — changes only in B.14.

Out of scope: open registration; a hosted control plane; any reader-facing change beyond
what discoverability (B.11) and credit (B.4) require.

## B.2 Current system, verified

Full detail is in the gaps document §3.1–§3.6 and §3.8; the facts that shape the design:

- **Deployment.** Walgit service on Railway at overlay `codex/i347-walgit-edge` `20474c8`
  (13 commits over upstream `tobi/walgit` `6d8fa54`; one server change); store on R2
  (`carto-captures`, prefix `walgit/`, unbounded); the 400 MiB `budget` is the local
  materialisation cache; direct domain removed (404 verified); the edge at
  `walgit-edge-production.up.railway.app` is the only ingress.
- **Containment is proven.** Staging matrix 10/10 and production matrix (8 + 18
  assertions) passed 2026-09-01; `cl0347` §8's host-wide-token caveat is retired.
- **Edge admits one contributor.** `WALGIT_EDGE_CONTRIBUTOR_{PRINCIPAL,SLUG,ACTIVE_TOKEN,
  NEXT_TOKEN}` are scalars; `authenticate()` returns owner or the single contributor;
  `contributorTargets()` is one slug's four smart-HTTP endpoints; 27 pytest cases and a
  live smoke script cover it.
- **Principals.** `me` (admin), `edge-hop` (write, non-admin, sole trusted forwarder);
  per-repo `policy.json` protects `main` and reserves other refs.
- **The publish job** refuses contributor mode by one policy line before any substantive
  check; the substantive dependencies are the grants mirror, grant binding, the `me`
  staging event, the source cache seeded from an operator workspace, release-strict
  ledgers with six human signature classes, and a coordinator-generated `handoff.json`.
- **The experiment** (§3.3, Appendix B): a contributor-shaped public-domain packet passes
  lint; fails owner-authority on the staging event alone; fails source-bind cold and passes
  once the cache holds the bytes; passes the quote audit; stops at `graph-approved`.
- **Rights.** Four scopes; bases only lawful-copy attestation, null, one free-text; per
  book: `private_processing` 86 approved, `quotation_publication` 28,
  `source_visual_publication` 4, `derived_diagram_publication` 0.
- **Release rail.** Six phases; lock acquired at `begin`, bound to `pointer_before`; the
  pointer write is a CAS on its etag; measured medians: target-verification 22.0 s,
  activation 0.8 s, live-verification 9.9 s; 199 layers, 222.9 MB; pointer 54 KB.
- **Contract enforcement.** `validatePacketTree` runs in the publish job, owner staging,
  and the contributor proof — never on the rail; 85 reconciled packets now carry
  production's `meta.json` and fail the four-field rule.
- **Control plane.** One directory on one machine; no daemon; leases for `book:<id>`,
  `shared:platform`, `shared:curation` (unused), `production`; archived for the first time
  today (Appendix B).

## B.3 Principals, the edge, and identity

### B.3.1 Principal classes

| Principal class | Held by | Authenticated where | May |
| --- | --- | --- | --- |
| `me` | the owner | Walgit (admin) and the edge (owner token) | everything; never delegated |
| `edge-hop` | the edge service only | Walgit (write, non-admin, trusted forwarder) | forward the principal the edge resolved; nothing else |
| **human steward** `<name>` | one person | the edge (bearer → principal) | push to their own `books/<slug>.git`; push reviews under their own principal (B.9); adopt, review, and propose curation on the owner's runtime when invited (B.12) |
| **agent** `<name>-agent` | that person's authoring agent | the edge (separate bearer) | push to the same book repository; **never** push a review, never publish, never be `me` |
| reader | anyone | — | read the site; fork the pipeline under Apache-2.0 |

The human/agent split is cl0347 §5's and is the load-bearing distinction of B.9: an
approval is only ever valid under a human principal, and an agent cannot obtain one.

### B.3.2 Multi-principal edge (D-6)

Configuration becomes one JSON variable, validated at startup exactly as the scalars are
today, and the listener starts only if every entry passes:

```json
WALGIT_EDGE_CONTRIBUTORS='[
  {"principal":"jane","slug":"on-liberty","active_token":"…","next_token":null,"kind":"human"},
  {"principal":"jane-agent","slug":"on-liberty","active_token":"…","kind":"agent"}
]'
```

Rules, each already present for the single principal and now applied per entry: reserved
principals (`me`, `edge-hop`) rejected; identifiers safe; every token distinct across the
whole set including the owner and hop tokens; `active`/`next` rotation per entry; a removed
entry is a revocation and its token returns 401 on the next request. `authenticate()`
resolves a bearer to `{kind, principal, slug, human|agent}`; `contributorTargets()` is
computed per resolved slug. The edge sets `X-Walgit-Principal` from the resolved principal
only, as today. `policy.json` per repository names `[me, <human>, <agent>]` for `main`
create/update and keeps force-push and delete owner-only.

**Merge gate.** The 27-case pytest matrix extended with: two principals resolve
independently; cross-principal push to the other's slug is 403; per-entry rotation; a
revoked entry's token is 401 while the other entry continues; an entry naming a reserved
principal fails startup; a duplicate token across entries fails startup. Then the live
matrix, then the first invited steward. No real principal is minted before both pass.

**Rejected:** a mounted ACL file (a new mount and secret path); numbered variable sets
(sprawl).

### B.3.3 Onboarding and revocation

Unchanged in shape from `06_walgit_token_minting_runbook.md`, generalised per entry: the
owner mints the human and (optionally) agent bearers, delivers them out of band into
mode-0600 credential files, adds the entries, redeploys the edge, runs the hostile-path
matrix, installs the repository policy as `me`, and only then delivers the URL. Revocation
removes the entry; the runbook's "old token 401" check becomes "this entry's tokens 401".
The runbook and `05_walgit_contributor_onboarding.md` are rewritten to the plural form.

## B.4 The packet contract, v2

The contract keeps everything it forbids today — `source-private`, `notes/source`, secrets,
manuscripts, symlinks, unknown artifacts — and changes four things.

### B.4.1 Authority-path allowlist (D-3)

The regex detector (`accepted|approved|passed` under any `review|approval|acceptance`
path) is replaced by an explicit allowlist of the keys that carry a reviewer's authority:

```js
const AUTHORITY_KEYS = new Set([
  "editorial_approval", "independent_approval", "independent_review_outcome",
  "semantic_distinctness_review", "decoder_acceptance", "aggregate_review",
  "approval_status", "reviewer_separation_exception",
]);
// an object under one of these keys with an approved/accepted/passed status, or any
// object carrying a `reviewer.identity`, is authority; a contributor packet may not carry it
```

`editorial_form_review.disposition: accepted` — an editorial classification the claim
ledger schema requires — is no longer mistaken for authority. Measured need: `on-liberty`'s
19 claims are all `accepted`, and the real `rem-01` packet stopped at eight files because
of this conflict. The allowlist is tested against every `approved|accepted|passed`
occurrence in all 86 workspaces before merge.

### B.4.2 `meta.json` (D-19, D-20)

The four-field rule becomes a closed schema:

```json
{"id":"…","title":"…","authors":["…"],"description":"…",
 "language":"en","coverImage":"assets/cover.jpg",
 "contributors":[{"name":"Jane Doe","role":"notes"}]}
```

`language` and `coverImage` are source fields the builder reads and production already
serves; admitting them is what makes the 85 reconciled packets conformant without a byte
change. `contributors` is the credit datum (C.12): self-declared, refused at lint if any
`name` equals an entry in `authors`, approved by the owner at the publish job, and — once
the principal registry exists — required to equal the registry's display name for the
pushing principal. `noteCount` stays builder-owned and is never in a packet.

### B.4.3 Copyright status on the candidate (B.7)

Each source-manifest candidate and each grant carries `copyright_status` and, where
applicable, `licence`; packet-lint validates the vocabulary.

### B.4.4 Curation payload (B.11)

The packet may carry `curation.json` — `{cluster_proposal, essence, synthesis, year,
kindred}` — validated against the shelves vocabulary at lint; the cluster is a proposal
until the owner approves it.

### B.4.5 Enforcement on the rail

`batch-release` and the release adapter call `validatePacketTree` on the fetched checkout
before composing a dossier, so the rail can no longer release a packet the publish job
would refuse. The grandfathered I369 dossiers are the recorded exception.

## B.5 Provenance, evidence, and the adoption bridge

### B.5.1 The observation event (D-1)

When the publish job — run by the owner or an invited steward on the owner's runtime —
fetches a packet pushed by a non-owner principal, it appends:

```json
{"kind":"walgit/contributor-packet-observed","presentation_id":"on-liberty",
 "principal":"jane","walgit_sha":"<40 hex>","packet_sha256":"<64 hex>",
 "source_corpus_sha256":"<64 hex>","repository":"books/on-liberty.git"}
```

`event_id = sha256(canonicalJson(identity))`; appended to the book's hash chain;
idempotent on re-fetch; refuses `me` and `edge-hop` as principal. It asserts observation —
*this principal's bytes at this SHA were fetched by the job* — and never authority. It
preserves the property the `me` staging event exists for: a later force-push cannot
silently replace what was published, because the chain names the SHA.

`assertOperatorPacketOwnerEvidence` gains a provenance class: `owner` requires the `me`
staging event as today; `contributor` requires the observation event with matching
`packet_sha256` and a principal present in the registry (B.9). Which class applies is
selected by the packet's principal class and the candidate's `copyright_status`; under DA
the contributor class is enabled only for `public_domain_edition` candidates.

### B.5.2 Registry kind (D-7)

```ts
kind: "registry/book/walgit", fields: {
  presentation_id, repository, principal, walgit_sha, packet_sha256, observed_at,
  status: "observed" | "adopted" | "refused" | "retired", status_reason,
  adopted_workspace_root: relative-path | null }
```

A book that exists only as a packet has a registry identity before adoption; `bookops
fleet` lists it; a refusal names it. The migration inventory's entries migrate to this kind.

### B.5.3 Adoption

`bookops migrate adopt --from-walgit <slug>@<sha>`: fetch (observation event) → register →
`adoptBaseline` on the local checkout, which allocates the attempt and epoch, takes the
book lease, re-runs the gates, stores observations, and projects `handoff.json` last.
Nothing a contributor pushes is ever trusted as authority; everything above
`graph-approved` is re-proven on the owner's runtime. This is D-9's operating mode (B.12).

## B.6 Source binding for public-domain editions (D-2, D-11)

### B.6.1 What was proven today (P4-b, Appendix B)

For `on-liberty` (Standard Ebooks 2017, CC0): the exact libgen copy re-acquired by its
recorded md5 reproduces the manifest candidate digest `760b6656…`; plibrary's ingest
reproduces all 15 intermediate units byte-identically under `ebooklib 0.20` against a
checkpoint recorded under 0.18; `build-source.mjs` then reproduces all 15 manifest files
and `corpus_sha256 06ecdb48…` exactly — after one fix (`7cb6114`): the rerun had bound the
*absolute path* of the workspace, so any run from another location failed on the path
string alone. **The chain is reproducible, and it is reproducible from outside the
workspace, which is exactly where the seeder runs.**

### B.6.2 The seeder

```js
seedCacheFromPublicSource({cacheRoot, manifest, candidate, fetchBytes, normalize})
// refuses unless candidate.copyright_status === "public_domain_edition"
// fetches candidate.public_source.url; refuses unless sha256 === candidate.sha256
// normalize = plibrary ingest under its uv.lock, then build-source at a recorded commit,
//             both versions written into the seed record
// verifies every unit digest and corpus_sha256 against the manifest (checkpoints:
//             chapters.json normalized_source.units[] and manifest.files[])
// seeds <cacheRoot>/<corpus_sha256> only on full match
```

The seed record — `{edition, url, sha256, plibrary_lock_sha256, ebooklib, build_source_commit,
unit_digests, corpus_sha256, seeded_at}` — is the public-edition registry (D-11 option D):
the second seed of the same edition verifies against it instead of re-running the chain.
Owner materialisation from the operator workspace stays as the fallback and as the only
path for in-copyright works.

**Two prerequisites are operational, not architectural:** plibrary's output root must be
overridable (its `BOOKS_DIR` is hard-coded; `ingest_epub` also fails its final bookkeeping
outside that root), and the seeder pins plibrary's `uv.lock` digest.

### B.6.3 The library is not the source of truth

The iCloud `epub_books` directory is 635 of 637 files dataless with no iCloud metadata
(Appendix B); it cannot be materialised on this machine by any tool. The architecture
therefore treats **the public-edition registry and the source cache** as the durable
sources for public-domain editions, and the owner's private cache as the source for
in-copyright works — never a synced directory.

## B.7 Rights model, v2

### B.7.1 Vocabulary

On every source candidate and mirrored on its grants:

```json
"copyright_status": "in_copyright" | "public_domain_work" | "public_domain_edition" | "open_licence",
"licence": {"identifier":"CC0-1.0","url":"…","evidence_reference":"source-private/14-15-uncopyright.md"} | null,
"basis": "documented_lawful_copy_user_or_organization_attestation" | "public_domain_edition_statement" | "open_licence_statement" | null
```

`public_domain_work` means the underlying work is out of copyright but this edition's
translation or apparatus may not be — the Cleary *Art of War* case; `public_domain_edition`
means the edition itself is free (Standard Ebooks' CC0). The distinction is per edition
because the corpus works from specific editions.

### B.7.2 Rules

| Status | `private_processing` | `quotation_publication` | `source_visual_publication` | `derived_diagram_publication` | redistribution constraint |
| --- | --- | --- | --- | --- | --- |
| `in_copyright` | required | required | required | required | prohibited |
| `public_domain_work` | required | required (the translation may be in copyright) | required | required | prohibited |
| `public_domain_edition` | recorded, auto-approved from the statement | not required | not required for the edition's own artwork | required (a project-drawn diagram is the project's, and needs its own decision) | **none** |
| `open_licence` | per licence terms | per licence terms | per licence terms | required | per licence |

The `intended_publication` block stays frozen with the manifest; `fd9837c` makes the
candidate scopes the living authority (a pending intent under a later-approved scope is
accepted; an intent claiming approval the scope lacks is refused).

### B.7.3 The first wave

21 pre-1930 books, 20 in the packet tier; 18 hold quotation approval; 17 are
paraphrase-first with zero quotes. All 20 packet-tier candidates are named files in the
library. `on-liberty` is the proven pilot; its manifest is re-recorded as
`public_domain_edition` with the CC0 evidence and no redistribution prohibition in Phase 1.

## B.8 The publish job, v2

Gate order is unchanged: `fetch-inspect` → `packet-lint` → `owner-authority` →
`source-bind` → `quote-audit` → `ledger-validation` → `milestone-derivation` →
`reconcileHandoff` → `assertNoActiveBlockers` → `releaseSeam`. What changes:

- **`packet-lint`** applies B.4 (allowlist, widened `meta.json`, copyright status,
  curation payload, credit guard).
- **`owner-authority`** selects the provenance class (B.5.1). The policy line that refuses
  every contributor packet becomes a policy *table*: `{principalClass, copyright_status}` →
  `refuse | contributor-provenance`. Under DA the table admits only invited human
  principals on `public_domain_edition` candidates; opening it later is an edit to the
  table, not to the job.
- **`source-bind`** tries the cache, then the seeder (B.6), then refuses naming the exact
  miss; it never accepts bytes from the packet.
- **`quote-audit`** is unchanged: contributor mode carries no owner evidence and the audit
  runs against the bound source. For a public-domain edition, quotation is permitted, so
  the audit has something to check — the lane is the verifiability lane.
- **Ledgers and milestone** are re-proven on the owner's runtime after adoption (B.5.3);
  contributor-carried signatures are refused by the allowlist and would be invalid under
  B.9 anyway.
- **Refusals** keep their durable form (`walgit-gate-refused` event, `blk-walgit-…`
  blocker, idempotent), and gain the principal in the payload.

What stays owner-only under every reading of DA: the release token, the `production` lease,
the rights registry, the cache seed for in-copyright works, and the shelf vocabulary.

## B.9 Reviews and attestation (D-10)

### B.9.1 Principal registry

An owner-maintained closed record, private to the runtime:

```json
{"principal":"jane","display":"Jane Doe","kind":"human","roles":["steward","reviewer"],"active":true,
 "consent":{"status":"approved","confirmed_at":"…","evidence_reference":"…"}}
```

`reviewer.principal` becomes required on every approval; `reviewer.identity` remains as
the display string but is no longer what independence is tested on. `validateApproval`
tests independence by principal; a `reviewer.principal` not in the registry, or with
`kind: agent`, is refused. The BookOps `event` contract gains `actor` (a principal) so
chains are attributable. The forged-gate incident — an agent writing
`"Remy (project owner)"` — becomes impossible to express validly.

### B.9.2 Walgit-anchored attestation

A review is a record pushed to `reviews/<slug>.git` (a separate repository, honouring
cl0347 decision #4 that signed reviews never enter `books/<slug>.git`) **under the
reviewer's human principal**. The record binds the artifact hashes it reviewed exactly as
today's approvals do. The publish job verifies: the review's SHA was pushed by that
principal (the edge's authenticated mapping plus the repository's policy), the principal is
registered as a reviewer, the hashes match the packet, and the principal differs from the
lead editor's. Agent principals have no write access to `reviews/*`.

This reuses the only authenticated identity the system has and needs no key distribution;
a stolen human bearer forges reviews until revoked, which is the same exposure as any bearer
and is mitigated by the proven rotation and revocation. SSH-signed approvals (`ssh-keygen -Y
sign` against an owner-held `allowed_signers`) remain an optional hardening for the owner's
own signatures.

### B.9.3 What this changes in the six signature classes

Nothing in their content or hash binding; everything in who may produce them. Coverage
`aggregate_review`, per-claim `independent_review_outcome`, the claim ledger's and
Welcome's `semantic_distinctness_review`, the profile's `editorial_approval` and
`independent_approval`, decoder acceptance, and the quote policy all become
`{principal, display, …}` and are validated against the registry. `welcome-gate.py`'s
constant is replaced by the invoking principal.

## B.10 The release rail: concurrency and growth

### B.10.1 Lock granularity (D-5)

Measured: the pointer write is 0.8 s of a ~55 s release; uploads go to a release-specific
prefix and cannot collide; live-verification reads per-book routing. The runner changes so
that `begin` records `pointer_before` but does not lock; `target-verification` runs
unlocked; **`activate` acquires the lock, re-reads the pointer, re-plans if it moved
(new `pointer_before`, same target prefix), performs the CAS, and releases**;
`pages-verification` and `live-verification` run unlocked; `closure` binds what actually
happened. The Worker's `lockBindsActivePointer` binds at activation time. Incident
semantics are unchanged: an incident inside the locked window holds the lock; outside it,
nothing holds anything.

**Rejected:** per-book locks with a pointer merge (a single JSON under concurrent writers is
a new failure class); the status quo (a 65-books-per-hour ceiling and an incident that
halts everything).

### B.10.2 Compaction (D-14)

`release-runner compact`, executed as a standard six-record release: server-side copy of
each book's winning layer into one consolidated prefix (doc 21 Q2), a Worker `compact`
endpoint that verifies the merged catalog and routing and shrinks the pointer under the
held lock (doc 21 B1), a soak period, and then — only under an explicit owner decision —
garbage collection of shadowed prefixes with the private records retained. Policy:
compact when `layers.length > 5`, or before any steward wave.

**Direction.** If D-5 lands, per-book prefixes (the pointer becomes `book_index` alone; a
release replaces one entry under CAS; rollback re-points one entry) make compaction a
retention policy rather than an operation. That is a larger Worker change and is planned
at G2, not assumed here.

## B.11 Discoverability (D-13, D-18)

Now: `uncategorized` joins `ROW_ORDER` so "Other Perspectives" renders as a shelf and a
steward's book is visible on day one.

Target: the packet's `curation.json` (B.4.4) is folded by the indexer into `_catalog.json`
next to `meta.json`'s fields; the frontend prefers API fields and keeps the bundled JSON
as an owner override that shrinks over time; the shelves vocabulary stays owner-controlled;
**cluster assignment is an owner approval taken under the `shared:curation` lease**, which
exists for exactly this and has never been acquired; `kindred` validates against the live
catalog at approval time. `primary_shelf_proposal` in the profile becomes the same
proposal validated as an enum (37 free-text values today, 4 valid). A `chat: on|off` flag
rides on the same payload so a steward's book can publish with chat off until reviewed
(D-18); chat cost is measured before it is designed.

## B.12 The control plane: locus and backup (D-9)

**Operating mode now — owner-mediated.** Stewards author packets and push; the owner (or
an invited steward *on the owner's runtime*) fetches, observes, adopts, runs every gate,
and releases. Leases, tokens, the rights registry, the private source cache, and the
`production` scope never leave the owner's machine.

**Architecture — evidence-bundle import.** A steward runs BookOps locally for the
authoring gates only (`mapped` → `private-authoring-complete`, draft strictness) and
exports an evidence bundle: the eight `HANDOFF_BOUND_FILES`, the observations and events
for that book's scope, and the reviews they pushed under B.9. The owner's runtime imports
it under the observation anchor (B.5.1), verifies each chain's predecessor links against
its own head for that scope, appends only when the predecessor is its head, and refuses
otherwise; then the release gates run on the owner's runtime. Per-scope linear chains and
content-addressed observations make this an append-or-refuse rule, not a merge. It is
gated on B.9, because a bundle is only as trustworthy as the principal that signed it.

**Rejected:** per-steward runtimes with full sync (leases cannot sync; the rights registry
must not); a hosted control plane (a new system against a deliberate no-daemon design).

**Backup — done today, Appendix B.** `.infinity-notes/bookops/` archived to
`~/backups/bookops-runtime/` with a manifest, a digest, and a rehearsed restore that
verifies every file and every event chain. Cadence: after every release and every rights
change, by the same post-release hook that bundles the repositories (B.14). Encryption
and the off-machine move are the owner's, as with the D6 bundles; the private source cache
is a separate confidentiality decision and is not included.

## B.13 Governance and distribution (DD, D-8)

Done today (`02d37d6`): Apache-2.0 at the root and in every published package, `NOTICE`,
`license` fields across the workspace, `CONTRIBUTING.md`, `GOVERNANCE.md`, and
`CORPUS_RIGHTS.md` — which separates the pipeline's licence from the published notes,
carries the four scopes and their public-domain extension, and quotes the preservation
tier's `non_claim` verbatim. The release-files gate now fails any public package without a
`LICENSE` or a `license` field.

Tooling reaches a steward through the public repository: the skills reference repository
scripts by path, so the repository checkout is the distribution. Publishing the skills
bundle as a package follows `07_sdk_export_governance` (owner, tier, consumers, test and
documentation obligations) and is a G3 item.

## B.14 Walgit server lifecycle (D-16)

Upstream the `smart.rs` change (buffered receive-pack, +44 lines with its test) so the
overlay becomes deploy-only; rebase the deploy overlay on demand. Keep
`auto_create_on_push`: creation is bounded by the edge's per-principal targets. A
post-release hook bundles both repositories and the runtime archive to the same
off-machine location and records the digests in the release journal. Sequence the
multi-principal edge deploy and I364's credential switch in one maintenance window.

## B.15 The first steward, end to end

1. The owner registers `jane` (human) and `jane-agent` in the principal registry with
   consent recorded, mints two bearers, adds two edge entries, redeploys, runs the matrix,
   installs `policy.json` for `books/on-liberty.git` naming `[me, jane, jane-agent]`.
2. Jane authors a packet for a `public_domain_edition` candidate (a Standard Ebooks
   title), with `meta.contributors: [{"name":"Jane Doe","role":"notes"}]` and a
   `curation.json` proposal; `contributor-proof.mjs` passes locally; she pushes under
   `jane` (her agent may push drafts under `jane-agent`).
3. The owner runs the publish job: lint passes (allowlist, widened meta, copyright
   status); the observation event is appended under `jane`; the seeder reproduces the
   edition and seeds the cache; the quote audit runs against real bytes; the job stops at
   `graph-approved` and records the refusal — expected, because the authoring gates are
   re-proven after adoption.
4. `bookops migrate adopt --from-walgit on-liberty@<sha>` registers and adopts; the
   coordinator runs the ladder; reviews are signed — the independent ones by a registered
   human principal other than Jane — and pushed to `reviews/on-liberty.git` under those
   principals; the credit is approved; the cluster proposal is approved under the
   `shared:curation` lease.
5. The publish job now passes to `release-eligible`; the runner releases with the
   observation event and the review SHAs in the plan's provenance; the parity audit reports
   `reproducible`; the Welcome page shows *John Stuart Mill* and beneath it *Notes by Jane
   Doe*; the book appears on its approved shelf without a frontend commit.

Every step above exists today except: the multi-principal edge (B.3.2), the allowlist and
widened meta (B.4), the observation event and registry kind (B.5), the seeder (B.6), the
vocabulary (B.7), the policy table (B.8), the registry and review repository (B.9), and the
curation payload (B.11). That list is Phase 1 of G3.

## B.16 Success criteria and verification — Walgit part

| Criterion | Verified by |
| --- | --- |
| Two edge principals served; cross-principal 403; per-entry rotation and revocation | pytest matrix (27 + new cases) and the live hostile-path matrix, both green |
| A contributor-shaped PD packet passes lint | `packet-contract.test.mjs`; the P4-a script re-run |
| The seeder reproduces `on-liberty` from a public URL and seeds the cache | seed record with digests equal to the manifest's; `source-cache.test.mjs` |
| A steward's PD packet publishes end to end | release chain with the observation event; parity `reproducible`; live Welcome with both bylines |
| An agent-principal approval is refused; a registered human's is accepted | `validate-ledgers.test.mjs`, `publish-from-walgit.test.mjs` |
| Pointer critical section under two seconds with a concurrent target-verification | release records' timestamps for two interleaved releases |
| The 85 packets pass `validatePacketTree` with no byte change | conformance report; parity unchanged |
| Runtime archive restorable | rehearsal record: 0 differing, 0 chain problems |
| Licence visible | `gh repo view … licenseInfo`; release-files gate green |

---

# Part C — BookOps: the book-type model

## C.1 Purpose, scope, non-goals

BookOps is the private control plane and the editorial pipeline it observes; in this
document "the BookOps system" means everything between a frozen source and a signed,
release-eligible packet: the milestone ladder and its predicates, the ledger schemas, the
section schema, the renderer, the heading contract, the decoder rubric, the reviewer model,
the coordinator and its agents, the reader-facing surface those choices imply, and the
campaign norms that are currently tribal knowledge.

Out of scope: the release protocol (Part B); anything that would weaken the four invariants
(A.5); a second node model for the five argument-shaped categories (D-12 rejects it).

## C.2 Current system, verified

Detail in the gaps document §3.7; the load-bearing facts:

- **BookOps observes, never defines.** `gate-catalog.ts` names eight
  `booklib:derive-milestone/*` predicates with their implementing files and invalidation
  inputs; five references across three files are the whole coupling to the book shape. Its
  record contracts are a declarative field-spec DSL, not hard-coded types.
- **The ladder.** `mapped` (shape-neutral) → `gap-accepted` (**argument-shaped**: per unit
  `concepts, claim_ids, reasoning, qualifications, objections, examples, evidence`; claims
  need ≥2 `reasoning_steps` and a `distinction_from_neighbors`; **chapter-shaped claims are
  rejected**) → `graph-approved` → `sections-authored` (concept 10 required fields, thread
  12) → `rendered` (fixed templates; `LANGUAGE_RULES` en/ko) → `decoder-accepted`
  (`DIMENSIONS`: concept 5, thread 6) → `private-authoring-complete` → `release-eligible`.
- **`book-profile.json` is the declaration home that already exists** — `source_scale`,
  `thread_planning_band` or `thread_exception`, `welcome_path_minimum`,
  `visual_obligations`, `formal_content_obligations`, `primary_shelf_proposal` — doubly
  reviewed and hash-bound, but landing at `graph-approved`, after `gap-accepted` has
  already demanded an argument-shaped coverage ledger.
- **Free-text declarations drift.** `primary_shelf_proposal.shelf_id`: 37 distinct values,
  4 matching a cluster id. `schema-runtime.mjs` is a generic closed-subset JSON Schema
  executor and is the natural host for a closed type vocabulary and per-type schemas.
- **Ledger neutrality is partial.** `sourceUnitMap`, `sourceBinding`, `visualInventory`,
  and the reviewer/approval shapes are neutral; `coverageLedger` and `claimLedger` are
  argument-shaped down to their predicates.
- **Coupling.** 46 non-test files: booklib 18, book-rewrite 6, frontend 6 source
  components plus pages, walgit-publish 6, bookops 3, note-processor 3, worker 2,
  release-ops 1 (a test helper). Walgit and the rail are shape-free; the frontend degrades
  rather than breaks (the concept dictionary returns null with no concepts, the thread
  breadcrumb off a thread); the hard platform seams are the closed union
  `type?: 'concept' | 'thread'` and `GET /api/books/:bookId/concepts`.
- **Review workload.** 30 workspaces scored, 2,479 notes, mean 83 per book, ~450 dimension
  judgments per book with written rationale. Authoring is not the constraint: 29 books were
  lead-approved in roughly 53 hours.
- **Tribal knowledge.** The campaign record lists norms no gate enforces — `gate-apply.py`
  silently deletes coverage concepts absent from the inventory (85% of leviathan's would
  have gone), thread and concept names must be disjoint, no path separators in names, three
  schema traps, set-equality bindings — and names fabricated quotations as the dominant
  defect class that "nothing in the machine contract checks for at any phase".

## C.3 The type axis

### C.3.1 Vocabulary

A closed enum, validated by `schema-runtime.mjs`:

| `book_type` | Corpus (first-pass, owner-confirmable) | Node model |
| --- | --- | --- |
| `treatise` | political theory, philosophy — 40 | argument (concept + thread) |
| `analysis` | economics, finance — 39 | argument |
| `practice` | craft, method, business — 27 | argument |
| `formal` | science, mathematics — 21 | argument |
| `history` | narrative history — 18 | argument |
| `narrative` | fiction — 1 (`the-little-prince`) | **node kinds** (C.8) |

`default` remains a legal value meaning "today's contract exactly", so every existing book
is unchanged until it is deliberately re-typed. The five argument-shaped values differ from
each other only in their additive sections, rubric dimensions, and obligations (C.6, C.7);
`narrative` differs in its node model.

### C.3.2 Declaration (D-4)

`book_type` is a required field on `book-profile.json`, and **profile creation moves before
`gap-accepted`** so the gate that first varies by type can read it. The gate catalog's
`gap-accepted.invalidationInputs` gains `book-build/book-profile.json`. The eight-hash
`reviewedArtifactHashes` set is unchanged (the profile is already in it).

**Rejected:** `source-manifest.edition.book_type` — the manifest is frozen and its hash is
bound into every ledger, so typing an existing book would re-fingerprint all of them; a new
`book-type.json` — a ninth bound artifact in `HANDOFF_BOUND_FILES`, the packet contract,
and `reviewedArtifactHashes`. This supersedes doc 15's D2 (`book-config.json`), which is
correct for a single-owner generator and wrong for a contributor who must declare the type
in the reviewed profile.

### C.3.3 Propagation

`book_type` reaches every consumer that varies by it, and no others:

```
book-profile.json.book_type
  ├─ validate-ledgers   → per-type coverage/claim schema selection (C.5)
  ├─ validate-notes     → requiredHeadings(language, type, bookType) (C.6)
  ├─ gen-book           → renderer selection by the same key (C.6)
  ├─ decoder-review     → DIMENSIONS[bookType][noteKind] (C.7)
  ├─ derive-milestone   → predicate selection at gap-accepted / sections-authored (C.5)
  ├─ meta.json          → served, so the reader surface can vary (C.9)
  └─ packet-contract    → lint validates the enum and the profile's presence
```

## C.4 What is invariant and what varies

The variance table is the spine of this part. "Invariant" means identical for every type;
"parameterised" means the same record with type-selected content; "type-specific" means a
different record or predicate.

| Element | Classification | Notes |
| --- | --- | --- |
| `sourceUnitMap` | **invariant** | identity, classification, heading, synopsis, role, visual refs, relationships — every unit, every type |
| `sourceBinding`, `corpus_sha256` | **invariant** | and now location-independent (`7cb6114`) |
| `visualInventory` | **invariant** | the second question (C.12) is added for every type |
| `reviewer`, `approval`, `artifactApproval`, `reviewedArtifactHashes`, `reviewerSeparationException` | **invariant** | plus `principal` (B.9) |
| coverage record | **parameterised** | argument types keep `coverageLedger`; `narrative` uses `scene-ledger` — both name every unit and reason every exclusion |
| claim record | **parameterised** | argument types keep `claimLedger`; `narrative` uses a reduced `theme-ledger` plus `entity-inventory` |
| graph skeleton | **parameterised** | `threadSkeleton` for argument types; `arc-skeleton` for `narrative` |
| `bookProfile` | **invariant shape, type-selected obligations** | gains `book_type`; `thread_planning_band` becomes `graph_planning_band` |
| section schema | **parameterised** | concept/thread for argument types; character/setting/scene/motif/theme for `narrative` |
| heading contract | **parameterised** | `requiredHeadings(language, type, bookType)` (C.6) |
| renderer | **parameterised** | template set selected by the same key |
| rubric `DIMENSIONS` | **parameterised** | per type and per node kind (C.7) |
| the eight milestones | **invariant** | same names, same order, same meaning; only two predicates read the type |
| `rendered` byte identity | **invariant** | |
| release closure | **invariant** | quote audit, identity match, decoder realization |
| BookOps records, leases, events | **invariant** | the control plane never learns the type |

## C.5 Per-type ledgers

`schema-runtime.mjs` gains a `$defs` set per type; `validate-ledgers` selects by
`book_type` and the predicates follow:

- **`stageMapped`** — unchanged for every type.
- **`stageGapAccepted`** — for argument types, today's predicate exactly. For `narrative`,
  the same guarantees over different fields: every unit present, every exclusion reasoned,
  `review_status: independently_reviewed`, and per unit `scenes, characters, motifs,
  theme_claims, evidence` instead of `concepts, claim_ids, reasoning, qualifications,
  objections`. The rule that rejects "topic/chapter-shaped placeholder" claims is
  **argument-type-specific**, because for a novel a chapter-shaped scene is the honest unit
  — this is the single most important consequence of the probe.
- **`stageGraphApproved`** — argument types validate `claimLedger` + `threadSkeleton`;
  `narrative` validates `theme-ledger` + `arc-skeleton` + `entity-inventory` with the same
  independence and hash-binding rules.
- **`stageSectionsAuthored`** onward — the same set-equality reconciliation against
  whichever section schema the type names.

## C.6 Sections, renderer, and the heading contract

The canonical contract that I359 established becomes keyed by three axes, with `default`
equal to today's contract so no existing book changes:

```js
export function requiredHeadings(language, type, bookType = "default") { … }
```

Per-type additions over the common core (concept: *Examples in the Book* / *Boundaries and
Common Confusions* / *Why the Book Needs It* / *Source References*; thread: *How the
Argument Works* / *Evidence and Cases* / *Limits and Counterpressure* / *What Follows* /
*Connections* / *Source References*):

| `book_type` | Concept page adds | Thread page adds |
| --- | --- | --- |
| `treatise` | *Where Thinkers Differ* (required `boundaries[]` naming rival positions) | *Objections and Replies* |
| `analysis` | *Mechanism and Conditions* | *Evidence and Identification* |
| `formal` | *Formal Statement* (display math), *Worked Example* | *Derivation*, *Assumptions and Scope* |
| `history` | *Period and Setting* | *Historiographical Dispute* |
| `practice` | *How to Apply It*, *Failure Modes* (promoted from optional) | *When It Does Not Work* |
| `narrative` | replaced — see C.8 | replaced |

The I359 load-time guard runs per book type, so the bilingual parity subset can never
diverge from any type's contract. `gen-book.mjs` selects its template set by the same key;
the renderer stays a pure function of the section records.

**This is where R5's category-canonical styles land**, and `formal` is also where the
corpus's 910 inline math spans and 2 display blocks get a slot that asks for the formal
statement rather than leaving it inline.

## C.7 Rubric and reviewer model

`DIMENSIONS` becomes `DIMENSIONS[bookType][nodeKind]`, defaulting to today's five and six:

| Type | Concept dimensions | Thread dimensions |
| --- | --- | --- |
| `default`/`analysis`/`practice`/`history` | definition, operation, source_grounding, boundaries, book_role | claim, reasoning, source_grounding, qualification, consequence, connections |
| `treatise` | + `rival_positions` | + `objections` |
| `formal` | + `formal_statement` | + `derivation` |
| `narrative` | see C.8 | see C.8 |

A type-specific section that no rubric dimension scores is a section nothing checks the
quality of; adding the section and the dimension is one change, tested together.

Reviewer identity is B.9's registry and attestation: independence by principal, agent
principals invalid, `welcome-gate.py`'s constant replaced by the invoking principal.
Capacity — ~450 judgments per book — is why D-15 puts stewards on reviews first.

## C.8 The narrative model (DC, D-12)

### C.8.1 What the probe showed

Both expressions were built against the real source and are recorded under
`examples/the-little-prince/book-build/probes/` (private; Appendix B).

**Templates-only.** Reading paths survive (they are already questions), motif-shaped
concepts survive, thematic root claims survive. What breaks: a **character** has no node —
*the fox* must become the concept *Taming*, *the king* must become *Reasonable Authority*,
and the aviator has no home at all; a **scene** cannot be a claim, because the gate rejects
chapter-shaped claims, so the 27 chapters exist only as `source_chapter` frontmatter; an
**arc** has no node; and the rubric asks a character page for its *operation* and a scene
for its *qualification*. Coverage still holds — what is lost is honesty, not accountability.

**Node kinds.** 15 characters, 5 settings, 7 motifs, **27 scenes covering every substantive
unit**, 4 arcs, and 8 surviving thematic claims. The generated artifacts verify the
invariants directly: `invariant_every_substantive_unit_in_a_scene: true`,
`invariant_every_scene_evidence_bound: true`, `theme_claims_resolve_to_ledger: true`.

### C.8.2 The model

Node kinds: `character`, `setting`, `scene`, `motif`, `arc`, `theme`. Records:
`scene-ledger` (coverage), `theme-ledger` (the reduced claim ledger), `entity-inventory`
(characters, settings, motifs), `arc-skeleton` (the graph). Rubric: character
(identity, agency, change, source_grounding); scene (setting, action, consequence,
source_grounding); motif (recurrence, meaning, source_grounding); theme (today's five).
Pages render as the probe's samples do — a character page with *Who They Are*, *What They
Want*, *How They Change*, *Where They Appear*, *Themes They Carry*, *Source References*;
a scene page with setting and characters in its frontmatter, *What Happens*, *What
Changes*, *Motifs*, *Themes in Play*, *Source References*.

Every invariant holds: every unit in a scene, every scene evidence-bound to its locator,
named human signatures, deterministic render.

### C.8.3 Scope discipline

`narrative` has one book. The vocabulary value ships with the type axis so narrative books
are identifiable and excluded from the wrong templates; **the model itself is a separate
gated issue** with `the-little-prince` as the pilot, triggered by a second narrative
intake. This is the honest reading of "decide from evidence": the evidence says the model
is needed and says nothing about when.

## C.9 The reader surface

`NotePreview.type` opens from the closed union `'concept' | 'thread'` to a registered
vocabulary validated against the type's node kinds; `parseNote` keeps the frontmatter
`type` and adds nothing. `GET /api/books/:bookId/concepts` becomes
`GET /api/books/:bookId/nodes?kind=<kind>` with the old path retained as an alias that
maps to `kind=concept` (the frontend's `fetchConcepts` is its only caller). The concept
dictionary becomes a **node dictionary** whose panel title and facets come from the book's
type — "Concepts" for argument types, "Cast and Motifs" for `narrative` — and which
already returns null when its kind is absent. The thread breadcrumb generalises to a
**graph breadcrumb** driven by the type's parent relation (`parent` for threads, arc
position for scenes). Chat starters select the type's primary node kind.

None of this is required by the five argument-shaped types; it is the cost of `narrative`,
which is why C.8.3 defers it with the model.

## C.10 Historical drift (B5)

65 concept and 113 thread heading signatures exist; the current renderer accounts for about
half of live pages. Disposition, decided per cluster rather than wholesale:

- **Retire** — legacy vintages with no semantic content (`Key Examples | Why It Matters`,
  `The Argument | Source References`): grandfathered, re-rendered only when a book is
  otherwise re-authored.
- **Map to a type** — clusters that are unrecognised type signal: `Definition and Mechanism
  | Appropriate Use | Boundary With Neighboring Models` → `practice`; `Visual Reasoning in
  Words` (66 threads) → a `formal`/`narrative` visual obligation; `Source Perspectives`,
  `Argument Map`, `Place in the Whole` → `treatise`/`history` variants.
- **Grandfather** — everything else, reported by `bookops fleet` so the debt stays visible.

Type templates are **required for new intake and for any book in a re-authoring wave, and
grandfathered elsewhere** (D-3 of doc 25's register, restated): requiring them everywhere
would turn a bounded design change into a 10,300-page rewrite; recommending them without a
gate is how 65 signatures happened.

## C.11 Stewards in BookOps (D-15)

**Reviewers first.** A steward with a registered human principal reviews books the owner's
fleet authored: `decoder-review.mjs` prepare → validate → apply already models this, and
B.9 makes the signature attributable. This adds capacity exactly where the constraint is
and needs no conveyor.

**Note writers second.** A steward runs the pipeline locally to
`private-authoring-complete` under draft strictness and exports the evidence bundle
(B.12). The prerequisite is that the conveyor's tribal knowledge becomes machine-checked:
each norm in the campaign record becomes a `validate-ledgers` rule or a gate check —
coverage concepts must survive into the inventory (no silent pruning), thread and concept
names disjoint, no path separators, the three schema traps, set-equality bindings, and the
quotation audit promoted from a triage script to a gate input. Each is already stated
precisely enough to test.

**Signers last**, when B.9 and B.12 are both in place.

## C.12 The four editorial concerns (R5)

1. **Author byline and contributor credit.** The renderer already emits the author byline;
   58 packet-tier books have it locally and unreleased. `meta.contributors` (B.4.2) adds a
   second line — `*Notes by Jane Doe*` — an About "Contributors" section, and optionally the
   feed card. The byline gate validates both lines so vintage drift cannot recur. The 86
   packet-tier books gain `contributors: [{"name":"Infinity Notes editorial","role":"notes"}]`
   in the same re-render, with the owner named where he chooses.
2. **Welcome organisation and linked overviews.** `welcome.summary` is a free-form markdown
   array; the alias form `[[Target|label]]` is used 16,088 times across 85 books; the
   Welcome page is not decoder-reviewed and `paths_fingerprint` covers `reading_paths`
   only — so authoring linked overviews needs no fresh human review, while re-cutting paths
   does. Numbering the reading paths is a renderer change. Standard: every core concept or
   argument named in the overview links on first mention; a floor of roughly one link per
   40–60 words and an overview well above today's 106-word median.
3. **Category-canonical styles.** C.6 and C.7.
4. **Editorial diagrams (D-17).** Diagram sources are text (`D2`) under
   `book-build/diagrams/<id>.d2`; a pinned single-binary renderer emits PNG/WebP into
   `assets/`; provenance records the spec digest and the tool version; rights is
   project-authored. This fits the packet's raster-only rule, the verbatim-assets policy,
   and doc 08's "reviewed renderer" requirement without a headless browser. The visual
   inventory gains its second question — *would this concept be better explained by a
   diagram we draw?* — which has never been asked of the corpus. Blocked on one
   `derived_diagram_publication` approval for a pilot book (doc 15 D1).

## C.13 Success criteria and verification — BookOps part

| Criterion | Verified by |
| --- | --- |
| Every book declares a type; unknown or missing type is refused at `gap-accepted` | `validate-ledgers.test.mjs` |
| Every existing book passes unchanged under `book_type: default` | full `derive-milestone` sweep over `examples/`, before and after |
| A second-type book passes `derive-milestone --release` with type-specific ledgers, headings, and rubric | one `treatise` pilot end to end |
| The I359 guard holds per type | `validate-notes.test.mjs`, `validate-bilingual.test.mjs` |
| A type-specific section is scored by a rubric dimension | rubric fixture per type |
| The narrative model preserves the invariants | the probe's `comparison.json`: every unit in a scene, every scene evidence-bound, theme claims resolve |
| Reader surface degrades cleanly for a type without concepts or threads | `note-processor`, worker route, and frontend tests |
| Conveyor norms are machine-checked | one test per norm; the campaign scripts retired or wrapped |
| Byline and credit on all 86 packet-tier books; overview link floor met | byline gate; a link-density report over the live capture |

---

# Part D — Migration and open decisions

## D.1 Sequence

**Phase 0 — shell and safety** (four of six items done today, Appendix B): runtime
archive; licence and community documents; manifest-drift rule; relocatable source binding;
source-library status recorded (materialisation **blocked on the machine**); packet-contract
conformance measurement.

**Phase 1 — Walgit**, in dependency order: widened `meta.json` and the authority allowlist
(B.4) → observation event and registry kind (B.5) → rights vocabulary (B.7) → seeder (B.6)
→ multi-principal edge (B.3.2), paired with I364's credential switch in one window →
principal registry and attestation (B.9) → curation payload and visible default shelf
(B.11) → lock granularity (B.10.1) → compaction (B.10.2) → contributor credit (C.12.1).

**Phase 2 — BookOps**: type declaration (C.3) → per-type ledgers (C.5) → headings and
renderer (C.6) → rubric (C.7) → conveyor norms as validators (C.11) → drift disposition
(C.10). The narrative model and the reader surface follow a second narrative intake.

**Phase 3 — editorial waves**: Wave 0 (the 60-page unreleased delta: 58 bylines, 52 covers)
→ Wave 1 (numbered paths, byline gate, `meta.language` backfill) → Wave 2 (linked overviews
across 86 books) → the diagram pilot.

The two parts are independent after Phase 0; Phase 3's Wave 0 and Wave 1 need nothing from
either and can run first for their own sake.

## D.2 Compatibility and rollback

Every change in Part C is additive behind `default`; a book that declares no type behaves
exactly as today, which is what makes a 146-book corpus safe to carry. Every change in Part
B is behind either a policy table (B.8), a configuration entry (B.3.2), or a new verb
(B.10.2); the existing owner path is untouched and remains the fallback. The release chain's
six records, the parity audit, and the preservation tier's `non_claim` are unchanged.

## D.3 Risks

| Risk | Mitigation |
| --- | --- |
| The seeder's chain drifts with a tool upgrade | the seed record pins `uv.lock`, `ebooklib`, and the `build-source` commit; the public-edition registry means a drifted rerun is caught by comparison, not trusted |
| Narrowing the authority allowlist admits an approval it should not | tested against every `approved\|accepted\|passed` occurrence in all 86 workspaces before merge |
| The lock change regresses resume or rollback | staging crash tests at each boundary; the global-lock path stays behind a flag until an exact rerun proves out |
| The edge change regresses containment | the extended pytest matrix and the live hostile-path matrix are the merge gate; no principal minted before both pass |
| Review capacity binds under DA | stewards on reviews first (D-15); the workload is reported per book |
| The type axis is mistaken for a rewrite mandate | `default` is a legal, unchanged type; drift is grandfathered and reported |
| The source library stays unavailable | the public-edition registry and the cache are the durable sources; in-copyright recovery (I351) is re-planned against a restored library |

## D.4 Decisions that remain the owner's

1. **Deletion of shadowed R2 layers** after a compaction soak (D-14). The standing rule
   forbids deleting R2 objects; compaction's storage benefit needs an explicit exception
   with a retention policy.
2. **The encrypted off-machine location** for the runtime archive, and whether the private
   source cache (84 MB of source bytes) joins it.
3. **The maintenance window** pairing the multi-principal edge deploy with I364's
   credential switch.
4. **The first steward's identity and consent**, and whether their agent principal is
   minted at the same time.
5. **Restoring the source library** — from another device, iCloud.com, or re-acquisition —
   which unblocks I351's 53 high-confidence matches; and the two partial matches
   (`house-of-rothschild` volume 2 only, `complete-conversations-with-god` book 1 only) and
   five with no candidate.
6. **`derived_diagram_publication` for a pilot book** (doc 15 D1), which unblocks C.12.4.
7. **Category assignment** for the 146 books once the vocabulary is ratified — an editorial
   judgment, as cluster assignment was.

---

## Appendix A — Evidence register

| Claim | Evidence |
| --- | --- |
| Contributor lane walked once, refused, revoked | `.infinity-notes/bookops/walgit-contributors/rem-01/…` dossier, two refusal records |
| The residual is provenance + cache seed | gate walk in a temp root, gaps document §3.3 |
| Containment proven in production | staging matrix 10/10; production 8 + 18 assertions, 2026-09-01 |
| Signing is a string | `ledger-schema.json` `reviewer`; `welcome-gate.py:28`; no key material |
| A gate was forged | `tasks/plib_canon_authoring_campaign.md:226` |
| Fabrication is the dominant defect | same record, lines 137–160; `audit-quotes.py` is triage, not a gate |
| Ladder and coupling | `gate-catalog.ts`; 46 non-test files |
| Ledger neutrality is partial | `stageGapAccepted` field list; `ledger-schema.json` `$defs` |
| Narrative mismatch and the model | `book-build/probes/comparison.json` (Appendix B) |
| Reproducibility | `.infinity-notes/bookops/source-library/p4b-on-liberty.json` |
| Library not cloud-backed | `.infinity-notes/bookops/source-library/materialisation-status.json` |
| Rail timings and growth | 12 releases' six records; 199 layers, 222.9 MB; pointer 54,437 bytes |
| Curation is code | `release-ops/src/curation.ts` imported only by the migration inventory; `home.tsx` `ROW_ORDER` |
| 85 packets non-conformant | reconcile journal: 85 of 85 had `meta.json` replaced |
| Review workload | 30 workspaces, 2,479 notes, ~450 judgments per book |

## Appendix B — Execution record, 2026-09-05

Performed while this document was derived; each item is verifiable from the artifact named.

| Item | Outcome |
| --- | --- |
| Documentation committed | `188a9be` (I368/I369 records + the contributor manual), `47e376d` (I349 opening set) |
| **Control-plane archive** | Final: `~/backups/bookops-runtime/bookops-runtime_2026-09-06T0012Z.tar.gz`, 49,944,421 bytes, 13,241 files, `sha256 1eb17d3db301ecfd…`, taken from a quiescent tree; manifest beside it; `corpus-audit/` excluded; source cache excluded (a separate confidentiality decision, D.4.2). Earlier snapshots retained |
| **Restore rehearsal** | **verdict `restorable`**: 13,241 files restored, **13,241 byte-identical**, 0 differing, 0 missing, 0 extra; **150 event chains, 347 events, 0 chain problems**; 3,374 JSON records parse. Rehearsal record beside the archive |
| **Licence and community shell** | `02d37d6`: Apache-2.0 at root and in 7 published packages, `NOTICE`, `license` on all 10 manifests (2 relicensed from MIT while no outside contribution exists), `CONTRIBUTING.md`, `GOVERNANCE.md`, `CORPUS_RIGHTS.md`; the release-files gate extended and taken RED → GREEN |
| **Manifest-drift rule** | `fd9837c`, test-first: a pending intent under an approved scope is accepted; an intent claiming approval the scope lacks is refused, naming the overclaim; booklib 343 → 344 green |
| **Relocatable source binding** | `7cb6114`, test-first: the finalized rerun bound the absolute path, so verification from any other location failed on the string alone; now compared as the book-relative `book-build/source-private` tail |
| **P4-b reproducibility** | Copy re-acquired by pinned md5 → manifest candidate digest `760b6656…` ✓; plibrary **15/15 units byte-identical** under `ebooklib 0.20` against a checkpoint recorded under 0.18; `build-source` reproduced **15/15 manifest files and `corpus_sha256 06ecdb48…`** from a temporary location. Record: `source-library/p4b-on-liberty.json` |
| **Narrative probe** | `book-build/probes/`: `node-kinds/{scene-ledger,arc-skeleton,entity-inventory}.json`, two sample pages, `templates-only.md`, `comparison.json`. 27 scenes, every substantive unit covered, every scene evidence-bound, theme claims resolve. Private (gitignored) |
| **Source library** | 637 files, **635 dataless with no iCloud metadata**; `brctl` reports "Client zone not found"; all 20 PD materialisation attempts failed. Recorded in `source-library/materialisation-status.json` |
| **I351 match list** | `source-library/preserved-matches.json`: **53 high, 2 review** (Rothschild vol. 2 only; Conversations with God book 1 only), **5 none** (three `age-of-thinking` editions, `mastra-guidebook`, `what-is-power` — its only candidate was a different Han title) |

Full test sweep at the close of the day, all green, zero failures: booklib **344**,
book-rewrite **211**, walgit-publish **191**, release-files **1**, skill contract **21**,
bookops **151**, release-ops **123**, worker **127**, frontend **157**, note-processor
**30**, markdown **39** — **1,405 cases**.
