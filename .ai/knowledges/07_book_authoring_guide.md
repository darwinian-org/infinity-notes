<!-- ABOUTME: Guides a complete source-grounded book rewrite into Infinity Notes. -->
<!-- ABOUTME: Covers extraction, generation, required headings, validation, and review. -->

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

## 4. Extract referenced EPUB images into a private review inventory

Locate the licensed EPUB independently from the extracted Markdown. On macOS,
an EPUB stored in iCloud Drive may be visible in Finder while its local file is
beneath the user's `Library/Mobile Documents/com~apple~CloudDocs` tree. Confirm
that the file is downloaded locally before extraction. Record its SHA-256 in
the private build record; do not commit its path, title-derived iCloud path, or
binary.

Do not assume the visible book label and source filename are identical. In
particular, a Fabric of Reality source may use a shortened display label while
the Markdown corpus uses the `fabric-of-reality` identifier. Match the EPUB to
the intended corpus through reviewed metadata and hashes, not a fuzzy title
guess. Great Mental Models archive members and Markdown references may use
composed or decomposed Unicode. The extractor compares member names in Unicode
NFC while preserving the original EPUB and source names; do not rename source
files merely to make matching convenient.

When an extracted Markdown file knows its original content-document member,
record that member in frontmatter:

```yaml
epub_member: OEBPS/Text/chapter-01.xhtml
```

The extractor then resolves image paths relative to that member. Without this
metadata, it permits only an exact archive-root match or a unique,
Unicode-normalized basename match. An ambiguous or missing match fails closed.

Run extraction with either a Markdown root/include pair:

```bash
node scripts/book-rewrite/extract-epub-images.mjs \
  --epub /path/to/licensed-book.epub \
  --source-root /path/to/original-markdown \
  --include '**/*.md' \
  --private-root /path/to/private-book-build/image-source-inventory \
  --output /path/to/private-book-build/image-source-inventory/image-source-manifest.json
```

or replace `--source-root` and `--include` with
`--source-manifest /path/to/source-manifest.json`.

Only EPUB members referenced by real Markdown image tokens are extracted.
Reference-style images are supported; ordinary links are not treated as
images. HTML image elements, HTML or fragment targets, malformed image syntax,
traversal, symlinks, case collisions, missing members, ambiguous basenames,
unsupported bytes, and extension/signature mismatches are rejected. The
deterministic manifest records the archive hash, source file and line, original
reference, archive member, safe private filename, MIME, dimensions, byte count,
and SHA-256.

Extraction does **not** establish a license or permission to publish. Every
record is forced to `publishable: false` and
`rights_status: review-required`; the CLI refuses output beneath any `assets/`
directory. Use a dedicated private root because each successful run replaces
that inventory transactionally so removed references cannot leave stale media.
The first run writes an extractor ownership record; later runs refuse to replace
a directory without that exact schema. Canonical-path checks reject `assets/`
aliases, a manifest in the reserved private `files/` directory, and any overlap
between the replaceable inventory and the immutable EPUB or Markdown sources.
Keep this source inventory private. A human must separately document provenance
and rights before any approved byte is copied into the publication inventory
described next. Never deploy directly from the extraction output.

## 5. Inventory publishable images

The platform serves standard Markdown images from a book's `assets/` tree.
Before a rewrite references any image, create explicit metadata keyed by its
safe path relative to that tree:

```json
{
  "assets": {
    "chapter-01/figure.png": {
      "provenance": "Original figure in Chapter 1, extracted from the licensed EPUB",
      "rights": "Included under the publisher's documented reproduction permission",
      "publishable": true
    }
  }
}
```

Never infer provenance or rights from a filename, visual appearance, or public
availability. Commercial-book, library, LibGen, Z-Library, Anna's Archive, and
other acquisition provenance defaults to private and not publishable unless a
separate, explicit permission or license is documented. If permission is
unknown, set `"publishable": false` and omit the image from publishable notes.
The manifest still inventories and hashes private media for provenance audits,
but section and final-note validation prohibit embedding it. The CLI requires
an explicit boolean; an absent status is never promoted implicitly. SVG and
unrecognized binaries fail closed. The uploader and runtime worker independently
enforce the same exact extension/MIME pairs: PNG, JPEG (`.jpg` or `.jpeg`), GIF,
WebP, and AVIF. SVG, unknown `image/*` types, non-image MIME values, and
extension/MIME mismatches are rejected.

Generate the deterministic inventory:

```bash
node scripts/book-rewrite/image-manifest.mjs \
  --root /absolute/path/to/book/book-build/image-inventory \
  --metadata /absolute/path/to/book/book-build/image-metadata.json \
  --output /absolute/path/to/book/book-build/image-manifest.json
```

