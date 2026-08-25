# I332 BookOps Execution Readiness Target Architecture

**Issue:** [I332] Restore BookOps execution readiness for 29-book pipeline<br>
**Issue Tracker:** https://app.notion.com/p/3c5f1fbef8c281fd876fec010f0ecc4b<br>
**Gate:** G1 — Target Architecture<br>
**Status:** Approved in the originating design discussion; Notion reviewer assignment and formal G1 review remain pending<br>
**Repository:** `/Users/pureicis/dev/infinity-notes`

> **Reviewer-governance amendment A1 — approved 2026-08-25:**
> `.ai/analyses/cl0332_bookops_single_accountable_human_target_architecture.html`
> supersedes every lead/non-lead, dual-person, independent-reviewer topology,
> and same-person-rejection decision in this document. New and eligible
> in-flight BookOps use one designated accountable human through separate
> hash-bound decisions at every human gate. Completed dual-person evidence
> remains legacy-valid. All source, semantic-quality, privacy, rights,
> release, recovery, and production-serialization decisions below remain in
> force.

## Executive decision

Infinity Notes will retain its existing source-intake, closed-schema, milestone,
rendering, quotation, and editorial-quality contracts. It will replace the
current set of parallel operational paths with:

1. one composed BookOps CLI for private runtime, registry, adoption, review,
   scheduling, recovery, views, and publication reconciliation; and
2. one Worker-authoritative immutable release protocol implemented by
   `@infinity-notes/release-ops`, exposed through a supported CLI, and enforced
   by protected Worker endpoints.

`release-wave.mjs`, `publish-book.sh`, direct Wrangler publication, manual
BookOps record creation, and manual HerdR dispatch will not remain independent
sources of operational truth. During migration they may exist only as strict
compatibility wrappers around the new composition roots.

The factory is not execution-ready until a clean-checkout test suite passes, a
private authoring canary closes, a replacement release and rollback rehearsal
close immutably, and the local curated catalog equals the live catalog.

## Situation and evidence

The 29 political-philosophy books have strong source foundations:

- 29 exact presentation identities;
- 29 schema-v2 finalized source manifests;
- 1,610 deterministic private source units;
- 5,470,054 normalized words;
- 29/29 read-only deterministic finalization proofs;
- current private-processing authority through 2027-08-21; and
- zero public notes or downstream editorial ledgers, so no authoring evidence
  needs to be preserved for these 29 presentations.

The system surrounding those sources is not operationally closed:

- the BookOps runtime is not narrow-ignored in the tracked repository;
- mutation commands do not consistently enforce the private runtime boundary;
- W5 adoption does not register a presentation;
- failed adoption leaves allocated attempts and duplicate epochs;
- coordinator, batch, blocker-resolution, recovery, and publication-
  reconciliation modules are not exposed through the CLI;
- coordinator prompts prohibit the private source reads required for mapping;
- scheduler and work-queue priority semantics disagree;
- draft fleet scans cannot produce `release-eligible`, leaving W6 unreachable;
- draft milestone names overstate human approval;
- root and `book-build/` image manifests can diverge;
- local curated IDs number 117 while production exposes 118, with
  `total-freedom` live-only;
- the release protocol is split across `release-ops`, `release-wave.mjs`,
  `publish-book.sh`, and Worker routes;
- the current release CLI can acquire a lock during planning and can assert
  `live-verified` without Pages or live/chat evidence;
- rollback is specified but not executable;
- the live Worker exposes protected release routes not present in repository
  HEAD; and
- a clean isolated worktree currently fails `pnpm verify` because
  `@infinity-notes/release-ops` does not declare its imported
  `@infinity-notes/note-processor` workspace dependency.

These are composition, state-model, and delivery defects. The validators are
the strongest part of the system and are not to be replaced.

## Target end state

An operator can start from a finalized source and use documented commands to
advance one canonical book workspace through:

```text
registered
→ baseline adopted
→ mapped
→ gap accepted
→ graph approved
→ sections authored
→ rendered
→ decoder accepted
→ private authoring complete
→ release eligible
→ curated
→ immutable target verified
→ activated
→ Pages verified
→ live and chat verified
→ immutable closure
```

Every transition has one authoritative predicate, one evidence shape, one
supported command path, and an explicit failure/recovery path. Production
releases remain strictly serial: a second release cannot begin until the first
has a `live-verified` or `rollback-verified` closure.

## Architectural principles

### One authority per decision

- `scripts/booklib/derive-milestone.mjs` remains the local milestone oracle.
- BookOps accepts and coordinates observations; it does not redefine editorial
  predicates.
- `book-build/image-manifest.json` becomes the sole asset-publication record.
- `@infinity-notes/release-ops` owns release contracts and client transitions.
- the Worker owns conditional remote mutation and immutable record persistence.
- Notion owns issue and review workflow state.

