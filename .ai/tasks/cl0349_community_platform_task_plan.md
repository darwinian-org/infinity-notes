<!-- ABOUTME: I349 G2 — the implementation and testing plan for the community platform, task by task, with test-first targets and acceptance evidence. -->
<!-- ABOUTME: Opens with three findings from the implementation investigation that reorder the sequence, including a live defect that destroys human review evidence on every re-render. -->

# I349: Community platform — task plan

**Status**: G2 draft; D-21 and D-22 decided (option A each, 2026-09-06); implementation under way
**Created**: 2026-09-05
**Issue**: I349 · G1 passed 2026-09-05
**Architecture**: `../analyses/cl0349_community_platform_target_architecture.md` (Parts A–D)
**Evidence**: `../analyses/cl0349_community_platform_gaps_remediation_strategy.md`, `25_plan1_community_platform_task_strategy.md`
**References**: [analyses/cl0349_community_platform_target_architecture.md, analyses/cl0349_community_platform_gaps_remediation_strategy.md, analyses/15_corpus_editorial_standards_strategy.md, tasks/25_plan1_community_platform_task_strategy.md, tasks/plib_canon_authoring_campaign.md, scripts/booklib/render-notes.mjs, scripts/booklib/validate-ledgers.mjs, scripts/booklib/derive-milestone.mjs, scripts/booklib/ledger-schema.json, scripts/booklib/schema-runtime.mjs, scripts/booklib/decoder-review.mjs, scripts/book-rewrite/gen-book.mjs, scripts/book-rewrite/validate-notes.mjs, scripts/walgit-publish/packet-contract.mjs, scripts/walgit-publish/bookops-events.mjs, scripts/walgit-publish/owner-rights.mjs, scripts/walgit-publish/source-cache.mjs, scripts/walgit-publish/stage-packet.mjs, scripts/walgit-publish/batch-release.mjs, scripts/bookops-campaign/decoder-accept.py, packages/bookops/src/evidence/gate-catalog.ts, packages/release-ops/src/runner.ts, packages/worker/src/indexer.ts, packages/note-processor/src/types.ts]

---

## 0. What the implementation investigation changed

Three findings, each measured, reorder the sequence the architecture assumed.

### 0.1 A re-render invalidates decoder acceptance — by design, and it prices every wave

`render-notes.mjs` writes a freshly generated mechanical report over
`book-build/validation-report.json`, so the `decoder_acceptance` block that
`scripts/bookops-campaign/decoder-accept.py` writes after human review does not survive a
re-render. Proven in a temporary copy of `a-history-of-religious-ideas` (79 accepted
notes): `BEFORE: acceptance: true` → `AFTER: acceptance: false`.

**This is intentional, not a defect.** `render-notes.test.mjs` has asserted it since
commit `3f28feb` ("eliminate evidence fabrication"): *"a fresh render must drop prior
decoder acceptance so stale evidence cannot survive."* Re-rendering can change any note, so
prior acceptance is presumptively invalid and must be re-earned rather than inherited.
An earlier draft of this plan called it a live defect and proposed preserving the block;
that was wrong, and the correction is recorded here rather than silently dropped.

The consequence for this plan is a cost, not a bug fix: **every editorial wave must
re-accept afterwards.** For a book that holds `decoder-rubric-scores.json`, that is
mechanical — `decoder-accept.py` re-reads the scores and refreshes the note hashes. For a
book without scores there is nothing to re-accept from. Measured:

| | Books | Holds rubric scores |
| --- | --- | --- |
| Derive `release-eligible` | 28 | 27 |
| Blocked | 58 | 1 (`the-communist-manifesto`) |

So a wave that re-renders the 28 currently-good books must re-accept 27 of them
mechanically, and one (`bayesians-versus-frequentists`, which has an acceptance block but
no scores) would need human review to return to where it is now. That is the real price of
Waves 1–3 and it belongs in their tasks.

### 0.2 Only 28 of 86 packet-tier books derive `release-eligible`

Measured by running `derive-milestone --release` over all 86
(`.infinity-notes/bookops/corpus-audit/packet-tier-milestones.json`):

