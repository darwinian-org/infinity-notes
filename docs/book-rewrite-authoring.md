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

Validate section records before generation:

```bash
node scripts/book-rewrite/validate-sections.mjs \
  --manifest /absolute/path/to/book/book-build/source-manifest.json \
  --dir /absolute/path/to/book/book-build/sections
```

Evidence records use this shape:

```json
{
  "file": "epub_book_008_chapter.md",
  "chapter_index": 8,
  "section": "Local source heading",
  "quote": "Exact short excerpt from the source.",
  "quote_sha256": "SHA-256 of the whitespace-normalized excerpt"
}
```

Quotes are normalized only for CRLF and runs of Unicode whitespace. Punctuation
and letter case remain significant. A translated quotation must be labeled as
a translation and retain a locator to the original-language source. When no
useful quotation exists for a thread step, use an empty quote and do not invent
one.

## 4. Generate, validate, and review

Validate section records against the source manifest before generating notes.
Then validate the completed Markdown graph for structure, links, hierarchy,
coverage, boilerplate, navigation accuracy, and deployment safety.

All concepts and threads—including root and part-level threads—live in validated
section JSON and use the same rich schema. `book-config.json` names the
`root_thread` and supplies only book metadata plus complete Welcome/About
context. Legacy string-only thread points are rejected.

Generate only after section validation passes:

```bash
node scripts/book-rewrite/gen-book.mjs \
  /absolute/path/to/book/book-build/book-config.json
```

The generator builds output in a staging directory and validates its complete
configuration before replacing generated concepts, threads, Welcome, About, or
metadata. It preserves `notes/source/`, although that directory is never a
deployment input.

Validate the generated Markdown before editorial review or deployment:

```bash
node scripts/book-rewrite/validate-notes.mjs \
  --book /absolute/path/to/book \
  --manifest /absolute/path/to/book/book-build/source-manifest.json \
  --report /absolute/path/to/book/book-build/validation-report.json
```

The command exits non-zero when it finds duplicate titles, unresolved links,
missing `Welcome.md` or `About.md`, missing or cyclic thread parents, orphan
concepts, missing required sections, invalid or directory-inconsistent note
types, publishable Markdown outside the recognized navigation, concept, and
thread locations, filename/title drift, stale Welcome/About counts or About
inventories, unknown or uncovered source chapters, or known legacy-generator
boilerplate.

`validation-report.json` records every error and warning, per-note word,
heading, source-chapter, and outbound-link metrics, aggregate resolved and
unresolved link counts, substantive source coverage, and a final `status`.
Private Markdown found under `notes/source/` produces a publishing-risk warning
even though the tracked upload template excludes that tree.

Generated content is not complete until root and top-level threads, central
concepts, and a chapter-stratified sample of the remaining notes pass editorial
review.

## 5. Validate bilingual semantic parity

For a bilingual book, keep the same relative note slug in both language trees.
Titles and prose are localized, while filenames, thread `parent` values, and
wikilink targets remain stable identifiers. Run the parity gate after each
language tree passes `validate-notes.mjs`:

```bash
node scripts/book-rewrite/validate-bilingual.mjs \
  --source-language ko \
  --source-notes /absolute/path/to/book/ko/notes \
  --target-language en \
  --target-notes /absolute/path/to/book/en/notes \
  --report /absolute/path/to/book/book-build/bilingual-validation.json
```

The validator treats missing paired notes and mismatches in `type`, `parent`,
`source_chapter`, concept/thread wikilink targets, or thread argument-step count
as errors. It also requires localized type-specific headings. The built-in
English concept headings are `Key Examples`, `Why It Matters`, and
`Source References`; English threads use `The Argument` and `Source References`.
Korean concepts use `핵심 사례`, `왜 중요한가`, and `출처`; Korean threads use
`논증` and `출처`.

The source and target note roots must both exist, be directories, contain at
least one Markdown note, and resolve to different paths. Source and target
language identifiers must also differ (case-insensitively). These are CLI input
invariants: a violation exits non-zero with a specific error and does not write
or replace the requested report. A structurally valid comparison always writes
the report, including when parity errors make its final status `failed`.

Label translated block quotations with `translation` or `번역`, and place an
explicit `Original-language evidence: ...` or `원문 근거: ...` locator within
the following lines. The locator points back to the original-language file and
section; translated wording is not itself source evidence.

Two parity heuristics produce warnings rather than automatic failures:

- a body-size ratio greater than `2.5`;
- target semantic-section coverage below `60%` of the source.

Semantic-section coverage compares substantive Markdown blocks inside paired
localized sections: Key Examples/핵심 사례 and Why It Matters/왜 중요한가 for
concepts, and The Argument/논증 for threads. It is directional because the
source-language tree is the evidence-bearing baseline. A block is a
blank-line-delimited paragraph or list step with at least ten non-whitespace
content characters after Markdown markers are removed. The heuristic catches a
translation that preserves filenames, links, and headings while dropping most
examples or argument development; it does not claim to measure translation
quality.

Every heuristic warning requires editorial sign-off because language density
and legitimate paragraph restructuring vary. The JSON report sets
`editorial_sign_off_required` when warnings exist and records both heuristics in
paired per-note metrics so the editor can assess the underlying counts.

## 6. Keep deployment inputs narrow

Only publish `meta.json`, generated content notes, and explicitly supported
assets. The tracked uploader inventories Markdown with:

```bash
find notes -type f -name '*.md' ! -path 'notes/source/*'
```

Never publish:

- `notes/source/**`
- external raw source corpora
- `book-build/**`
- source manifests
- section JSON
- validation or editorial reports