### Observation is not acceptance

Mechanical validators produce observations. Milestones whose names say
`accepted` or `approved` require current hash-bound human or explicitly
authorized fast-track evidence at that transition, not only at release time.
An AI may prepare a review packet but cannot populate a human signature or
default rubric dimensions to passing values.

### Plans are read-only

Every plan command must be byte-for-byte read-only toward authoritative local
and remote state unless an explicit output path is named. Release planning
must not acquire a lock. Mutation begins only at a separately reviewed `begin`
or `apply` boundary.

### Failures settle durably

Every allocated attempt terminates as `settled` or `quarantined`. Every
production release terminates as `live-verified` or `rollback-verified` before
its lock can be released. Retrying unchanged failure evidence is idempotent.

### Compatibility does not create a second state machine

Legacy scripts may parse their old arguments, but they must call the canonical
CLI/library and reject ambiguous inputs. No compatibility wrapper may compute
its own plan, lock, inventory, activation, or closure.

## Target components

### 1. BookOps command composition root

`packages/bookops/src/cli/index.ts` will become a thin parser over command
modules. A shared mutation guard will resolve the repository/runtime roots,
verify the narrow tracked ignore rule, ownership and modes, reject symlinks or
tracked/staged runtime content, and acquire coordinator ownership only inside
an explicit apply path.

Supported command families:

```text
bookops runtime doctor|audit|repair|reconcile
bookops migrate propose|apply|adopt|repair-history
bookops batch create|show|close
bookops coordinator run|step|status
bookops assignment show|settle
bookops blocker list|resolve
bookops checkpoint list|restore
bookops review packet|record|verify
bookops scan|fleet|work|dashboard
bookops release reconcile|status
```

All commands will be registered in one capability catalog used by CLI help,
documentation tests, and the generated execution graph.

### 2. Runtime and historical recovery

The tracked repository will add exactly:

```gitignore
/.infinity-notes/bookops/
```

Runtime repair is non-destructive. Existing attempt, epoch, observation, and
blocker bytes remain inspectable. The 30 invalid/unsettled adoption attempts
for the 29-book cohort will be marked `quarantined` with a reason and repair
event; epochs will never be deleted or renumbered.

Migration seed schema will add `retain-existing`, allowing a successor
proposal to cover the complete inventory without attempting to recreate
existing registry records. Adoption will assert registration before allocating
an attempt.

Blocker schema v2 will replace a precomputed unblock hash with:

```ts
interface BlockerV2 {
  blocked_observation_id: string;
  unblock_predicate: {
    gate_id: string;
    minimum_milestone: string;
  };
}
```

Resolution requires a fresh passing observation under current lease authority.
Legacy blockers remain readable and resolve only through an explicit adapter.

### 3. Milestones, stage validation, and review evidence

The ledger validator will add a stage-local form:

```text
validate-ledgers.mjs --book <root> --through <milestone>
```

The existing full draft and exact `--release` forms remain. Stage-local
validation prevents downstream missing artifacts from obscuring the current
authoring task.

The graph, gap, Welcome, and decoder gates will require the evidence their
names imply. Release mode revalidates it against final hashes and time, rather
than being the first boundary at which human provenance matters.

Review commands generate a hash-bound private packet and a blank decision
record. Only a human may complete reviewer identity, decision, rationale, and
rubric scores. Packets never contain source excerpts in BookOps runtime state.

### 4. Authoring scaffolds and controlled source access

Deterministic scaffolds will create closed-schema, explicitly pending records
for map, coverage, profile, concepts, visuals, claims, graph, config, and
review. Scaffolds never synthesize claims or passing evidence.

Coordinator prompts use capability-based access:

```ts
interface AssignmentCapabilities {
  readable_roots: string[];
  writable_roots: string[];
  prohibited_publish: true;
  prohibited_cross_book_access: true;
}
```

Mapping work receives authorized read-only access to its assigned
`book-build/source-private/` and write access only to approved downstream
artifacts. Source bytes cannot enter prompts, logs, public notes, BookOps
records, or another presentation.

A deterministic visual freezer inventories the 1,720 known private candidates,
distinguishes embedded assets from PDF page renders, and records hashes, MIME,
dimensions, candidate/source-unit binding, and disposition requirements.

### 5. Scheduling and release-aware fleet state

Priority uses one shared ascending comparator: P1 precedes P7. A batch is
immutable after its first attempt. Four author slots and one verifier slot
remain the default only after explicit batch authorization.

Fleet scan derives both modes:

```ts
interface FleetBookStatus {
  draft_milestone: string | null;
  draft_blocker: GateBlocker | null;
  release_milestone: string | null;
  release_blocker: GateBlocker | null;
}
```