The manifest detects MIME from magic bytes rather than extensions and records
hashes, bytes, available dimensions, provenance, and rights. It rejects
symlinks, unsafe paths, duplicate content, case-insensitive path collisions,
missing metadata, and extension/signature mismatches.

Keep this inventory outside `assets/`: it may contain both approved and private
media. Copy only records with `publishable: true` into the same relative path
under `assets/`. The uploader treats the image manifest as the publish
allowlist, verifies the complete `assets/` inventory plus every byte count and
SHA-256, and fails closed on a missing, stale, extra, modified, or private file.
`publishable: false` records remain hash-auditable in the private inventory but
are never upload inputs. Once every approved binary upload succeeds, the
uploader atomically replaces the compact runtime `_asset-manifest.json` beneath
the exact book prefix. That activation file contains only approved path,
SHA-256, and MIME records; an empty activation immediately revokes all prior
assets without depending on remote object deletion.

The worker treats the active runtime manifest—not object existence—as the
authorization boundary. A missing or malformed manifest, absent path, unsafe
path, hash mismatch, or invalid MIME record returns 404. Asset responses use
`Cache-Control: private, no-store`, so removing approval takes effect on the
next request even when stale bytes remain in R2.

Section records may include images on concepts or threads:

```json
{
  "asset": "chapter-01/figure.png",
  "alt": {
    "en": "A diagram contrasts the model with the territory",
    "ko": "도식은 모형과 실제 영역을 대비한다"
  },
  "caption": {
    "en": "The chapter's central distinction.",
    "ko": "이 장의 핵심 구분."
  },
  "placement": "after-synthesis",
  "kind": "source-figure",
  "provenance": "Original figure in Chapter 1, extracted from the licensed EPUB",
  "rights": "Included under the publisher's documented reproduction permission"
}
```

Allowed kinds are `source-figure` and `editorial-diagram`. Concept placements
are `after-synthesis`, `after-key-examples`, and
`after-why-it-matters`; thread placements are `after-claim`,
`after-argument`, and `after-sub-threads`. Validate localized fields and
manifest reconciliation with:

```bash
node scripts/book-rewrite/validate-sections.mjs \
  --manifest /absolute/path/to/book/book-build/source-manifest.json \
  --dir /absolute/path/to/book/book-build/sections \
  --image-manifest /absolute/path/to/book/book-build/image-manifest.json \
  --language en
```

The generator owns figure Markdown. Add or move a figure by editing its section
record, never by patching generated notes.

## 6. Generate, validate, and review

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

The generator builds a complete `notes/` tree and `meta.json` in a sibling
staging directory on the book filesystem. It preflights the replacement, moves
the previous generated set to a sibling backup, and rolls the whole set back if
any commit rename fails. This prevents a cross-device rename or mid-commit
failure from leaving mixed old and new notes. It preserves `notes/source/`,
although that directory is never a deployment input.

If the rollback itself cannot restore a backup rename, the generator preserves
the sibling `.book-id-rewrite-backup-*` directory instead of cleaning it up and
reports its absolute path in the error. Treat that path as recovery material;
do not rerun generation until the prior `notes/` and `meta.json` have been
restored or the backup has been copied aside.

If the new notes and metadata commit successfully but old-backup cleanup fails,
the generator returns `committed_with_backup_cleanup_warning`, keeps and reports
the backup path, and exits successfully. This state means the new generation is
live and only cleanup remains; it is distinct from a failed commit or rollback.

Validate the generated Markdown before editorial review or deployment:

```bash
node scripts/book-rewrite/validate-notes.mjs \
  --book /absolute/path/to/book \
  --manifest /absolute/path/to/book/book-build/source-manifest.json \
  --image-manifest /absolute/path/to/book/book-build/image-manifest.json \
  --language en \
  --report /absolute/path/to/book/book-build/validation-report.json
```

`--language` defaults to `en`; set it to `ko` for a Korean tree. English and
Korean use localized required headings for concept, thread, Welcome, and About
notes. Korean navigation headings are `읽기 경로`, `출처`, `집필 방법`, `개념`,
and `논증 구조`, in addition to the concept/thread headings described below.

### Required headings for the primary gate

`validate-notes.mjs` is the gate every book must pass. Its English requirements
are:

| Note type | Required headings, in order |
| --- | --- |
| concept | `Examples in the Book`, `Boundaries and Common Confusions`, `Why the Book Needs It`, `Source References` |
| thread | `How the Argument Works`, `Evidence and Cases`, `Limits and Counterpressure`, `What Follows`, `Connections`, `Source References` |
| `Welcome` | `Reading Paths` |
| `About` | `Source`, `Method`, `Concepts`, `Thread Organization` |