| Derived state | Books |
| --- | --- |
| `release-eligible` | **28** |
| `rendered`, blocked at `decoder-accepted` | 57 |
| `decoder-accepted`, blocked at `private-authoring-complete` | 1 |

And the correlation is exact: **the 28 that derive release-eligible are precisely the 28
whose local workspace is byte-identical to production** — the books the byline migration
did not re-render, and so the only ones whose acceptance survived. For the other 58 the
re-render dropped an acceptance that, for all but one of them, had never existed: decoder
review arrived with the plib-canon campaign, and
only 28 books have `decoder-rubric-scores.json` at all, and 55 have neither rubric scores
nor an acceptance block. Those 55 predate the gate. They are live because they were
published through the retired wave path, and I369 placed them on the rail with an
explicitly grandfathered dossier (`basis.rule: "I369 grandfather: …"`), which asserts
`milestone: "release-eligible"` rather than deriving it.

So the corpus's release-eligibility is, for two thirds of the packet tier, asserted rather
than proven. That is a true statement about the system today and the plan must not paper
over it.

### 0.3 Wave 0 as written cannot run

Doc 15 (S1) and doc 25 describe Wave 0 as "release the existing delta — no authoring, no
review, a ~1-hour rail operation". The delta is real and unchanged (86 books compared, 60
pages differing: 56 books Welcome-only, 2 Welcome+About, 28 identical). But **all 58 books
carrying that delta are blocked at `decoder-accepted`**, so no honest release path exists
for them today without a decision. §3 states the options.

---

## 1. Objective and success criteria

The objective is Part A §A.2's R1–R6, delivered through the architecture. G3's criteria are
in the I349 page and Part A §A.4. This plan adds the criterion that governs every task:

> No task ships that weakens an invariant (Part A §A.5), and no task ships without a test
> that fails before it and passes after.

---

## 2. Implementation strategy

Five principles, each chosen against the measured state above.

1. **Re-acceptance before waves.** W-1 and W-2 precede the editorial waves, because every
   wave re-renders and a re-render invalidates acceptance by design.
2. **`default` preserves the corpus.** Every schema and contract change is additive behind
   a default that reproduces today's behaviour exactly. The acceptance test for each is a
   full sweep of `derive-milestone` over `examples/` showing no book's milestone moved.
3. **Pure changes before production changes.** Phase A (schemas, contracts, validators,
   events) touches no live object and can be verified entirely by tests. Phase B (edge,
   release rail) touches production and is gated on live matrices.
4. **Prove the property, not the path.** Where a change protects an invariant, the test
   asserts the invariant (`the acceptance survives a re-render`), not the implementation
   (`the function copies a field`).
5. **Every corpus-wide operation is measured before and after.** The parity audit, the
   milestone sweep, and the live capture are the three instruments; a wave that cannot
   state its before and after in those terms does not run.

## 3. Decisions required before Phase 3

### D-21 — How the 58 blocked books receive an editorial correction

**Situation.** 58 packet-tier books need a one-page correction (the author byline; for 52,
also the cover image on the Welcome page). All 58 are live. None derives `release-eligible`;
57 lack decoder review entirely, having predated the gate.

**Complication.** The release runner takes a dossier asserting a milestone. Asserting
`release-eligible` for a book that does not derive it is what I369 did under an explicit
grandfather rule, and repeating it silently would make the assertion routine. Deriving it
honestly would require decoder review of 57 books — roughly 25,000 scored dimensions —
which is not a precondition a byline fix can carry.

**Question.** What release class carries an editorial correction to a book whose milestone
is below `release-eligible`?

**Answers.**

- **(A) An `editorial-correction` release class, proven mechanically.** A new, narrow
  release class whose preconditions the tool proves rather than a human asserts: the
  changed set is a subset of `{notes/Welcome.md, notes/About.md}` (neither is
  decoder-reviewed); no section record changed; the render is deterministic; the book's
  derived milestone is unchanged by the correction. The release records the class and the
  proven diff, and explicitly does **not** raise the book's publication claim.
  *Pros:* honest — it claims exactly what it proves; generalises to every later editorial
  wave; mechanically testable; leaves the milestone ladder untouched. *Cons:* a new release
  class in a chain that currently has one; must be designed so it can never widen.
