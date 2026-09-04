<!-- ABOUTME: GATE 2 task plan for secure walgit contributor ingest, evidenced release, -->
<!-- ABOUTME: containment, contributor onboarding, catalog staging, and write-lane cutover. -->

# Walgit Contributor Ingest Implementation Plan

> Execute via the plan-execution skill (`executing-plans` or `subagent-driven-development`) only after Gate 0 passes.

**Status:** Implementation complete; GATE 3 passed 2026-09-01; local branch retained for integration without upstream push
**Created:** 2026-08-30
**Updated:** 2026-09-01 after production proof and completion-gate investigation selected deterministic contributor refusal plus explicit legacy-freeze dispositions
**Goal:** Build one owner-controlled, resumable CLI that ingests a recorded walgit commit, refuses untrusted or incomplete packets with durable evidence, and releases only owner-authorized packets through the existing production protocol; then prove containment, onboard one contributor, stage the recoverable catalog, and retire direct publication only when every cutover gate is closed.
**Architecture:** `scripts/walgit-publish/` owns packet staging, object-safe Git transport, owner-evidence binding, canonical BookOps gating, and a resumable release adapter. BookOps owns blocker and handoff authority; the Worker release lock carries walgit provenance or explicit break-glass provenance. Contributor Bearers exist only at a bounded application edge; it fully spools each at-most-100-MiB request before connecting upstream, then authenticates to Walgit as non-admin `edge-hop` and sets `X-Walgit-Principal`, which Walgit accepts only from that trusted forwarder. Different editorial and independent humans remain the book-quality default; a closed, per-book, eight-hash-bound exception truthfully represents Remy as both roles for the `why-we-sleep` rights/hash-only rebind. The Worker continues to read only `infinity-notes/` on R2—walgit remains a write/provenance lane, never a reader-serving dependency.
**Tech Stack:** Node 20-compatible ESM (`node --test`; local Node 26 is supported), pnpm 10.16, system Git >= 2.46, existing BookOps/booklib oracles, Hono Worker release routes, walgit pinned to a reviewed upstream commit, a dependency-free Node application edge tested against fake and real Walgit upstreams in Docker, Railway, Cloudflare Workers/Pages.

**Canonical issue identity:** The CL Issue Tracker generated **I347** (`3ccf1fbe-f8c2-811c-bedc-dcdb9060fa4b`). All architecture, plan, review, branch, PR, and completion artifacts use the zero-padded `cl0347_` / `I347` identity.

**References:**

- `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`
- `.ai/analyses/00_archive/cl0347_walgit_blocker_resolution_strategy.md`
- `.ai/tasks/00_archive_legacy_plans/cl0347_walgit_completion_gates_strategy.md`
- `.ai/knowledges/05_walgit_contributor_onboarding.md`
- `.ai/tasks/plib_canon_authoring_campaign.md`
- `scripts/booklib/derive-milestone.mjs`
- `scripts/booklib/validate-ledgers.mjs`
- `scripts/booklib/build-source.mjs`
- `scripts/book-rewrite/audit-quote-integrity.mjs`
- `scripts/book-rewrite/release-wave.mjs`
- `scripts/book-rewrite/publish-book.sh`
- `packages/bookops/src/domain/blockers.ts`
- `packages/bookops/src/views/handoff.ts`
- `packages/bookops/src/stores/events.ts`
- `packages/release-ops/src/client.ts`
- `packages/worker/src/releases.ts`
- `packages/worker/src/release-records.ts`
- `packages/infinity-notes-skills/skills/publish-infinity-notes-book/SKILL.md`
- `packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md`
- `https://github.com/tobi/walgit`

---

## Gate 0 — authority to execute

No implementation, commit, deployment, token mutation, production lock, or bulk push starts until every item below is true:

- [x] The Issue Tracker row exists with generated ID 347 and every local artifact uses `cl0347_`.
- [x] The issue page records motivation, objectives, target end state, and verifiable success criteria.
- [x] The Welcome-byline generator migration is closed for all 88 current generator-owned workspaces: 59 safe one-file regenerations plus 29 already migrated, 29 release-grade quote audits refreshed with waiver counts preserved, no migrated workspace blocked at `rendered`, and 21 legacy/demo/rollback exceptions recorded for Task 7 inventory.
- [x] The target architecture is synchronized with Decisions C–F and amended GATE 1 is passed.
- [x] GATE 1 and GATE 2 passed through workflow-v0.4 status/table/thread transactions; Remy is both Owner and Reviewer, with review and Owner acknowledgement recorded as separate transitions.
- [x] Workflow-rule projection drift is recorded: the active machine contract names `.ai/rules/org-wide/06_issue_workflow.md` and `.ai/rules/repo-wide/{01_git_conventions,02_test_stack}.md`, while this checkout has only the older flat `.ai/rules/` files; I347 follows the active v0.4 contract and does not mix the legacy workflow.
- [x] This plan and its synchronized architecture/review record are committed as the G1/G2 review candidate.
- [x] Execution runs in the primary checkout at `/Users/pureicis/dev/infinity-notes` on branch `codex/i347-walgit-contributor-ingest`; `pnpm install --frozen-lockfile` and `pnpm verify` pass there. No separate I347 worktree is used.
- [x] The private-workspace topology is explicit: implementation code and ignored private books share the primary repository root, with canonical books remaining under `/Users/pureicis/dev/infinity-notes/examples`; operator commands use absolute workspace paths and never copy or rebind `source-private` merely to satisfy checkout topology.
- [x] The local-only walgit overlay/base decision in Decision E is recorded; Task 5 pins reviewed upstream bytes locally and never pushes the deployment overlay to upstream or a fork.
- [x] The production replay choice in Decision F is recorded. `politics-as-a-vocation` remains the text-only replacement proof because it isolates ingest/release parity from new-book curation and reader-visible content, despite 13 eligible unpublished alternatives now existing.
- [x] Remy is the named execution and rollback owner; every production or Railway mutation still requires its exact change-window approval immediately before the mutation.

Primary-worktree setup commands after the issue and G2 state are authoritative:

```bash
cd /Users/pureicis/dev/infinity-notes
git status --short --branch
git switch codex/i347-walgit-contributor-ingest
pnpm install --frozen-lockfile
pnpm verify
```

Expected: the primary checkout is on the I347 branch, the committed plan is present, unrelated user files remain untouched, dependency installation exits 0, and the baseline `pnpm verify` exits 0 before the first RED test. Do not create an auxiliary I347 worktree.

---

## Verified baseline — 2026-08-30

These are starting observations, not permanent truths. Gate 0 rechecks them; Task 0.2 owns the walgit-specific pin and Task 0.3 owns the repository/live baseline.

1. `pnpm verify` exits 0 on the current repository baseline.
2. Project skill projections pass `pnpm --dir packages/infinity-notes-skills run sync:projections -- --check`.
3. Walgit `/healthz` and `/readyz` return 200, but readiness reports an empty revision; the deployed commit cannot be proven from health metadata.
4. `books/onboard-dry-run.git` `refs/heads/main` is `9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a`; its direct parent `9911f1bf306cf707020e3f3f9c32fbca3b161d7c` is the pre-amendment packet recorded below.
5. The dry-run packet derives `mapped` and blocks at `gap-accepted` because `unit-1` is not independently reviewed.
6. The live Worker catalog contains 131 IDs.
7. After the Welcome-byline migration and audit refresh, fresh release derivation across the 29-book campaign finds 26 `release-eligible` books and 3 at `rendered` awaiting decoder acceptance. Thirteen eligible books are live and thirteen are unpublished.
8. `politics-as-a-vocation` is live, `release-eligible`, text-only, and has byte-identical empty root and `book-build/` image manifests. It remains the selected replacement proof as the lowest-variance parity exercise; the choice is deliberate, not forced by an empty unpublished set.
9. The BookOps runtime contains 47 blocker records and zero `blocker-resolved` events.
10. Of the 131 live catalog IDs, 32 lack a usable top-level local metadata workspace, 44 lack local notes, 43 lack a source manifest, and 59 lack `source-private`. Bulk staging cannot truthfully assume complete local inputs.
11. The local `/Users/pureicis/dev/walgit` clone is at `8e3ece5` with six untracked overlay files; the plan's former `live-smoke.sh` claim was false. Remote upstream `main` is `6d8fa54`, which includes admin separation for repository deletion and policy mutation.
12. `rights/grants.json` exists only in planning documents; no schema, validator, or owner registry exists in code.
13. Welcome-byline migration evidence: 109 Welcome surfaces discovered; 88 current generator-owned workspaces carry the byline; 21 legacy/demo/rollback exceptions are classified; all 29 existing release-grade audits were regenerated through the auditor with waivers preserved; no migrated workspace is blocked at `rendered`.

Refresh commands:

```bash
pnpm verify
git ls-remote https://github.com/tobi/walgit.git HEAD refs/heads/main
git -C /Users/pureicis/dev/walgit status --short --branch
node scripts/booklib/derive-milestone.mjs --release \
  /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation --json
```

The authenticated walgit `ls-remote` and live catalog/roster scan must use the token-safe transport and preflight tooling created below; do not put bearer tokens in command arguments.

### Execution evidence amendment — 2026-08-31

These observations were produced by the implemented lane against the configured Railway production service. They amend the execution baseline; they do not change the selected architecture or relax any trust boundary.

1. A token-safe authenticated `ls-remote` against `https://walgit-production.up.railway.app/books/onboard-dry-run.git` proved `refs/heads/main` is exactly `9911f1bf306cf707020e3f3f9c32fbca3b161d7c`.
2. Railway exposes the operator-held secret by the name `WALGIT_TOKEN_ONBOARD_DRY_RUN`. The value was never printed, placed in argv, persisted in a packet/event, or passed into the Git child environment.
3. The first CLI attempt relied on `RAILWAY_PUBLIC_DOMAIN`, but `railway run` did not provide that value in the child environment. The job refused at `fetch-inspect` with `Walgit base URL is required`, before network access or a packet digest. The live command now supplies the already observed public base explicitly rather than assuming Railway will inject it.
4. A second attempt supplied the explicit `--base-url` and exposed a separate implementation defect: `createDefaultEffects(...)` read the orchestration wrapper rather than the captured CLI input, so the valid value still did not reach the secure transport. The failure again occurred before a packet digest and wrote no refusal event or blocker. A focused regression test now proves exact base URL, slug, SHA, and token-source propagation.
5. After that wiring correction, authenticated fetch, main-ancestry proof, object inspection, materialization, packet digesting, packet lint, and contributor-authority checks all passed. The live packet digest observed at the next boundary was `eb3131371839cbe0dd482fced57df185df1a7a8f96a058eb9eca9acb865730c3`.
6. The run then failed at `source-bind` because macOS returned the lexical job path under `/var/folders/...` while `realpath` returned the same directory under `/private/var/folders/...`. The packet leaf was a real directory, not a symlink; the implementation incorrectly equated different ancestor spellings with an unsafe leaf.
7. The source-cache unit fixtures had canonicalized their temporary roots before calling the binder, so they did not exercise the real fetch-to-bind seam. This is a demonstrated coverage gap, not evidence that the source-cache design is wrong.
8. The verified synthetic source cache was seeded owner-side at corpus SHA-256 `006f1767b93ef6ea23d5ce3796c1dd12982630f728dafb93ec2e5fe014652d27`, with one regular source unit. `.infinity-notes/source-cache/` is owner-private runtime state and must remain ignored.
9. After all failed dry-runs, the `onboard-dry-run` presentation had zero walgit refusal events and zero `blk-walgit-onboard-dry-run-*` blockers. The release seam was not reached.
10. No observed output contained the bearer value, a token file, or a private source path. The next live attempt must reconfirm this rather than infer it from the earlier runs.
11. With exact owner approval, one fast-forward commit updated only `book-build/source-manifest.json` to bind the reviewed synthetic source. The remote advanced from `9911f1bf306cf707020e3f3f9c32fbca3b161d7c` to `9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a`; `git diff-tree` reported exactly one modified file and zero asset changes.
12. The authenticated dry-run at the new SHA passed fetch, ancestry, object inspection, packet lint, contributor-authority refusal, source binding, and quote audit. It produced packet SHA-256 `e7b1dddd2ed1bedeae7eead08595409afd53a9bcf082cc2661f956a8eb22fcef`, derived `mapped`, and refused at `gap-accepted` with exact error `coverage-ledger.json: unit-1 review_status must be independently_reviewed`. Refusal/event/blocker/release-journal counts and retained job-directory counts remained zero.
13. After exact owner approval, the first `--apply` recorded event `ccfc6fcef4e46daf1affeb550a529de73397fce14b77e93a184a13c988a30466` and blocker `blk-walgit-onboard-dry-run-gap-accepted-ccfc6fcef4e46daf`. The exact second apply returned both identities with status `existing`; counts remained one event and one active blocker, the event remained the presentation genesis with null predecessor, release journals and retained job directories remained zero, and BookOps passed 150/150 tests.

### Execution evidence amendment — production proof and downstream gates

