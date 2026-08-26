# ABOUTME: Strategy for upgrading pre-decoder-contract books without discarding sound editorial work.
# ABOUTME: Defines canonical-main handoff, bounded decoder remediation, and isolated rolling publication.

# Legacy Book Decoder Remediation and Rolling Publication Strategy

**Date:** 2026-08-06

**Status:** Implementation in progress; publication pilot is decoder-complete and awaiting renewed hash-bound approvals

**Scope:** The completed books from the 2026-08-05 intake, including the two
presentations that finished after the original count of 34

**Operating branch:** `main`

**Current merge baseline:** `266a430afa4567635493b0cbc1c5ebbf108ffd28`

## Execution record — 2026-08-06

- Workstream A is complete: the committed and active Infinity Notes skill now
  define legacy handoff, decoder remediation, current-contract release
  validation, and serialized one-book rolling publication.
- Workstream B is complete and test-backed: the planner and publisher bind the
  canonical image manifest, distinguish additions from replacements, reject
  inventory drift before upload, keep release secrets out of process arguments,
  and use a private, hash-closed production lock.
- The live `bayesians-versus-frequentists` pilot has been copied into its
  canonical ignored workspace on `main`, source-rebound without corpus drift,
  and remediated through canonical decoder records. Its 15 concepts and 31
  threads render deterministically, resolve all links, and have exact
  hash-bound decoder acceptance.
- `superagency` and `total-freedom` have also completed canonical handoff and
  private decoder remediation without corpus drift. Their deterministic
  decoder inventories, exact acceptance records, link checks, and quote audits
  pass; both are paused only for renewed current hash-bound approval evidence.
- `physics-of-wall-street` has likewise completed canonical handoff and
  private decoder remediation: 21 concepts and 41 threads were rendered from
  canonical records, with deterministic output, exact acceptance, resolved
  links, and no quote-audit hard failure. It is paused only for renewed current
  hash-bound approval evidence.
- A production-catalog reconciliation found `thinking-in-bets` already live
  from a legacy direct publication outside the original 36-book scope. At the
  user's explicit direction, its private workspace has been copied
  byte-for-byte to the canonical `main` location and recorded as
  `legacy-live-unverified`. Its source rebind is blocked honestly: the legacy
  workspace predates the required `chapters.json` staged-intake artifact, so a
  reviewed source-preserving migration is required before decoder remediation.
- The pilot remains `legacy-live-unverified` externally until its two current
  hash-bound approval records are renewed. The release validator has no other
  failing category. Do not create, approve, or apply a remote plan before that
  renewal; do not withdraw the existing presentation absent a material defect.

## Executive decision

Do not rebuild the completed books from zero, and do not publish their current
concept and thread notes unchanged. Perform a source-bound decoder-remediation
pass that preserves every sound artifact and replaces only the layer that does
not satisfy the current decoder contract.

The existing Welcome pages, source freezes, coverage maps, claim graphs,
identifiers, links, and strong prose are assets. They remain unless a recorded
defect requires a change. The missing layer is canonical decoder realization:
complete `book-build/sections/*.json` records, source-specific explanatory
depth in every concept and thread, deterministic rendering, and exact
hash-bound semantic acceptance.

Publication will be rolling and isolated. Editorial remediation may proceed in
parallel across independent books, but only one book may cross the production
mutation boundary at a time. A book is published as soon as its own dossier,
curation, remote-aware plan, inactive release, parity, Pages deployment, and
live verification pass. No book waits for the rest of the batch, and no book
inherits another book's readiness.

## Why this is remediation rather than a redo

| Option | Benefit | Cost or risk | Decision |
|---|---|---|---|
| Rebuild every book from source | Maximum freedom to change everything | Repeats valid mapping and synthesis, risks identifier and link churn, and spends time re-solving settled decisions | Reject as the default |
| Publish current output, improve later | Fastest immediate release | Publishes known under-detailed decoders and fails the current release contract | Reject |
| Source-bound decoder remediation | Preserves sound work while repairing the deficient layer | Requires one focused deep-authoring pass per book | Adopt |

