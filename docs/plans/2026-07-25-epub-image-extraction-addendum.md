# EPUB Image Extraction Safety Addendum

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a deterministic, rights-safe bridge from Markdown image references to a private EPUB image inventory without extracting or publishing any unreferenced media.

**Architecture:** A Node ESM CLI will parse source Markdown with the shared `marked` image parser, resolve each real image token to an EPUB archive member, inspect the referenced bytes, and write only those members beneath an explicitly private root. Resolution prefers an `epub_member` frontmatter-relative path, permits a unique Unicode-normalized basename fallback, and fails closed on ambiguity, malformed references, unsafe archive structure, or unsupported bytes. The resulting manifest is permanently non-publishable and carries archive, occurrence, member, and extracted-file provenance for later human rights review.

**Tech Stack:** Node.js ESM, `node:test`, JSZip, existing image magic-byte utilities.

---

### Task 1: Specify extraction and resolution behavior

**Files:**
- Create: `scripts/book-rewrite/extract-epub-images.test.mjs`

1. Create synthetic EPUB fixtures with PNG, JPEG, and GIF members plus Markdown source fixtures.
2. Add failing tests for source-relative resolution, unique Unicode basename fallback, reference-style Markdown images, line provenance, deterministic reruns, and referenced-only extraction.
3. Add failing tests for duplicate basenames, case collisions, traversal members/references, symlink members, missing targets, HTML/fragment image references, and non-image Markdown links.
4. Run the focused suite and confirm failure because the CLI does not exist.

### Task 2: Implement the private extractor

**Files:**
- Create: `scripts/book-rewrite/extract-epub-images.mjs`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

1. Add JSZip as the minimal direct development dependency.
2. Implement mutually exclusive `--source-root`/`--include` and `--source-manifest` inputs plus required `--epub`, `--private-root`, and `--output`.
3. Reject `--publishable true`, any private root or output beneath an `assets/` segment, and unsafe/symlink/colliding archive members.
4. Resolve, inspect, hash, name, and extract referenced members only; write a deterministic schema with `publishable: false` and `rights_status: review-required`.
5. Run the focused test after each red-green cycle and then run the complete rewrite suite.

### Task 3: Document source discovery and rights boundaries

**Files:**
- Modify: `docs/book-rewrite-authoring.md`

1. Document private iCloud EPUB discovery without committing machine-specific paths.
2. Document the Fabric filename/label mismatch and NFC normalization for Great Mental Models source names.
3. Document that extraction grants no publication rights and requires separate human metadata review before projection into `assets/`.
4. Run repository verification, inspect for private path leakage, and commit the tracked implementation.