1. Owner-staged `politics-as-a-vocation` was pushed to `books/politics-as-a-vocation.git` as exact Walgit main SHA `038544d5043174fe7865ac22dae48739aef5c8c3`; a fresh packet verification produced SHA-256 `de117343b1e1ff59f14a8b3115b6cfe7dab9a86f18b5f1b3623db64cfc755442`, 55 packet files, zero assets, and zero private-source files.
2. Replacement release `i347-politics-038544d5-r2` bound input SHA-256 `3cba103bf185099e5e4c57efc36c805de9cdf9d013bbcf729572db78ee541488`, plan SHA-256 `c0f27b8b8c3fc8fa529d3b4a953e2e63fb8512d2560a9800cfc8a6d4742ddcdb`, manifest SHA-256 `96032af9a716d7e961d24e6d9481566c199e282ecbcde0ace24f4a462ac7d933`, and frontend/Worker commit `580a242a01e9e48b209e5419119598deb149204c`.
3. The release uploaded exactly 80 new objects under immutable prefix `infinity-notes/releases/i347-politics-038544d5-r2/books`, verified exact target inventory, and appended one active-pointer layer. No canonical book, asset, or prior release object was deleted, overwritten, or pruned.
4. Production Worker version `bee9345c-ddd6-46fd-9622-6145fb459dd0` serves the release from `carto-captures`; Pages deployment `1ecaf7fa-a22b-4480-bb07-bfecb4dee736` serves frontend commit `580a242`. Catalog cardinality remained 145 with one `politics-as-a-vocation` identity.
5. Automated health/catalog/reading/previews/chat, desktop, 390×844 mobile, substantive note, and About/source checks passed. The private live-evidence file is mode 0600 with SHA-256 `0b291963df0279eca02f6328ba257f0bdff88ee62cc3eaf8fa6f1008ce384afd`.
6. The production lock is released with disposition `live-verified`, the pointer still ends at the exact release layer, and BookOps closure event `063ace0ca6e48a52dc6205003eec2ed29ff13b406136db5643f4e62630c3d222` binds Walgit SHA, packet, release, plan, Pages, and live evidence. Exact rerun returns `already-live-verified` without a second release.
7. Local-only Walgit overlay commit `cb517b4` contains the fail-closed nginx edge. Twenty-six container cases pass, including anonymous/unknown 401, owner access, the four exact contributor smart-HTTP operations, cross-slug/admin/method/query/encoded-path 403, trust-header stripping, mode-0600 runtime secrets, invalid configuration refusal, and independent upstream re-authentication. The branch is not pushed upstream or to a fork.
8. The Walgit fast unit/integration tiers and bounded all-target warnings build pass. Two upstream wall-clock tests were repaired only in test fixtures: a daily/weekly Monday collision and a maintenance fixture that selected the previous weekly base on Mondays.
9. Read-only Railway discovery found one production environment, one `walgit` service, and a directly public `walgit-production.up.railway.app` domain; no non-production environment or edge service exists. Creating the edge and removing the direct domain are explicit external mutations. Under the active non-destructive constraint they remain unapplied, so live containment, revocation, and Phase 6 contributor minting remain blocked.
10. The owner-only token runbook and contributor onboarding now require edge-only 32-byte contributor credentials, active/next edge rotation slots, a separate non-admin trusted `edge-hop`, exact principal/slug ACLs, direct-host 401 proof before domain removal, token-safe stdin/credential files, owner-only policy validation/dry-run/PUT, out-of-band delivery, edge-only rotation/revocation, and rollback. No real contributor identity, slug, consent, or delivery channel has been supplied; none was invented.
11. The applied private migration inventory reconciles all 145 live IDs exactly once against committed curation: 81 `canonical-ready`, 63 `workspace-incomplete`, one `already-staged`, zero `packet-ready-source-missing`, and zero `live-only`; inventory SHA-256 is `d049826f3c81f35ba555ec6e882b36e3ee1ebe0a00e2cd525a5a2cf2182ac336`. Exact reapply is byte-identical and reports `unchanged`.
12. Restartable wave code defaults to dry-run, caps waves at ten, writes a mode-0600 fsynced journal only after remote SHA/tree verification, resumes exact packets, creates a new commit for changed packets, stops on the first push/verification/census failure, and aborts on storage budget before materialization. First dry-run wave proposes ten books totaling 13,959,057 bytes; it created no packet directory, journal, or network write.
13. The unresolved view names 63 exact workspace evidence gaps and exits nonzero. Owner evidence is required one ID at a time; public R2 output is not treated as provenance.
14. All 51 canonical-ready asset-bearing live candidates currently stop at `rendered` on missing decoder acceptance. Most also have pending `source_visual_publication`; `theory-and-reality`, `thinking-in-bets`, and `trades-quotes-and-prices` have approved source-visual status but still lack genuine human decoder acceptance. `how-to-solve-it` has one byte-verified 178,839-byte cover but pending source-visual and quotation-publication rights plus decoder, quote, handoff, and schema blockers. No human signature or rights grant was fabricated, so the asset proof and direct-lane retirement remain blocked.
15. The blocker-resolution investigation is recorded in `.ai/analyses/00_archive/cl0347_walgit_blocker_resolution_strategy.md`. Reviewed upstream Walgit already supports an authenticated non-admin `trusted_forwarder` that may set `X-Walgit-Principal`; this lets contributor Bearers remain edge-only and return 401 at the direct Walgit host. The investigation also identifies `why-we-sleep` as the lowest-risk asset candidate: one 73,428-byte JPEG, current 50-note Remy decoder acceptance, an exact recoverable root image manifest, and six release-ledger errors tied to missing image/handoff projections. Its authoritative cover scope remains pending and must be reconciled explicitly.
16. Task 5.1a is implemented on the local-only Walgit overlay at commits `795a636` and `1e1ff31`. Walgit configuration contains only `me` and non-admin `edge-hop`, with `trusted_forwarders=["edge-hop"]`; nginx terminates active/next contributor Bearers, replaces upstream authorization with the hop credential, binds the mapped principal, strips spoofed trust headers, and preserves literal route ACLs. RED failed on the superseded single-token design; GREEN passed 33 Python edge/architecture contracts, the native Rust trusted-forwarder unit, shell syntax, and the Docker image build. The sole remote remains `https://github.com/tobi/walgit.git`, and no overlay commit was pushed.
17. Railway environment `i347-containment` (`fa097698-9422-47cf-88fe-a2868be0dccc`) and offline edge service `i347-edge` (`72ae14d7-141d-4623-98b2-c849c70dff4e`) were created additively but contained no deployment, domain, volume, repository, or data. Official Railway environment evidence showed that an empty environment cannot attach the existing Walgit service through `railway up`. A second environment, `i347-containment-v2` (`b8fa94af-9b8b-4b72-a55d-628812559900`), was therefore created as an undeployed production duplicate with initial deploys suppressed. Its store prefix was changed before deployment to `walgit/i347-containment-v2`, and distinct mode-0600 owner, hop, active, and next credentials were generated. Exact Walgit commit `1e1ff31` deployed successfully; health and readiness return 200, owner and hop authentication return 200, and the edge-only contributor returns 401 directly even with a spoofed forwarded principal. Deployment logs contain none of the four staging credentials. Production remained unchanged. Exact deletion approval for the never-deployed old edge was executed; the final two-service topology and evidence are recorded in item 22.
18. The read-only remediation planner is implemented at commit `d75047e`. Against initial inventory `d049826f3c81f35ba555ec6e882b36e3ee1ebe0a00e2cd525a5a2cf2182ac336`, it reproduced exactly 4 `local-repair`, 2 `exact-corpus-recovery`, 14 `legacy-reintake`, 43 `full-reconstruction`, and 0 `owner-decision-required` rows, with deterministic plan SHA-256 `cebe420b0f1e19f1967c864c3100be9f0689a058f9768ed04b97e6d183e05253`.
19. Three non-destructive local repairs changed only private source/packet readiness: `why-we-sleep` received its exact checkpointed root image manifest, while `thinking-in-systems` and `total-freedom` received build image manifests byte-identical to the already reviewed zero-asset roots. The applied inventory is now 84 `canonical-ready`, 60 `workspace-incomplete`, and one `already-staged`, with SHA-256 `71b1ace80dca1888dcb65474ea67a027343e89f724f39b5d67dabc9212e771eb`. Current remediation plan remains 1 local repair, 2 exact recoveries, 14 re-intakes, 43 reconstructions, and 0 silent fallbacks.
20. `why-we-sleep` root and build image manifests were initially restored byte-identically from recovery hash `b9f1b3031fb54caf34fb3e4ed3dfe839688f36d6c9f3bf6929c0e344f0fb39d3`; the exact cover was then classified without approving it as `publication_kind=source_visual`, `authorization_scope=source_visual_publication`, and `source_candidate_id=source-v1`, producing current root/build hash `4c6d12a5fc151af08dd6159af0a30338c7576668b23475d10eaf716a01c45c44`. Its 73,428-byte JPEG remains exactly `31de81a4864b9659d8bb28423c9558038ee1b73c5224e52c480c9d59c14e6ac3`. Release validation now stops on the explicit pending `source_visual_publication` scope plus the expected image/profile/handoff hash renewals. Booklib commit `9d3d6dc` proves this gate applies even when the visual inventory selects zero inline figures. No rights status or human approval was changed.
21. `the-infinity-machine` legacy arrays were wrapped losslessly by commit `c231a81`: 58 concept records retain hash `521b28eab92ea7237a43f7eedcc18ab3e1c6857f7963be077f54eb39026bdcf5`, and 56 thread records retain `cce46745165412e7e913bac9ed751e9606e2240f570d148432b73bea6b0f05f9`. Recovery checkpoint `2814299a56ba185d15ff27f7e9c2388a06f9b9a28492bfc86b7d2b4fbc3ebd4f` retains the original arrays. Current BookOps evidence proves only `graph-approved`; every record still lacks current `concept_id` or `claim_id` reconciliation, so sections, decoder acceptance, handoff, and staging remain blocked rather than fabricated.
22. Exact approval removed only never-deployed offline edge service `72ae14d7-141d-4623-98b2-c849c70dff4e`; a mistakenly recreated empty service was immediately removed after evidence showed the CLI was still linked to the old environment. The local link was corrected before replacement edge service `00df95ad-9d10-487d-8d3d-02f424c73942` was created beside staging Walgit. Edge deployment `c2e47c15-5fc4-4727-86c2-e5c7ef0a553e` runs local-only commit `9a1f6d1`. Staging matrix results: active and next tokens pass, append-only contributor push advanced `main` from `15490a299d10e0442329bfd2124dd0770dec7ad6` to `7ea02e3f8a684b7fcfa26927f069aa6a8eb132e9`, cross-slug/admin/method/query/encoded-path probes deny, direct contributor returns 401, spoofed trust headers resolve only to `i347-containment`, and logs contain no staging credential. A live 499/HTTP2 symptom was traced to nginx retaining Walgit's removed private IP after redeploy; RED/GREEN added dynamic resolver semantics and a live Walgit restart now preserves edge 200 without an edge restart.
23. The production rollback dossier was retained privately before mutation and records former Walgit deployment `e52d3ca0-a532-44b2-8bc7-c8b2526e7302`, former domain `4669c60b-c849-4940-a0a4-2e61349c6288`, bucket `carto-captures`, prefix `walgit`, volume `walgit-volume` at `/var/lib/walgit`, non-secret variable names, and the dashboard/public-API arbitrary-deployment rollback procedure.
24. The owner confirmed the exact `why-we-sleep` cover-only authorization. Source manifest hash is now `3edf59132f56c4ce282baa43464b8f4b099ebcf6038fdb9d9b77b38a53359bbe`; image manifest hash remains `4c6d12a5fc151af08dd6159af0a30338c7576668b23475d10eaf716a01c45c44`; corpus, notes, sections, graph, and asset bytes are unchanged. Commit `5707c86` adds a checkpoint-bound rebind tool with three RED/GREEN cases. Baseline checkpoint `c77bdbd517e7fd6dbbe0777e638d538f615af9506b044234017f06840f629acc` retains prior approvals. Rebind produced profile fingerprint `6a231227638eb26a4e5af162c3e060687f2fcd4b428da0a3d9c90ff84a2e2b7e`, left approvals pending, passed draft validation, and yielded BookOps `private-authoring-complete` observation `c19be280ad02aae75d1c1b92acdfe5c4c36607eeb1b43378cdb72cb7656d1255`. Applied inventory is 84 canonical-ready, 60 workspace-incomplete, one already-staged, SHA-256 `b0c4ecc3b72102e50d996aa28d7965280ecf9f54f7c76860c8aa0f70ff02807b`.
25. Staging domain rehearsal deleted only domain `ce6c8762-d797-4719-bfe2-7f0848931047`: the former hostname returned 404 while the edge stayed 200, and Railway recreated the exact hostname with new domain ID `45dad010-68a0-4aa3-9ba7-20f72a73cb3b`. Staging active/next credentials were then replaced and edge deployment `5f5c5e2b-5a96-477f-86b6-aee5ed23c297` proved old active/next 401, replacement active/next 200, direct replacement 401, and owner 200. No repository or object was removed.
26. Production containment is live. Walgit deployment `9e06b689-d692-4e8a-985f-1cb18052fe30` runs the trusted-hop config; production edge service `da7a9ccf-b402-4237-a62b-045fdb45381c` serves `https://walgit-edge-production.up.railway.app`. Active/next, clone/push, hostile paths, direct 401, spoof normalization, attribution, and log-redaction tests passed; `contain-test` main is `c3d092429d18cbfa1b7d38bc20121d57a58fd9bb`. Exact approval removed only direct domain `4669c60b-c849-4940-a0a4-2e61349c6288`; its former hostname is 404 and Walgit has no service domain. Edge deployment `efd50475-16d3-441a-8fd3-7804dd4b9a58` revoked both containment tokens: retired active/next are 401, undelivered replacements are bounded 200, and owner remains 200. Bucket, prefix, volume, repositories, and Infinity Notes assets were not deleted.
27. Catalog wave execution exposed a distinct large receive-pack blocker after production containment. Commit `f6aa8d6` adds idempotent owner PUT repository creation and 101 Walgit-publish tests pass. The first repository was created but remains unborn; no migration journal exists. The exact 376,282-byte Git request uploads completely to nginx in 44 ms, but every nginx streaming/request-buffered/response-buffered variant leaves Walgit waiting for missing body bytes and Git fails near 60 seconds with curl 18. The identical 1,045,322-byte packet pushes directly to staging Walgit in 3.5 seconds, proving Walgit, R2, Git, packet bytes, and Railway's outer proxy are sound. Local-only edge commits `722a1b5` and `e6d423b` retain the failed hypotheses as evidence; no further nginx tuning is authorized without an architecture amendment. Production was restored to proven dynamic-DNS baseline commit `9a1f6d1` at deployment `8f9100c8-b61f-4171-a8aa-5f6c61090e7c`; edge health, owner, and replacement contributor checks are 200. The 84-book catalog wave remains unapplied.
28. Remy approved two evidence-driven corrections: replace the causally implicated nginx boundary with an application edge that fully spools each bounded request before upstream connection, and add one per-book, eight-hash-bound `reviewer_separation_exception` for truthful Remy owner/reviewer overlap on the `why-we-sleep` rights-and-hash-only rebind. Separate reviewers remain the default, no alias is invented, no quality gate is waived, and the current nginx production deployment remains the rollback target until the new edge passes local, real-Walgit, and production matrices.
29. The completion-gate investigation and approved strategy are recorded in `.ai/tasks/00_archive_legacy_plans/cl0347_walgit_completion_gates_strategy.md`. It preserves the five physical inventory classes and changes the cutover oracle from false zero-workspace-incomplete to zero undispositioned IDs. `legacy-frozen-live` keeps current immutable R2 output readable and sets a deny-until-recovery write policy; it is not a source claim or writable manual exception.
30. Manifest hardening now rejects schema-2-looking records without current candidate byte fingerprints, validated extraction/normalized-source bindings, and finalized per-file fingerprints. The hardened remediation result is one local repair, zero exact-corpus recoveries, sixteen legacy re-intakes, forty-three full reconstructions, and zero silent defaults; remediation SHA-256 is `c052882745f87f529f8cb260de5abeee78e4effc95c154c62dcaca31f1438661`. `great-mental-models` and `nexus` are correctly reclassified from exact recovery to legacy re-intake.
31. Generated Issue Tracker identity I351 (`3cef1fbe-f8c2-8158-814f-c6eb4c4299fb`) owns deferred source recovery, current intake, decoder realization, rights, human acceptance, and Walgit replacement. Its page records motivation, objectives, target state, success criteria, workflow table/thread, and the non-destructive recovery contract. No issue number was guessed.
32. Audit of `the-infinity-machine` proved its lossless array-to-envelope conversion was already complete and retained by checkpoint `2814299a56ba185d15ff27f7e9c2388a06f9b9a28492bfc86b7d2b4fbc3ebd4f`. Release validation still has 236 decoder, accepted-claim/concept, rights, human-acceptance, and handoff findings. Its bytes were not changed and its legacy completion script was not run because doing so would synthesize semantic and approval evidence. It is frozen under I347 and handed to I351 as `repair-now`.
33. The current applied physical inventory has 85 `already-staged`, 60 `workspace-incomplete`, and zero other classes across all 145 live IDs; inventory SHA-256 is `ead7de5410c2f3ca4db622530b205e3f73ba15d7d368309cf924b0b6dcaf01bd`. The 85 staged rows reflect the completed 84-book waves plus the one pre-existing staged catalog repository; the 60 physical gaps remain visible.
34. A read-only production capture retained detailed catalog, preview, hydrated-note, and reader-visible asset observations for all 60 incomplete books: 5,182 notes, 56 advertised/referenced assets, and 21 exact 404/410 asset-absence observations. The mode-0600 evidence report is 1,009,147 bytes and has SHA-256 identity `9f8e6758a33b4e2ae9f5217bc3cc3de46b2e43f6fbd6e49bfc2ede6c3b6a4df2`. It binds I351 and the exact current inventory; it does not promote public output into source provenance.
35. Remy's private disposition registry contains 60 sorted `legacy-frozen-live` rows: 59 `source-recovery-required`, one `repair-now`, and no candidate claimed current without new authorization. Registry SHA-256 is `6d75d96cd9f385ed738244f959ab7a1513da7a0ffc8f65daf970801baf301fcf`; exact reapply is `unchanged`, `--show-undispositioned` prints zero rows and exits 0, while `--show-unresolved` truthfully retains 60 rows and exits 2.
36. Fresh containment evidence binds local-only Walgit commit `20474c8`, Walgit deployment `78d258db-a535-42bd-aeff-8473eba3a986`, edge deployment `0765060a-697f-4696-ae80-4109b91c4bae`, no Walgit public domain, ready volume state, and current edge/owner/active/next/revoked results 200/200/200/200/401 with zero credential matches in retained logs. The new sanitized evidence file is mode 0600; no service, volume, repository, R2 object, book, or asset was deleted.
37. Contributor-mode owner authority is now deterministic: after exact fetch and packet lint, every contributor packet records `owner-evidence-missing` before source binding, independent of source-cache or downstream eligibility. The local proof checker rejects live/staged slugs, private source, assets, secrets, local paths, handoffs, and approved human evidence and emits only path-free packet identity. Walgit-publish passes 115 tests.
38. Canonical publication guidance now permits only Walgit provenance or a separately approved hash-bound platform incident. Frozen books have no writable manual exception. Local immutable Card `@darwinian-org/infinity-notes@0.1.7` validates at integrity `sha256-4c2e1224119b8d1b478bb4c5bc08b02dab1cb860c6671855da60f2215a11e3f4`, is pinned/projected without consent-surface change, and projection checks plus the full `pnpm verify` gate pass.
39. At that checkpoint, the only remaining completion input was external and deliberately unfilled: no actual contributor identity, non-catalog slug, consent, or approved out-of-band delivery channel had been supplied. No person, consent, secret delivery, or production contributor mutation was invented; GATE 3 remained withheld pending the ceremony recorded below.
40. The owner then supplied and approved `rem-<NN>` plus the exact Mammoth 1991 *Little Prince* EPUB. Identity reconciliation proved that this is not a new intake: it is already the finalized, privately authorized `the-little-prince` source under I348, at `mapped` with corpus `fb9dd2686cdd2e071f886b89f2339869855b5432df1b1f20a262f05ff4df82ef`. The ceremony reused that canonical identity, chose the lowest unused principal `rem-01`, and created only an eight-file, assetless contributor proof packet. It did not duplicate or overwrite the I348 workspace, read or copy the EPUB again, or claim that the book is authored or release-ready.
41. Edge-only contributor deployment `a51f786c-02aa-4fb6-a16b-28d33e9d079e` retained image `sha256:fe53922119ea0cba92098659985c0ecae4211e48234af19396de54c346837da3` and mapped `rem-01` to only `the-little-prince`. The owner created one new repository without deleting any existing repository. Policy SHA-256 `8575e42bc5a47cbcdd842afc99159c9a8efdd1335058746a03a1015b2ed3493f` passed validate/dry-run, installed with 204, and round-tripped semantically. Active/next own-slug discovery was 200; cross-slug, spoofed principal, policy, delete, encoded alias, and extra query were 403; unknown and prior containment credentials were 401; the former direct host remained 404.
42. `rem-01` created Walgit main `91e06d60cb3080f38a395cd76a925e934df280f2`, then fast-forwarded it to `912048b3599ab270d305641bf6ae3ff273a4f12e`. Clone and exact-main verification passed. Non-main and forced backward pushes both exited 1 and left remote main unchanged. Independent owner fetch computed canonical packet SHA-256 `6be73601c5de309045adb6b353efba15e3275129782dd6898f3540c736c70c51`. That exposed a local proof-oracle defect: contributor preflight used locale collation while the canonical owner packet inventory uses raw lexical path order. Public/remote bytes did not drift. RED/GREEN now makes both preflight and the push helper recompute raw-lexical local bytes and reject a caller digest mismatch before token or network access.
43. Exact owner processing of Walgit SHA `912048b3599ab270d305641bf6ae3ff273a4f12e` stopped deterministically at `owner-evidence-missing` before source binding. First apply recorded event `cac6b5be609d47524e47f2358e33e292ee94918c9aaaf433054f3b4aea70ea87` and blocker `blk-walgit-the-little-prince-owner-evidence-missing-cac6b5be609d4752`; exact second apply returned `existing`. There is one refusal event, one active refusal blocker, zero release calls, zero release journals, zero retained publish jobs, and no source or asset publication.
44. Default post-proof revocation replaced both contributor slots at edge deployment `986c5498-38bd-4b02-8b62-85361d542eac` without redeploying Walgit. Retired active/next are 401; undelivered replacements are 200 only on the exact slug; owner is 200; prior containment remains 401; direct host remains 404; credential-log matches are zero. Four exact revoked/replacement local secret files and their two validated temporary directories were removed after proof. The 88-repository census contains exactly one `books/the-little-prince`; no repository, source, book, asset, R2 object, volume, or release layer was deleted.
45. Generated Issue Tracker identity I352 (`3cef1fbe-f8c2-81c4-83b0-e72417ee1b47`) now owns production persistence, migration, replay, compatibility, rollback, observability, and testing for the six-record immutable release chain. Its page has the required motivation, objectives, target state, success criteria, Issue Status table, and newest-first thread. I347 continues using the already proven provenance-bound release adapter rather than silently debuting a second persistence model.
46. GATE 3 passed through three distinct workflow-v0.4 transactions on 2026-09-01: Remy requested review as Owner, passed it as Reviewer, and acknowledged `Received` into `In Review` as Owner. The branch remains local in the primary worktree by prior owner instruction; no PR, upstream push, merge, branch deletion, or worktree cleanup was performed.

