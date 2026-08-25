# BookOps operator runbook

BookOps is the private, file-backed control plane for Infinity Notes authoring.
ReleaseOps is the only production publication client. Canonical workspaces and
`derive-milestone.mjs` own editorial truth; the Worker owns remote mutation and
immutable release closure.

## Non-negotiable boundaries

- `.infinity-notes/bookops/` is private, owner-only, narrowly Git-ignored, and
  changed only through BookOps commands.
- A plan is read-only. Local mutation requires `--apply`, coordinator ownership,
  and the private-runtime guard.
- Registration precedes baseline adoption. Adoption never registers a book.
- Agents verify coverage and decoder realization but never approve or apply
  canonical state. Their records are supporting, non-operative input; BookOps
  projects them only under a held attempt/epoch lease and rolls back on failed
  canonical re-scan. Under `single_accountable_human_v2`, one designated human
  decides graph and reader architecture through separate hash-bound records.
- Source-private bytes stay in the assigned canonical workspace and never enter
  prompts, reports, public notes, dashboards, or release records.
- Production bytes move only through the authenticated, plan-bound Worker
  protocol. Ambiguity retains the lock; no force-unlock path exists.
- Publication scopes are separate from private-processing authorization.

## Read-only diagnosis

```bash
pnpm bookops doctor
pnpm bookops runtime audit
pnpm bookops status --json
pnpm bookops scan examples/<book-id> --presentation <book-id>
pnpm bookops fleet --refresh --summary
pnpm bookops capabilities --json
```

The dashboard is one synthesized next action per workspace, not the complete
pipeline. Regenerate all three views from the same evidence:

```bash
pnpm bookops:views --write \
  --source-commit <full-reviewed-commit> \
  --generated-at <iso-timestamp> \
  --cohort .ai/tasks/plib_canon_intake_map.json \
  --completed 1,2,3,4,5,6,7,8,9,10,11,12
```

## Runtime repair and registration

First inspect and plan non-destructive history repair:

```bash
pnpm bookops migrate repair-history
pnpm bookops runtime repair
```

Runtime reconciliation is also plan-bound. It inventories committed operations,
temporary aliases, incomplete checkpoints, and unhealthy event chains without
writing. Apply refuses drift and refuses a committed operation for which no
typed replay adapter exists:

```bash
pnpm bookops runtime reconcile --out <new-reconciliation-plan.json>
pnpm bookops runtime reconcile \
  --plan <reviewed-reconciliation-plan.json> --apply
```

After reviewing the exact JSON plan, apply that file (never a freshly
recomputed implicit plan):

```bash
pnpm bookops migrate repair-history \
  --plan <reviewed-history-repair-plan.json> --apply
```

When moving from a pre-I332 worktree, import its durable history through a
reviewed no-clobber plan. Views, coordinator ownership, and leases are excluded:

```bash
pnpm bookops runtime import --source <legacy-runtime-root>
pnpm bookops runtime import --source <legacy-runtime-root> \
  --plan <reviewed-import-plan.json> --apply
```

Apply only reviewed repair inputs. Then create a complete inventory proposal.
The successor-seed helper fails closed unless every identity is already
registered, belongs to the approved cohort, or is an already-recorded
nested/external/identity-blocked aggregate:

```bash
pnpm bookops migrate propose --examples examples \
  --catalog .infinity-notes/bookops/migrations/catalog-ids.txt \
  --out .infinity-notes/bookops/migrations/proposal.json

pnpm bookops migrate seed \
  --proposal .infinity-notes/bookops/migrations/proposal.json \
  --cohort <reviewed-cohort.json> \
  --reviewed-by <owner-evidence-reference> --reviewed-at <iso-timestamp> \
  --out .infinity-notes/bookops/migrations/seed.json
```

Review the exact seed, then register it:

```bash

pnpm bookops migrate apply \
  --proposal .infinity-notes/bookops/migrations/proposal.json \
  --seed .infinity-notes/bookops/migrations/seed.json \
  --coordinator <coordinator-id> --apply
```

Only after registration, verify one existing baseline:

