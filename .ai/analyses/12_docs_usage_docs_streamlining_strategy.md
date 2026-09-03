<!-- ABOUTME: Strategy for streamlining, reorganizing, and re-aligning all usage docs with the codebase. -->
<!-- ABOUTME: Grounds a 15-doc audit, assigns single authorities, and sequences fixes against the remediation milestones. -->

# Usage-docs streamlining and alignment strategy

**Date**: 2026-09-02
**Author**: Claude + Remy
**Status**: Final — all three decisions made 2026-09-02: Q1 (no `docs/` dir;
everything under `.ai/`), Q2 (option C — demote the publication procedure,
keep the BookOps seam contract), Q3 (skills version governance is its own
follow-up issue). Execution awaits tracker issue creation per the CL
convention.
**References**: [analyses/cl0347_walgit_migration_gaps_remediation_strategy.md, rules/00_docs_usage.md, README.md, docs/bookops.md, docs/book-rewrite-authoring.md, knowledges/01_platform_architecture.md, knowledges/03_deployment_book_operations.md, packages/infinity-notes-skills/MIRROR_POLICY.md]

---

## Executive summary

A full audit of the 15 usage/knowledge/skill docs against HEAD `8f2cd84`
(2026-09-02, three parallel audit passes, every load-bearing claim verified
against code) found: **5 accurate, 7 partially outdated, 3 significantly
outdated, 0 obsolete, 0 security findings.** Drift is concentrated in
cross-cutting operational-flow docs (README, platform architecture,
deployment, BookOps publication); docs written adjacent to their code
(image review, Walgit onboarding, token minting, MCP usage) audit clean.

The strategy has three parts: (1) a **single-authority map** so each topic is
documented once and linked elsewhere; (2) a **phased fix plan sequenced
against the remediation milestones** — because the remediation now being
executed (perf-branch merge, GAP-01 containment, I352 runner, I351 recovery)
will invalidate exactly the docs that drifted, fixing them before the
matching milestone lands would mean writing them twice; (3) a **maintenance
mechanism** so docs stop drifting (doc updates as issue exit-gate items,
periodic audit reruns, no unreferenced "until it ships" markers).

All three decisions are made (2026-09-02): Q1 — the `docs/` directory is
retired and all guides move under `.ai/` (README stays at the root as the
router and deep-links into `.ai/knowledges/`); Q2 — option C: the BookOps doc
gives up the duplicated publication-procedure narrative to the runbook but
keeps the BookOps-owned seam contract and incident steps; Q3 — the
skills-package version governance fix is carved out as its own follow-up
issue, landing before the Phase 0 skill-doc edits.

## Context

The repo is a community project: outside contributors are expected to add
books through the Walgit lane (I347). The audit was commissioned together
with the Walgit migration remediation strategy, under the working assumption
that the remediation lands now — so this strategy treats the remediation's
end state as the target codebase state, and classifies every doc issue as
STALE-NOW, STALE-AFTER-REMEDIATION, or MISSING-COVERAGE.

## Audit verdicts (2026-09-02, HEAD 8f2cd84)

