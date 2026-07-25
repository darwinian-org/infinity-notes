# Book Rewrite Image Authoring Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a deterministic, rights-aware image authoring and validation layer to the tracked book-rewrite pipeline without extracting source binaries or changing private example books.

**Architecture:** `image-manifest.mjs` inventories a private audit tree from binary signatures and author-supplied rights metadata; `assets/` is a verified projection of only approved records. Section JSON may reference publishable manifest assets through localized figure records, generation emits those records at explicit semantic placements, and final validation reconciles parser tokens, manifest bytes, and the complete upload allowlist. After verified assets upload, a compact runtime manifest is activated atomically under the exact book prefix; the worker serves only path/hash/MIME records in that active manifest and otherwise fails closed.

**Tech Stack:** Node.js ESM and built-in `node:test`, JSON section/build artifacts, POSIX-compatible Bash, Vitest integration tests.

---

## Contract decisions

- The image manifest CLI accepts `--root`, `--metadata`, and `--output`.
- The manifest root is a private audit inventory outside `assets/`; `assets/`
  contains only hash-identical `publishable: true` projections. The scaffold
  uploader uses the manifest as a strict allowlist and fails closed on drift.
- Metadata is keyed by safe path relative to the inventory root; every asset must have
  non-empty `provenance` and `rights` plus an explicit boolean `publishable`.
  The tool copies these values verbatim and never infers ownership, license,
  source, permission, or approval. Private `false` records remain auditable in
  the manifest, while section and final publish validation reject embedding
  them; a missing status fails closed.
- Supported raster signatures are PNG, JPEG, GIF, WebP, and AVIF. SVG and every
  unknown binary format fail closed. The template uploader and worker mirror
  this exact extension/MIME allowlist and reject unknown image MIME values,
  non-image values, and extension/MIME mismatches. Dimensions are recorded
  when a supported header exposes them without decoding pixels.
- A section image record has `asset`, `alt`, `caption`, `placement`, `kind`,
  `provenance`, and `rights`. `alt` and `caption` are locale-keyed objects.
  `kind` is `source-figure` or `editorial-diagram`.
- Valid concept placements are `after-synthesis`, `after-key-examples`, and
  `after-why-it-matters`; valid thread placements are `after-claim`,
  `after-argument`, and `after-sub-threads`.
- Generated Markdown uses one deterministic figure block:
  `![localized alt](assets/<path> "localized caption")`, followed by an italic
  caption containing kind, provenance, and rights. Regeneration derives it from
  section JSON, so figures remain stable rather than relying on edits to
  generated Markdown.
- Final discovery uses recursive `marked` tokens, and bilingual validation
  reconciles every opaque metadata comment one-to-one with its adjacent visible
  image token before comparing language trees.
- `validate-notes.mjs` keeps the source manifest in `--manifest` and accepts the
  image inventory separately as optional `--image-manifest`. With no image
  manifest, any publishable local image reference or asset is an error.
- For the bilingual Age rewrite, paired notes use the same asset and placement.
  Alt text and captions must exist in each tree's configured language; image
  binaries, provenance, rights, kind, placement, and figure order remain
  identical and are checked by SHA-256 plus generated metadata.
- Figure prose is single-line. Visible Markdown punctuation is escaped, and the
  generator commits the complete generated set through a same-filesystem
  sibling staging/backup transaction with rollback on rename failure.
- The uploader activates `_asset-manifest.json` only after all approved asset
  objects succeed. Empty activation revokes previous approvals. The worker
  denies missing/malformed manifests, unsafe or absent paths, and hash drift;
  asset responses are `private, no-store` so cache state cannot outlive rights.

### Task 1: Deterministic image manifest

**Files:**
- Create: `scripts/book-rewrite/image-manifest.test.mjs`
- Create: `scripts/book-rewrite/image-manifest.mjs`

1. Write failing CLI tests for deterministic ordering, hashes, byte counts,
   magic-byte MIME detection, dimensions, and verbatim metadata.
2. Run `node --test scripts/book-rewrite/image-manifest.test.mjs`; expect
   missing-script failures.