A full restart is permitted only when evidence shows that the frozen source,
coverage ledger, claim ledger, graph, or rights basis is materially invalid.
The existence of thin notes alone is not evidence that the entire map should be
discarded.

## Evidence baseline

### Local state

- The implementation branch has been merged into local `main` at `266a430`.
- The primary checkout contains substantial pre-existing tracked and untracked
  work. Preserve it. Do not reset, blanket-stash, or delete it as part of this
  program.
- Most book directories are deliberately ignored by Git under `examples/*`.
  A Git merge therefore does not transfer those private workspaces.
- The note-bearing books currently live under the secondary
  `release-integration` worktree, not under the primary `main` checkout.
- Before the secondary worktree can be retired, every private book workspace
  must receive a hash-verified handoff to its canonical location used with the
  code on `main`.

### Editorial and release state

The original count of 34 is now 36 because two additional presentations
completed in the background. All 36 have public-note trees. Inventory inspection
shows that all 36 currently have:

- zero canonical JSON records under `book-build/sections/`; and
- no `validation-report.json.decoder_acceptance` bound to the rendered notes.

The current release validator was run against three representative books:

- `bayesians-versus-frequentists`;
- `physics-of-wall-street`; and
- `total-freedom`.

Each failed with the same blocking diagnostic:

```text
decoder sections are required for release (book-build/sections)
```

This establishes that an old validation report marked `passed` is not current
release evidence. It does not establish that all prior editorial work is bad.

### Production state

The production `/api/books` endpoint exposed 62 catalog entries when observed
on 2026-08-06. Within this 36-book remediation set:

- `bayesians-versus-frequentists` is live and therefore has the highest
  remediation priority;
- the other 35 books are local-only; and
- none may be described as current-contract release-ready until its own exact
  release validator passes.

The original cohort boundary did not include the separately live
`thinking-in-bets`. Its discovery is a catalog-reconciliation exception
authorized for immediate handoff; it is recorded in its canonical private
`book-build/handoff.json` as `legacy-live-unverified` and must not be counted
as current-contract release-ready.

Do not automatically withdraw an already-live legacy book solely because the
contract evolved. Keep it internally classified as
`legacy-live-unverified`, remediate it first, and take emergency public action
only if review finds a material source-integrity, rights, privacy, safety, or
seriously misleading-content defect.

## Initial 36-book inventory

Counts below describe the existing public Markdown trees. They are baselines,
not proof of decoder quality.

| Request | Book ID | Exposure | Concepts | Threads | Notes |
|---:|---|---|---:|---:|---:|
| 1 | `superagency` | local only | 15 | 34 | 51 |
| 2 | `constitution-of-knowledge` | local only | 16 | 41 | 59 |
| 4 | `physics-of-wall-street` | local only | 21 | 41 | 64 |
| 5 | `secrets-of-sand-hill-road` | local only | 16 | 36 | 54 |
| 6 | `fault-lines` | local only | 15 | 34 | 51 |
| 7 | `strategy-a-history` | local only | 15 | 41 | 58 |
| 8 | `how-to-solve-it` | local only | 15 | 32 | 49 |
| 9 | `philosophy-of-science` | local only | 24 | 37 | 63 |
| 10 | `the-contrarian` | local only | 24 | 44 | 70 |
| 11 | `the-art-of-war` | local only | 16 | 31 | 49 |
| 12 | `algorithms-to-live-by` | local only | 13 | 41 | 56 |
| 13 | `structures` | local only | 28 | 45 | 75 |
| 14 | `efficiently-inefficient` | local only | 22 | 38 | 62 |
| 15 | `the-price-of-tomorrow` | local only | 13 | 41 | 56 |
| 16 | `who-gets-what-and-why` | local only | 16 | 32 | 50 |
| 17 | `the-man-who-solved-the-market` | local only | 27 | 43 | 72 |
| 18 | `intellectuals-and-society` | local only | 14 | 31 | 47 |
| 19 | `changing-world-order` | local only | 12 | 33 | 47 |
| 20 | `thinking-in-systems` | local only | 14 | 31 | 47 |
| 21 | `range` | local only | 24 | 43 | 69 |
| 22 | `complexity` | local only | 13 | 33 | 48 |
| 23 | `analysing-and-interpreting-the-yield-curve` | local only | 33 | 44 | 79 |
| 24 | `devil-take-the-hindmost` | local only | 15 | 33 | 50 |
| 25 | `the-art-of-thinking-clearly` | local only | 24 | 46 | 72 |
| 27 | `working-backwards` | local only | 14 | 31 | 47 |
| 28 | `bayesians-versus-frequentists` | live | 15 | 31 | 48 |
| 29 | `big-debt-crises` | local only | 28 | 42 | 72 |
| 30 | `the-soros-lectures` | local only | 22 | 34 | 58 |
| 31 | `on-task` | local only | 15 | 31 | 48 |
| 36 | `finite-and-infinite-games` | local only | 14 | 31 | 47 |
| 37 | `trillion-dollar-triage` | local only | 17 | 33 | 52 |
| 38 | `on-war` | local only | 18 | 41 | 61 |
| 39 | `the-end-of-the-free-market` | local only | 25 | 43 | 70 |
| 40 | `total-freedom` | local only | 26 | 40 | 68 |
| 41 | `mastery` | local only | 16 | 33 | 51 |
| 42 | `the-future-of-money` | local only | 28 | 41 | 71 |

