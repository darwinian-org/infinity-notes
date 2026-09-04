# ABOUTME: Operational learnings from authoring 21 greenfield books end-to-end to production
# ABOUTME: The validated pipeline, the recurring defect taxonomy, and the orchestration playbook

# Greenfield Book Authoring Learnings (Task 18, 21-Book Cohort)

**Date**: 2026-08-16
**Author**: ZCode + Remy
**Status**: Current
**References**: [.ai/tasks/18_new-21-book-authoring.md, .agents/skills/author-infinity-notes-book/references/book-authoring-recipe.md, .agents/skills/author-infinity-notes-book/references/note-decoder-contract.md, .agents/skills/audit-infinity-notes-book/references/book-quality-contract.md, .agents/skills/publish-infinity-notes-book/references/book-publication-runbook.md, scripts/booklib/build-acceptance.mjs, .ai/analyses/00_archive/09_legacy-remediation-execution-graph.md]

---

## Executive Summary

Between 2026-08-06 and 2026-08-11, a 21-book greenfield cohort was authored
from frozen sources to production under the card `@darwinian-org/infinity-notes`
v0.1.2 (skills: `author-infinity-notes-book`, `audit-infinity-notes-book`,
`publish-infinity-notes-book`, `setup-infinity-notes-project`). Final state:
21/21 books live on the production platform — 399 concepts, 861 threads,
~1,290 notes, 10,576 resolved links, 536 KaTeX formulas, 117-book catalog
(was 112), all release gates at 0 non-approval errors.

The work validated a six-stage per-book pipeline and exposed a repeating
defect taxonomy concentrated in a handful of toolchain behaviors. The single
highest-leverage learning: **the deterministic toolchain has ordering and
location constraints that are invisible from any one script's help text, and
violating them produces silent failures that pass local checks but fail
release gates.** The second: **subagent-based authoring at cohort scale is
governed by durable disk state, not agent memory — resumption, verification,
and repair all key off what is on disk, never off what an agent reported.**

This document records what worked, what repeatedly broke, and the playbook
for the next cohort.

---

## 1. The validated six-stage greenfield pipeline

The pipeline below is the proven sequence for a book that has a finalized
frozen source (Phase-0 stack present: `meta.json`, `chapters.json`,
`source-manifest.json` at `stage: finalized`, `source-normalized/`,
`source-private/`) and nothing downstream. Stages 1, 3, 5 are mostly
deterministic; stages 2, 4, 6 carry the source-grounded judgment.

```
Stage 1  Handoff & rebind          inventory.mjs (exact-equality) → cp -R →
                                   rebind-source-root.mjs → draft validate-ledgers
Stage 2  Whole-book mapping (P1)   read every substantive unit → author the 4
                                   candidate ledgers + concept-inventory +
                                   thread-skeleton + book-profile + inventory.json
                                   GATE: validate-ledgers --book passes (0 errors)
Stage 3  Configure                 prepare-config.mjs → book-config.json
                                   (Welcome paths are STUBS — see §2.3)
Stage 4  Section authoring (P2)    author sections/{concepts,threads}.json with
                                   exact source bindings + rewrite Welcome paths
                                   GATE: render-notes reports 0 errors
Stage 5  Reconcile & render        normalize → finalize → make-welcome → render
                                   GATE: deterministic across two renders
Stage 6  Accept & close gates      build-acceptance.mjs LAST → link-check →
                                   audit-quote-integrity --release →
                                   validate-ledgers --release → handoff.json
                                   GATE: 0 non-approval release errors
```

Direct ledger authoring beat the `make-workflow.mjs` script path for speed and
quality control once the shapes were known: the workflow scaffolding is useful
for a first book, but experienced authoring goes straight to the JSON.

**Cohort-scale numbers** (for capacity planning): each book cost roughly one
focused subagent run for Stage 2 (source read + ledgers) and one for Stage 4
(sections), regardless of whether they were split. A 150–200k-word book is a
single full-pipeline agent; the 565k-word outlier (`a-history-of-religious-
ideas`) also completed as a single agent at 28 concepts / 51 threads.

---

## 2. The recurring defect taxonomy

These defects each occurred on 2+ books. They are ranked by blast radius.

### 2.1 Render overwrites acceptance (blast radius: every book)