W6 is emitted only when an actual release-mode derivation proves
`release-eligible`.

### 6. Single canonical image manifest

`book-build/image-manifest.json` drives:

- visual inventory hash binding;
- section validation;
- rendering;
- note validation;
- release inventory construction; and
- remote parity.

Root `image-manifest.json` is accepted only by a migration that proves it is
byte-identical to the canonical build record. Split manifests fail closed.

### 7. Curation and deployment identity

`release-ops curation check --live <worker-url>` compares local catalog IDs,
live IDs, and registered edition aliases. `total-freedom` is reported as
`legacy-live-unverified` until an owner decision either adds truthful curation
or authorizes controlled retirement.

Worker and Pages deployments require a clean tracked worktree and a full commit
SHA. The deployment embeds and exposes a build fingerprint. Release planning
refuses when local source, Worker identity, Pages identity, or reviewed commit
do not agree.

### 8. Worker-authoritative immutable release protocol

`@infinity-notes/release-ops` will export both library and CLI entry points.
The CLI uses authenticated HTTP; it does not upload production bytes through a
separately resolved Wrangler bucket.

```text
release plan
release begin
release apply
release verify-target
release activate
release verify-pages
release verify-live
release close
release rollback
release abort-before-apply
release status
```

The state flow is:

```mermaid
flowchart LR
  P["Local remote-aware plan"] --> R["Human plan review"]
  R --> B["Persist plan and acquire lock"]
  B --> U["Plan-bound upload to inactive prefix"]
  U --> T["Worker-computed target verification"]
  T --> A["Conditional pointer activation"]
  A --> PG["Pages deployment verification"]
  A --> LV["Live matrix and book-chat verification"]
  PG --> C["Immutable live closure"]
  LV --> C
  A --> RB["Conditional pointer and Pages rollback"]
  RB --> RVC["Restored parity and live verification"]
  RVC --> RC["Immutable rollback closure"]
```

The Worker persists exact no-clobber records for plan, target verification,
activation plus resolved routing/catalog, Pages verification, live
verification, rollback verification when applicable, and closure. `close`
reconstructs the full predecessor chain. A disposition flag alone is never
evidence.

Planning does not lock. `begin` re-observes pointer and target state and fails
on drift before acquiring the lock. `abort-before-apply` proves no remote
mutation, writes a rollback-verified closure, and releases the lock safely.

### 9. Generated operational documentation

A capability registry records:

```ts
interface OperatorCapability {
  command: string;
  implemented: boolean;
  cli_exposed: boolean;
  integration_tested: boolean;
  live_canary: boolean;
  deprecated: boolean;
}
```

CLI help, command reference, execution graph, and readiness labels are generated
from this registry. Documentation tests invoke every documented command in
help/dry-run mode. “Operational” requires a supported command and non-fake
integration proof; unit-tested libraries are labeled “code-ready.”

The August operations handoff will be marked obsolete. Production `upload.sh`,
direct Wrangler fallback, batch release loops, and directory-as-book-ID
examples will be removed from current guidance.

## Data ownership and boundaries

| Data | Authority | Public? |
|---|---|---|
| Candidate/source bytes | Canonical private book workspace | No |
| Source manifest and editorial ledgers | Canonical private book workspace | No |
| Attempts, leases, events, blockers | Private BookOps runtime | No |
| Review identities and approvals | Private book evidence + Notion workflow | No |
| Generated notes and approved assets | Canonical book public tree | Candidate for publication |
| Curation records | Tracked frontend curation data | Yes |
| Release records and active pointer | Worker/R2 protected release namespace | Protected records; pointer drives public view |
| Workflow status | Notion Issue Tracker v0.4 | Internal |

## Error handling and recovery

### Local mutation

- Reject unsafe runtime before ownership acquisition.
- Journal each multi-file mutation before commit.
- Settle or quarantine every attempt in `finally`.
- Retain immutable failed observations and blocker history.
- Restore only from a completely verified checkpoint under a new epoch.

### Agent execution

- Bind report to attempt, epoch, fencing token, and canonical root.
- Reject report path escapes, cross-book changes, or claimed milestone drift.
- On process ambiguity, stop mutation and retain diagnostics.

### Production release

- Persist plan and rollback snapshot before upload.
- Retain lock on ambiguous apply, parity, activation, Pages, live, or closure
  results.
- Restore content/pointer before Pages when content fails.
- Restore the matching Pages deployment after activation failure.
- Rerun exact parity and the full live matrix before rollback closure.
- Never force or delete the lock to recover.

## Migration of current state

1. Capture hashes and modes of the existing runtime and dirty release files.
2. Commit the narrow ignore rule and safe mutation guard.
3. Run `runtime repair --plan`; independently review the planned quarantine,
   mode, registry, and blocker actions.