- **(B) Grandfather again, as I369 did.** Assert `release-eligible` with a documented basis.
  *Pros:* zero new machinery; precedent exists. *Cons:* the assertion becomes the norm; the
  basis would be weaker than I369's, which at least rested on a parity audit of bytes
  already live.
- **(C) Decoder-review the 57 first.** *Pros:* the corpus becomes what it claims. *Cons:*
  ~25,000 judgments as a precondition for a byline; would stall every wave for months.
- **(D) Do not correct them.** *Pros:* nothing to decide. *Cons:* 58 books keep a defect
  that is already fixed locally, and the corpus stays inconsistent indefinitely.

**Recommendation: (A)**, with (C) as separate, unhurried work that raises books to derived
release-eligibility on its own schedule. (A) is the only option that lets the correction
ship without either weakening or overstating the gate.

**Decided 2026-09-06: (A).** The allowed file set is a literal, tested constant, and the
test that a concept-page diff is refused is written before the feature, so the class cannot
widen by accident.

### D-22 — Whether the 55 never-reviewed books are recorded as such

**Situation.** 55 live books have no decoder review evidence. Nothing in the system says so;
`bookops fleet` reports a milestone, not a provenance class.

**Question.** Should a book's *published* state record that it was placed on the rail by
assertion rather than derivation?

**Answers.** **(A)** Record it — a `publication_basis` on the registry entry
(`derived` | `grandfathered` | `editorial-correction`), reported by `fleet`, so the debt is
visible and shrinks measurably. *Pros:* honest; makes (C) above schedulable; costs one
field. *Cons:* surfaces an uncomfortable number. **(B)** Leave it implicit in the release
records. *Pros:* nothing to build. *Cons:* the number is knowable only by re-deriving 86
books, which is how this plan found it.

**Recommendation: (A).**

**Decided 2026-09-06: (A).** `publication_basis` is owner-only registry state and is never
projected to a reader-facing surface.

### D-23 — Maintenance window for the edge deploy and I364's store move

**Decided 2026-09-06 (delegated to the operator).** One **90-minute window**, low-traffic,
with a hard go/no-go at the 45-minute mark.

