<!-- ABOUTME: I360 G2 task plan — RED/GREEN tasks to register the 60 source-absent published books under Walgit as preservation records. -->
<!-- ABOUTME: Ordered tasks with tests, verification commands, and a deployed-version rollout (local integration, read-only dry-run, canary, full run). -->

# I360 task plan: preservation registration

**Status**: G2 for I360, complete 2026-09-03. G1–G3 done, owner-reviewed as both; all 60 books registered in `preserved/` against the deployed Worker and edge. Work in the primary worktree.
**Created**: 2026-09-03

## Objective

Implement G1 exactly: capture each of the 60 unmanaged books from the deployed Worker, build a `preserved/<slug>` repository with a truthful `PRESERVATION.json`, reconcile against the 2026-09-01 snapshot, record a BookOps event, and prove the tier can never reach a release — every behavior test-first, `pnpm verify` green at each task, no wave or release-lane behavior changed.

## Success criteria

- [x] Every G1 §13 criterion has a test seen RED against the prior code.
- [x] `pnpm verify` exit 0 after every task.
- [x] Local integration proves the push mechanics before any production write.
- [x] Read-only reconciliation dry-run against the deployed Worker covers all 60 (all reconcile).
- [x] Canary before the full run; all 146 books are in Walgit (86 packets, 60 preservation records); re-run is idempotent.

## Tasks

### T1 — Shared `pushTreeToWalgit`
- Files: `scripts/walgit-publish/git-client.mjs`, `git-client.d.mts`, `git-client.test.mjs`
- RED: no general tree push; `pushPacketToWalgit` is packet-only and commits `Stage packet …`.
- GREEN: extract `pushTreeToWalgit({baseUrl, slug, treeRoot, commitMessage, tokenSource, ...})` carrying the existing bare-init / write-tree / ls-remote-parent / commit-tree / push / verify logic; `pushPacketToWalgit` delegates with `Stage packet <sha>` after its packet-digest check. Idempotent existing-tree short-circuit preserved.
- Verify: `pnpm walgit-publish:test`; a local bare-repo push round-trips.

### T2 — Capture and record builder (`preservation.mjs`)
- Files: `scripts/walgit-publish/preservation.mjs` (new), `migration-evidence.mjs` (extract `capturePublishedContent`), tests
- RED: no builder; nothing turns captured content into a preservation tree and record.
- GREEN: `capturePublishedContent({baseUrl, id, catalogRow, fetchImpl})` fetches once and returns `{catalogRow, previews, noteBodies, assetBodies}`; `captureLiveSnapshot` delegates to it. `buildPreservationTree(content)` writes `meta.json`, `notes/*.md`, `assets/*`; `buildPreservationRecord({content, recordedSnapshotSha256, workerBaseUrl, now})` computes `buildLiveSnapshot`, the tree inventory via `packetInventory`, the reconciliation verdict and drift block, and `record_sha256`.
- Verify: `pnpm walgit-publish:test`; a fixture capture yields a stable record; a mutated capture flips `reconciles` and emits the exact drift.

### T3 — Reconciliation and drift detail
- Files: `preservation.mjs`, tests
- RED: `reconciles` alone does not say what changed.
- GREEN: the drift block lists added/removed/changed notes (by path and digest) and added/removed/changed/status-changed assets; a matching capture emits no drift block; the 21 already-404 assets reconcile without drift when unchanged.
- Verify: `pnpm walgit-publish:test`.

### T4 — Preservation BookOps event
- Files: `bookops-events.mjs`, `bookops-events.d.mts`, `bookops-events.test.mjs`
- RED: no `recordPreservationRegistration`.
- GREEN: content-addressed `walgit-preservation-registered` event via `appendBookOpsEvent`; genesis for a scopeless slug, chains for `the-infinity-machine`; idempotent for identical evidence; throws on same id / different evidence.
- Verify: `pnpm walgit-publish:test`.