```bash
pnpm bookops migrate adopt --presentation <book-id> \
  --workspace examples/<book-id> --batch <batch-id> \
  --coordinator <coordinator-id> \
  --canonical-repository <canonical-repository-root> --apply
```

Repairs quarantine or supersede history; they do not delete it or renumber
epochs.

## Batches, coordinator, and reviews

Batch authorization, creation, inspection, and revocation are operational.
Authorization is an immutable, private record that binds the exact cohort,
effective interval, revocation state, agent author identities and one
accountable human reviewer,
canonical public-identity scan, one repair per presentation, serialized
production, and the fixed four-author-plus-one-verifier capacity. A batch
cannot dispatch without that binding.

Plan and then record the accountable-human authorization. Schema v2 permits
agent authors but exactly one non-synthetic human signer:

```bash
pnpm bookops batch authorize --input <reviewed-batch-authorization.json>
pnpm bookops batch authorize --input <reviewed-batch-authorization.json> --apply

pnpm bookops batch create --input <reviewed-batch.json> \
  --authorization <authorization-id>
pnpm bookops batch create --input <reviewed-batch.json> \
  --authorization <authorization-id> --apply

pnpm bookops batch show --id <batch-id>
pnpm bookops batch show-authorization --id <authorization-id>
pnpm bookops batch close --id <batch-id> \
  --closed-by <owner-evidence-reference> --reason <reviewed-reason> --apply
```

An owner stop is a separate reviewed, immutable revocation. Every later
coordinator apply fails closed:

```bash
pnpm bookops batch revoke --input <reviewed-batch-revocation.json>
pnpm bookops batch revoke --input <reviewed-batch-revocation.json> --apply
```

Assignment settlement is operational. The coordinator execution family remains
capability-labeled `code-ready` until a real named-session CLI canary supplies
its integration proof. Its default planning path is read-only; do not treat a
planned response as a completed mutation:

```bash
pnpm bookops coordinator run --batch <batch-id> --max-ticks <count>
```

For a one-book canary or a private library rooted outside the active code
worktree, refresh the fleet from the exact canonical examples directory and
select one presentation that is already a member of the reviewed batch. The
plan prints the absolute canonical root and must contain exactly one
assignment:

```bash
pnpm bookops fleet --refresh --examples <canonical-examples-root>
pnpm bookops coordinator step --batch <batch-id> --presentation <book-id>
```

Mapping, source-coverage verification, section authoring, rendering, and
decoder verification are agent-ready. Gap and decoder verifier assignments use
the flex-verifier slot and may write only `book-build/coverage-verification.json`
or `book-build/decoder-verification.json`. Graph and private-completion remain
human architecture gates. Rights and production mutations remain separate
human authority.

When the capability catalog reports non-fake integration proof, effectful
bounded execution additionally names the reviewed HerdR session and parent
pane:

```bash
pnpm bookops coordinator run --batch <batch-id> --max-ticks <count> \
  --session <herdr-session> --parent-pane <pane-id> --apply

pnpm bookops coordinator step --batch <batch-id> --presentation <book-id> \
  --session <herdr-session> --parent-pane <pane-id> --apply
```

Inspect exact assignments; never infer ownership from UI order. The coordinator
considers only presentations in the bound batch, counts quarantined attempts
against the one-repair budget, rechecks authorization expiry and revocation,
reconciles durable history, observes exact HerdR process identity, and renews
only matching leases. `HERDR_ENV=1` and a parent pane that exists in the named
session are preflight requirements before it allocates any attempt:

```bash
pnpm bookops coordinator status
pnpm bookops assignment show --attempt <attempt-id>
pnpm bookops assignment settle --attempt <attempt-id> \
  --workspace examples/<book-id> --report <agent-report.json> \
  --coordinator <coordinator-id>
pnpm bookops assignment settle --attempt <attempt-id> \
  --workspace examples/<book-id> --report <agent-report.json> \
  --coordinator <coordinator-id> --apply
```

The report is only a bounded claim. For verifier targets, its proposal is
supporting input: settlement validates the exact attempt and epoch, projects
canonical evidence transactionally, reruns the oracle, and restores prior bytes
if the target is not proven. Only then may it accept the fresh observation,
update the coordinator-owned handoff, release, and settle. A reviewed failure
disposition is explicit:

```bash
pnpm bookops assignment settle --attempt <attempt-id> \
  --workspace examples/<book-id> --report <agent-report.json> \
  --coordinator <coordinator-id> --outcome quarantined --apply
```

Checkpoint restore is likewise plan-bound and never automatic. The plan binds
the verified checkpoint and the current workspace fingerprints; apply creates a
new recovery attempt and epoch before the fenced restore:

```bash
pnpm bookops checkpoint restore --presentation <book-id> \
  --workspace examples/<book-id> --checkpoint <checkpoint-id> \
  --batch <batch-id> --coordinator <coordinator-id> \
  --out <new-restore-plan.json>
pnpm bookops checkpoint restore --presentation <book-id> \
  --workspace examples/<book-id> --checkpoint <checkpoint-id> \
  --batch <batch-id> --coordinator <coordinator-id> \
  --plan <reviewed-restore-plan.json> --apply
```

Before a canonical restore, prove that the verified checkpoint can reconstruct
an absent disposable tree without writing BookOps history or copying
identity-only private source roots:

```bash
pnpm bookops checkpoint rehearse --presentation <book-id> \
  --checkpoint <checkpoint-id> --target <absent-temporary-target> \
  --out <new-rehearsal-plan.json>
pnpm bookops checkpoint rehearse --presentation <book-id> \
  --checkpoint <checkpoint-id> --target <absent-temporary-target> \
  --plan <reviewed-rehearsal-plan.json> --apply
```

Human review uses exact artifact hashes. The packet command emits JSON to
stdout; the human-authored decision is a separate file:

New and eligible in-flight books use `single_accountable_human_v2`. The first
approved graph decision creates the private policy identity; the later reader
architecture decision must match it. Historical five-gate v1 policies and
completed dual-person books remain valid. Agent coverage evidence is never
rewritten as human approval during policy migration.

### Focused visual review — normal path

The review workbench is the default local evidence path. It detects the earliest
pending gate, derives current evidence, creates the exact packet, starts a
loopback-only local server, and opens the focused view. Agent gates are
read-only and show no human decision controls. Graph and reader-architecture
gates can download a human decision; the browser cannot record evidence or
advance BookOps.

```bash
pnpm bookops review open --presentation <book-id>
```

When a private workspace is transferred outside the active Git worktree, name
its canonical book root explicitly. A path never substitutes for the
presentation identity:

```bash
pnpm bookops review open --presentation <book-id> --book <private-book-root>
```

The normal interface leads with the decision, changed artifacts, first material
questions, and blocking findings. Source-bearing mapping and graph evidence is
served only from `127.0.0.1`, with no-store responses and no write endpoints.
Draft form state is local browser convenience keyed to the packet hash; it is
not review evidence.

After downloading the decision, one command verifies the packet, designated
policy identity, time, rationale, raw artifact hashes, and reviewable-core
hashes. Plan mode
is read-only; `--apply` records the decision before applying the exact gate
adapter and then reruns the canonical milestone oracle:

```bash
pnpm bookops review finish --decision <downloaded-review-decision.json>
pnpm bookops review finish --decision <downloaded-review-decision.json> --apply
```

Rendered books may also receive an unauthenticated, public-safe review preview.
The staging preflight excludes source-private bytes, absolute private paths,
review identities, secrets, pending-rights assets, and quotations whose
publication scope remains pending. Wrangler receives its Cloudflare credential
only through its configured credential provider: cached Wrangler OAuth or the
`CLOUDFLARE_API_TOKEN` environment variable. Credentials are never accepted in
arguments or written to BookOps. The preview expires after 72 hours and is
visual evidence only: it is never gate acceptance, curation, production
publication, or release closure.

```bash
pnpm bookops review open --presentation <book-id> --stage
pnpm bookops review status --presentation <book-id>
pnpm bookops review close --presentation <book-id>
pnpm bookops review close --presentation <book-id> --apply
```

Use the lower-level packet commands below for diagnosis, automation, or recovery
when the one-command path cannot be used. They do not create a parallel review
authority.