**Architecture impact:** none. The existing design requires canonical containment and rejects aliases inside the trusted tree. Correct implementation normalizes an already verified, non-symlink directory leaf to its `realpath`; it does not require the caller's lexical spelling to equal that real path when an operating-system ancestor is aliased.

---

## Frozen guardrails

- Never publish `onboard-dry-run`; the release boundary carries an explicit denylist assertion.
- Never give a contributor Worker, Wrangler, R2, Railway, Pages, `me`, or release-publish credentials.
- Never trust contributor-supplied waivers, human approvals, decoder acceptance, handoff records, or grant approvals.
- Never place a token in argv, logs, committed nginx configuration, packet files, event payloads, or test snapshots.
- Never checkout an uninspected Git tree; reject symlinks, submodules, unsafe modes, portable path collisions, excessive files, excessive blobs, and forbidden classes before materialization.
- Never publish below `release-eligible`, with an unhealthy BookOps event chain, with unresolved authoritative blockers, or with a handoff that cannot be reconciled to stored owner events.
- Never acquire or release the production lock silently. Ambiguous failure retains the lock and opens `release-incident`.
- Never close a release before exact target parity, Pages deployment, and the live verification evidence required by the publication runbook.
- Never claim catalog migration complete while an ID lacks either a recorded walgit SHA plus source disposition or an owner-approved scope change recorded as a new decision.
- No feed, accounts, mobile application, public GitHub book ingest, Worker reads from `walgit/`, or immutable six-record-chain migration in this issue.

---

## Target end state and success criteria

The completed state is one provenance-bound publication lane with explicit human pauses: contributors can write only their assigned walgit repository; the owner CLI can reproduce or refuse a recorded commit; production releases are resumable and bind their walgit origin; catalog migration is fully reconciled before the old lane is retired.

- [x] The canonical Issue Tracker ID, amended GATE 1, GATE 2 approval, reviewed commits, and primary-worktree baseline are all evidenced.
- [x] The unrelated Welcome-byline generator/output migration is closed for every current generator-owned workspace, with private rollback/evidence retained and legacy exceptions handed to the migration inventory.
- [x] Active BookOps blockers are derived from immutable blocker plus resolution history; reconciliation is idempotent and handoffs are checked against real observation/acceptance events.
- [x] Packet inspection happens before checkout and rejects every forbidden mode, path, size, identity, secret, and authority condition in the case catalog.
- [x] `source-private` is materialized only from a digest-verified owner cache/workspace and never aliases or mutates the cache; the macOS ancestor-alias seam now accepts only a real directory leaf below a canonicalized ancestor and still rejects a symlink leaf, hard-link alias, path escape, and byte drift.
- [x] Contributor-supplied waivers, approved grants, human reviews, decoder acceptance, and handoffs have zero release authority.
- [x] `onboard-dry-run` at `9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a` produces one idempotent `gap-accepted` refusal and zero release calls; its denylist prevents publication even with forged eligible inputs.
- [x] Every release lock contains exact `{kind:"walgit", slug, sha, packet_sha256}` provenance or explicit evidenced break-glass provenance; production Worker version `bee9345c-ddd6-46fd-9622-6145fb459dd0` enforces the contract and safely supersedes only a valid released legacy lock.
- [x] `politics-as-a-vocation` completed exact text-only replacement `i347-politics-038544d5-r2` through the walgit lane, Pages deployment `1ecaf7fa-a22b-4480-bb07-bfecb4dee736`, automated plus desktop/mobile live verification, hash-bound closure event `063ace0ca6e48a52dc6205003eec2ed29ff13b406136db5643f4e62630c3d222`, and same-input `already-live-verified` rerun.
- [x] The edge passes the complete live hostile-path matrix; walgit has no bypassable public domain; only `me` is admin; the throwaway token is revoked and proven unusable.
- [x] One owner-selected real contributor receives only their token and URL, can push/clone only their slug, and receives a durable owner-evidence refusal rather than publication authority.
- [x] Every live catalog ID appears exactly once in the migration inventory; every stageable wave is verified and journaled; physical workspace gaps cannot be hidden or skipped.
- [x] Every physically incomplete live ID has one current-inventory-bound owner disposition; `--show-undispositioned` returns zero without suppressing `--show-unresolved` physical evidence.
- [x] One asset-bearing live book completes a provenance-bound replacement with exact asset bytes, MIME, rights, responsive/browser evidence, and closure.
- [x] Only after both production proofs, containment, contributor proof, zero undispositioned inventory, and deployed provenance enforcement do the canonical publication skill/runbook retire direct publication. `legacy-frozen-live` books receive no writable manual exception.
- [x] `pnpm verify`, all focused tiers, projection checks, live checks, and `git diff --check` pass; `.github/workflows/bookops.yml` contains the blocking Node 20 CI command map. GATE 3 passed with evidence in the completion artifact and Issue Tracker. A remote CI run and PR were intentionally not created because the approved execution is local-only with no upstream push.
- [x] A separate tracked follow-up issue owns production wiring of the six-record immutable release chain.

---

## Strategy decisions (SCQA)

### Decision A — contributor containment boundary

- **Situation:** The deployed walgit build has host-wide write tokens and no per-principal repository scope.
- **Complication:** Ref policy alone cannot stop cross-slug creation/push, and the deployed revision cannot be read from health metadata.
- **Question:** Where does v1 principal-to-repository authorization live?
- **Answer 1 — exact application-edge ACL with a trusted hop (selected, amended):** A private walgit service sits behind a public bounded application edge. Contributor Bearers exist only at the edge. The edge maps a Bearer to one principal, allows `me` globally, allows a contributor only the four smart-HTTP operations on one exact `.git` path, fully spools every at-most-100-MiB request before upstream connection, replaces upstream authorization with a service-only non-admin `edge-hop` Bearer, and sets `X-Walgit-Principal`. Walgit lists only `edge-hop` in `trusted_forwarders`, so the contributor Bearer returns 401 directly. *Pros:* bounded, causally testable, no Rust fork, no duplicated contributor credential, no request/response duplex dependency, direct bypass remains closed. *Cons:* the hop credential is high-value, request disk capacity must be monitored, and cleanup/header stripping/reserved-principal rejection require blocking tests.
- **Answer 2 — maintain a scoped Rust fork:** Add repository scopes to walgit. *Pros:* one authorization layer. *Cons:* delays v1 and creates a fork burden.
- **Decision:** Use amended Answer 1 for v1, with current-upstream admin separation and policy as defense-in-depth. The local duplicated-token edge is evidence for the ACL but is superseded before deployment.

### Decision B — release protocol

- **Situation:** `release-wave.mjs` plus Worker routes is the only path with production mileage; the six-record `release-ops/client.ts` chain is not wired to production persistence.
- **Complication:** Debuting both a new ingest lane and an unproven release persistence protocol in one replay multiplies failure modes.
- **Question:** Which release back half does the job drive?
- **Answer 1 — proven release wave behind a typed adapter (selected):** Keep `release-wave.mjs` and protected Worker routes, add required walgit/break-glass provenance to their lock contract, and drive them through a resumable adapter. *Pros:* smallest production delta, preserves existing protocol. *Cons:* immutable six-record closure remains follow-up work.
- **Answer 2 — finish the six-record chain first:** *Pros:* matches the long-term architecture. *Cons:* delays ingest and debuts two systems together.
- **Decision:** Use Answer 1. File the immutable-chain wiring as a separate issue before this issue closes.

### Decision C — catalog migration

- **Situation:** The completion inventory has 145 live IDs; 60 are physically `workspace-incomplete`, and the local filesystem cannot supply a canonical publishable packet and current source proof for them.
- **Complication:** The former "one eager bulk session" silently assumed inputs that do not exist.
- **Question:** How can the write lane migrate without inventing provenance or silently skipping books?
- **Answer 1 — require zero physical gaps:** Classify every live ID, stage only exact canonical workspaces in restartable waves, and forbid manual-path retirement until every `workspace-incomplete` row is repaired. *Pros:* strongest literal recovery target. *Cons:* ties the infrastructure cutover indefinitely to missing external source inputs.
- **Answer 2 — synthesize legacy snapshot packets from live output:** *Pros:* immediate walgit anchor. *Cons:* creates a second packet kind without authoring ledgers or source identity and cannot support a future release.
- **Answer 3 — preserve physical truth and require zero undispositioned IDs (selected amendment):** Keep every physical gap visible, bind each one to an explicit current-inventory owner disposition, freeze its current live bytes against future writes, and assign recovery/current-contract re-intake to I351. *Pros:* closes the manual write bypass without fabricating provenance or deleting readable output. *Cons:* source recovery remains a visible follow-up and frozen books cannot change until re-intake succeeds.
- **Decision:** Use amended Answer 3. A missing source never becomes a fake packet or a physical success; it becomes an explicit `source-recovery-required` / `legacy-frozen-live` owner decision bound to the exact inventory.

### Decision D — owner evidence boundary

- **Situation:** Existing ledger validators check shapes, timestamps, names, and hashes, not the real-world identity of the writer. `rights/grants.json` has no implementation.
- **Complication:** A contributor can copy or forge owner-only JSON fields unless the job distinguishes packet content from owner-held authority.
- **Question:** What can a contributor packet prove?
- **Answer 1 — contributor content plus owner-held authority (selected):** Contributor packets may carry content and pending review fields. Approved grant IDs must match a private owner registry; contributor packets with approved human-only fields, decoder acceptance, or a handoff are refused. Only operator-staged packets, bound to a `me` staging event and reconciled BookOps events, can cross the release boundary in v1. *Pros:* fail-closed and implementable now. *Cons:* publishing a contributor after human review needs a later promotion workflow.
- **Answer 2 — trust self-described reviewer records:** *Pros:* no new owner state. *Cons:* names and timestamps are not authentication.
- **Decision:** Use Answer 1. The first real contributor's expected v1 outcome is a durable named refusal, not publication.

### Decision E — walgit base

- **Situation:** The local overlay clone is based on stale `8e3ece5`; upstream `main` is `6d8fa54` and includes an admin permission that the old build lacks.
- **Complication:** Deploying an unpinned local overlay can preserve known authorization defects or accidentally absorb unreviewed upstream drift. Publishing the deployment overlay to a fork would add remote maintenance that the owner does not want.
- **Question:** Which exact commit owns the edge deployment?
- **Answer 1 — review and pin `6d8fa54` on a local-only overlay branch (selected):** Rebase the six deployment files onto the reviewed upstream commit, mark only `me` as `admin=true`, commit them locally, and deploy from that exact local commit through the Railway CLI. Keep `origin=https://github.com/tobi/walgit.git`; do not create a fork or push the overlay upstream. *Pros:* removes contributor policy/repo-delete authority in-process, preserves exact local provenance, and adds no remote maintenance surface. *Cons:* the local repository and retained evidence are the only source of the deployment overlay, so backup and exact commit recording are mandatory.
- **Answer 2 — maintain a remote deployment fork:** *Pros:* remote backup and hosted CI. *Cons:* creates an unnecessary public maintenance surface and contradicts the owner-selected local-only operating model.
- **Decision:** Use Answer 1. Any upstream HEAD different from the recorded pin requires a fresh review and a newly recorded local pin, never an automatic upgrade. Never push the local deployment branch to `tobi/walgit` or a fork.

### Decision F — replay proof

- **Situation:** Fresh remediation leaves 26 release-eligible campaign books: 13 live and 13 unpublished. `politics-as-a-vocation` is the smallest already-live, text-only candidate with zero publishable assets and current curation.
- **Complication:** An unpublished addition would combine the first ingest/release proof with reader-visible catalog activation; a replacement adds an immutable layer but isolates the new lane from new-book curation and content risk.
- **Question:** Which bounded production proof minimizes variables while exercising the real lock and live closure?
- **Answer 1 — exact replacement of `politics-as-a-vocation` (selected):** Stage its current canonical workspace, prove the walgit clone rebuilds the identical release inventory, and publish an explicit `replacement` release. *Pros:* smallest text-only eligible book, no asset variables, exercises the real lock. *Cons:* adds a new immutable layer without new reader content.
- **Answer 2 — publish an eligible unpublished book:** *Pros:* adds reader value and proves addition semantics. *Cons:* combines ingest validation with new catalog activation and reader-visible change.
- **Decision:** Use Answer 1. Abort if the same-day preflight no longer proves live membership, release eligibility, zero publishable assets, or exact input parity.

### Decision G — canonical disposable-workspace paths

- **Situation:** The secure Git transport creates a fresh directory below Node's operating-system temporary root and materializes the inspected packet there. On macOS, `tmpdir()` and `mkdtempSync()` returned `/var/folders/...`, while `realpath()` returned the same directory below `/private/var/folders/...`.
- **Complication:** `source-cache.mjs` required the caller's lexical directory spelling to equal `realpath()` exactly. That rejected a real, non-symlink packet directory solely because an ancestor was an operating-system alias. Existing unit fixtures called `realpathSync()` before the binder and therefore did not exercise this boundary.
- **Question:** How should the source binder distinguish a harmless aliased ancestor from a symlink or traversal at the trusted leaf?
- **Answer 1 — verify the leaf, then normalize and contain (selected):** Resolve the input lexically, require `lstat` on that exact leaf to report a directory rather than a symlink, obtain its canonical `realpath`, and use only that canonical path for child containment, inventory, inode, and copy checks. *Pros:* preserves the intended security boundary, works with real macOS temporary directories, and centralizes the canonical path used downstream. *Cons:* tests must deliberately cover both lexical and canonical spellings.
- **Answer 2 — require callers to pre-canonicalize every path:** Reject whenever the lexical spelling differs from `realpath`. *Pros:* a superficially simple precondition. *Cons:* treats an operating-system ancestor alias as hostile, makes correct behavior depend on caller path spelling, and already failed the authenticated live seam despite a non-symlink leaf.
- **Decision:** Use Answer 1. Continue to reject a leaf symlink, child symlink, hard-link alias, traversal, non-regular entry, and inventory/hash drift. Do not weaken `verifySourcePrivateAgainstManifest`; pass it the canonical root produced at the boundary.

### Decision H — receive-pack phase boundary

- **Situation:** The exact large packet reaches nginx completely but leaves Walgit waiting; the same packet reaches staging Walgit directly in 3.5 seconds.
- **Complication:** Request-streaming, request-buffered, and response-buffered nginx variants all failed, so more tuning lacks a new causal mechanism and blocks all 84 canonical-ready catalog packets.
- **Question:** Which bounded transport can prove the upstream never sees a partial client request while preserving exact authorization?
- **Answer 1 — dependency-free application edge with full request spooling (selected):** Receive at most 100 MiB into a mode-0600 temporary file, open the upstream only after completion, replay the measured bytes, and stream the response. *Pros:* explicit and testable phase boundary, bounded memory/disk, exact ACL retained, real packet can falsify it. *Cons:* temporary disk and cleanup become operational responsibilities.
- **Answer 2 — continue nginx variants:** *Pros:* fewer source changes. *Cons:* retains the isolated failing boundary without new evidence.
- **Decision:** Use Answer 1. Preserve nginx deployment `8f9100c8-b61f-4171-a8aa-5f6c61090e7c` as rollback until the replacement passes the complete production matrix. Do not expose Walgit directly.

### Decision I — truthful same-person review

- **Situation:** Remy is the actual owner and reviewer for the `why-we-sleep` rights/hash-only rebind; all content and asset bytes are unchanged, but reviewed artifact hashes changed.
- **Complication:** The default validator requires a different editorial and independent identity. An alias would fabricate independence; removing the rule globally would weaken unrelated books.
- **Question:** How is the actual overlap represented without waiving quality gates?
- **Answer 1 — per-book, eight-hash-bound exception (selected):** A closed profile object names the exact book, real identity, owner approver, narrow scope, time, rationale, and all current hashes. *Pros:* truthful, auditable, stale on change, default separation preserved. *Cons:* this one review is visibly non-independent.
- **Answer 2 — identity alias:** *Pros:* no validator change. *Cons:* false evidence; rejected.
- **Answer 3 — global relaxation:** *Pros:* simple. *Cons:* weakens every book; rejected.
- **Decision:** Use Answer 1 only for Remy on `why-we-sleep` and only for `rights-and-hash-only-rebind`. The exception cannot waive approval status, review substance, rights, decoder, Welcome, handoff, or release checks.

---

## Execution graph

```mermaid
flowchart LR
  G0["Gate 0: issue, G2, primary checkout, pins"] --> B["BookOps authority foundation"]
  B --> P["Packet, Git, cache, staging"]
  P --> O["Gate orchestration"]
  O --> D["Live dry-run refusal"]
  D --> R["Provenance-bound release adapter"]
  R --> X["Text replacement proof"]
  G0 --> E["Bounded application edge and live containment"]
  E --> C["First contributor refusal"]
  X --> M["Catalog inventory and staged waves"]
  M --> Q["Hash-bound reviewer exception"]
  Q --> A["Asset-bearing proof"]
  A --> Z["Manual-lane retirement"]
  C --> Z
```