### T5 — Enforcement guard
- Files: `preservation.test.mjs`
- RED: nothing proves a preservation tree is unreleasable.
- GREEN: a tree from `buildPreservationTree` is refused by `validatePacketTree` in both modes; the intake path derives no dossier from it. Asserted as a standing regression test.
- Verify: `pnpm walgit-publish:test`.

### T6 — Driver CLI (`register-preservation.mjs`)
- Files: `scripts/walgit-publish/register-preservation.mjs` (new), tests
- RED: no driver; the 60 cannot be processed.
- GREEN: `reconcile --dry-run` (read-only: capture, reconcile, write a report, push nothing, append no event); `--apply` (build, `pushTreeToWalgit`, append event, idempotent); refuses a slug already in `books/`; writes only `preserved/`; bounded concurrency; a JSON summary. Tokens from a mode-0600 file, never argv.
- Verify: `pnpm walgit-publish:test`; a fake-remote apply is idempotent.

### T7 — Read-only reconciliation dry-run against the deployed Worker (operational)
- Run `reconcile --dry-run` for all 60 against `https://infinity-notes-api.dev-726.workers.dev`. Record the report: how many reconcile, how many drifted, and each drift. Writes nothing.

### T8 — ⛔ canary (first production Walgit write)
- Push one clean, reconciling book to `preserved/<slug>.git`; verify `ls-remote`, a fresh clone, tree digest equals the record, the BookOps event, and an exact-rerun no-op.

### T9 — Full run
- Apply the remaining 59; verify all 60 resolve in `preserved/`, each reconciles or records drift, none appears in `books/`, `pnpm verify` green, and a full re-run writes nothing.

## Execution record

T1–T6 landed on main 2026-09-03, each RED before GREEN; `pnpm verify` exit 0 at the end (809 node tests, 10 vitest suites).

| Task | Commit | Note |
| --- | --- | --- |
| T1 | 865e03e | `pushTreeToWalgit` extracted from `pushPacketToWalgit`; local bare-repo push, idempotent re-push, and token hygiene proven |
| T2/T3 | 8856d98 | `capturePublishedContent` extracted from `captureLiveSnapshot`; `buildPreservationTree`/`buildPreservationRecord` with reconciliation and per-note/asset drift |
| T2b | 3631076 | record made deterministic (no wall-clock field) so an unchanged book re-registers to an identical tree |
| T4 | a55a163 | `recordPreservationRegistration` content-addressed BookOps event, genesis or chained, idempotent |
| T5 | 94a6126 | regression guard: `validatePacketTree` refuses a preservation tree in both modes (no `book-build/`, no `rights/`) |
| T6 | a15606b | `register-preservation` driver: reconcile dry-run and apply; local-integration apply pushes to a file:// remote, records the event, idempotent; refuses a `books/`-managed slug |
| T1b | daeb32a | `ensureWalgitRepository` (PUT create) added test-first after the canary surfaced that the edge does not auto-create on push |
| T7 | — | read-only reconciliation dry-run against the deployed Worker: **all 60 reconcile exactly** against the 2026-09-01 snapshot, zero drift |
| T8 | — | canary **done**: `age-of-thinking` pushed to production `preserved/`; cloned back, `tree.files` matches the bytes, the pushed tree (with `PRESERVATION.json`) is refused by the packet contract in both modes, the BookOps genesis event is recorded, and re-apply is a no-op with no duplicate event |
| T1c | e16b3f5 | per-book failure isolation (a 15s request timeout during the first full run aborted the batch; each book is now isolated and the summary counts failures) |
| T9 | done | **all 60 registered in `preserved/`.** First full run pushed 58 before a transient timeout; the last two (`getting-more`, `gifts-of-athena`) completed via targeted re-runs. Serial census against the production edge: 60/60 present in `preserved/`, 0/60 in `books/`. All 60 reconcile to the 2026-09-01 snapshot. |

Testing strategy realized: unit coverage for every builder and the event; a local-integration push proving the git mechanics against a `file://` remote without touching production; then the deployed-version proofs (read-only dry-run, one-book canary, full run).