| Doc | Verdict | Severity | Headline issues |
| --- | --- | --- | --- |
| `README.md` | PARTIALLY_OUTDATED | High | Zero Walgit mentions; publish flow teaches direct rebuild that release-configured production 403s; 5 of 9 packages listed; `/api/releases/*` family absent; knowledges 04 + both Walgit docs unlinked; no deploy-branch-lineage warning. |
| `docs/book-rewrite-authoring.md` | PARTIALLY_OUTDATED | High | Teaches the older heading set that `validate-notes.mjs` rejects (the author skill teaches the current decoder set); no Walgit lane mention. Also surfaced a **code** divergence: `validate-notes.mjs` and `validate-bilingual.mjs` require different heading sets. |
| `docs/book-rewrite-image-review.md` | ACCURATE | — | Clean. |
| `docs/bookops.md` | SIGNIFICANTLY_OUTDATED | High | Headline command `pnpm bookops coordinator run --batch` does not exist; "Publication" section describes the unwired six-record chain as tracked current behavior; incident step depends on `/api/releases/status` reporting a holder; `fleet`/`work`/`dashboard`/`blockers reconcile` undocumented. |
| `.ai/knowledges/01_platform_architecture.md` | SIGNIFICANTLY_OUTDATED | High | No release layers/pointer, no Walgit/edge, no MCP; 8 of 18 Worker routes; claims rebuild is unauthenticated (false in release-configured production); 4 of 9 packages missing. |
| `.ai/knowledges/02_chat_runtime_configuration.md` | PARTIALLY_OUTDATED | Medium | Cache-header claims wrong against both worktree and deployed builds; repeats the "rebuild unauthenticated" error; runtime core all verifies. |
| `.ai/knowledges/03_deployment_book_operations.md` | SIGNIFICANTLY_OUTDATED | High | Presents direct upload+rebuild as the production path (403s); prescribes base-prefix object deletion that layered books ignore; no lock/pointer/caching/Walgit; **its best fix already exists as the perf-branch amendment** (cache contract, lock status, deployment record). |
| `.ai/knowledges/04_mcp_server_usage.md` | ACCURATE | Low | Only the "~118 titles" figure is dated (live: 146). |
| `.ai/knowledges/walgit_contributor_onboarding.md` | ACCURATE | Low | One phrase ("runs ReleaseOps into `infinity-notes/`") to re-check after I352. |
| `.ai/knowledges/walgit_token_minting_runbook.md` | ACCURATE | Low | `railway variable set` invocations unverifiable in-repo (fail-safe); post-containment branching already explicit. |
| `setup-infinity-notes-project/SKILL.md` | PARTIALLY_OUTDATED | Medium | R2 layout describes only the legacy direct layout; omits release layers, asset manifest requirement, `/api/releases/*`. |
| `author-infinity-notes-book/SKILL.md` | PARTIALLY_OUTDATED | Low–Med | "Until it ships" text for the quote auditor, which shipped; no Walgit lane mention; teaches the **current** heading set (authoring doc contradicts it). |
| `audit-infinity-notes-book/SKILL.md` | ACCURATE | Low | Cites the publish skill's runbook by a local-relative path; uses the `legacy-*` ladder vocabulary, never the disposition registry's. |
| `publish-infinity-notes-book/SKILL.md` | PARTIALLY_OUTDATED | Medium | Stop-conditions assert the six-record chain exists remotely — nothing writes those records at this baseline; becomes true only when I352 lands. |
| `publish…/references/book-publication-runbook.md` | PARTIALLY_OUTDATED | High | `no-store` post-activation gate contradicts the deployed cache contract (an operator would fail a healthy activation); mandates the unwired "release adapter" as if operational; **forked divergently** — the perf-branch version fixes caching but predates the Walgit amendments. |

Security: no credentials, tokens, or the exposed public bucket URL appear in
any audited doc. GAP-01 Phase A containment breaks nothing documented.

## Root causes (systemic, batch-addressable)

1. **Release-generation straddle.** Docs document the retired direct-upload
   lane (README, 01, 03, setup skill) and the aspirational six-record future
   (bookops.md, publish skill, runbook) — while the actual current lane
   (release-wave planning + hand-authored manifest + Worker
   lock/upload/activate/verify + manual Pages deploy) is documented nowhere
   as such. This is the docs mirror of GAP-02. I352 adds a third generation;
   without one lane-authority doc, drift triples.
2. **Doc amendments stranded on the unmerged perf branch.** Knowledge 03 and
   the runbook have their best versions on `perf/read-path-quick-wins`; the
   runbook fork is divergent (branch fixes caching but resurrects a retired
   "legacy direct publication" paragraph and drops the Walgit-only-lane
   bullet). Conflict rule for the merge: **HEAD's Walgit content + the
   branch's caching content.**