The edge lane may run alongside BookOps/packet implementation after Gate 0. Contributor onboarding strictly follows live containment. Catalog staging begins only after the text replacement proof. Manual-lane retirement waits for containment, contributor proof, text proof, asset proof, and zero unresolved catalog IDs.

---

## Phase 0 — workflow, baseline, and deployment provenance

### Task 0.1: Establish canonical issue identity and the primary execution checkout

**Files:**

- Verify: Issue Tracker row and issue page
- Verify or rename: `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`
- Verify or rename: `.ai/tasks/cl0347_walgit_contributor_ingest_task_plan.md`
- Verify: `.ai/knowledges/05_walgit_contributor_onboarding.md`

**Step 1: Prove the tracker-generated issue ID.**

Read CL Issue Tracker row `3ccf1fbe-f8c2-811c-bedc-dcdb9060fa4b`. Expected: ID 347, title begins `[I347]`, both Owner and Reviewer are Remy, and local artifacts use `cl0347_`.

**Step 2: Record workflow-rule drift.**

Add a newest-first Issue Thread decision noting that the active v0.4 machine contract and the checkout's flat `.ai/rules/` projection differ. Expected: no issue state is mutated without the complete atomic transaction.

**Step 3: Verify and resubmit the synchronized target architecture.**

Verify the GATE 1 artifact's packet trust boundary, walgit base, replacement proof, and inventory-first migration still match Decisions C–F here. If review changes a decision, update both artifacts in the same revision. Expected: the architecture and this plan prescribe one compatible packet, replay, and migration design.

**Step 4: Submit this revision for G2 review.**

Expected: Owner Status reflects Planning, Reviewer Status reflects the earliest ready unapproved gate, and the issue page/table/thread agree.

**Step 5: Commit the approved artifacts only after explicit approval.**

```bash
git add .ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md \
  .ai/tasks/cl0347_walgit_contributor_ingest_task_plan.md
git commit -m "[docs:bookops] align walgit ingest architecture and plan"
```

Expected: both GATE artifacts are tracked at the reviewed commit.

**Step 6: Prepare the primary checkout and run the baseline commands from Gate 0.**

Expected: `/Users/pureicis/dev/infinity-notes` is on `codex/i347-walgit-contributor-ingest`, the workspace is installed, `pnpm verify` exits 0, and no auxiliary I347 worktree exists.

### Task 0.2: Review and pin the upstream base for the local walgit overlay

**Files:**

- Modify in `/Users/pureicis/dev/walgit`: Git remotes and branch only
- Adopt: `/Users/pureicis/dev/walgit/Dockerfile`
- Adopt: `/Users/pureicis/dev/walgit/docker-entrypoint.sh`
- Adopt: `/Users/pureicis/dev/walgit/railway.toml`
- Adopt: `/Users/pureicis/dev/walgit/walgit.railway.toml`
- Adopt: `/Users/pureicis/dev/walgit/docs/walgit-architecture-overview.html`
- Adopt: `/Users/pureicis/dev/walgit/tests/architecture_overview.py`
- Create later in Task 5.1: `/Users/pureicis/dev/walgit/deploy/railway-edge/live-smoke.sh`

**Step 1: Re-read `/Users/pureicis/dev/walgit/AGENTS.md` and `docs/POLICY.md`.**

Expected: deployment work follows the pinned repo's instructions, not this repository's commit conventions.

**Step 2: Verify the remote pin without fetching into the dirty clone.**

```bash
git ls-remote https://github.com/tobi/walgit.git HEAD refs/heads/main
```

Expected at plan revision: `6d8fa54ba0f83072a1a50317bb6c8c1afa5a3cd1`. Any different SHA stops the task for review.

**Step 3: Review the old-to-new authorization delta.**

Confirm `require_admin` protects repository deletion and policy/settings mutation and static tokens support `admin=false`. Expected: contributor tokens retain `write=true, admin=false`; only `me` has `admin=true`.

**Step 4: Prepare the owner-approved local overlay branch.**

Keep the sole remote as `origin=https://github.com/tobi/walgit.git`, create a local I347 branch at the pinned commit, and rebase the six existing overlay files onto it. Do not create a fork or push the branch upstream.

**Step 5: Run upstream gates and overlay tests before the first deployment.**

```bash
just test
just warnings
python3 -m pytest tests/architecture_overview.py
git status --short --branch
```

Expected: all commands exit 0 and only reviewed overlay files are changed.

**Step 6: Commit the reviewed overlay on the local branch only.**

Use the walgit repository's native commit convention. Expected: the local branch is clean, its exact base and overlay commit SHAs are recorded in the Issue Thread, and no remote contains the deployment overlay.

### Task 0.3: Refresh the repository and live execution baseline

**Files:**

- Verify: `packages/frontend/src/data/curation/published-catalog.json`
- Verify: `/Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation/`
- Verify: `.infinity-notes/bookops/` (read-only in this task)
- Record: Issue page baseline progress toggle

**Step 1: Verify Welcome-byline migration closure.**

Recount canonical Welcome surfaces and rerun the campaign release derivation. Expected: 88 current generator-owned Welcome pages carry the byline, the 21 non-owned exceptions are present in the recorded inventory, no migrated workspace blocks at `rendered`, the campaign derives 26 `release-eligible` plus 3 `rendered`, and every release-grade quote audit is current. Different counts stop the baseline until explained.

**Step 2: Prove committed and live catalog identity.**

```bash
node --input-type=module - <<'NODE'
import fs from "node:fs";
const committed = JSON.parse(
  fs.readFileSync("packages/frontend/src/data/curation/published-catalog.json", "utf8"),
).catalog_ids;
const payload = await fetch("https://infinity-notes-api.dev-726.workers.dev/api/books")
  .then((response) => {
    if (!response.ok) throw new Error(`catalog HTTP ${response.status}`);
    return response.json();
  });
const live = (Array.isArray(payload) ? payload : payload.books).map((book) => book.id);
const normalize = (ids) => JSON.stringify([...ids].sort());
if (normalize(committed) !== normalize(live)) throw new Error("committed/live catalog drift");
console.log(JSON.stringify({catalog_ids: live.length}));
NODE
```

Expected at plan revision: `{"catalog_ids":131}`. Any set drift stops replay/migration planning until reconciled.

**Step 3: Reconfirm the replacement candidate.**

```bash
node scripts/booklib/derive-milestone.mjs --release \
  /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation --json
cmp /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation/image-manifest.json \
  /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation/book-build/image-manifest.json
```

Expected: `release-eligible`, no first blocker, and `cmp` exit 0. Verify both manifests still contain zero files and the live catalog still contains the ID.

**Step 4: Recount blocker history without mutating it.**

```bash
find .infinity-notes/bookops/blockers -maxdepth 1 -type f -name '*.json' | wc -l
rg -l '"payload_type"\s*:\s*"blocker-resolved"' .infinity-notes/bookops/events | wc -l
```

Expected at plan revision: 47 blocker records and zero resolution events. Different counts are acceptable only after inspecting the intervening evidence; never force them back to the baseline.

**Step 5: Record the refreshed facts and stop conditions in the Issue Thread.**

Expected: downstream tasks cite the new timestamp and exact counts rather than this document's historical baseline.

---

## Phase 1 — BookOps authority foundation

### Task 1.1: Project authoritative open/resolved blocker state

**Files:**

- Modify: `packages/bookops/src/stores/events.ts`
- Modify: `packages/bookops/src/domain/blockers.ts`
- Modify: `packages/bookops/src/cli/index.ts`
- Create: `packages/bookops/test/blockers.test.ts`

**Step 1: Write failing blocker lifecycle tests.**

Cover: unresolved blocker is active; a valid `blocker-resolved` event removes it from the active projection without deleting history; duplicate resolution is idempotent; resolution on an unhealthy chain fails; a newly derived observation—not the original failure hash—is recorded as resolution evidence; unrelated blockers remain active.

**Step 2: Run the focused test and verify RED.**

```bash
pnpm --filter @infinity-notes/bookops exec vitest run test/blockers.test.ts
```

Expected: FAIL because `listActiveBlockers` and observation-bound resolution do not exist.

**Step 3: Expose ordered read-only event access.**

Add this supported surface in `events.ts`:

```ts
export function listScopeEvents(runtimeRoot: string, scopeId: string): EventRecord[];
```

It must call chain verification and return events in chain order, not filename order.

**Step 4: Implement the blocker projection and targeted adoption-resolution API.**

```ts
export function listActiveBlockers(runtimeRoot: string, presentationId?: string): BlockerRecord[];

export function resolveAdoptionBlockerFromObservation(input: {
  runtimeRoot: string;
  blocker: BlockerRecord;
  observationId: string;
  observationSha256: string;
  provenMilestone: string;
  recordedAt: string;
}): "resolved" | "already-resolved";
```

The function may resolve only `blk-adopt-*` blockers when the fresh proven milestone ranks strictly above the blocker's failed gate. Existing `resolveBlocker` semantics for release incidents remain unchanged.

**Step 5: Add a plan-first CLI.**

Add `bookops blockers reconcile [--presentation <id>] [--dry-run|--apply]`. Default behavior is refusal with usage; `--dry-run` prints exact proposals; only `--apply` appends events.

**Step 6: Run focused and package tests.**

```bash
pnpm --filter @infinity-notes/bookops exec vitest run test/blockers.test.ts
pnpm test:bookops
```

Expected: PASS with zero failures.

**Step 7: Commit.**

```bash
git add packages/bookops/src/stores/events.ts packages/bookops/src/domain/blockers.ts \
  packages/bookops/src/cli/index.ts packages/bookops/test/blockers.test.ts
git commit -m "[bookops] project resolved blocker state"
```

### Task 1.2: Bind handoff authority to the BookOps event chain

**Files:**

- Modify: `packages/bookops/src/views/handoff.ts`
- Modify: `packages/bookops/test/handoff.test.ts`

**Step 1: Write failing authority tests.**

Cover: copied/forged acceptance event IDs fail; absent observations fail; active blocker IDs fail; resolved blocker history does not fail; mismatched presentation/fingerprint/milestone fails; a current owner-generated handoff passes.

**Step 2: Run RED.**

```bash
pnpm --filter @infinity-notes/bookops exec vitest run test/handoff.test.ts
```

Expected: FAIL because `reconcileHandoff` currently validates shape/fingerprint/milestone without runtime event authority.

**Step 3: Extend reconciliation.**

```ts
export function reconcileHandoff(input: {
  runtimeRoot: string;
  workspaceRoot: string;
  presentationId: string;
  expectedMilestone: string;
}): HandoffReconciliation;
```

Require every `gate_observations` entry to exist, every `acceptance_event_ids` entry to be on the healthy presentation chain, and `record.blockers` plus `listActiveBlockers(...)` to be empty at release.

**Step 4: Run GREEN.**

```bash
pnpm --filter @infinity-notes/bookops exec vitest run test/handoff.test.ts
pnpm test:bookops
```

Expected: PASS.

**Step 5: Commit.**

```bash
git add packages/bookops/src/views/handoff.ts packages/bookops/test/handoff.test.ts
git commit -m "[bookops] reconcile handoffs against owner events"
```

### Task 1.3: Reconcile the existing blocker store through the supported CLI

**Files:**

- Runtime only: `.infinity-notes/bookops/` (ignored, owner-private)
- Record progress: Issue page toggle for blocker reconciliation

**Step 1: Run a fresh fleet scan and dry-run.**

```bash
pnpm bookops fleet --refresh --summary
pnpm bookops blockers reconcile --dry-run
```

Expected: proposals only where the fresh observation proves a milestone above the failed gate; no runtime bytes change in dry-run.

**Step 2: Review every proposal.**

Do not resolve `the-prince` or any other genuinely active blocker merely because an older plan expected it to be stale.

**Step 3: Obtain explicit owner approval, then apply.**

```bash
pnpm bookops blockers reconcile --apply
pnpm bookops blockers reconcile --dry-run
```

Expected: first command appends exact resolution events; second command proposes zero already-resolved blockers.

**Step 4: Verify event chains and active blocker counts.**

```bash
pnpm bookops status --json
pnpm test:bookops
```

Expected: healthy chains and passing tests. Record counts and evidence in the Issue Thread.

---

## Phase 2 — packet contract, secure Git transport, source binding, and staging

All new Node code lives under `scripts/walgit-publish/`. Add root script `walgit-publish:test` and keep it Node 20 compatible.

### Task 2.1: Extract the canonical corpus fingerprint primitive

**Files:**

- Create: `scripts/booklib/source-fingerprint.mjs`
- Create: `scripts/booklib/source-fingerprint.test.mjs`
- Modify: `scripts/booklib/build-source.mjs`

**Step 1: Write failing parity and adversarial tests.**

Cover lexical path ordering, path+NUL+bytes framing, byte drift, missing file, extra file, symlink, hard-link alias, and parity with an existing finalized source manifest.

**Step 2: Run RED.**

```bash
node --test scripts/booklib/source-fingerprint.test.mjs
```

Expected: FAIL because the shared exported primitive does not exist.

**Step 3: Implement and reuse one primitive.**

```js
export function normalizedCorpusSha256(files) {}
export function verifySourcePrivateAgainstManifest({sourceRoot, manifest}) {}
```

Move the current internal hash algorithm out of `build-source.mjs`; do not create a second implementation.

**Step 4: Run GREEN and the full booklib tier.**

```bash
node --test scripts/booklib/source-fingerprint.test.mjs
pnpm test:booklib
```

Expected: PASS.

**Step 5: Commit.**

```bash
git add scripts/booklib/source-fingerprint.mjs scripts/booklib/source-fingerprint.test.mjs \
  scripts/booklib/build-source.mjs
git commit -m "[booklib] share canonical source fingerprint verification"
```

### Task 2.2: Implement the packet and owner-rights contract

**Files:**

- Create: `scripts/walgit-publish/packet-contract.mjs`
- Create: `scripts/walgit-publish/packet-contract.test.mjs`
- Create: `scripts/walgit-publish/rights-grants.schema.json`
- Create: `scripts/walgit-publish/owner-rights.mjs`
- Create: `scripts/walgit-publish/owner-rights.test.mjs`
- Modify: `package.json`
- Modify: `.github/workflows/bookops.yml`

**Step 1: Add `walgit-publish:test` to `package.json`.**

```json
"walgit-publish:test": "node --test scripts/walgit-publish/*.test.mjs"
```

Do not add it to `verify` until the first focused tests exist.

**Step 2: Write failing packet tests.**

Cover strict slug `[a-z0-9][a-z0-9-]{0,127}`, full lowercase 40-hex SHA, minimum contributor tree, operator release tree, `meta.id === slug`, both canonical image manifests for operator release packets, byte identity between those manifests, forbidden source/private/deploy/secret classes, unknown top-level files, portable path collisions, and exact JSON closure.

**Step 3: Write failing authority tests.**

Contributor mode must reject `book-build/handoff.json`, decoder acceptance, approved human-only review fields, and an approved grant without a matching private owner record. Operator mode must require a `me` staging event plus matching owner grant records.

**Step 4: Run RED.**

```bash
pnpm walgit-publish:test
```

Expected: FAIL because the contract modules do not exist.

**Step 5: Implement the closed contract.**

```js
export function validatePacketTree({root, slug, mode}) {}
export function assertNoContributorAuthority({root}) {}
export function validateOwnerGrantBinding({packetGrant, ownerRecord}) {}
```

Owner grant records live only under `.infinity-notes/bookops/rights-grants/`. A staging tool may seed them from a complete, already owner-reviewed source-manifest authorization record only under explicit `--apply`; it never invents or widens a status.

**Step 6: Run GREEN.**

```bash
pnpm walgit-publish:test
```

Expected: PASS.

**Step 7: Add the suite to `verify` and CI.**

Modify `package.json` so `pnpm verify` includes `pnpm walgit-publish:test`; add a direct `pnpm walgit-publish:test` step to `.github/workflows/bookops.yml`, whose Node version remains 20 unless the whole repository deliberately upgrades.

**Step 8: Commit.**

```bash
git add package.json .github/workflows/bookops.yml scripts/walgit-publish
git commit -m "[walgit-publish] define packet and owner-rights contracts"
```

### Task 2.3: Build object-safe, token-safe Git transport

**Files:**

- Create: `scripts/walgit-publish/git-client.mjs`
- Create: `scripts/walgit-publish/git-client.test.mjs`

**Step 1: Write failing tests.**

Use local bare remotes. Cover: SHA absent from `main`; abbreviated or revision-expression SHA; invalid slug; symlink mode `120000`; submodule mode `160000`; executable/unexpected mode; more than 10,000 files; packet over 100 MiB; blob over 25 MiB; LFS pointer; Unicode/case collision; forbidden path; cleanup after failure; stdout/stderr/error objects contain no token; child argv contains no token.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/git-client.test.mjs
```

Expected: FAIL because `fetchAndMaterializePacket` does not exist.

**Step 3: Implement the transport.**

```js
export async function fetchAndMaterializePacket({baseUrl, slug, sha, tokenSource, destination}) {}
```

Use a mode-0600 temporary Git config containing the authorization header, clear the token from the Git child environment, fetch `main` without tags, prove ancestry, inspect `git ls-tree -rlz` before checkout, then materialize only after all limits pass. Never invoke a shell with slug, SHA, URL, or token interpolation.

**Step 4: Run GREEN.**

```bash
node --test scripts/walgit-publish/git-client.test.mjs
pnpm walgit-publish:test
```

Expected: PASS and no secret in captured process data.

**Step 5: Commit.**

```bash
git add scripts/walgit-publish/git-client.mjs scripts/walgit-publish/git-client.test.mjs
git commit -m "[walgit-publish] inspect git objects before packet checkout"
```

### Task 2.4: Bind `source-private` through a protected digest cache

**Files:**

- Create: `scripts/walgit-publish/source-cache.mjs`
- Create: `scripts/walgit-publish/source-cache.test.mjs`

**Step 1: Write failing tests.**

Cover verified cache hit, missing digest, byte mismatch, manifest path escape, symlink/hard-link alias, extra/missing unit, operator workspace fallback, contributor-mode fallback refusal, cache immutability after job mutation, and no private path in persisted output.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/source-cache.test.mjs
```