Sized from measurement, not estimate: the Walgit store is **3,396 objects, 163.7 MB**, the
largest 7.1 MB. Server-side S3 copy of that set is minutes; the cost is verification, which
hashes every object twice — once at the source, once at the destination — plus the ref
inventory. Budget: 10 min baseline inventory and write pause, 15 min copy, 25 min
verification (coverage, lengths, content SHA-256, refs), 10 min config and credential
switch, 20 min post-switch proof (store identity, authenticated clone, one bounded canary
push, policy denials, reader independence, the edge's live hostile-path matrix), 10 min
resume and slack.

**Go/no-go at 45 minutes:** if verification has not completed, roll back to the retained
copy rather than proceeding — repointing config is seconds, and a half-verified store is
the one state worth avoiding. Readers are unaffected throughout: the store serves Git, not
the site, and the release pointer is untouched.

### D-24 — Deleting shadowed R2 layers after compaction

**Approved 2026-09-06, conditional on losing nothing important.** The condition is
mechanical, not asserted:

1. Nothing is deletable until a compaction has run and been live-verified — **today there
   is nothing to delete**, and no compaction exists yet (B-7 depends on B-6).
2. A layer is deletable only if every object it holds is byte-identical to an object in the
   consolidated layer the pointer now serves, proven by digest, object by object.
3. `_private/releases/**` — the six-record chains — are **never** deletable. They are the
   audit trail, they are small (19.7 MB against 222.9 MB of layers), and they are what makes
   any release reconstructible.
4. A seven-day soak after the shrunk pointer is live-verified, with a parity audit
   `reproducible` for every book at its start and end.
5. The deletion tool refuses any key not proven redundant by (2), and lists what it will
   delete before it deletes anything.

Storage at stake: 222.9 MB of layers against a 134.5 MB base prefix. The saving is real but
modest, so the sequencing is deliberately unhurried — the condition is the point, not the
bytes.

---

## 4. Testing strategy

- **Test-first, always.** Each task below names the test that must fail first. The suites:
  `pnpm test:booklib`, `test:book-rewrite`, `walgit-publish:test`, `test:bookops`,
  `test:release-ops`, `test:release-files`, `test:book-skill`, and the package suites for
  worker, frontend, note-processor, markdown. Baseline at plan time: **1,405 cases green**.
- **Invariant tests over unit tests** where the two differ. W-1's test is "a decoder
  acceptance survives a re-render", not "the writer merges a field".
- **Corpus regression harness.** A read-only sweep (`derive-milestone` over every workspace,
  compared to `packet-tier-milestones.json`) runs after every schema or validator change.
  Any book whose milestone moves is a failure unless the task says it should.
- **No mocked behaviour.** Fakes stand in for the network and for upstream services only;
  digests, schemas, and gate decisions are exercised for real. Experiments run in
  `mkdtemp` roots and are removed.
- **Live matrices gate production changes.** The edge keeps its 27-case pytest matrix plus
  the live hostile-path matrix; no principal is minted before both pass.

---

## 5. Tasks

Format: **ID · deliverable · method · test-first target · acceptance evidence · files ·
size · depends on**. Sizes: **S** one session, **M** a few, **L** its own gated slice.

### Phase W — Defects that block every wave

- [ ] **W-1 · Re-acceptance is a named step of every wave** · a `bookops`-side helper that,
  for a set of books, re-runs `decoder-accept.py` after a render and reports which books
  could not be re-accepted for want of `decoder-rubric-scores.json` · *test-first:* a
  fixture book with scores is re-accepted and derives `decoder-accepted` again after a
  re-render; a fixture book without scores is reported as needing human review, not
  silently skipped · *acceptance:* run over the 28 currently-release-eligible books shows
  27 re-acceptable and names `bayesians-versus-frequentists` as the exception · files:
  `scripts/bookops-campaign/decoder-accept.py` (wrapped, not rewritten), a new
  `scripts/booklib/reaccept.mjs` + test · **M** · —
- [ ] **W-2 · Restore `the-communist-manifesto`'s acceptance** · re-run `decoder-accept.py`,
  which reads its 71 rubric scores (all note hashes currently match) and rewrites the
  acceptance block · *acceptance:* `derive-milestone --release` moves the book off
  `decoder-accepted`; the restored block is compared with the recovery copy at
  `recovery/the-communist-manifesto/…/validation-report.json` (71 notes) and any difference
  is explained in the task record · files: none in repo · **S** · W-1
- [x] **W-3 · Corpus regression harness** — done `9aac8ae`: · a read-only script that derives every
  workspace's milestone and diffs against the recorded baseline · *test-first:*
  its own unit test over a two-book fixture (one moving, one not) · *acceptance:* run
  against `examples/` reproduces `packet-tier-milestones.json` exactly · files:
  `scripts/booklib/milestone-sweep.mjs` + test · **S** · —

### Phase A — Pure changes: schemas, contracts, validators, events

No production object is touched; everything is verified by tests plus W-3.

- [x] **A-1 · Authority-path allowlist (D-3)** — done `b88781a`: · replace the regex detector in
  `packet-contract.mjs` with the explicit `AUTHORITY_KEYS` allowlist from the architecture
  (Part B §B.4.1) · *test-first:* `packet-contract.test.mjs` — an accepted
  `editorial_form_review.disposition` passes; an `independent_review_outcome.status:
  approved` fails; a nested object carrying `reviewer.identity` fails ·
  *acceptance:* the allowlist is run against every `approved|accepted|passed` occurrence in
  all 86 workspaces and the only hits are true authority fields (report retained) · files:
  `scripts/walgit-publish/packet-contract.mjs` + test · **S** · —
- [x] **A-2 · Widened `meta.json` contract (D-19)** — done `f9fef96`: · closed schema admitting `language`,
  `coverImage`, `contributors`; `stage-packet` keeps them · *test-first:*
  `packet-contract.test.mjs` — a packet with `language`/`coverImage` is accepted; an
  unknown field is still rejected; `noteCount` in a packet is rejected ·
  *acceptance:* the 85 reconciled packets pass `validatePacketTree` with no byte change
  (conformance report) · files: `packet-contract.mjs`, `stage-packet.mjs` + tests · **S** · —
- [x] **A-3 · Contributor credit (D-20)** — done `0713cf4`: · `meta.contributors` rendered as a second byline
  and an About section; the byline gate validates both lines; lint refuses a contributor
  name equal to any author · *test-first:* `gen-book.test.mjs` (two byline lines; About
  section), `validate-notes.test.mjs` (gate refuses a Welcome missing either line),
  `packet-contract.test.mjs` (author-name collision refused) · *acceptance:* W-3 shows no
  milestone moved · files: `gen-book.mjs`, `validate-notes.mjs`, `packet-contract.mjs`,
  `note-processor/src/types.ts` + tests · **M** · A-2, W-1
- [x] **A-4 · Rights vocabulary (D-11)** — done `a7430cf`: · `copyright_status` and `licence` on candidates
  and grants; the public-domain rules of Part B §B.7.2 · *test-first:*
  `owner-rights.test.mjs` — a `public_domain_edition` publishes quotations without a
  `quotation_publication` grant; a `public_domain_work` still requires one; an unknown
  status is refused · *acceptance:* the 21 pre-1930 books classified **by edition**, with
  `on-liberty` re-recorded as `public_domain_edition` carrying its CC0 evidence · files:
  `rights-grants.schema.json`, `owner-rights.mjs`, `packet-contract.mjs` + tests · **M** · —
- [x] **A-5 · Contributor provenance event (D-1)** — done `7e44980`: · `walgit/contributor-packet-observed`;
  `assertOperatorPacketOwnerEvidence` gains a provenance class · *test-first:*
  `bookops-events.test.mjs` — append is content-addressed and idempotent; `me` and
  `edge-hop` are refused as principal; the owner path is unchanged ·
  *acceptance:* the P4-a gate walk re-run shows owner-authority passing for a
  contributor-shaped packet under the contributor class · files: `bookops-events.mjs`,
  `publish-from-walgit.mjs` + tests · **M** · A-1
- [x] **A-6 · `registry/book/walgit` (D-7)** — done `96ea999`: · the new record kind and the adoption bridge
  `bookops migrate adopt --from-walgit` · *test-first:* `packages/bookops` contract tests
  for the kind; an adoption test over a fixture packet · *acceptance:* a fixture packet
  registers, adopts, and appears in `fleet` · files: `contracts.ts`, `migrations/adopt.ts`,
  cli + tests · **M** · A-5
- [ ] **A-7 · `book_type` declaration (D-4)** · closed enum on `book-profile.json`,
  validated by `schema-runtime`; profile creation moved before `gap-accepted`; the gate
  catalog's invalidation inputs updated · *test-first:* `validate-ledgers.test.mjs` —
  unknown type refused; missing type refused at `gap-accepted`; a `treatise` profile passes;
  `default` behaves exactly as today · *acceptance:* W-3 shows **no book's milestone moved**
  · files: `ledger-schema.json`, `validate-ledgers.mjs`, `gate-catalog.ts` + tests · **M** · W-3
- [x] **A-8 · Publication basis on the registry (D-22)** — done `3dbdc92`: · `publication_basis` recorded and
  reported by `fleet` · *test-first:* contract test for the field; a `fleet` projection test
  · *acceptance:* the 86 packet-tier books are classified and the counts match §0.2 ·
  files: `contracts.ts`, `views/*.ts`, registry writer + tests · **S** · D-22

### Phase B — Production surfaces

- [x] **B-1 · Editorial-correction release class (D-21A)** — done `db679ee`: · preconditions proven by the
  tool; the release records the class and the proven diff · *test-first:*
  `packages/release-ops` — a correction whose diff touches only Welcome/About is accepted; a
  diff touching a concept page is refused; the milestone is not raised · *acceptance:* one
  book released and parity `reproducible` · files: `runner.ts`, `release-adapter.mjs`,
  `batch-release.mjs` + tests · **L** · D-21, W-1
- [ ] **B-2 · Multi-principal edge (D-6)** · one JSON variable; per-entry rotation and
  revocation · *test-first:* `tests/railway_edge.py` — two principals resolve
  independently; cross-principal 403; per-entry rotation; a revoked entry 401 while the
  other continues; reserved principal and duplicate token fail startup · *acceptance:* the
  extended pytest matrix and the live hostile-path matrix both green; paired with I364 in
  one window · files: `walgit/deploy/railway-edge/server.mjs`, `tests/railway_edge.py`,
  `06_walgit_token_minting_runbook.md`, `05_walgit_contributor_onboarding.md` · **M** · owner window
- [ ] **B-3 · Principal registry and attestation (D-10)** · registry, `actor` on events,
  reviews under human principals · *test-first:* `validate-ledgers.test.mjs` (unknown
  principal refused; agent-written approval invalid; independence by principal),
  `publish-from-walgit.test.mjs` (review under an agent principal refused) ·
  *acceptance:* a fixture review under a registered human principal is accepted end to end ·
  files: `ledger-schema.json`, `validate-ledgers.mjs`, `contracts.ts`, `bookops-events.mjs`,
  `publish-from-walgit.mjs`, `git-client.mjs` + tests · **L** · A-5, B-2
- [ ] **B-4 · Public-source seeder (D-2)** · `seedCacheFromPublicSource` plus the
  public-edition registry · *test-first:* `source-cache.test.mjs` with a fake fetcher and
  normaliser — refuses a non-public-domain candidate; refuses a digest mismatch; seeds only
  on full match · *acceptance:* `on-liberty` seeds from a public URL and the seed record's
  digests equal the manifest's (the chain is already proven reproducible:
  `source-library/p4b-on-liberty.json`) · files: `source-cache.mjs` + test · **M** · A-4
