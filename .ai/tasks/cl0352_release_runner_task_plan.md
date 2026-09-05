<!-- ABOUTME: G2 implementation plan for I352 — the provenance-enforcing release runner. -->
<!-- ABOUTME: Ordered RED/GREEN tasks with files, tests, verification commands, and the three production approval checkpoints. -->

# I352 task plan: provenance-enforcing release runner

**Status**: In Review — G1 passed 2026-09-03; T1–T15 landed. The 2026-09-03 owner scope decision (staging only) was reversed by the owner on 2026-09-05: the production Worker was deployed from `b3f78da`, the 47 pre-chain records were written (T14), and the production canary `i352-little-prince-241543fd-r1` closed live-verified with an exact no-op rerun (T15). See §Production proof. The G2 review result and the G3 review remain the Reviewer's to record.
**Created**: 2026-09-03
**Updated**: 2026-09-05
**Assigned**: Claude (implementation); independent Reviewer required per D5
**Priority**: High — critical path for the program
**Dependencies**: G1 `analyses/cl0352_release_runner_target_architecture.md`; decisions D3, D4 (ratified); commit `e0385b5` (record-integrity prerequisites)
**References**: [analyses/cl0352_release_runner_target_architecture.md, analyses/13_walgit_migration_program_target_architecture.md, packages/release-ops/src/client.ts, packages/release-ops/src/contracts.ts, packages/worker/src/index.ts, packages/worker/src/release-records.ts, scripts/book-rewrite/release-wave.mjs, scripts/walgit-publish/publish-from-walgit.mjs, scripts/walgit-publish/git-client.mjs, scripts/walgit-publish/live-verify.mjs]

---

## Objective

Implement the G1 exactly: custody from the re-fetched packet to live bytes,
the record chain persisted through the Worker, both rollback topologies,
pre-chain grandfathering, re-entrant resume, and a staged rollout with three
approval checkpoints — every behavior test-first, with `pnpm verify` green at
every task boundary.

## Success criteria

- [ ] Every G1 §10 gate has a test that was seen RED against the prior code.
- [ ] `pnpm verify` exit 0 after every task; no wave behavior changes until T11.
- [ ] Staging proof complete (T13) before any production write.
- [ ] Pre-chain backfill: dry-run lists 47; apply writes 47; re-apply writes 0.
- [ ] One production canary with an idempotent exact rerun; G3 signed by an independent Reviewer.

## Rules for every task

1. Write the failing test, run it, see it fail, then change code.
2. Run the package suite, then `pnpm verify`, before moving on.
3. Commit per task with a `[release-ops]` / `[workers]` / `[frontend]` prefix; no AI attribution.
4. Nothing here deploys or writes to production. Tasks marked **⛔ checkpoint** stop for explicit approval.

## Tasks

### T1 — Contracts: pre-chain kind, rollback topologies, plan identity fields
- Files: `packages/release-ops/src/contracts.ts`, `packages/release-ops/test/contracts.test.ts` (new)
- RED: validation rejects a `release/pre-chain` record today (unknown kind); accepts a rollback-verification record with no `topology`; accepts a plan without `release_identity_sha256`.
- GREEN: add `release/pre-chain` (`layer_prefix` safe prefix, `manifest_sha256`, `evidence_scope` enum, optional `released_lock_sha256`, `recorded_from_pointer_sha256`); require `topology ∈ {abort-before-apply, post-activation}` on rollback-verification with per-topology required fields; require on plan: `release_identity_sha256`, `packet_sha256`, `walgit_sha` (40-hex), `source_provenance` (same shape the Worker parses), `evidence_sha256s` (object of sha256), `validator_commit` (40-hex), `frontend_commit` (40-hex), `target_prefix`, `pointer_before_sha256`; require `pointer_after_sha256`/`pointer_after_etag` on activation; `closureReference` returns `disposition: "pre-chain"` for pre-chain.
- Verify: `pnpm test:release-ops`.