Expected: FAIL because `bindSourcePrivate` does not exist.

**Step 3: Implement exact copy semantics.**

```js
export function bindSourcePrivate({packetRoot, cacheRoot, operatorWorkspace = null}) {}
```

Cache layout is `.infinity-notes/source-cache/<corpus_sha256>/`. Verify with `verifySourcePrivateAgainstManifest`, copy regular files into the disposable packet workspace, and never symlink/hard-link back to the cache.

**Step 4: Run GREEN.**

```bash
node --test scripts/walgit-publish/source-cache.test.mjs
pnpm walgit-publish:test
```

Expected: PASS.

**Step 5: Commit.**

```bash
git add scripts/walgit-publish/source-cache.mjs scripts/walgit-publish/source-cache.test.mjs
git commit -m "[walgit-publish] bind private source by canonical corpus hash"
```

### Task 2.4a: Normalize verified disposable roots before source binding

This corrective task was added from the authenticated 2026-08-31 live preflight. It is required before Task 3.3 resumes.

**Files:**

- Modify: `scripts/walgit-publish/source-cache.mjs`
- Modify: `scripts/walgit-publish/source-cache.test.mjs`

**Step 1: Write failing boundary tests.**

Cover both forms of the demonstrated distinction:

1. A packet directory whose leaf is a real directory but whose ancestor is reached through an alternate/aliased path must be accepted and normalized before binding. Use the actual uncanonicalized `mkdtempSync(join(tmpdir(), ...))` result when `resolve(path) !== realpathSync(path)`; use a temporary ancestor alias as the portable equivalent on hosts where those strings are already equal.
2. A packet leaf that is itself a symlink must still be rejected.
3. Child symlinks, hard-link aliases, path escapes, byte drift, and extra/missing units must remain rejected.
4. Success must return the same path-free evidence and copy independent regular files; failure must leave no partial `source-private` tree.

Do not pre-canonicalize every fixture before calling `bindSourcePrivate`; at least one test must cross the same lexical fetch-to-bind seam as production.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/source-cache.test.mjs
```

Expected before the correction: the aliased-ancestor case fails with `packet root must be a canonical directory`, matching the live failure. The leaf-symlink case already fails and must remain green throughout the correction.

**Step 3: Implement verify-then-normalize semantics.**

Replace lexical-equality-as-safety with one boundary helper whose contract is:

```js
function canonicalDirectoryLeaf(path, label) {
  const lexical = resolve(path);
  const leaf = lstatSync(lexical, {throwIfNoEntry: false});
  if (!leaf?.isDirectory() || leaf.isSymbolicLink()) {
    throw new Error(`${label} must be a non-symlink directory`);
  }
  return realpathSync(lexical);
}
```

Use the returned canonical root for every manifest join, containment check, inventory walk, inode check, verification call, and destination copy. Keep `verifySourcePrivateAgainstManifest` strict by passing it that canonical root; do not relax its contract.

**Step 4: Run focused and seam-level GREEN.**

```bash
node --test scripts/walgit-publish/source-cache.test.mjs
node --test scripts/walgit-publish/publish-from-walgit.test.mjs
pnpm walgit-publish:test
```

Expected: the ancestor-alias regression passes; the direct leaf-symlink and all existing source-cache refusal cases pass; the default fetch-to-bind integration reaches the canonical milestone boundary rather than failing on path spelling.

**Step 5: Commit the correction independently.**

```bash
git add scripts/walgit-publish/source-cache.mjs scripts/walgit-publish/source-cache.test.mjs
git commit -m "[walgit-publish] normalize disposable source paths"
```

### Task 2.5: Stage canonical operator packets before the replay

**Files:**

- Create: `scripts/walgit-publish/stage-packet.mjs`
- Create: `scripts/walgit-publish/stage-packet.test.mjs`
- Create: `scripts/walgit-publish/fixtures/onboard-dry-run/` (synthetic only)

**Step 1: Write failing staging tests.**

Cover: deterministic tree; minimum canonical files; exclusion of `source-private`, EPUBs, secrets, recovery data, and local paths; both image manifests copied and byte-identical; only allowlisted publishable assets copied; owner grant mirror matches private registry; source cache seed verifies before write; operator handoff is retained only when apply mode can append a matching `me` staging event after computing the packet digest; staged packet plus rebound source and regenerated quote audit derives the source workspace's milestone.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/stage-packet.test.mjs
```

Expected: FAIL because `stage-packet.mjs` does not exist.

**Step 3: Implement dry-run-first CLI.**

```text
node scripts/walgit-publish/stage-packet.mjs \
  --book examples/<id> --slug <id> --out <directory> --dry-run
node scripts/walgit-publish/stage-packet.mjs \
  --book examples/<id> --slug <id> --out <directory> --apply
```

`--apply` may seed verified owner rights/cache state and write the stage tree; it never pushes. Emit a content inventory and deterministic packet digest.

After the tree and digest are durable, `--apply` appends the `me` staging event. If event append fails, report the stage as incomplete and refuse it at the publish boundary until an idempotent resume records the event.

**Step 4: Run GREEN and round-trip `politics-as-a-vocation`.**

```bash
node --test scripts/walgit-publish/stage-packet.test.mjs
node scripts/walgit-publish/stage-packet.mjs \
  --book /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation \
  --slug politics-as-a-vocation \
  --out /tmp/politics-as-a-vocation-packet \
  --dry-run
```

Expected: tests pass; dry-run reports text-only, zero publishable assets, no private bytes, and no write.

**Step 5: Commit.**

```bash
git add scripts/walgit-publish/stage-packet.mjs scripts/walgit-publish/stage-packet.test.mjs \
  scripts/walgit-publish/fixtures/onboard-dry-run
git commit -m "[walgit-publish] stage canonical operator packets"
```

---

## Phase 3 — canonical gating and live refusal proof

### Task 3.1: Regenerate quote evidence without trusting packet waivers

**Files:**

- Create: `scripts/walgit-publish/quote-audit.mjs`
- Create: `scripts/walgit-publish/quote-audit.test.mjs`

**Step 1: Write failing tests.**

Cover hostile packet waiver removal, contributor has no owner waiver source, operator workspace may provide only its owner-held waiver array, stale/unknown owner waiver still fails, audit runs with `--release --persist-audit`, failed audit stops before validation, and persisted audit binds the current notes hash.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/quote-audit.test.mjs
```

Expected: FAIL because the isolated audit runner does not exist.

**Step 3: Implement exact audit order.**

Delete the packet copy, optionally restore a validated waiver-only ledger from the trusted operator workspace, invoke `audit-quote-integrity.mjs --release --persist-audit <packet>`, and read back the persisted result. Do not modify the canonical quote auditor.

**Step 4: Run GREEN.**

```bash
node --test scripts/walgit-publish/quote-audit.test.mjs
pnpm walgit-publish:test
```

Expected: PASS.

**Step 5: Commit.**

```bash
git add scripts/walgit-publish/quote-audit.mjs scripts/walgit-publish/quote-audit.test.mjs
git commit -m "[walgit-publish] regenerate quote evidence from owner state"
```

### Task 3.2: Orchestrate gates, refusals, and release eligibility

**Files:**

- Create: `scripts/walgit-publish/publish-from-walgit.mjs`
- Create: `scripts/walgit-publish/publish-from-walgit.test.mjs`
- Create: `scripts/walgit-publish/bookops-events.mjs`
- Create: `scripts/walgit-publish/bookops-events.test.mjs`
- Modify: `scripts/walgit-publish/stage-packet.mjs` (reuse the shared BookOps event adapter)

**Step 1: Write failing orchestration tests.**

Cover the exact sequence: fetch/inspect → packet lint → owner authority check → source bind → quote audit → `validate-ledgers --release` → `derive-milestone --release --json` → BookOps handoff/runtime reconciliation → active-blocker assertion → release seam. Assert no later effect runs after a failure.

**Step 2: Add refusal/idempotency tests.**

Cover named gate errors verbatim, content-addressed refusal event, repeated same refusal as no-op, healthy predecessor chain, matching blocker creation without duplicates, token redaction, contributor packet with approved owner fields, and explicit release denial for `onboard-dry-run` even with a forged eligible fixture. The operator staging event and gate-refusal event must use one shared chain reader/appender; do not retain separate implementations with different fork/idempotency behavior.

**Step 3: Run RED.**

```bash
node --test scripts/walgit-publish/publish-from-walgit.test.mjs \
  scripts/walgit-publish/bookops-events.test.mjs
```

Expected: FAIL because the orchestrator and event adapter do not exist.

**Step 4: Implement a dependency-injected orchestrator.**

```js
export async function runPublishJob(input, effects) {
  // Return one of: refused, awaiting-production-approval,
  // awaiting-live-verification, live-verified, already-live-verified.
}
```

The CLI defaults to non-mutating preflight. `--apply` is required for BookOps event writes; production release has a separate approval gate in Phase 4.

**Step 5: Run GREEN.**

```bash
pnpm walgit-publish:test
pnpm test:bookops
pnpm test:booklib
```

Expected: PASS.

**Step 6: Commit.**

```bash
git add scripts/walgit-publish/publish-from-walgit.mjs \
  scripts/walgit-publish/publish-from-walgit.test.mjs \
  scripts/walgit-publish/bookops-events.mjs scripts/walgit-publish/bookops-events.test.mjs \
  scripts/walgit-publish/stage-packet.mjs
git commit -m "[walgit-publish] orchestrate canonical gates and durable refusals"
```

### Task 3.2a: Prove parsed CLI inputs cross the real default-effect boundary

This corrective task was added from the first authenticated 2026-08-31 CLI preflight. Dependency-injected sequence tests remain necessary but are not sufficient evidence that the production defaults consume the same input object.

**Files:**

- Modify: `scripts/walgit-publish/publish-from-walgit.mjs`
- Modify: `scripts/walgit-publish/publish-from-walgit.test.mjs`

**Step 1: Preserve the observed failure as a regression test.**

Construct `createDefaultEffects(input, dependencies)` with a captured CLI input containing an exact base URL, slug, full SHA, and token source. Supply a test transport that records its arguments and materializes a small regular-file packet. Invoke the default fetch effect through the same orchestration-context wrapper used by `runPublishJob`.

Assert that the transport receives the captured CLI values—not similarly named fields on the wrapper—and that the returned packet digest is a lowercase SHA-256 value. The test must never serialize the token value.

**Step 2: Confirm RED against the pre-correction implementation.**

```bash
node --test scripts/walgit-publish/publish-from-walgit.test.mjs
```

Expected before the correction: `Walgit base URL is required` even though the captured CLI input contains one, reproducing the live failure.

**Step 3: Bind defaults to one captured input contract.**

`createDefaultEffects(input, dependencies = {})` closes over the parsed input. Every default effect reads identity/configuration from that captured object; the per-call argument contains only evolving job context such as the fetched packet, ledger result, and derived milestone. Keep production dependencies as defaults and permit test-only injection at construction time.

Add the protected environment token source contract:

- `--token-env` names a validated environment variable; it never accepts a token value.
- the parent process may read that value;
- the Git child environment removes both token-named variables and any variable containing the token value;
- the token remains in the mode-0600 temporary Git config only;
- error/result serialization never contains the token value.

**Step 4: Run GREEN and broader affected tiers.**

```bash
node --test scripts/walgit-publish/publish-from-walgit.test.mjs
pnpm walgit-publish:test
pnpm test:bookops
pnpm test:booklib
```

Expected: exact default argument propagation passes, the injected orchestration sequence remains unchanged, token-redaction cases pass, and all canonical BookOps/booklib gates remain green.

**Step 5: Commit the wiring correction independently.**

```bash
git add scripts/walgit-publish/publish-from-walgit.mjs \
  scripts/walgit-publish/publish-from-walgit.test.mjs
git commit -m "[walgit-publish] bind CLI inputs through default effects"
```

### Task 3.3: Prove the live dry-run refusal

**Files:**

- Modify: `.gitignore`
- Runtime only: `.infinity-notes/source-cache/`
- Runtime only: `.infinity-notes/bookops/`
- Record: Issue page progress toggle and Issue Thread evidence entry

**Step 1: Reconfirm the exact live identity without exposing credentials.**

Use Railway's production service context and the token-safe Git configuration path. Expected:

```text
service=walgit
environment=production
public base=https://walgit-production.up.railway.app/books
refs/heads/main=9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a
token source=WALGIT_TOKEN_ONBOARD_DRY_RUN
```

The variable name may be recorded; its value may not. A different ref, service, environment, or public base is identity drift and stops the task. Do not edit the plan to fit an unexplained live value.

**Step 2: Establish and verify the owner-private source-cache prerequisite separately from preflight.**

First add and verify the ignore boundary:

```gitignore
/.infinity-notes/source-cache/
```

Then seed or verify the synthetic cache from the checked-in synthetic-only fixture through the canonical helper:

```bash
node --input-type=module - <<'NODE'
import {readFileSync, realpathSync} from "node:fs";
import {resolve} from "node:path";
import {seedSourceCacheFromOperator} from "./scripts/walgit-publish/source-cache.mjs";

const book = realpathSync("./scripts/walgit-publish/fixtures/onboard-dry-run");
const manifest = JSON.parse(
  readFileSync(`${book}/book-build/source-manifest.json`, "utf8"),
);
const result = seedSourceCacheFromOperator({
  cacheRoot: resolve(".infinity-notes/source-cache"),
  sourceRoot: `${book}/book-build/source-private`,
  manifest,
});
console.log(JSON.stringify(result));
NODE
git check-ignore -v .infinity-notes/source-cache/006f1767b93ef6ea23d5ce3796c1dd12982630f728dafb93ec2e5fe014652d27/unit-1.md
```

Expected: `fileCount=1`, corpus SHA-256 `006f1767b93ef6ea23d5ce3796c1dd12982630f728dafb93ec2e5fe014652d27`, status `seeded` on the first authorized write or `hit` thereafter, and an explicit repository-owned ignore match. This owner-private cache write is a prerequisite; it is not part of the later non-mutating dry-run.

Commit only the ignore rule, never the runtime cache:

```bash
git add .gitignore
git commit -m "[walgit-publish] ignore private source cache"
```

**Step 3: Snapshot the no-mutation baseline.**

```bash
find .infinity-notes/bookops/events/presentations/onboard-dry-run \
  -maxdepth 1 -type f -name '*.json' 2>/dev/null | wc -l
find .infinity-notes/bookops/blockers \
  -maxdepth 1 -type f -name 'blk-walgit-onboard-dry-run-*.json' 2>/dev/null | wc -l
```

Expected before the first successful refusal apply: both counts are zero. Any existing record must be inspected and reconciled by exact event/blocker identity; never delete it to force the expected count.

**Step 4: Run the authenticated preflight without BookOps or release mutation.**

```bash
railway run \
  --project f3b5cdd8-1318-497c-a010-fbde0701fa78 \
  --environment production \
  --service walgit \
  --no-local -- \
  node scripts/walgit-publish/publish-from-walgit.mjs \
    --base-url https://walgit-production.up.railway.app/books \
    --token-env WALGIT_TOKEN_ONBOARD_DRY_RUN \
    --slug onboard-dry-run \
    --sha 9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a \
    --principal-class contributor \
    --dry-run
```

Expected: exit 1 with all of the following exact evidence:

- `status=refused`;
- `gate=gap-accepted`;
- `sha=9c9f5b3430e90b0426e92e9a0ddf85cffd1f068a`;
- `packetSha256=e7b1dddd2ed1bedeae7eead08595409afd53a9bcf082cc2661f956a8eb22fcef`;
- exact first-blocker error `coverage-ledger.json: unit-1 review_status must be independently_reviewed`;
- `refusal=null` because dry-run cannot append BookOps evidence;
- zero release-seam calls.

The packet digest is an observed input identity, not a value to preserve by force. If the same live SHA produces a different digest, stop for object/inventory investigation before any apply.

**Step 5: Prove cleanup, non-mutation, and secret absence.**

Repeat the Step 3 counts and compare them to the baseline. Expected: unchanged counts, no release journal/lock, and no retained temporary packet checkout. Review stdout/stderr/result objects for the bearer value, `WALGIT_TOKEN_ONBOARD_DRY_RUN`'s value, token-file paths, cache paths, private source paths, and temporary job paths. Expected: none appear. The configured environment-variable name and public base URL are non-secret and may appear.

**Step 6: Obtain exact approval to record this refusal, then run `--apply`.**

Use the same Railway context, base URL, token source name, slug, SHA, and principal class as Step 4; change only `--dry-run` to `--apply`. Approval binds the exact SHA, packet digest, gate, and ordered error list above. A mismatch requires a new dry-run and renewed approval.

Expected: one refusal event and one active named blocker are appended; ReleaseOps/Worker receive zero calls.

**Step 7: Rerun the exact `--apply`.**

Expected: idempotent no-op for the same refusal evidence, not a duplicate/fork. The event ID, blocker ID, predecessor identity, packet digest, gate, and ordered error list remain exact; event and blocker counts do not increase.

**Step 8: Record the live proof.**

Add a newest-first Issue Thread progress toggle containing the service/environment, full walgit SHA, packet digest, corpus digest, exact refusal gate/error, event ID, blocker ID, idempotent-rerun result, zero release calls, and secret/temporary-path review. Do not record the token value or a private filesystem path.

**Execution result — 2026-08-31:** Complete. Event `ccfc6fcef4e46daf1affeb550a529de73397fce14b77e93a184a13c988a30466` and blocker `blk-walgit-onboard-dry-run-gap-accepted-ccfc6fcef4e46daf` were recorded exactly once. The exact rerun returned `existing`; BookOps remained healthy; no release or asset effect ran.

---

## Phase 4 — provenance-bound release adapter and text replacement proof

### Task 4.1: Require source provenance in the release lock

**Files:**

- Modify: `scripts/book-rewrite/release-wave.mjs`
- Modify: `scripts/book-rewrite/release-wave.test.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Modify: `scripts/book-rewrite/publish-book.test.mjs`
- Modify: `packages/worker/src/releases.ts`
- Modify: `packages/worker/src/releases.test.ts`
- Modify as required: `packages/worker/src/index.ts`
- Modify as required: `packages/worker/src/index.test.ts`

