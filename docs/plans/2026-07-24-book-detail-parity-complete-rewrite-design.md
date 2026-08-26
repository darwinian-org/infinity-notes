# Book Detail Parity Complete Rewrite Design

**Date:** 2026-07-24
**Status:** Approved direction
**Reference standard:** `examples/nexus/` for intellectual depth and graph structure, with stricter source-verification rules

## Goal

Completely rewrite every under-detailed book from its original extracted
Markdown, producing source-grounded Infinity Notes that meet or exceed the
detail level of Nexus without inheriting Nexus's sourcing and planning drift.

The seven unique rewrite targets are:

1. `sapiens`
2. `homo-deus`
3. `fabric-of-reality`
4. `great-mental-models` (four source volumes, one published collection)
5. `narrative-and-numbers`
6. `surfaces-and-essences`
7. `age-of-thinking` (English and Korean)

`surfaces-and-essences-next` is not a separate editorial target. Its book
content is byte-identical to `surfaces-and-essences`; it is a preview/runtime
wrapper and must consume the canonical rewritten content.

## Decision

Use a complete source-grounded rewrite, not incremental expansion of the
current note bodies.

The current inventories and thread trees may be consulted as hypotheses, but
they are not authoritative inputs. Each book must repeat the mapping read,
concept selection, argument reconstruction, and note-writing process from the
original Markdown. Existing note names may be retained only when the new source
analysis independently supports them.

This approach costs more than enriching the current prose, but it avoids three
failure modes found in the audit:

- current notes reproduce generator boilerplate rather than book-specific
  reasoning;
- current thread trees omit premises, evidence, objections, and transitions;
- current source references often point only to coarse extraction slices and
  do not demonstrate that the source chapter was read during note writing.

## Verified Source Corpus

All required source corpora exist locally and were checked on 2026-07-24. Every
matched file is non-empty.

