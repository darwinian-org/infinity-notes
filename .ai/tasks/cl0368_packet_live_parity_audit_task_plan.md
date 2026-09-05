<!-- ABOUTME: I368 G2 plan — RED/GREEN tasks for the read-only packet-versus-live parity audit and its production run. -->
<!-- ABOUTME: Three tasks: the read-only R2 client, the pure resolution and classification, the orchestration plus the run and report. -->

# I368 task plan: packet-versus-live parity audit

**Status**: In Review — G1 and G2 drafted 2026-09-05 under stacking; tooling landed 337b886; production run complete 2026-09-05 (report `bb738311…`). G1, G2, and G3 results are the Reviewer's to record.
**Dependencies**: G1 `analyses/cl0368_packet_live_parity_audit_target_architecture.md`; read-only R2 key in the ignored `.env`; owner Walgit token file (mode 0600); migration inventory generation `fb505f32…`.

## Rules for every task

1. Write the failing test first, run it, see it fail for the right reason, then implement.
2. Nothing writes to production: the R2 module exposes `list` and `get` only; no Worker mutation route is called.
3. No credential value in tests, logs, argv, or docs.
4. `pnpm verify` green at each commit.

## T1 — Read-only R2 client (`scripts/walgit-publish/r2-read.mjs`)
- RED: `r2-read.test.mjs` asserts the SigV4 signature for the published `get-vanilla` vector (`AKIDEXAMPLE`, 2015-08-30, `us-east-1`/`service`) equals `5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31`; asserts the module exports exactly `list` and `get` and no other verb; asserts ListObjectsV2 XML with a continuation token is paginated fully.
- GREEN: implement signing, `list(prefix)` with pagination, `get(key)` returning bytes and digest; endpoint `https://<account>.r2.cloudflarestorage.com/<bucket>`, region `auto`, path style.

## T2 — Resolution and classification (`parity-audit.mjs`, pure)
- RED: fixtures for `resolveLivePrefixes` (layer wins over base, newest layer wins, unresolved) and for `classifyObjects` (identical, equivalent JSON, differs, missing_live, extra_live) and for the verdict per class combination.
- GREEN: implement both functions and `verdictFor`.

## T3 — Orchestration, CLI, run, report
- RED: `auditBook` driven with an in-memory fetch, build, and R2 double reports `packet_mismatch` and `unbuildable` without touching the R2 double; report digest is stable for identical input.
- GREEN: CLI `node scripts/walgit-publish/parity-audit.mjs --inventory <path> --walgit <url> --walgit-token-file <path> --out <dir> [--only <slug>] [--limit <n>]`; writes `parity-audit.json` and `parity-audit.md`; prints counts and the JSON digest.
- Run: all 86 staged books against production with the read-only key. Record counts per verdict and the report digest on the I368 page. No production write.

## Execution record

| Task | Commits | Note |
| --- | --- | --- |
| T1 | 337b886 | `r2-read.mjs`: SigV4 GET-only client, `list` + `get` and no other verb; seen RED (module absent), then GREEN against the published get-vanilla vector, pagination, url-encoded keys, 404 → null. |
| T2 | 337b886 | `resolveLivePrefixes`, `classifyObjects` (with top-level JSON key delta on `differs`), `verdictFor`; each class and verdict seen RED first. |
| T3 | 337b886 | `auditBook` + CLI; packet_mismatch and unbuildable proven to never read storage; smoke on production: the-little-prince reproducible 127/127 against its runner layer, why-we-sleep source_drift (live `meta.json` carries `coverImage` and `language` the packet lacks). Full 86-book run recorded below. `pnpm verify` exit 0 (824 node tests, 10 vitest suites). |

## Production run (2026-09-05, read-only)

All 86 `already-staged` books, pointer `2c4338a5…` (48 layers over `infinity-notes/books`), inventory generation `fb505f32…`, Walgit fetched through the edge with the owner token, R2 read with the read-only key. Report `bb738311…` (`.infinity-notes/bookops/walgit-migration/parity/parity-audit.json`; summary copied to `cl0368_packet_live_parity_audit_report.md`). Nothing written.

| Result | Books |
| --- | --- |
| Packet digest equals the inventory's `packet_sha256` | 86 of 86 |
| Buildable with the runner's inventory builder | 86 of 86 |
| `reproducible` | 1 (the-little-prince, 127 of 127 objects identical to its runner layer) |
| `source_drift` | 85 |
| `derived_drift`, `packet_mismatch`, `unbuildable`, `unresolved` | 0 |

The 85 drifting books fall into three shapes:

| Shape | Books | What differs |
| --- | --- | --- |
| meta only | 27 | `meta.json` alone; every note, asset, and derived object identical |
| meta + Welcome | 50 | `meta.json` plus `notes/Welcome.md` (two also `notes/About.md`); nothing else |
| content drift | 8 | 5 books with 3 to 50 differing notes (the-communist-manifesto, world-of-oil-derivatives, superagency, total-freedom, trades-quotes-and-prices); 2 different editions (bayesians-versus-frequentists: 92 missing and 93 extra objects against its pilot layer; thinking-in-bets: 174 missing and 164 extra on the base prefix); 1 with a single concept note |

`meta.json` deltas across the 85: production carries `language` on all 85 and `coverImage` on 56 that no packet carries; 19 packets carry `noteCount` that production lacks; `description` differs in 19. `notes/Welcome.md` differs in 58 books and is the only differing note in 50, so the Welcome drift is systematic, not editorial. Sixteen books differ in one asset each and thinking-in-bets in ten. Derived artifacts follow their sources exactly: no book has derived-only drift. The catalog row differs for the same 85 books, driven by the `meta.json` fields.

**What this means for options C and D.** A runner re-release today would reproduce production for one book. For the other 85 it would remove the cover image from 56 books and the language field from all of them, replace the Welcome page on 58, and change content on 8. The path to reproducibility is therefore contract work before any re-release rule: decide `language`, `coverImage`, `description`, and `noteCount` in the packet contract (I367, which now covers 85 books rather than one), decide which side of the Welcome page is authoritative for 58 books, and review the 8 content-drift books individually.
