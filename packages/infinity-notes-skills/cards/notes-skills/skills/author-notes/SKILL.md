---
name: author-notes
description: Use when authoring Infinity Notes content — writing concept and thread notes, linking them with [[Note Name]] backlinks, and following the note format and authoring checklist.
---

# Authoring Infinity Notes Content

## Concepts and Threads

Notes are organized into two optional subdirectories under `notes/`:

- **`concepts/`** — atomic, reusable knowledge entries (definitions, terms, mechanisms)
- **`threads/`** — hierarchical argument/theme notes that reference concepts and form a tree

Flat notes in `notes/` root (like `Welcome.md` and `About.md`) work as
standalone entries. Notes at any level are discovered recursively.

## Book Authoring Process

Creating a book follows a 3-pass process. **Do not write any concept or thread
note until the pre-pass planning artifacts have been produced and reviewed.**
The pre-pass establishes canonical note names — the only way to write accurate
`[[inline links]]` throughout the book.

See `.ai/analyses/01_book-to-infinity-notes-recipe.md` for the full practitioner
recipe. The phases below describe the process for both human practitioners and
the automated pipeline.

### Phase 1: EPUB Extraction

Use the `capture-epub` skill to extract each chapter to `notes/source/`. These
verbatim source notes are the raw material for all subsequent phases.

### Phase 2: Chapter Map

Read each source chapter in `notes/source/` and write one paragraph per chapter
summarizing its main argument and the key ideas it introduces. Write to
`book-build/chapter-map.md`:

```markdown
## Chapter N: Title

One paragraph summary of this chapter's argument and key ideas.

**Candidate concepts:** Concept A, Concept B, Concept C
```

One agent per chapter or chapter group works well. The chapter map is the input
for Phase 3.

### Phase 3: Concept Inventory and Thread Skeleton

From the chapter map, produce two planning artifacts. Write to
`book-build/concept-inventory.md` and `book-build/thread-skeleton.md`.

**Concept inventory** — a table of all canonical concept names:

```markdown
| Name | Description | Chapters | Planned links |
|---|---|---|---|
| Information Network | Large-scale system coordinating behavior via information flow | 1, 3, 5 | Story, Document, Self-Correcting Mechanism |
```

Review every entry and ask:

- Is this a reusable **concept** (a thing that can be defined) or an **example**?
  Examples belong inside notes, not as separate notes.
- Is this a **concept** or an **argument**? If you can say "the author argues
  that X", it is a thread, not a concept.
- Are any entries near-synonyms that should be merged?

**Thread skeleton** — the argument structure as an indented tree:

```text
Root Thesis Statement [Ch 1-3]
├── Sub-argument A [Ch 1]
│   ├── Supporting point A1 [Ch 1]
│   └── Supporting point A2 [Ch 2]
└── Sub-argument B [Ch 3-5]
    └── Detail B1 [Ch 4]
```

Review: does the root capture the book's central thesis? Does every parent-child
relationship mean "supports or elaborates" (not merely "is related to")? Is the
tree 2-4 levels deep?

**Human review checkpoint.** After producing both artifacts, stop and review
them with Remy before proceeding. The concept names and thread names established
here are the canonical names used in all `[[links]]` throughout the book.
Changing them after note-writing begins requires editing every note that uses
them.

### Phase 4: Note Writing

Write all concept and thread notes using the approved canonical names. Every
synthesis agent or practitioner must have the full canonical name lists available
while writing.

**Inputs to every agent or writing session:**

- Source chapter text (from `notes/source/`)
- The complete canonical concept name list (from `book-build/concept-inventory.md`)
- The complete canonical thread name list (from `book-build/thread-skeleton.md`)
- At minimum one exemplary concept note and one exemplary thread note from
  `examples/nexus/` as quality reference

**Output:** Section JSON files (one per chapter or chapter group), each
conforming to the schema in `scripts/section-schema.json`. Run `gen-book.mjs`
to generate the final markdown notes. All prose fields must follow the
**Prose Style** rules below.

The schema for each section JSON:

```json
{
  "concepts": [{
    "name": "string — exact name from approved inventory",
    "snippet": "string — one-line description",
    "synthesis": "string — 3-6 sentences with ≥2 [[inline links]]",
    "key_examples": [{
      "label": "string — ≤10 word descriptive heading",
      "setup": "string — 1-3 sentences explaining the example",
      "quote": "string — verbatim quote from source",
      "chapter_ref": "string — 'Chapter N: Title, on description'"
    }],
    "why_it_matters": "string — paragraph with ≥2 [[inline links]]",
    "source_chapters": [1]
  }],
  "threads": [{
    "name": "string — exact name from approved skeleton",
    "snippet": "string — one-line argument summary",
    "claim": "string — 1-3 sentences",
    "points": [{
      "label": "string — ≤10 word bold heading, no terminal punctuation",
      "concept_links": ["string — names from approved inventory"],
      "text": "string — 2-4 sentences with [[inline links]]",
      "quote": "string — verbatim quote (empty string if none available)",
      "chapter_ref": "string — 'Chapter N: Title, on description'"
    }],
    "source_chapters": [1]
  }]
}
```

### Phase 5: Welcome and About

After all notes are written and validated, write `notes/Welcome.md` with the
complete thread tree in view. All prose must follow the **Prose Style** rules
below. The Welcome note must have:

1. Book title as H1
2. 2-3 paragraph summary: what the book argues and why it matters (thesis, not
   just description)
3. Reading path sections organized by **theme** (not by Part order). Group
   threads that address the same reader question together:
   - `**Core Thesis**`
   - `**[Theme A]**`
   - `**[Theme B]**`
   Each section lists 2-5 threads: `- [[Thread Name]] — one phrase description`
4. A closing sentence linking to `[[About]]`

The `notes/About.md` must include the source citation, method description, and
a full concept coverage list.

## Note Format

### Basic note (flat or in any subdirectory)

```markdown
---
title: Display Title        # optional — defaults to filename
snippet: One-line preview   # optional — auto-generated if omitted
---

# Heading

Body content. Link to other notes with [[Note Name]].
```

### Concept note (`notes/concepts/`)

```markdown
---
title: Concept Name
snippet: One-line description — self-contained, no unexplained jargon
type: concept
source_chapter: [1, 3]
---

# Concept Name

Synthesis paragraph: 3-6 sentences explaining what this concept is and why it
matters. Must include [[inline links]] to at least 2 related concepts or threads.
Should be understandable without having read the source book.

## Key Examples

**Name of this illustrative example**

Setup prose: 1-3 sentences explaining what the example demonstrates and why
it is included here.

> Verbatim quote from the source. Length should be exactly what is needed to
> convey the idea — a single precise sentence is often enough; a denser
> passage may require 2-4 sentences.
>
> — Chapter N: Title, on description of what is being quoted

**Another named example if needed**

Setup prose...

> Another verbatim quote.
>
> — Chapter M: Title, on description

## Why It Matters

Full paragraph explaining how this concept connects to the book's larger
argument. Must include [[inline links]] to at least 2 related concepts or
threads that depend on or are clarified by this concept.

## Source References

- Chapter 1: Title — what aspect of this concept is covered here
- Chapter 3: Title — what aspect is covered here
```

**Required for every concept note:**

- Synthesis paragraph contains ≥2 inline `[[links]]`
- `## Key Examples` section exists with ≥1 named example and verbatim quote
- `## Why It Matters` section exists and contains ≥2 inline `[[links]]`
- `## Source References` entries each include a description after `—`
- Attribution format: `— Chapter N: Title, on brief description`

### Thread note (`notes/threads/`)

```markdown
---
title: Thread Name
snippet: One-line summary of the argument
type: thread
parent: Parent Thread Name
source_chapter: [2]
---

# Thread Name

Opening claim: 1-3 sentences stating what the author argues in this part of
the book.

## The Argument

1. **Bold label summarizing this step (no terminal punctuation)**
   [[Concept A]], [[Concept B]] — Prose explanation (2-4 sentences) weaving
   the concept links into the argument. [[Concept A]] does X, which means
   [[Concept B]] is Y.

   > Verbatim quote crystallizing this point.
   >
   > — Chapter N: Title, on description

2. **Next step label**
   [[Concept]] — Prose with [[inline links]]...

   > Quote if one is available.
   >
   > — Chapter M: Title, on description

## Sub-threads

- [[Child Thread A]]
- [[Child Thread B]]

## Source References

- Chapter 2: Title — primary
- Chapter 3: Title — supporting
```

**Required for every thread note:**

