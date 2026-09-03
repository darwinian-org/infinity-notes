<!-- ABOUTME: I360 G1 target architecture — a preservation tier bringing the 60 source-absent published books under Walgit management outside the packet contract and the release lane. -->
<!-- ABOUTME: Specifies the preserved/ namespace, the PRESERVATION.json schema, reconciliation and drift policy, the BookOps event, enforcement by construction, the code reuse map, and a deployed-version testing strategy. -->

# I360 target architecture: preservation registration for unmanaged published books

**Status**: G1 for I360. Design basis: `cl0347_walgit_migration_gaps_remediation_strategy.md` §8 (GAP-05), backed by a four-part read-only study on 2026-09-03. Owner reviews as both Owner and Reviewer (program D5 superseded).

## 1. Objective and scope

Bring every published book that has no Walgit packet under Walgit management, without fabricating provenance and without any path by which such a book could reach a release. The population is the 60 `workspace-incomplete` books of inventory generation `fb505f32…`; the 86 `already-staged` books are full packets and are already managed, so they are out of scope. The tier this issue creates is **preservation**, distinct from the recovery I351 owns.

## 2. Constraints

1. Non-destructive: no existing object, repository, workspace, or release layer is deleted or modified. Registration is purely additive.
2. No fabrication: the tier asserts no source, rights, or coverage claim. It records published bytes as published bytes and names what evidence is absent.
3. Never releasable: a preservation repository must be unable to produce a release dossier. This is guaranteed by construction (§7), not by adding refusals to the release lane.
4. Deployed-version truth: the bytes preserved are what the deployed Worker actually serves today, captured from it, not read from a possibly-stale local workspace.
5. Idempotent: re-running registration for an unchanged book writes nothing.

## 3. Namespace

Preservation repositories live at `preserved/<slug>.git` on the same Walgit edge, never `books/<slug>.git`. Confirmed 2026-09-03 (read-only): the edge routes the `preserved/` namespace identically to `books/` (`ls-remote` returns repo-absent, and `auto_create_on_push` is enabled), so a push creates the repository. The two namespaces being distinct is the load-bearing safety fact: the intake job and release custody both resolve `books/` only, so a preservation repository is unreachable from the release lane by URL, not merely by validation.

## 4. Source of truth: the deployed Worker

The published bytes are captured from the deployed Worker `https://infinity-notes-api.dev-726.workers.dev`, reusing the fetch path in `captureLiveSnapshot` (`scripts/walgit-publish/migration-evidence.mjs`). This resolves the local-workspace gap directly: 13 of the 60 books have no local notes, but all 60 serve from the Worker, so capture is uniform. It also means the tier preserves what is actually live rather than what happens to be on disk.

Capture yields, per book: the catalog row (from `/api/books`), the previews index, one hydrated note record per preview path (carrying `.markdown`), and asset bytes for every referenced asset (status 200, or a recorded 404/410).

## 5. Repository contents

A preservation tree carries only the public, human-meaningful bytes plus one record:

- `meta.json` — the book's catalog metadata.
- `notes/<path>.md` — the raw markdown of each note, taken from the hydrated record's `markdown` field, at the preview path.
- `assets/<path>` — asset bytes where the Worker serves them (status 200). A 404/410 asset is recorded as absent in `PRESERVATION.json`, never invented.
- `PRESERVATION.json` — the preservation record (§6).

The absence of `book-build/` and `rights/` makes the tier evident on inspection and is exactly why the tree cannot pass the packet contract (§7).

## 6. The `PRESERVATION.json` record

One JSON document, deterministic from the captured content and the recorded snapshot (no wall-clock field, so an unchanged book re-registers to an identical tree), `record_sha256` computed over the record with that field removed:

```
{
  "schema_version": 1,
  "kind": "walgit/preservation-record",
  "id": "<slug>",
  "source": { "kind": "published-worker", "worker_base_url": "https://infinity-notes-api.dev-726.workers.dev" },
  "tree": {
    "files": [ { "path": "meta.json", "bytes": <n>, "sha256": "<64hex>" }, ... ],   // every repo file except PRESERVATION.json, sorted by path
    "tree_sha256": "<sha256 of canonicalJson(files)>"
  },
  "live_snapshot": {
    "recorded_sha256": "<the 2026-09-01 disposition-evidence live_snapshot_sha256>",
    "current_sha256": "<recomputed from this capture via buildLiveSnapshot>",
    "reconciles": <recorded === current>
  },
  "drift": {                                   // present only when reconciles is false
    "notes":  { "added": [...], "removed": [...], "changed": [...] },
    "assets": { "added": [...], "removed": [...], "changed": [...], "status_changed": [...] }
  },
  "absent_evidence": ["coverage_ledger","handoff_record","rights_grants","source_manifest","source_unit_map"],
  "serving_disposition": "legacy-frozen-live",
  "non_claim": "These are published outputs, not source. This record asserts no source, rights, or coverage position, is not release evidence, and a preservation repository cannot pass the packet contract.",
  "record_sha256": "<64hex>"
}
```

`tree.files` binds every other byte in the repository; `PRESERVATION.json` is excluded because it cannot contain its own digest. `absent_evidence` is exactly the five `PLAN_EVIDENCE_KEYS` a packet would carry, named so the gap is explicit.

## 7. Reconciliation and drift policy

Registration always preserves the **current** published bytes; reconciliation reports whether they still match the last recorded snapshot, and never blocks.

