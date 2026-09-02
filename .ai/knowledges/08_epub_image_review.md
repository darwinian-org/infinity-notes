<!-- ABOUTME: Explains how to review EPUB image extraction candidates and cover selection. -->
<!-- ABOUTME: Covers candidate roles, occurrence counts, and cover discovery ranking. -->

# EPUB cover and figure review

`extract-epub-images.mjs` creates a private review inventory. It never creates
publishable assets, changes a book's `meta.json`, or writes below `assets/`.
Every extracted record is permanently marked `"publishable": false` and
`"rights_status": "review-required"`.

## Candidate selection

Run the extractor against the licensed EPUB and the original Markdown source:

```bash
node scripts/book-rewrite/extract-epub-images.mjs \
  --epub /absolute/path/to/licensed-book.epub \
  --source-root /absolute/path/to/original-markdown \
  --include '**/*.md' \
  --private-root /absolute/path/to/private-image-source-inventory \
  --output /absolute/path/to/private-image-source-inventory/image-source-manifest.json
```

The resulting manifest distinguishes ordinary referenced images
(`"candidate_role": "figure"`) from cover candidates
(`"candidate_role": "cover"`). Cover candidates are discovered in this
deterministic order:

1. EPUB manifest items with the EPUB 3 `cover-image` property.
2. OPF `<meta name="cover" content="…">` declarations.
3. Images in a guide-declared cover page.

Candidates at the same level sort by their archive member path. The manifest's
`cover_candidates` list records the final one-based rank and the evidence that
caused each classification. Ranking is a review aid, not approval.

An EPUB with no Markdown image references may still produce a private,
cover-only inventory when it has a valid cover candidate. Such a manifest has
`"occurrence_count": 0`; it remains equally non-publishable. The extractor
rejects an inventory with neither Markdown figures nor a valid cover candidate.

## Reviewer checklist

For each proposed public cover or inline figure, record all of the following
in the book's private `book-build/image-review.json`:

- archive member and private inventory SHA-256;
- selected role (`cover` or `figure`) and reason it represents the book or
  explains the named note;
- explicit reproduction permission or license reference;
- useful alt text and a concise caption;
- for figures, the exact concept/thread and intended semantic placement;
- approval decision, reviewer, and review date.

Do not infer a permission from an EPUB filename, acquisition source, or a
cover's presence in the archive. A rejected or undecided candidate remains in
the private inventory and must not be referenced by public Markdown.

## Promoting an approved item

After a reviewer has approved a candidate, copy the hash-verified byte from the
private inventory into the book's `assets/` tree using a deliberate safe path.
Add explicit provenance, rights, and `"publishable": true` metadata to the
book's private image metadata, then regenerate
`book-build/image-manifest.json`. The generated manifest is the only public
asset allowlist.

For an approved cover, set the book metadata `coverImage` to that manifest
asset path. For an approved figure, add its alt text, caption, provenance, and
placement to the relevant section record before generating notes. Run the
normal image-manifest, note-validation, and publisher dry-run checks before
uploading. Never copy the extractor's private manifest or its `files/` tree
into a public book directory.
