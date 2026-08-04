# Completed Book Release and Next Batch Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Refine the existing book recipe, publish twelve completed presentations as a curated text-only release, and then complete twenty-nine new private book presentations by applying the recipe independently.

**Architecture:** The tracked and active `setup-infinity-notes-project` references remain the single authoring specification. Completed book directories stay private and ignored; Cloudflare R2 holds public notes, the Worker rebuilds derived artifacts, and the committed Vite frontend owns question-led homepage curation. Production content is applied one book at a time, verified after each apply, and followed by one reviewed Pages deployment for the twelve-book catalog activation.

**Tech Stack:** Markdown skills, JSON manifests and ledgers, Node.js book validators/renderers, React/Vite/Vitest, Bash publisher, Wrangler 4, Cloudflare R2/Workers/Pages.

---

## Execution boundaries

- Work in `/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration` on `codex/release-integration`.
- Synchronize only the three book references into `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references`.
- Preserve all unrelated user changes and private source files.
- Do not add a batch orchestrator or new per-book tooling.
- By project-owner direction, do not add or run dedicated tests for the lean skill refinement. Review its diff and byte-compare the synchronized references.
- Continue to run the existing book, frontend, build, remote-parity, and live-release checks. The testing exception applies only to hardening the prose skill.
- The twenty-nine new exact copies are authorized for private processing only. Public quotation, source-visual, and derived-diagram states remain separately gated.
- The twelve completed exact presentations are approved for public quotations. Source visuals and derived diagrams remain pending and excluded.

### Task 1: Refine and synchronize the existing skill

**Files:**

