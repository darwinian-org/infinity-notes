# Infinity Notes BookOps Control Plane Target Architecture

**Issue:** CL-21
**Date:** 2026-08-16
**Amended:** 2026-08-16 — repository migration investigation
**Status:** Approved
**Decision:** Manage multi-book authoring through a private, file-backed,
single-coordinator control plane whose operational views are derived from
canonical book evidence. HerdR controls processes; BookOps controls assignments,
leases, verification, recovery, and history; existing Infinity Notes artifacts
and validators remain the authority for editorial and release state.
**References:** `.agents/skills/author-infinity-notes-book/references/book-authoring-recipe.md`,
`.agents/skills/author-infinity-notes-book/references/note-decoder-contract.md`,
`.agents/skills/audit-infinity-notes-book/references/book-quality-contract.md`,
`.agents/skills/publish-infinity-notes-book/references/book-publication-runbook.md`,
`.ai/analyses/00_archive/09_legacy-remediation-execution-graph.md`,
`.ai/analyses/10_greenfield-book-authoring-learnings.md`,
`.ai/tasks/17_remaining-legacy-book-remediation-handoff.md`,
`.ai/tasks/18_new-21-book-authoring.md`

**Amendment summary:** The repository-migration investigation retained the
selected file-backed, single-coordinator design while making its execution
contract explicit. The amendment separates reusable gate observations from
attempt acceptance, moves events and active leases to global scope-addressed
paths, adds durable observation and attempt stores, defines operation-level crash
reconciliation and a foreground coordinator runtime, makes baseline adoption
truthful, removes handoff circularity, and requires immutable remote parity,
Pages, live-verification, rollback, and closure evidence for publication.

---

## Executive summary

BookOps is a private local control plane for coordinating four to five Codex
agents that author independent Infinity Notes books in one repository without
Git worktrees. Its job is deliberately narrow: know which presentations are in
inventory, decide which work is eligible, ensure at most one writer owns a book,
record verified advancement, recover safely from interrupted attempts, and
serialize all shared and production work.

BookOps does not introduce another authoring state machine. The existing source
manifest, mapping ledgers, book profile, canonical sections, validation report,
generated notes, release dossier, and canonical validators remain the evidence
that determines what a book has completed. BookOps projects those gates into an
operator-oriented milestone view and invalidates the projection whenever the
bound artifacts or validator bundle change.

The initial system has one authoritative coordinator on one Mac and one HerdR
session. Four agents normally own four disjoint book roots; a fifth agent is a
flex lane for verification, recovery, or the next eligible book. The
coordinator alone mutates operational records and shared repository paths.
Author agents modify only the exact book workspace named by their lease.

Durability comes from seven complementary records:

1. a presentation registry records intended inventory;
2. immutable batch manifests record execution policy;
3. immutable attempt records and monotonic fencing epochs retain execution
   identity after an active lease is released;
4. global exclusive leases record current ownership across all batches;
5. content-addressed gate observations and attempt-bound acceptance events
   record verified advancement;
6. hash-chained immutable events record operational history while handoff files
   remain disposable portable projections; and
7. stage-boundary recovery snapshots preserve the last known-good private
   authoring records.

The live status table is a disposable projection of these records. It is never
edited by hand and can be rebuilt after an agent, HerdR, terminal, or
coordinator restart.

## 1. Evidence and design conclusions

The architecture follows four established constraints rather than inventing
new semantics:

- The authoring recipe requires durable evidence at every transition and says
  to stop at the previous valid state when evidence is missing, contradictory,
  stale, or bound to different source bytes.
- The quality and decoder contracts make several approvals and acceptance
  results hash-bound. A later artifact write can therefore invalidate an
  apparently completed downstream gate.
- The publication runbook makes release a synchronized, rolling, single-book
  operation with a separate durable remote release lock and verified closure.
- The completed cohort records show that recovery succeeds from durable disk
  artifacts rather than agent memory, while agent completion narratives and
  free-form handoff fields require independent verification.

These constraints yield the following decisions:

1. **Evidence is derived, never asserted.** An agent report, HerdR lifecycle
   state, or hand-written status string cannot advance a book.
2. **Coordination state is separate from book state.** Leases answer who may
   write; canonical artifacts answer what has been completed.
3. **History is append-only.** The current view may change or regress, but
   verified attempts and failures remain inspectable.
4. **Recovery needs bytes as well as metadata.** Knowing the last good hash is
   insufficient when ignored private artifacts can be partially overwritten.
5. **Shared resources are explicit locks.** No-worktree parallelism is safe only
   while ordinary authors remain inside disjoint book directories and shared
   files have a single owner.
6. **The local production lease supplements, but never replaces, the remote
   release lock.** BookOps can serialize local intent; only the release system
   can prove remote ownership and closure.
7. **Observation and acceptance are separate.** A deterministic gate result may
   be reused only while its inputs, toolchain, environment, authority bindings,
   and validity window remain exact. Accepting that observation as advancement
   additionally requires the current coordinator, attempt, epoch, and fencing
   token.
8. **Projections never prove themselves.** Handoff and status files summarize
   independently derived state. Their absence or staleness is coordinator
   projection drift, not evidence that an editorial gate failed.
9. **Publication closure is a dossier, not a label.** `live-verified` requires
   immutable remote records for the reviewed plan, exact target parity,
   activation, matching Pages deployment, complete live matrix including
   book-specific chat, and final remote lock closure. `rollback-verified`
   requires the corresponding restored-state evidence.

### 1.1 Repository migration and target-architecture learnings

The repository investigation adds a set of implementation-order lessons that
are easy to miss when the architecture is considered only as a greenfield
control plane:

1. **Harden evidence before orchestrating it.** The current repository can
   structurally validate records that were mechanically promoted into approval
   or semantic acceptance. BookOps must not scale that weakness. Closed schemas,
   staged-source predicates, separated milestones, non-fabricating review
   boundaries, and double-render determinism land before baseline adoption or
   worker dispatch.
2. **Migration is admission, not upgrade.** Directory discovery, public catalog
   membership, a legacy handoff, or a passing aggregate validator does not prove
   intended inventory or historical completion. A reviewed seed manifest
   accounts for every observation, and one present-tense baseline-verification
   attempt proves only what current bytes can support.
3. **Dirty-repository identity is broader than Git HEAD.** A proposal is bound
   to the exact relevant tracked, ignored, modified, untracked, alias, and
   catalog inventory it reviewed. HEAD alone cannot detect drift in the private
   workspaces being adopted.
4. **Single-file atomicity is not operation durability.** Registry/event,
   observation/acceptance, attempt/epoch/lease, checkpoint/event, and migration
   import each need an explicit commit point plus idempotent reconciliation.
   Exclusive create and atomic replace are different primitives.
5. **A resource's scope must match its storage address.** Presentation history
   crosses batches, and book/shared/production exclusivity is global. Nesting
   those records beneath a batch would permit split history and duplicate
   ownership.
6. **The coordinator is a runtime, not a series of CLI invocations.** Heartbeat,
   HerdR observation, fencing, verification, renewal, dispatch, and projection
   require one foreground owner executing a deterministic recoverable tick.
7. **Portable summaries are projections.** Handoffs and status views are
   regenerated last. Repairing projection drift must never manufacture or
   regress the canonical milestone it summarizes.
8. **Recovery guarantees depend on byte policy.** A hash-only checkpoint is
   forensic evidence, not a restorable backup. The scheduler must stop before a
   stage whose required recovery bytes cannot lawfully or safely be retained.
9. **Publication authority must be inspectable end to end.** Preserving Worker/R2
   authority requires changing the current release protocol: remove alternate
   production mutation paths, persist immutable parity and activation evidence,
   bind Pages and live/chat verification, and retain historical closure records.
10. **Use a domain package and a hard cut.** A long-lived coordinator, schemas,
    stores, and adapters belong behind a private package API with a thin root
    command. Shadowing and pilots are migration safety mechanisms, not permanent
    compatibility paths or a second authority.

## 2. Goals

1. Maintain a durable inventory of candidate, active, paused, completed, and
   retired presentation books.
2. Coordinate four to five concurrent Codex authoring agents through HerdR
   without creating new Git worktrees.
3. Enforce exactly one live writer per presentation workspace.
4. Derive the last valid authoring milestone from canonical artifacts, exact
   fingerprints, and canonical gate results.
5. Recover from agent or coordinator failure without relying on terminal
   transcripts or an agent's memory.
6. Preserve a verified, recoverable checkpoint before crossing material
   authoring boundaries.
7. Remove blocked books from active capacity while retaining their exact
   blocker and next permissible action.
8. Reject stale work returned by an agent after its attempt has been fenced.
9. Serialize shared tooling, curation, and production operations in the common
   repository.
10. Reconstruct the complete operator view from durable local records after a
    restart.
11. Keep source bytes, authorization identities, review identities, and other
    private evidence out of public notes, public metadata, Git, and generated
    dashboards.

## 3. Non-goals