- Each argument step has a bold label (≤10 words, no terminal punctuation)
- The line after each label: `[[Concept]] — prose with [[inline links]]`
- A verbatim quote follows each step when the source supports it
- **No flat `## Related Concepts` section** — links belong inline in step text
- Step format exactly: bold label on numbered line, then indented
  `[[links]] — prose`, then blockquote

### Frontmatter Field Reference

| Field | Applies to | Required | Description |
|---|---|---|---|
| `title` | all | no | Display title. Defaults to filename. |
| `snippet` | all | no | One-line preview for hover tooltips and dictionary. Auto-generated if omitted. |
| `type` | concept, thread | no | `'concept'` or `'thread'`. Enables type-specific UI (dictionary, breadcrumbs, badge). |
| `parent` | thread | no | Name of the parent thread. Omit for root-level threads. Renders as a breadcrumb trail. |
| `source_chapter` | concept, thread | no | Array of chapter indices referencing the source material. |

**Snippet auto-generation:** strips all heading lines, takes first 2 non-empty lines. Put your most descriptive content first if you skip the `snippet` field.

## Linking

**Backlink syntax:** `[[Note Name]]` — case-sensitive, must match the `.md` filename exactly (without extension or subdirectory path).

**Flat resolution:** Authors write `[[Zeugma]]`, not `[[concepts/Zeugma]]`. The framework resolves short names to the correct file across all subdirectories. Note names must be unique across the entire `notes/` tree.

A note automatically appears in the "Links to this note" section of every note it references.

### When to link

- **Concept → concept:** when understanding one requires understanding the other
- **Thread → concept:** when the argument invokes that concept as a key part of its reasoning
- **Thread → child thread:** in the "Sub-threads" section, to encode the argument hierarchy
- **Do not link** for passing mentions or loose thematic association — links should earn their place

### Inline linking requirements

Inline `[[links]]` woven into prose are always preferred over a flat link list
at the bottom of a note. They give the reader context for *why* the linked note
matters at that specific point in the text.

**Minimum requirements:**

- Concept note synthesis paragraph: ≥2 inline `[[links]]`
- Concept note `## Why It Matters` section: ≥2 inline `[[links]]`
- Thread note each argument step body: ≥1 inline `[[link]]`

Do not add a flat `## Related Concepts` section to thread notes. If a concept
is not part of an argument step's prose, it should not be linked from that note.

**Canonical names.** `[[links]]` must use exact canonical names from the concept
inventory and thread skeleton. If you want to link something not in the canonical
list, either add it to the inventory (if it is a real concept) or omit the link.

## Prose Style

All prose fields — synthesis, why_it_matters, thread claims, point text, and
the Welcome intro — must avoid patterns that mark writing as AI-generated.
Readers pick these up unconsciously and distrust the text.

**Punctuation:**

- No em dashes (—). Use a new sentence or parentheses for brief insertions.
- No mid-sentence colons. Use prose phrasing or a real bulleted list.
- No semicolons in prose.

**Sentence shape:**

- No short dramatic sentences for emphasis ("This changes everything."). State
  the fact directly and let the reader reach the conclusion.
- No parallel clause overload. When a sentence lists four or more actions,
  split it into two sentences.
- No rapid-fire short-sentence stacking. Vary sentence length and merge
  related short sentences.
- No trailing participial clauses added only for significance. Cut phrases
  like "contributing to," "reflecting," "highlighting," "underscoring,"
  "signaling," or "marking" unless the clause does genuine analytic work.
- No stacked rhetorical questions. Combine into one sentence.

## UI Features

### Concept Dictionary

A collapsible A-Z dictionary of all concept notes appears at the bottom of every page. Collapsed by default. Clicking a letter expands that letter's concepts (accordion-style). Each entry shows the concept title and snippet.

### Thread Breadcrumbs

Thread notes with a `parent` field display a breadcrumb trail above the title: `Root > Parent > Current`. Each ancestor is clickable and stacks the parent note in the browser.

### Note Type Badge

Notes with a `type` field display a subtle badge ("concept" or "thread") near the title for orientation.

### Language Selector

Multilingual books show a language toggle in the header (e.g., `[EN] [KO]`). Switching languages re-fetches content for the current note. If a note isn't translated, the default language is shown with a "not yet translated" indicator.

### Multi-Book Selector

The frontend home page lists all available books. Each book card shows title, authors, and note count.

## Frontend URL Structure

