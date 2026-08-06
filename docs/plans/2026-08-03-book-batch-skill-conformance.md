# Adaptive Book Batch Skill Conformance Audit

**Audit date:** 2026-08-03

**Audited plan:** `docs/plans/2026-08-03-adaptive-book-batch.md`

**Pre-audit commit:** `dfdbf0b7d0fa89eff9098949047867127ae88a45`

**Disposition:** CONFORMANT AFTER PATCH; after this commit and review, each source remains blocked until its exact `private_processing` authorization passes. Production publication remains blocked until the remote-aware planner and plan-bound apply in Tasks 4–5 are implemented and pass their tests.

## Authority reloaded

The implementing agent independently read the active top-level skill and all
three mandatory references completely before auditing or editing the plan:

| Active authority | Lines read | SHA-256 |
|---|---:|---|
| `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/SKILL.md` | 824 | `629078d62e18c608a8bd50297dbdef0b2f9e438f4227291bdc5a7cedd1e47c93` |
| `references/book-authoring-recipe.md` | 274 | `87052b089a5b644cd5d28eb509e1669d554c3643ffc26d16bb3c3e318aa31e6b` |
| `references/book-quality-contract.md` | 222 | `fd18bac4f09230244ae6496e4e173a8a345a39d094ceab8ef808ffbcca17318c` |
| `references/book-publication-runbook.md` | 263 | `e9f7aab381d3cf33214904c9bc9524a269c8a7d35fd6453d526340117c6bdc1e` |

The three active references are byte-identical to the tracked `.claude` references (`cmp` exited 0 for each). The skill, not the earlier design or abbreviated examples in the plan, governed every disposition below.

## Requirement-by-requirement conformance