BookOps will not:

- replace the Infinity Notes authoring recipe, quality contract, publication
  runbook, canonical records, or canonical validators;
- create a bulk summarizer, alternative ledger family, or per-book toolchain;
- infer or fabricate source rights, project authorization, human approval, or
  independent review;
- store source originals as part of ordinary operational state;
- use HerdR `idle`, `done`, `blocked`, or `unknown` as editorial evidence;
- permit two agents to co-author the same presentation concurrently;
- make author agents responsible for editing shared scripts, skills, frontend
  curation, task documents, or production state;
- automate restoration over a newer workspace without an explicit recovery
  decision;
- replace Worker/R2 as the durable remote publication authority; its current
  lock and closure protocol is hardened where it cannot prove this design;
- revise, publish, install, or materialize Infinity Notes skills, Cards, or
  drwn Worker intent as part of this repository migration;
- support concurrent coordinators on different machines in the initial
  version; or
- create or depend on Git worktrees for book isolation.

## 4. Alternatives considered

### 4.1 Selected: file-backed event control plane with derived views

Use one private file per registry entry, lease, and immutable event, plus
generated JSON views. Use atomic same-filesystem creation and replacement for
all mutable control records.

This approach matches the existing private, ignored, file-oriented book
workspaces. It is inspectable with ordinary tools, portable with a private
workspace transfer, and recoverable without a daemon database. Per-book files
avoid unrelated write contention, and the single-coordinator invariant removes
the need for distributed consensus.

### 4.2 Rejected initially: SQLite as the primary operational store

SQLite would provide transactions, indexes, and convenient queries. It would
also create a binary state surface that is less transparent during handoff and
would make it easier for derived book status to become an independently
asserted database value. It becomes appropriate if BookOps later needs multiple
concurrent supervisors, large cross-batch analytics, or transaction patterns
that the file layout cannot safely express.

### 4.3 Rejected initially: network coordination service

A service-backed queue would enable multiple hosts and remote operators, but it
would add authentication, availability, deployment, migration, and network
partition concerns to a workflow currently bounded to one local HerdR fleet.
Nothing in the initial operating model requires those costs.

## 5. Authority model

BookOps separates five questions that must never collapse into one mutable
status field.

| Question | Authoritative record |
| --- | --- |
| Which presentations should exist or be worked? | BookOps presentation registry and immutable batch manifest |
| What has a book demonstrably completed? | Canonical `book-build/` artifacts, public build outputs, exact fingerprints, current gate observations, and attempt acceptance events |
| Who may modify a resource now? | Current BookOps lease, fencing epoch, and confirmed HerdR process identity |
| What attempts and decisions occurred? | Immutable BookOps event chain and recovery checkpoint manifests |
| What is publicly active and verified? | Immutable release manifest, remote release lock and closure, R2/Worker state, deployed Pages build, and live verification evidence |

The generated operator view may summarize all five, but it owns none of them.

## 6. System topology and ownership

```text
                              one authoritative coordinator
                         ┌──────────────────────────────────┐
                         │ BookOps supervisor               │
                         │                                  │
                         │ registry + batch reader          │
                         │ artifact scanner                 │
                         │ scheduler + lease manager        │
                         │ gate runner/recorder              │
                         │ checkpoint + recovery controller │
                         └────────────────┬─────────────────┘
                                          │
                               HerdR process control
                                          │
              ┌──────────────┬────────────┼────────────┬──────────────┐
              ▼              ▼            ▼            ▼              ▼
          author-1        author-2     author-3     author-4      flex/verifier
          book A          book B       book C       book D        read-only or
                                                                  replacement
              │              │            │            │              │
              └──────────────┴────────────┴────────────┴──────────────┘
                                          │
                            disjoint `examples/<book-id>` roots
```

### 6.1 Coordinator ownership

The coordinator is the only actor allowed to:

- mutate the BookOps registry, batches, leases, events, projections, or
  recovery index;
- create a gate observation or accept it for the current attempt;
- advance a standardized handoff projection;
- assign, fence, replace, or adopt a worker;
- restore a recovery checkpoint;
- edit shared repository paths;
- initiate curation or publication; or
- declare a batch or presentation terminal.

The coordinator may delegate read-only verification to the flex agent, but it
must independently bind that result to the current lease and artifact
fingerprint before recording it.

### 6.2 Author ownership

An author receives one exclusive book lease and may write only inside the exact
canonical book root in that lease. It reads shared skills and tooling but does
not modify them. It does not write BookOps state or claim completion directly.

Every author prompt contains:

- presentation ID and canonical absolute root;
- batch ID, attempt ID, fencing epoch, and token reference;
- verified starting milestone and its evidence fingerprint;
- one bounded stage objective and exact stopping gate;
- required skill and contract references;
- allowed and prohibited paths;
- source and publication authorization constraints;
- known blockers and defect evidence;
- required completion-report fields; and
- an instruction to stop if the current lease token no longer matches.

### 6.3 Flex/verifier ownership

The flex agent is read-only unless the coordinator gives it a new exclusive
book lease as a replacement author. Its normal work is to inspect returned
artifacts, run gates, classify failures, and report exact evidence. A verifier
does not repair a book under a read-only assignment.

## 7. Private storage layout

All BookOps runtime records live in a dedicated Git-ignored root:

```text
.infinity-notes/bookops/
├── coordinator/
│   └── active.json
├── registry/
│   ├── books/
│   │   └── <presentation-id>.json
│   └── external/
│       └── <presentation-id>.json
├── batches/
│   └── <batch-id>/
│       └── manifest.json
├── events/
│   ├── coordinator/<coordinator-scope-id>/<event-id>--<event-sha256>.json
│   ├── batches/<batch-id>/<event-id>--<event-sha256>.json
│   └── presentations/<presentation-id>/<event-id>--<event-sha256>.json
├── observations/
│   └── <presentation-id>/<gate-id>/<observation-id>.json
├── attempts/
│   └── <resource-id>/<attempt-id>.json
├── epochs/
│   └── <resource-id>/
│       ├── allocations/<epoch>.json
│       └── head.json
├── leases/
│   ├── books/<presentation-id>.json
│   ├── shared-platform.json
│   ├── shared-curation.json
│   └── production.json
├── migrations/
│   └── <migration-id>/
│       ├── proposal.json
│       ├── seed-manifest.json
│       └── result.json
├── views/
│   ├── batches/<batch-id>/status.json
│   ├── batches/<batch-id>/status.md
│   ├── status.json
│   └── status.md
└── recovery/
    └── <presentation-id>/
        └── <checkpoint-id>/
            ├── manifest.json
            └── files/
```

The presentation workspace retains its portable, private projection:

```text
examples/<presentation-id>/book-build/handoff.json
```

The BookOps root MUST be ignored before its first record is written. The
implementation MUST fail closed if the root or a contained private record is
tracked, staged, world-readable, or located outside the configured repository.
The repository ignore rule is narrowly scoped to
`/.infinity-notes/bookops/`; a broader rule must not silently hide unrelated
state.

Active leases live at global resource paths rather than beneath a batch so
exclusive creation enforces cross-batch uniqueness. Batch and attempt identity
remain fields in the lease. Epoch heads survive lease removal, and immutable
attempt records preserve the allocation history needed to prevent epoch reset.

Events are stored by their actual scope. Registration and coordinator events
therefore have valid homes before a batch exists, while a presentation's event
chain remains continuous across batches. Gate observations have their own
content-addressed store; events accept or reject those observations in the
context of an attempt.

A migration proposal is non-authoritative derived output. The reviewed seed
manifest and committed result are immutable, retained records. The result binds
the exact proposal, seed, relevant dirty-repository inventory, created record
hashes, unresolved blockers, and operation/event heads so replay never depends
on a later filesystem rescan.

### 7.1 Durable filesystem and operation protocol

BookOps distinguishes three write primitives:

1. **exclusive immutable create** for events, observations, attempts, epoch
   allocation records, and checkpoints;
2. **exclusive active ownership create** for coordinator and resource leases;
3. **atomic replace** for registry records and disposable projections.

An immutable or exclusive record is never written incrementally at its final
path and is never published through a rename operation that can overwrite an
existing target. On the initial macOS filesystem target, exclusive publication
writes and flushes a same-directory private temporary file, atomically creates a
hard link at the absent final path, flushes the directory, removes the temporary
name, flushes again, and reads back the final bytes/schema/mode. The link step
fails on `EEXIST`, so two contenders cannot overwrite each other. A crash after
the link leaves complete bytes plus a recognizable temporary alias; mutation
remains blocked until reconciliation removes that alias and verifies link count
one. If the filesystem cannot provide the tested no-clobber link semantics, the
implementation fails closed rather than falling back to copy or ordinary
rename. Atomic replace uses a same-directory exclusive temporary file, file
flush, rename, directory flush, and read-back validation.

