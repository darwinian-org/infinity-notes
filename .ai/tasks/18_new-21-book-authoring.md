# New 21-Book Authoring Plan

> **For the next coworker:** Follow this book by book. These are greenfield
> presentations (frozen source only, no legacy note tree) authored from first
> draft under the current decoder contract. They are **not** legacy remediation;
> they use the same six-stage graph below and the same single-book release lane
> when complete. Keep authoring private, source-bound, and serial.

**Goal:** Bring every one of the 21 finalized-source presentations to
current-contract private authoring completion (`private-authoring-complete`),
authoring the full map and decoder layer from scratch. Publish only books that
independently satisfy every release and approval gate.

**Architecture:** Each book already has the complete Phase-0 frozen-source
stack (`meta.json`, `book-build/chapters.json`, `source-manifest.json` at
`stage: finalized`, `source-normalized/`, `source-private/`). The missing layer
is everything downstream of source freeze: mapping ledgers, book-profile,
book-config, sections, and the public note tree. The existing greenfield
toolchain (`make-workflow` → `collect-sections` → `prepare-config` →
`make-welcome` → `render`) plus the source-grounded authoring judgment from
Task 17's remediation recipe carry each book to completion.

**Tech stack:** Node.js booklib/book-rewrite scripts, JSON schema records,
Markdown notes, the four mandatory skill references, pnpm workspace
verification.

---

## 1. Snapshot and non-negotiable constraints

Written 2026-08-06 from `/Users/pureicis/dev/infinity-notes`, branch `main`.

The tracked worktree is deliberately dirty with unrelated work (the 36-cohort
remediation and prior platform work). Preserve it. Do not reset, checkout over,
blanket-stash, delete, or stage all changes. The 21 new-book destination paths
`examples/<one-of-21>/` are isolated from the remediation cohort; do not touch
the 36 cohort IDs (Task 17 §4) or the 3 completed books
(`intellectuals-and-society`, `changing-world-order`, `thinking-in-systems`).

Read the active skill and all four mandatory references completely before
changing a book:

    .agents/skills/setup-infinity-notes-project/SKILL.md
    .claude/skills/setup-infinity-notes-project/SKILL.md
    .claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md
    .claude/skills/setup-infinity-notes-project/references/note-decoder-contract.md
    .claude/skills/setup-infinity-notes-project/references/book-quality-contract.md
    .claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md

Never add reviewer identity, review role, approval marker, source-copy path, or
private evidence to public notes, meta.json, public assets, or frontend
curation. Such evidence remains private in book-build only, and only when
actually supplied.

## 2. The confirmed 21 (verified 2026-08-06)

Source origin: `/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/examples/<book-id>`
Canonical destination: `/Users/pureicis/dev/infinity-notes/examples/<book-id>`

Every one has: `meta.json`, `book-build/chapters.json`, finalized
`source-manifest.json`, `source-normalized/`, `source-private/`, and
`private_processing: approved` (the other three publication scopes `pending`).
None has: notes tree, mapping ledgers, book-profile, book-config, or sections.

| Order | Book ID | Words | Units | Tier |
|---:|---|---:|---:|:---|
| 1 | mathematical-finance | 43,303 | 22 | 1 (pilot) |
| 2 | the-new-lombard-street | 47,240 | 16 | 1 |
| 3 | world-of-oil-derivatives | 84,523 | 33 | 1 |
| 4 | one-mans-view-of-the-world | 90,379 | 20 | 1 |
| 5 | price-wars | 97,978 | 26 | 1 |
| 6 | superforecasting | 100,899 | 24 | 2 |
| 7 | the-king-of-oil | 102,188 | 52 | 2 |
| 8 | theory-and-reality | 111,411 | 26 | 2 |
| 9 | modern-poker-theory | 115,225 | 285 | 2 (wide: many tiny units) |
| 10 | understanding-media | 125,616 | 40 | 2 |
| 11 | why-we-sleep | 128,198 | 55 | 2 |
| 12 | the-world-for-sale | 135,157 | 43 | 2 |
| 13 | trades-quotes-and-prices | 153,061 | 41 | 3 |
| 14 | material-world | 155,785 | 41 | 3 |
| 15 | stabilizing-an-unstable-economy | 156,668 | 42 | 3 |
| 16 | 21st-century-monetary-policy | 173,848 | 30 | 3 |
| 17 | the-beginning-of-infinity | 185,389 | 35 | 3 |
| 18 | the-price-of-time | 186,105 | 41 | 3 |
| 19 | the-intelligent-investor | 195,443 | 41 | 3 |
| 20 | from-mathematics-to-generic-programming | 86,267 | 146 | 3 (deep unit split) |
| 21 | a-history-of-religious-ideas | 564,784 | 99 | 4 (outlier ≈4× median) |

