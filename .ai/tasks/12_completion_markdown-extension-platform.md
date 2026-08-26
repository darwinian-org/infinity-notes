<!-- ABOUTME: Records implementation and verification evidence for the completed Markdown extension platform. -->
<!-- ABOUTME: Captures shipped contracts, test counts, security checks, corpus results, bundle impact, and explicit deviations. -->

# Task 12 Completion: Markdown Extension Platform

**Status:** Completed  
**Completed:** 2026-08-01  
**Implementation Plan:** `.ai/tasks/12_markdown-extension-platform-implementation-plan.md`  
**Target Architecture:** `.ai/analyses/08_markdown-extension-target-architecture.md`

## Delivered

- Added publishable `@infinity-notes/markdown` root and `./render` entry points.
- Added code-owned `document`, `preview`, and `chat` profiles.
- Added GFM, KaTeX, legacy currency policy, wiki targets/aliases, semantic source
  quotes, stable heading ids, visible-text projection, facts, and diagnostics.
- Migrated React rendering to `react-markdown` with explicit application link,
  wiki-link, image, table, and URL adapters.
- Removed `marked`, the custom token switch, and legacy standalone math renderer.
- Made every product Markdown consumer select an explicit render mode.
- Migrated snippets, backlinks, graph edges, and search text to shared analysis.
- Made Worker rebuild analyze each note once and reuse a path-keyed analysis map.
- Added deterministic, non-blocking structural, link-resolution, and asset
  diagnostics to rebuild responses.
- Updated platform, package, scaffold, authoring, and project-skill contracts.

## TDD Evidence

Behavioral slices were introduced with observed RED failures before production
code. Representative expected failures included missing package/profile modules,
missing semantic parser/render modules, legacy tables disappearing, absent
`parseNoteWithAnalysis` and detailed resolution APIs, raw-Markdown search
behavior, missing Worker diagnostics, absent scaffold author documentation, and
concatenated GFM table visible text.

The final package suites contain:

| Package | Test count |
|---|---:|
| `@infinity-notes/markdown` | 31 |
| `@infinity-notes/note-processor` | 22 |
| `@infinity-notes/worker` | 47 |
| `@infinity-notes/frontend` | 96 |
| `create-infinity-notes` | 18 |
| Release payload safety | 1 |
| **Total** | **215** |

## Final Verification Commands

```bash
pnpm verify
rg "marked|helpers/markdown" packages
rg "rehype-raw|allowDangerousHtml|dangerouslySetInnerHTML" packages/markdown packages/frontend/src
rg -n -U '<NoteMarkdown[\s\S]{0,260}?mode="(document|preview|chat)"' packages/frontend/src --glob '*.tsx'
npm pack --dry-run --json # from packages/markdown
git diff --check
```

Expected and observed contract:

- all 215 tests pass;
- Markdown, note-processor, Worker, frontend, and CLI builds succeed;
- release file safety accepts all six workspace packages;
- no legacy parser import or dependency remains;
- no raw-HTML enabling option or Markdown `dangerouslySetInnerHTML` remains;
- all five product consumers declare the intended mode;
- the analysis bundle contains no React, rehype-katex, or rehype-slug import;
- the Markdown npm payload contains only manifest, README, and `dist` files;
- `git diff --check` reports no whitespace errors.

## Corpus Audit

A non-mutating audit ran the built `analyzeMarkdown` API over all Markdown under
the locally available `examples/` tree:

| Metric | Result |
|---|---:|
| Files parsed | 2,495 |
| Parse failures | 0 |
| Wiki links | 9,271 |
| Aliases | 317 |
| Images | 802 |
| Headings | 22,247 |
| Source quotes | 2,414 |

The corpus is local evidence rather than a CI fixture; compact automated tests
cover the ambiguous syntax and semantic boundaries.

## Bundle Comparison

| Asset | Before | After | Change |
|---|---:|---:|---:|
| Frontend JS, minified | 690.02 kB | 837.32 kB | +147.30 kB |
| Frontend JS, gzip | 208.41 kB | 254.23 kB | +45.82 kB |
| Frontend CSS, minified | 74.44 kB | 74.56 kB | +0.12 kB |
| Frontend CSS, gzip | 16.30 kB | 16.34 kB | +0.04 kB |

The JS increase is the expected cost of the Unified/ReactMarkdown/GFM/rehype
runtime. The existing single-chunk Vite warning remains; no new warning class
was introduced. Follow-up code splitting can be evaluated independently from
the correctness migration.

## Security Boundary

- Raw HTML is not interpreted and `rehype-raw` is absent.
- Ordinary URLs use react-markdown's safe transform.
- Executable schemes and HTML data URLs are rejected.
- Only allowlisted base64 image media types receive a data-URL exception.
- Local images route through the existing per-book asset endpoint.
- KaTeX retains `throwOnError: false`, `trust: false`, and strict warnings.

## Accepted Refinements and Deviations

- Wiki aliases shipped in the first release because corpus investigation found
  them in active notes. Fragments and embeds remain deferred.
- The user explicitly required execution on the current `main` working tree,
  with no worktree and no commit. This overrides the plan's isolation and
  checkpoint suggestions. Existing unrelated changes were preserved.
- Rebuild diagnostics are returned in the response and do not change the
  existing non-transactional derived-write model.
- No persisted diagnostics artifact or runtime plugin loading was added.
- No commit, push, branch, pull request, deployment, or destructive cleanup was
  performed.

## Known Baseline Warnings

- React Router v7 future-flag warnings in existing frontend tests.
- Vite's existing warning for a JavaScript chunk larger than 500 kB.

These warnings predated the migration. The bundle size changed as recorded
above, but the warning categories did not.
