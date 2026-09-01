<!-- ABOUTME: Evidence-backed completion strategy for the two remaining I347 gates. -->
<!-- ABOUTME: Defines the real-contributor proof and truthful catalog-disposition cutover. -->

# I347 Walgit completion-gates strategy

**Date:** 2026-09-01

**Owner and reviewer:** Remy

**Status:** Executed; both gates closed and GATE 3 passed 2026-09-01

**Execution root:** `/Users/pureicis/dev/infinity-notes` primary worktree

**Related architecture:** `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`

**Related plan:** `.ai/tasks/cl0347_walgit_contributor_ingest_task_plan.md`

## Goal

Close the two remaining I347 completion gates without fabricating source
provenance, granting a contributor publication authority, retaining a hidden
manual write bypass, or deleting any existing book, release, asset, repository,
R2 object, or private workspace.

The completed state has:

1. one actual consenting contributor who proves the production edge and
   receives a durable `owner-evidence-missing` refusal with zero release-side
   effects; and
2. one explicit, hash-bound owner disposition for every physically incomplete
   live book, while the physical `workspace-incomplete` classification remains
   truthful.

## Execution outcome

The owner-supplied EPUB was byte-identical to the already finalized I348
Mammoth 1991 source for `the-little-prince`. The ceremony therefore reused the
canonical non-catalog slug instead of creating a duplicate workspace, selected
the lowest unused principal `rem-01`, and delivered an eight-file, assetless
proof packet without source-private bytes or approval artifacts. Production
accepted the exact scoped Git pushes, denied the hostile-path matrix, recorded
one idempotent `owner-evidence-missing` refusal, performed zero release calls,
and rejected non-main and forced-backward pushes. The delivered credential was
then revoked and its exact local secret copies removed; the Walgit repository
and all content assets remain intact.

The disposition gate closed against the exact 145-book inventory: 60 physical
`workspace-incomplete` rows remain visible, all 60 have current-inventory-bound
owner dispositions assigned to I351, `--show-undispositioned` returns zero, and
`--show-unresolved` still returns the same 60 physical gaps. The completion
artifact contains the exact hashes, deployment IDs, refusal identities, test
counts, safety evidence, and follow-up ownership.

## Frozen constraints

- Work only in the primary Infinity Notes worktree and the existing local
  `/Users/pureicis/dev/walgit` checkout. Do not create a Git worktree or fork.
- Do not push the local Walgit overlay upstream.
- Do not infer source provenance from public R2 output.
- Do not overwrite, delete, or move existing book or asset bytes.
- Do not invent a contributor identity, consent, slug, or delivery channel.
- Do not put private absolute source paths, tokens, or raw environment values
  in Git, Walgit, Notion, logs, or public evidence.
- Remy is truthfully both I347 Owner and Reviewer; workflow transitions remain
  separate records even though the identity is the same.

## Gate A — one real contributor

### SCQA

**Situation.** Production Walgit and its bounded application edge run local-only
commit `20474c8`. The edge is the only public ingress, Walgit has no public
domain, and the focused suites pass 45/45 edge cases and 101/101 Infinity Notes
Walgit-publication cases.

**Complication.** The retained production-containment JSON describes an earlier
deployment; the token runbook still contains nginx-era wording; the contributor
has no simple local proof-kit command; and the current contributor-mode owner
authority effect returns a status rather than causing a deterministic named
refusal. A later source-cache miss is safe but is not the most precise proof of
the intended authority boundary.

**Question.** What is the smallest truthful production experiment that proves
real identity, secret delivery, scoped Git access, packet inspection, durable
owner refusal, and zero publication authority?

**Answers.**

1. Reuse `onboard-dry-run`. It is technically convenient but organizationally
   false because the identity and credential are operator-held.
2. Assign an existing live slug. This would test the path but expose a migrated
   production repository to unnecessary main-branch change.
3. Use one actual consenting teammate and one new non-catalog proof slug. This
   is selected because it proves the human and security boundaries without
   touching live content.

### Selected design

Before onboarding, TDD the owner-authority boundary so every contributor packet
that passes fetch and packet lint refuses at `owner-evidence-missing`, records
one idempotent refusal in apply mode, and performs no source-bind, quote, ledger,
handoff, release, R2, Worker, or Pages effect. Cache state and contributor-
asserted approvals cannot change this outcome.

The contributor uses a canonical slug absent from both the live catalog and
Walgit. Before creating any workspace, the owner reconciles a supplied source
against existing private source manifests. A byte-identical existing source
reuses its canonical workspace and slug; only a genuinely new source may create
a new workspace. The proof packet is assetless and contains the required public
metadata and mappings but no manuscript bytes, handoff, owner approval,
approved human review, or secret.

The owner privately records the actual identity, bare principal, slug, consent,
delivery channel, reviewed commit, current deployment IDs, policy digest,
credential creation time, revocation owner, delivery confirmation, packet SHA,
Walgit main SHA, refusal IDs, and final credential disposition. Token bytes are
never recorded.

### Gate A acceptance