3. **Security-posture understatement.** Three docs (01, 02, 03) still assert
   the rebuild route is unauthenticated; production 403s it. One-pass batch
   fix; stale hardening claims actively misdescribe the trust boundary.
4. **"Planned / until it ships" markers never revisited.** The quote auditor
   and inventory binding shipped; `.ai/tasks/11…` still says Planned, so
   dependent doc sentences never flipped.
5. **README linkage rot.** Newer knowledges (04, both Walgit docs) and newer
   packages (bookops, release-ops, skills) never registered at the front
   door; the sanctioned community write lane is invisible from README.
6. **Skills projection fan-out with broken version governance.** Content sync
   is mechanically excellent (6–8 byte-identical copies; canonical source
   `packages/infinity-notes-skills/skills/` per MIRROR_POLICY.md), but card
   0.1.7 vs VERSION/bundle/package 0.1.0, dead `cards/notes-skills` paths in
   MAINTAINERS.md, and `check-identity.mjs` asserting a stale README string
   show no single-version invariant. Every doc fix to a skill must land in
   the package source and be re-projected/re-vendored, or copies drift.
7. **Two legacy-state taxonomies.** The runbook's `legacy-*` ladder vs the
   disposition registry's `legacy-frozen-live`/`future_writes` vocabulary
   (the code uses only the latter); the audit skill knows only the ladder.
8. **Validator drift is a code bug surfaced by the docs audit**:
   `validate-notes.mjs` and `validate-bilingual.mjs` genuinely require
   different heading sets. Needs a code fix under its own issue — not a docs
   change.

## Target structure and single-authority map

Streamlining principle: ~15 docs do not need a deep hierarchy (YAGNI). Fix
**routing, authority, and freshness**, not directory trees.

| Topic | Single authority | Everyone else |
| --- | --- | --- |
| Front door / quickstart / routing by audience | `README.md` (rewritten as router) | — |
| Contributing a book (community) | `walgit_contributor_onboarding.md` | README links; authoring guide links |
| Owner token operations | `walgit_token_minting_runbook.md` | onboarding links |
| Authoring a book (note format, headings, gates) | `author-infinity-notes-book` skill | `knowledges/07_book_authoring_guide.md` (moved from `docs/book-rewrite-authoring.md`) becomes the human-narrative companion, corrected to the decoder heading set and linking the skill for the contract |
| Image extraction/review | `knowledges/08_epub_image_review.md` (moved from `docs/book-rewrite-image-review.md`) | authoring guide cross-links (drop the duplicated extractor block) |
| Book publication (operator) | `book-publication-runbook.md` (in the skills package) | knowledge 03 and the BookOps doc link to it; README points at it |
| Platform deployment (Worker/Pages/config/secrets/rollback) | `knowledges/03_deployment_book_operations.md` (perf-branch version as base, publication content removed) | README Deployment Basics trimmed to a pointer |
| Platform architecture | `knowledges/01_platform_architecture.md` (full rewrite) | — |
| Chat runtime | `knowledges/02_chat_runtime_configuration.md` | — |
| MCP usage | `knowledges/04_mcp_server_usage.md` | README links it |
| BookOps control plane (CLI verbs, blockers, migrate, release seam) | `knowledges/09_bookops_control_plane.md` (moved from `docs/bookops.md`; scope per Q2) | — |
| Book quality contract / audit states | `audit-infinity-notes-book` skill + registry vocabulary | runbook aligns its state ladder |

Directory end state (per decided Q1): the `docs/` directory is retired.
`git mv` preserves history:

- `docs/book-rewrite-authoring.md` → `.ai/knowledges/07_book_authoring_guide.md`
- `docs/book-rewrite-image-review.md` → `.ai/knowledges/08_epub_image_review.md`
- `docs/bookops.md` → `.ai/knowledges/09_bookops_control_plane.md`
- `docs/plans/` (37 files, dormant since 2026-08-08, already a de-facto
  archive) → `.ai/tasks/00_archive_legacy_plans/`, unmodified