| Skill requirement | Exact plan coverage after patch | Audit result |
|---|---|---|
| Mandatory routing before any book action | Execution invariants; Tasks 1–3, especially Task 3 Steps 1–3 | Conformant. Source work is explicitly prohibited until the skill is reloaded, audited, tested, and committed. |
| Operational source authorization and scope separation | Required artifact contract `source-manifest.json` row; reusable contract A Steps 1–2; Task 6 Steps 1–2 | Conformant after quality-review fix. Four independent scopes are recorded: private processing, quotation publication, source-visual publication, and derived-diagram publication. Admissible bases are documented lawful-copy attestation, rightsholder permission/license, public-domain/open-license basis, or recorded counsel/legal/fair-use review. Only approved private processing permits a byte read; the other pending scopes block their corresponding public use. Unknown authority is reported and asked of the user/responsible organization. Possession, filenames, and the request alone are explicitly insufficient. |
| Pre-extraction manifest order, edition identity, freeze, classification, and fingerprint | Required artifact contract; reusable contract A Steps 3–7; Task 6 Steps 3–6 | Conformant after quality-review fix. A handling/authorization skeleton exists before ZIP validation or extraction; hashes, units, and corpus identity finalize only after validated extraction. Changed bytes or boundaries invalidate downstream work. |
| Private-source boundary | Execution invariants; Working locations; Task 6 Steps 3–6; publication prerequisites in reusable contract H | Conformant. EPUBs, normalized source, private extraction, source-revealing ledgers, and generated notes stay ignored/private. |
| `source-manifest.json` | Required artifact contract row 1; reusable contract A; Task 6 | Conformant: a pre-extraction skeleton records four scoped authorization decisions and text/visual handling constraints, then finalized paths, sizes, hashes, edition/volume/language, unit metadata/classification, extraction rules, and corpus hash after validated extraction. Blocked batch records receive no byte-derived fields. |
| `source-unit-map.json` | Required artifact contract row 2; reusable contracts A–B; Task 6 | Conformant: order, stable IDs, headings, roles, visual references, cross-unit relationships, classification, and mapping status are required. |
| `coverage-ledger.json` | Required artifact contract row 3; reusable contracts B–D; Task 5 | Conformant: every substantive unit, reasoning, qualifications, objections/replies, examples, evidence, coverage, gaps, exclusions, and unit/aggregate review status are required. |
| `claim-ledger.json` | Required artifact contract row 4; reusable contracts C–D; Task 5 | Conformant: stable IDs, canonical claims, evidence, qualifications, reasoning, parent edge, distinctness, concepts, disposition, independent outcome, and status are required. |
| `visual-inventory.json` | Required artifact contract row 5; reusable contracts A–E; Tasks 6–8 and each book's visual focus | Conformant: every candidate, order/context, technical metadata, argumentative role, rights and publication decisions, placements, and dispositions are required. |
| `chapter-map.md` | Required artifact contract row 6; reusable contracts A–B; Task 6 | Conformant. Intake now creates the human-readable frozen source-order audit rather than leaving it implicit. |
| `concept-inventory.json` | Required artifact contract row 7; reusable contracts B–D; Task 5 | Conformant: stable identity, definition/boundaries, recurrence, neighbors, merge/split questions, disposition, and review are required. |
| `thread-skeleton.json` | Required artifact contract row 8; reusable contracts B–D; Task 5 | Conformant: stable claims, one root, source support, explicit parent edges, depth, and approval state are required. |
| `book-profile.json` | Required artifact contract row 9; Book profiles table; reusable contracts A, C, and D Step 3; Task 5 | Conformant after quality-review fix: each editorial/independent approval explicitly requires status, decision, reviewer identity and role, timestamp, rationale, frozen fingerprint, reviewed artifact hashes, and the approved/rejected exception or `null`; missing fields remain pending. |
| `book-config.json` | Required artifact contract row 10; reusable contract D Step 3 | Conformant: current monolingual metadata, root, approved Welcome claims/paths/rationales, About context, generator inputs, and profile hash are frozen before generation. |
| `sections/` | Required artifact contract row 11; reusable contract D; Tasks 4–5 | Conformant: deterministic pass-two records with stable IDs, reasoning, evidence locators/hashes, qualifications, links, visuals, and source binding are required before reader-facing generation. |
| `quote-review.json` | Required artifact contract row 12; reusable contracts D–F; Task 5 | Conformant: individual warning identity, resolution/waiver, rationale, reviewer, and disposition are required; blanket waivers are barred. |
| `image-manifest.json` | Required artifact contract row 13; reusable contracts E–F; Tasks 4–5 | Conformant: exact publishable bytes/hash/MIME/dimensions, provenance, rights, accessibility, caption, placement, and decision are required. |
| `validation-report.json` | Required artifact contract row 14; reusable contract F; per-book validation | Conformant: artifact hashes, deterministic tests, semantic reviews, warnings/resolutions, transition evidence, reviewers, and final disposition are required. |
| Complete pass-one mapping | Reusable contracts B–C; Task 5; every authoring task invokes the reusable contract | Conformant. Every substantive unit is read in order and aggregate mapping cannot pass with pending/disputed/weak coverage. |
| Independent gap review | Reusable contract C Steps 4–5; D Steps 2–3; remediation Tasks 10–11; final Task 26 | Conformant. Review is non-lead, artifact-hash-bound, per-claim, and repeats after material pass-two changes. |
| Complete pass-two deep extraction before final graph approval | Execution invariants; reusable contract D Steps 1–4 | Conformant after patch. Pass two produces canonical sections; any changed graph returns to mapping/review; only final independently approved records generate Markdown. |
| Adaptive depth without quotas or filler | Execution invariants; Book profiles and staged waves; reusable contracts C–D; Task 5; Task 26 | Conformant. Bands are diagnostic; one root, normal 6–9 top-level branches, 2–4 levels, distinctness, evidence, and independently approved exceptions remain blocking. |
| Exact, contextual, well-rendered quotations | Required artifact contract; reusable contracts D Step 5, E, and F; Tasks 4–5; Task 26 | Conformant after patch. Exact substring alone is insufficient; completeness, qualifications, voice, context, locator/hash, separate attribution, individual warnings, and DOM semantics are required. |
| Argument-essential visual evidence and rights | Profiles; required artifact contract; reusable contracts A–F; each book's stated visual focus; live matrix | Conformant after patch. Lawful source, rights-cleared faithful diagram, or argument-preserving accessible substitute is required; otherwise the book stays blocked. AI imagery cannot impersonate source evidence. |
| Existing-book remediation preserves valid work | Reusable remediation obligations; Tasks 10–12 | Conformant after patch. Exact source and local/public baselines, reverse mapping, pending approvals, retained sound identities/evidence, source-grounded additions only, stale-state reconciliation, and parity are explicit. |
| Welcome and About quality | Profile fields; reusable contracts D, F, and G; Task 5; every book profile; Task 26 | Conformant after patch. At least seven distinct approved paths absent a reviewed exception, exact About edition/method/inventories, and rendered navigation review are required. |
| Deterministic generation and rendered review | Reusable contracts D–F; Tasks 4–5; every authoring task; Task 26 | Conformant after patch. Double generation/path-content comparison is joined by local production-mode DOM, desktop/mobile, quote, graph, and visual inspection. |
| One-book curation and wave cadence | Execution invariants; reusable contract G; Tasks 9, 12, 16, 21, and 25 | Conformant after quality-review fix. Waves are cadence only. Each book alone activates inventory/shelf, commits, applies, reaches parity, deploys Pages, and passes live verification before the next activation. Nominal counts advance 19/20, 21/22/23, 24/25/26/27, and 28/29/30; any explicitly skipped paused ID instead uses current deployed count plus one and is omitted from curation until its later release. Kindred IDs resolve at every intermediate inventory. |
| Non-mutating remote-aware publication plan | Publication-blocking invariant; reusable contract H Steps 1–5; Task 4 characterization; Task 5 TDD implementation; all wave tasks | Conformant at plan level; implementation is intentionally BLOCKING. Plan identity includes author/role, book/meta/local/remote IDs, environment/bucket/prefix/Worker target, creation/observation/freshness, manifests, commit/build, and first-publish status. |
| Complete remote observation | Reusable contract H Steps 2–6; Task 5 RED/GREEN tests | Conformant at plan level after quality-review fix. A complete prefix inventory or authoritative export covers raw/meta, active asset manifest/assets, hydrated notes, previews, search, catalog slices, control/recovery markers, unknown/orphan objects, hashes, and ETags/versions; incomplete or stale observation blocks. |
| Independent plan approval and drift-free apply | Reusable contract H Steps 4–6; Task 5; all wave tasks | Conformant at plan level; implementation is intentionally BLOCKING. Apply consumes non-author approval and rechecks the same complete identities/inventory before its first write, refusing staleness, drift, orphans, and unknown keys. |
| Bootstrap limitations | Publication-blocking invariant; reusable contract H Step 6; Task 5 and wave tasks | Conformant. Bootstrap never bypasses a plan and is prohibited for existing books/remediations; first publish requires a complete successful absence observation. |
| Exact local/public parity | Reusable contract H Step 8; all publication tasks; Task 26 Step 3 | Conformant. Metadata, raw notes/bodies, assets, removed/control/orphan objects, hydrated notes, previews, search, counts, catalog, and the one-book curated live inventory are exhaustive. |
| Cloudflare Pages deployment | Reusable contract H Step 9; Tasks 9, 12, 16, 21, and 25 | Conformant. Each book deploys its exact intermediate reviewed build only after its own parity, including remediation; no unapplied peer is exposed. |
| Live homepage, reading, assets, mobile, search, and book-specific chat | Reusable contract H Step 10; every publication task; Task 26 | Conformant. Fresh production evidence includes health, catalog, shelf/search, editions, Welcome, deep reading/graph, visuals, mobile, local search, and a substantive streamed response for each book. |
| Failure isolation, recovery marker, and rollback | Execution invariants; reusable contract H Steps 4, 7, and 11; every publication task; Task 26 | Conformant. One-book boundaries, recoverable exports, restore procedure, marker preservation, stage-aware rollback, post-rollback parity/live verification, and tested reversion of an undeployed failed-book activation keep already verified peers live and later builds clean. |
| Current platform versus planned multilingual behavior | Execution invariant; current architecture in the skill; reusable contract D | Conformant after patch. The batch uses Hono/R2/Workers/Vite/Pages and the monolingual schema; planned language routing is not treated as shipped. |
| Task 4 characterization ownership and commit completeness | Task 4 Files, Steps 1–5, and commit command; Task 5 Files and Steps 1–6 | Conformant after review fix. For publication tooling, Task 4 changes and stages `publish-book.test.mjs` only to characterize local-only dry-run behavior; it does not modify the publisher. Task 5 exclusively owns planner and apply implementation. |