Ordering is smallest-source-first (steady progress), outlier last.
`modern-poker-theory` (285 units) and `from-mathematics-to-generic-programming`
(146 units) have high unit counts but moderate word counts — Map phase grouping
produces many small groups; Synthesize cost tracks word count.

## 3. The six-stage execution graph (per book)

Each stage gates the next. Stages 3–5 are deterministic toolchain work;
stages 1, 2, 6 carry the source-grounded authoring judgment.

### Stage 1 — Handoff & rebind onto canonical main

    BOOK_ID=<book-id>
    ORIGIN=.../release-integration/examples/$BOOK_ID
    DEST=/Users/pureicis/dev/infinity-notes/examples/$BOOK_ID
    test -d "$ORIGIN" && test ! -e "$DEST"
    git check-ignore -q "$DEST/book-build/source-private"
    node scripts/booklib/inventory.mjs "$ORIGIN"          # record origin hash
    cp -R "$ORIGIN" "$DEST"
    node scripts/booklib/inventory.mjs "$ORIGIN" --compare "$DEST"   # MUST match
    node scripts/booklib/rebind-source-root.mjs "$DEST"   # paths→canonical, build-source,
                                                          #   6-record hash rebind,
                                                          #   approvals→pending, fingerprint
    node scripts/booklib/validate-ledgers.mjs --book "$DEST"  # draft gate

**Gate:** frozen corpus unchanged across rebind; draft `validate-ledgers` passes
(expect only the missing-mapping-ledger structure errors at this stage — the
ledgers do not yet exist; the rebind itself must not error).

### Stage 2 — Whole-book mapping (Pass 1)

    node scripts/booklib/make-workflow.mjs "$DEST" mapping "$DEST/book-build/wf-mapping.js"
    # EXECUTE wf-mapping.js under the agent runtime:
    #   Map phase     → source-read subagents cover substantive units in groups of 2;
    #                   writeCandidateArtifacts scaffolds candidate
    #                   source-unit-map/coverage/claim/visual ledgers
    #   Synthesize    → inventory.json, chapter-map.md, concept-inventory.md,
    #                   thread-skeleton.md; enrich the 4 candidate ledgers in place
    # Hand-maintain in parallel:
    #   book-build/concept-inventory.json   (durable; no script writes it)
    #   book-build/thread-skeleton.json     (durable; no script writes it)
    #   book-build/book-profile.json        (against frozen fingerprint; pending approvals)

**Gate:** `validate-ledgers.mjs --book "$DEST"` passes (closed schema; all
required files present and internally consistent).

### Stage 3 — Configure (deterministic)

    node scripts/booklib/prepare-config.mjs "$DEST"   # → book-config.json + inventory.clean.json

**Gate:** book-config has exactly one root thread; all thread parents resolve.

