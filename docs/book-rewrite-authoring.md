# Source-Grounded Book Rewrite Guide

Use this workflow for complete book-to-Infinity-Notes rewrites. The original
extracted Markdown is the evidence base. Existing notes, build artifacts, and
hard-coded generators are comparison material only.

## 1. Lock the source corpus

Generate `book-build/source-manifest.json` before reading or writing notes:

```bash
node scripts/book-rewrite/source-manifest.mjs \
  --root /absolute/path/to/original-markdown \
  --include 'epub_book-prefix_*.md' \
  --output /absolute/path/to/book/book-build/source-manifest.json
```

The manifest records deterministic file ordering, per-file hashes, the
aggregate corpus hash, byte and word counts, and extracted chapter metadata.
Classify each entry as front matter, substantive text, endnotes, bibliography,
or index during source normalization.

A changed corpus hash invalidates downstream chapter maps, example and concept
inventories, thread skeletons, section JSON, generated notes, and validation
reports. Regenerate and review them before continuing.

## 2. Perform a complete mapping read

Read every substantive source file. Produce:

- `book-build/chapter-map.md`
- `book-build/example-inventory.md`
- `book-build/concept-inventory.md`
- `book-build/thread-skeleton.md`
- `book-build/coverage-plan.md`

Do not derive these artifacts from the existing notes. Existing names may be
retained only after the source-derived graph is complete and independently
supports them.

Stop for editorial review before note writing. Canonical concept and thread
names established at this checkpoint are used by all later `[[links]]`.

## 3. Write source-grounded section records

Every named example and argument step carries a source locator containing the
source file, logical chapter, local section, and short exact excerpt when a
quotation is used. Paraphrases belong in synthesis and explanation fields,
never in quotation fields.

## 4. Generate, validate, and review

Validate section records against the source manifest before generating notes.
Then validate the completed Markdown graph for structure, links, hierarchy,
coverage, boilerplate, navigation accuracy, and deployment safety.

Generated content is not complete until root and top-level threads, central
concepts, and a chapter-stratified sample of the remaining notes pass editorial
review.

## 5. Keep deployment inputs narrow

Only publish `meta.json`, generated content notes, and explicitly supported
assets. Never publish:

- `notes/source/**`
- external raw source corpora
- `book-build/**`
- source manifests
- section JSON
- validation or editorial reports