## Mismatches found and resolved

| Finding in the pre-audit plan | Blocking consequence | Disposition in the patched plan |
|---|---|---|
| Graph approval occurred after pass-one synthesis/gap review, before pass-two deep extraction. | Reader notes could be generated from a provisional graph; deep discoveries could bypass independent review. | Rewrote reusable contracts C–D and the execution invariant. Pass one grants only `gap-audited`; pass two creates canonical sections; material changes return to mapping; final artifact-hash review precedes graph approval and generation. |
| Publication relied on local-only `publish-book.sh --dry-run` followed by apply. | Actual previews, stale keys, recovery state, and metadata hash were not independently reviewable before mutation. | Added publication-blocking invariant, Task 4 characterization, Task 5 RED/GREEN planner/apply implementation, plan-hash approval, pre-write remote/local recheck, and plan-bound wording in every wave. |
| The artifact list named fourteen files but specified only four partial schemas. | Empty or incomplete evidence files could falsely satisfy the plan. | Added an explicit required schema row for all fourteen durable artifacts and intake creation for `chapter-map.md` and pending `book-profile.json`. |
| Quote language required exact/self-contained text but omitted speaker, surrounding context, locator/hash, warning ledger, and rendered semantics. | Exact fragments, wrong voices, oversized citations, or markup ambiguity could pass. | Added all skill quote gates to contracts D–F and required individual `quote-review.json` dispositions. |
| Visual review named rights classification but did not block when no lawful argument-preserving publication option existed. | A prose-only or decorative substitute could erase a visual argument. | Added source-order/placement review, rights basis, permitted/rights-cleared/accessible substitute sequence, and an explicit blocked outcome when none preserves the argument. |
| About reconciliation and local rendered-DOM/mobile inspection were implicit. | Inventories, quote semantics, backlinks, visual sequence, or responsive behavior could remain stale/broken. | Added exact `About.md` reconciliation and a production-mode desktop/mobile render gate with screenshots where evidence depends on layout. |
| Remediation tasks lacked exact remote baseline and full reverse mapping. | Sound notes or public paths could be overwritten without traceable defect/evidence. | Added frozen source plus local/public raw, derived, asset, catalog, and live baselines; recoverable copies; and reverse mapping of every existing note with approvals pending. |
| Remediation Pages deployment was conditional on frontend code/data changes. | Updated content could be called complete without the required reviewed production Pages release. | Task 12 now always rebuilds and deploys the exact reviewed frontend after content parity. |
| Parity wording omitted normalized metadata, hydrated notes, stale-object absence, and final exact parity for both remediations. | Equal counts or representative routes could mask mismatched public state. | Expanded reusable parity and Task 26 to metadata/raw/assets/derived/previews/search/catalog for all twelve new books and both remediations. |
| Rollback was only a pre-apply backup mention. | Failed apply/rebuild/Pages/live gates lacked a verified recovery contract. | Added recovery-marker preservation, stage-aware restore, prior frontend/content exports and hashes, tested procedure, and full post-rollback parity/live verification. |
| Current monolingual limitations were not an execution invariant. | Planned language schemas/routes could be accidentally treated as deployed. | Added an explicit current-monolingual boundary and bound `book-config.json` to it. |
| Intended curation was not explicitly reconciled with the current live `/api/books` inventory in the reusable contract. | A live but uncataloged book or duplicate edition could survive focused tests. | Reusable contract G now requires live-ID reconciliation, exact one-shelf/alias treatment, presentation grouping, and production build tests before mutation. |
| Source authorization lacked admissible evidence bases and combined private processing with several public-use rights. | An unverified request or lawful private use could be misread as permission to publish quotations, source visuals, or derived diagrams. | Enumerated four admissible bases and separate status/evidence/scope records for private processing, quotation publication, source-visual publication, and derived-diagram publication. Only private processing gates byte reads; each other scope independently gates its public output. Unknown authority is reported and asked of the user/responsible organization. |
| Source manifests were generated after normalization/extraction. | Authorization and handling constraints were not durably bound before source transformation. | Reordered reusable contract A and Task 6: after private approval, create a pre-extraction manifest skeleton before ZIP/hash/extraction; finalize byte/unit/corpus hashes only after validated extraction. |
| The remote plan lacked complete identity and timing fields. | A reviewed plan could be applied to the wrong positional ID, metadata ID, environment, bucket/prefix, Worker, author, or stale observation. | Added plan author identity/role; positional, metadata, local and remote identities; environment/bucket/prefix/Worker target; creation/observation times and freshness; commit/build identity; and mismatch/staleness tests. |
| Remote planning observed previews and a recovery marker rather than the complete book prefix and shared references. | Hidden raw, asset, derived, control, catalog, or orphan state could drift without invalidating apply. | Required a complete prefix inventory or authoritative export with raw/meta, activation manifest/assets, hydrated notes, previews, search, catalog slices, all control/recovery objects, unknown/orphans, hashes, and ETags/versions. Apply re-observes the same complete state before writing. |
| Waves activated all peer curation before applying content and deployed Pages after the group. | Unapplied books could appear in catalog/shelves, a failed peer could block or contaminate verified peers, and intermediate kindred IDs could dangle. | Redefined waves as cadence only. Every publication task now activates, commits, applies, reaches parity, deploys, live-verifies, and records evidence for one book before the next, with exact intermediate counts and resolvable kindred IDs. |
| `book-profile` approval fields did not explicitly require decision/status, reviewer role, or exception disposition. | A partial or ambiguous approval object could be treated as graph approval. | Required status, decision, reviewer identity/role, timestamp, rationale, frozen fingerprint, reviewed hashes, and explicit exception or `null` for both editorial and independent approvals. |
| Task 4 modified `publish-book.test.mjs` but its commit command did not stage that file. | The characterization evidence could be left behind while later work assumed the local-only dry-run limitation was committed. | Task 4 now stages `scripts/book-rewrite/publish-book.test.mjs` and explicitly limits that task to characterization; Task 5 remains the sole implementation task. |