- `docs/` removed once empty; a repo-wide link sweep updates every
  reference to the moved paths (README, skills, knowledges, completion docs)

Naming hygiene in the same pass: number the two Walgit knowledges
(`05_walgit_contributor_onboarding.md`, `06_walgit_token_minting_runbook.md`).
README remains at the repo root as the router and deep-links into
`.ai/knowledges/` — under the no-`docs/` decision, those README links are the
community's only path to the contributor guide, so the "Contributing a book"
section must link it directly and prominently. Do not delete anything without
explicit approval.

## Decision questions for Remy

### Q1 — Where do community-facing docs live? **[DECIDED 2026-09-02: option B]**

**Situation**: the project rule says all documentation goes under `.ai/` and
"NEVER write docs to `docs/`". **Complication**: the community contributor
guide lives in `.ai/knowledges/`, which README labels "Maintainer Knowledge";
an outside contributor browsing the repo will never find it, and `.ai/` reads
as agent/internal space. **Question**: does the rule distinguish product docs
from engineering docs?

**Decision (Remy)**: no split surface — retire the `docs/` directory and
bring its contents under `.ai/` (option B). Consequences accepted and
mitigated: README (which stays at the repo root) becomes the single public
router and must deep-link the contributor guide prominently; the README's
"Maintainer Knowledge" section label changes to a neutral "Guides and
references" so `.ai/knowledges/` links do not read as internal-only. The
directory end state and moves are recorded in the target-structure section.

### Q2 — What scope does the BookOps doc keep after its move? **[DECIDED 2026-09-02: option C]**

**Decision (Remy)**: option C — the six-record chain narrative is replaced by
a link to the publication runbook; the doc keeps and sharpens the
BookOps-side seam contract (release-incident blocker shape, lease semantics,
closure-reference acceptance, evidence-bound resolution) and the incident
steps, each step linking the exact runbook section for release-plane actions.
Executes in Phase 0 together with the move.