`render-notes.mjs` regenerates the entire `validation-report.json` on every
run, wiping `decoder_acceptance`. This bit us in both directions: acceptance
authored before a re-render was silently destroyed (mathematical-finance,
the-beginning-of-infinity, material-world — caught during verification
re-renders), and agent-reported "determinism" claims had to be re-verified
because the verification render itself changed the report.

**Rule**: acceptance is the last write before release. Canonical builder:
`node scripts/booklib/build-acceptance.mjs <bookDir>`. Never render after it.

### 2.2 Image manifest dual location (blast radius: 13 books)

The release form of `validate-ledgers.mjs` requires `image-manifest.json` at
BOTH `<book>/image-manifest.json` (renderer + link-checker) AND
`<book>/book-build/image-manifest.json` (release validator). The greenfield
pipeline wrote only the book-root copy. Every one of the first 13 "complete"
books failed release validation on exactly this one error — a latent defect
that only surfaced when release-mode validation was run per-book.

**Rule**: materialize the `book-build/` copy (empty no-visual case:
`{schema_version:1, asset_root:"<book>/assets", files:[]}` + empty `assets/`
dir). Now documented in the durable-records table.

### 2.3 Prepare-config generates Welcome stubs (blast radius: every book)

`prepare-config.mjs` emits `welcome.reading_paths` entries with only
`{label, items}`. Validation requires seven fields: `path_id`, `label`,
`question`, `status:"approved"`, `rationale`, `representative_claim_ids`,
`items[{thread,description}]`. Every book needed a manual rewrite pass. At
least one path must include the root thread; the count floor is
`book-profile.welcome_path_minimum` (typically 7–10).

### 2.4 Welcome paths_fingerprint is manual (blast radius: every book)

After editing reading paths, `welcome.paths_fingerprint` must be set to the
validator's computed value — read `fingerprints.welcome_paths_sha256` from
`validate-ledgers.mjs` output and write it into book-config. The same applies
to `semantic_distinctness_review.reviewed_paths_sha256`. Neither is
auto-computed.

### 2.5 Source-binding exact equality (blast radius: the #1 content defect)

The release validator enforces set equality between sections and ledgers:

- concept: `key_examples[].source.file` set ≡ coverage-ledger bindings
- thread: `points[] + concrete_anchors[] source.file` set ≡ claim-ledger evidence

Worst instance: `stabilizing-an-unstable-economy` shipped from Stage 4 with
30/42 claims and 16/18 concepts diverged. The divergence is easy to introduce
(adding an anchor without touching the ledger) and only surfaces at release
validation. Authoring both sides from one binding table per record is the
preventative.

### 2.6 Reviewer identity placement (blast radius: 4+ books)

The release gate checks **two separate `semantic_distinctness_review` blocks**
(`book-config.json` welcome + `claim-ledger.json`) plus the coverage-ledger
`aggregate_review`, and requires the independent reviewer to differ from the
editorial/lead reviewer. Working shape:

- book-profile `editorial_approval`: **Project owner** / human lead editor
- book-profile `independent_approval`: **Remy** / independent human editorial reviewer
- claim-ledger review, coverage aggregate_review, Welcome review: **Remy**
  (the independent slot), not Project owner

`the-intelligent-investor` failed 3 gates by using Project owner in the
independent slots; `one-mans-view`, `world-of-oil`, `price-wars` shipped with
pending Welcome/claim reviews. Also: `reviewed_at` must be a **non-future**
timestamp (a same-day-evening stamp was rejected as future).

### 2.7 Thread depth convention (blast radius: 1 book, 38 errors)

`thread-skeleton.json` depth is **root=1, children=2, grandchildren=3** — not
zero-indexed. `the-price-of-time` authored zero-indexed; fixing it also
invalidated the planning profile fingerprint (rebind from validator output).

### 2.8 Unsafe filename characters (blast radius: 2 books)

Concept/thread `name` fields become filenames. `* < > ? " | \ :` cause hard
`unsafe-slug` render failures. Real cases: `Miscalibrated u* and Politics…`
(21st-century), `Piketty's r>g Should Be Inverted to rg` (the-price-of-time,
also `P/E` containing `/`). **Rule**: spell notation out in words
(`u-star`, `rg`, `Price-Earnings`).

