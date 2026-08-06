# Mobile Stack Production Integration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add the finalized mobile page stack to the exact last-good production frontend without regressing the homepage.

**Architecture:** Build from `72fc59a` and replay only the mobile reading-surface delta. Preserve production homepage files exactly, merge scoped CSS and smoke assertions by intent, and gate deployment on ancestry plus homepage and mobile verification.

**Tech Stack:** Git worktrees, React 18, TypeScript, Vitest, Vite, Chrome CDP smoke testing, Cloudflare Pages.

---

### Task 1: Establish production baseline

1. Create `codex/mobile-stack-production-integration` from `72fc59a` in an
   isolated worktree.
2. Install dependencies and build `@infinity-notes/note-processor`.
3. Run the frontend suite and production build.
4. Confirm the build reproduces the last-good asset hashes.

### Task 2: Add failing mobile contracts

1. Add `mobile-stack-trail.test.tsx` from the approved feature behavior.
2. Replace the old vertical-stack `NotesFallback` expectation with active-note
   rendering, stack selection, truncation, and append expectations.
3. Run the focused tests and confirm they fail because the component and new
   behavior are absent.

### Task 3: Integrate mobile behavior

1. Add the finalized `MobileStackTrail` component.
2. Integrate active-only rendering and stack navigation into
   `notes-fallback.tsx`.
3. Run focused tests to green before proceeding.

### Task 4: Integrate presentation and browser coverage

1. Add only the final flat `.mobile-stack-*` CSS rules to the production
   stylesheet.
2. Extend the production smoke script with compact horizontal strip, no-gap,
   no-shadow, multi-page, and click-navigation assertions.
3. Run the complete browser smoke suite against the local build.

### Task 5: Prove homepage preservation

1. Confirm homepage, feed, and editorial data source files are unchanged from
   `72fc59a`.
2. Run the full frontend suite and production build.
3. Capture desktop homepage and mobile reading screenshots.
4. Confirm `72fc59a` is an ancestor of the candidate commit.

### Task 6: Commit and deploy

1. Commit the integrated implementation with verification evidence current.
2. Deploy the exact commit to Cloudflare Pages project `infinity-notes` on the
   production branch.
3. Run homepage and mobile smoke checks against `https://ohmybeliefs.com`.
4. Record the deployment ID, commit, and live verification outcome.