Related records cannot be committed as one filesystem transaction. Every
multi-record operation therefore declares its commit point and reconciliation
rule. An immutable state-transition event is the normal commit point. Exclusive
ownership acquisition is the exception: its verified no-clobber ownership
record is the commit point, and a missing diagnostic event is reconciled from
that record. A replaceable head or projection is never a commit point.

The normal state-transition protocol is:

1. validate the current scope heads and expected ownership;
2. create immutable payload records such as an observation, attempt, or
   checkpoint;
3. commit the authoritative hash-chained event;
4. reconcile mutable ownership or registry records idempotently; and
5. regenerate handoff and views last.

After a crash, replay either completes steps implied by a committed event or
ownership record, or removes/reports uncommitted temporary artifacts. It never
infers advancement from a projection or from an immutable payload that lacks
its accepting event. Epoch allocation publishes an immutable
`allocations/<epoch>.json` record through exclusive creation; `head.json` is an
atomically replaced, validated projection of the highest contiguous allocation
and may be rebuilt after a crash.

## 8. Presentation registry

The registry records desired inventory, not observed progress. Each
presentation has its own atomically replaced file.

```json
{
  "schema_version": 1,
  "presentation_id": "example-book",
  "display_title": "Example Book",
  "canonical_workspace": "examples/example-book",
  "source_manifest": null,
  "administrative_disposition": "active",
  "desired_boundary": "private-authoring-complete",
  "priority": 100,
  "batch_memberships": ["batch-2026-08"],
  "created_at": "2026-08-16T00:00:00Z",
  "retired_at": null,
  "retirement_reason": null
}
```

Required rules:

- `presentation_id` is globally unique and matches the canonical presentation
  identity used by the book and release system.
- The workspace is repository-relative in the registry. Runtime resolution
  produces and verifies an exact canonical absolute path.
- `source_manifest` is null while a book is inventory-only. Activating intake
  replaces the registry entry with the canonical repository-relative manifest
  locator only after the schema-v2 `pre-extraction` record has been created at
  the authorization boundary. Registry replacement does not itself authorize
  any byte read.
- `administrative_disposition` may be `candidate`, `active`, `paused`,
  `completed`, or `retired`. It does not imply an editorial milestone.
- Retirement preserves the record and reason; it never deletes private book
  bytes or production content.
- Source candidates, source bytes, authorization evidence, and reviewer
  identities do not belong in the registry.
- A locally authorable presentation requires a canonical workspace. A public
  catalog identity without a local workspace is not forced into that schema.
  Migration records it under `registry/external/` with its public presentation
  identity, exact remote catalog/routing observation, observation time,
  evidence fingerprint, and reviewed disposition, or retains it as a reviewed
  exclusion in the immutable migration result. An external record contains no
  invented workspace or source manifest and is never eligible for authoring,
  checkpointing, or local release planning. Converting one to a local book is a
  new explicit registration decision; it is not an in-place inference.

## 9. Immutable batch manifest

A batch is an exact execution authorization over an ordered set of registered
presentations. Its manifest becomes immutable when its first attempt starts.

The manifest records:

- batch ID, schema version, creation time, and initial lifecycle intent;
- exact ordered presentation IDs and per-book priority overrides;
- desired terminal boundary;
- maximum concurrent authors and reserved verifier capacity;
- required model and reasoning effort;
- no-worktree policy;
- allowed book-root pattern and prohibited shared paths;
- scheduling, heartbeat, lease-expiry, and retry policies;
- shared-resource policy;
- completion and closure criteria;
- explicit fast-track authorization only when actually granted, including its
  effective interval, revocation state, and exact covered presentations; and
- public identity-scan terms required by an authorized fast track.

The current lifecycle is projected from immutable events; it is not updated in
the manifest after execution begins. Policy changes create a successor batch
or, before the first attempt only, a replacement manifest whose predecessor
hash is retained. The implementation must never rewrite an active manifest in
place or introduce an in-place "manifest revision" that reinterprets historical
attempts.

A presentation may retain membership in any number of historical batches, but
it may belong to only one open execution batch at a time. A later batch must
either wait for closure or explicitly supersede the prior batch after all of
that batch's attempts are fenced and its final event heads are recorded.

The batch manifest authorizes coordination only. It does not substitute for
candidate-specific private-processing authority, public quotation or visual
rights, graph approval, human review, or publication approval.

## 10. Immutable event journal

BookOps records one immutable JSON file per material operational event under the
event's global scope path. Unique event files avoid append contention and make a
partially written tail record impossible. The coordinator publishes an event
through exclusive immutable creation, flushes and verifies it, and treats its
content-addressed final filename as committed. Orphan temporary files are
ignored and reported during reconciliation.

```json
{
  "schema_version": 1,
  "event_id": "<sortable-time>-<random-id>",
  "event_type": "gate-accepted",
  "occurred_at": "2026-08-16T00:00:00Z",
  "scope": {
    "kind": "presentation",
    "id": "example-book"
  },
  "batch_id": "batch-2026-08",
  "presentation_id": "example-book",
  "attempt_id": "attempt-3",
  "actor": {
    "kind": "coordinator",
    "coordinator_instance_id": "...",
    "herdr_agent": null
  },
  "previous_scope_event_id": "...",
  "previous_scope_event_sha256": "sha256:...",
  "payload_sha256": "sha256:...",
  "payload": {}
}
```

Initial event vocabulary:

- `presentation-registered`
- `external-inventory-recorded`
- `baseline-adopted`
- `presentation-enrolled`
- `coordinator-started`
- `lease-acquired`
- `attempt-started`
- `worker-settled`
- `gate-observed`
- `gate-accepted`
- `checkpoint-created`
- `work-blocked`
- `attempt-suspect`
- `attempt-abandoned`
- `recovery-started`
- `checkpoint-restored`
- `lease-released`
- `milestone-regressed`
- `private-authoring-completed`
- `release-eligible`
- `publication-started`
- `publication-live-verified`
- `publication-rollback-verified`
- `presentation-retired`
- `batch-closed`

Every event belongs to exactly one `presentation`, `batch`, or `coordinator`
scope. Presentation-scoped events carry `presentation_id`; attempt events also
carry `attempt_id`; fields that do not apply to the scope are null rather than
fabricated. Events are ordered within their scope through the predecessor ID
and exact predecessor content hash; filename ordering is only a convenient
view. The event's canonical content hash is part of its filename or otherwise
verified by the containing index. Two committed events in one scope that claim
the same predecessor form an invalid branch. A predecessor hash mismatch proves
that an older event was modified. Either condition stops mutation for that
scope and requires an explicit repair record rather than guessing which branch
or bytes won.

Event payloads contain paths, hashes, contract IDs, result codes, and safe
diagnostics. They do not contain source passages, authorization evidence bytes,
reviewer identities, secrets, or release credentials.

## 11. Operator milestone projection

BookOps exposes an operational milestone ladder, but each milestone is only a
named projection of existing contract evidence. It is not a new editorial
workflow and cannot weaken a canonical gate.

| Operator milestone | Minimum canonical evidence |
| --- | --- |
| `registered` | Valid presentation registry entry |
| `pre-extraction` | Schema-v2 source manifest at `pre-extraction`; every exact candidate represented; all-candidate private-processing approval current; every byte-derived field null; canonical path-identity checks passed |
| `extraction-validated` | Manifest at `extraction_validated`; candidate bytes and hashes, extraction tool/rules/review, normalized candidate/unit bindings, and candidate coverage valid |
| `source-frozen` | Manifest at `finalized`; deterministic private build and frozen corpus fingerprint valid |
| `mapped` | Required source-unit, coverage, claim, concept, thread, visual, chapter-map, and profile records present and bound to the frozen source; draft canonical ledger gate passes |
| `gap-accepted` | Default independent gap review or explicitly authorized bounded fast-track acceptance is current and hash-bound; no material gap remains |
| `graph-approved` | Approved one-root claim hierarchy, concept inventory, profile, Welcome planning, evidence obligations, and canonical ledger-schema gate are current |
| `sections-authored` | Canonical concept and thread section records cover the accepted ledgers and pass the canonical section validation boundary |
| `rendered` | Canonical generation passes; unchanged inputs produce identical path and byte inventories; public notes remain generated artifacts |
| `decoder-accepted` | Current section-record hash and every rendered decoder-note hash have one exact semantic acceptance; every required dimension scores 2 |
| `private-authoring-complete` | Link, quote, image, math, privacy, determinism, decoder acceptance, and curation-readiness gates satisfy the authoring and quality contracts; the release-form audit has zero non-approval defects, and every still-pending human approval or public boundary is stated exactly |
| `release-eligible` | Current approvals and all release prerequisites pass, including the exact canonical `validate-ledgers --release` form; no remote plan has begun merely because eligibility is true |
| `curated` | Reviewed tracked shelf, enrichment, presentation grouping, catalog inventory, tests, and production build are bound to the intended presentation |
| `publication-planned` | Persisted reviewed remote-aware plan, rollback snapshot, exact local inventory, remote observation, and remote release lock bind one immutable target |
| `release-active` | Verified immutable release layer is the active pointer and its exact planned inventory has parity; Pages and live closure remain pending |
| `live-verified` | Exact local/public parity, matching Pages deployment, full live matrix including book-specific chat, and remote lock closure all pass |

