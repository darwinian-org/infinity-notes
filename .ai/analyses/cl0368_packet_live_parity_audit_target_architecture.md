<!-- ABOUTME: I368 G1 target architecture — a read-only audit comparing each staged Walgit packet, built with the runner's custody code, against the bytes production serves. -->
<!-- ABOUTME: Defines the live-prefix resolution, the object classes, the read-only R2 access, and the report the owner decides options C and D from. -->

# I368 target architecture: packet-versus-live parity audit

**Status**: G1 for I368. Owner reviews as both Owner and Reviewer (program D5 superseded). Design basis: the 2026-09-05 program review that chose option B (measure before any re-release rule).

## 1. Objective

For each of the 86 `already-staged` books, state whether a runner release from the packet at its recorded Walgit commit would reproduce the live bytes exactly, and if not, which objects differ and how. Nothing in production is written. The output is one content-addressed JSON report and one human summary.

## 2. The facts the audit rests on (verified 2026-09-05)

- The active pointer names 48 single-book layers over base prefix `infinity-notes/books`. Each layer's `_catalog.json` lists its one book; the base `_catalog.json` lists 117. Resolution is newest layer first, base last, which is what the Worker does.
- 55 packet books and all 60 preserved books resolve to the base prefix; 31 packet books resolve to a layer; 3 books have layers with Walgit provenance.
- The migration inventory records, per staged book, `walgit_sha` and `packet_sha256` (`.infinity-notes/bookops/walgit-migration/inventory.json`, generation `fb505f32…`).
- The runner builds release bytes with `fetchAndMaterializePacket` (checkout at the SHA through the edge), `packetInventory` (packet digest), and `buildBookReleaseInventory({id, directory, targetPrefix})` (every object a release writes: raw notes, rebuilt `meta.json`, `_previews.json`, `_search_index.json`, `_notes/*.json`, publishable assets, `_asset-manifest.json`, `_upload-pending-prune.json`).
- The Worker's `/api/releases/inventory` hashes stored bytes server-side but accepts only prefixes under `RELEASES_ROOT`, so it cannot read the 115 base-prefix books. The operator machine holds a read-only R2 key in the ignored `.env`.

## 3. Components

| Component | Responsibility | Reuse |
| --- | --- | --- |
| `scripts/walgit-publish/r2-read.mjs` | Minimal SigV4 S3 client exposing only `list(prefix)` and `get(key)`. No other verb exists in the module, so it cannot write by construction. Credentials come from `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` in the process environment and are never logged. | new; `node:crypto` only |
| `scripts/walgit-publish/parity-audit.mjs` | Pure resolution and classification, plus the per-book orchestration and CLI. | `fetchAndMaterializePacket`, `packetInventory`, `buildBookReleaseInventory`, `tokenSourceFromFile` |
| Report | `parity-audit.json` (per book: identity, live prefix, per-object class, counts) and `parity-audit.md` (summary table), both written under `.infinity-notes/bookops/walgit-migration/parity/`, digest printed. | — |

## 4. Definitions

**Live prefix resolution** (`resolveLivePrefixes(pointer, layerCatalogs, baseCatalog)`): walk the pointer's layers newest first; the first layer whose catalog lists the book id serves it at `<layer prefix>/<id>`; otherwise the base prefix serves it at `infinity-notes/books/<id>`; a book in neither is `unresolved`.

**Built objects**: the payloads of `buildBookReleaseInventory` with `targetPrefix` set so that keys are relative to the book: the audit compares `<relative path>` → digest, never absolute keys, because live keys sit under a different prefix than a release would.

**Object kinds**: `source` = `meta.json`, `notes/**`, `assets/**`. `derived` = `_previews.json`, `_search_index.json`, `_notes/**`, `_asset-manifest.json`, `_upload-pending-prune.json`. The layer-level `_catalog.json` is not an object of the book; the book's catalog row is compared separately as `catalog_row`.

**Object classes** (`classifyObjects(built, live)`), per relative path:

| Class | Meaning |
| --- | --- |
| `identical` | same bytes |
| `equivalent` | different bytes, but both parse as JSON and are canonically equal (key order or whitespace only) |
| `differs` | different content |
| `missing_live` | built but absent in production |
| `extra_live` | present in production but not built (legacy objects) |

**Book verdicts**: `reproducible` when every source and derived object is `identical` or `equivalent` and nothing is missing; `source_drift` when any source object differs or is missing; `derived_drift` when sources are all identical or equivalent but a derived object differs or is missing; `packet_mismatch` when the fetched packet's digest is not the inventory's `packet_sha256`; `unbuildable` when `buildBookReleaseInventory` throws (for example a publishable asset the packet does not carry). `extra_live` objects never change the verdict; they are reported.

## 5. Sequence per book

1. Fetch the packet at `walgit_sha` through the edge with the owner token from a mode-0600 file into a temporary checkout; delete the checkout in `finally`.
2. `packetInventory(checkout).packetSha256` must equal the inventory's `packet_sha256`, else `packet_mismatch`.
3. Build with `buildBookReleaseInventory`; on throw, `unbuildable` with the message.
4. List live objects under the resolved prefix with the read-only client; fetch each and digest it.
5. Classify, derive the verdict, append to the report.

Books run sequentially; object fetches within a book run with bounded concurrency. `--only <slug>` and `--limit <n>` bound a run; `--out` names the report directory.

## 6. Constraints

- Read-only end to end: the R2 module has no write verb, the Worker is never called for mutation, Walgit is only fetched.
- No credential value in the report, logs, or argv. The R2 key is read from the environment; the Walgit token from a file path.
- The report carries the inventory generation digest and the pointer digest it was resolved against, so it is falsifiable later.
- Verify standard: each classification class and verdict has a fixture seen RED before GREEN; the signer passes a published SigV4 test vector; `pnpm verify` green.

## 7. What the report enables

Option C (a grandfathered re-release rule for `reproducible` books) and option D (the preservation-tier question) are owner decisions taken with these counts. The audit does not release anything.
