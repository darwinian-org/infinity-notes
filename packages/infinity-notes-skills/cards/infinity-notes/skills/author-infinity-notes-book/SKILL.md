---
name: author-infinity-notes-book
description: Use when authoring, drafting, mapping, or writing book notes — note format, KaTeX, concept/thread structure, source-grounded quotations, linking, and the authoring checklist.
---

# Authoring an Infinity Notes Book

## Assignment boundaries (BookOps era)

- Your assignment names one canonical book root (for example
  `examples/<book-id>`). Write nothing outside it — never shared
  validators, generators, repository configuration, frontend curation,
  or publication state.
- Stop conditions are canonical: when a gate fails, record the exact
  blocker and stop. Never edit canonical artifacts merely to preserve a
  derived milestone, and never treat your own edits or a stale handoff as
  evidence of completion.
- `book-build/handoff.json` is coordinator-generated state. Authors never
  author, copy, or advance a handoff; a missing or stale handoff is
  projection drift for the coordinator, not editorial regression.
- The accepted repository-side contract (CLI verbs, schemas, runbook in
  `.ai/knowledges/09_bookops_control_plane.md`) is fixed evidence — do not invent commands or
  endpoints beyond it.

## Mandatory references

Before inspecting or transforming a source, drafting notes, approving a graph, or describing a book as authored, you MUST read these two references completely:

1. `references/book-authoring-recipe.md` — the state-machine authoring workflow (source frozen → mapped → gap-audited → graph approved → authored → evidence validated → rendered → curated → published → live verified), durable `book-build/` artifacts, the canonical ledger-schema gate, and the decoder allocation process.
2. `references/note-decoder-contract.md` — concept and thread note quality, decoder roles (root/major/supporting/leaf; central/supporting), elastic depth floors, the bounded semantic acceptance rubric (all dimensions must score 2), and the two-iteration ceiling.

This is a blocking prerequisite. Their requirements supersede abbreviated examples and checklists in this file.

## Related skills

Book work follows a gated sequence: `setup-infinity-notes-project` → **author** (this skill) → `audit-infinity-notes-book` → `publish-infinity-notes-book`. After authoring, run the audit skill before publishing.

## Note Format

### KaTeX mathematics

Infinity Notes renders KaTeX across full notes, stacked/mobile reading,
previews, link snippets, and the concept dictionary. Write mathematics exactly
like this:

```markdown
Inline relation: $x^2$.

$$
E = mc^2
$$
```

Do not put a mathematical expression inside an inline code span: code takes
precedence over KaTeX and would show the expression literally. Use KaTeX whenever an
equation, formal relationship, or mathematical definition carries meaning;
preserve the source's variables, notation, assumptions, domains, constraints,
and qualifications. Prefer semantic KaTeX to screenshots or lossy prose, and
explain the formula's argumentative role in ordinary language nearby.

### Math-integrity gate

Before rendering a book, run the canonical generator and repair every
`math-in-code-span` or `latex-in-code-span` error. Those errors mean that a
formula is trapped in inline code and cannot reach KaTeX; never waive them by
editing generated notes. Apply this rule to all prose-bearing canonical fields,
including claims, Welcome summaries and reading paths, snippets, definitions,
and explanations.

Use `$P(H\mid D)$`, not raw `P(H\mid D)`. A wiki-link alias may contain
semantic math, for example `[[Bid-Ask Spread|$s$]]`; preserve that exact
Markdown rather than escaping or code-wrapping it. Render twice from unchanged
canonical inputs before review, then inspect the full note, preview, and
dictionary forms of every math-bearing note.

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
snippet: One-line description for hover previews and the concept dictionary
type: concept
concept_id: concept-name       # required by the source-grounded decoder contract
decoder_role: central          # central or supporting
source_chapter: [1, 3]      # optional — chapter indices in source material
---

# Concept Name

Self-contained definition followed by how the concept operates in the book.

## Examples in the Book

Source-specific explanation of what the example demonstrates. A quotation is
optional; private evidence and a public source reference are not.

