# Elastic Welcome Latent Map Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make every book Welcome page an elastic, source-shaped latent map that compresses the book's arguments, stories, cases, and relationships while limiting editorial drafting to two iterations.

**Architecture:** The canonical `.claude` book-authoring recipe and quality contract define the qualitative standard; the active `.agents` references remain byte-synchronized mirrors. Existing deterministic release checks continue to enforce links, privacy, evidence, inventories, and publication safety without reopening broad editorial review.

**Tech Stack:** Markdown skill references, Node.js contract tests, Infinity Notes note graph.

---

### Task 1: Add the Welcome latent-map authoring standard

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`

**Step 1: Extend the Welcome authoring rule**

Replace the menu-oriented requirement with an elastic multi-resolution model that requires:

- a compact central problem and answer;
- a source-shaped structured map of core arguments and relationships;
- compressed explanations of explanatory stories, cases, mechanisms, and evidence;
- material tensions and qualifications;
- decode links into the full graph; and
- no fixed word, section, or case quota.

Define the content unit as `claim or story → mechanism → consequence → relationship to the map`. State that Welcome may cross the formal thread hierarchy when that yields a truer compressed model.

**Step 2: Add the two-iteration ceiling**

Define iteration one as the complete initial latent-map draft and iteration two as one focused material revision. Make remaining stylistic optimization advisory. Preserve objective corrections for broken links, stale counts, privacy, unsupported claims, rights, and other release gates, but limit revalidation to the changed item and direct dependencies.

**Step 3: Check the scoped diff**

Run: `git diff --check -- .claude/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`

Expected: exit 0 and no whitespace errors.

### Task 2: Align the Welcome quality contract

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`

**Step 1: Replace the numerical-path-first requirement**

Retain representative decode paths but make reconstructive sufficiency the primary standard. A passing reader should be able to explain the overall model, relate major parts, recall diagnostic evidence, and know where to descend for detail.

**Step 2: Encode proportionate acceptance**

Require independent intelligibility, material fidelity, relational coherence, meaningful case integration, and working decode paths. Explicitly forbid treating optional polish or a third editorial pass as a release condition.

**Step 3: Check the scoped diff**

Run: `git diff --check -- .claude/skills/setup-infinity-notes-project/references/book-quality-contract.md`

Expected: exit 0 and no whitespace errors.

### Task 3: Synchronize and verify the active skill

**Files:**
- Synchronize: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-authoring-recipe.md`
- Synchronize: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references/book-quality-contract.md`

**Step 1: Apply the same reviewed edits to the active references**

Use the exact canonical prose; do not alter the active machine-local `SKILL.md` routing material.

**Step 2: Verify canonical contract and mirror parity**

Run: `node --test scripts/book-skill-contract.test.mjs`

Expected: all tests pass, including byte parity for the canonical and active reference files.

Run `cmp` for the two changed reference pairs and `git diff --check` for the tracked files.

**Step 3: Inspect the final scope**

Confirm the tracked diff contains only the two canonical references and this implementation plan. Preserve every unrelated dirty-worktree change.

**Step 4: Commit the implementation**

Stage only the two canonical references and this plan. Commit with `docs: improve book welcome latent maps`.
