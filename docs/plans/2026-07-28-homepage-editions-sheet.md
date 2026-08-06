# Homepage Editions and Bottom Sheet Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Consolidate Age of Thinking language editions in the homepage experience, replace the side drawer with a cover-led bottom sheet, and offer direct reading/chat hero actions.

**Architecture:** Add a frontend presentation grouping utility that preserves individual API books and routes while producing one primary feed card with edition metadata. Keep selection as a real edition ID so the sheet, reading link, and chat route always resolve to an existing book. Rework the existing `FeedDrawer` presentation rather than adding a second modal primitive.

**Tech Stack:** React, TypeScript, React Router, CSS, Vitest, Testing Library.

---

### Task 1: Define home-feed language presentation groups

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/feed-helpers.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/data/feed-helpers.test.ts`

**Step 1: Write failing tests**

Add a fixture containing both Age edition IDs. Assert that homepage presentation
books contain exactly one `age-of-thinking-en` primary record, expose `EN` and
`한국어` edition pills, and leave unrelated books untouched. Assert search
deduplicates the same group while still matching either language title.

**Step 2: Run focused data tests to verify they fail**

Run: `pnpm --filter @infinity-notes/frontend test -- src/data/book-enrichment.test.ts src/data/feed-helpers.test.ts`

Expected: FAIL because no presentation grouping exists.

**Step 3: Implement the minimal grouping utility**

Declare an editorial group definition in `book-enrichment.ts` with the English
Age ID as primary and both language labels. Add a pure helper returning
presentation books and group metadata; merge searchable fields from each
edition into the primary representation without changing raw `EnrichedBook`
records or API identifiers.

**Step 4: Run focused tests to verify they pass**

Run: `pnpm --filter @infinity-notes/frontend test -- src/data/book-enrichment.test.ts src/data/feed-helpers.test.ts`

Expected: PASS.

### Task 2: Use presentation books and edition pills in homepage surfaces

**Files:**
- Modify: `packages/frontend/src/pages/home.tsx`
- Modify: `packages/frontend/src/components/feed/feed-cover-row.tsx`
- Modify: `packages/frontend/src/components/feed/feed-drawer.tsx`
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Modify: `packages/frontend/src/components/feed/feed-cover-row.test.tsx`

**Step 1: Write failing component tests**

Assert feed/search render one Age card, that its language pills are discoverable,
and selecting `한국어` passes `age-of-thinking-ko` to the selected-book state.
Assert the drawer receives group editions and renders reading targets for the
chosen edition.

**Step 2: Run focused component tests to verify they fail**

Run: `pnpm --filter @infinity-notes/frontend test -- src/pages/home.test.tsx src/components/feed/feed-cover-row.test.tsx`

Expected: FAIL because cards/drawer have no edition UI.

**Step 3: Implement minimal homepage wiring**

Compute presentation books once after enrichment and use them for rows, search,
recommendation fallback, surprise, and related-book discovery. Keep `byId`
backed by raw editions. Pass edition options to cover cards and the drawer;
pill clicks must stop propagation so they choose an edition without opening an
incorrect card first.

**Step 4: Run focused component tests to verify they pass**

Run: `pnpm --filter @infinity-notes/frontend test -- src/pages/home.test.tsx src/components/feed/feed-cover-row.test.tsx`

Expected: PASS.

### Task 3: Convert the detail drawer to a bottom sheet

**Files:**
- Modify: `packages/frontend/src/components/feed/feed-drawer.tsx`
- Modify: `packages/frontend/src/styles.css`
- Test: `packages/frontend/src/pages/home.test.tsx`

**Step 1: Write failing drawer tests**

Assert the opened detail surface has a bottom-sheet label/handle, omits the
trail breadcrumb, renders the book cover image when available, and labels the
primary link `Read the Book`.

**Step 2: Run focused test to verify it fails**

Run: `pnpm --filter @infinity-notes/frontend test -- src/pages/home.test.tsx`

Expected: FAIL because the side drawer/trail and prior label remain.

**Step 3: Implement the minimal sheet markup and CSS**

Remove `trail` from the component API and markup. Add a visual handle and
cover thumbnail using `assetUrl`, with an accessible decorative treatment.
Position the surface at the viewport bottom with a vertical slide transform at
every breakpoint; retain scroll containment, Escape, scrim dismissal, and close
control. Make `Read the Book` the large solid action and `Stumble onward` the
compact outlined/text action.

**Step 4: Run focused test to verify it passes**

Run: `pnpm --filter @infinity-notes/frontend test -- src/pages/home.test.tsx`

Expected: PASS.

### Task 4: Add direct Read the Book and Chat hero actions

**Files:**
- Modify: `packages/frontend/src/components/feed/feed-hero.tsx`
- Modify: `packages/frontend/src/pages/book.tsx`
- Modify: `packages/frontend/src/components/chat/book-chat.tsx`
- Modify: `packages/frontend/src/components/chat/book-chat.test.tsx`
- Modify: `packages/frontend/src/pages/home.test.tsx`

**Step 1: Write failing tests**

Assert the hero contains `Read the Book` linking to `/books/:id` and `Chat`
linking to `/books/:id?chat=1`. Add a `BookChat` test proving its initial-open
prop opens the panel. Add a book-page test or a small pure query adapter test
that maps `?chat=1` to that prop.

**Step 2: Run focused tests to verify they fail**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/chat/book-chat.test.tsx src/pages/home.test.tsx`

Expected: FAIL because the hero still opens the drawer/surprise flow and chat
does not accept an initial-open value.

**Step 3: Implement minimal direct actions**

Use router links in the hero. Read `chat=1` with `useSearchParams` in `BookPage`
and pass `initiallyOpen` to `BookChat`; initialize widget state from that prop.
Do not add URL synchronization when a user manually closes chat.

**Step 4: Run focused tests to verify they pass**

Run: `pnpm --filter @infinity-notes/frontend test -- src/components/chat/book-chat.test.tsx src/pages/home.test.tsx`

Expected: PASS.

### Task 5: Verify and publish

**Files:**
- Modify: all files above

**Step 1: Run full frontend verification**

Run: `pnpm --filter @infinity-notes/frontend test -- --run && pnpm --filter @infinity-notes/frontend build && git diff --check`

Expected: all tests pass, build succeeds, no whitespace errors.

**Step 2: Commit**

```bash
git add packages/frontend/src/data packages/frontend/src/pages \
  packages/frontend/src/components/feed packages/frontend/src/components/chat \
  packages/frontend/src/styles.css
git commit -m "feat: refine homepage book discovery"
```

**Step 3: Deploy production build**

Run: `pnpm exec wrangler pages deploy packages/frontend/dist --project-name infinity-notes --branch production`

**Step 4: Verify the public domain**

Run: `curl --fail --silent https://ohmybeliefs.com/ | rg -o 'assets/index-[^\"]+\\.js' | head -1`

Expected: the public domain serves the newly generated bundle.