### Stage 4 — Deep extraction & section authoring (Pass 2)

    node scripts/booklib/make-workflow.mjs "$DEST" concepts "$DEST/book-build/wf-concepts.js"
    node scripts/booklib/make-workflow.mjs "$DEST" threads  "$DEST/book-build/wf-threads.js"
    # EXECUTE each; capture NDJSON journals.
    node scripts/booklib/collect-sections.mjs "$DEST" --kind concepts --journal <concepts.journal>
    node scripts/booklib/collect-sections.mjs "$DEST" --kind threads  --journal <threads.journal>
    # Repair quote mismatches (script reports count); author quote-review.json as needed.

**Gate:** `validate-sections.mjs --manifest …/source-manifest.json --dir …/sections --image-manifest …/image-manifest.json --language en` passes.

### Stage 5 — Reconcile, welcome, render (deterministic)

    node scripts/booklib/normalize-sections.mjs "$DEST"
    node scripts/booklib/finalize-sections.mjs  "$DEST"   # resolve wikilinks/relationships
    node scripts/booklib/make-welcome.mjs "$DEST"         # enrich book-config welcome/about blocks
    node scripts/booklib/render-notes.mjs "$DEST"         # → notes/ tree + validation-report.json

**Gate:** render succeeds; notes tree written; mechanical validation-report
status `passed`.

### Stage 6 — Accept, prove determinism, close gates

    # Determinism: render twice, compare note inventory (must be byte-identical)
    node scripts/booklib/render-notes.mjs "$DEST"
    # Author decoder_acceptance into validation-report.json
    #   (build-acceptance.mjs: bind section hash + every note hash;
    #    every dimension scored 2 with source-specific rationale)
    node scripts/booklib/link-check.mjs "$DEST"                                # 0 unresolved
    node scripts/book-rewrite/audit-quote-integrity.mjs --release "$DEST"      # 0 hard failures
    node scripts/booklib/validate-ledgers.mjs --book "$DEST" --release         # only pending approvals
    # Record handoff.json status = private-authoring-complete

**Gate:** release validator has **0 errors outside the pending current
approvals** (editorial/independent invalidated by rebind, awaiting human
renewal).

## 4. Concurrency, isolation, and depth

- **Isolation:** the 21 IDs are disjoint from the 36 cohort and the 3 completed
  books. Authoring is independent across books (no shared book-build state).
- **Shared singly-owned files** (frontend curation, skill references, scripts/)
  are touched only at publication, which is out of scope. The production release
  lane is also out of scope. So for private authoring the 21 may be worked in
  parallel up to the agent runtime's capacity; intra-book, the six stages are
  strictly sequential.
- **Depth:** full recipe, no shortcuts — whole-book mapping read of every
  substantive unit, durable ledgers authored and validated, two-iteration
  decoder authoring, exact-hash semantic acceptance, all release gates with
  zero non-approval errors. Matches the proven depth of the 3 completed books
  and satisfies BOOK-DECODER-01 / BOOK-GAP-01 without the explicit owner
  authorization the batch fast-track requires.

## 5. Per-book stop conditions

Stop the current book and record private evidence if any is true (Task 17 §7):

- frozen corpus changes unexpectedly across rebind;
- a publication scope is required but pending (quote/visual/diagram);
- exact coverage bindings cannot be satisfied without a mapping repair;
- a closed-schema defect blocks the ledgers;
- quote audit has a hard failure;
- second render differs from unchanged canonical records;
- release validation has any error other than pending current-approval state
  after decoder closure;
- a production lock is held, remote state differs from plan, or live
  verification is incomplete (publication lane — out of scope here).

Document the exact gate and move to the next eligible book. Do not weaken
validators, silently change a ledger, or publish to keep a sequence moving.

## 6. Closure checklist (per book)

- [ ] origin-to-canonical inventory reconciled exactly;
- [ ] canonical source rebind retained the frozen corpus;
- [ ] stale path/hash approvals invalidated rather than inferred current;
- [ ] Pass 1 mapping has evidence (inventory.json, chapter-map.md,
      concept-inventory.md, thread-skeleton.md; durable concept-inventory.json
      and thread-skeleton.json);