- [ ] **B-5 · Curation payload and visible default shelf (D-13)** · `uncategorized` in
  `ROW_ORDER` now; then the packet payload folded into `_catalog.json` · *test-first:*
  `home.test.tsx` (an uncurated book renders on the default shelf), `indexer.test.ts`,
  `book-enrichment.test.ts` (API fields preferred; bundled JSON overrides) ·
  *acceptance:* a fixture book with a cluster proposal is discoverable without a frontend
  commit · files: `home.tsx`, `book-enrichment.ts`, `indexer.ts`, `packet-contract.mjs` +
  tests · **M** · A-2
- [ ] **B-6 · Lock granularity (D-5)** · lock only around the pointer read-and-CAS ·
  *test-first:* `packages/release-ops` — two interleaved releases, the second re-plans on a
  moved pointer; worker tests for activation-time binding · *acceptance:* measured pointer
  critical section under two seconds with a concurrent target-verification · files:
  `runner.ts`, `client.ts`, `worker/src/index.ts` + tests · **L** · B-1
- [ ] **B-7 · Compaction verb (D-14)** · `release-runner compact` per Part B §B.10.2 ·
  *test-first:* release-ops and worker tests · *acceptance:* pointer layers reduced with the
  merged catalog verified; GC only under the owner's deletion decision · files: `runner.ts`,
  `client.ts`, `worker/src/index.ts` + tests · **L** · B-6, owner GC decision