The scanner evaluates milestones strictly in dependency order. The displayed
milestone is the highest consecutively valid predicate, not the highest
asserted field found on disk.

Handoff freshness is evaluated after the underlying milestone. A missing,
stale, copied, or invalid handoff requires coordinator reprojection and blocks
an operational release preflight, but it does not lower the editorial milestone
whose evidence the handoff summarizes. The canonical gate never reads the
handoff's asserted milestone as proof of itself.

### 11.1 Canonical gate realization requirements

BookOps may project this ladder only after the existing editorial authority is
exposed as explicit read-only predicates. The repository implementation must:

- execute the declared closed ledger and section schemas at runtime rather than
  merely document or inspect them in tests;
- expose separate metadata-only `pre-extraction`, byte-reading
  `extraction-validated`, and non-mutating finalized-source predicates while
  preserving authorization-before-read ordering;
- expose distinct mapping, gap-acceptance, graph-approval, section, render,
  decoder-acceptance, private-completion, and release predicates rather than
  infer intermediate milestones from one aggregate validator;
- reconcile all contract-required concept inventory, chapter-map, quotation
  rights, quote-review, public-identity, Welcome, and decoder-realization
  evidence;
- produce stable structured contract IDs, affected paths/hashes, safe findings,
  and unresolved warnings;
- stage two independent renders of unchanged inputs, compare complete exact
  inventories, validate the staged output, and commit one generation only after
  determinism passes; and
- invalidate decoder acceptance on every render or relevant content change.

No supported command may invent reviewer identity, convert a pending human
review into approval, or synthesize a passing all-score-2 semantic acceptance
from mechanical fields. Helper-generated approval or semantic records are
legacy-unverified until an explicit provenance review establishes otherwise.

BookOps consumes these predicates through one gate registry that declares each
gate's prerequisite, exact input and output paths, read authorization,
validator bundle, invalidation closure, finding adapter, and checkpoint policy.
It must not reproduce editorial semantics inside the control-plane reducer.

## 12. Independent state axes

A single lifecycle enum cannot represent editorial evidence, permission,
runtime ownership, and production accurately. BookOps therefore projects four
independent axes.

### 12.1 Evidence milestone

One milestone from Section 11, derived from canonical evidence.

### 12.2 Eligibility

- `ready`: the next transition can be performed by an available agent;
- `awaiting-authorization`: a required candidate or use scope lacks current
  admissible authority;
- `awaiting-human-review`: schema-valid human review or approval is required;
- `decoder-acceptance-required`: mechanical rendering passes but a truthful
  semantic acceptance of the exact rendered hashes is missing or untrusted;
- `defect-blocked`: canonical artifacts fail an editorial, evidence, rights,
  privacy, or integrity gate;
- `tooling-blocked`: a canonical tool defect prevents valid execution without
  author modification of shared code;
- `recovery-required`: the prior attempt ended ambiguously or current bytes no
  longer match the last verified checkpoint;
- `release-eligible`: every local release prerequisite is current; or
- `terminal`: the batch's desired boundary is met or the presentation is
  administratively retired.

### 12.3 Execution state

- `unclaimed`
- `leased`
- `working`
- `settled-awaiting-verification`
- `blocked-interactive`
- `suspect`
- `recovery-required`

Execution state comes from the lease plus HerdR observations. It never changes
the evidence milestone directly.

### 12.4 Publication state

- `not-started`
- `curation-in-progress`
- `planned-and-locked`
- `applying`
- `active-awaiting-pages`
- `live-verification-in-progress`
- `live-verified`
- `rollback-in-progress`
- `rollback-verified`
- `release-incident-open`

Publication state is projected from both BookOps local coordination and the
authoritative remote release records. A local `production` lease alone cannot
produce any published state.

## 13. Fingerprints, observations, and acceptance

### 13.1 Artifact fingerprint

Every milestone declares its complete input path set. BookOps builds a sorted
inventory of:

```text
repository-relative path
file type
byte length
SHA-256
```

The artifact fingerprint is the SHA-256 of a canonical JSON serialization of
that inventory plus the presentation ID and gate ID. Modification times are
diagnostic only and never participate in correctness.

Symlinks, hardlink aliases, paths outside the canonical book root, unsafe
relative paths, duplicate normalized paths, and unreadable files fail the
fingerprint operation. Source intake continues to obey the stricter canonical
identity rules of the source-manifest contract.

### 13.2 Validator bundle fingerprint

A gate observation is stale when the validator semantics that produced it
change.
The initial implementation should conservatively fingerprint the declared
canonical validator/generator bundle and dependency lockfile rather than claim
an incomplete fine-grained dependency graph. Broad safe invalidation is
preferable to reusing evidence from changed tooling.

Later optimization may narrow a gate's tool dependency set only after tests
prove the declared closure complete.

### 13.3 Gate observation

```json
{
  "schema_version": 1,
  "observation_id": "sha256:...",
  "gate_id": "book-ledger-release",
  "status": "passed",
  "checked_at": "2026-08-16T00:00:00Z",
  "valid_until": "2027-08-05T00:00:00Z",
  "presentation_id": "example-book",
  "canonical_workspace": "examples/example-book",
  "artifact_fingerprint": "sha256:...",
  "validator_bundle_fingerprint": "sha256:...",
  "execution_environment_fingerprint": "sha256:...",
  "authority_bindings_fingerprint": "sha256:...",
  "command": {
    "program": "node",
    "arguments": [
      "scripts/booklib/validate-ledgers.mjs",
      "--book",
      "examples/example-book",
      "--release"
    ]
  },
  "exit_code": 0,
  "stdout_sha256": "sha256:...",
  "stderr_sha256": "sha256:...",
  "findings": [],
  "unresolved_warnings": [],
  "next_eligible_milestone": "release-eligible"
}
```

The observation records structured findings and safe diagnostics. Raw output
may be retained privately when it passes redaction rules, but its presence is
not a substitute for structured contract IDs and affected artifact hashes. The
observation is content-addressed and does not claim that any attempt advanced.

An observation is reusable only when all of these remain exact:

- presentation and gate identity;
- canonical workspace binding;
- artifact fingerprint;
- validator bundle fingerprint;
- execution environment fingerprint, including the declared runtime and
  platform semantics that can affect the gate;
- required authorization and review bindings;
- the observation has not passed `valid_until`; and
- any external state fingerprint required by the gate.

`valid_until` is the earliest expiry or mandatory-review boundary among the
authority inputs. It is null only when the gate has no time-bound authority,
review, external-state, or policy input; artifact, validator, environment, and
external fingerprints still invalidate such an observation. A scan after a
non-null boundary must reevaluate eligibility even when all files remain
byte-identical.

### 13.4 Attempt acceptance

A `gate-accepted` event binds one current observation to an execution context:

```json
{
  "observation_id": "sha256:...",
  "batch_id": "batch-2026-08",
  "presentation_id": "example-book",
  "attempt_id": "attempt-3",
  "lease_epoch": 3,
  "fencing_token_sha256": "sha256:...",
  "coordinator_instance_id": "...",
  "accepted_at": "2026-08-16T00:00:00Z"
}
```

Acceptance requires the exact current lease and scope head. An observation may
be reused by a replacement attempt only when every observation reuse predicate
still holds; the replacement records a new acceptance event under its new
epoch. A stale attempt cannot reuse its prior acceptance after fencing.

Read-only shadow scans compute and compare candidate observations without
persisting them. An explicit coordinator-owned shadow-observe operation may
persist a content-addressed observation without an attempt or acceptance event;
that mutation is labeled non-advancing and never changes durable milestone
history.

## 14. Invalidation and regression

BookOps treats regression as correct behavior, not an exceptional failure.

For every scan:

1. resolve and verify the presentation workspace;
2. evaluate source authorization and manifest stage without reading prohibited
   bytes;
3. compute milestone inputs in dependency order;
4. compare their fingerprints with current observations and accepted evidence;
5. stop at the first missing, failed, contradictory, or stale predicate;
6. mark every downstream observation or acceptance stale in the generated
   projection; and
7. emit `milestone-regressed` only when the last recorded valid milestone has
   actually moved backward.

Examples of required invalidation include:

- a changed candidate, edition, source order, extraction rule, normalized
  source root, or finalized corpus invalidates downstream mapping evidence;
- a changed mapping artifact invalidates affected approval, graph, sections,
  rendering, acceptance, and release evidence;
- changed section records invalidate rendering and decoder acceptance;
- changed generated notes invalidate their exact note acceptance;
- any render after acceptance requires a fresh matching acceptance because the
  rendered hashes and validation report may change;
- changed public asset or image-manifest bytes invalidate affected visual and
  release evidence;
- expired authorization or approval changes eligibility even if content bytes
  are unchanged; and