3. Implement the smallest recursive inventory and binary-header readers.
4. Run the test and confirm it passes.
5. Add failing cases for traversal metadata keys, symlinks, unsupported and SVG
   files, extension/signature mismatch, missing metadata, duplicate content, and
   case-insensitive path collision.
6. Implement fail-closed checks and rerun the test.

### Task 2: Section image schema and validation

**Files:**
- Modify: `scripts/book-rewrite/section-schema.json`
- Modify: `scripts/book-rewrite/validate-sections.test.mjs`
- Modify: `scripts/book-rewrite/validate-sections.mjs`

1. Add failing tests for a valid localized record reconciled against
   `--image-manifest`.
2. Add failing tests for absent assets, external/data/traversal references,
   blank or missing locale alt/caption, weak alt, invalid kind/placement, and
   provenance/rights drift.
3. Run the focused suite and observe the expected failures.
4. Extend validation and CLI parsing with optional `--image-manifest` and
   `--language`, requiring both whenever images exist.
5. Extend the JSON schema to document exactly the validated structure.
6. Run the focused and complete rewrite suites.

### Task 3: Deterministic figure generation

**Files:**
- Modify: `scripts/book-rewrite/gen-book.test.mjs`
- Modify: `scripts/book-rewrite/gen-book.mjs`

1. Write failing tests that place concept and thread figures at their requested
   boundaries, localize fields from `config.meta.language`, encode safe asset
   paths, include captions/provenance/rights, and produce byte-identical output
   across repeated generation.
2. Run the focused test and observe missing figures.
3. Implement a shared figure renderer and explicit placement hooks.
4. Reject invalid or missing localized fields before output replacement.
5. Run focused and complete rewrite suites.

### Task 4: Final note and asset validation

**Files:**
- Modify: `scripts/book-rewrite/validate-notes.test.mjs`
- Modify: `scripts/book-rewrite/validate-notes.mjs`

1. Add failing tests for broken references, unmanifested publish assets,
   unreferenced/orphan assets, weak alt, external/data/traversal sources,
   manifest SHA/byte/MIME drift, and per-note/aggregate image metrics.
2. Run the focused suite and observe failures for missing behavior.
3. Parse standard Markdown image references, safely normalize `assets/` paths,
   inspect current asset bytes by signature, and reconcile both directions.
4. Add structured issue codes and `image_counts` plus per-note `images`.
5. Run focused and complete rewrite suites.

### Task 5: Upload hardening and authoring policy

**Files:**
- Modify: `packages/create-infinity-notes/src/integration.test.ts`
- Modify: `packages/create-infinity-notes/template/upload.sh`
- Modify: `packages/create-infinity-notes/template/README.md`
- Modify: `packages/worker/src/assets.test.ts`
- Modify: `packages/worker/src/index.ts`
- Modify: `docs/book-rewrite-authoring.md`

1. Extend the executable integration fixture with uppercase and mixed-case
   image extensions; assert their uploaded MIME types.
2. Run the package test and observe the case-sensitive failure.
3. Validate all approved binaries before upload, then atomically activate a
   compact path/hash/MIME manifest after asset success.
4. Require the worker route to authorize and hash-check against the current
   manifest, deny missing/malformed manifests, and return `private, no-store`.
5. Cover public-to-private, removed, newly approved, and missing-manifest
   lifecycle behavior without relying on deletion of stale remote bytes.
6. Document the manifest workflow, safe rights policy, figure schema, and Age
   bilingual parity contract.
7. Run package, rewrite, and full repository verification.

### Task 6: Review and commit

1. Inspect `git diff --check` and the complete diff for private-path leakage,
   invented provenance, unsafe path acceptance, and unrelated changes.
2. Run `pnpm test:book-rewrite`.
3. Run `pnpm --filter create-infinity-notes test`.
4. Build note-processor if required, then run `pnpm test`.
5. Commit the logical tracked changes with a book-rewrite image-authoring
   message. Do not deploy and do not modify private examples.