**Step 1: Write failing provenance tests.**

Require every new lock to carry exactly one:

```ts
type ReleaseSourceProvenance =
  | {kind: "walgit"; slug: string; sha: string; packet_sha256: string}
  | {kind: "break-glass"; reason: string; event_id: string};
```

Cover missing provenance, unsafe slug/SHA, plan/lock drift, walgit provenance preserved through closure, explicit break-glass acceptance, and raw `publish-book.sh --apply` refusal without one of these records.

**Step 2: Run RED.**

```bash
pnpm test:book-rewrite
pnpm --filter @infinity-notes/worker test
```

Expected: FAIL on the new tests.

**Step 3: Extend the immutable plan and Worker lock contract.**

The provenance object is part of `planSha256`, lock assertions, activation, and closure. It contains no token or local path.

**Step 4: Implement break-glass as an evidenced exception.**

`release-wave.mjs` accepts break-glass only with a nonblank reason plus a pre-existing BookOps event ID. `publish-book.sh --apply` refuses without a provenance-bound release plan or explicit break-glass evidence.

**Step 5: Run GREEN.**

```bash
pnpm test:book-rewrite
pnpm --filter @infinity-notes/worker test
pnpm verify
```

Expected: PASS.

**Step 6: Commit.**

```bash
git add scripts/book-rewrite/release-wave.mjs scripts/book-rewrite/release-wave.test.mjs \
  scripts/book-rewrite/publish-book.sh scripts/book-rewrite/publish-book.test.mjs \
  packages/worker/src/releases.ts packages/worker/src/releases.test.ts \
  packages/worker/src/index.ts packages/worker/src/index.test.ts
git commit -m "[worker] bind releases to walgit or break-glass provenance"
```

### Task 4.2: Build a resumable release state machine

**Files:**

- Create: `scripts/walgit-publish/release-adapter.mjs`
- Create: `scripts/walgit-publish/release-adapter.test.mjs`
- Create: `scripts/walgit-publish/live-verify.mjs`
- Create: `scripts/walgit-publish/live-verify.test.mjs`

**Step 1: Write failing state-machine tests.**

States: `preflighted`, `awaiting-production-approval`, `locked`, `uploaded`, `target-verified`, `activated`, `awaiting-pages`, `awaiting-live-verification`, `live-verified`, `release-incident`. Cover crash/restart after every state, exact resume, lock held by another release, same slug+SHA already live, changed SHA, upload chunk retry without duplicate inventory, Pages failure, live failure retaining the lock, and final event append failure recovery.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/release-adapter.test.mjs \
  scripts/walgit-publish/live-verify.test.mjs
```

Expected: FAIL because the state machine does not exist.

**Step 3: Implement a private durable journal.**

Journal path: `.infinity-notes/bookops/walgit-releases/<release-id>/journal.json`. Every transition is atomic, content-addressed, and bound to slug, walgit SHA, packet digest, release ID, release type, frontend commit, plan hash, and remote lock identity.

**Step 4: Implement the exact release phases.**

1. Reconfirm eligibility, handoff authority, blockers, curation, clean frontend commit, and release type.
2. Stop at `awaiting-production-approval` before `release-wave plan` acquires the lock.
3. After exact approval, call plan, upload bounded chunks with Node `fetch`, verify, and activate.
4. Build/deploy the exact frontend commit.
5. Run API/catalog/reading/search/chat checks; record browser/mobile evidence as a required owner-supplied live-evidence file.
6. Close the lock only after the evidence file and automated checks pass.
7. Append walgit SHA, packet digest, release ID, plan hash, Pages deployment, live evidence hash, and closure disposition to BookOps.

**Step 5: Run GREEN.**

```bash
pnpm walgit-publish:test
pnpm test:book-rewrite
pnpm --filter @infinity-notes/worker test
```

Expected: PASS.

**Step 6: Commit.**

```bash
git add scripts/walgit-publish/release-adapter.mjs scripts/walgit-publish/release-adapter.test.mjs \
  scripts/walgit-publish/live-verify.mjs scripts/walgit-publish/live-verify.test.mjs
git commit -m "[walgit-publish] resume releases from durable protocol state"
```

### Task 4.3: Stage and verify the text replacement packet

**Files:**

- Runtime only: `.infinity-notes/source-cache/`
- Runtime only: `.infinity-notes/bookops/rights-grants/`
- Runtime only: `.infinity-notes/bookops/` staging event
- External: `books/politics-as-a-vocation.git`

**Step 1: Run same-day stop-condition checks.**

```bash
node scripts/booklib/derive-milestone.mjs --release \
  /Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation --json
pnpm --filter @infinity-notes/frontend exec vitest run src/data/book-enrichment.test.ts
```

Expected: `release-eligible`, no blocker, catalog curation tests pass. Separately verify the live catalog contains the ID and both image manifests are byte-identical with zero files.

**Step 2: Stage locally in dry-run and review the inventory.**

Expected: no private bytes, text-only, correct owner events/rights, deterministic digest.

**Step 3: Apply local staging and cache/rights seeding.**

Expected: exact private records and staging event written; no network push yet.

**Step 4: Obtain explicit approval, push as `me`, and record the full SHA.**

Use the token-safe Git client. Expected: `refs/heads/main` points to the recorded full SHA; a fresh clone produces the same packet digest.

**Step 5: Run publish-job preflight.**

Expected: `awaiting-production-approval`, `release_type=replacement`, exact release inventory parity with `/Users/pureicis/dev/infinity-notes/examples/politics-as-a-vocation`, no production lock yet.

### Task 4.4: Execute the text replacement proof

**Files:**

- Runtime only: release journal and BookOps events
- Record: Issue Thread production handoff/evidence entries

**Step 1: Review the exact persisted preflight dossier.**

The owner reviews release ID, replacement type, walgit SHA, packet digest, frontend commit, catalog parity, prior pointer/rollback owner, and planned live checks.

**Step 2: Obtain explicit production approval.**

No generic “go” is accepted; approval names the exact release ID and plan input hash.

**Step 3: Resume the job through lock, upload, target verify, and activation.**

Expected: every transition is journaled; any ambiguous failure becomes `release-incident` and retains the lock.

**Step 4: Deploy Pages and complete automated plus browser/mobile verification.**

Expected: exact replacement content remains live, catalog cardinality remains unchanged, homepage/search/reading/chat pass, and the evidence file is hashed.

**Step 5: Resume closure.**

Expected: Worker lock closes `live-verified`; BookOps records walgit SHA and closure evidence; repeating the same slug+SHA returns `already-live-verified` and creates no second release.

---

## Phase 5 — edge containment

### Task 5.1: Implement and test the exact nginx ACL

**Files in `/Users/pureicis/dev/walgit`:**

- Create: `/Users/pureicis/dev/walgit/deploy/railway-edge/nginx.conf.template`
- Create: `/Users/pureicis/dev/walgit/deploy/railway-edge/docker-entrypoint.sh`
- Create: `/Users/pureicis/dev/walgit/deploy/railway-edge/Dockerfile`
- Create: `/Users/pureicis/dev/walgit/deploy/railway-edge/live-smoke.sh`
- Create: `/Users/pureicis/dev/walgit/tests/railway_edge.py`
- Modify: `/Users/pureicis/dev/walgit/walgit.railway.toml`

**Step 1: Write failing container tests.**

Cover anonymous 401; `me` all routes; contributor own-repo upload-pack/receive-pack only; contributor other repo 403; own-repo policy/settings/API/repo DELETE 403; unknown path/method 403; token present only in runtime-rendered config; upstream walgit still independently rejects a token missing from its config.

**Step 2: Run RED.**

```bash
python3 -m pytest tests/railway_edge.py
```

Expected: FAIL because edge files do not exist.

**Step 3: Implement fail-closed runtime rendering.**

The committed template contains environment placeholders, never token values. Entrypoint validates required variables, renders to a mode-0600 runtime file, runs `nginx -t`, and only then starts nginx. ACL keys on exact principal, method, URI, and `service` query value; broad repository regexes are forbidden.

**Step 4: Run GREEN in Docker.**

```bash
python3 -m pytest tests/railway_edge.py
docker build -t walgit-edge:test deploy/railway-edge
```

Expected: tests pass and image builds.

**Step 5: Commit on the local-only walgit overlay branch.**

Use the walgit repo's commit convention after reviewing `git diff --check` and staged file names. Do not push the deployment branch to upstream or a fork.

### Task 5.1a: Supersede duplicate contributor credentials with a trusted edge hop

**Files in `/Users/pureicis/dev/walgit`:**

- Modify: `deploy/railway-edge/nginx.conf.template`
- Modify: `deploy/railway-edge/docker-entrypoint.sh`
- Modify: `deploy/railway-edge/live-smoke.sh`
- Modify: `tests/railway_edge.py`
- Modify: `walgit.railway.toml`

**Step 1: Write failing trusted-forwarder tests.**

Require contributor Bearers to be absent from Walgit configuration; require one `edge-hop` token with `write=true`, `admin=false`, and `trusted_forwarders=["edge-hop"]`; require the edge to replace upstream `Authorization` with the hop Bearer and set `X-Walgit-Principal` from the resolved map. Cover direct contributor 401, direct spoofed-principal rejection, untrusted forwarder rejection, trusted-hop forwarding, reserved-principal refusal, and active/next contributor rotation.

**Step 2: Run RED.**

```bash
uv run --with pytest python -m pytest tests/railway_edge.py -q
```

Expected: FAIL because the current edge forwards the contributor Bearer, strips rather than sets `X-Walgit-Principal`, has no hop credential, accepts a configurable contributor principal of `me`, and has no next-token rotation slot.

**Step 3: Implement the minimum trusted-hop edge.**

Keep exact literal request-target ACLs. Render owner, hop, active contributor, and optional next contributor credentials only at runtime. Reject `me` and `edge-hop` as contributor principals. Clear every client-supplied Walgit trust header, set the mapped principal explicitly, and never announce `client-authorization` for this flow.

**Step 4: Run GREEN and upstream authentication tests.**

```bash
uv run --with pytest python -m pytest tests/architecture_overview.py tests/railway_edge.py -q
docker build -t walgit-edge:test deploy/railway-edge
cargo test -p walgit-server auth::tests::forwarded_principal_requires_trusted_caller --lib
```

Expected: all pass; no secret appears in committed bytes, child argv, observations, or logs.

**Step 5: Update the token runbook contract before deployment.**

The contributor token is edge-only; Walgit receives only `me` and `edge-hop`. Rotation is active → active+next → next → old 401 and does not redeploy Walgit.

**Step 6: Commit locally only.**

Review the exact staged paths and keep the sole remote at `https://github.com/tobi/walgit.git`. Do not push the overlay.

**Execution result — 2026-09-01:** Complete. RED failed because the deployed
shape still registered `onboard-dry-run` in Walgit and required one shared
contributor token. GREEN passed 33 edge/architecture contracts, the Walgit
trusted-forwarder Rust unit, shell syntax, and the Docker build. Local-only
commits `795a636` and `1e1ff31` implement the trusted hop and keep post-cutover
smoke usable without weakening the required pre-removal direct-401 proof. The
runbook contract now passes with contributor secrets present only in the edge's
active/next slots.

### Task 5.1b: Replace the nginx duplex boundary with a bounded application edge

**Files in `/Users/pureicis/dev/walgit`:**

- Create: `deploy/railway-edge/server.mjs`
- Modify: `deploy/railway-edge/Dockerfile`
- Modify: `deploy/railway-edge/docker-entrypoint.sh`
- Modify: `deploy/railway-edge/live-smoke.sh`
- Delete only after GREEN: `deploy/railway-edge/nginx.conf.template`
- Modify: `tests/railway_edge.py`
- Modify if its architecture assertions name nginx: `tests/architecture_overview.py`

**Step 1: Preserve baseline and write the causal RED tests.**

Extend the fake upstream to count connection acceptance and received bytes.
Send a contributor receive-pack body in two chunks with the second chunk held
back. Assert zero upstream connections and zero upstream bytes until the client
request ends. Then release the final chunk and assert one upstream connection,
the exact body bytes, measured `Content-Length`, hop authorization, and mapped
principal. The existing nginx image must fail this phase-boundary assertion.

**Step 2: Add bounded failure RED cases.**

Assert byte 104,857,601 returns 413 without an upstream connection; a client
disconnect/incomplete declared body produces no upstream connection; a local
spool failure returns a non-success without upstream activity; and all created
temporary files are removed. Read tokens only from the test environment and
assert they never appear in output, error bodies, or logs.

**Step 3: Add unchanged-security and response-streaming RED cases.**

Retain anonymous/unknown 401, owner access, all four exact contributor Git
targets, hostile-path/query/method/encoded-path 403, reserved-principal startup
failure, active/next rotation, trust-header stripping, hop/principal headers,
and invalid-configuration refusal. Make the fake upstream emit two response
chunks separated by a synchronization point and prove the client sees the
first after its request completed but before the second is emitted. Prove a
fresh upstream resolution/connection occurs per request.

**Step 4: Run RED and capture the expected mechanism.**

```bash
uv run --with pytest python -m pytest tests/railway_edge.py -q
```

Expected: the new causal/bounded cases fail because nginx does not provide the
observable full-request phase boundary required here; the pre-existing ACL
cases remain green.

**Step 5: Implement the minimal dependency-free edge.**

Use Node 20-compatible built-in HTTP/HTTPS, stream, filesystem, and temporary
directory APIs. Validate configuration before readiness. Parse the raw request
target without normalization and apply the existing literal ACL. For a
non-empty body, create one private temporary directory/file with mode 0700/0600,
count bytes while streaming to disk, stop at 100 MiB, and do not construct the
upstream request until local completion. Forward the measured bytes with
`Content-Length`; remove hop-by-hop and client trust headers; set only the
resolved hop authorization and principal. Stream upstream responses and remove
temporary state on every terminal path. Resolve the configured hostname on
each new upstream request. Do not retain an nginx compatibility path.

**Step 6: Run focused GREEN, image, and native trust tests.**

```bash
uv run --with pytest python -m pytest tests/architecture_overview.py tests/railway_edge.py -q
docker build -t walgit-edge:test deploy/railway-edge
cargo test -p walgit-server auth::tests::forwarded_principal_requires_trusted_caller --lib
```

Expected: all pass, the image contains no nginx runtime/config dependency, and
no committed/runtime output contains a credential.

**Step 7: Prove the real formerly failing packet before deployment.**

Run the application edge locally with an HTTPS upstream pointing to staging
Walgit. Pre-create a disposable staging repository as `me`, push the exact
large canonical packet through the local edge, and verify remote `main`, tree,
and packet hashes. Repeat one small push, active/next, hostile-path, direct-401,
and redaction checks. This may create only a disposable staging repository; it
must not delete a repository, volume, R2 object, or asset.

**Step 8: Commit locally only.**

Stage only reviewed edge/test files, run `git diff --check`, and commit with the
Walgit deployment prefix. Keep the sole remote at
`https://github.com/tobi/walgit.git`; do not push upstream or create a fork.

**Step 9: Replace production edge with a recorded rollback.**

Record current edge deployment
`8f9100c8-b61f-4171-a8aa-5f6c61090e7c`, service/domain, non-secret variable
names, bucket `carto-captures`, Walgit prefix `walgit`, and volume
`walgit-volume` at `/var/lib/walgit`. Deploy only the edge service. Do not
change or delete the Walgit service, domain state, repository, volume, bucket,
prefix, release layer, or asset.

**Step 10: Run production smoke/E2E and decide forward or rollback.**

Require health/readiness, owner, replacement active/next, exact small and large
push/clone, cross-slug/admin/method/query/encoded-path denial, spoof
normalization, direct contributor 401, dynamic-DNS recovery across a safe
Walgit redeploy only if already authorized, and log redaction. If a blocking
case fails, roll the edge service back to the recorded baseline and retain all
evidence. Only a full pass permits Task 7.2 to resume.

**Execution result — 2026-09-01:** Complete. RED established five failures on
nginx and then isolated the private-hop early-response mechanism. The final
contract passes 45 Python edge/architecture cases, including complete-body
connection timing, declared and streamed byte limits, abort/spool failure,
response streaming, four-request aggregate capacity, fresh upstream
connections, exact trust headers, cleanup, and credential redaction. Native
Walgit tests preserve ordinary sideband streaming and defer final headers only
for `request-buffered`. Staging pushed the exact 1,045,322-byte packet in three
seconds; Walgit ingested 376,089 bytes/81 objects and published WAL sequence 1.
Production Walgit deployment `78d258db-a535-42bd-aeff-8473eba3a986` and edge
deployment `0765060a-697f-4696-ae80-4109b91c4bae` run local-only commit
`20474c8`. Health, owner, active/next, revoked token, direct 401, hostile paths,
large push, attribution, cleanup, and log redaction pass. The known nginx
deployment remains the rollback record; no repository, R2 object, volume, or
asset was deleted.