## Operating principles

1. **One presentation, one canonical workspace.** Never author the same book
   concurrently in two directories.
2. **One book, one dossier.** Status belongs to the book's exact hashes and
   cannot be inherited from a batch label.
3. **Preserve before replacing.** Keep sound claims, concepts, IDs, evidence,
   links, Welcome prose, and curation unless a recorded defect requires change.
4. **Canonical records before Markdown.** Repair `book-build/sections/*.json`,
   then regenerate. Never hand-edit generated concepts or threads.
5. **Two editorial iterations maximum.** Draft the complete decoder set once;
   perform one score-bound repair of 0/1 dimensions. Defer non-material polish.
6. **Mechanical safety remains unbounded.** Source, rights, privacy, hash,
   link, determinism, parity, and release failures must still be corrected.
7. **Parallelize authoring, serialize publication.** Independent books may be
   remediated concurrently. R2 activation, Pages deployment, and live closure
   happen for one book at a time.
8. **A strong Welcome is preserved, not used as an exemption.** Its linked
   decoders must fulfill the promises it makes.
9. **No public review identities.** Names and approval roles remain in private
   `book-build/` evidence and are excluded from all public Markdown, metadata,
   and assets.
10. **No branch-era assumptions.** All scripts and frontend changes execute
    from `main`; ignored private workspaces require explicit provenance rather
    than an assumed Git merge.

## Canonical status vocabulary

Status must be derived from current artifacts, not manually asserted because a
directory exists or a prior deployment succeeded.

| State | Meaning | Minimum evidence | Next transition |
|---|---|---|---|
| `legacy-local-unverified` | Notes exist locally but predate the decoder contract | Baseline inventory only | Verify handoff and triage |
| `legacy-live-unverified` | Notes are publicly reachable but lack current-contract release evidence | Baseline plus live observation | Prioritized handoff and triage |
| `handoff-verified` | Canonical workspace on `main` is complete and byte-accounted | Source/destination inventories, hashes, path-binding disposition | Run current ledger triage |
| `remediation-blocked` | A source, authorization, mapping, rights, or material graph defect prevents decoder work or release | Exact contract ID and failing artifact hash | Return to affected boundary |
| `decoder-remediation` | Canonical sections and explanatory notes are being repaired | Current non-release ledger validation | Complete render and acceptance |
| `private-authoring-complete` | Source, mapping, decoders, render, privacy, rights decisions, and curation readiness pass | Current private dossier | Prepare committed curation |
| `release-eligible` | Exact `validate-ledgers --release`, repository tests, build, and curation commit pass | Current hashes and exact `main` commit | Prepare remote-aware plan |
| `plan-approved` | Persisted plan binds current remote state, local inventory, rollback, and frontend commit | Approved immutable plan | Apply to inactive prefix |
| `inactive-content-verified` | Inactive R2 layer exactly matches the plan | Exhaustive remote inventory parity | Activate and deploy Pages |
| `release-in-progress` | Pointer or Pages transition has begun but closure is incomplete | Mutation and recovery records | Complete live matrix or roll back |
| `published` | Content, curation, Pages, homepage, reading, search, mobile, backlinks, and book-specific chat pass | Complete release dossier | Close book and admit next release |