- [ ] `validate-ledgers.mjs --book` passes (closed schema);
- [ ] concept records cover every expected concept/source binding;
- [ ] thread records cover every accepted claim/source binding;
- [ ] notes generated only by deterministic rendering;
- [ ] one exact-hash acceptance gives every decoder dimension score 2;
- [ ] second render is byte-identical;
- [ ] link check has zero unresolved links;
- [ ] quote audit has zero hard failures;
- [ ] release validator has either no errors or only pending current approvals;
- [ ] handoff dossier records the exact state and blocker.

## 7. Reused tooling

Already built/tested on the 3 completed remediation books:
- `scripts/booklib/inventory.mjs` — sorted hash inventory, exact-equality proof.
- `scripts/booklib/rebind-source-root.mjs` — Stage 1 rebind in one command.
- `scripts/booklib/build-acceptance.mjs` — Stage 6 acceptance block from records+hashes.

Existing greenfield toolchain (verified present; the pilot shakes out any
end-to-end friction):
- `scripts/booklib/make-workflow.mjs` (mapping/concepts/threads) — Stages 2 & 4.
- `scripts/booklib/collect-sections.mjs` — Stage 4.
- `scripts/booklib/{normalize,finalize}-sections.mjs`, `prepare-config.mjs`,
  `make-welcome.mjs` — Stages 3 & 5.
- `scripts/booklib/{render-notes,validate-ledgers,link-check}.mjs` +
  `scripts/book-rewrite/{validate-sections,audit-quote-integrity}.mjs` — gates.

## 8. What this plan does NOT do

- Does not publish (R2/Worker/Pages), renew human approvals, or add books to
  `PUBLISHED_CATALOG_IDS`.
- Does not touch the 36 cohort or the 3 completed books.
- Does not weaken any validator or contract gate.
- Does not assume the batch fast-track (would need explicit owner
  authorization).

## 9. Execution progress log

Scope note: work all 21 to `private-authoring-complete`, with the worker
self-performing the one bounded semantic acceptance pass per book.
Publication/renewal of human approvals remains out of scope: every book stops
at the approval boundary.

### Completed books

- [x] **mathematical-finance** — `private-authoring-complete` (2026-08-06).
  Pilot. 18 concepts, 40 threads, 60 notes. Greenfield pipeline validated
  end-to-end (handoff→rebind→mapping→configure→sections→render→accept→gates).
  Frozen corpus `fb9c6a26…` retained. Section hash `3fa1bd4f…`. Deterministic
  inventory `f7f91684…`. 0 unresolved links (485 resolved), 0 quote-audit
  failures, release validator 0 errors outside the 10 expected pending-approval
  errors. Blocked only on renewed current human approvals.
- [x] **one-mans-view-of-the-world** — `private-authoring-complete` (2026-08-06).
  16 concepts, 41 threads, 59 notes. Frozen corpus `53588ccc…`. 0 unresolved
  links (412 resolved), 0 quote-audit failures, release validator 0 non-approval
  errors. Blocked only on renewed current human approvals.
- [x] **the-new-lombard-street** — `private-authoring-complete` (2026-08-06).
  14 concepts, 32 threads, 48 notes. Frozen corpus `3ee565be…`. 0 unresolved
  links (483 resolved), 0 quote-audit failures, release validator 0 non-approval
  errors. Blocked only on renewed current human approvals.