### T2 — Client: `planRelease`/`beginRelease`, both rollbacks, reconstruct branches
- Files: `packages/release-ops/src/client.ts`, `packages/release-ops/test/release-protocol.test.ts`
- RED: `abortBeforeApply` does not exist; `rollbackAfterActivation` does not exist; `reconstructClosure` throws on a rollback-verified chain and on a pre-chain record.
- GREEN: port i332's `planRelease` (pure) and `beginRelease` (drift refusal → persistPlan → lock); `abortBeforeApply` measures `target_mutation_count` from an injected inventory read (must be 0), writes rollback-verification `topology: abort-before-apply` then closure, releases only its own lock via `lockHeldBy`; `rollbackAfterActivation` re-activates the previous pointer through the remote, writes rollback-verification `topology: post-activation` with restored pointer digest+etag, then closure; `reconstructClosure` selects the expected-predecessor graph by disposition/topology and returns pre-chain for pre-chain records. Tamper tests for each topology (forged predecessor, foreign release, wrong topology).
- Verify: `pnpm test:release-ops`.

### T3 — Stable-pointer helper shared by runner, wave, and Worker
- Files: `packages/release-ops/src/pointer.ts` (new), `scripts/book-rewrite/release-wave.mjs`, tests in both
- RED: a pointer carrying `book_index` hashes differently in `release-wave.mjs` than the Worker's `stablePointer` (assert the wave's current `sha256(stable(pointer))` ≠ Worker digest when an index is present).
- GREEN: `stablePointerSha256(pointer)` strips `book_index`, preserves key order, hashes canonical JSON exactly as the Worker's `sha256Json(stablePointer(...))`; the wave's `pointerBeforeSha256` uses it. Cross-check test computes the same digest with the Worker's function from `packages/worker/src/index.ts` (export `stablePointer` for the test).
- Verify: `pnpm test:book-rewrite`, `pnpm --filter @infinity-notes/worker test`.

### T4 — Worker record routes
- Files: `packages/worker/src/index.ts`, `packages/worker/src/release-records.test.ts` / `index.test.ts`
- RED: `POST /api/releases/record` and `GET /api/releases/record/:releaseId/:kind` are 404.
- GREEN: `POST` validates with the shared contract (import from release-ops source — confirm the worker can import release-ops `contracts.ts` without Node-only deps; else vendor the validator into `packages/worker/src/release-contracts.ts` with a parity test), requires token, requires the lock held by `record.release_id` (`assertHeldReleaseLock` binding) except `pre-chain` with `?backfill=1` which requires no record of any kind for that release id; writes via `persistReleaseRecord`; `created:false` with identical stored body → 200 idempotent, differing body → 409. `GET` returns stored bytes verbatim + `X-Record-Sha256`. Concurrency test: two writers, exactly one `created`.
- Verify: `pnpm --filter @infinity-notes/worker test`.

### T4b — Worker rollback route (added 2026-09-03; see G1 §7.3 amendment)
- Files: `packages/worker/src/index.ts`, `packages/worker/src/release-rollback-route.test.ts` (new)
- RED: `POST /api/releases/rollback` is 404; there is no way to restore a previous pointer through the Worker.
- GREEN: token-gated; requires the lock held by `lock.release_id`; accepts `{pointer, lock}` only when `stablePointerSha256(pointer) === lock.pointer_before_sha256` (the pre-release pointer and nothing else); etag-conditional put on the pointer key; clears runtime and chat caches; returns `{restored, etag}`; idempotent (`restored:false`) when the pointer already equals the requested one. Uploaded layer objects are untouched.
- Verify: `pnpm --filter @infinity-notes/worker test` and build.