- changed canonical validator semantics invalidate observations produced by the
  prior validator bundle.

BookOps never silently rewrites canonical book artifacts to preserve a higher
milestone.

## 15. Coordinator lease

The system supports one authoritative coordinator. Before reading active
leases as mutable state, a coordinator instance acquires
`.infinity-notes/bookops/coordinator/active.json` through exclusive creation.

The normal owner is a foreground `bookops coordinator run --batch <batch-id>`
process. Its deterministic tick performs reconciliation, process inspection,
verification, renewal, scheduling, dispatch, and view regeneration in that
order. One-shot mutating commands may acquire an ephemeral coordinator lease
only when no supervisor is live; otherwise they fail closed. Read-only commands
remain available. The initial version does not add a network service or accept
out-of-process mutation requests while the supervisor owns the store.

The coordinator record contains:

- host identity;
- coordinator instance ID;
- process ID plus a process-start discriminator to protect against PID reuse;
- HerdR version, protocol, schema, session, workspace, and coordinator-pane
  identity when available;
- acquisition, heartbeat, and expiry timestamps; and
- schema and implementation version.

An expired timestamp alone is insufficient to steal coordinator ownership. A
replacement must prove the recorded process is absent or explicitly terminate
and fence it, retain the old record in an event, and acquire a new coordinator
instance ID.

If concurrent live coordinators are detected, all state mutation stops. Read-
only scan and diagnostics may continue.

Coordinator takeover itself is serialized. A contender must acquire an
exclusive takeover claim, prove the previous process absent or explicitly
terminate it, preserve the old ownership record through an immutable event,
and only then publish a new active record. Expiry alone never authorizes
takeover.

## 16. Resource leases and fencing

### 16.1 Lease classes

BookOps exposes four exclusive resource classes:

| Resource | Purpose |
| --- | --- |
| `book:<presentation-id>` | Private intake, mapping, authoring, repair, and book-local validation |
| `shared:platform` | Changes to shared generators, validators, skills, packages, or repository configuration |
| `shared:curation` | Tracked frontend curation and exact inventory/test updates |
| `production` | Local serialization around one rolling publication attempt |

An ordinary author holds exactly one book lease and no shared lease. Shared
leases belong to the coordinator or a separately authorized platform worker
after conflicting author work has been evaluated.

Every book-root mutation, including coordinator-generated handoff projection or
checkpoint restore, requires the global book lease. Normal verification writes
the handoff before releasing the settled author's lease. Repairing projection
drift later uses a bounded coordinator-owned projection attempt and new epoch;
it never reuses an absent or fenced author's authority.

### 16.2 Lease record

```json
{
  "schema_version": 1,
  "resource": "book:example-book",
  "batch_id": "batch-2026-08",
  "presentation_id": "example-book",
  "attempt_id": "attempt-3",
  "epoch": 3,
  "fencing_token": "...",
  "coordinator_instance_id": "...",
  "herdr_agent": "author-3",
  "herdr_pane_id": "...",
  "herdr_terminal_id": "...",
  "herdr_agent_session": "...",
  "herdr_state_change_seq": 42,
  "herdr_pane_revision": 17,
  "agent_process": {
    "pid": 12345,
    "started_at": "..."
  },
  "assigned_milestone": "sections-authored",
  "allowed_root": "/canonical/path/examples/example-book",
  "acquired_at": "2026-08-16T00:00:00Z",
  "heartbeat_at": "2026-08-16T00:00:00Z",
  "expires_at": "2026-08-16T00:00:00Z"
}
```

Acquisition uses exclusive file creation. Renewal, release, and completion
acceptance require the exact current coordinator instance, epoch, attempt ID,
and fencing token.

The active lease path is global to the resource. Epoch allocation exclusively
creates `epochs/<resource-id>/allocations/<epoch>.json`, is retained in the
immutable attempt record, and regenerates the replaceable `head.json`
projection. Deleting or releasing a lease or losing the head can never reset the
epoch. The lease's HerdR and process fields are required for adoption when an
agent exists. HerdR snapshot state alone is insufficient because process
identity and start time are not part of that snapshot.

### 16.3 Cooperative fencing boundary

All Codex processes run as the same OS user, so a JSON lease is not a security
sandbox and cannot physically prevent an obsolete process from writing. The
correctness boundary is therefore:

1. workers are instructed to assert their token before each mutating stage and
   before reporting completion;
2. the coordinator never reassigns a book merely because a lease timestamp
   expired;
3. the old HerdR pane/process must be proven absent or explicitly terminated;
4. only then may the coordinator record abandonment, increment the epoch, and
   issue a new token; and
5. any output carrying an older epoch or attempt ID is rejected even when its
   content appears useful.

This protocol prevents two legitimate writers. It does not claim hostile
process isolation.

## 17. HerdR lifecycle interpretation

HerdR is the process-control sensor, not the book-state database.

| HerdR observation | BookOps interpretation |
| --- | --- |
| Agent present and `working` | Renew liveness according to policy; evidence milestone unchanged |
| Agent `idle` or `done` after an assignment | Mark `settled-awaiting-verification`; do not advance evidence |
| Agent `blocked` | Inspect prompt/output; classify interactive question separately from durable external blocker |
| Agent `unknown` | Preserve current lease and inspect; never infer completion |
| Agent missing or pane exited | Mark attempt suspect; begin fencing and reconciliation |
| Prompt submission stalls | Inspect agent and pane state before retrying; do not create another writer |

Long source-reading periods may legitimately produce no filesystem changes.
File inactivity alone is not a crash signal. Conversely, recent file writes do
not prove that the agent process remains healthy or that its stage is valid.

## 18. Assignment and scheduling

### 18.1 Ready-queue predicate

A presentation is dispatchable only when:

- it belongs to the active immutable batch;
- its administrative disposition permits work;
- the scanner has determined an exact next milestone;
- every authorization required before that milestone is current and
  admissible;
- no human-only or material blocker prevents the work;
- no current book lease exists;
- the canonical workspace passes path and privacy checks;
- the necessary recovery checkpoint is valid; and
- the assigned agent capacity and model satisfy the batch policy.

### 18.2 Priority order

The coordinator schedules in this order:

1. fence ambiguous old writers and reconcile recovery-required books;
2. verify settled work so completed agents do not hold capacity;
3. resume books whose current bytes are valid continuations of a checkpoint;
4. dispatch new eligible work by batch priority and bounded stage; and
5. use remaining flex capacity for read-only audit or intake-safe deterministic
   checks.

Scheduling does not use percent complete. It uses the next valid transition,
blocker class, resource availability, and explicit batch priority.

### 18.3 Isolation policy without worktrees

Parallel private authoring is safe only under all of these rules:

- each active author owns a different canonical book root;
- author prompts prohibit writes outside that root;
- authors do not update `.ai/`, skills, scripts, packages, frontend curation,
  Git state, or production;
- generated note replacement remains book-local and atomic as required by the
  canonical renderer;
- a shared tool defect blocks the book and exits the authoring lease; and
- the coordinator resolves shared work under a separate exclusive lease.

## 19. Authorization and human boundaries

BookOps evaluates permissions but does not grant them.

### 19.1 Source access

Before any source-byte operation, the scanner must confirm that every exact
candidate has current affirmative `private_processing` approval with admissible
evidence and that the manifest is at the correct staged boundary. A missing,
pending, denied, expired, ambiguous, or hollow record makes the book
`awaiting-authorization` and non-dispatchable for source work.

### 19.2 Public uses

Quotation, source-visual, and derived-diagram publication remain independent
scopes. A pending public-use scope may permit private paraphrase-based authoring
when the canonical contract permits it; it blocks only the affected public
artifact or later milestone. The scheduler passes these exact constraints to
the author rather than reducing them to one rights boolean.

### 19.3 Review and approval

When a gate requires a truthful human reviewer, BookOps records
`awaiting-human-review` and releases the agent lease. An AI agent, project-owner
authorization, later validator result, or prior-workspace approval cannot be
represented as the missing human signature.

All identities remain in the required private book records. Operator views
show the approval type and status without copying the identity.

## 20. Standardized handoff projection

`book-build/handoff.json` becomes a schema-validated projection generated by
the coordinator after verification. Authors do not edit it.

It contains:

- schema version and presentation identity;
- canonical workspace identity;
- frozen source/corpus fingerprint;
- current derived milestone and artifact fingerprint;
- current gate observations and attempt-acceptance references;
- last verified recovery checkpoint;
- current authorization and approval statuses without public projection;
- active or most recent batch, attempt, and lease epoch;
- exact blockers with contract IDs and affected artifact hashes;
- first permissible next transition;
- deterministic render and decoder-acceptance bindings where applicable;
- publication boundary and remote-state references where applicable; and
- projection generation time and BookOps implementation version.

The projection is portable with the ignored private book workspace. It is not
accepted on arrival until its path binding, hashes, and canonical artifacts are
reconciled. Moving the normalized private source root continues to invalidate
the staged-intake boundary as required by the authoring contract.