## Boundaries and Common Confusions

- **Neighboring Concept:** State the positive distinction and what this concept is not.

## Failure Modes

- A plausible misuse or breakdown, when material.

## Why the Book Needs It

Explain which argument depends on the concept and why. [[Some Thread]].

## Source References

- Chapter 1: "Section" — primary discussion
- Chapter 3: "Section" — extended examples
```

### Thread note (`notes/threads/`)

```markdown
---
title: Thread Name
snippet: One-line summary of the argument
type: thread
claim_id: claim-thread-name    # required by the source-grounded decoder contract
decoder_role: major            # root, major, supporting, or leaf
parent: Parent Thread Name   # optional — omit for root threads
source_chapter: [2]          # optional — chapter indices in source material
---

# Thread Name

**Question:** The problem this thread resolves.

Opening claim: one sentence stating the argument and its scope.

## How the Argument Works

1. **Premise — First step.** Explain the step and its dependency on [[Some Concept]].
2. **Mechanism — Second step.** Explain how the result follows.

## Evidence and Cases

Explain what a source-specific case establishes; do not leave a quote alone.

## Limits and Counterpressure

State a material boundary, objection, trade-off, or rival mechanism.

## What Follows

Explain the consequence for action, prediction, interpretation, or the next claim.

## Connections

- [[Some Concept]] (prerequisite) — Explain why the argument depends on it.

## Sub-threads

- [[Child Thread A]]
- [[Child Thread B]]

## Source References

- Chapter 2: "Section" — primary
```

## Source-Grounded Quotations

Use this section whenever notes quote a book, paper, transcript, translated
source, or other canonical corpus.

### Core principle

An exact substring is not automatically a good quotation. A reader-facing
excerpt must be source-faithful and complete enough to understand without
borrowing grammar or meaning from the editor's setup paragraph.

Keep these data separate:

| Data | Purpose | Reader-facing placement |
|---|---|---|
| Quotation | The author's exact words | Quoted prose only |
| Citation | Identifies the source unit and topic | Concise attribution |
| Editorial interpretation | Explains what the evidence establishes | Ordinary note prose |
| Internal provenance | Filename, local anchor, hash, index, translation lineage | Build records or Source References, never quoted as authorial prose |

### Required Markdown contract

```markdown
The setup explains why this passage matters without completing its grammar.

> Such myths give Sapiens the unprecedented ability to cooperate flexibly in large numbers.
>
> — Chapter 2: The Tree of Knowledge, on shared myths and cooperation
```

The frontend must render the source prose and attribution as distinct semantic
elements. The citation must not inherit quotation marks or appear to be part of
the author's words.

Do not write:

```markdown
> cooperate flexibly in large numbers
>
> — Chapter 2, on "Fiction makes flexible scale possible": The cognitive threshold appears in the ability to cooperate flexibly in large numbers.
```

The first line is an orphaned fragment. The second line turns editorial
interpretation into an oversized citation and repeats the setup.

### Excerpt selection

- Prefer the smallest self-contained sentence or passage that supports the
  note's claim. Do not optimize for the shortest exact substring.
- Preserve qualifications that materially limit the quoted claim.
- A short term, heading, title, formula, or aphorism is acceptable only when
  that short form is itself the evidence. Record the reason in the book's
  `book-build/quote-review.json` when the quote audit flags it.
- Do not impose an English word-count threshold on Korean or another language.
  Use language-aware review of grammatical and semantic completeness.
- Reused excerpts must receive the same source passage everywhere unless a
  note genuinely needs different surrounding context.

### Citation composition

- Use a source unit plus concise topic, such as
  `— Chapter 4: The Power of Numbers, on stories and persuasion`.
- Keep editorial claims in the setup or analysis, never after the citation's
  `on` phrase.
- Never include a source filename, hash, byte offset, local anchor, or entire
  setup sentence in a visible citation.
- A locator audit proves fidelity and proximity; it does not prove that the
  excerpt reads coherently or that the citation is well composed.

### Translations

Use one reader-facing translated quotation and keep original-language evidence
outside the visual quotation:

```markdown
> Metaphor is the first tool of thought. *(English translation)*
>
> — Chapter 5, on metaphor as an originating tool of thought