**Situation**: `docs/bookops.md` (→ `knowledges/09_bookops_control_plane.md`)
is the BookOps operator runbook: overview, state boundaries, migrate
propose/apply/adopt, coordinator, scheduling, authorization pauses, crash
recovery, read-only diagnosis, a "Publication" section, and incident
handling. Its Publication section is one of four surfaces describing the
release protocol (with the publish skill, the publication runbook, and
knowledge 03's upload material).

**Complication**: the Publication section has two different kinds of content
fused together, and they deserve different fates.

- *Duplicated protocol narrative* (the six-record chain: plan → target
  verification → activation → Pages verification → live verification →
  closure under the conditional lock): this restates what the publish skill
  and runbook also state, describes machinery that is not wired at the
  audited baseline as "tracked, tested behavior" (the tests exist; the
  production wiring does not — the doc-level mirror of GAP-02), and will be
  rewritten by I352 regardless. Today it drifts *identically* with the
  publish skill — evidence that duplication replicates drift rather than
  cross-checking it.
- *BookOps-owned seam contract* (genuinely this doc's subject, owned by no
  other doc): publication is an external authority to BookOps; local
  reconciliation via `packages/bookops/src/integrations/release/client.ts`
  requires the production lease and accepts only immutable remote closure
  references; ambiguity retains the lease and opens a `release-incident`
  blocker (`blk-release-incident-<releaseId>`, `lease_retained: true`);
  resolution is a `blocker-resolved` event bound to an evidence hash. The
  incident-handling steps are control-plane material (blocker lifecycle),
  with one broken step (the status-route inspection) that the remediation
  fixes.

**Question**: after the move, does the doc keep the full publication
narrative, drop everything, or keep exactly the seam?

| Option | Pros | Cons |
| --- | --- | --- |
| A — full demotion: Publication section becomes one link to the runbook | Simplest; one authority | Strips the seam contract no other doc owns; incident handling loses its BookOps-side grounding |
| B — keep the full narrative | One self-contained operator doc; incidents read end-to-end | Four surfaces to rewrite at I352 and at every later protocol change; the overstatement ("tracked, tested behavior") stays until then; history shows the copies drift in lockstep |
| C (recommended) — demote the *procedure*, keep the *seam*: the chain description is replaced by a link to the runbook; the doc keeps and sharpens the BookOps-side contract (release-incident blocker shape, lease semantics, closure-reference acceptance, evidence-bound resolution) and the incident steps, each step pointing at the runbook for release-plane actions | Matches the package boundary (BookOps = control plane; release = its own plane); one protocol authority; preserves all content only this doc owns; S3's future typed-resolver CLI lands naturally here | Operators handling an incident consult two docs (mitigated: each incident step links the exact runbook section) |

Two supporting notes for the decision. First, authority placement: the
runbook (not the BookOps doc) should own the protocol because it is already
structurally the strongest surface (audit), it is procedure-shaped, and it is
projected into every agent surface (`.agents/`, `.claude/`, `.codex/`, drwn
vendor) — a repo-local doc never reaches packaged/per-skill installs, and
skills must stay self-contained (the audit found cross-skill path breakage),
so a pointer-only runbook is not viable in the other direction. The honest
cost: the authority lives behind the projection machinery, so protocol-doc
edits ride the skills sync — which is exactly why the Q3 governance fix was
carved out first. Second, timing: the Publication section is STALE-NOW
(dangerous during a real incident, when an operator would follow a
reconciliation flow that is not wired and a status step that fails), so
whichever option is chosen executes in Phase 0 together with the move — not
deferred to I352.

### Q3 — Skills-package version governance: own issue or fold in? **[DECIDED 2026-09-02: own issue]**

**Situation**: content copies are byte-identical, but card 0.1.7 vs 0.1.0
everywhere else, dead MAINTAINERS paths, and a check script enforcing a
stale README string. **Complication**: skill doc fixes must flow through the
package (bump, re-project, re-vendor via drwn) — broken version governance
makes every docs phase noisier.

**Decision (Remy)**: carve out as its own follow-up issue. Scope: one version
invariant across VERSION/bundle/card/manifests enforced by
`check-identity.mjs` (corrected to stop asserting the stale README card
name), MAINTAINERS paths fixed, README card documentation aligned with
`card-map.mjs`. Issue creation follows the CL convention (create row, read
generated ID); not preallocated here. Sequencing: it should land before the
Phase 0 skill-doc edits (items that touch the author/audit skills), since
those edits ride the same bump/re-project/re-vendor train.

## Phased plan (sequenced against remediation milestones)

Doc-only phases; no code changes ride along. Every phase ends with the
restructuring quality gate (stale-reference sweep with the root-cause
patterns above; link check; ABOUTME/metadata check).

**Phase 0 — now, remediation-independent (nothing here re-drifts):**
1. Execute the decided Q1 moves (`git mv`, history preserved): the three
   `docs/*.md` guides into `.ai/knowledges/` as 07/08/09, `docs/plans/` into
   `.ai/tasks/00_archive_legacy_plans/`, then remove the empty `docs/`
   directory. Repo-wide link sweep for every moved path.
2. Batch-fix the three "rebuild is unauthenticated" claims (01, 02, 03).
3. README: packages list (9), link knowledges 04–06, retitle "Maintainer
   Knowledge" to "Guides and references", add a "Contributing a book"
   section prominently fronting the Walgit lane (per Q1, README links are
   the community's only path in), note that release-configured production
   refuses direct rebuild, add the deploy-branch-lineage warning
   (remediation constraint 10; remove the warning after the perf merge).
4. `knowledges/07_book_authoring_guide.md`: correct the heading set to the
   decoder set; drop the duplicated extractor block; link the author skill.
5. `knowledges/09_bookops_control_plane.md`: fix/remove the nonexistent
   `coordinator run` command; document `fleet`/`work`/`dashboard`/
   `blockers reconcile`; apply decided Q2 option C to the Publication
   section in this same pass (its current content is STALE-NOW): chain
   narrative → runbook link; seam contract and per-step-linked incident
   handling retained.
6. Skill-doc edits — sequenced AFTER the Q3 governance issue lands, since
   they ride the same bump/re-project/re-vendor train: author skill flips
   the shipped "until it ships" quote-auditor text; audit skill fixes the
   cross-skill runbook path and adds the disposition-registry vocabulary
   alongside the ladder.
7. `04_mcp_server_usage.md`: refresh the catalog count. Number the Walgit
   knowledges (05/06).
8. File the validator-divergence code bug (validate-notes vs
   validate-bilingual) as its own issue — do not fix in a docs pass.

**Phase 1 — at the perf-branch merge (first remediation prerequisite):**
1. Take the branch versions of knowledge 03 (cache contract, lock status,
   deployment record) and the runbook's caching passages; resolve the
   runbook fork by rule: HEAD's Walgit content + branch's caching content;
   do **not** adopt the branch's resurrected legacy direct-publication
   paragraph.
2. Then strip the direct-upload-as-production framing from README, 03, and
   the setup skill, and document the lane split explicitly: direct
   upload/rebuild = pointer-less deployments (staging/dev/self-hosted);
   release protocol = production.
3. Update 02's cache-header claims to the deployed contract; remove
   README's deploy-lineage warning.

**Phase 2 — at GAP-01 containment (and Phase B if/when it lands):**
1. Rewrite `01_platform_architecture.md` once, against the post-containment,
   post-merge state: release layers/pointer read path, Walgit + edge in the
   architecture, all 9 packages, 18 routes (or a pointer to code), storage
   boundaries incl. the private-store decision, MCP server.
   (Rewriting 01 earlier means rewriting it again — it is the doc most
   coupled to GAP-01 + S2 + I352.)

**Phase 3 — at I352 landing (largest doc payload):**
1. Rewrite the publication runbook to the integrated runner; the publish
   skill's six-record stop-conditions flip from aspirational to actual.
2. Replace bookops.md's Publication pointer target content; fix its incident
   step (status route semantics post-runner).
3. Re-check the onboarding doc's single operator-lane phrase.
4. Reconcile the two legacy-state taxonomies into the registry vocabulary.

**Phase 4 — during I351 recovery (ongoing, light):**
1. Keep the audit skill's registry vocabulary current as books recover; no
   per-book doc edits — dispositions live in the registry, not in docs.

## Execution record

**Phases 0 and 1 executed 2026-09-02** under issue I357, after the
`perf/read-path-quick-wins` reconciliation (commit `d280735`) relieved
constraint 10 and supplied the deployed baseline. `pnpm verify` passes (exit 0,
789 node tests, 10 vitest suites, 0 failures).

- **Structure (Q1):** `docs/` retired. `git mv` preserved history for all 42
  renames: the three guides to `.ai/knowledges/07`–`09`, `docs/plans/`'s 37
  files to `.ai/tasks/00_archive_legacy_plans/`, and the two Walgit knowledges
  renumbered to `05`/`06`. Link sweep updated live pointers and the skills
  package source, then `sync:cards` + `sync:projections` propagated it; source,
  card, and projections verified byte-identical. Historical records in
  `cl0021_*` completion/plan docs were deliberately left pointing at the old
  path — they record what was created then, and rewriting them would falsify
  history. The pinned drwn vendor copy also stays at its published hash;
  re-vendoring belongs to I358.
- **Security posture:** the three "rebuild is unauthenticated" claims in 01,
  02, and 03 were replaced with the lane-dependent truth verified in
  `packages/worker/src/index.ts` — release-configured deployments require the
  `x-release-token` header *and* a held lock (403 otherwise); pointer-less
  deployments leave the route open and must be edge-protected.
- **README:** package inventory corrected 4 → 9; API list gained assets and the
  `/api/releases/*` family; storage section now describes layered resolution; a
  prominent **Contributing a Book** section fronts the Walgit lane and links
  the onboarding guide; the direct-upload flow carries an explicit lane
  callout; "Maintainer Knowledge" became "Guides and References" listing all
  nine knowledges. The planned deploy-lineage warning was **not** written —
  the merge relieved constraint 10 first, so it would have been born stale.
- **Authoring guide:** the audit's framing needed correction. The bilingual
  heading passage is *accurate* for `validate-bilingual.mjs`; the real defect is
  that the guide never documented the primary gate's set at all. Added the
  `validate-notes.mjs` heading table plus an explicit warning about the
  divergence, now tracked as code defect I359.
- **BookOps doc (Q2 option C):** the nonexistent `coordinator run` headline
  replaced with the accurate library-only description; `fleet`, `work`,
  `dashboard`, and `blockers reconcile` documented (including that reconcile
  covers only `blk-adopt-*`); the six-record narrative demoted to a runbook
  pointer while the BookOps seam contract was kept and sharpened; incident
  step 2 corrected to use the token-gated `/api/releases/lock` and to state
  that an `unknown` status is not evidence of no lock.
- **Lane split (Phase 1):** knowledge 03's upload, stale-object-deletion, and
  book-content-rollback sections now state which lane they apply to, and that
  release layers are immutable and superseded rather than edited.
- **Also:** knowledge 02's cache contract corrected to the deployed headers;
  knowledge 04's catalog figure refreshed to ~146; ABOUTME headers added to the
  three moved guides.

**Deferred, with reason:** the skill-doc content edits (author skill's stale
"until it ships" marker, audit skill's cross-skill path and registry
vocabulary) wait on I358, since they ride the same bump/re-project/re-vendor
train. Phase 2's full rewrite of `01_platform_architecture.md` is now unblocked
— GAP-01 containment and the perf merge both landed — and the merge already
corrected 01's read-flow description, shrinking that rewrite.

## Maintenance mechanism (stop the re-drift)

1. **Docs in the definition of done**: add to the issue-workflow rule that
   G3 evidence includes updating the affected authority doc(s) from the map
   above; a CLI verb, route, header contract, or lane change without its doc
   update does not pass G3. (Small `.ai/rules/` amendment; needs approval.)
2. **One authority per topic**: additions link to the authority instead of
   restating it. Redundant restatement is what turned one drift into four.
3. **Audit cadence**: re-run the knowledge-docs audit (three parallel
   passes, same grouping) after each primary remediation workstream lands —
   the audit itself is cheap and this strategy's tables make deltas obvious.
4. **No naked "until it ships"**: any planned-feature marker in a doc must
   name the tracking issue; each audit sweeps markers whose issues closed.
5. **Skill edits only through the package**: `packages/infinity-notes-skills`
   source → `sync:cards` / `sync:projections` / drwn re-vendor; never edit a
   projection copy (already policy; Q3 fixes the version invariant).

## Open questions

- The issue split is settled by Q3: two tracker issues (docs streamlining;
  skills-package version governance). Issue creation follows the CL
  convention (create row, read generated ID) and is not preallocated here.
- Post-I352 route/table maintenance for 01: keep a trimmed route table or
  replace with a pointer to `packages/worker/src/index.ts` (decide at the
  Phase 2 rewrite).

## Appendix — audit provenance

Three parallel audit passes on 2026-09-02 against HEAD `8f2cd84`
(community-facing docs; maintainer knowledges incl. perf-branch diffs of
knowledge 03 and the runbook; skills + package/duplication chain). Every
issue above carries file:line evidence in the audit transcripts; load-bearing
claims were verified against script argument parsers, `wrangler.toml`,
Worker route code, and the skills sync tooling. One imprecision in the
remediation strategy doc was surfaced and corrected in that doc alongside
this strategy: the live `/api/releases/status` `"unknown"` observation may
reflect the deployed (fixed) build reading a legacy lock-record shape rather
than the worktree's `readActiveLock` defect; GAP-01 Phase A step 1 re-probes
it either way.