The coordinator computes the underlying milestone without reading the
handoff's milestone field, then writes the projection last. A missing or stale
handoff is projection drift. It blocks a BookOps-managed release preflight until
regenerated, but it does not lower the independently proven editorial
milestone. Release validation may require a current self-consistent handoff as
an operational input; it must never use the handoff to substitute for a
canonical gate or an observation referenced by that projection.

## 21. Recovery checkpoints

### 21.1 Purpose

Events and hashes can identify the last valid state but cannot restore a JSON
ledger or section file that an interrupted process truncated or overwrote.
BookOps therefore creates a private recovery checkpoint after material verified
milestones.

Required checkpoint boundaries are:

- `source-frozen`;
- `graph-approved`;
- `sections-authored`;
- `private-authoring-complete`; and
- `release-eligible`.

The coordinator may create an additional checkpoint before a high-risk repair.
It does not snapshot every edit.

### 21.2 Snapshot manifest

Each checkpoint records:

- presentation, batch, attempt, milestone, and lease epoch;
- source-manifest and corpus fingerprints;
- exact sorted path/type/byte/SHA-256 inventory;
- files copied into the recovery store;
- files represented by identity only;
- `restorable: true|false` plus the exact restorable path set;
- explicit exclusions and the handling constraint that requires each
  exclusion;
- gate observations and acceptance events that authorized the checkpoint;
- aggregate checkpoint hash;
- creation and verification timestamps; and
- BookOps and validator bundle fingerprints.

### 21.3 Byte policy

By default, copy the small durable authoring and generated records needed to
recover work:

- source manifest without duplicating candidate originals;
- source-unit, coverage, claim, concept, thread, visual, profile, and config
  records;
- canonical section records;
- quote and image manifests;
- validation and acceptance records;
- handoff projection; and
- generated public metadata, notes, and approved assets when storage handling
  permits them.

Do not automatically copy source candidates, `source-private/`, or
`source-normalized/`. Record their exact identities and hashes. A private asset
or evidence file is copied only when its handling constraints permit storage in
the recovery root.

A checkpoint that contains identity-only records for bytes required to resume a
later stage is explicitly non-restorable for that stage. The scheduler must not
dispatch work whose recovery policy requires material bytes that the current
checkpoint is not permitted to preserve. Identity-only evidence remains useful
for comparison and forensic diagnosis; it is never presented as a byte backup.

### 21.4 Atomic checkpoint creation

Create and validate the checkpoint in an unpublished temporary directory. Then
exclusively create the absent content-addressed final directory, populate it
with the already verified durable files, flush them, and exclusively publish
the final manifest as the commit marker. Readers ignore a directory without a
valid final manifest. A crash may therefore leave an incomplete but never
trusted final directory; operation reconciliation resumes or quarantines it
only after matching its operation ID and inventory. The implementation does not
claim that ordinary directory rename is a no-clobber primitive.

### 21.5 Restore policy

Restore is an explicit coordinator action, never a scheduler side effect:

1. fence and prove the old writer absent;
2. allocate a new recovery attempt and epoch, then acquire the exact global book
   lease for recovery;
3. inventory the current damaged or ambiguous workspace;
4. preserve it as a forensic checkpoint when safe and permitted;
5. compare current, last verified, and candidate restore manifests;
6. reject a non-restorable checkpoint or select only its declared restorable
   paths;
7. restore through a temporary tree and atomic replacement where possible;
8. rerun path binding, artifact fingerprint, and the checkpoint's final gate;
9. publish a new observation and accept it under the recovery attempt;
10. emit `checkpoint-restored`; and
11. retain the new attempt and epoch when work resumes or release its lease
    after verified recovery.

No restore may silently discard newer valid work simply because it lacks a
completion report.

## 22. Crash and interruption recovery

### 22.1 Agent disappearance

```text
agent missing
→ mark attempt suspect
→ stop renewal
→ prove process absent or terminate it
→ record attempt-abandoned
→ inspect current artifact inventory
→ compare with last verified checkpoint
→ rerun the last relevant gate
→ determine first invalid transition
→ issue new epoch/token
→ dispatch replacement with exact remaining scope
```

The replacement receives canonical artifacts, current observations, accepted
checkpoint evidence, and exact blockers, not the predecessor's transcript.

### 22.2 Agent returns after fencing

Any report or file claim associated with an older epoch is stale. The
coordinator records it diagnostically but does not merge or accept it
automatically. If its bytes may contain useful work, they are compared in a
separate forensic review after the current writer is stopped; they never
justify concurrent writes.

### 22.3 Coordinator restart

```text
acquire or recover coordinator lease
→ load registry and immutable batch manifests
→ replay and validate event chains
→ inspect lease files
→ reconcile leases with actual HerdR agents/panes
→ adopt exact live attempts or fence ambiguous ones
→ scan canonical book artifacts
→ validate handoff and checkpoint fingerprints
→ regenerate views
→ resume verification and scheduling
```

Adoption is allowed only when the coordinator can prove that the same HerdR
agent, pane, attempt, epoch, token, and book root remain bound. Otherwise the
attempt enters recovery.

### 22.4 Partial control-plane write

Immutable records and ownership claims are committed only through verified
exclusive creation; replaceable records use the atomic-replace primitive from
Section 7.1. Reconciliation ignores temporary files, reports them, and never
treats their contents as events, leases, or checkpoints. It replays committed
scope events to finish or roll back their declared mutable projections. An
orphan observation or checkpoint that has no accepting/creating event remains
diagnostic and cannot advance state. A corrupt final JSON record, event hash
mismatch, or incomplete operation blocks the affected scope until repaired from
immutable predecessors or a verified checkpoint.

### 22.5 Invalid book artifact

Invalid JSON, unsafe paths, missing files, or fingerprint mismatch regress the
book to its last proven milestone. The system does not restore automatically;
the coordinator decides whether to continue a partial valid write, repair from
source evidence, or restore a checkpoint.

## 23. Blocker model

Every durable blocker contains:

- blocker ID and class;
- applicable contract/gate ID;
- affected artifact path and SHA-256 when available;
- discovery attempt, gate observation, and acceptance event when applicable;
- material consequence;
- whether an agent, coordinator, project owner, human reviewer, rights owner,
  or external service can resolve it;
- exact unblock evidence;
- first allowed action after resolution; and
- whether the book lease should be retained or released.

Default behavior releases the author lease for external, human, rights,
tooling, or production blockers so the fleet can continue with eligible books.
An interactive question may retain the lease briefly while the coordinator
answers it, but it must not become an indefinite hidden reservation.

## 24. Publication integration

BookOps treats publication as an external synchronized workflow with local
coordination around it. Preserving the release system as publication authority
does not mean preserving an insufficient protocol unchanged. The Worker and
release client must persist and expose the evidence needed to prove CL-21
publication states and to reconcile a coordinator restart.

### 24.1 Curation

Tracked frontend curation requires `shared:curation`. Only the coordinator or a
specifically authorized curation worker may hold it. Private curation readiness
does not add a catalog ID or make a book public.

The curation gate binds schema-validated tracked per-book curation, presentation
grouping, shelf/rotation manifests, exact public catalog inventory, relevant
tests, the production frontend build, and the Git tree/commit reviewed for
deployment. Generated suggestions never become curation evidence merely because
they were written to disk.

### 24.2 Production lease and remote release lock

Before a remote-aware plan begins, BookOps acquires its local `production`
lease for exactly one presentation. The release tooling must then independently
acquire the authoritative durable remote release lock that binds:

- presentation ID;
- immutable target prefix;
- exact plan hash;
- rollback snapshot; and
- observed active-pointer version.

The local lease prevents two local operators from starting publication. It
cannot replace, release, or override the remote lock.

Remote release state uses a mutable active-lock pointer plus immutable records
for the exact release attempt:

```text
<releases-root>/_private/
├── active-release-lock.json
└── releases/<release-id>/
    ├── manifest.json
    ├── plan.json
    ├── target-verification.json
    ├── activation.json
    ├── pages-verification.json
    ├── live-verification.json
    ├── rollback-verification.json
    └── closure.json
```

The exact keys may vary, but the records are immutable, hash-bound to one
another, and available through a protected read-only reconciliation endpoint.
Acquiring a later lock must not overwrite historical closure evidence.

Planning and remote lock acquisition are distinct external-state transitions.
The local plan may be computed without mutation; a remote plan becomes
`publication-planned` only after the exact immutable plan is persisted and the
corresponding remote lock is acquired and read back. Target verification is a
separate immutable record. Activation requires the Worker-visible persisted
target-verification hash rather than trusting a mutable client-side
`status: verified` field.

The production release surface has no alternate mutation path. Direct R2
upload/rebuild helpers, unauthenticated production rebuild endpoints, bootstrap
escape hatches that bypass the immutable plan, and publisher calls that omit
the remote lock are removed or made incapable of targeting production.

### 24.3 Closure