### Task 5.2: Rehearse, deploy, and prove live containment

**Files:**

- External: Railway walgit and edge services
- Runtime evidence: Issue Thread and private operator logs

**Step 1: Create an isolated `i347-containment` Railway environment.**

Use separate owner, hop, and containment contributor secrets plus a non-production R2 prefix such as `walgit/i347-containment`. Do not reuse production contributor credentials or the production Walgit prefix.

**Step 2: Deploy exact Walgit and edge commits to separate services.**

Deploy Walgit from the repository root and the edge from `deploy/railway-edge --path-as-root`. The edge uses `http://walgit.railway.internal:8080`; only the edge receives a public domain.

**Step 3: Run the complete staging matrix.**

Expected: health, owner access, own-slug clone and append-only push, cross-slug/admin/method/query/encoded-path denial, direct contributor 401, spoofed forwarding denial, trusted-hop attribution, active/next rotation, and token redaction all pass against a real Walgit service.

**Step 4: Rehearse domain deletion and recovery in staging.**

Record whether a deleted Railway-provided hostname can be recreated. Record the exact owner-only emergency-domain procedure if the old hostname cannot be reclaimed. Do not infer production rollback semantics.

**Step 5: Review the production rollback dossier.**

Record the current Walgit deployment ID, variable names, domain/domain ID, R2 prefix, volume, edge rollback candidate, and Railway dashboard/API rollback procedure. Healthcheck success is deployment gating only; the hostile matrix remains required.

**Step 6: Obtain explicit production approval and deploy additively.**

Deploy Walgit hop trust while retaining the direct domain. Deploy and expose the edge. Prove the contributor token returns 401 directly before requesting permission to delete any domain.

**Step 7: Obtain action-time destructive approval and remove the direct domain.**

Delete only the recorded Walgit service domain. Make the edge the only contributor-facing ingress, update `public_url`, and prove the former direct host is unavailable. Do not delete services, volumes, repositories, R2 objects, or assets.

**Step 8: Revoke `contain-test` and prove the old token returns 401.**

Remove it from both active and next edge slots. Walgit never contains this credential. Re-run owner, hop, contributor, direct-host, and hostile-path checks.

Phase 6 cannot start until this completes.

**Execution result — 2026-09-01:** Complete. Environment
`i347-containment-v2` uses isolated prefix `walgit/i347-containment-v2`;
Walgit deployment `94757716-a7d6-402b-bf31-e1f210b68f2f` and edge deployment
`c2e47c15-5fc4-4727-86c2-e5c7ef0a553e` are healthy. The complete active/next,
push/clone, hostile-path, direct-401, spoofing, dynamic-DNS, attribution, and
redaction matrix passes against remote `main` SHA
`7ea02e3f8a684b7fcfa26927f069aa6a8eb132e9`. Domain delete/recreate and
active/next revocation also pass without repository or object loss. Production
Walgit/edge deployment, direct-domain retirement, and containment-token
revocation are likewise complete, with evidence in items 23, 25, and 26.

---

## Phase 6 — first real contributor

### Task 6.1: Write the token minting and rotation runbook

**Files:**

- Create: `.ai/knowledges/06_walgit_token_minting_runbook.md`
- Modify: `.ai/knowledges/05_walgit_contributor_onboarding.md`
- Modify: `scripts/book-skill-contract.test.mjs`

**Step 1: Document preconditions and the trusted-hop configuration.**

Include: owner-approved principal/slug, 32-byte token generation, edge-only contributor secret, Walgit `edge-hop` with `write=true/admin=false`, `trusted_forwarders=["edge-hop"]`, reserved-principal rejection, exact edge ACL entry, direct contributor 401, redeploy order, own-path smoke test, policy install, out-of-band delivery, active/next rotation, revocation, and rollback. Remove instructions that duplicate a contributor secret into Walgit.

**Step 2: Document policy installation.**

As `me`: validate/dry-run the exact policy, then `PUT /books/<slug>/api/policy`; contributor never receives policy authority. Use bare principal names in bypass lists.

**Step 3: Add a documentation contract test.**

Modify `scripts/book-skill-contract.test.mjs` or add a focused walgit documentation test so the runbook cannot omit `admin=false`, edge ACL, revocation, or no-secret logging.

**Step 4: Run tests.**

```bash
pnpm test:book-skill
pnpm walgit-publish:test
```

Expected: PASS.

**Step 5: Commit.**

```bash
git add .ai/knowledges/06_walgit_token_minting_runbook.md \
  .ai/knowledges/05_walgit_contributor_onboarding.md scripts/book-skill-contract.test.mjs
git commit -m "[docs:onboarding] document scoped walgit token operations"
```

### Task 6.2: Mint one contributor and prove the refusal lane

**Files:**

- Modify: `scripts/walgit-publish/publish-from-walgit.mjs`
- Modify: `scripts/walgit-publish/publish-from-walgit.test.mjs`
- Create: `scripts/walgit-publish/contributor-proof.mjs`
- Create: `scripts/walgit-publish/contributor-proof.test.mjs`
- External: Railway secret/config and exact edge ACL entry
- Runtime only: contributor packet repo and BookOps refusal evidence

**Step 1: Write RED for deterministic owner-authority refusal.**

Prove a contributor packet that passes fetch and lint always refuses at
`owner-evidence-missing`, records once in apply mode, and never calls source
binding or any later effect—even if the corpus is cached or later effects are
forged eligible. Preserve the operator path unchanged.

**Step 2: Implement the minimal boundary and local proof kit.**

The proof kit validates a local assetless contributor packet before push and
refuses private source, secrets, approved human evidence, handoff, identity
mismatch, and an existing live/staged slug. It never creates owner evidence or
contains a credential.

**Step 3: Obtain owner input.**

Required: real contributor identity, canonical slug, consent, and approved out-of-band delivery channel. Absence blocks this task; do not invent a person.

Use a new non-catalog proof slug so the ceremony cannot change a migrated live
book repository.

**Step 4: Mint and deploy through the runbook.**

Expected: the contributor token exists only at the edge; own-path push/clone succeeds; the same token returns 401 directly at Walgit; and all hostile-path checks remain denied.

**Step 5: Install the main-branch ref policy as `me`.**

Expected: exact policy GET matches the reviewed JSON; contributor can update `main` but cannot mutate policy or other repos.

**Step 6: Deliver only token plus URL.**

Never deliver `me`, Railway, Worker, Wrangler, R2, Pages, or release credentials.

**Step 7: Run their first packet through `publish-from-walgit`.**

Expected v1 outcome: a durable named `owner-evidence-missing` refusal after
fetch/lint and before source binding; zero release-side calls. A contributor
packet that self-asserts approval is refused as untrusted authority during
packet lint.

---

## Phase 7 — catalog staging, asset proof, and cutover

### Task 7.1: Generate the canonical migration inventory

**Files:**

- Create: `scripts/walgit-publish/migration-inventory.mjs`
- Create: `scripts/walgit-publish/migration-inventory.test.mjs`
- Runtime output: `.infinity-notes/bookops/walgit-migration/inventory.json`

**Step 1: Write failing classification tests.**

Classes: `canonical-ready`, `packet-ready-source-missing`, `workspace-incomplete`, `live-only`, `already-staged`. Require exact evidence paths, live catalog membership, packet digest where possible, corpus digest where possible, and no silent default class.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/migration-inventory.test.mjs
```

Expected: FAIL because the inventory tool does not exist.

**Step 3: Implement read-only generation.**

Input is the fresh live `/api/books` ID set plus committed `published-catalog.json` and local workspaces. Refuse if the two catalog ID sets differ. Support `--show-unresolved` as a read-only view over the last applied private inventory.

**Step 4: Run GREEN and generate the real inventory.**

```bash
node --test scripts/walgit-publish/migration-inventory.test.mjs
node scripts/walgit-publish/migration-inventory.mjs --refresh --dry-run
```

Expected: tests pass; every live ID appears exactly once; output reports exact class counts and does not write in dry-run.

**Step 5: Apply the private inventory after review.**

Expected: atomic private JSON write; rerun produces byte-identical output if inputs are unchanged.

**Step 6: Commit code.**

```bash
git add scripts/walgit-publish/migration-inventory.mjs \
  scripts/walgit-publish/migration-inventory.test.mjs
git commit -m "[walgit-publish] inventory catalog migration inputs"
```

### Task 7.2: Stage canonical-ready books in restartable waves

**Files:**

- Create: `scripts/walgit-publish/bulk-stage.mjs`
- Create: `scripts/walgit-publish/bulk-stage.test.mjs`
- Runtime journal: `.infinity-notes/bookops/walgit-migration/journal.jsonl`

**Step 1: Write failing bulk-run tests.**

Cover dry-run default, explicit `--apply`, batch size <= 10, resume after crash, existing identical SHA no-op, changed workspace creates new SHA, failed push stops the wave, journal append before advancing, no unresolved class staged, repo count reconciliation, and cache/storage budget abort thresholds.

**Step 2: Run RED.**

```bash
node --test scripts/walgit-publish/bulk-stage.test.mjs
```

Expected: FAIL because the bulk tool does not exist.

**Step 3: Implement bounded waves using `stage-packet.mjs` and the safe Git client.**

Default is `--dry-run`; `--apply --wave <n>` is required. Each success appends slug, source workspace, packet digest, corpus digest, walgit SHA, timestamp, and repo verification result.

**Step 4: Run GREEN.**

```bash
pnpm walgit-publish:test
```

Expected: PASS.

**Step 5: Run and review the first dry-run wave.**

Expected: exact ten-or-fewer proposal list, estimated bytes, no network write.

**Step 6: Obtain approval per wave, apply, and reconcile.**

Stop on cache/budget threshold, first unexplained mismatch, or first failed verification. Never continue with a “skipped” success.

**Step 7: Commit code.**

```bash
git add scripts/walgit-publish/bulk-stage.mjs scripts/walgit-publish/bulk-stage.test.mjs
git commit -m "[walgit-publish] stage catalog packets in restartable waves"
```

**Execution result — 2026-09-01:** Complete for every canonical-ready input.
After the `request-buffered` production correction, all nine bounded waves
completed with 85 passing mode-0600 journal rows across 84 unique slugs (the
second `why-we-sleep` row binds its renewed approval packet), the single ambiguous `mastery`
client finalization reconciled by exact remote tree on restart, and production
repository census at 87. Every row binds inventory SHA-256
`b0c4ecc3b72102e50d996aa28d7965280ecf9f54f7c76860c8aa0f70ff02807b`,
packet, corpus, and Walgit main SHA. No row is a skip or unverified success.
The 60 `workspace-incomplete` records remain outside this task by evidence,
not by staging failure; Task 7.5 therefore remains blocked.

### Task 7.3: Resolve every non-stageable catalog source disposition

**Files:**

- Runtime only: migration inventory/journal, private source-candidate registry,
  private disposition registry, hash-named disposition checkpoints
- Record: Issue page progress toggles and decisions
- Test/modify: `scripts/walgit-publish/migration-inventory.test.mjs`
- Modify: `scripts/walgit-publish/migration-inventory.mjs`

**Step 1: Print the exact unresolved inventory.**

```bash
node scripts/walgit-publish/migration-inventory.mjs --show-unresolved
```

Expected: every `packet-ready-source-missing`, `workspace-incomplete`, or `live-only` ID is listed with its missing evidence paths and no default recovery claim.

**Step 1a: Strengthen manifest and recovery evidence before assigning lanes.**

Preserve the five canonical inventory classes. An exact-corpus recovery requires
a genuinely current finalized manifest with the complete candidate/extraction
contract and per-file path, byte-count, and SHA-256 bindings. The weak
schema-2-looking `great-mental-models` and `nexus` manifests do not qualify.
Consult an explicit private source-candidate registry rather than silently
searching or trusting arbitrary historical paths.

Current evidence must classify the sixty as one local semantic repair,
fourteen present legacy roots, two rediscovered raw-source re-intakes, one
rediscovered raw-source reconstruction, and forty-two source-recovery-required
books. Each row names exact missing/invalid evidence, path-free candidate
digest when known, required owner input, next command, public-byte impact, and
invalidated approvals. Unknown evidence remains owner-decision-required.

**Step 2: Write RED/GREEN for the orthogonal disposition contract.**

Add closed states `repair-now`, `reintake-ready`,
`source-recovery-required`, and `legacy-frozen-live`. Bind every record to the
exact inventory SHA, slug, path-free evidence digests, current public snapshot,
future-write policy, owner identity, decision time, and successor issue when
deferred. Reject stale inventory, duplicate/missing IDs, unknown fields,
write-authorizing freezes, private-path leakage, and silent defaults. Apply
atomically as mode 0600 and make exact reruns byte-identical.

**Step 3: Resolve or freeze one ID at a time through owner evidence.**

For each ID, the owner supplies a canonical private workspace/source recovery location or records a new scope decision. Public R2 output is not sufficient evidence for authoring provenance.

`legacy-frozen-live` preserves the current immutable public bytes and sets
`future_writes=deny_until_reintake`; it is not a source claim or a manual
publication exception.

Audit evidence shows `the-infinity-machine` has already completed the lossless
array-to-envelope conversion. Its remaining 236 release findings require
source-grounded decoder realization, accepted-claim/concept reconciliation,
rights, genuine human acceptance, and a current handoff. Do not run its legacy
script to synthesize those records. Record `repair-now` plus
`legacy-frozen-live` and hand the work to I351.

**Step 4: Revalidate recovered bytes before staging.**

Run the current source, ledger, render, packet, and staging dry-run contracts for the recovered workspace. Expected: all gates pass at the truthful current milestone; no tool promotes or fabricates missing evidence.

**Step 5: Refresh and review the inventory after every recovery batch.**

```bash
node scripts/walgit-publish/migration-inventory.mjs --refresh --dry-run
```

Expected: only reviewed recovered IDs change class. Apply the refreshed private inventory after owner review.

**Step 6: Prove both physical and cutover views.**

```bash
node scripts/walgit-publish/migration-inventory.mjs --show-unresolved
node scripts/walgit-publish/migration-inventory.mjs --show-undispositioned
```

Expected completion: the unresolved view continues to list physically
incomplete workspaces; the undispositioned view emits zero rows and exits 0.
If any undispositioned ID remains, Task 7.5 is blocked. A frozen ID remains
readable but cannot use direct publication.

**Execution result — 2026-09-01 before the completion-disposition amendment:**
The initial planner reproduced 4/2/14/43 and three non-destructive repairs moved
`why-we-sleep`, `thinking-in-systems`, and `total-freedom` to canonical-ready.
The later completion-gate investigation found that the remaining two
exact-recovery manifests are not current-contract evidence, all fourteen legacy
source roots still exist, raw candidates exist for those two plus
`poor-charlies-almanack`, and forty-two books have no evidenced local candidate.
The approved amendment therefore requires the stronger evidence/disposition
contract above; it does not rewrite this historical execution record.

### Task 7.4: Prove one asset-bearing replacement through the same lane

**Files:**

- Candidate workspace selected from the refreshed migration inventory
- Runtime only: staging/release evidence

**Step 1: Select the smallest canonical-ready asset-bearing live book.**

Select `why-we-sleep`, conditional on exact cover-rights reconciliation. Evidence: one 73,428-byte JPEG cover; current 50-note Remy human decoder acceptance bound to section hash `d7ea4a69d9d2af686420f53a8d1a7d0f511a1274dfc12bec20cdb9a13abf190f`; and six release errors caused by a missing root image manifest plus stale image/handoff projections. The BookOps checkpoint root manifest SHA-256 `b9f1b3031fb54caf34fb3e4ed3dfe839688f36d6c9f3bf6929c0e344f0fb39d3` exactly matches the canonical build manifest and reviewed profile hashes.

**Step 2: Write RED for the source-derived cover rights gap.**

Require a publishable source-derived cover to have approved `source_visual_publication` even when the visual inventory has zero selected inline figures. Expected: the current `why-we-sleep` dossier fails because its authoritative scope is pending despite a human-readable image rights string.

**Step 3: Obtain exact owner rights evidence.**

The owner confirms or rejects the recorded 2026-08-11 authorization for the exact cover and cover-only public scope. If confirmed, record admissible evidence basis/reference, authorizer identity/role, confirmation time, exact scope, no-inline constraint, and expiry/review date. Do not infer approval from the image manifest.

**Step 4: Implement and test the authorization-hash rebind.**

Prove corpus, candidates, units, notes, sections, graph, and asset bytes are unchanged; rebind the old source-manifest hash in dependent records; retain prior approvals; set only genuinely affected profile approvals pending; recompute the profile fingerprint; and reject unexpected semantic/public drift.

**Step 5: Restore and verify the exact root image manifest.**

Restore only the missing file from the verified BookOps checkpoint. Prove its bytes equal the current build manifest and reviewed hash. Run the author and audit skills, deterministic rendering, quote audit, identity scan, draft/release ledgers, and decoder hash comparison.

**Step 6: Write RED for the default-deny reviewer-separation exception.**

Modify `scripts/booklib/validate-ledgers.test.mjs` before the validator or schema.
Prove the existing same-identity editorial/independent case still fails.
Add one exact passing target that will require a closed
`reviewer_separation_exception`, plus failing missing, null, pending,
wrong-book, wrong-scope, wrong/aliased reviewer, mismatched approver, stale
timestamp, placeholder rationale, wrong hash, and extra-field variants. Assert
the exception cannot make a pending or otherwise invalid approval pass.

**Step 7: Run the focused RED.**

```bash
pnpm test:booklib
```

Expected: the exact approved-overlap target fails because the schema rejects
the new field and the validator unconditionally rejects equal identities; the
ordinary separation cases remain green.

**Step 8: Implement the closed, hash-bound exception.**

Modify `scripts/booklib/ledger-schema.json` and
`scripts/booklib/validate-ledgers.mjs`. Add optional
`reviewer_separation_exception` to `bookProfile`, with required
`schema_version=1`, `status=approved`, exact containing `book_id`, enum scope
`rights-and-hash-only-rebind`, reviewer and approver identity/role, non-future
`approved_at`, meaningful rationale, and the existing closed eight-hash object.
Exclude only this authority object from `planningCore()` so it cannot hash
itself. When editorial and independent identities are equal, accept only if
the exception, both profile approvals, aggregate coverage review, and semantic
distinctness review use the exact same identity and every current hash matches.
Do not normalize aliases. Leave distinct-reviewer behavior untouched when the
field is absent.

**Step 9: Run focused GREEN and quality-contract tests.**

```bash
pnpm test:booklib
pnpm test:book-skill
```

Expected: all pass; all unrelated fixtures retain their prior result.

**Step 10: Update canonical quality documentation and projections.**

Modify the canonical audit/authoring quality contract and checklist under
`packages/infinity-notes-skills/skills/`; add contract-test assertions for the
default and exception. Regenerate owned Card, `.agents`, and `.codex`
projections using the repository's projection command. Do not hand-edit a
generated projection. Run the projection/skill gates and require zero drift.

**Step 11: Record the exact Remy exception and renew approvals.**

If note and section hashes are unchanged, preserve the existing decoder
acceptance. In `examples/why-we-sleep/book-build/book-profile.json`, record one
approved exception for book `why-we-sleep`, scope
`rights-and-hash-only-rebind`, identity `Remy` as both actual reviewer and
owner approver, a meaningful bounded rationale, current timestamp, and the
exact current eight-hash set. Use `Remy`—never a second spelling or alias—in
editorial, independent, aggregate coverage, and semantic-distinctness evidence.
Renew only the two profile approvals invalidated by the rights/hash rebind.

**Step 12: Revalidate and create the current BookOps handoff.**

Run draft and release ledgers, deterministic render, quote, decoder, Welcome,
rights, image-manifest, identity, and graph checks. Then run BookOps release
adoption to record a current `release-eligible` observation, acceptance event,
checkpoint, and schema-v2 handoff.

No gate is waived. Expected: fresh `release-eligible`, current human
decoder/Welcome and profile evidence, authoritative cover rights, exact
exception hashes, and byte-identical root/build image manifests.

**Step 13: Stage, push, preflight, approve, and execute an explicit replacement release through the Phase 4 adapter.**

Expected: exact asset bytes/MIME/manifest provenance in the packet and live layer; Pages and visual/mobile checks pass; closure records the walgit SHA.

**Execution result — 2026-09-01:** Complete. The default distinct-reviewer rule
remains blocking; 15 focused exception cases and the 302-case booklib tier pass.
Canonical/Card/projected skill contracts are synchronized and local immutable
Card `@darwinian-org/infinity-notes@0.1.6` is pinned. Remy is recorded once as
owner/reviewer in a closed `rights-and-hash-only-rebind` exception bound to the
current eight hashes; coverage, claim, Welcome, and both profile approvals use
that same identity. BookOps resolved the path-spelling false blocker through
observation evidence and proves `release-eligible` at epoch 5. Walgit packet
`d65ac8dadb3cd650cf5f5d44e50996a2d0926ce0ecacaea14b52fb0fa1feb975`
is main SHA `5dd3091d3453c2ea99fd6b46a0fc99c899467926`.

Replacement `i347-why-sleep-5dd3091d-r1` uploaded and verified 111 immutable
objects, activated one pointer layer, and served the exact 73,428-byte JPEG
with SHA-256 `31de81a4864b9659d8bb28423c9558038ee1b73c5224e52c480c9d59c14e6ac3`,
`image/jpeg`, `private, no-store`, and `nosniff`. Frontend tests pass 153/153;
Pages deployment `ce116580-13e8-44c5-8e2e-57539b6dd406`, automated
catalog/reading/previews/chat, desktop, true 390×844 mobile, representative
note, cover aspect ratio, and public/immutable URLs pass. BookOps closure event
`a4b39a3f51ca536331c364c6f4131985bfe8089f0e6a96ad078ceb1b98d5281e`
binds live evidence SHA-256
`c4f9d9770b19fb02c3565bc71689cc177adf3a455348011f93a1c9bd24a55543`;
the Worker lock is released and exact rerun returns `already-live-verified`.

### Task 7.5: Retire direct publication only after every cutover gate passes

**Files:**

- Modify: `packages/infinity-notes-skills/skills/publish-infinity-notes-book/SKILL.md`
- Modify: `packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md`
- Generated by script: `packages/infinity-notes-skills/cards/infinity-notes/skills/publish-infinity-notes-book/`
- Generated by script: `.agents/skills/publish-infinity-notes-book/`
- Modify tests: `scripts/book-skill-contract.test.mjs`

Preconditions:

- Text replacement proof is live-verified.
- Asset-bearing replacement proof is live-verified.
- Edge containment and first-contributor refusal are evidenced.
- Every catalog ID has either a verified Walgit SHA/source disposition or a
  current-inventory-bound `legacy-frozen-live` disposition;
  `--show-undispositioned` returns zero. Physical unresolved rows remain visible.
- Release provenance enforcement is deployed and verified.

**Step 1: Write failing skill/runbook contract tests.**

Require Walgit as the only sanctioned future source lane, explicit platform
break-glass evidence, provenance-bound release locks, no direct `examples/`
publication instructions, and no writable exception for a frozen legacy slug.

**Step 2: Run RED.**

```bash
pnpm test:book-skill
```

Expected: FAIL on the new contract.

**Step 3: Edit the canonical skill source only.**

Do not hand-edit `.agents`, `.codex`, card copies, or vendor copies.

**Step 4: Regenerate owned projections.**

```bash
pnpm --dir packages/infinity-notes-skills run sync:cards
pnpm --dir packages/infinity-notes-skills run sync:projections
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
```

Expected: card and `.agents` projections exactly match the canonical source. `.codex` remains drwn-owned.

**Step 5: Run GREEN and full verification.**

```bash
pnpm test:book-skill
pnpm verify
```

Expected: PASS.

**Step 6: Commit.**

```bash
git add packages/infinity-notes-skills/skills/publish-infinity-notes-book \
  packages/infinity-notes-skills/cards/infinity-notes/skills/publish-infinity-notes-book \
  .agents/skills/publish-infinity-notes-book scripts/book-skill-contract.test.mjs
