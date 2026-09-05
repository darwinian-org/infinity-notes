<!-- ABOUTME: Index of the Archify diagram set that documents the Walgit-backed publishing architecture (program I350). -->
<!-- ABOUTME: Each entry pairs a typed JSON source with its delivered, self-contained HTML; regenerate with the archify commands below. -->

# Walgit architecture diagrams

**Start here:** `cl0350_walgit_architecture_master.html` is one self-contained page that inlines all seven diagrams with a table of contents. Rebuild it after any re-delivery with `node build-master.mjs` from this directory.

Seven Archify diagrams, authored from the program docs (`13_walgit_migration_program_target_architecture.md`, `14_walgit_migration_gaps_remediation_strategy.md`, `cl0347_*`, `cl0352_*`, `cl0360_*`) and the deployed configuration as of 2026-09-05. Each `.json` is the typed source of truth; each `.html` is the delivered artifact (dark/light theme, pan/zoom, search, guided views, PNG/SVG export built in). Open the HTML in a browser.

| # | Diagram | Type | What it answers |
| --- | --- | --- | --- |
| 1 | `cl0350_walgit_system_map.architecture` | architecture | What the components are, which network each lives in, and the three paths: contributor write, owner publish, reader. |
| 2 | `cl0350_walgit_trust_boundaries.architecture` | architecture | Who holds which credential, where a bearer is swapped for the hop credential, and which keys reach the bucket. |
| 3 | `cl0350_walgit_contributor_push.sequence` | sequence | Exactly what happens on a `git push` through the edge, including the spooled body and the denied path for a foreign repo. |
| 4 | `cl0350_walgit_runner_release.sequence` | sequence | The release runner's call chain: custody re-fetch, lock, upload, activate, Pages marker, live matrix, closure. |
| 5 | `cl0350_walgit_publication_workflow.workflow` | workflow | The owner runbook from packet to live with its human gate and the three fail-closed exits. |
| 6 | `cl0350_walgit_content_dataflow.dataflow` | dataflow | Where bytes live at each step, from packet to `walgit/` to release layer to pointer to Worker to Pages, plus the preservation tier. |
| 7 | `cl0350_walgit_release_lifecycle.lifecycle` | lifecycle | A release's states: the six-record rail, the held-lock incident and resume, abort, and post-activation rollback. |

## Delivery status (2026-09-05)

Every source validates at showcase quality (all artifact checks, zero composition errors) and every HTML was delivered from its current source. Browser evidence from `visual-check` at 1440×900, 1600×1000, 1920×1080, and 2048×1320:

| Diagram | First-screen containment |
| --- | --- |
| system map, trust boundaries, contributor push, runner release, content dataflow | contained at every checked viewport |
| publication workflow | scrolls vertically (five lanes; removing a lane saved a third of the overflow and would drop the contributor lane, so the lanes were kept) |
| release lifecycle | scrolls vertically (three fixed bands; a card-less test still overflowed, so the cards were kept) |

Perceptual review is a human judgment and is not claimed here; the `*.visual-check.*.png` screenshots are the evidence to review.

## Regenerate

Archify lives at `~/dev/archify/archify` (skill v2.17). From that directory:

```bash
node bin/archify.mjs validate <type> <source.json> --quality showcase --json
node bin/archify.mjs deliver  <type> <source.json> <output.html> --quality showcase --json
node bin/archify.mjs visual-check <output.html> --json
```

A showcase pass reports all artifact checks with zero composition errors. Delivery freezes the exact source bytes and records SHA-256 for source and artifact.

## Authoring notes learned here

- The `finite_svg` artifact check rejects any SVG text containing the literal words `NaN`, `undefined`, or `Infinity`. The product name therefore cannot appear capitalized inside a diagram; use `ohmybeliefs.com` or the lowercase prefix `infinity-notes/`.
- Architecture boundaries wrap by position: every component inside a region's bounding box reads as a member, so lay out members in one column or row before adding the boundary.
- Lifecycle event columns `0..2` sit under main columns `2..4`, and the non-main, non-terminal lanes share one band, so at most one such state per column.
- Dataflow stage pitch is fixed; a wide `viewBox` only shrinks the projected text. Use the validator's `labelAt` suggestions verbatim.

## Facts the diagrams encode (2026-09-05)

146 books served; 86 packets under `books/`; 60 preservation records under `preserved/`; 48 release layers behind one pointer, the 47 pre-runner layers carrying `release/pre-chain` records; Worker version `25b72560`; Pages deployment `f19a70d4`; the edge holds one contributor mapping at a time.