- The current production commit and deployment IDs are captured in fresh,
  sanitized evidence.
- A real person receives only one edge-only token and one public Git URL.
- Own-slug clone and fast-forward `main` push pass.
- Cross-slug, policy, settings, API, delete, force-push, non-main ref, query,
  encoded-path, and trust-header probes deny.
- Walgit has no contributor-facing public domain.
- The exact pushed SHA and packet digest are recorded.
- The owner job returns `owner-evidence-missing` and appends one idempotent
  refusal event/blocker.
- Release-side call count is zero and no token bytes occur in retained evidence.
- The token is revoked after the proof unless Remy records an explicit ongoing
  pilot disposition.

## Gate B — sixty incomplete workspaces

### SCQA

**Situation.** Applied inventory SHA-256
`b0c4ecc3b72102e50d996aa28d7965280ecf9f54f7c76860c8aa0f70ff02807b`
contains 84 `canonical-ready`, one `already-staged`, and 60
`workspace-incomplete` live IDs. Fifty-nine lack workspace-local
`source-private`; none of their known corpus hashes exists in the protected
source cache.

**Complication.** The existing recovery planner observes canonical workspaces
and BookOps checkpoints but not historical source roots or a private
owner-candidate registry. Deeper read-only inspection found recoverable inputs
that the current lanes miss:

- one local semantic repair: `the-infinity-machine`;
- fourteen legacy source roots still present, with every manifest-listed file
  matching its recorded byte count and SHA-256;
- actual raw source collections for `great-mental-models` and `nexus`, whose
  old alleged finalized manifests are not current-contract manifests and whose
  note trees do not reproduce the recorded corpus digests;
- an actual raw source collection for `poor-charlies-almanack`; and
- forty-two books with no evidence-backed local source candidate found.

The private filesystem states are 31 notes-only, 13 build-only, and 16 full.
Derived backups protect every incomplete workspace that still has `book-build`,
but intentionally exclude source manuscripts and therefore cannot create
provenance.

**Question.** Must infrastructure completion wait for forty-two absent sources,
or can the write lane be closed without misrepresenting those books?

**Answers.**

1. Reconstruct all sixty under I347. This preserves the original literal
   zero-incomplete target but depends indefinitely on missing external inputs.
2. Keep I347 open and retain the manual lane. This is truthful but preserves
   the write bypass that I347 exists to remove.
3. Preserve physical classifications, record an explicit owner disposition per
   book, and freeze unrecoverable live books against future writes. This is
   selected because it closes the write bypass while leaving current immutable
   public bytes intact and provenance claims honest.

### Orthogonal disposition contract

`workspace-incomplete` remains a physical evidence fact. A separate private
owner disposition has one state:

- `repair-now` — all required local inputs exist and a bounded repair is
  authorized;
- `reintake-ready` — a candidate source exists, but a new current-contract
  intake and approval chain is required;
- `source-recovery-required` — no source candidate is currently evidenced;
- `legacy-frozen-live` — current public bytes remain readable, but every future
  write is denied until a current intake succeeds.

Every record binds the slug, source inventory SHA, cohort, evidence digests,
source-candidate digest when present, current live snapshot digest, public-byte
impact, invalidated approvals, future-write policy, owner identity, decision
time, and successor Issue Tracker identity when recovery is deferred.

The private registry may retain canonical local paths. Persisted public or
tracked summaries retain only path-free digests and status.

### Selected dispositions

- `the-infinity-machine`: `repair-now` plus `legacy-frozen-live`. Audit evidence
  shows the lossless envelope conversion is already complete; its remaining
  decoder, claim/concept, rights, human-acceptance, and handoff work belongs to
  I351 and must not be synthesized inside I347.
- Fourteen legacy source-root books: `source-recovery-required` plus
  `legacy-frozen-live`. Their locators and old per-file evidence exist, but I351
  must record current admissible authorization before any new byte read or
  upgrade to `reintake-ready`.
- `great-mental-models`, `nexus`, and `poor-charlies-almanack`:
  `source-recovery-required` plus `legacy-frozen-live`. Candidate collections
  are located, but they are not read or fingerprinted as current sources until
  I351 records exact candidate identity and private-processing authority. The
  two old aggregate digests are not reused as proof.
- Remaining forty-two: `source-recovery-required` plus
  `legacy-frozen-live`; no evidence-backed local candidate was found.

### Cutover semantics

Add `--show-undispositioned` without weakening `--show-unresolved`:

- `--show-unresolved` continues to report physical workspace gaps.
- `--show-undispositioned` reports live IDs that have neither a verified Walgit
  source disposition nor an approved, current-inventory-bound legacy freeze.
- Cutover requires zero undispositioned IDs, not a false zero
  `workspace-incomplete` count.

A frozen book remains served from its current immutable R2 objects. It has no
manual publication exception. Any future change first requires a successful
source recovery/current re-intake and then uses Walgit. Existing objects are not
deleted, copied into a fake source workspace, or claimed as original source.

### Gate B acceptance

