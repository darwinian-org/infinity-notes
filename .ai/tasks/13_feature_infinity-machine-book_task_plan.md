# ABOUTME: Implementation plan for building and deploying "The Infinity Machine" book
# ABOUTME: Covers epub extraction, source bridge, agent synthesis, render, validate, deploy

# The Infinity Machine — Book Build & Deploy Plan

**Date**: 2026-08-02
**Author**: Claude + Remy
**Status**: Complete — deployed to production 2026-08-02
**References**:
[.ai/analyses/01_book-to-infinity-notes-recipe.md,
.ai/analyses/04_epub-to-notes-quality-architecture.md,
.ai/knowledges/03_deployment_book_operations.md,
examples/nexus/ (gold standard),
examples/age-of-thinking/book-build/ (most recent pipeline),
scripts/book-rewrite/publish-book.sh,
scripts/book-rewrite/validate-notes.mjs,
scripts/book-rewrite/audit-quote-integrity.mjs]

## Goal

Add Sebastian Mallaby's *The Infinity Machine: Demis Hassabis, DeepMind, and the
Quest for Superintelligence* (2026, Penguin) to `examples/the-infinity-machine/`
as a nexus-quality infinity-notes book, then deploy it to the live site.

Decisions (Remy, 2026-08-02): build into `examples/` **then deploy live**;
**multi-agent workflow** synthesis; **proceed on the current (dirty) tree** on
`main`. `pnpm verify` passes on the current tree.

## Source facts (extracted)

- EPUB extracted via `plibrary` (`~/dev/plibrary`) → `books/mallaby-infinity-machine/content/`.
- 35 document items; **22 substantive**: Introduction ("The Sweetness"),
  Chapters 1–20, Epilogue ("Turing's Champion"). ~146k body words.
- Chapter titles: 1 Destiny · 2 "Deep Philosophical Questions" · 3 The Jedi ·
  4 The Gang of Three · 5 Founding DeepMind · 6 Atari · 7 Thiel Trouble ·
  8 Get Google · 9 Intuition · 10 Out of Eden · 11 P0 Plus Plus ·
  12 The Agent and the Transformer · 13 On Language and Nature · 14 Project Mario ·
  15 Fermat for Biology · 16 The Power and the Glory · 17 RaceGPT ·
  18 "We're Cooked" · 19 Step by Step · 20 Comeback, and Beyond.
- No Part groupings — continuous narrative biography.
- Back matter: Acknowledgments, **Notes (21k words of endnotes — citation source)**,
  Index, About the Author. Front matter: cover, copyright, dedication, epigraph.
- Only 2 images (title-page art, publisher logo) — effectively text-only; no
  figure-placement work. Cover art must be sourced separately for `assets/cover.jpg`.

## Nature-of-book note (drives Phase 3)

This is narrative/biographical, not analytical like Capital or Nexus. Expect:
- **Concepts** = a mix of technical ideas (Reinforcement Learning, Transformer,
  AGI, AlphaGo/AlphaFold, self-play, search+deep-nets), people, and orgs.
- **Threads** = Mallaby's argumentative throughlines (e.g. the learning-from-
  first-principles thesis, the safety-vs-speed tension, the Google acquisition
  bargain, the race dynamics with OpenAI). The thread skeleton is the key
  judgment call and is exactly what the Phase-3 checkpoint reviews.

## Pipeline (phases)

Target identity: id `the-infinity-machine`, author Sebastian Mallaby,
description "Demis Hassabis, DeepMind, and the quest for superintelligence."

- **P0 — Extract** ✅ done (plibrary ingest).
- **P1 — Source bridge** (deterministic, me): map the 22 substantive chapters →
  `examples/the-infinity-machine/notes/source/NN-slug.md` with frontmatter
  (`title`, `snippet`, `source_chapter`, `chapter_index`) + `> Source:` line +
  cleaned body. Generate `book-build/source-manifest.json` (path, bytes, words,
  sha256, chapter_index, title, classification). Scaffold `meta.json`,
  `notes/{Welcome,About}.md` stubs, `notes/{concepts,threads}/`, `upload.sh`,
  `assets/`. Keep the Notes/endnotes as a reference artifact for quote-checking.
- **P2 — Mapping read** (workflow): agents over chapter groups → `book-build/chapter-map.md`
  (one paragraph per chapter). Batch to stay ≤ ~12 agents/workflow.
- **P3 — Inventory + skeleton** (workflow + me) → `book-build/concept-inventory.md`,
  `book-build/thread-skeleton.md`. **HARD STOP: Remy approves before any note is written.**
- **P4 — Synthesis** (workflow): per-chapter-group agents given the canonical
  name set + nexus example + rich schema → `book-build/sections/*.json`
  (each thread point carries verbatim `quote` + `source.quote_sha256`).