All concept and thread sections above except `Source References` are decoder
sections and carry the decoder realization requirements. `Failure Modes` is an
optional additional concept section.

> **Do not confuse these with the bilingual parity headings.** The separate
> `validate-bilingual.mjs` tool requires a different and older set (`Key
> Examples`, `Why It Matters`, `The Argument`). The two validators genuinely
> disagree today; `validate-notes.mjs` is the gate that governs publication, so
> author against the table above. The divergence is tracked as a code defect,
> not a documentation choice.

Each note may declare two stable identifiers:

```yaml
title: "Conceptual Blending"
slug: "개념적 혼성"
canonical_slug: "concepts/개념적 혼성"
```

`title` and the H1 are display text and may be localized. `slug` is the exact
filename stem; `canonical_slug` is the exact path relative to `notes/` without
`.md`. Omitting either field derives that value from the path. When both are
present, their separate filename and relative-path contracts guarantee that
they identify the same note; they are not literal string aliases because the
canonical value includes `concepts/` or `threads/`. Slugs may contain Unicode
and interior spaces. The validator URL-decodes identifiers once before its
safety checks. It rejects malformed percent escapes; encoded separators or
traversal; separators in the short form; dot segments; trailing dots or spaces
in any segment; control characters; URL fragments or queries; filesystem-
reserved punctuation; and Windows device stems such as `CON`, `NUL`, `COM1`,
or `LPT1`, including forms with extensions.

Duplicate detection uses a portable collision key: one safe URL decode for
slugs, Unicode NFC normalization, and case folding. Slugs, canonical paths,
and localized titles that differ only by case or composed/decomposed Unicode
therefore fail before publication, while reports retain their original display
forms.

Wikilink targets, thread `parent` values, orphan checks, and Welcome/About
inventories resolve through these stable identifiers rather than localized
titles. This permits a bilingual pair to retain Korean graph identifiers while
presenting natural Korean and English titles. Localized titles must still be
unique within one tree.

The command exits non-zero when it finds duplicate titles or slugs, unsafe or
path-mismatched slugs, unresolved links,
missing `Welcome.md` or `About.md`, missing or cyclic thread parents, orphan
concepts, missing required sections, invalid or directory-inconsistent note
types, publishable Markdown outside the recognized navigation, concept, and
thread locations, stale Welcome/About counts or About
inventories, unknown or uncovered source chapters, or known legacy-generator
boilerplate. When images are present, it also rejects broken, external,
`data:`, and traversal references; weak alt text; unmanifested or unreferenced
publish assets; and hash, byte, or MIME drift.

`validation-report.json` records every error and warning, per-note word,
heading, source-chapter, and outbound-link metrics, aggregate resolved and
unresolved link counts, substantive source coverage, and a final `status`.
Private Markdown found under `notes/source/` produces a publishing-risk warning
even though the tracked upload template excludes that tree.

Image discovery uses the same `marked` parser family as the frontend rather
than regular-expression matching. Inline, full-reference, collapsed-reference,
shortcut-reference, nested, and escaped Markdown forms therefore receive the
same external/data/traversal and manifest checks as rendered notes.

Generated content is not complete until root and top-level threads, central
concepts, and a chapter-stratified sample of the remaining notes pass editorial
review.

## 7. Validate bilingual semantic parity

For a bilingual book, keep the same short and canonical slug in both language
trees. Titles, H1s, and prose are localized, while filenames, thread `parent`
values, and wikilink targets remain stable identifiers. Run the parity gate
after each language tree passes `validate-notes.mjs` with its own `--language`:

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

For the bilingual *Age of Thinking* rewrite, paired language notes use the same
asset path, kind, and placement. Each note renders alt text and caption for its
configured language (`meta.language`), so both `en` and `ko` entries must be
authored before generation. The binary, provenance, and rights records are
shared and remain byte-for-byte identical across the paired trees. A translated
caption does not change or replace the original provenance or rights basis.
Generated figures carry opaque machine-readable metadata alongside visible
Markdown. `validate-bilingual.mjs` compares figure order, asset, kind,
placement, provenance, rights, localized-text presence, and SHA-256 binary
identity. The gate fails if either language binary is missing or differs.

Figure fields must remain single-line. The generator escapes Markdown brackets,
parentheses, emphasis characters, and backslashes in visible alt/caption and
provenance text; multiline values are rejected by section validation before
generation.

## 8. Keep deployment inputs narrow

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