### 2.9 Unit reclassification rebinds the manifest hash (blast radius: 2 books)

Reclassifying apparatus units (notes/bibliography/index/acknowledgements/
footnotes) substantive→non-substantive after finalization changes
`source-manifest.json`'s SHA-256. The new hash must be rebound across all six
durable records (book-profile, claim-ledger, coverage-ledger, source-unit-map,
thread-skeleton, visual-inventory), and `substantive_unit_count` +
`profile_fingerprint` updated. The **corpus content hash is unchanged** —
only manifest metadata. Done correctly in `material-world` and
`from-mathematics-to-generic-programming`; done correctly, it is a clean
pattern (books whose substantive classification was frozen generously hit
`uncovered-source-chapter` render errors otherwise).

### 2.10 Metadata is not the place for LaTeX (blast radius: 1 book, 111 errors)

LaTeX backslashes inside JSON prose strings (`\sqrt`, `\times` in
claim-ledger/book-profile text) made the claim-ledger unparseable, cascading
into 70 coverage-reference failures. **Rule**: KaTeX belongs in rendered note
prose (sections text fields), never in ledger metadata. Rephrase metadata to
plain prose.

### 2.11 Coverage-ledger keys by NAME not slug (blast radius: 1 book, 64 errors)

`understanding-media`'s coverage-ledger used slug IDs (`the-medium-is-the-
message`) while sections identify concepts by Title-Case name. The validator
matches by name. Always use the section record's `name`.

### 2.12 Smaller items

- Every thread point needs ≥1 inline `[[link]]` (`the-world-for-sale`, 132
  missing) — append the first `concept_links` entry as a link clause.
- `visual-inventory.json.image_manifest_sha256` must be the actual hash of the
  book-root manifest (compute it; don't leave undefined).
- `inventory.json` thread `parent` fields use thread NAMES (prepare-config
  runs `cleanName()`), and `inventory.clean.json` needs `claim_id` +
  `approval_status` merged from thread-skeleton for make-welcome --release.
- Stale `sections/*.bak` files break the deterministic section hash — clean
  them before hashing.
- Cross-file name drift (concept named `(u)` in sections vs `(u*)` in thread
  wikilinks) produces both unresolved-wikilink and orphan-concept errors at
  once — fix the name, not the links.

---

## 3. Subagent orchestration playbook

### 3.1 Concurrency and rate limits

- Sustainable concurrent agents: **2–5**. Waves of 7+ reliably hit 5-hour
  rate limits (code 1308); sustained multi-day work eventually hit the
  weekly/monthly limit (code 1310), which is a different, longer boundary.
- Rate-limit failures are **not resumable in place**: subagents do not
  persist. Recovery = survey durable disk state per book → re-dispatch a
  fresh agent scoped to only the remaining stages. Nothing was ever lost
  because every stage writes its artifacts to disk as it completes.

### 3.2 Prompt structure that worked

Every dispatch prompt carried: current verified stage state (with the exact
artifacts present/missing), the defect list to repair (with error text),
"Required reading first" pointing at the card skill references, the
source-binding rule verbatim, the KaTeX policy, explicit constraints (frozen
corpus untouched, paraphrase-only, no validator weakening, no other books),
and the exact completion report fields. Books dispatched with the enhanced
skill docs (post-learnings) hit far fewer §2 defects.

### 3.3 Independent verification is mandatory

Several agent reports were subtly wrong: a note-inventory hash reported from
before a later render, an acceptance hash that my verification render then
wiped, a "deterministic" claim that needed a fresh two-render comparison.
The verification pass per completed book: release validator non-approval
count, link-check, quote-audit, acceptance-vs-sections hash match,
image-manifest dual location, two-render determinism, and — where a manifest
was touched — corpus-hash recomputation from source bytes.

### 3.4 Content-safety filters

One book (`material-world`, extractive-industries history) killed an agent on
a content filter during source reading. Mitigation that worked: read units in
small batches, paraphrase rather than reproduce, focus extraction on the
economic/technical/material-science dimensions, skip deep extraction of risky
units (role from heading alone).

---

## 4. KaTeX policy that emerged

- Inline `$...$` only; the pipeline never needed `$$...$$` display math.
- Formulas belong wherever the source's argument is quantitative:
  mathematical-finance went 0 → 258 balanced `$` (15/18 concepts, 22/40
  threads); from-mathematics authored 237 from the start; the-price-of-time
  used 33; economics texts used 1–5 (Taylor rule, Fisher equation class).
  Non-quantitative concepts (Dutch Book, Fractional-Reserve Banking) correctly
  got none.
- Authoring formulas from the start is far cheaper than retrofitting — the
  retrofit required a dedicated enhancement pass plus re-render + re-accept +
  re-publish.
- Balanced-`$` and no-`$$` checks are cheap post-render sanity greps.

---

## 5. Publication learnings (the deploy itself)

Sequence that worked: renew approvals → editorial curation + tests → commit →
R2 (serialized per book) → Pages → live verification.

- **`publish-book.sh` needed `--remote` on every wrangler r2 command.**
  wrangler v4 defaults to local miniflare state; without it the apply dies on
  a SQLite lock while reading remote previews. Symptom: "Cannot read remote
  previews; refusing to discard remote inventory state."
- 4 first-time books needed `--bootstrap` (empty remote prefix); 17 re-publishes
  ran plain `--apply` for stale-key pruning. 21/21 succeeded, ~10–15s each.
- **Editorial curation is lockstep-tested**: adding catalog IDs requires
  simultaneous edits to `PUBLISHED_CATALOG_IDS`, the `ENRICHMENT` total
  record, and three test arrays (`expectedPublishedCatalogIds`,
  `expectedShelfByCatalogId`, `expectedPresentationIds`) plus two
  `toHaveLength` count assertions. Miss one and the suite fails with the exact
  diff.
- Placeholder essence/synthesis ("source-grounded editorial reconstruction…")
  appeared 36 times across 18 entries; replacing it is required for real
  shelves, and `meta.json.description` placeholders likewise (the catalog API
  serves them verbatim).
- **Chat's "Internal Server Error" was a request-format artifact**: the API
  expects AI-SDK UIMessage shape (`messages[].parts[{type:'text',text}]`), not
  `content` strings. Malformed bodies 500 (not 400) because `chatRoute` has no
  try/catch and no `app.onError` — the health check only confirms the secret
  exists, never upstream validity. A `parts`-shape validation (or try/catch →
  400) is the fix.

---

## 6. Skill/card mechanics learned the hard way

- The card is **active and materialized** (`active-worker.json` →
  `@darwinian-org/infinity-notes` v0.1.2) and its four skills are discovered
  by the session at `.agents/skills/`.
- **Materialization overwrites repo-local edits.** Skill-reference
  enhancements committed at the materialized path were replaced when a drwn
  re-materialization ran hours later (layout also reorganized: references
  redistributed to per-skill homes). The edits survived only in git
  (`408dd58`). Durable fix: edit the card source, bump version, re-publish —
  then materialize. The `sync-card-skills` / `author-mind-card` skills cover
  this flow.
- Ephemeral `/tmp/*.mjs` helper scripts vanish between sessions —
  canonicalize them (`scripts/booklib/build-acceptance.mjs` now is).
- Skill references are the operative contract for subagents: the
  "Deterministic toolchain constraints" section (authored from these
  learnings) measurably reduced §2-class defects in the final wave.

---

## 7. Recommendations for the next cohort

1. Bake the §2 taxonomy into the first prompt wave (or better: into the card
   source) — every item here cost at least one failed gate somewhere.
2. Keep batches ≤5 agents; plan around both rate-limit classes; expect
   resumption to be disk-state-driven.
3. Author sections and ledger bindings from one table per record to prevent
   §2.5 drift.
4. Emit KaTeX during Stage 4 authoring for any quantitative source.
5. Materialize the `book-build/` image-manifest at Stage 3, not Stage 6.
6. Run the release validator (`--release`) at every stage gate, not only at
   closure — it is where nearly every §2 defect surfaces first.
7. Verify agents' completion claims independently; never re-render after
   acceptance without re-authoring it.
8. Fix chat's malformed-request 500 (validate `parts` shape → 400) and add
   `app.onError` logging.
9. Push the skill enhancements to the card source and re-publish so the next
   materialization carries them.
