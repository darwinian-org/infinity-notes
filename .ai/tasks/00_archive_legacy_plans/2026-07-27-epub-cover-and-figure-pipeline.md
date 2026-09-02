# EPUB Cover and Figure Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Publish authorized EPUB covers as book-level assets, render them on My Beliefs, and add a private, review-first EPUB figure-selection workflow.

**Architecture:** Extend `BookMeta` with an optional manifest-backed cover path. The frontend resolves it through the existing Worker asset route and retains typographic fallback. EPUB inspection remains private; a cover candidate and representative figure inventory are explicitly approved before copying any file to public assets.

**Tech Stack:** TypeScript/React, Cloudflare Worker/R2, Node.js, JSZip, Vitest, Node test runner.

---

### Task 1: Add book-level cover metadata and validation

**Files:**
- Modify: `packages/note-processor/src/index.ts`
- Modify: `packages/worker/src/indexer.ts`
- Test: `packages/worker/src/index.test.ts`

1. Write failing tests for a valid optional `coverImage` and invalid traversal/external paths.
2. Extend the metadata schema with `coverImage?: string` and validate it as an `assets/` relative path.
3. Preserve the metadata field during rebuild/catalog generation.
4. Run worker and note-processor tests.
5. Commit: `feat: support manifest-backed book covers`.

### Task 2: Render approved covers in the feed

**Files:**
- Modify: `packages/frontend/src/components/feed/feed-cover-row.tsx`
- Modify: `packages/frontend/src/styles.css`
- Test: `packages/frontend/src/components/feed/feed-cover-row.test.tsx`

1. Write a failing test proving a `coverImage` renders through `assetUrl`, and absent cover metadata retains the typographic face.
2. Render an accessible cover `<img>` beneath the existing interaction overlay only when `coverImage` is present.
3. Add resilient `onError` fallback to the typographic cover.
4. Run the focused frontend tests and build.
5. Commit: `feat: render book cover assets in feed`.

### Task 3: Identify EPUB cover candidates privately

**Files:**
- Modify: `scripts/book-rewrite/extract-epub-images.mjs`
- Test: `scripts/book-rewrite/extract-epub-images.test.mjs`
- Create: `docs/book-rewrite-image-review.md`

1. Add failing fixtures for EPUB OPF cover metadata and cover-page image markup.
2. Extend the private inventory schema with `candidate_role` (`cover` or `figure`) and deterministic cover-candidate ranking.
3. Keep every extracted record permanently `publishable: false`.
4. Document how a reviewer approves a cover/figure by copying it into public assets and creating manifest metadata.
5. Run the extractor test suite.
6. Commit: `feat: identify private EPUB cover candidates`.

### Task 4: Curate per-book approval inputs

**Files:**
- Create: `examples/<book>/book-build/image-review.json` (private/ignored)
- Modify: `examples/<book>/meta.json` (private/ignored)
- Modify: `examples/<book>/book-build/image-manifest.json` (private/ignored)

1. Extract EPUB inventories without publishing image bytes.
2. Select exactly one cover candidate per authorized book and a small set of representative explanatory figures.
3. Record provenance, source location, alt text, caption, intended note placement, and approval decision.
4. Copy only approved assets into `assets/`, update the public manifest, and add `coverImage` metadata.
5. Validate no unapproved/private item appears in a public manifest.

### Task 5: Publish and verify sequentially

**Files:**
- Modify: `scripts/book-rewrite/publish-book.sh`
- Test: `scripts/book-rewrite/publish-book.test.mjs`

1. Add a failing test that cover assets require an approved manifest entry.
2. Verify the publisher uploads approved assets, activates the manifest atomically, and supports an empty/revoked cover set.
3. For each book: dry run, inspect inventory, apply sequentially, rebuild, verify cover endpoint and feed fallback.
4. Run `pnpm verify` and full rewrite-pipeline tests.
5. Commit: `feat: publish approved covers and figures safely`.