BookOps releases the local production lease only after the remote system has a
hash-bound `live-verified` or `rollback-verified` closure, BookOps reads back the
immutable closure and its complete dependency chain, and the corresponding
local event is recorded. A failed or ambiguous release remains
`release-incident-open`, retains serialization, and blocks the next book.

A `live-verified` closure binds all of:

- the reviewed release manifest and immutable plan;
- exact target and active local/public parity;
- the activated pointer and resolved catalog/routing state;
- the reviewed frontend Git commit and matching Cloudflare Pages deployment;
- the complete live verification matrix, including the named book's real chat
  response; and
- the remote lock identity and closure hash.

Live records retain target identities, status, timestamps, response/body hashes,
and redacted structured findings needed for replay. They do not retain full chat
prose, credentials, authorization identities, or private source material.

A `rollback-verified` closure binds the rollback plan, restored active pointer,
resolved catalog/routing state, matching prior Pages deployment or reviewed
replacement, complete restored-state parity, and the full live matrix against
the restored presentation.

The release client exposes explicit plan, acquire, apply, verify-target,
activate, verify-pages, verify-live, rollback, verify-rollback, reconcile, and
close operations. Each distinguishes local planning, remote mutation, and
verified terminal evidence. Secrets are supplied outside command arguments and
never copied into BookOps state.

No `published`, `finished`, or `live` milestone is derived from upload success,
an active pointer alone, a direct HTTP 200, or a local BookOps event.

### 24.4 Runtime release resolution

Immutable layer history remains append-only, but the active pointer also binds
an immutable resolved book-to-prefix routing map and one resolved catalog
snapshot. Reader requests therefore do not scan an unbounded release history to
find a book or merge every historical catalog. A publication cannot close until
the resolved routing/catalog hashes match the activated layer set.

## 25. Operator views

Views are generated from the registry, batch manifest, valid event chains,
leases, handoff projections, canonical artifact scans, checkpoint manifests,
HerdR observations, and remote release evidence.

The primary table contains:

| Field | Meaning |
| --- | --- |
| Presentation | Stable presentation ID and title |
| Evidence milestone | Highest consecutively valid canonical milestone |
| Eligibility | Ready, human-blocked, rights-blocked, defect-blocked, recovery-required, or terminal |
| Execution | Unclaimed, leased, working, awaiting verification, blocked, or suspect |
| Agent | Current HerdR name and pane, if leased |
| Attempt | Current attempt ID and fencing epoch |
| Last verified | Gate ID, artifact fingerprint prefix, and time |
| Blocker | Exact blocker class and contract ID |
| Next action | First permissible transition, not a free-form suggestion |

Generated queues include:

- ready;
- active;
- settled-awaiting-verification;
- recovery;
- awaiting authorization;
- awaiting human review;
- defect-blocked;
- tooling-blocked;
- release-eligible;
- live-verified; and
- retired.

Views never contain percent-complete estimates. A count of files, words,
threads, links, or elapsed time is not a substitute for a gate.

## 26. Intended operating patterns

### 26.1 Register a presentation

1. Validate the presentation ID and canonical relative workspace.
2. Prove no registry identity or canonical path collision exists.
3. Write the registry entry atomically.
4. Emit `presentation-registered`.
5. Do not inspect candidate bytes as part of registration.

### 26.2 Start a batch

1. Select exact registered presentation IDs.
2. Record the desired terminal boundary and execution policy.
3. Validate model, concurrency, no-worktree, path, and authorization policy.
4. Freeze the manifest.
5. Scan every presentation without violating staged-intake byte boundaries.
6. Create or reconcile the HerdR topology.
7. Dispatch only books satisfying the ready-queue predicate.

### 26.3 Complete a normal stage

1. HerdR reports the worker settled.
2. The coordinator verifies agent, pane, attempt, epoch, and token.
3. The worker lease becomes `settled-awaiting-verification`.
4. The coordinator or flex verifier scans current artifacts.
5. The canonical gate runs against the exact fingerprint.
6. The content-addressed observation is stored and read back.
7. A `gate-accepted` event binds it to the current attempt, epoch, and token.
8. A required recovery checkpoint is created and verified.
9. `handoff.json` and generated views are regenerated last.
10. The lease is released or the same worker receives the next bounded stage.

### 26.4 Encounter a human-only boundary

1. Record the exact missing authorization or review class.
2. Bind it to the affected candidate, scope, dossier, and hashes.
3. Set eligibility to the matching awaiting state.
4. Release the author lease.
5. Re-evaluate only when new admissible evidence is present.

### 26.5 Replace a failed agent

1. Fence the old process and record abandonment.
2. Reconcile current bytes against the last checkpoint.
3. Preserve useful partial work without accepting it as a milestone.
4. Determine the first invalid transition.
5. Create a new attempt, epoch, and token.
6. Dispatch only the unresolved stage and its direct dependencies.

### 26.6 Close a batch

A batch closes only when every covered presentation is one of:

- at or beyond the manifest's desired terminal boundary;
- explicitly paused with a durable external blocker accepted by the owner; or
- administratively retired with a retained reason.

Closing records the final registry set, per-book evidence fingerprints,
unresolved blockers, event-chain heads, and generated closure view. It does not
delete leases, events, handoffs, or recovery checkpoints.

### 26.7 Adopt an existing workspace

Migration never infers inventory intent from directory discovery alone and
never fabricates historical attempts. It proceeds as follows:

1. generate a read-only candidate report without reading prohibited source or
   normalized-source contents;
2. review an explicit seed manifest mapping presentation IDs to canonical
   workspaces, external observations, or exclusions;
3. bind the accepted decision set to the relevant dirty-worktree file
   inventory, catalog fingerprint, and BookOps version;
4. create the registry record and one present-tense `baseline-adopted` event;
5. allocate a baseline verification attempt and epoch and acquire the book
   lease without dispatching an author;
6. rederive mechanically reproducible observations from current bytes;
7. adopt human or semantic evidence only through an explicit provenance review;
   otherwise stop at `awaiting-human-review` or
   `decoder-acceptance-required`;
8. create only checkpoints justified by the currently proven boundary;
9. generate handoff v2 and views last; and
10. release the migration verification lease.

Legacy handoff prose, task-log narratives, schema-valid helper-generated
approval records, and mechanically generated all-score-2 acceptance do not
become trusted evidence merely because a current structural validator passes.
Schema-v1 source workspaces remain blocked at the first staged-intake boundary
they cannot prove. External live-only catalog identities remain non-authorable
observations until a canonical workspace is explicitly registered.

## 27. CLI and programmatic interface

The implementation should expose one Node-based `bookops` command surface
consistent with the repository's existing book tooling. Mutating commands
return structured JSON and require the coordinator lease. Read-only commands
remain usable for diagnosis when mutation is blocked.

The stable domain implementation lives in the private workspace package
`packages/bookops`; any root `scripts/bookops.mjs` entrypoint is a thin wrapper.
Publication orchestration lives in `packages/release-ops`, while Worker/R2
records remain the remote authority. Existing `scripts/booklib` and
`scripts/book-rewrite` commands either expose the canonical predicate as a
reusable seam or remain thin CLI adapters; BookOps does not fork their editorial
semantics into its package.

Conceptual commands:

```text
bookops inventory add|show|list|pause|retire
bookops batch create|show|start|close
bookops coordinator run --batch <id>
bookops scan [--book <id> | --batch <id>]
bookops status [--json]
bookops lease acquire|renew|assert|release
bookops attempt settle|suspect|abandon
bookops gate observe|accept|show
bookops checkpoint create|verify|compare|restore
bookops block add|resolve
bookops migrate propose|apply|adopt
bookops reconcile
bookops herdr inspect|adopt|fence
bookops publication plan|acquire|apply|verify-target|activate
bookops publication verify-pages|verify-live|rollback|verify-rollback|reconcile|close
```

The CLI must distinguish:

- a read-only observation;
- a planned mutation;
- a committed local mutation;
- an external/remote mutation; and
- a verified terminal result.

No command may infer a successful mutation from its own exit code without
reading back and verifying the committed record or external state.

Mutating one-shot commands default to a non-writing plan and require explicit
apply authorization. When a foreground coordinator is live, they fail rather
than mutate around it. Remote operations have a separate confirmation boundary
and report the exact external records that were read back.

## 28. Privacy and security

1. BookOps runtime directories use owner-only permissions.
2. The narrowly scoped private root and recovery store remain Git-ignored and
   are checked before and after every mutation; a global exclude alone is not
   accepted as repository policy.
3. Registry, events, views, and agent reports contain no source excerpts.
4. Authorization evidence and reviewer identities remain in canonical private
   book records and are represented in views only by type and disposition.
5. Secrets and release tokens never appear in events, command arguments,
   prompts, status output, or snapshots.
6. Snapshot bytes obey the source manifest's storage and redistribution
   constraints.
7. Public-identity scans remain release gates; BookOps does not publish private
   handoff or operational records.
8. Canonical paths are resolved and checked against the configured repository
   and presentation root before every write.
