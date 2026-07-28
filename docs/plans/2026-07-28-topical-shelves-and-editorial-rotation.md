# Topical Shelves and Editorial Rotation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give every catalogued book a clear topical shelf and add a deterministic editorial recommendation rotation to the My Beliefs hero.

**Architecture:** Keep curation in `book-enrichment.ts`, where the feed already stores shelf, essence, and kindred data. Add a schedule selector independent of user behavior, then have `HomePage` consume it instead of the existing date-hash selection. Cover rendering remains optional and manifest-backed.

**Tech Stack:** React, TypeScript, Vitest, existing feed helpers and enrichment overlay.

---

### Task 1: Normalize curated topical shelves

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`
- Modify: `packages/frontend/src/pages/home.tsx`
- Test: `packages/frontend/src/pages/home.test.tsx`

1. Write failing tests asserting each known catalogued book has one of the five topical shelves and none resolves to `uncategorized`.
2. Replace legacy cluster definitions and assignments with the approved five shelves.
3. Remove the unsorted shelf from row order; retain a defensive fallback only for unknown future metadata.
4. Run focused data/home tests and frontend build.
5. Commit: `feat: organize feed into topical shelves`.

### Task 2: Add editorial recommendation rotation

**Files:**
- Modify: `packages/frontend/src/data/feed-helpers.ts`
- Modify: `packages/frontend/src/data/feed-helpers.test.ts`
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/pages/home.tsx`
- Test: `packages/frontend/src/pages/home.test.tsx`

1. Write failing tests for an ordered date-window schedule, missing-book fallback, and stable editorial reason.
2. Add a small curated schedule with explicit start dates, book IDs, and recommendation copy.
3. Implement deterministic schedule selection and replace `dailyBook` in the hero selection.
4. Render the editorial reason near the hero without altering search/drawer interactions.
5. Run frontend tests and production build.
6. Commit: `feat: add editorial feed rotation`.

### Task 3: Create original covers for Age and Nexus

**Files:**
- Create: `examples/age-of-thinking/assets/cover.png` (private until manifest-backed)
- Create: `examples/nexus/assets/cover.png` (private until manifest-backed)
- Modify: corresponding metadata and image manifests (private/ignored)

1. Generate two original, non-derivative editorial covers: Age evokes five Greek thinking tools; Nexus evokes information networks and truth.
2. Review visual legibility at feed-card aspect ratio.
3. Add approved cover-only manifest records, user-authorized provenance, and `coverImage` metadata.
4. Validate hashes/MIME/path rights and verify feed fallback/image mode locally.
5. Publish only after the shared cover runtime is deployed.
