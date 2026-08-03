# ABOUTME: Runbook for batch-building & deploying 5 books to production (resumable)
# ABOUTME: Piketty, Americana, Measure What Matters, Market Design, Book of Elon

# Five-Book Batch — Build & Deploy Runbook

**Date**: 2026-08-02
**Status**: In progress
**References**: [.ai/tasks/13_feature_infinity-machine-book_task_plan.md (proven pipeline), scripts/book-rewrite/publish-book.sh]

## Books (all extracted via plibrary → books/<plibSlug>/content/chapters)

| book id | title | plib slug | words | notes |
|---|---|---|---|---|
| measure-what-matters | Measure What Matters (Doerr) | doerr-measure-what-matters | 57k | ✅ source built; mapping running |
| americana | Americana (Srinivasan) | srinivasan-americana | 175k | ✅ source built (36) |
| the-book-of-elon | The Book of Elon (Jorgenson) | jorgenson-book-of-elon | 65k | ✅ source built (16); concept-forward, light threads |
| market-design | Market Design (Haeringer) | haeringer-market-design | 145k | ✅ source built (18); textbook, no math/figures, light threads |
| capital-and-ideology | Capital and Ideology (Piketty) | piketty-capital-and-ideology | 447k | ⏳ needs chapters.json (17 ch + Intro/Concl, titles in 33-_contents-in-detail_, some split files) |

## Generalized tooling — booklib

Location: `/private/tmp/claude-501/-Users-pureicis-dev-infinity-notes/d121c048-b562-42aa-8483-4dd325670df8/scratchpad/booklib/`
All scripts take `<bookDir>` (absolute, e.g. `.../examples/americana`).

- `build-source.mjs <bookDir>` — reads `book-build/chapters.json` → notes/source + source-manifest.json
- `make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>` — emits a self-contained workflow .js (groups embedded)
- `prepare-config.mjs <bookDir>` — inventory.json → book-config.json + inventory.clean.json (canonical safe names)
- `collect-sections.mjs <bookDir> --kind <concepts|threads> --journal <journal.jsonl>` → sections/<kind>.json
- `repair-quotes.mjs <bookDir> <concepts|threads>` — fold-fix curly/dash near-misses; drop unverifiable
- `render-notes.mjs <bookDir>` — sections → notes/concepts + notes/threads
- `run-audit.mjs <bookDir> [--release]` — quote-integrity over pruned concepts+threads view
- `link-check.mjs <bookDir>` — broken links + orphans from Welcome
- `make-welcome.mjs <bookDir>` — Welcome (themed reading paths) + About from skeleton

## Per-book sequence

1. Write `meta.json` + `book-build/chapters.json`; scaffold notes dirs + Welcome/About stubs.
2. `build-source.mjs` → freeze source.
3. `make-workflow mapping` → run Workflow(scriptPath) → chapter-map + concept-inventory + thread-skeleton + extract structured inventory to `book-build/inventory.json` (from the aggregator's journal result line).
4. `prepare-config.mjs`.
5. `make-workflow concepts` → Workflow → `collect-sections --kind concepts` → `repair-quotes concepts`.
6. `make-workflow threads` → Workflow → `collect-sections --kind threads` → `repair-quotes threads`.
7. `finalize-sections.mjs <bookDir>` — strips wiki-reserved chars (`# [ ] | % \`) from note names and resolves every `[[link]]` (exact→case-insensitive→possessive/plural), dropping unresolvable links to plain text. REQUIRED before render (guarantees 0 broken links). Then `prepare-config` again so inventory.clean names match, `render-notes`, `run-audit` (0 hard failures), `make-welcome`, `link-check` (0 broken, 0 orphans).
8. Deploy: `publish-book.sh <bookId> --apply --bootstrap` with the wrapper, **piping `< /dev/null`** so a wrangler error can't block on an interactive prompt; verify catalog/previews/search-index/public route.

### Hardening learned during the batch

- The mapping aggregator sometimes emitted slug/single-word thread names that collided with concepts. Fixed in `make-workflow.mjs` (aggregator prompt now requires full Title-Case claim names, never equal to a concept name). If a book still shows DUPLICATE flags from prepare-config, re-run its mapping aggregator via resume.
- Note names must avoid `# [ ] | % \` (wiki-link regex excludes `#[]|`; `%`/`\` break R2 keys). `prepare-config`, `finalize-sections`, and `render` safeFile all strip them. Verify `ls notes/{concepts,threads} | grep -E '[#%[\]|\\]'` is empty before deploy.
- Aliased links `[[Target|alias]]` must be preserved (split on `|`, resolve Target only).

Extract inventory.json from a mapping journal (aggregator result line):
`node -e '...find line with concept_inventory+thread_skeleton, write book-build/inventory.json...'` (see task 13 for the exact snippet).

## Deploy (production)

- Targets: bucket `carto-captures`, prefix `infinity-notes/books`, worker `https://infinity-notes-api.dev-726.workers.dev`, public `https://ohmybeliefs.com/books/<bookId>`. wrangler account dev@greekwaters.io.
- **wrangler 3.114 removed `--remote`** — run publish-book.sh via the wrapper that strips it:
  `WRANGLER_BIN=/private/tmp/.../scratchpad/wrangler-noremote` (strips --remote, execs node_modules/.bin/wrangler). First publish uses `--bootstrap`.
- Env: `INFINITY_NOTES_BUCKET=carto-captures INFINITY_NOTES_R2_PREFIX=infinity-notes/books INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev`.
- Verify: `/api/books` includes id; `/api/books/<id>/previews` count; `_search_index.json` in R2; `ohmybeliefs.com/books/<id>` → 200.

## Decisions (Remy)

- Deploy all 5 to production ("through to full completion"). Autonomous; no per-book Phase-3 checkpoints. Keep-all threads (as with Infinity Machine). Ship without covers.
- Caveats accepted: Market Design (textbook, prose-only, no equations/figures, lighter threads); Book of Elon (aphorism collection, concept-forward, lighter threads); Piketty (447k, ~3x cost).
- Book content not committed (examples/* gitignored); local + R2 only.