```text
/                                              # Book selector
/books/surfaces-and-essences                   # Welcome note (default language)
/books/surfaces-and-essences?lang=ko           # Welcome note (Korean)
/books/surfaces-and-essences/concepts/Zeugma   # Specific note
/books/surfaces-and-essences/concepts/Zeugma?stacked=threads/Words  # Stacked
```

## Quality Bar

The reference implementation is `examples/nexus/`. Every book produced with
these skills should match nexus quality. Use these notes as your standard:

- **Exemplary concept:** `examples/nexus/notes/concepts/Active Agent.md`
- **Exemplary concept:** `examples/nexus/notes/concepts/Self-Correcting Mechanism.md`
- **Exemplary thread:** `examples/nexus/notes/threads/Networks That Cannot Correct Errors Become Dangerous.md`
- **Exemplary thread:** `examples/nexus/notes/threads/Stories and Documents Build Human Networks.md`

**Concept note quality markers (all required):**

- Synthesis: 3-6 sentences with 2-3 inline `[[links]]`
- Key Examples: 2-4 named examples, each with framing prose + verbatim quote +
  `— Chapter N: Title, on X` attribution
- Why It Matters: full paragraph with 2-4 inline `[[links]]`
- Source References: per-chapter entries with description

**Thread note quality markers (all required):**

- Opening claim: 1-3 sentence paragraph
- Each argument step: bold label + `[[Concept]] —` prefix + full paragraph
  (2-4 sentences) + verbatim quote with attribution
- No flat `## Related Concepts` list
- Source References: per-chapter entries with description

**Common failure modes (do not ship these):**

- *Tier 1 (reject):* concept note has only a synthesis paragraph and a flat
  link list; thread steps are 1-sentence with no inline links or quotes
- *Tier 2 (reject):* concept note has Why It Matters but no Key Examples
  quotes; thread steps have bold labels but no per-step quotes
- *Tier 3 (accept):* matches nexus quality in all categories above
- *Voice (reject at any tier):* prose contains em dashes, mid-sentence colons,
  semicolons, staccato short-sentence stacking, parallel clause overload,
  trailing participial clauses, or stacked rhetorical questions

## Note Authoring Checklist

- [ ] `Welcome.md` exists (homepage) and links into the rest of the content
- [ ] `meta.json` contains correct id, title, authors, description
- [ ] Every note links to at least one other note with `[[Name]]`
- [ ] Filenames are human-readable (they become URL paths)
- [ ] Note names are unique across all subdirectories
- [ ] No leftover placeholder tokens (`__BOOK_TITLE__` etc.) anywhere in `notes/`
- [ ] Every concept note has `type: concept` in frontmatter
- [ ] Every thread note has `type: thread` in frontmatter
- [ ] Every non-root thread note has a valid `parent` field pointing to an existing thread
- [ ] Thread hierarchy has a single root (a thread with no parent)
- [ ] All `[[links]]` resolve to existing notes (no broken links)
- [ ] All snippets read well as standalone tooltip text
- [ ] No orphan notes — every note is reachable from Welcome through some chain of links
- [ ] For multilingual books: `meta.json` has `languages` and `defaultLanguage` fields
- [ ] `book-build/chapter-map.md` exists and covers all chapters
- [ ] `book-build/concept-inventory.md` has been reviewed and approved before any note was written
- [ ] `book-build/thread-skeleton.md` has been reviewed and approved before any note was written
- [ ] Every concept note has a `## Key Examples` section with ≥1 named example and verbatim quote
- [ ] Every concept note's synthesis paragraph has ≥2 inline `[[links]]`
- [ ] Every concept note has a `## Why It Matters` section with ≥2 inline `[[links]]`
- [ ] Every thread note's argument steps have bold labels
- [ ] Every thread note's argument steps have inline `[[concept links]]` in the step prose
- [ ] Every thread note's argument steps have a verbatim quote where the source supports it
- [ ] Thread notes do not have a flat `## Related Concepts` section
- [ ] `## Source References` entries each include a description after `—`
- [ ] No em dashes (—) or mid-sentence colons in any prose field
- [ ] No semicolons in prose
- [ ] No trailing participial clauses added for significance (contributing to, reflecting, highlighting, underscoring, signaling, marking)
- [ ] No staccato short-sentence stacking or parallel clause overload

## Next Steps

Publish authored notes with the `deploy-book` skill.