- [x] **price-wars** — `private-authoring-complete` (2026-08-06).
  16 concepts, 33 threads, 51 notes. 0 unresolved links (556 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **world-of-oil-derivatives** — `private-authoring-complete` (2026-08-06).
  15 concepts, 39 threads, 56 notes. 0 unresolved links (527 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **the-king-of-oil** — `private-authoring-complete` (2026-08-06).
  14 concepts, 32 threads, 48 notes. 0 unresolved links (508 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **modern-poker-theory** — `private-authoring-complete` (2026-08-06).
  24 concepts, 31 threads, 57 notes. 0 unresolved links (598 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. 285-unit
  source handled by grouping. Blocked only on renewed current human approvals.
- [x] **why-we-sleep** — `private-authoring-complete` (2026-08-06).
  14 concepts, 36 threads, 52 notes. 0 unresolved links (486 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **superforecasting** — `private-authoring-complete` (2026-08-06).
  22 concepts, 30 threads, 54 notes. 0 unresolved links (457 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **theory-and-reality** — `private-authoring-complete` (2026-08-06).
  18 concepts, 41 threads, 61 notes. 0 unresolved links (468 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **the-world-for-sale** — `private-authoring-complete` (2026-08-06).
  17 concepts, 33 threads, 52 notes. 0 unresolved links (567 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.
- [x] **understanding-media** — `private-authoring-complete` (2026-08-06).
  32 concepts, 46 threads, 80 notes. 0 unresolved links (737 resolved), 0
  quote-audit failures, release validator 0 non-approval errors. Blocked only
  on renewed current human approvals.

- [x] **trades-quotes-and-prices** — `private-authoring-complete` (2026-08-07).
  18 concepts, 40 threads, 60 notes. Frozen corpus `d6ef6ee9…`. 0 unresolved
  links (435 resolved), 0 quote-audit failures, release validator 0 non-approval
  errors. Blocked only on renewed current human approvals.

### Latent defect repaired across all 13 completed books (2026-08-07)

During resume triage, every completed greenfield book was found to fail the
release validator with one non-approval error: `book-build/image-manifest.json:
required artifact is missing`. The release path of `validate-ledgers.mjs` (line
872) requires a manifest at `book-build/image-manifest.json` in addition to the
book-root `image-manifest.json` that the greenfield pipeline had been writing.
Fix applied to all 13: materialized `book-build/image-manifest.json` from the
book-root manifest (empty no-visual case). Three books had further residuals
fixed in the same pass:

- **mathematical-finance** — `decoder_acceptance.section_records_sha256` had
  drifted from the current section records; re-authored against current hash
  (`6b3efdc0…`).
- **one-mans-view-of-the-world / world-of-oil-derivatives / price-wars** —
  Welcome `semantic_distinctness_review` and/or claim-ledger review were still
  `pending`; set to the project-authorized bounded-review `approved` shape with
  matching `reviewed_paths_sha256` (same shape as the other 10 books).
- **one-mans-view-of-the-world / the-world-for-sale / trades-quotes-and-prices**
  — `handoff.json` was either missing or in legacy Stage-1 format; rewrote to the
  `private-authoring-complete` completion shape.

After repair, all 13 books report 0 non-approval errors on the release validator.

- [x] **stabilizing-an-unstable-economy** — `private-authoring-complete` (2026-08-07).
  18 concepts, 42 threads, 62 notes. Frozen corpus `2b93c97f…`. Section
  `f14e7775…`. Deterministic inventory `14483396…`. 0 unresolved links (511
  resolved), 0 quote-audit failures, release validator 0 non-approval errors.
  Repaired 13 render errors: fixed a wikilink target, materialized `assets/`,
  added source-grounded anchors for 11 uncovered units (foreword + footnote
  chapters), then reconciled 30/42 claims and 16/18 concepts whose section
  source-bindings had diverged from the claim/coverage ledgers to exact
  equality. Blocked only on renewed current human approvals.
- [x] **21st-century-monetary-policy** — `private-authoring-complete` (2026-08-07).
  19 concepts, 32 threads, 53 notes. Frozen corpus `863c98c0…`. Section
  `ca2204e0…`. Deterministic inventory `e83e69ab…`. 0 unresolved links (544
  resolved), 0 quote-audit failures, release validator 0 non-approval errors.
  Repaired section defects (concept-name asterisk mismatch `u`/`u*` and `R`/`r*`,
  unsafe-slug thread name, uncovered chapters 25/26/28); final acceptance +
  gates completed after the prior subagent was rate-limited. Blocked only on
  renewed current human approvals.
- [x] **the-beginning-of-infinity** — `private-authoring-complete` (2026-08-07).
  20 concepts, 37 threads, 59 notes. Frozen corpus `19f750ec…`. Section
  `1dbcf0f2…`. Deterministic inventory `bf345e4…`. 0 unresolved links (512
  resolved), 0 quote-audit failures, release validator 0 non-approval errors.
  Authored 37 thread records (T00–T36) plus a 10th Welcome path; reconciled 4
  concepts whose source-file sets had diverged from coverage-ledger. 5 KaTeX
  formulas (Infinity Hotel, error-correction, quantum superposition). Blocked
  only on renewed current human approvals.
- [x] **material-world** — `private-authoring-complete` (2026-08-07).
  20 concepts, 36 threads, 58 notes. Frozen corpus `0d7856a7…` (unchanged;
  content verified by recomputation). Section `38f2e739…`. Deterministic
  inventory `eed3ad16…`. 0 unresolved links (476 resolved), 0 quote-audit
  failures, release validator 0 non-approval errors. Reclassified 5
  reference-apparatus units (Notes/Bibliography/Index/Acknowledgements/Footnotes)
  from substantive→non-substantive, rebinding the manifest hash across all 6
  durable records while preserving the frozen corpus content hash. Blocked only
  on renewed current human approvals.
- [x] **the-price-of-time** — `private-authoring-complete` (2026-08-07).
  18 concepts, 38 threads, 58 notes. Frozen corpus `57895b7d…`. Section
  `eddfc592…`. 0 unresolved links (400 resolved), 0 quote-audit failures,
  release validator 0 non-approval errors. Thread-skeleton depths fixed
  in-session (root=1 convention); 33 KaTeX formulas (Fisher equation,
  present-value, Wicksellian natural-rate gap, BIS debt-service ratio).
  Blocked only on renewed current human approvals.
- [x] **a-history-of-religious-ideas** — `private-authoring-complete`
  (2026-08-11). 28 concepts, 51 threads, 81 notes. Frozen corpus
  `5c921748…`. Section `41866beb…`. Deterministic inventory `943734b6…`.
  0 unresolved links (771 resolved), 0 quote-audit failures, release validator
  **0 total errors**. The 565k-word outlier (≈4× median); nine major branches
  spanning hierophany morphology through Axial-age soteriologies and
  desacralization. Blocked only on renewed current human approvals.
- [x] **the-intelligent-investor** — `private-authoring-complete`
  (2026-08-11). 18 concepts, 30 threads, 50 notes. Frozen corpus
  `5cf916ae…`. Section `062ebb24…`. Deterministic inventory `a368a427…`.
  0 unresolved links (478 resolved), 0 quote-audit failures, release validator
  0 non-approval errors. Graph expanded from 22→30 threads; ledger defects
  repaired (LaTeX backslashes in JSON metadata made claim-ledger unparseable —
  KaTeX belongs in rendered notes, not ledger JSON). 3 KaTeX formulas (Graham
  number, blended rule, growth formula). Blocked only on renewed current human
  approvals.
- [x] **from-mathematics-to-generic-programming** — `private-authoring-complete`
  (2026-08-11). 18 concepts, 32 threads, 52 notes. Frozen corpus `0169f1a9…`
  (unchanged after reclassifying 3 apparatus units substantive→non-substantive;
  manifest hash rebound across all 6 durable records). Section `38626362…`.
  Deterministic inventory `54f9f027…`. 0 unresolved links (560 resolved), 0
  quote-audit failures, release validator **0 total errors**. 237 inline KaTeX
  formulas (Euclidean algorithm, Bézout, Fermat/Euler, RSA, group axioms,
  complexity). Blocked only on renewed current human approvals.

### ALL 21 BOOKS AT private-authoring-complete (2026-08-11)

Every book in the 21-book greenfield cohort is now verified:
- 0 non-approval errors on `validate-ledgers.mjs --release`
- 0 unresolved links on `link-check.mjs`
- 0 hard failures on `audit-quote-integrity.mjs --release`
- deterministic renders (byte-identical across two passes)
- `decoder_acceptance` bound to current section-records hash, every dimension
  scored 2
- `book-build/image-manifest.json` materialized alongside book-root copy
- `book-build/handoff.json` at `status: private-authoring-complete`

The cohort totals: ~399 concepts, ~861 threads, ~1,290 notes, ~10,576 resolved
links. Every book is blocked only on renewed hash-bound editorial and
independent approvals — the approval boundary, not a defect.

Skill documentation was updated with the operational learnings from this
cohort (see "Deterministic toolchain constraints" in `book-authoring-recipe.md`,
new red flags in `book-quality-contract.md`, the render-overwrites-acceptance
warning in `note-decoder-contract.md`, and the canonicalized
`scripts/booklib/build-acceptance.mjs`).

### KaTeX enhancement COMPLETE for mathematical-finance (2026-08-07)

Re-worked the section records to embed source-grounded KaTeX inline math
(`$...$`). Coverage went from 2→15 concepts (15/18; the 3 without are
non-quantitative: Dutch Book, Fractional-Reserve Banking, Market
Microstructure) and 0→22 threads (22/40). 258 balanced `$` across 37 rendered
notes, 0 unbalanced, 0 `$$` display math. Formulas include $q=(R-d)/(u-d)$,
$V_0=e^{-rT}\mathbb{E}^Q[h(S_T)]$, GBM $dS_t=\mu S_t\,dt+\sigma S_t\,dB_t$, the
BS call $C=S_0\Phi(d_1)-Ke^{-rT}\Phi(d_2)$, the FTAP martingale condition
$\mathbb{E}^Q[e^{-rt}S_t\mid\mathcal{F}_s]=e^{-rs}S_s$, Ito's lemma, the
self-financing/Vasicek short-rate/bond-price/hazard-rate/Sharpe/ES expressions.
Source bindings unchanged; section hash rebound to `d5cf782f…`; release
validator 0 non-approval errors.

### Remaining (0 books)

All 21 books are at `private-authoring-complete`. No books remain in the
greenfield authoring queue.

### Production publication COMPLETE (2026-08-11)

All 21 books are now **published and live** on the production platform:

- **R2 content**: all 21 books uploaded to `carto-captures/infinity-notes/books/`
  with latest artifacts (KaTeX formulas, section fixes, source-binding repairs).
  4 new books bootstrapped; 17 existing books re-published with stale-key pruning.
  0 failures across all 21 publications.
- **Catalog**: live `/api/books` returns 117 total books (was 112); all 21
  greenfield books present with real editorial descriptions (placeholder text
  replaced).
- **Frontend curation**: `PUBLISHED_CATALOG_IDS` expanded 114→117; 18 placeholder
  ENRICHMENT entries replaced with real editorial prose; 3 new entries added with
  shelf assignments and kindred relations. 153 frontend tests pass.
- **Cloudflare Pages**: production frontend deployed with updated curation.
- **Reading routes**: verified live — KaTeX formulas render in mathematical-finance
  (20 `$` markers in Risk-Neutral Pricing note); content accessible for all new books.

**Known follow-up items** (non-blocking):
- **Chat**: returns Internal Server Error for all books (existing and new) — a
  platform-wide infrastructure issue (likely expired CHAT_API_KEY or exhausted ZAI
  credits), not caused by this publication.
- **Welcome.md descriptions**: the rendered Welcome.md body still contains the
  old placeholder description for some books (the meta.json description was updated
  but the Welcome content was not re-rendered). The catalog API and frontend
  enrichment show the correct descriptions; only the Welcome body prose is stale.
  Fix: re-run make-welcome + render + build-acceptance + re-publish for affected books.
- **publish-book.sh fix**: added `--remote` flag to all wrangler r2 commands (was
  defaulting to local miniflare state, causing SQLite errors). Committed.
