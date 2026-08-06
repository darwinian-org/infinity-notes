# Fast-Track Book Publication Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace unbounded editorial re-review with a risk-tiered fast-track
that preserves all source and production safety requirements.

**Architecture:** The three synchronized Infinity Notes references remain the
single operational authority. They will distinguish material failures from
advisory polish, make acceptance bounded and scope repair validation to changed
dependencies, while preserving deterministic validation and exact public
release parity.

**Tech Stack:** Markdown skills, Node.js validators, Cloudflare R2/Workers,
Vite/React, Cloudflare Pages.

---

### Task 1: Capture the failing process baseline

**Files:**
- Create: `docs/plans/2026-08-05-fast-track-book-publication-design.md`

**Step 1: Run pressure scenarios against the current references**

Use three read-only scenarios: broad stylistic review churn, remote-plan
review duplication, and a narrow evidence-locator repair.

**Step 2: Verify the failure**

Expected: the current rules require unbounded or whole-dossier re-review even
when objective safety gates are already green.

**Step 3: Record the minimal design**

Document the material/advisory distinction, one-pass acceptance, repair scope,
and retained release gates.

### Task 2: Add the fast-track acceptance rule

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-publication-runbook.md`

**Step 1: Write the desired policy as a review scenario**

The scenario must accept a mechanically valid book with only style/topology
polish remaining, but reject a book with unsupported evidence, rights/privacy
failure, graph breakage, nondeterminism, or public parity risk.

**Step 2: Confirm current policy fails it**

Expected: current language routes advisory prose feedback into indefinite
blocking re-review.

**Step 3: Make the smallest reference edits**

Add a clearly scoped batch fast-track mode: one bounded acceptance pass,
material-finding requirements, one repair pass, dependency-scoped revalidation,
and an advisory backlog. Retain all source, rights, quote, visual, privacy,
schema, curation, remote-aware plan, rollback, parity, Pages, and live-chat
requirements.

**Step 4: Verify the amended policy with the same scenarios**

Expected: stylistic-only feedback becomes advisory; material evidence and
production failures remain blocking; narrow repairs do not reopen unchanged
artifacts.

### Task 3: Synchronize and verify the skill

**Files:**
- Modify: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Modify: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-quality-contract.md`
- Modify: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-publication-runbook.md`

**Step 1: Synchronize the three authoritative reference files**

Copy only the reviewed reference files from `.claude/skills` to the active
`.agents/skills` mirror.

**Step 2: Verify byte identity and formatting**

Run `cmp` for each pair and `git diff --check`.

**Step 3: Commit the policy and design**

Stage only the three tracked `.claude` references and two plan documents.
Commit with `docs: add fast-track book acceptance`.

### Task 4: Apply the new policy to the incomplete books

**Files:**
- Private per-book `examples/<book-id>/book-build/` records only
- Curation: `packages/frontend/src/data/book-enrichment.ts`
- Curation tests: `packages/frontend/src/data/book-enrichment.test.ts`, `packages/frontend/src/pages/home.test.tsx`

**Step 1: Classify existing review findings**

For each remaining book, retain only contract-bound material blockers and mark
style-only findings advisory in a private acceptance record.

**Step 2: Complete one focused remediation where necessary**

Repair only the affected source-unit, claim, concept, section, and direct
dependencies; run canonical validation, deterministic render, and privacy
checks.

**Step 3: Authorize and publish each ready book**

Prepare validated remote-aware plans, apply one book at a time, prove exact
local/public parity, add tested curation, deploy Pages in waves, and check
homepage/search/reader/chat on production.

**Step 4: Commit curation and production-safe frontend changes**

Stage only intended frontend and documentation changes; preserve all unrelated
shared book-generator work.