1. Capture current live content and compute `current_sha256` with `buildLiveSnapshot` — the same function that produced the 2026-09-01 digests, so the comparison is apples-to-apples (both are over hydrated note records, the previews index, and the catalog row).
2. Compare to `recorded_sha256` from `disposition-evidence.json`. Equal → `reconciles: true`, no `drift` block. Unequal → `reconciles: false`, and a `drift` block naming the notes and assets that were added, removed, changed, or changed HTTP status since the snapshot.
3. Either way the repository holds the current bytes and the record binds them. Drift is recorded truthfully, never papered over and never a failure.

## 8. BookOps event

One content-addressed event per book, `payload_type: walgit-preservation-registered`, scope `presentations/<slug>`, via the existing `appendBookOpsEvent`. Payload: `{kind: "walgit/preservation-registered", id, walgit_sha, preservation_record_sha256, live_snapshot_current_sha256, reconciles}`; `event_id = sha256(canonicalJson(payload))`. For 59 of the 60 this is the scope's genesis event; for `the-infinity-machine` it chains onto its existing `baseline-adopted` genesis. Appends are idempotent for identical evidence.

## 9. Enforcement: refusal by absence of a path

No acceptance path is added anywhere. A preservation tree cannot pass `validatePacketTree` in either mode — it has no `book-build/` and no `rights/`, so intake stops at its packet-lint gate, emits no dossier, and the runner never starts. This was confirmed directly on 2026-09-03. Two guards make the guarantee durable:

- **A regression test** asserts that a tree produced by the preservation builder is refused by `validatePacketTree` in both contributor and operator mode, and that the intake seam derives no dossier from a `preserved/` repository.
- **A namespace invariant**: the registration tool writes only to `preserved/` and never to `books/`, and refuses a slug that already has a `books/` packet (that book is already managed).

Because the release lane is never touched, the ~45-site change surface a third source-provenance kind would require (studied 2026-09-03) is avoided entirely.

## 10. Code plan and reuse

| Concern | Reuse / new |
| --- | --- |
| Fetch published content from the deployed Worker | reuse the fetch loop in `captureLiveSnapshot`; extract a shared `capturePublishedContent` returning the raw materials so both `buildLiveSnapshot` and the tree builder consume one fetch |
| Reconciliation digest | reuse `buildLiveSnapshot` (exported) |
| Recorded snapshot lookup | read `disposition-evidence.json` |
| Preservation record + tree assembly | new `scripts/walgit-publish/preservation.mjs` |
| Content digest of the tree | reuse `packetInventory` from `packet-inventory.mjs` |
| Push to Walgit | refactor `pushPacketToWalgit` to delegate to a shared `pushTreeToWalgit({baseUrl, slug, treeRoot, commitMessage, ...})`; the preservation caller uses a `Preserve published bytes <sha>` message, the packet caller keeps `Stage packet <sha>` and its packet-digest check. One git-plumbing path, two labeled callers |
| BookOps event | reuse `appendBookOpsEvent` |
| Enforcement | reuse `validatePacketTree` in a regression test |
| CLI driver | new `scripts/walgit-publish/register-preservation.mjs` with `reconcile --dry-run` (read-only) and `--apply` |

## 11. Testing strategy against deployed versions

1. **Unit** — the record builder, reconciliation (match and drift), the shared `pushTreeToWalgit`, the BookOps event, and the enforcement guard, each RED before GREEN.
2. **Local integration** — build a preservation tree from a captured fixture and push it to a **local bare repository** (`file://`), proving the push, idempotent re-push, and tree round-trip without touching production.
3. **Read-only reconciliation dry-run against the deployed Worker** — capture all 60 live, compute `current_sha256`, compare to the recorded snapshot, and emit the reconciliation report. Writes nothing; this is the first deployed-version proof.
4. **Canary** — push one clean, reconciling book to production `preserved/`, then verify: `ls-remote` and a fresh clone, the tree digest equals the record, the BookOps event is present, and an exact re-run is a no-op.
5. **Full run** — the remaining 59, then verify all 60 resolve in `preserved/`, each reconciles or carries a recorded drift, none appears in `books/`, the release lane is unchanged, and `pnpm verify` is green.

Walgit has a single production deployment (no staging), so the mechanics are proven locally (step 2) and the deployed proof is a read-only dry-run (step 3) followed by a one-book canary (step 4) before the full run. Every production write is additive.

## 12. Decisions settled in this G1

- **Build from the deployed Worker, not local disk.** The published bytes are the truth to preserve, and capture is uniform across all 60 including the 13 with no local notes. Refines GAP-05 §8, which had said disk-where-present.
- **Store raw markdown notes**, plus `meta.json` and assets — the public half of a packet tree minus `book-build/` and `rights/`. Human-readable and obviously not a packet.
- **Drift is non-blocking.** Registration preserves current bytes and records the reconciliation verdict; a book that changed since 2026-09-01 is registered with a `drift` block, not refused.
- **Only the 60.** The 86 staged books are already managed; the target end state is every book a packet or a preservation record, never both.

## 13. Success criteria

Restated from the issue, each verifiable: all 146 books resolve in Walgit (86 packets, 60 preservation records, none in both or neither); each preservation repository's tree digest equals its record; each record reconciles to the 2026-09-01 snapshot or names its drift; `validatePacketTree` refuses a preservation tree in both modes and no dossier is derivable; `pnpm verify` green, no object deleted, no serving disposition changed, re-run idempotent.