git commit -m "[skills] make walgit the sanctioned publication lane"
```

---

## Phase 8 — final verification, review, and completion evidence

### Task 8.1: Run the complete evidence gate

**Files:**

- Create: `.ai/tasks/cl0347_walgit_contributor_ingest_completion.md`
- Update: Issue Tracker property, Issue Status table, and Issue Thread in one v0.4 transaction

**Step 1: Run all local gates from the primary worktree with no tracked changes.**

```bash
pnpm walgit-publish:test
pnpm test:bookops
pnpm test:booklib
pnpm test:book-rewrite
pnpm test:release-ops
pnpm --filter @infinity-notes/worker test
pnpm test:book-skill
pnpm verify
git diff --check
git status --short --branch
```

Expected: every command exits 0; no unexpected generated or private files are tracked.

**Step 2: Re-run live, containment, and migration reconciliations.**

Expected: dry-run refusal remains idempotent; text and asset releases are live-verified; old contributor test tokens are revoked; direct walgit bypass is unavailable; the catalog/source inventory has zero **undispositioned** IDs while every physical unresolved ID remains visible; every staged repo SHA resolves.

**Step 3: Write the completion artifact.**

Include exact commands, outputs/counts, CI workflow coverage and any remote-run
status, release IDs, walgit SHAs, packet digests, Worker closure evidence, Pages
deployments, live verification hashes, containment results, catalog
reconciliation, residual risks, rollback state, and the immutable-chain
follow-up issue. When execution is explicitly local-only, record that no remote
CI run was created rather than fabricating or implying one.

**Step 4: Submit GATE 3 review.**

For an upstream PR, its description includes the mandatory `Testing & CI
evidence` section. For the approved local-only execution, the completion
artifact carries that same evidence and explicitly records the absence of a
remote PR/CI run. The issue transactions use real Owner → Reviewer Notion
mentions. Do not merge or claim completion before G3 passes.

---

## Testing strategy (TDD contract)

### Behaviors and invariants

- Packet bytes are inspected before checkout and bounded before materialization.
- A verified non-symlink directory leaf is normalized to one canonical root before containment checks; an operating-system/ancestor alias is not confused with a leaf or child symlink.
- Tokens never appear in argv, logs, committed config, packets, events, fixtures, or snapshots.
- Contributor packets cannot assert owner grants, human approvals, decoder acceptance, or handoff authority.
- Owner release authority is reconstructed from private grant state plus healthy BookOps observations, acceptance events, handoff, and active-blocker projection.
- The quote audit always regenerates from current notes and only owner-held waivers.
- `derive-milestone.mjs` remains the only milestone oracle; the job adds orchestration, not competing gate logic.
- `onboard-dry-run` can never cross the release seam.
- A refusal is durable and idempotent; a repeated same slug/SHA/evidence does not fork the event chain.
- Every release lock carries exact walgit provenance or explicit evidenced break-glass provenance.
- Release execution is resumable after every remote transition and retains the lock on ambiguity.
- Edge authorization is exact principal + method + URI + service, deny-by-default.
- The edge makes no upstream connection before a bounded request body has been
  completely and durably spooled; oversize, abort, and local spool failure send
  no partial request upstream. Four requests bound aggregate spool storage;
  receive-pack announces `request-buffered`, and Walgit consumes it before
  final response headers. Responses stream after that phase boundary.
- Separate editorial and independent reviewers remain the default. Same-person
  overlap requires a closed per-book exception for the exact real identity,
  approved scope, timestamp, rationale, and current eight reviewed hashes; an
  exception never waives any other quality gate.
- Bulk staging is dry-run-first, bounded, journaled, resumable, and incapable of silent skips.
- Manual-path retirement is impossible while any catalog ID is unresolved or either production proof is incomplete.

### Layer ownership

- **Unit:** `pnpm walgit-publish:test` for packet, Git, cache, staging, audit, orchestration, release state, migration; BookOps Vitest for blockers/handoff; Worker Vitest for release provenance.
- **Integration:** local bare Git remotes with real `git`; the production default-effect stack from parsed CLI input through fetch, materialization, and source bind; real uncanonicalized `tmpdir()` paths plus portable ancestor-alias fixtures; real booklib subprocesses over synthetic packet fixtures; application-edge tests with a connection-counting fake upstream; Docker image tests; the exact large packet through a local edge to real staging Walgit.
- **Live smoke:** authenticated clone of `onboard-dry-run`, Railway health/readiness, exact edge ACL matrix, small and large Git push, policy install/GET, token revocation.
- **Production E2E:** text replacement, asset replacement, Pages deploy, API/catalog/search/reading/chat/browser/mobile verification, closure and idempotent rerun.

### TDD sequence (ordered RED → GREEN increments)

1. Blocker projection and observation-bound resolution.
2. Runtime-authoritative handoff reconciliation.
3. Shared corpus fingerprint.
4. Packet/rights/authority contract.
5. Object-safe Git transport.
6. Source cache.
7. Operator staging.
8. Owner-only quote audit.
9. Gate/refusal orchestration.
10. Default CLI-input wiring and disposable-root canonicalization regressions.
11. Live dry-run refusal.
12. Release provenance lock.
13. Resumable release adapter.
14. Text replacement proof.
15. Edge ACL and containment.
16. Full-spool request boundary and real large-packet transport.
17. Contributor refusal.
18. Migration inventory and bulk staging.
19. Reviewer-separation exception default denial and exact approval.
20. Asset replacement proof.
21. Skill/runbook cutover guard.

Every code task follows: one behavior test → confirm meaningful failure → minimal implementation → focused green → broader affected tier → commit. Do not batch several RED behaviors behind an untested implementation.

### Case catalog

- Git: invalid slug/SHA, SHA not on main, symlink, submodule, unsafe mode, collision, LFS, file/blob/total limits, cleanup, secret redaction.
- Packet: minimum contributor, operator release, forbidden classes, identity mismatch, missing/extra fields, image-manifest mismatch, assets by principal class.
- Authority: forged handoff/event IDs, active/resolved blocker, approved contributor review, missing owner grant, stale grant, pending contributor evidence.
- Source: cache hit/miss, mismatch, path escape, real leaf below an aliased ancestor, direct leaf symlink, child symlink/hard link, extra/missing file, operator fallback, immutable cache.
- Quote: hostile waiver, owner waiver, stale waiver, warning/failure, current notes binding.
- Orchestration: failure at every boundary, exact first blocker, no downstream effect, parsed-input/default-effect propagation, protected environment token source, fetch-to-bind through the real temporary-root spelling, refusal idempotency, denylisted slug, release seam.
- Release: addition/replacement, provenance drift, lock contention, crash/resume at each state, upload retry, Pages/live failure, closure retry, already-live no-op, break-glass.
- Edge: anonymous, unknown token, own repo, other repo, policy/settings/API/delete, method mismatch, contributor absent from Walgit, direct contributor 401, spoofed forwarded principal, untrusted forwarder, trusted `edge-hop`, reserved-principal rejection, active/next rotation, direct-host removal, token drift/revocation, no upstream connection before complete body, exact replay, 100-MiB-plus-one, incomplete/disconnected body, spool failure, temp cleanup, response streaming, per-request DNS, formerly failing real packet.
- Migration: every classification, every remediation lane, no silent lane default, catalog drift, dry-run, wave cap, crash/resume, identical/change SHA, budget abort, source/corpus recovery mismatch, exact checkpoint restore, zero-unresolved cutover.
- Reviewer exception: default same-identity refusal; missing/null/pending, wrong book/scope/identity/approver, alias spelling, stale/future time, placeholder rationale, wrong artifact hash, extra field, invalid underlying approval, exact approved overlap across profile/coverage/claim/Welcome, unrelated distinct reviewer.
- Asset proof: source-derived cover with pending authoritative scope, image-rights text that cannot grant, authorization-only manifest rebind, unchanged corpus/notes/sections/assets, selective approval invalidation, exact checkpoint manifest restore, asset MIME/hash/live responsive evidence.

### Harness, fixtures, and test data

- Synthetic dry-run packet is the only checked-in book packet fixture.
- Tests generate mutations in temporary directories and use local bare Git repositories; no test reads a real token. Do not pre-canonicalize every temporary fixture: the seam suite must pass the lexical `tmpdir()` result into the binder, and the portable alias fixture must distinguish an aliased ancestor from a symlink leaf.
- Edge tests use a connection-counting fake upstream and synchronization gates,
  not elapsed-time guesses, to prove the no-upstream-before-completion boundary.
  The 100-MiB boundary may use generated bytes and must not check a large blob
  into Git. Real-Walgit transport uses only a disposable staging repository and
  the already materialized canonical packet; it does not alter production R2.
- BookOps tests use isolated temporary runtime roots and real event-chain writes.
- Live tests are opt-in through `WALGIT_LIVE=1` and require operator credentials outside CI.
- Production tests never run from CI; exact outputs are recorded in private runtime evidence and the issue/completion artifacts without secrets.

### Commands and environment

```bash
pnpm walgit-publish:test
pnpm test:bookops
pnpm test:booklib
pnpm test:book-rewrite
pnpm test:release-ops
pnpm --filter @infinity-notes/worker test
pnpm test:book-skill
pnpm verify
```

CI uses Node 20. Local Node 26 is allowed, but implementation may not depend on Node 26-only behavior unless the entire repository and CI are deliberately upgraded in a separately reviewed toolchain change. Git must be >= 2.46. The application edge and its Node runtime are validated through Docker; no host proxy is required.

### Required CI and definition of green

- `pnpm walgit-publish:test` runs directly in `.github/workflows/bookops.yml` and through `pnpm verify`.
- Existing BookOps, release-ops, Worker, frontend, build, release-file, skill, ledger, and booklib gates remain blocking.
- Green means zero test failures, zero tolerated expected-error output, exact default-effect argument propagation, a passing fetch-to-bind seam over the host's real temporary-root spelling, clean `git diff --check`, and no generated projection drift.
- Live and production gates are separately evidenced and cannot be inferred from CI.

### Non-goals, manual checks, and residual risk

- **Non-goals:** Worker reads from walgit; contributor self-publication; contributor approval promotion in v1; feed/accounts/mobile; GitHub note PRs; six-record release-chain wiring; `the-prince` repair; new rights scopes.
- **Manual checks:** Notion workflow transitions, replay approval, Railway domain cutover, contributor identity/consent, decoder/Welcome reviews, Pages/browser/mobile verification, missing-source dispositions.
- **Residual risk:** The edge-hop remains a high-value service secret; concurrent receive-pack requests consume bounded temporary disk until forwarding completes; upstream walgit is young; packet cloning still consumes bounded network/storage; a same-person reviewer exception truthfully removes independence for one exact review and is therefore deliberately narrow, visible, and hash-staled; filesystem path spellings differ by host, so canonical containment is tested at the seam rather than inferred from unit fixtures; release-wave closure remains one mutable lock record until the follow-up immutable-chain issue; complete catalog cutover depends on recovering truthful private inputs for currently incomplete/live-only entries.

---

## Execution handoff

This synchronized architecture and plan passed GATE 1, GATE 2, and GATE 3.
Execution completed from `/Users/pureicis/dev/infinity-notes` on
`codex/i347-walgit-contributor-ingest` in the primary worktree. The branch is
retained locally for integration; do not create or redirect it to a separate
I347 worktree, push it upstream, or delete it without a new owner decision.

Execution may not bypass Gate 0 or convert an unresolved production/source decision into an assumption. Unrelated user-owned untracked files in the primary checkout must remain untouched and must not be staged into I347 commits.