### Phase C — BookOps type model

- [ ] **C-1 · Per-type ledgers** · `schema-runtime` `$defs` per type; `validate-ledgers`
  selects by `book_type`; the chapter-shaped-claim rejection becomes argument-type-specific
  · *test-first:* per-type schema fixtures; `default` unchanged · *acceptance:* W-3 clean ·
  files: `ledger-schema.json`, `validate-ledgers.mjs` + tests · **M** · A-7
- [ ] **C-2 · Heading contract and renderer by type** ·
  `requiredHeadings(language, type, bookType)`; renderer template sets · *test-first:*
  `validate-notes.test.mjs`, `validate-bilingual.test.mjs` — the I359 guard holds per type ·
  *acceptance:* a `treatise` pilot renders with its additive sections; W-3 clean · files:
  `validate-notes.mjs`, `validate-bilingual.mjs`, `gen-book.mjs` + tests · **M** · C-1
- [ ] **C-3 · Rubric by type** · `DIMENSIONS[bookType][nodeKind]` · *test-first:*
  `decoder-review.test.mjs` per-type dimension sets · *acceptance:* every type-specific
  section is scored by a dimension · files: `decoder-review.mjs`, `ledger-schema.json` +
  tests · **M** · C-2
- [ ] **C-4 · Conveyor norms as validators** · each campaign norm becomes a rule ·
  *test-first:* one test per norm (no silent concept pruning; name disjointness; no path
  separators; the three schema traps; set-equality bindings) · *acceptance:* the norms hold
  over all 86 workspaces · files: `validate-ledgers.mjs`, `scripts/bookops-campaign/*` +
  tests · **M** · —