- All 145 live catalog IDs still appear exactly once in the physical inventory.
- Physical class counts remain honest after disposition application.
- Every incomplete ID has one closed, current-inventory-bound disposition.
- `the-infinity-machine` remains byte-preserved and frozen until I351 completes
  its source-grounded decoder remediation and genuine human acceptance.
- Every frozen slug has a current path-free public snapshot digest and
  `future_writes: deny_until_reintake`.
- `--show-undispositioned` produces zero rows and exits 0.
- Generated Issue Tracker ID I351 owns the deferred recovery program.
- Direct publication instructions are removed; Walgit or an explicitly
  evidenced platform break-glass incident is the only future write path.
- No existing book, asset, R2 object, repository, release layer, or workspace
  is deleted or overwritten.

## Ordered execution

1. Synchronize the target architecture, I347 task plan, blocker analysis,
   token runbook, and contributor onboarding contract.
2. RED/GREEN manifest validation so `exact-corpus-recovery` requires a genuinely
   current, per-file-fingerprinted manifest.
3. RED/GREEN private source-candidate and disposition schemas, deterministic
   hashing, atomic mode-0600 apply, inventory binding, and
   `--show-undispositioned`.
4. RED/GREEN deterministic contributor `owner-evidence-missing` refusal and a
   safe local packet proof kit.
5. Audit `the-infinity-machine` against its recovery envelope. Preserve its
   bytes and hand its semantic/human remediation to I351 when the mechanical
   conversion is already complete.
6. Generate proposed dispositions and public snapshot digests read-only.
7. Review and apply the owner disposition batch bound to the exact inventory
   SHA; re-run both unresolved and undispositioned views.
8. Create the successor recovery issue and record its generated identity in
   deferred rows.
9. Run the real-contributor ceremony only after the actual contributor dossier
   exists.
10. Retire direct publication, regenerate owned projections, run complete
    verification and live reconciliations, write the completion artifact, and
    submit GATE 3.

## Testing strategy (TDD contract)

### Behaviors and invariants

- Weak schema-2-looking manifests never receive exact-recovery status.
- Historical source paths are not trusted merely because they exist; candidate
  evidence is explicit and hash-bound.
- Dispositions cannot hide physical inventory errors or bind a stale inventory.
- No disposition silently defaults, contains a secret, or authorizes a write.
- Frozen books remain readable but cannot enter a direct publication path.
- Contributor packet validity never conveys owner evidence or publication
  authority.
- Apply operations are atomic and exact reruns are byte-identical/idempotent.

### Layer ownership

- Unit: manifest strength, source candidates, disposition schema, hashes,
  refusal ordering, redaction, and view semantics.
- Integration: real filesystem fixtures, atomic mode checks, Git packet fetch,
  BookOps refusal chain, and `the-infinity-machine` validators.
- Smoke: production edge health, exact contributor ACL, repository policy,
  push/clone, revocation, and zero secret leakage.
- E2E: exact real contributor Walgit SHA through the owner refusal job; final
  catalog/disposition/live-surface reconciliation.

### Ordered RED to GREEN increments

1. Reject the current weak `great-mental-models`/`nexus` manifest shape as an
   exact-recovery proof.
2. Accept an exact-recovery fixture only with current candidate/extraction and
   per-file bytes/SHA bindings.
3. Reject missing, stale, extra-field, duplicate, contradictory, and
   write-authorizing dispositions.
4. Prove `--show-undispositioned` differs from the physical unresolved view.
5. Prove contributor mode refuses at owner authority regardless of cache or
   downstream eligibility.
6. Prove apply-mode refusal is idempotent and release-side effects remain zero.
7. Prove proof-kit lint catches private source, approved reviews, assets,
   identity mismatch, and secret material before push.

### Commands and definition of green

```bash
node --test scripts/walgit-publish/migration-inventory.test.mjs
node --test scripts/walgit-publish/publish-from-walgit.test.mjs
pnpm walgit-publish:test
pnpm test:booklib
pnpm test:book-skill
pnpm verify
git diff --check

cd /Users/pureicis/dev/walgit
uv run --with pytest python -m pytest \
  tests/architecture_overview.py tests/railway_edge.py -q
git diff --check
```

Green means zero failures, zero generated-projection drift, exact idempotent
private outputs, an unchanged physical inventory unless reviewed book evidence
actually changed, zero undispositioned IDs after owner application, and no
credential or private-path bytes in retained proof artifacts.

## Rollback and recovery

- Documentation and code changes are ordinary Git changes; no commit or push is
  implied by this strategy.
- Disposition apply keeps the previous mode-0600 registry as a hash-named
  private checkpoint and changes no public bytes.
- Contributor token rollback restores the recorded prior edge deployment or
  replaces both contributor slots with undelivered values; it never redeploys
  Walgit or recreates a public Walgit domain.
- `the-infinity-machine` retains its exact private recovery envelope; no I347
  release or Walgit push occurs while its semantic/human gates remain open.
- Frozen live books continue using their existing R2 objects throughout.