- **P5 — Render + navigation**: render sections → `notes/concepts/*.md` +
  `notes/threads/*.md` (adapt `age-of-thinking/book-build/render-authored-threads.mjs`);
  Welcome-writing agent → `Welcome.md` (themed reading paths) + `About.md`.
- **P6 — Validate**: `validate-sections.mjs`, `validate-notes.mjs`,
  `audit-quote-integrity.mjs`; fix broken links, orphans, quote mismatches until clean.
- **P7 — Deploy** (needs explicit target confirmation): `publish-book.sh the-infinity-machine --dry-run`
  → review inventory → `--apply --bootstrap` with confirmed
  `INFINITY_NOTES_{BUCKET,R2_PREFIX,WORKER_URL}` → rebuild → post-release verify
  per `.ai/knowledges/03_deployment_book_operations.md` (previews count, search
  index, public route, browser smoke). First-publish uses `--bootstrap`.

## Gates (mandatory)

1. **Phase-3 approval** — Remy signs off on concept inventory + thread skeleton
   before Phase 4. (Architecture mandate.)
2. **Production targets** — before `--apply`, confirm bucket, R2 prefix, worker
   URL, public site URL, and that this is a first publish (`--bootstrap`).

## Resolved design decisions (post-investigation)

- **Deployer is `scripts/book-rewrite/publish-book.sh`** (self-contained; the old
  `validate-sections`/`validate-notes` path is gone). Its walker **skips
  `notes/source/`**, so source files are local build/audit input, NOT deployed.
- **Architecture = sections→render** (approach B, matches capital/nexus):
  synthesis agents emit `book-build/sections/*.json` with per-quote
  `source: {file, quote, quote_sha256, section, chapter_index}`; a renderer I
  write (`book-build/render-notes.mjs`, validated against capital's
  sections+notes as a fixture) emits `notes/concepts/*.md` + `notes/threads/*.md`.
  Quotes live once (in JSON), so no md/json drift.
- **Quote rules for agents** (from `audit-quote-integrity.mjs`): quote must be a
  character-exact substring of the source file (footnote links `[n](..)` are
  tolerated); each blockquote ends with exactly one final `— <attribution>`
  paragraph; attribution is `Chapter N: Title, on <desc>` with **no colon in
  `<desc>`**; never put sha256/"source file"/provenance words inside a quote;
  prefer quotes >10 words ending on a full sentence.
- **`chapter_index` = reader-facing** (Intro 0, Ch1–20 = 1–20, Epilogue 21);
  filenames `notes/source/NN-slug.md`. Nothing cross-references it numerically;
  `source.file` string match against `source-manifest.json` is what matters.
- **`notes/source/` frozen at P1**: manifest sha256 + all agent quotes derive
  from those exact bytes. No post-P1 normalization of source files.
- **Assets**: `publish-book.sh` refuses an `assets/` dir without a
  `book-build/image-manifest.json` classifying every file `publishable` + sha256.
  Either ship a `cover.jpg` with a manifest, or omit `assets/` and `coverImage`.
- **Endnotes** (`31-notes.md`, 21k words) stay in plibrary as a citation
  reference; not added to `notes/source/`.

## Risks / open items

- **Copyright** (noted for the record): notes embed verbatim quotes from a 2026
  commercial title on a public site. Existing examples set precedent; Remy's call.
- **Cover asset**: needs a `cover.jpg` for `assets/`; the epub's title-page art is
  low-value. Decide source at P5.
- **Workflow sizing**: session guideline is medium (<15 agents/workflow); run
  phases as separate workflow calls, batching chapters.
- **Dirty tree**: book work on `main` atop an in-flight math/markdown refactor;
  book files are additive under `examples/` so entanglement risk is low.

## Outcome

Deployed to production and verified live at
`https://ohmybeliefs.com/books/the-infinity-machine` (15th book in the catalog).

- 116 notes (58 concepts + 56 threads + Welcome + About); rebuild `noteCount: 116`.
- ~460 quotes, all verbatim (4 apostrophe near-misses auto-repaired, 1 fabricated
  quote dropped); 0 broken links, 0 orphans, 0 hard quote-audit failures.
- 39 non-blocking style warnings (mid-sentence / 10-word quotes) left for an
  optional polish pass; `publish-book.sh` does not gate on them.
- Deploy targets: bucket `carto-captures`, prefix `infinity-notes/books`, worker
  `infinity-notes-api.dev-726.workers.dev`. Chat reports `ready`.
- Tooling note: wrangler 3.114 removed the `--remote` flag (now default), so
  `publish-book.sh` was run through a wrapper that strips `--remote`. The shared
  script should be updated to drop `--remote` for wrangler 4.x compatibility.
- Book content is not committed (repo policy: `examples/*` gitignored); it lives
  locally and in R2, like every other book.