Original-language evidence: "은유는 첫 번째 생각의 도구"
```

Store the exact source filename, anchor, and translation lineage in canonical
build data or Source References. Do not put them in the same blockquote as the
translation.

### Quote-integrity release gate

Mechanical failures must block release:

- excerpt is absent from its declared source or its hash/locator is stale
- source quotation has no reader-facing attribution
- attribution or provenance is parsed as quotation text
- editorial interpretation is embedded in the citation
- quote/citation Markdown is malformed or ambiguous
- a quote-integrity warning has no reviewed resolution or waiver

The audit should warn, without mechanically rejecting, when a quote is very
short, begins or ends mid-sentence, lacks sentence punctuation, is shorter than
its attribution, substantially repeats nearby setup, or resembles a heading or
label. Resolve each warning by expanding/correcting the passage or adding a
specific, reasoned entry to `book-build/quote-review.json`. Blanket waivers by
book, chapter, language, or word count are not acceptable.

The shared automated auditor is tracked in
`.ai/tasks/11_quote-integrity-and-publication-parity.md`. Until it ships, run
the equivalent source, structure, duplication, rendered-DOM, and manual-ledger
checks and record the evidence before publishing.

### Frontmatter Field Reference

| Field | Applies to | Required | Description |
|---|---|---|---|
| `title` | all | no | Display title. Defaults to filename. |
| `snippet` | all | no | One-line preview for hover tooltips and dictionary. Auto-generated if omitted. |
| `type` | concept, thread | no | `'concept'` or `'thread'`. Enables type-specific UI (dictionary, breadcrumbs, badge). |
| `concept_id` | concept | yes for generated books | Stable lowercase hyphenated decoder identity. |
| `claim_id` | thread | yes for generated books | Stable lowercase hyphenated claim identity. |
| `decoder_role` | concept, thread | yes for generated books | Source-responsive depth role defined by the mandatory decoder contract. |
| `parent` | thread | no | Name of the parent thread. Omit for root-level threads. Renders as a breadcrumb trail. |
| `source_chapter` | concept, thread | no | Array of chapter indices referencing the source material. |

**Snippet auto-generation:** uses the first two visible, non-heading Markdown
blocks. Wiki-link labels and image alt text remain visible; raw URLs and markup
syntax do not. Put your most descriptive content first if you skip `snippet`.

---

## Linking

**Backlink syntax:** `[[Note Name]]`, or `[[Note Name|Readable label]]` when
visible prose needs a different label. Targets are case-sensitive and resolve
against the `.md` filename without its extension; aliases never change graph
identity. Wiki fragments and embeds are not supported.

**Flat resolution:** Authors write `[[Zeugma]]`, not `[[concepts/Zeugma]]`. The framework resolves short names to the correct file across all subdirectories. Note names must be unique across the entire `notes/` tree.

A note automatically appears in the "Links to this note" section of every note it references.

### When to link

- **Concept → concept:** when understanding one requires understanding the other
- **Thread → concept:** when the argument invokes that concept as a key part of its reasoning
- **Thread → child thread:** in the "Sub-threads" section, to encode the argument hierarchy
- **Do not link** for passing mentions or loose thematic association — links should earn their place

---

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
- [ ] Every source quotation is exact and understandable without relying on the setup to complete it
- [ ] Every source quotation has a concise reader-facing citation distinct from editorial interpretation
- [ ] Internal filenames, anchors, hashes, and translation provenance are outside visual quotations
- [ ] Every quote-integrity warning is corrected or has a specific reviewed ledger entry
- [ ] Rendered quotation marks enclose source prose only, not its citation
- [ ] Applied deployments have exact local/public path and normalized-body parity
- [ ] Removed notes are absent from raw R2 content, derived notes, previews, search, and catalog data
- [ ] Planned only: when multilingual support ships, `meta.json` follows its implemented language schema