9. Replaceable atomic writes use a temporary path on the same filesystem and a
   final rename; immutable and ownership records use the tested no-clobber
   temp-link publication protocol. Both flush, read back, and verify committed
   bytes. Recovery reports orphan temporary paths and reconciles only a
   recognized same-operation link alias.
10. File permission, symlink, unexpected hardlink/link-count, traversal,
    duplicate identity, and unsafe-path failures stop the affected operation.

BookOps is an operational correctness system, not a hostile multi-tenant
sandbox. Agents share the user's OS authority; prompts, leases, path checks,
HerdR process control, and independent verification jointly enforce the
workflow boundary.

## 29. Failure semantics

| Failure | Required response |
| --- | --- |
| Agent reports completion but gate fails | Record the failed observation; preserve artifacts; keep or release lease according to repair scope; do not advance |
| Agent disappears | Mark suspect; fence; reconcile; recover from current bytes or checkpoint; issue new epoch |
| Agent returns after fencing | Reject old attempt; retain only as forensic evidence |
| Coordinator disappears | Recover coordinator lease only after process-absence proof; replay and reconcile all active state |
| Two live coordinators detected | Stop all mutation; allow read-only diagnosis |
| Lease file expires while agent is live | Do not reassign; inspect and adopt or fence explicitly |
| Canonical artifact becomes invalid | Regress to last valid milestone; preserve current bytes; require repair or explicit restore |
| Gate tool bundle changes | Mark dependent observations and acceptances stale and rerun before advancement |
| Authorization or approval expires | Change eligibility and invalidate affected downstream gate; do not alter content merely to retain status |
| Event chain branches, has a predecessor-hash mismatch, or is corrupt | Stop affected scope; repair from immutable predecessors; never choose a branch or edited bytes silently |
| Checkpoint copy fails verification | Do not publish checkpoint or advance a checkpoint-required milestone |
| Shared tool defect discovered | Mark tooling-blocked; release book author; acquire shared-platform lease before repair |
| Remote release fails, cannot be inspected, or is ambiguous | Retain local and remote release locks; reconcile immutable remote records; execute recorded repair or rollback; verify and read back closure before the next book |

## 30. Verification strategy

Implementation must be test-driven around invariants rather than terminal
formatting.

### 30.1 Schema and filesystem tests

- reject invalid IDs, unsafe paths, absolute registry paths, and duplicate
  canonical workspaces;
- reject tracked or over-permissive private roots;
- prove exclusive immutable create separately from atomic replace;
- prove file and directory flush/read-back behavior;
- ignore and report orphan temporary records;
- detect corrupt JSON, event forks, edited predecessors, missing predecessors,
  incomplete multi-record operations, and checkpoint inventory mismatch; and
- prove deterministic projection from identical inputs.

### 30.2 Derivation tests

Use fixture books representing every milestone and failure boundary. Prove:

- the scanner selects the highest consecutively valid milestone;
- a free-form or forged completion field cannot advance state;
- source, ledger, section, render, acceptance, rights, and validator changes
  invalidate exactly the appropriate downstream projection;
- a cached observation is reused only under exact input and tool fingerprints;
- a gate observation can be reused across attempts only under exact input,
  environment, authority, external-state, and validity-window fingerprints;
- accepting an observation under one epoch does not accept it under another;
- mechanically generated all-score-2 decoder acceptance or helper-promoted
  human approval cannot enter trusted baseline adoption without explicit
  provenance review;
- `idle`, `done`, and `unknown` never become editorial evidence; and
- blocker classification changes scheduling without rewriting canonical
  content.

### 30.3 Lease and fencing tests

- two acquisitions for one resource cannot both succeed;
- renew/release with the wrong token, epoch, attempt, or coordinator fails;
- expiry without process-absence proof cannot authorize reassignment;
- a fenced attempt's returned acceptance is rejected;
- a coordinator restart can adopt an exact live attempt; and
- an ambiguous live process requires fencing before a new epoch.

Run real multi-process races for coordinator and global resource paths. Confirm
that two different batches cannot acquire separate local files for the same
shared or production resource and that epoch allocation remains monotonic after
lease removal.

### 30.4 Recovery tests

Inject failure during:

- registry replacement;
- event commit;
- lease renewal;
- canonical JSON authoring;
- checkpoint copy and manifest finalization;
- observation creation followed by event acceptance;
- registry/event and lease/attempt commit ordering;
- render and acceptance ordering;
- coordinator restart; and
- worker replacement.

Prove that the last verified checkpoint remains available, current partial
bytes are not silently discarded, and the next attempt begins from the first
invalid transition.

### 30.5 HerdR integration tests

Use an isolated test session rather than the user's live session. Cover agent
startup, prompt settlement, blocked interaction, unknown classification,
process exit, stalled prompt, adoption, and fencing. Assert BookOps state from
structured HerdR responses rather than sidebar position or screen prose.
Pin the supported HerdR version/protocol/schema and bind adoption to agent
session, pane and terminal IDs, state-change sequence/revision, process PID, and
OS process-start evidence.

### 30.6 Publication boundary tests

- the local production lease cannot create a published state;
- a release cannot begin without release eligibility and curation;
- a second book cannot enter publication while either local or remote closure
  is incomplete;
- upload or pointer activation without parity, Pages, live matrix, and remote
  lock closure remains non-terminal;
- rollback must produce verified restored parity before locks close;
- direct uploader, unauthenticated rebuild, bootstrap, or release-client paths
  cannot mutate production without the exact immutable plan and remote lock;
- activation rejects a mutable client-only parity label and requires the
  persisted target-verification hash;
- coordinator restart reconstructs the remote state through the protected
  reconciliation endpoint; and
- closure fails without a matching Pages deployment, full live matrix,
  book-specific chat evidence, and immutable closure read-back.

## 31. Acceptance criteria

The target architecture is realized only when all of the following are proven:

1. The inventory represents candidate, active, paused, completed, and retired
   presentations without storing asserted editorial progress.
2. Exactly one authoritative coordinator can mutate BookOps state.
3. Two agents cannot legitimately hold the same book lease.
4. Every accepted agent result references an exact content-addressed gate
   observation and is separately bound to the current attempt, epoch, token,
   and coordinator.
5. A stale agent cannot advance state after fencing and reassignment.
6. An upstream artifact, authorization, approval, or validator change causes
   deterministic downstream invalidation.
7. A coordinator restart reconstructs the same views from registry, manifests,
   events, leases, checkpoints, book artifacts, and HerdR state.
8. A replacement agent resumes from the first invalid transition without
   needing the prior transcript.
9. A crash cannot destroy the only verified copy of a material authoring
   boundary when its handling policy permits private checkpoint storage.
10. Human and external blockers release agent capacity while retaining exact
    unblock evidence.
11. Author agents cannot legitimately mutate another book, shared repository
    paths, BookOps state, or production under their assignment contract.
12. Shared tooling and curation are separately serialized.
13. Production remains one book, one immutable target, one reviewed plan, one
    rollback boundary, and one verified closure at a time.
14. Generated status views are reproducible and contain no percent-complete,
    source excerpt, private identity, secret, or fabricated approval.
15. No Git worktree is created or required.
16. Global resource paths prevent different batches from independently
    acquiring the same book, shared, or production lease.
17. Event predecessor hashes detect modification of historical event bytes, and
    every multi-record operation has a tested idempotent crash-reconciliation
    rule.
18. Existing workspaces are adopted through reviewed seed decisions and
    present-tense baseline attempts without importing helper-generated approval,
    semantic acceptance, handoff prose, or fabricated execution history as
    trusted evidence.
19. A foreground coordinator can restart, adopt only an exact HerdR/process
    identity, and deterministically resume its reconciliation/scheduling loop.
20. Production has no direct upload or rebuild route that bypasses the exact
    immutable plan and remote lock.
21. `live-verified` and `rollback-verified` are reconstructable from immutable
    remote records binding parity, routing/catalog state, Pages identity, full
    live verification including book-specific chat, and remote closure.
22. Every operator milestone is backed by a distinct canonical read-only
    predicate that executes the declared closed schemas, and no supported helper
    can mechanically create trusted human approval or score-2 semantic
    acceptance.
23. Canonical rendering stages two independent generations, proves exact
    inventory equality, commits once, and invalidates prior decoder acceptance
    whenever relevant rendered or source evidence changes.

## 32. Evolution boundary

The file-backed system remains appropriate while one local coordinator owns
one HerdR fleet. Migration to SQLite or a network service should be considered
only after a demonstrated requirement for at least one of:

- concurrent authoritative coordinators;
- multi-host scheduling;
- transactional queries spanning a scale the event projection cannot handle;
- centrally managed access control for multiple operators; or
- remote observability with service-level availability requirements.

Such a migration must preserve the authority model: canonical book artifacts
remain editorial truth, event history remains append-only, leases remain
fenced, and published state remains derived from the release system. Changing
the storage engine must not turn BookOps into a second authoring or publication
authority.