### T1c — Plan carries the upload plan and binds the Worker's digest (added 2026-09-03)
- Files: `packages/release-ops/src/contracts.ts`, `packages/release-ops/src/client.ts`, tests
- RED: a plan without `upload_plan` is accepted; a plan whose `plan_sha256` is not the Worker digest of its `upload_plan` is accepted; a plan whose `target_prefix` disagrees with `upload_plan.targetPrefix` is accepted.
- GREEN: contract requires `upload_plan` (the Worker's `ReleaseUploadPlan` payload minus `status`/`planSha256`: `schema_version`, `releaseId`, `targetPrefix`, `bookIds`, `manifestSha256`, `pointerBeforeSha256`, `pointerBeforeEtag`, `sourceProvenance`, `expectedInventory`), requires `plan_sha256 === sha256(JSON.stringify(upload_plan))`, and requires the paired fields equal. `persistPlan` builds the upload plan and its digest; `acquireLock` composes the Worker lock from the stored plan.
- Verify: `pnpm test:release-ops`.

### T5 — `ReleaseRemote` over the Worker (reshaped 2026-09-03)
- Files: `packages/release-ops/src/worker-remote.ts` (new), `packages/release-ops/test/worker-remote.test.ts`
- RED: no adapter exists; the integration test that drives the real Hono app over `FakeR2Bucket` through the adapter fails to import.
- GREEN: `ReleaseRemote` gains `acquireLock(lock)`, `releaseLock(lock, closure)`, `activate(pointer, lock)`, `restorePointer(previousPointer, lock)`; the client's `acquireLock`, `activate`, `closeRelease`, and both rollbacks use them (the in-memory remote implements them trivially). Contracts gain `manifest_sha256` and `pointer_before_etag` on the plan (RED first). The adapter maps every operation per G1 §7.3, asserts the record route's `record_sha256` equals the local digest of the posted body, and reads the token from a mode-0600 file path (never argv/env echo). Integration test drives the real Hono app over `FakeR2Bucket` through the adapter for the full live chain and both rollback topologies.
- Verify: `pnpm test:release-ops`.

### T6 — Custody
- Files: `scripts/walgit-publish/publish-from-walgit.mjs` (export `packetInventory`; remove the duplicate in `stage-packet.mjs` by importing), `packages/release-ops/src/custody.ts` (new), tests
- RED: `packetInventory` is not importable; no function turns a dossier into a verified checkout + inventory.
- GREEN: `materializeApprovedPacket({dossier, baseUrl, tokenSource})` fetches at `dossier.release_source.sha`, recomputes `packet_sha256`, throws `packet-drift` on mismatch; `buildInventoryFromPacket` calls `buildBookReleaseInventory({id: slug, directory: checkout, targetPrefix})`; `releaseIdentity(...)` computes the canonical identity digest. Tests: mutate a packet file after "gating" → drift; mutate `examples/<slug>` → inventory unchanged; binary asset digest identical through custody.
- Verify: `pnpm walgit-publish:test`, `pnpm test:release-ops`.

### T7 — Runner CLI with resume
- Files: `packages/release-ops/src/cli.ts` (new), `packages/release-ops/tsup.config.ts` (entries: curation, client, cli), `packages/release-ops/package.json` (bin), tests
- RED: `pnpm --filter @infinity-notes/release-ops build` emits no cli; no resume logic.
- GREEN: verbs `run --dossier <path> --worker <url> --token-file <path> [--frontend-commit <sha>] [--deployment-url <url>]`, `resume --release <id> ...`, `abort --release <id>`, `rollback --release <id>`, `reconstruct --release <id>`; on start reads all records, verifies the partial chain, re-observes pointer/lock/inventory, resumes from the highest record; incident path writes a BookOps `release-incident` blocker and prints the resume command. Crash injection test: `crashAfter(<phase>)` for every phase; resume completes or aborts correctly; identical rerun is a no-op.
- Verify: `pnpm test:release-ops`; build produces `dist/cli.js`.
- Landed 834a445 (runner) + c83966b (CLI). `run`/`resume` were gated until T9 (9308bb0) and T10 wired their seams; the gate is now lifted and the live matrix targets the Worker URL (`--worker`), since Pages serves only the compiled frontend and every probed route is `/api/...`. Flags: `--walgit`/`--walgit-token-file` for custody in addition to the Worker token.

### T7b — Abandon-after-partial-apply topology (G1 decision 2026-09-03)
- Files: `packages/release-ops/src/contracts.ts`, `client.ts` (`abandonAfterPartialApply`), `runner.ts` (`abort --abandon-partial`), `cli.ts`, tests
- RED: the validator rejects the topology; the abort verb refuses after a partial upload with no legitimate exit.
- GREEN: validator branch (count ≥ 1 measured, `objects_retained: true`), abort-shaped reconstruction graph, explicit `--abandon-partial`, lock released with the rollback-verified disposition; the Worker needs no change.
- Verify: `pnpm test:release-ops`.

### T8 — Pre-chain backfill tool
- Files: `packages/release-ops/src/pre-chain.ts` (new), CLI verb `backfill-pre-chain --dry-run|--apply`, tests
- RED: no tool; reconstruct on an existing release id throws chain-incomplete.
- GREEN: reads the live pointer via `GET /api/releases/active`, builds one pre-chain record per layer with `evidence_scope` (`pointer-layer+released-lock` for the layer matching the current released lock), writes via record POST with `?backfill=1`; dry-run prints the 47 records and digests; apply is idempotent (second run writes 0). Refuses when any record exists for a release id.
- Verify: `pnpm test:release-ops`; dry-run against the production Worker is read-only and may run during T13.

### T9 — Frontend build-commit marker + Pages verification
- Files: `packages/frontend/vite.config.ts`, `packages/frontend/index.html` (a `<meta name="build-commit">` injected from `VITE_BUILD_COMMIT`), `packages/release-ops/src/pages-verify.ts` (new), tests
- RED: the built `index.html` contains no commit; `verifyPages` cannot probe anything.
- GREEN: build injects the commit; `pages-verify` fetches `deployment_url`, extracts the marker, requires it to equal the plan's `frontend_commit`, records `pages-verification`. Publication runbook notes the marker as a deploy prerequisite (W5 Phase 3 will own the fuller rewrite).
- Verify: `pnpm --filter @infinity-notes/frontend test` and build; `pnpm test:release-ops`.

### T10 — Live verification integration
- Files: `packages/release-ops/src/live.ts` (new) wrapping `scripts/walgit-publish/live-verify.mjs`'s `verifyLiveSurfaces`, tests
- RED: runner has no live phase.
- GREEN: runs the live matrix + chat probe, hashes the matrix and the chat response (never stores prose), records `live-verification`; failure → post-activation rollback branch or incident per G1 §8.
- Verify: `pnpm test:release-ops`.

### T11 — Wave parity and coexistence
- Files: `scripts/book-rewrite/publish-book.sh`, `release-wave.mjs` (already switched to the stable-pointer helper in T3), docs
- RED: none new; regression guard — full `pnpm verify`.
- GREEN: no behavior change to the wave beyond T3; add a `--runner` note to the runbook that the runner is the successor path pending canary. `pnpm verify` green.

### T12 — ⛔ checkpoint A: staging becomes release-configured
- Files: `packages/worker/wrangler.toml` (`[env.staging.vars]` gains `ACTIVE_RELEASE_POINTER_KEY = "infinity-notes/staging/active-release.json"`, `RELEASES_ROOT = "infinity-notes/staging/releases"`), staging `RELEASE_PUBLISH_TOKEN` secret set by the owner via `wrangler secret put --env staging`
- Action: `wrangler deploy --env staging`. **Staging-only mutation; stop for approval first.**

### T13 — Staging proof
- Fixture packet through the full chain on staging; crash injection at every boundary against the real staging Worker; both rollback topologies; exact rerun idempotent; pre-chain backfill **dry-run** against the production pointer (read-only). Evidence recorded in the I352 thread.

### T14 — ⛔ checkpoint B: production pre-chain backfill
- 47 conditional writes via the record route; no other mutation; read back and reconstruct each. Stop for approval first.

### T15 — ⛔ checkpoint C: production canary
- One real approved packet; full chain; exact rerun; live verification. Independent Reviewer signs G3. Only then: retire-the-wave decision and W5 Phase 3.

## Testing strategy

Unit (contracts, client, custody, pointer helper) with `MemoryRemote`;
Worker route tests over `FakeR2Bucket`; one end-to-end integration test that
drives the real Hono app through `WorkerRemote`; crash-injection matrix in
T7; staging proof in T13. Every new behavior's test is run and seen failing
before its implementation.

## Risks & mitigation

- The worker importing release-ops contracts could pull Node-only code into
  the Worker bundle → T4 confirms or vendors with a parity test.
- Pages verification depends on a marker the frontend does not yet expose →
  T9 adds it; until deployed, `verifyPages` cannot pass on production, which
  correctly blocks the canary.
- Coexistence: the runner's records are additive; the wave ignores them.
- Staging is pointer-less today → T12 is an explicit checkpoint, not assumed.

## Notes

The `packetInventory` duplication (`publish-from-walgit.mjs:38`,
`stage-packet.mjs:462`) is resolved in T6 by exporting one and importing it
in the other, per the house rule against duplication.

## Execution record

Every task below was seen RED before its change and left `pnpm verify` at exit 0 (796 node tests, 10 vitest suites) at its commit; verify was rerun standalone at `9308bb0` and at `3b586a8`.

| Task | Commits | Note |
| --- | --- | --- |
| T1–T3 | b608a94, adb5696, 2c80b7d | contracts, phase split, both rollback topologies, shared stable-pointer digest |
| T1c | 8955cae, 27f5a94 | plan record bound to the Worker's upload-plan digest, verified by the record route |
| T4, T4b | 97000ed, 112ae16, 477332d, 15d91b6, e9abbf2 | Worker record routes; lock-bound rollback route; verify builds release-ops |
| T5 | 6685992 | Worker-backed ReleaseRemote; client speaks the Worker's lock contract; integration through the real Worker app |
| T6 | d5b359f | custody from dossier to bytes and identity; one plan digest by construction |
| T7 | aae17e9, 834a445, c83966b | release-incident blocker; runner with resume and the crash matrix; CLI and built entries |
| T7b | 1543130 | abandon-after-partial-apply topology; custody derives the target prefix from the configured releases root |
| T8 | 9b0f917 | pre-chain backfill with dry-run/apply; production pointer verified read-only: 47 layers, released lock on the last |
| T9 | 9308bb0, 5d5304f | build-commit marker stamped and asserted at build; Pages verification; runbook prerequisite |
| T10 | ad1346d | live matrix and chat digests; CLI run/resume enabled |
| T11 | 3b586a8 | successor note in both runbooks; no wave behavior change |
| T12 | 88cc6f4 + deploy | **Done 2026-09-03**: staging Worker deployed (`infinity-notes-api-staging.dev-726.workers.dev`, version `abc49ca4-91c5-4abf-bd71-1174d4c5dbd4`); `RELEASE_PUBLISH_TOKEN` set from a mode-0600 file; pointer (`infinity-notes/staging/active-release.json`, base_prefix `infinity-notes/staging/books`, no layers) and empty catalog seeded and read back; with the token: health, books, active, lock, inventory 200, record/rollback POST 400 on an empty body (routes present), active 401 unauthenticated. Pages preview `https://bacdfc53.infinity-notes-96c.pages.dev` (branch `staging`) built against the staging API carries `build-commit` = `88cc6f4d028316b76404e4b080d01acb68cfb1e1` = HEAD. |
| T13 | — (operational) | **Done 2026-09-03.** Five scenarios against the real staging Worker, real R2, real Walgit custody, the real Pages preview, and a real chat probe — dossier `the-little-prince` at `241543fd…`, packet `bbeccac1…` re-fetched from production Walgit and digest-matched every run. See §Staging proof below. |
| T14 | — (operational) | **Done 2026-09-05.** Production Worker deployed from `b3f78da` (version `25b72560-073e-4bf0-a08e-058ca3c102c6`, 02:31:05Z) with every probed reader body byte-identical to the pre-deploy baseline; backfill dry-run planned 47 new / 0 chained; apply wrote 47; re-apply wrote 0 (47 existing); records read back with `X-Record-Sha256` equal to the body digest; the Little Prince layer carries `pointer-layer+released-lock`, every other layer `pointer-layer`; all 47 reconstruct as `pre-chain`. Correction to the 2026-09-03 note: production had been running `bee9345c` (built from `580a242`, 2026-08-31), not the 2026-08-18 build, and the production token was in the ignored `.env` all along. |
| T15 | — (operational) | **Done 2026-09-05.** Pages production deployment `f19a70d4` from `b3f78da` (marker verified on `ohmybeliefs.com`); `run` closed `live-verified` at 02:35:20Z (128 objects, plan `a812c57a…`, closure `0e5ac70a…`); exact rerun `already-closed`; `reconstruct` → `live-verified`; pointer 47 → 48 layers with every prior layer retained in order; catalog 146; note and preview bodies identical to baseline. See §Production proof for the one catalog difference and its cause. |

## Staging proof (T13, 2026-09-03)

Worker `infinity-notes-api-staging.dev-726.workers.dev` (`RELEASES_ROOT
infinity-notes/releases/staging`, pointer `infinity-notes/staging/active-release.json`),
Pages preview `https://bacdfc53.infinity-notes-96c.pages.dev` (marker
`88cc6f4d…`), custody from `https://walgit-edge-production.up.railway.app/books`
with a mode-0600 token. Nothing was mocked: every step crossed the network.

| # | Scenario | Result |
| --- | --- | --- |
| r1 | Uninterrupted release | 128 objects; `live-verified`; closure `a77b515b…`; lock released; the book serves from the staging catalog, reading route, and previews |
| r1 | Exact rerun | `already-closed`; nothing written |
| r2 | `SIGKILL` mid-upload, then `resume` | 11 of 128 objects present at the kill, lock still held; resume uploaded exactly the 117 missing and closed `live-verified` |
| r3 | Pages marker mismatch after activation | automatic `post-activation` rollback: pointer restored to `[r1, r2]`, all 128 objects retained, lock released `rollback-verified`, reconstructs as `rollback-verified / post-activation` |
| r4 | `SIGKILL` mid-upload, then abort | plain `abort` refused naming the 14 uploaded objects; `abort --abandon-partial` recorded `abandon-after-partial-apply`, objects retained, pointer untouched, reconstructs with that topology |

Custody was proven independently first: `fetchAndMaterializePacket` at
`241543fd…` returned 80 files digesting to `bbeccac1…`, exactly the packet
digest recorded in the I348 release provenance.

Two environment facts found while setting this up and fixed or recorded:
the `CHAT_API_KEY` value in `packages/worker/.dev.vars` is dead (401 at the
provider) while the shell's `ZAI_API_KEY` is live, and the mode-644 `.dev.vars`
holding it should be tightened; `.ai/knowledges/01_platform_architecture.md`
named the release header `x-release-token` where the Worker reads
`x-infinity-notes-release-token` (corrected in f28ad5d).

## Production proof (T14–T15, 2026-09-05)

Owner directive 2026-09-05 reopened the production checkpoints. Everything ran
from `main` at `b3f78da` against the real production Worker, R2, Walgit edge,
and Pages; nothing was mocked. Baseline captured 02:30:40Z; verified 02:36:12Z.

| Step | Evidence |
| --- | --- |
| Worker deploy | version `25b72560-073e-4bf0-a08e-058ca3c102c6` (02:31:05Z), previous `bee9345c`; health, catalog, two notes, previews byte-identical; `/api/releases/status` now reads the real lock; record/rollback routes answer 400 on an empty body; cache headers moved from `no-store` to the reconciled 60 s public policy |
| Pre-chain backfill | dry-run 47 new; apply 47 written; re-apply 0 written / 47 existing; read-backs match `X-Record-Sha256`; 47/47 reconstruct `pre-chain` (02:33:31Z) |
| Pages deploy | `f19a70d4-b594-4221-9b70-c53eab02d688` from `b3f78da`; marker equals HEAD on `ohmybeliefs.com` and on the deployment URL; previous `9ec3e244` (02:34:11Z) |
| Canary | `i352-little-prince-241543fd-r1`: custody 80 files → packet `bbeccac1…` matched; 128 objects; plan `a812c57a…`; activation `e8d1d81d…`; pages `47af3abf…`; live `5f558d39…`; closure `0e5ac70a…`; `live-verified` 02:35:20Z; lock released |
| Rerun / reconstruct | `already-closed`; `reconstruct` → `live-verified`; pre-chain releases still reconstruct |
| After | pointer 48 layers, all 47 prior retained in order; catalog 146; Little Prince note and previews identical to baseline; live matrix passed; Pages marker unchanged |

**One catalog difference, root-caused, not a runner defect.** The production
catalog entry for `the-little-prince` lost `language: "en"`. The approved
packet's `meta.json` (Walgit `241543fd`) has no `language` key; the ignored
`examples/the-little-prince` workspace does, and it differs from the packet in
twelve private `book-build` files as well. The wave had built the previous
layer from the workspace, so the field that was live had never been reviewed;
the runner built from the packet, as designed. No package reads the field.
Production now serves exactly the reviewed bytes, which is the program
objective; the workspace drift is recorded for a separate decision.

**Deferred, not forgotten.** The publication runbook inside the skills package
(`skills/publish-infinity-notes-book/references/book-publication-runbook.md`)
still describes the wave as the path. A skill-doc edit rides the card version
train (bump every identity surface to 0.1.8, `sync:cards`, `sync:projections`,
`drwn card apply` to re-vendor the pin), because the contract test holds the
`.agents/skills` projection equal to the drwn-vendored 0.1.7 pin. That is W5
Phase 3 (I357), sequenced after this canary by the program architecture §11.