If a lightweight status report is implemented, it must derive these states
from canonical per-book artifacts. It must not become a second source of truth
or a new custom validator family.

## Workstream A: Update the Infinity Notes skill first

The skill update precedes book remediation so every subsequent execution uses
the same reality-based contract.

### A1. Add failing contract tests

Modify `scripts/book-skill-contract.test.mjs` before editing the skill. Add
tests that require the canonical references to state:

- legacy books are remediated without discarding sound work;
- legacy public output is `legacy-live-unverified`, not automatically current;
- ignored and untracked book workspaces do not move through Git merges;
- a private workspace handoff requires canonical-path and hash reconciliation;
- moving the normalized private source root invalidates its old path binding
  and requires the current staged intake/finalization boundary to be rerun;
- `validate-ledgers.mjs --release` must pass before any remote plan;
- rolling publication uses one book, one immutable target, one plan, one
  rollback boundary, and one live closure at a time;
- additions and replacements are both legitimate immutable-layer releases;
- no next book may cross the production boundary while the current release is
  incomplete or rolled back without verification; and
- an already-live legacy book is not automatically withdrawn unless a material
  integrity, rights, privacy, safety, or misleading-content defect is found.

Run the focused contract test and observe the intended failure:

```bash
pnpm test:book-skill
```

Expected result: the new assertions fail against the old publication guidance.

### A2. Update canonical and active skill references

Edit the committed canonical files:

- `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- `.claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md`

Mirror the same reference bytes into the active `.agents` skill. Do not erase
machine-local routing material in `.agents/skills/setup-infinity-notes-project/SKILL.md`.

The publication runbook should gain concise normative sections for:

1. legacy remediation readiness;
2. canonical private-workspace handoff onto `main`;
3. rolling single-book publication;
4. addition versus replacement release semantics;
5. production serialization and release locking;
6. already-live defect escalation; and
7. exact state names and closure language.

The quality contract should add blocking requirements for workspace provenance
and rolling-release isolation. The authoring recipe should connect its existing
remediation procedure to the new legacy readiness states.

### A3. Verify the skill change

```bash
pnpm test:book-skill
pnpm verify
```

Expected result: both commands pass, and the four mandatory references remain
byte-identical between the committed and active skill copies.

Do not spend time on another unconstrained prose-review cycle. The baseline
pressure tests already identified the concrete gaps; one post-edit forward test
is sufficient.

## Workstream B: Close publication-tooling blockers

No production remediation release should occur until these observed mismatches
are fixed with tests.

### B1. Unify image-manifest resolution

Current behavior diverges:

- `publish-book.sh` defaults to
  `<book>/book-build/image-manifest.json`;
- `release-wave.mjs` currently reads `<book>/image-manifest.json`.

Use the canonical `book-build/image-manifest.json` location in both tools, or
bind an explicit manifest path in the release manifest and require both tools
to consume that exact path. Add a failing asset-bearing test before changing
the implementation. Until this passes, asset-bearing releases are blocked.

### B2. Support immutable replacement releases

`release-wave.mjs` currently rejects any book ID already present in the active
catalog. The Worker already resolves a book from the newest active layer and
merges catalogs by ID, so the architecture can represent a replacement. The
planner must distinguish:

- `addition`: the ID is absent from the active catalog; and
- `replacement`: the ID is already active and the new layer intentionally
  overrides it.

Add tests proving that a declared replacement is accepted, remains bound to one
book, and produces a new immutable target. Reject accidental replacement when
the manifest did not declare it. This is required for the live Bayesian pilot.

### B3. Bind apply to the exact planned inventory

Before uploading any object, `publish-book.sh --apply` must compare the current
local meta, note, and approved-asset inventory with the persisted plan. Matching
only the book ID and target prefix is insufficient. Drift must fail before the
first remote write.

Add tests for:

- note-body drift after planning;
- metadata drift after planning;
- asset bytes or manifest drift after planning; and
- an exact unchanged plan proceeding normally.

### B4. Keep release secrets out of command arguments

Update the release-wave interface to read the release token from a protected
environment variable or equivalent non-logged mechanism. Do not place a token
literal in task documents, shell history, process arguments, logs, or release
manifests.

### B5. Establish a production release mutex

Use the active pointer plus a private release record as the serialization
boundary. Planning may occur while another book is being authored, but only one
plan may enter `apply`, `verify`, `activate`, Pages deployment, or live
verification at a time. A pointer change after planning invalidates the plan.

Avoid a broad orchestration framework. Extend the existing release-wave and
publisher tests only where the observed gaps require it.

### B6. Tooling verification

```bash
node --test scripts/book-rewrite/release-wave.test.mjs
node --test scripts/book-rewrite/publish-book.test.mjs
pnpm test:book-rewrite
pnpm verify
```

Expected result: the focused tests and full repository verification pass.

## Workstream C: Handoff private book workspaces onto `main`

This is a preservation operation, not an editorial rewrite.

### C1. Freeze the source worktree

Before copying a book:

1. Record its exact source worktree path.
2. Record the current source manifest and normalized corpus fingerprint.
3. Build a sorted inventory of every file, byte length, and SHA-256 under the
   presentation workspace.
4. Confirm the destination under the primary checkout is absent or explicitly
   empty.
5. Confirm `git check-ignore` protects the destination's private source and
   build artifacts.

Never use `git add -f` for a private book workspace. Never delete the source
copy during handoff.

### C2. Copy exactly one complete presentation

Copy one book directory at a time into:

```text
/Users/pureicis/dev/infinity-notes/examples/<book-id>
```

Include its notes, metadata, assets, source manifest, normalized/private source,
ledgers, configuration, reports, and release evidence. Exclude unrelated book
directories and transient caches not named by the book dossier.

Rebuild the sorted destination inventory and require exact source/destination
path-set, byte-length, and SHA-256 equality before treating the copy as
successful.

### C3. Rebind canonical absolute paths honestly

The source contract binds canonical absolute roots. Moving a workspace changes
that binding even when the bytes are identical. Do not silently search-and-
replace old worktree paths.

For each migrated book:

1. retain the old manifest and handoff inventory as provenance;
2. rerun the current staged intake and deterministic finalization against the
   new canonical root;
3. prove candidate and normalized corpus hashes remain identical;
4. invalidate and renew downstream approvals that bind the old path or source
   manifest hash; and
5. record any unexpected content difference as material and stop that book.

This rebind is required evidence, not a reason to redo sound intellectual
mapping when the frozen bytes remain identical.

### C4. Retention rule

Keep the original secondary-worktree copy until all 36 destination inventories
pass and each book has at least reached `handoff-verified`. Prefer keeping the
source copy through release closure. Do not remove the old worktree or branch as
part of an individual book's editorial pass.

## Workstream D: Triage each legacy book

Run triage independently after handoff. Assign the narrowest valid remediation
class.

| Class | Evidence | Required action |
|---|---|---|
| A — decoder-only | Current private ledger validation passes; source, mapping, graph, rights, and Welcome remain coherent; release fails only for sections/acceptance or direct decoder consequences | Build canonical sections, deepen decoders, regenerate, accept |
| B — mapping repair | Current validation finds schema drift, uncovered units, weak claims, bad hierarchy, missing formal/visual obligations, or Welcome-to-decoder mismatch | Repair the affected ledger and graph boundary, then remediate decoders |
| C — source or rights blocked | Candidate identity, authorization, source freeze, quotation rights, image rights, or path binding cannot be established | Stop at the affected gate; do not author or publish past it |

Triage commands begin with:

```bash
BOOK=/Users/pureicis/dev/infinity-notes/examples/<book-id>