4. Apply the repair without deleting history.
5. Generate a successor migration proposal covering the complete inventory.
6. Mark existing registry entries `retain-existing`; register the 29 new
   presentations exactly once.
7. Adopt each 29-book baseline only after registration.
8. Reconcile `total-freedom` curation before any production release canary.
9. Commit and deploy the unified Worker/release CLI from a clean build.
10. Run `why-we-sleep` as a replacement-release and rollback canary.
11. Run `the-communist-manifesto` through private authoring complete.
12. Enroll the other 28 books only after both canaries pass and the owner
    records explicit parallel/fast-track authorization.

## Test intent — G1 contract

### Critical behaviors and invariants

- Plan mode produces no authoritative local or remote writes.
- Unsafe runtime roots reject every mutation.
- Registration, adoption, retry, settlement, and blocker resolution are
  idempotent and evidence-bound.
- Priority order is identical between dashboard and scheduler.
- Release-eligible work is produced only by release-mode derivation.
- Human acceptance cannot be fabricated by a mechanical helper.
- One image manifest governs validation and publication.
- Release records form one valid immutable predecessor chain.
- Pages and book-specific live/chat evidence are mandatory before closure.
- Rollback restores pointer, Pages, parity, and live behavior before closure.
- A second release cannot begin while a lock lacks terminal closure.

### Failure modes

- missing dependency in a clean checkout;
- missing or globally supplied ignore rule;
- unregistered adoption;
- retry of unchanged blocker;
- crash after attempt allocation, lease acquisition, or observation write;
- stale approval or artifact hash;
- prompt source leakage or cross-book access;
- split image manifests;
- local/live catalog mismatch;
- dirty deployment source;
- plan review rejection;
- pointer drift between plan and begin;
- partial upload or target mismatch;
- activation race;
- Pages deploy failure;
- live/chat failure; and
- rollback interruption.

### Testability seams

- filesystem-backed temporary Git repositories for BookOps CLI integration;
- deterministic clocks and process inspectors;
- real CLI subprocess invocation rather than direct-only unit calls;
- Worker tests against fake/local R2 with conditional-write behavior;
- authenticated HTTP adapter fixtures;
- parameterized live verification harness; and
- a credentialed production smoke job separate from hermetic `pnpm verify`.

### Expected layers

- unit: contracts, comparators, hashes, pure state transitions;
- integration: CLI plus real file-backed runtime, local Worker/R2 protocol;
- smoke: clean checkout, generated docs, local frontend/Worker;
- E2E: credentialed replacement release, live matrix, and rollback rehearsal.

## Rollout gates

### Gate R0 — clean baseline

- declare all workspace dependencies;
- `pnpm install --frozen-lockfile` succeeds in a fresh worktree; and
- `pnpm verify` passes before behavior changes.

### Gate R1 — local control plane

- runtime doctor/audit/repair pass;
- one successor migration registers a canary once;
- failed adoption retry is idempotent; and
- batch/coordinator/recovery CLI integration passes.

### Gate R2 — editorial canary

- `the-communist-manifesto` reaches `private-authoring-complete`;
- review records are truthful and hash-bound; and
- a checkpoint restore rehearsal produces identical evidence.

### Gate R3 — release canary

- local/live curation parity passes;
- Worker and Pages identities match the reviewed commit;
- `why-we-sleep` replacement release reaches live closure; and
- a separate planned rehearsal reaches rollback closure.

### Gate R4 — batch enrollment

- explicit batch authorization covers the exact 29 IDs;
- author and reviewer identities are designated;
- 4+1 scheduling is enabled; and
- production remains one release at a time.

## Non-goals

- weakening any of the 25 canonical book quality requirements;
- authoring the 29 books with a bulk summarizer;
- automatically granting rights or signing human review;
- preserving direct active-prefix publication;
- creating a second batch framework outside BookOps;
- publishing any of the 29 while its relevant public scope is pending; or
- rewriting sound historical book content merely to exercise the new factory.

## Decisions still requiring human authority

1. Assign the I332 Reviewer before formal G1 submission.
2. Decide whether `total-freedom` is curated as legacy-live-unverified or
   retired through a controlled release.
3. Designate the real non-lead reviewer(s) for the 29-book editorial gates.
4. Record the exact batch fast-track/parallel authorization, if desired.
5. Approve credentialed production canary and rollback windows separately.

## Architecture acceptance criteria

The architecture is realized only when:

- all supported operator paths are exposed through and tested at their CLI or
  Worker boundary;
- no authoritative transition requires undocumented direct filesystem/R2
  edits;
- local and remote plans are reviewable before mutation;
- terminal status is reconstructed from immutable evidence rather than a
  caller-supplied claim;
- the two canaries pass; and
- the 29-book batch can enroll without discarding or fabricating provenance.