All mismatches identified in the specification and quality reviews are resolved in the plan and mapped above. This is a plan-level conclusion, not proof of future implementation, source authorization, filesystem access history, or any completed book. `publication-plan.mjs` and plan-bound apply do not exist at this audit point; Task 5 must implement and independently review them before any production mutation. Every source also remains blocked until its exact private-processing authorization is evidenced and approved.

## Boundary and verification evidence

Commands required at close:

```bash
pnpm test:book-skill
git status --short
git diff --check
```

Acceptance conditions:

- `pnpm test:book-skill` passes all contract and routing assertions.
- Only this conformance record and the audited plan patch are changed before commit.
- `git diff --check` reports no whitespace errors.
- No observed EPUB-derived artifact, normalized source, extracted image, generated source unit, new private book directory, or private-example modification/staging is present from Task 3. The primary/root agent attested that it did not read a source, but no filesystem access audit exists, so this document does not claim to prove that no EPUB was opened.
- The source freeze/mapping boundary remains closed until this conformance commit receives independent review.

Recorded result:

| Check | Result |
|---|---|
| `pnpm test:book-skill` | PASS, 6 tests, 0 failures |
| `git diff --check` | PASS, no whitespace errors |
| Pre-commit `git status --short --untracked-files=all` | Only the audited plan modification and this new conformance document |
| Release-worktree EPUB search | PASS, no `.epub` file present |
| `examples/` Task 3 modification check | PASS, no example file modified during the audit day |
| Active/tracked reference comparison | PASS, all three `cmp` operations exited 0 |

The commit SHA is reported in the Task 3 handoff after commit completion.