| Target | Original Markdown root and pattern | Files | Words | Corpus SHA-256 |
|---|---|---:|---:|---|
| Sapiens | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/harari/06_raw_data/epub_2026-03-22_sapiens_*.md` | 34 | 143,473 | `eb4b8dc2fa2b6fdec8b41918acd70476ec44c2ddc21f2bc826df9f585fdb0c86` |
| Homo Deus | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/harari/06_raw_data/epub_2026-03-22_homo-deus_*.md` | 33 | 146,462 | `0863a1f25bf48b386773cc41a16216415bb3b0cef193cd4ac568071dbe150843` |
| The Fabric of Reality | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/deutsch/06_raw_data/epub_2026-04-15_fabric-of-reality_*.md` | 25 | 135,298 | `78f21d1d40b5b69cc9fccc09a8b7a6b07b274ee0966936a23e562df203f6b451` |
| Great Mental Models, Vol. 1 | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol1_*.md` | 78 | 44,901 | `c9b26028d607602557e647225fd23064634f71db3295a9fcc03b6893d8b0db31` |
| Great Mental Models, Vol. 2 | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol2_*.md` | 107 | 93,577 | `64102fb3fc2e4fabc6037b49885f7ac354b2ae50faf30aabb087987736ee951b` |
| Great Mental Models, Vol. 3 | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol3_*.md` | 90 | 86,306 | `87bdff7902149804ac2eb637f1b6b6eba62a906c165c8fccdb246805ab4486b7` |
| Great Mental Models, Vol. 4 | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/mental-models/06_raw_data/epub_2026-04-15_great-mental-models-vol4_*.md` | 76 | 100,268 | `1953b8baaefd00801067d95c9107d8b6d1d760b092aa7dc9571e41bac9a861e0` |
| Narrative and Numbers | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/damodaran/06_raw_data/epub_2026-04-15_narrative-and-numbers_*.md` | 24 | 92,185 | `2fa0e47757e9a36e6207c53927277ff904bf521a82aa280cbbd99c497f0d8a92` |
| Surfaces and Essences | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/hofstadter/06_raw_data/epub_2026-04-15_surfaces-and-essences_*.md` | 25 | 322,676 | `14e906b458deefab5932c802d161d4673d202e3bceb54c2acc2aaf3ddfc06d33` |
| The Age of Thinking | `/Users/pureicis/dev/personal-assistant/v1_1/refineries/yg-kim/06_raw_data/epub_2026-04-15_age-of-thinking_*.md` | 33 | 78,243 | `15b7f309f22462ab3e1c67c140463b138cf8d8e561719b0870a0d62219a89bd1` |

The corpus hashes are audit snapshots, not permanent constants. Every rewrite
run must generate a fresh `book-build/source-manifest.json` containing each
matched file's relative path, byte length, SHA-256, extracted title, and
frontmatter chapter index. A changed corpus must invalidate downstream
artifacts until the mapping pass is rerun.

## Rewrite Architecture

### Stage 0: Repository-local quality tooling

Build the rewrite and validation pipeline in
`/Users/pureicis/dev/infinity-notes/scripts/book-rewrite/` before rewriting
any book. The existing authoring implementation in
`/Users/pureicis/dev/infinity-notes-skills/skills/author-notes/` is read-only
reference material; this project does not modify the skills repository.

The tooling must:

- generate and validate `source-manifest.json`;
- reject empty source files, duplicate chapter indexes, and untracked corpus
  changes;
- validate planning artifacts against the manifest;
- reject legacy string-only thread points;
- preserve descriptive source references in generated Markdown;
- validate the generated Markdown graph, not just section JSON;
- check unique titles, resolvable links, thread-parent cycles, orphan concepts,
  navigation counts, and source coverage;
- report unsupported or unverified quotations;
- support a bilingual parity manifest for Age of Thinking.
- make the deployment inventory explicit and exclude `notes/source/**`,
  `book-build/**`, source manifests, and section JSON from publication.

### Stage 1: Source normalization

Classify every source file as front matter, substantive chapter/section, notes,
bibliography, or index. Preserve the original source identifier while assigning
a stable logical chapter identifier and reader-facing title.

Do not treat title pages, copyright pages, tables of contents, indexes, or
publisher metadata as conceptual evidence. Endnotes and bibliographies may
verify references but do not count as standalone chapter coverage.

### Stage 2: Full mapping read

Read every substantive source file and create:

- `book-build/source-manifest.json`
- `book-build/chapter-map.md`
- `book-build/example-inventory.md`
- `book-build/concept-inventory.md`
- `book-build/thread-skeleton.md`
- book-specific supporting maps where required

The chapter map records thesis, evidence, named examples, qualifications,
objections, and candidate links for each logical chapter. The example inventory
prevents the rewrite from compressing away the cases through which an author
actually argues.

Concept and thread names become canonical only after an editorial review
checkpoint. Existing names receive no presumption of correctness.

### Stage 3: Source-grounded section synthesis

Create rich section JSON under `book-build/sections/`. Every synthesis record
must carry precise source evidence:

- source file;
- logical chapter;
- section heading or local anchor;
- short verified excerpt where used;
- a content hash or locator that permits later quote verification.

Writing sessions receive the entire approved concept and thread name sets so
links can be written in context rather than added as flat lists afterward.

### Stage 4: Generate notes

Generate `notes/concepts/`, `notes/threads/`, `Welcome.md`, and `About.md` from
validated section data and book configuration.

Concept notes contain:

- a developed, self-contained synthesis;
- named, source-grounded examples;
- short verified quotations where appropriate;
- mechanisms, boundaries, and contrasts;
- a `Why It Matters` section with meaningful inline links;
- descriptive source references.

Thread notes contain:

- a clear opening claim;
- four to seven labeled argumentative steps when the argument warrants it;
- explicit premises, transitions, evidence, consequences, and objections;
- inline concept links;
- short verified quotations where appropriate;
- descriptive source references and valid child threads.

### Stage 5: Editorial and automated gates

A book is not complete merely because the generator ran.

Automated checks:

- all section JSON passes schema validation;
- all generated Markdown passes structural validation;
- all internal links resolve;
- all thread parents exist and the hierarchy is acyclic;
- every substantive source chapter is represented in the coverage report or
  explicitly marked out of scope with a reason;
- every quote matches the source corpus;
- Welcome/About counts equal the filesystem;
- no current generator boilerplate remains;
- source Markdown is excluded from publishing unless explicitly authorized.

Editorial checks:

- read every root and top-level thread;
- read every central concept;
- sample at least 20% of remaining notes, stratified by chapter;
- verify that narrow notes are concise by design, not because extraction was
  skipped;
- compare the book against Nexus for depth, not wording or raw length.

## Book-Specific Rewrite Requirements

### Sapiens

Reconstruct five evidence chains: cognition and fiction; agriculture and
welfare; hierarchy and imagined order; money/empire/religion; and
science/capital/industry/biotechnology. Historical examples must do analytical
work rather than appear as labels. Treat the current graph only as a coverage
check after the new inventories are complete.

### Homo Deus

Rebuild the transitions from the new human agenda through humanism to
algorithmic authority and Dataism. Create explicit threads for the science and
religion relationship, economic growth as a governing demand, the decomposed
self, intelligence versus consciousness, techno-humanism, and Dataism where
the source supports them.

### The Fabric of Reality

Organize evidence across Deutsch's four strands. Thought experiments and
explanatory disputes are mandatory evidence units. Resolve the provenance of
`Quantum-Probability` and the distinction or duplication between
`Reality Criterion` and `Criteria for Reality` during the mapping pass.

### The Great Mental Models

Map and synthesize each volume independently before building the combined
collection. Every model must explain mechanism, appropriate use, misuse,
counterexample, limitations, and distinction from neighboring models. Add a
cross-volume synthesis pass for model selection, combination, and conflict.

### Narrative and Numbers

Add `book-build/valuation-bridge-map.md`, recording:

`narrative claim -> value driver -> numerical input -> dependency/constraint -> revision trigger`

Technical concepts require formulas, units, dependency logic, and a compact
worked example. Company cases require a timeline from initial narrative through
valuation and later revision. Historical values must be dated and must not be
presented as current market data.

### Surfaces and Essences

Add `book-build/example-family-map.md`. The book's recurring examples are part
of the proof and cannot be compressed away. The mapping must track each example
family across chapters and record the conceptual work it performs. The
epidialogue must be represented as an objection-and-reply structure.

`surfaces-and-essences-next` must sync from the canonical rewritten output or be
deprecated; it must not retain an independently editable copy.

### The Age of Thinking

Build one shared conceptual graph with language-specific prose. Korean slugs
remain stable cross-language identifiers unless the mapping review identifies a
technical reason to change them.

Write the source-grounded Korean edition first because the source corpus is
Korean. Produce English as a faithful adaptation, not as an independently
abridged graph. Add a bilingual parity manifest covering note presence,
frontmatter, headings, source references, link targets, argument-step counts,
and semantic coverage. Translated quotations must be labeled as translations;
the original Korean excerpt must remain available for verification.

## Detail Standard

Word count is a diagnostic, not the goal. Typical ranges are:

- narrow concepts: 300-450 words;
- central concepts: 450-700 words;
- supporting threads: 350-600 words;
- root and top-level threads: 600-1,000 words.

A shorter note is acceptable only when the source genuinely supports a narrow
entry and the validation report records the reason.

The non-negotiable standard is source-grounded explanatory completeness:
definitions, mechanisms, evidence, examples, limitations, implications, and
meaningful graph relationships.

## Execution Order

1. Build repository-local quality tooling.
2. Rewrite Sapiens as the pilot and revise the process from its editorial
   findings.
3. Rewrite Homo Deus using the validated Harari workflow.
4. Rewrite Age of Thinking to validate bilingual authoring.
5. Rewrite Narrative and Numbers with the valuation-specific schema.
6. Rewrite The Fabric of Reality.
7. Rewrite Surfaces and Essences.
8. Rewrite Great Mental Models volume by volume, then perform the cross-volume
   synthesis.
9. Apply targeted root-thread, provenance, and coverage fixes to A World
   Appears, Capital, and The Square and the Tower.

Each book is a separate review and commit boundary. No deployment occurs until
the local source, graph, structural, quote, and editorial checks all pass.