- [ ] **C-5 · Drift disposition** · cluster the 65 concept and 113 thread signatures and
  label each retire / map-to-type / grandfather · *acceptance:* a report and a `fleet`
  column · **M** · C-2

### Phase E — Editorial waves

- [ ] **E-1 · Wave 0 (byline + cover)** · the 60-page delta through the
  editorial-correction class · *acceptance:* parity `reproducible` for every book; the live
  capture shows 86 of 86 with the author byline; W-3 clean · **M** · B-1, A-3
- [ ] **E-2 · Wave 1** · numbered reading paths, byline gate, `meta.language` backfill ·
  *test-first:* renderer and gate tests · **M** · E-1
- [ ] **E-3 · Wave 2** · linked overviews across 86 books to the doc 15 floor ·
  *acceptance:* link-density report · **L** · E-2
- [ ] **E-4 · Diagram pilot (D-17)** · D2 sources rendered to raster assets ·
  *acceptance:* one book publishes a diagram under an approved grant · **M** · owner grant

---

## 6. Critical path and parallelism

```
W-1 ──► W-2
 │
 ├──► W-3 ──► A-7 ──► C-1 ──► C-2 ──► C-3
 │
 ├──► A-1 ──► A-5 ──► A-6
 │      └──► A-2 ──► A-3 ──┐
 │              └──► B-5   │
 ├──► A-4 ──► B-4          │
 └──► A-8 (needs D-22)     │
                           │
D-21 ──► B-1 ──────────────┴──► E-1 ──► E-2 ──► E-3
          └──► B-6 ──► B-7 (needs the GC decision)
B-2 (owner window) ──► B-3
C-4, C-5 parallel throughout · E-4 needs the diagram grant
```

Phase W is the only true serialisation point. Phase A is six independent tracks after it.
Phase B's production items need owner inputs (the maintenance window, the GC decision,
D-21). Phase C is independent of Phase B entirely.

## 7. Risks

| Risk | Mitigation |
| --- | --- |
| A wave re-renders and forgets to re-accept, silently dropping books below `decoder-accepted` | W-1 makes re-acceptance a named step with a report; W-3 catches any book whose milestone moved |
| The editorial-correction class widens over time | its precondition is a proven subset of two named files; a test asserts a concept-page diff is refused |
| A-7 moves a book's milestone unintentionally | W-3 runs after every schema change; any movement is a failure unless the task says otherwise |
| The allowlist (A-1) admits an approval it should not | run against every `approved\|accepted\|passed` occurrence in all 86 workspaces before merge |
| B-2 regresses containment | the extended pytest matrix plus the live matrix are the merge gate |
| Decoder debt (55 books) is forgotten once corrections ship | D-22's `publication_basis` makes it a reported number that only shrinks by review |

## 8. Notes

- `.ai/` documents are committed only on explicit instruction; this plan follows that rule.
- Commit prefixes follow live practice: `[booklib]`, `[book-rewrite]`, `[walgit-publish]`,
  `[bookops]`, `[release-ops]`, `[worker]`, `[frontend]`, `[docs]`, `[build]`.
- The corpus baseline for W-3 is `.infinity-notes/bookops/corpus-audit/packet-tier-milestones.json`,
  generated 2026-09-05.
