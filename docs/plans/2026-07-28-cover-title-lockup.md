# Cover Title Lockup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make image-backed book covers identifiable at a glance while preventing hover-only preview panels from appearing by default on touch devices.

**Architecture:** Keep the cover image as the visual substrate and add a semantic, persistent title lockup only for successfully loaded image covers. Scope hover activation with a pointer-capability media query; preserve keyboard focus behavior without adding tap state or new client data.

**Tech Stack:** React, TypeScript, CSS media queries, Vitest, Testing Library.

---

### Task 1: Render a persistent image-cover lockup

**Files:**
- Modify: `packages/frontend/src/components/feed/feed-cover-row.tsx`
- Test: `packages/frontend/src/components/feed/feed-cover-row.test.tsx`

**Step 1: Write the failing test**

Add an image-backed `BookCover` fixture and assert that it renders a semantic
title lockup containing the title, joined authors, and year. Assert that the
existing image has the expected source and accessible alternative text.

**Step 2: Run the focused test to verify it fails**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/feed/feed-cover-row.test.tsx`

Expected: FAIL because no image-cover lockup exists.

**Step 3: Implement the minimal component markup**

When `showCoverImage` is true, render an absolutely positioned
`.feed-cover-image-lockup` after the image with title, author, and conditional
year. Do not render it for the existing typographic fallback branch.

**Step 4: Run the focused test to verify it passes**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/feed/feed-cover-row.test.tsx`

Expected: PASS.

### Task 2: Make hover previews pointer-aware

**Files:**
- Modify: `packages/frontend/src/styles.css`
- Test: `packages/frontend/src/components/feed/feed-cover-row.test.tsx`

**Step 1: Extend the failing test**

Assert that the persistent lockup is independent of the optional essence
preview, so a touch-device presentation does not depend on hover state.

**Step 2: Run the focused test to verify it fails**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/feed/feed-cover-row.test.tsx`

Expected: FAIL until the lockup is independently rendered.

**Step 3: Add minimal CSS**

Style the lockup with a bottom gradient and compact type. Replace the global
hover selector for `.feed-cover-essence` with an `@media (hover: hover) and
(pointer: fine)` selector. Keep `:focus-visible` outside that media query;
raise the essence panel above the lockup only while it is active.

**Step 4: Run the focused test to verify it passes**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/feed/feed-cover-row.test.tsx`

Expected: PASS.

### Task 3: Validate and publish

**Files:**
- Modify: `packages/frontend/src/components/feed/feed-cover-row.tsx`
- Modify: `packages/frontend/src/components/feed/feed-cover-row.test.tsx`
- Modify: `packages/frontend/src/styles.css`

**Step 1: Run complete frontend verification**

Run: `pnpm --filter @infinity-notes/frontend test -- --run && pnpm --filter @infinity-notes/frontend build && git diff --check`

Expected: all tests pass, production build succeeds, and no whitespace errors.

**Step 2: Commit the verified change**

```bash
git add packages/frontend/src/components/feed/feed-cover-row.tsx \
  packages/frontend/src/components/feed/feed-cover-row.test.tsx \
  packages/frontend/src/styles.css
git commit -m "feat: keep book titles visible on cover art"
```

**Step 3: Publish the existing verified frontend build to the production Pages branch**

Run: `pnpm exec wrangler pages deploy packages/frontend/dist --project-name infinity-notes --branch production`

**Step 4: Verify the custom domain**

Run: `curl --fail --silent https://ohmybeliefs.com/ | rg -o 'assets/index-[^\"]+\\.js' | head -1`

Expected: the custom domain serves the newly built asset bundle.