node scripts/booklib/validate-ledgers.mjs --book "$BOOK"
node scripts/book-rewrite/audit-quote-integrity.mjs "$BOOK"
node scripts/booklib/link-check.mjs "$BOOK"
```

Do not use word count, thread count, or a legacy `status: passed` report to
assign Class A.

## Workstream E: Per-book decoder remediation

### E1. Baseline the existing public output

Record exact path and SHA-256 inventories for:

- `meta.json`;
- `notes/Welcome.md` and `notes/About.md`;
- every concept and thread;
- every approved asset; and
- the current live counterpart when the book is already public.

The baseline makes preservation and intentional change visible. It is not a
license to preserve a defective sentence.

### E2. Author canonical section records

Use the frozen source, current coverage ledger, claim ledger, concept inventory,
thread skeleton, and existing notes together. The source and ledgers decide
truth; legacy Markdown may contribute wording but cannot be the sole evidence.

For every concept, create one stable decoder record containing:

- `concept_id` and role;
- self-contained definition and operation;
- source-backed examples with explanations;
- positive and negative boundaries against close neighbors;
- material failure modes when applicable;
- the book argument that needs the concept;
- exact source-unit coverage and private evidence; and
- approved KaTeX or visual material when it carries meaning.

For every accepted claim, create one stable thread record containing:

- `claim_id`, role, question, and scoped claim;
- ordered typed reasoning moves;
- concrete source anchors and what each establishes;
- a real qualification, objection, exception, or rival mechanism;
- a specific consequence;
- parent and connection roles; and
- exact source-unit coverage and private evidence.

Apply role floors as minimum structure, never as targets. Add whatever state is
needed for faithful decompression.

### E3. Validate, render, and accept

The mechanical sequence is:

```bash
BOOK=/Users/pureicis/dev/infinity-notes/examples/<book-id>

node scripts/book-rewrite/validate-sections.mjs \
  --manifest "$BOOK/book-build/source-manifest.json" \
  --dir "$BOOK/book-build/sections" \
  --image-manifest "$BOOK/book-build/image-manifest.json" \
  --language en

node scripts/book-rewrite/gen-book.mjs \
  "$BOOK/book-build/book-config.json"

node scripts/booklib/link-check.mjs "$BOOK"
node scripts/book-rewrite/audit-quote-integrity.mjs --release "$BOOK"
```

Adapt the language only when the presentation is not English. Omit the
`--image-manifest` option only when current tooling and the dossier explicitly
represent a no-visual case without weakening the quality contract.

Perform one semantic acceptance over every exact rendered decoder hash:

- concepts: `definition`, `operation`, `source_grounding`, `boundaries`, and
  `book_role`;
- threads: `claim`, `reasoning`, `source_grounding`, `qualification`,
  `consequence`, and `connections`.

Every dimension must score 2 with a source-specific rationale. Repair only
score-0 and score-1 functions and their direct dependencies, then regenerate.
No third whole-book editorial pass is allowed.

### E4. Preserve Welcome conditionally

Keep the existing Welcome verbatim when it remains an accurate latent map and
all of its decode paths lead to strengthened notes that deliver the promised
mechanism, evidence, qualification, or consequence.

Change Welcome only for:

- a material omission;
- misleading compression;
- an incoherent relationship;
- a broken or weak decode path;
- a stale count or inventory;
- an objective source, rights, privacy, or link failure; or
- a graph change required by a recorded defect.

Reconcile About inventories after every graph change.

### E5. Prove deterministic closure

Regenerate from unchanged canonical records twice and compare complete note
path, byte-length, and SHA-256 inventories. Then run:

```bash
node scripts/booklib/validate-ledgers.mjs --book "$BOOK" --release
pnpm verify
```

The book may advance to `release-eligible` only when both commands pass against
the exact candidate release hashes.

## Workstream F: Editorial curation on `main`

For each release-eligible book:

1. add or update its entry in
   `packages/frontend/src/data/book-enrichment.ts`;
2. assign exactly one approved question-led shelf;
3. record year, essence, synthesis, and resolvable kindred IDs;
4. update `PUBLISHED_CATALOG_IDS` only for the release candidate;
5. update presentation groups for editions rather than duplicating cards;
6. update exact enrichment and homepage tests;
7. run the focused frontend tests, production frontend build, and `pnpm verify`;
8. commit the reviewed curation and platform state on `main`; and
9. bind the full commit SHA into the book's release manifest.

Private ignored book files do not need to be committed. All tracked frontend
and skill inputs must be committed and reviewed. Do not use a dirty tracked
worktree as the meaning of `frontend_commit`.

## Workstream G: Rolling single-book publication

### G1. Queue discipline

Priority is determined by:

1. current public exposure;
2. material integrity or rights risk;
3. distance from `release-eligible`; and
4. the time at which the book becomes ready.

Therefore `bayesians-versus-frequentists` is the pilot. After it closes, the
next eligible local-only book may publish without waiting for an arbitrary
multi-book wave.

Authoring workers may prepare other books while the production lane is busy.
They must not edit the same book workspace or shared curation file
concurrently.

### G2. Persist the exact remote-aware plan

For this program, each immutable release manifest contains exactly one book ID
and the same one-item curated catalog addition or replacement set. It binds:

- a new empty release ID and inactive R2 prefix;
- the canonical absolute book directory;
- the final note, metadata, and approved-asset inventory;
- the current source, section, validation, and image-manifest fingerprints;
- whether the book is an addition or replacement;
- the exact committed `main` frontend SHA;
- the current active pointer and active catalog observation;
- the rollback pointer and prior Pages deployment; and
- the current absence of a conflicting recovery state.

The local-only `publish-book.sh --dry-run` is supplemental and cannot approve a
release. Use the hardened remote-aware release-wave planner. If its production
configuration, authentication, remote reads, or exact inventory binding are
not available, stop before mutation.

### G3. Apply and activate

For the single planned book:

1. reconfirm all local inputs match the plan;
2. upload only to the new inactive immutable prefix;
3. rebuild derived notes, previews, search, asset manifest, and layer catalog;
4. fetch the entire inactive prefix inventory;
5. require exact equality with the persisted plan;
6. atomically append the verified layer to the active pointer;
7. verify fresh content reads resolve to the new layer with non-cacheable
   semantics; and
8. retain the previous pointer as the rollback boundary.

Never mutate or reuse a failed immutable prefix. Never activate because a
sample route or equal count looks plausible.

### G4. Deploy the exact Pages build

After active content parity passes:

```bash
pnpm --filter @infinity-notes/frontend build
cd packages/frontend
pnpm exec wrangler pages deploy dist \
  --project-name infinity-notes \
  --branch production