```bash
pnpm bookops review packet --book examples/<book-id> \
  --presentation <book-id> --type <review-type> \
  --artifacts <comma-separated-artifact-paths>
pnpm bookops review verify --book examples/<book-id> \
  --packet <packet.json> --decision <human-decision.json>
pnpm bookops review record --book examples/<book-id> \
  --packet <packet.json> --decision <human-decision.json> \
  --out examples/<book-id>/book-build/reviews/<review-id>.json --apply
pnpm bookops review apply-gap --book examples/<book-id> \
  --packet <packet.json> --decision <human-decision.json> --apply
```

## Immutable publication

Set the release credential only in the environment. Every transition receives
a separately reviewed JSON input; output paths are no-clobber records.

Before planning, reconcile tracked and live curation:

```bash
pnpm release-ops curation check \
  --root packages/frontend/src/data/curation \
  --live <worker-url> \
  --decisions <reviewed-owner-decisions.json>
```

The forward sequence is:

```bash
pnpm release-ops plan --worker <worker-url> \
  --input <reviewed-plan-input.json> --output <new-plan.json>
pnpm release-ops begin --worker <worker-url> --input <new-plan.json>
pnpm release-ops apply --worker <worker-url> --input <reviewed-apply.json>
pnpm release-ops verify-target --worker <worker-url> --input <new-plan.json>
pnpm release-ops activate --worker <worker-url> --input <new-plan.json>
pnpm release-ops verify-pages --worker <worker-url> --input <reviewed-pages-evidence.json>
pnpm release-ops verify-live --worker <worker-url> --input <reviewed-live-evidence.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

For a canonical workspace, the reviewed plan input may name `book_root`,
`book_id`, `release_id`, `release_type`, and the inactive `target_prefix`.
Planning derives the exact public notes, previews, hydrated notes, search index,
layer catalog, and approved assets through the shared builder. Its no-clobber
output includes `book_id`, exact `files`, `plan`, `lock`, and activation
`pointer`, so that same reviewed plan file is accepted by `begin`, `apply`,
`verify-target`, `activate`, and `close`. Private `notes/source` is excluded.

Planning observes the active pointer, live catalog, and empty inactive target
without locking. `begin` rechecks drift, persists the plan, then acquires the
dedicated lock. The Worker validates exact uploaded bytes, conditionally
activates, persists resolved routing/catalog, and reconstructs all predecessors
before closure.

Abort before any target mutation:

```bash
pnpm release-ops abort-before-apply --worker <worker-url> --input <new-plan.json>
```

Rollback after activation requires reviewed Pages restoration and live-matrix
evidence, then the same closure command:

```bash
pnpm release-ops rollback --worker <worker-url> --input <reviewed-rollback.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

## Production verification and incidents

Production verification is credentialed, explicit, and excluded from hermetic
`pnpm verify`:

```bash
pnpm verify:production <reviewed-production-config.json>
```

It requires tracked/live catalog parity, a clean reviewed commit, matching
Worker and Pages build identities, representative API/UI/asset/search evidence,
screenshot hashes, and a real book-chat response hash. It never stores chat
prose.

For an incident, retain the lock and inspect protected state:

```bash
pnpm release-ops status --worker <worker-url> --release-id <release-id>
pnpm bookops release status --worker <worker-url> --release-id <release-id>
```

Reconstruct or roll back; never delete or force the pointer. BookOps accepts a
publication only from an immutable Worker closure reference. Immediately after
remote closure, plan and then apply local reconciliation while the book still
derives release eligible:

```bash
pnpm bookops release reconcile --worker <worker-url> \
  --release-id <release-id> --presentation <book-id> \
  --workspace examples/<book-id> --coordinator <coordinator-id>

pnpm bookops release reconcile --worker <worker-url> \
  --release-id <release-id> --presentation <book-id> \
  --workspace examples/<book-id> --coordinator <coordinator-id> --apply
```

Reconciliation creates a dedicated local production attempt and epoch, accepts
only the Worker's released-lock-bound closure digest, appends it to the existing
presentation event chain, then releases and settles local authority. Ambiguity
retains the production lease and creates one idempotent release-incident
blocker. The release token remains environment-only.