- Modify: `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md`
- Synchronize: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Synchronize: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Synchronize: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-publication-runbook.md`

**Step 1: Add the batch execution rule**

State that a batch is N independent executions of the canonical recipe. Before intake, compare canonical source identity and presentation identity with finalized manifests; reuse an exact match and refuse duplicate production. New orchestration or validation tooling requires a demonstrated missing capability.

**Step 2: Add observed editorial safeguards**

Require claim-specific thread mechanism/evidence, consequence, and qualification; named and meaningful concept boundaries; semantic evidence relevance; visual inspection at usable resolution with source context; independent challenges to table/image-only/apparatus/paratext exclusions; unique textual substitutes for unpublished essential visuals; and distinct Welcome paths with exact About counts.

**Step 3: Tighten completion and curation language**

Require two stable renders, full coverage/link checks, explicit rights, and precise private-complete versus public-live terminology. Create curation readiness at private completion, but reserve public catalog activation for an approved release.

**Step 4: Synchronize and inspect**

Use `apply_patch` for tracked edits and narrow mechanical copies for the three active references. Run `cmp` for all three pairs and `git diff --check`. Do not run `pnpm test:book-skill` or pressure tests.

**Step 5: Commit**

Commit only the tracked references and this plan with message `docs: refine repeated book authoring guidance`.

### Task 2: Prepare the twelve text-only release candidates

**Private files:**

- Modify: `examples/{ways-of-seeing,godel-escher-bach,house-of-rothschild,mystery-of-capital,hegels-world-revolutions,power-of-creative-destruction,gifts-of-athena,technological-republic,addiction-by-design,on-the-edge,the-sages,power-law}/book-build/source-manifest.json`
- Inspect: each matching `book-build/image-manifest.json`, `meta.json`, `notes/**/*.md`, and `assets/**`

**Step 1: Record quotation authorization**

For every exact candidate, set `quotation_publication` to approved using the project-owner attestation from this task on 2026-08-03. Preserve candidate path, size, hash, authorizer identity/role, scope-specific constraints, and review date. Update aggregate intended-publication state without changing source-visual or derived-diagram scopes.

**Step 2: Enforce text-only output**

Confirm every public image manifest has zero publishable files. Search rendered Markdown for image syntax, HTML image elements, asset routes, source-private references, and derived-diagram references. Resolve any occurrence without publishing excluded bytes.

**Step 3: Revalidate canonical books**

Run the existing section, ledger, note, link, quote, and deterministic render checks for all twelve. Render each unchanged canonical input twice and compare note path, bytes, and hashes. Stop on any warning or mismatch.

**Step 4: Create a private release ledger**

For every book record source-manifest hash, image-manifest hash, metadata hash, note count, note inventory hash, validation outcome, and release state. This ledger is evidence, not a new framework.

### Task 3: Curate the twelve presentations

**Files:**

- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`

**Step 1: Add complete enrichment records**

Add year, essence, synthesis, primary question-led shelf, and resolvable kindred IDs for all twelve. Keep the Rothschild volumes as one public presentation.

**Step 2: Activate the release catalog**

Add the twelve IDs to `PUBLISHED_CATALOG_IDS`. Ensure each occurs exactly once in one primary shelf and no enrichment references an absent catalog ID.

**Step 3: Verify frontend behavior**

Run the existing enrichment, feed, and homepage tests and a production frontend build. Review the homepage locally at desktop and mobile widths.

**Step 4: Commit**

Commit the curation and its updated expectations with message `feat: curate the completed book release`.

### Task 4: Establish production preflight and recovery evidence

**Targets:**

```text
R2 bucket: carto-captures
R2 prefix: infinity-notes/books
Worker origin: https://infinity-notes-api.dev-726.workers.dev
Pages project: infinity-notes
Pages production branch: production
Public site: https://ohmybeliefs.com
```

**Step 1: Verify release identity**

Record `git status`, reviewed commit, Wrangler version/account, Worker health/chat readiness, current live catalog, Pages production deployment, and target configuration. Do not deploy from an unexpected dirty tree or account.

**Step 2: Snapshot recoverable state**

Before each book apply, export or record current remote metadata, previews, raw-note inventory, hydrated-note inventory, search index, asset manifest, recovery marker, and relevant catalog entry. Preserve sufficient hashes/ETags and restore instructions for rollback.

**Step 3: Build a remote-aware plan**

Run the local publisher dry run only for local inventory. Independently read the actual remote prefix and compare local paths/hashes with remote previews, raw/derived keys, metadata, assets, and recovery state. Persist the reviewed additions, replacements, and stale keys in the private release ledger. Never use `--bootstrap` unless the complete remote observation proves first publication.

### Task 5: Publish and verify the twelve books in waves

**Wave 1:** `ways-of-seeing`, `power-law`  
**Wave 2:** `godel-escher-bach`, `mystery-of-capital`, `hegels-world-revolutions`, `the-sages`, `on-the-edge`  
**Wave 3:** `house-of-rothschild`, `power-of-creative-destruction`, `gifts-of-athena`, `technological-republic`, `addiction-by-design`

**Step 1: Apply one book**

Invoke `scripts/book-rewrite/publish-book.sh <id> --apply` from the book directory with explicit bucket, prefix, Worker origin, source manifest, image manifest, Wrangler 4 binary, and book directory. Inspect the strict rebuild response.

**Step 2: Prove content parity**

Compare exact local/live note paths and counts, representative normalized bodies, metadata, previews, hydrated notes, search index, empty activated asset set, stale-key absence, and catalog entry. Exercise a substantive live chat request for the book.

**Step 3: Record or recover**

Record the successful evidence before applying the next book. On failure, stop that book, preserve the recovery marker, restore the snapshot as needed, and re-prove the restored state before continuing.

**Step 4: Advance waves**

Advance only after every book in the current wave passes. Do not treat successful command exits as parity evidence.

### Task 6: Deploy and verify the curated homepage

**Step 1: Build the reviewed frontend**

Build `packages/frontend/dist` with `VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api` from the exact reviewed commit.

**Step 2: Deploy Pages**

Deploy to project `infinity-notes`, branch `production`, with the reviewed commit hash. Record the immutable deployment URL and production deployment entry.

**Step 3: Verify live experience**

Verify the immutable URL and `https://ohmybeliefs.com`: twelve intended cards, exact question-led shelves, title/author/essence search, no duplicates or uncategorized fallbacks, Rothschild grouping, direct routes, Welcome paths, representative deep notes, mobile/desktop layout, and chat.

**Step 4: Commit release evidence**

Commit only non-sensitive release evidence that belongs in the repository. Keep remote snapshots and source-bound manifests private.

### Task 7: Resolve and freeze the twenty-nine-book intake

**Presentations:**

```text
the-information
shape
uncountable
thinking-in-bets
complete-conversations-with-god
getting-more
this-is-strategy
founding-sales
what-is-power
genesis-ai-hope-and-the-human-spirit
how-to-win-friends-and-influence-people
poor-charlies-almanack
from-tulips-to-bitcoins
power-and-progress
debt-the-first-5000-years
high-growth-handbook
hooked
noise
trump-the-art-of-the-deal
the-order-of-time
we-who-wrestle-with-god
basic-writings-of-john-stuart-mill
story
the-pleistocene-social-contract
from-signal-to-symbol
two-paths-to-prosperity
the-rockefellers
the-land-trap
sparks-of-genius
```

**Step 1: Verify the duplicate**

Compare the supplied *Power Law* path, bytes, and SHA-256 with the finalized `power-law` source manifest. Record exact reuse and do not create another presentation.

**Step 2: Resolve each exact source**

Find exactly one lawful local copy for each remaining title. Fail closed on missing, multiple, aliasing, traversal, symlink, hardlink, or identity ambiguity. Do not read source bytes before its candidate path and private-processing authorization are bound in a schema-v2 manifest.

**Step 3: Freeze intake**

Create one private presentation directory and staged source manifest per book. Record title, authors, edition, language, canonical path, bytes, SHA-256, private authorization, and pending publication scopes.

### Task 8: Apply the refined skill independently twenty-nine times

For each presentation, repeat the complete canonical state machine:

1. validate and normalize the exact source privately;
2. map every source unit and visual candidate;
3. complete the coverage and claim ledgers;
4. design an adaptive, non-padded concept and thread graph;
5. perform deep extraction and semantic evidence review;
6. author claim-specific concepts, threads, Welcome paths, and About inventory;
7. reconcile visual exclusions with unique content-preserving substitutes;
8. render deterministically and run existing book validators;
9. record curation readiness without activating the public catalog;
10. mark only the achieved private state and retain pending public rights.

Work in small editorial waves, but never share source manifests, evidence,
approvals, graph decisions, or completion claims across books. A difficult or
blocked title pauses independently while completed peers retain their evidence.

### Task 9: Final batch audit

**Step 1: Verify inventories**

Confirm twenty-nine new presentation directories plus the reused `power-law`
decision, with no duplicate source or presentation identity.

**Step 2: Verify private completion**

For every new book, inspect finalized manifest, source coverage, graph profile,
note counts, deterministic hashes, links, evidence review, visual dispositions,
Welcome paths, About counts, curation readiness, and explicit publication
rights states.

**Step 3: Report precise status**

Report the twelve books as live only after production verification. Report each
new book as private-authoring complete, blocked, or still in progress according
to its evidence; do not imply publication without a later rights-approved
release.