```

The deployed Pages build must correspond to the exact `frontend_commit` bound
into the plan. Do not use `--commit-dirty=true` to conceal an uncommitted
curation state.

### G5. Complete the live matrix

Use fresh network requests and a real browser at desktop and mobile widths.
Retain evidence for:

- Worker health and chat readiness;
- exact live catalog and curated inventory agreement;
- one correct homepage shelf placement;
- homepage search by title, author, essence, and a relevant topic;
- direct Welcome and all curated paths;
- representative root, major, deep thread, concept, and source-heavy notes;
- breadcrumbs, links, backlinks, and concept dictionary;
- all approved assets, captions, alt text, MIME, order, and responsive sizing;
- KaTeX rendering for formal books;
- absence of stale or removed paths in raw content, derived notes, previews,
  search, and catalog data; and
- a substantive streamed response from this specific book's live chat.

Only then set the state to `published` and release the production mutex for the
next book.

## Pilot: Bayesians Versus Frequentists

Use the already-live KaTeX-bearing book as the end-to-end remediation pilot
because it exercises the exact failure that motivated the decoder contract and
the replacement-release path.

The pilot succeeds only when:

1. its private workspace has a verified canonical-main handoff;
2. its frozen source and current ledgers validate after path rebinding;
3. every one of its 15 concepts and 31 threads has a canonical section record;
4. every decoder dimension scores 2 against its exact rendered hash;
5. equations remain semantic KaTeX with surrounding explanation;
6. Welcome remains a compact map whose links decode into detailed notes;
7. current release validation and full repository verification pass;
8. the release planner treats it as an intentional replacement;
9. the inactive layer has exact planned parity;
10. activation overrides the old presentation without duplicating the catalog
    card;
11. the matching Pages build is live; and
12. the full book-specific live matrix, including chat, passes.

After the pilot, update the skill only for a concrete new operational defect.
Do not reopen a speculative process-design cycle before beginning the remaining
books.

## Remaining rollout

### Remediation lane

After the pilot, keep up to three independent books in editorial remediation
when explicitly using parallel agents. Use the strongest available
source-synthesis configuration for canonical section records and semantic
acceptance. Use deterministic local code for rendering, hashes, reconciliation,
and mechanical checks.

Each agent owns one presentation workspace. Shared skill, tooling, and frontend
curation files are modified serially by the primary agent.

### Publication lane

Maintain exactly one production book in `plan-approved` through `published`.
If it fails:

- stop its release;
- preserve the recovery marker and evidence;
- repair or restore the previous pointer and matching Pages deployment;
- rerun full parity and the live matrix; and
- do not admit the next book until the incident is closed.

### Unauthored remainder

The same intake contains 21 presentations with finalized source intake but no
public-note tree. Author those under the strengthened decoder contract from the
first draft. They do not need legacy remediation, but they use the same
single-book release lane when complete.

### Broader legacy audit

The production catalog contains books outside this 36-book set that may also
predate decoder acceptance. Do not silently expand this remediation program.
After the 36-book lane is stable, inventory the remaining live catalog against
the current release contract and create a separate evidence-based scope.

**Authorized exception — Thinking in Bets:** the user requested immediate
resolution after its live route was discovered. The canonical handoff is now
complete and byte-accounted, but the rebind is blocked by its missing current
`chapters.json` source specification. Treat this as an explicit
`legacy-live-unverified` migration item, not as evidence that the original
36-book inventory was already current.

## Definition of done

### Skill and tooling

- [ ] Canonical and active Infinity Notes references encode legacy remediation,
      canonical-main handoff, rolling publication, and replacement semantics.
- [ ] Skill contract tests fail before and pass after the change.
- [ ] Release planner and publisher use the same image manifest.
- [ ] Replacement releases are explicit, tested, and immutable.
- [ ] Apply fails before mutation when local content differs from the plan.
- [ ] Release secrets do not appear in process arguments or persisted files.
- [ ] Focused and full repository verification pass.

### Workspace preservation

- [ ] All 36 private workspaces exist at their canonical location used from
      `main`.
- [ ] Every handoff has exact source/destination path, byte, and hash equality.
- [ ] Canonical absolute source roots are honestly rebound and revalidated.
- [ ] No private source or build payload is accidentally tracked.
- [ ] The old worktree remains recoverable until handoff verification is
      complete.

### Each remediated book

- [ ] Current source, authorization, mapping, and ledger gates pass.
- [ ] Every covered concept and accepted claim has exactly one canonical
      decoder.
- [ ] Every required semantic dimension scores 2 against the final note hash.
- [ ] Welcome-to-decoder and root/top-level decompression tests pass.
- [ ] KaTeX and essential visual obligations are preserved where applicable.
- [ ] Deterministic double rendering produces identical inventories.
- [ ] Quote, privacy, link, graph, asset, accessibility, and release validation
      pass without unresolved warnings.
- [ ] Editorial curation is committed on `main`.

### Each publication

- [ ] One-book remote-aware plan is approved against current remote state.
- [ ] Inactive immutable inventory exactly matches the plan.
- [ ] Active pointer changes only after verification.
- [ ] Exact local/public content and derived-index parity passes.
- [ ] The bound Cloudflare Pages build is deployed.
- [ ] Homepage shelf, search, reading, mobile, backlinks, assets, KaTeX when
      applicable, and book-specific chat pass live verification.
- [ ] Rollback evidence is retained.
- [ ] The book alone advances to `published`; all others retain their exact
      prior states.

## Immediate implementation order

1. Add the failing skill contract tests.
2. Update the canonical and active skill references.
3. Fix and test image-manifest parity, replacement releases, pre-write plan
   binding, and secret handling.
4. Verify the full repository on `main`.
5. Handoff and rebind `bayesians-versus-frequentists`.
6. Remediate all Bayesian concept and thread decoders in at most two editorial
   iterations.
7. Run the complete private and release gates.
8. Publish the Bayesian replacement through a one-book immutable layer and
   close its live matrix.
9. Begin up to three independent local-only remediations while keeping the
   production lane serial.
10. Continue until all 36 books have truthful terminal states, then author the
    remaining 21 presentations under the strengthened contract.
