# ABOUTME: Handoff for the 5-book batch build & deploy — current status + how to continue
# ABOUTME: Piketty, Americana, Measure What Matters, Market Design, Book of Elon

# Five-Book Batch — Handoff

**Date**: 2026-08-03
**Author**: Claude (handing off)
**Blocker**: **Monthly spend limit reached.** Every mapping/synthesis agent call now
fails with "You've hit your monthly spend limit". No workflow/agent work can run
until the limit is raised or resets (claude.ai/settings/usage). Deterministic
steps (extraction, render, audit, deploy of already-built content) still work.

**Companion docs**: [.ai/tasks/14_feature_book-batch_task_plan.md] (pipeline runbook),
[.ai/tasks/13_feature_infinity-machine-book_task_plan.md] (the original proven pipeline).

## Goal

Build and deploy 5 books to production (https://ohmybeliefs.com), each as a
nexus-quality infinity-notes edition (concept notes + argument threads, verbatim
quotes), via the generalized pipeline in `scripts/booklib/`.

Remy's decisions: deploy all 5 live; autonomous (no per-book approval stops);
keep-all threads; ship without covers. Accepted caveats: Market Design (textbook —
prose-only, no equations/figures, lighter threads); Book of Elon (Musk-quote
collection — concept-forward, lighter threads); Piketty (447k words, ~3× cost).

## Status (precise, on disk)

| book id | source notes | sections | rendered notes | live? | next action |
|---|---|---|---|---|---|
| measure-what-matters | 22 | concepts+threads | 62c/51t | ✅ **LIVE** | done |
| americana | 36 | **concepts only** | none | no | resume threads → assemble → deploy |
| the-book-of-elon | 16 | none | none | no | mapping (redo) → synth → assemble → deploy |
| market-design | 18 | none | none | no | mapping (redo) → synth → assemble → deploy |
| capital-and-ideology | 22 (440k words) | none | none | no | mapping → synth → assemble → deploy |

Already live from earlier: `the-infinity-machine` (Mallaby) + `measure-what-matters`.
Live catalog check: `curl -fsS https://infinity-notes-api.dev-726.workers.dev/api/books`.

## Durable tooling (use these — session scratchpad is gone for a new session)

- **`scripts/booklib/*.mjs`** — all take `<bookDir>` (absolute path to `examples/<id>`):
  `build-source.mjs`, `make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>`,
  `prepare-config.mjs`, `collect-sections.mjs <bookDir> --kind K --journal J`,
  `repair-quotes.mjs <bookDir> <concepts|threads>`, `finalize-sections.mjs <bookDir>`,
  `render-notes.mjs`, `run-audit.mjs`, `link-check.mjs`, `make-welcome.mjs`.
- **`scripts/booklib/wrangler-noremote`** — wrapper that strips the removed `--remote`
  flag so `publish-book.sh` works on wrangler 3.114 (pass as `WRANGLER_BIN`).
- **`scripts/booklib/workflows/wf-*.js`** — the generated workflow scripts (copies).
- Per book: `examples/<id>/book-build/chapters.json` already exists for all 5
  (the substantive-chapter map). `inventory.json`/`book-config.json`/`sections/`
  exist only where noted above.
- plib extraction (source of chapters): `/Users/pureicis/dev/plibrary/books/<plibSlug>/content/chapters`
  (slugs: `doerr-measure-what-matters`, `srinivasan-americana`, `jorgenson-book-of-elon`,
  `haeringer-market-design`, `piketty-capital-and-ideology`).

## Deploy targets (production)

bucket `carto-captures` · prefix `infinity-notes/books` · worker
`https://infinity-notes-api.dev-726.workers.dev` · public
`https://ohmybeliefs.com/books/<id>` · wrangler account dev@greekwaters.io.

```bash
cd examples/<id>
INFINITY_NOTES_BUCKET=carto-captures \
INFINITY_NOTES_R2_PREFIX=infinity-notes/books \
INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev \
WRANGLER_BIN=/Users/pureicis/dev/infinity-notes/scripts/booklib/wrangler-noremote \
bash ../../scripts/book-rewrite/publish-book.sh <id> --apply --bootstrap < /dev/null
```
Verify: `/api/books` includes `<id>`; `/api/books/<id>/previews` count == rendered
notes; `_search_index.json` in R2; `https://ohmybeliefs.com/books/<id>` → 200.

## Full per-book pipeline (once the limit clears)

1. `node scripts/booklib/build-source.mjs <bookDir>` — DONE for all 5 (skip).
2. `node scripts/booklib/make-workflow.mjs <bookDir> mapping /tmp/wf-map.js` → `Workflow({scriptPath})`.
3. Extract inventory from the mapping journal (snippet below) → `book-build/inventory.json`.
4. `node scripts/booklib/prepare-config.mjs <bookDir>` (expect "clean"; if DUPLICATE
   flags, re-run the mapping aggregator — see gotchas).
5. `make-workflow <bookDir> concepts /tmp/wf-c.js` → Workflow; `make-workflow <bookDir> threads /tmp/wf-t.js` → Workflow (can run both together, but pace to avoid limits).
6. `collect-sections <bookDir> --kind concepts --journal <conceptsJournal>`; same for threads.
7. `repair-quotes <bookDir> concepts`; `repair-quotes <bookDir> threads`.
8. `finalize-sections <bookDir>` (strips reserved chars + resolves all links).
9. `prepare-config <bookDir>` again; `render-notes <bookDir>`; `make-welcome <bookDir>`.
10. `run-audit <bookDir>` (expect 0 hard failures); `link-check <bookDir>` (expect 0 broken, 0 orphans). Also `ls examples/<id>/notes/{concepts,threads} | grep -E '[#%[\]|\\]'` must be empty.
11. Deploy (command above); verify.

### Resume the interrupted workflows (avoids re-paying for cached agents)

Transcript dirs persist under `~/.claude/projects/.../subagents/workflows/<runId>/`.
Re-run with the durable script copy + `resumeFromRunId`:

- **Americana threads** (partial — several groups failed on the limit):
  `Workflow({scriptPath: "scripts/booklib/workflows/wf-americana-threads.js", resumeFromRunId: "wf_1553f20f-3dc"})`
  then continue at step 6 for threads (concepts already collected).
- **Book of Elon mapping** (barely started): re-run fresh is fine —
  `Workflow({scriptPath: "scripts/booklib/workflows/wf-elon-mapping.js"})` (or resume `wf_b66a53f6-f0c`).
- **Market Design mapping** (0 done): re-run fresh —
  `Workflow({scriptPath: "scripts/booklib/workflows/wf-market-mapping.js"})` (or resume `wf_08bf0699-8b9`).
- **Piketty**: no mapping yet — `make-workflow <piketty> mapping ...` then run. HUGE
  (22 units, some 30k words); reader pairs are heavy — consider editing the generated
  script to 1 chapter/agent, and run its phases one at a time.

Done workflow runIds (for reference): measure map `wf_e7e651ad-3f1`, concepts
`wf_5dc4a52c-bbe`, threads `wf_066602c7-94e`; americana map `wf_304591db-9a7`,
concepts `wf_40bde204-327`.

### Extract inventory.json from a mapping journal

```bash
node -e '
const fs=require("fs");const lines=fs.readFileSync(process.argv[1],"utf8").trim().split("\n");
function dig(x){if(!x||typeof x!=="object")return null;if(Array.isArray(x.concept_inventory)&&Array.isArray(x.thread_skeleton))return x;for(const v of Object.values(x)){const r=dig(v);if(r)return r}return null}
let p=null;for(const l of lines){let o;try{o=JSON.parse(l)}catch{continue}const d=dig(o);if(d)p=d}
fs.writeFileSync(process.argv[2]+"/book-build/inventory.json",JSON.stringify(p,null,2)+"\n");
console.log("concepts",p.concept_inventory.length,"threads",p.thread_skeleton.length);
' <journal.jsonl> <bookDir>
```

## Gotchas / hardening (already baked into scripts/booklib)

- **Thread naming**: `make-workflow` aggregator prompt requires full Title-Case claim
  names (not slugs, never equal to a concept name). If `prepare-config` still shows
  DUPLICATE flags, regenerate the mapping workflow and resume just the aggregator.
- **Reserved chars**: note names must avoid `# [ ] | % \` (wiki-link regex excludes
  `#[]|`; `%`/`\` break R2 keys → 400). `prepare-config`, `finalize-sections`, and
  `render-notes` all strip them. `finalize-sections` is REQUIRED before render.
- **Aliased links** `[[Target|alias]]` are preserved (split on `|`, resolve Target only).
  Unresolvable links are dropped to plain text (guarantees 0 broken links).
- **Quotes** are verbatim-verified against source; `repair-quotes` fold-fixes
  curly/dash near-misses and drops any fabricated quote.
- **Deploy**: run through the `wrangler-noremote` wrapper and pipe `< /dev/null` so a
  wrangler error can't hang on an interactive prompt. First publish uses `--bootstrap`.
  (A background task was spawned to fix `--remote` in publish-book.sh permanently.)
- **Concurrency / limits**: ~4 concurrent heavy workflows contributed to hitting the
  limit. Pace to ~2 heavy workflows at a time; do Piketty's phases sequentially.

## Recommended order to finish

1. **Americana** — closest: resume threads → steps 6–11. 
2. **Book of Elon**, **Market Design** — mapping → full pipeline.
3. **Capital and Ideology (Piketty)** — last (largest); consider smaller fan-out.

Book content is NOT committed (repo policy: `examples/*` gitignored) — it lives
locally + in R2. The `scripts/booklib/` tooling and `.ai/` docs ARE committable.
