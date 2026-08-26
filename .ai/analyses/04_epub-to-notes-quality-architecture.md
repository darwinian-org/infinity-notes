# ABOUTME: Investigation and target architecture for high-quality EPUB-to-notes pipeline
# ABOUTME: Covers skill updates, schema evolution, generator redesign, and phase structure

# EPUB-to-Notes Quality Architecture

**Date**: 2026-06-29
**Author**: Claude + Remy
**Status**: Final
**References**: [.ai/analyses/01_book-to-infinity-notes-recipe.md, examples/nexus/, examples/a-world-appears/, examples/capital/, examples/square-and-tower/, infinity-notes-skills/skills/author-notes/SKILL.md, /tmp/gen-book.mjs]

---

## Executive Summary

Three books were recently generated from EPUBs using a parallelized synthesis
pipeline (A World Appears, Capital Vol. 1, The Square and the Tower). Comparing
them against the `nexus/` example — the established quality benchmark — reveals
a systematic quality gap: concept notes lack key examples with verbatim quotes
and linking prose, thread notes lack bold-labeled steps with inline concept
links and per-step quotes, and the pipeline skipped a mandatory pre-pass
planning stage that is required to write the note graph coherently.

The root cause is not the skill specification (author-notes/SKILL.md already
documents the correct format) but the execution pipeline: the synthesis agent
schema was too flat, agents wrote notes before the full concept name set was
known, the generator template was too thin, and the 3-pass planning structure
from the recipe (`.ai/analyses/01_book-to-infinity-notes-recipe.md`) was not
followed.

This document specifies the target architecture for both the skill
specification (long-term replicability) and the automated pipeline (immediate
output quality), so that future books consistently reach the nexus standard.

---

## Context

When running the EPUB pipeline at scale (25+ chapters, parallel agents), we
bypassed the practitioner recipe in `.ai/analyses/01_book-to-infinity-notes-recipe.md`
in favor of a single-pass synthesis → generate approach. The reasoning was
efficiency: one agent per chapter group, aggregate results, emit notes. The
cost was quality: the three generated books produce notes that are structurally
valid but intellectually thin compared to nexus.

Remy's directive: invest in a stable, replicable architecture so that every
future book reaches nexus quality without ad-hoc patching per book.

---

## Investigation Findings

### 1. Quality Taxonomy Across Example Books

Reading all examples in `infinity-notes/examples/` reveals three distinct
quality tiers.

**Tier 1 — Scaffold level** (homo-deus, sapiens, fabric-of-reality)

Concept notes contain a 2-3 sentence synthesis, a "How to Use It" section with
2-3 flat links, and bare source references (chapter name only). Thread notes
contain a 1-sentence opening claim and 3-5 plain numbered sentences without
inline links or quotes. These appear to have been generated with a minimal
schema and no post-processing.

**Tier 2 — Competent** (surfaces-and-essences)

Concept notes contain a 3-4 sentence synthesis, a "Why It Matters" paragraph
with 1-2 inline links, and source references with section names. Thread notes
have 1-2 sentence argument steps, some with inline `[[links]]`, but no bold
labels and no per-step quotes. Better than Tier 1 but still missing the quote
density and inline linking richness of nexus.

**Tier 3 — Gold standard** (nexus)

Concept notes contain: a rich synthesis paragraph with inline `[[links]]`;
2-4 named Key Examples each with framing prose + verbatim blockquote attributed
to chapter and section; a "Why It Matters" paragraph with 3-5 inline links
connecting consequences and neighbors; and per-chapter source references with
section descriptions. Thread notes contain: a 2-3 sentence opening claim; each
argument step has a bold label, inline concept links embedded in prose, a full
paragraph (2-4 sentences), and a verbatim blockquote with chapter/section
attribution; plus Sub-threads and richly described source references.

**Our generated books** (a-world-appears, capital, square-and-tower) sit between
Tier 1 and Tier 2: synthesis paragraphs approach Tier 2 quality, but thread
steps are simpler than even Tier 1 (plain 1-2 sentence points, no inline links
within steps, no per-step quotes, no bold labels).

### 2. The Nexus Build Process Has 3 Pre-pass Artifacts

The `nexus/book-build/` directory contains three planning artifacts that are
entirely absent from our pipeline:

- **`chapter-map.md`** — one paragraph per chapter summarizing its content
- **`concept-inventory.md`** — a table of all concepts with name, description,
  source slices, and planned links, established before any note is written
- **`thread-skeleton.md`** — a hierarchical tree of all threads with source
  slice references, the full argument structure planned before writing

These correspond exactly to Pass 1 (Mapping Read) in the practitioner recipe.
Our pipeline skipped this pass entirely, jumping from EPUB extraction directly
to per-chapter synthesis with no global view.

### 3. Structural Anatomy: Nexus vs. Our Notes

The differences are structural, not just stylistic. The tables below use actual
notes from each corpus.

#### Concept notes

| Structural element | Nexus (gold standard) | Ours (current) |
|---|---|---|
| Synthesis paragraph | 4-6 sentences with **inline `[[links]]`** to 2-3 concepts | 3-5 sentences, **no inline links** |
| Key Examples | 2-4 named examples, each: framing sentence + verbatim blockquote + `— Chapter N: Title, on X` attribution | 0-1 blockquotes, no framing, bare attribution |
| Why It Matters | Full paragraph, **3-5 inline `[[links]]`**, explains consequences | Not present |
| Source References | Per-chapter with section description | Chapter name only |

Example: `nexus/notes/concepts/Active Agent.md` has three Key Examples with
verbatim quotes attributed to specific chapter sections, and a Why It Matters
paragraph linking to six other concepts inline. `capital/notes/concepts/Capital.md`
has the same synthesis quality as the first paragraph of the nexus note, then
a flat `## Related Notes` list and bare source references — with none of the
quote density or linking richness.

#### Thread notes

| Structural element | Nexus (gold standard) | Ours (current) |
|---|---|---|
| Opening claim | 2-3 sentence paragraph | 1-2 sentences |
| Argument step label | **Bold heading** per step | None |
| Concept links in step | **Inline `[[links]]`** in step body | Not present |
| Step body | Full paragraph (2-4 sentences) | 1-2 sentences |
| Verbatim quote per step | Yes, with chapter/section attribution | Not present |
| Sub-threads | Flat list | Flat list |
| Related Concepts | Not present (links are inline in steps) | Flat list |
| Source References | Per-chapter with section description | Chapter name only |

Example: `nexus/notes/threads/Networks That Cannot Correct Errors Become Dangerous.md`
has 6 argument steps, each with a bold label, 1-2 inline concept links,
a 2-4 sentence explanation, and a verbatim blockquote with chapter attribution.
`capital/notes/threads/Value Originates in Labor and Appears as Money.md` has
5 plain numbered sentences (1 sentence each), no inline links within the steps,
and no quotes.

#### Navigation notes

| Element | Nexus | Ours |
|---|---|---|
| Welcome: reading paths | Multiple named **sections** (Core Thesis, How It Works, AI and Politics, etc.), each with descriptive labels | Single flat list of section threads |
| About: thread organization | Threads grouped by topic with headers | Flat concept list only |

### 4. Root Causes of the Quality Gap

Six causes, ordered from most to least impactful:

**Cause 1: The pre-pass was skipped.**

The concept inventory and thread skeleton are prerequisites, not optional
planning aids. They establish the canonical note name set before any note is
written. Without them, agents cannot write inline links because they don't know
what names exist. This is the architectural root cause; everything else flows
from it.

**Cause 2: The synthesis agent schema was too flat.**

The schema captured one quote per concept and a plain `string[]` for thread
points. It could not represent the named Key Example structure (framing +
quote + attribution), per-point structure (label + inline links + body +
quote + attribution), or the Why It Matters section. Agents that receive a flat
schema produce flat output — not because they can't write rich notes, but
because nothing in the schema asked for that structure.

**Cause 3: Agents wrote concepts in isolation without knowing the full name set.**

Each chapter-group agent invented concept names independently. When aggregated,
aliases and near-duplicates appeared (e.g., "Network" vs. "Networks" vs.
"Network Architecture"). More critically, because no agent knew the final set
of concept names, none of them could write `[[inline links]]` into synthesis
paragraphs — they could only list related names for post-processing. The
generator then had to render those as a flat `## Related Notes` section rather
than inline prose.

**Cause 4: The generator template was too thin.**

`gen-book.mjs` rendered concept notes as `synthesis + optional quote + flat Related Notes list`.
Thread argument steps were rendered as `` `${i+1}. ${point}` `` — plain numbered
sentences. Even if agents had returned richer data, the template would have
discarded most of it. The generator needs to be redesigned alongside the schema.

**Cause 5: Agents were not shown quality examples.**

The synthesis agents received a schema and a task description but no example of
what a high-quality output looks like. Showing agents one nexus concept note and
one nexus thread note alongside the schema dramatically changes output quality —
the example teaches structure, verbosity, attribution format, and linking
density more concisely than any amount of schema description.

**Cause 6: The author-notes SKILL.md lacks a quality gate and pre-pass mandate.**

The SKILL.md already shows the correct templates. But it does not mandate the
3-pass process, does not specify a minimum quality bar, does not reference nexus
as the target, and does not explain *why* the pre-pass is required before note
writing. A practitioner following the skill can produce Tier 1 output and
believe they have followed the skill correctly.

---

## Target Architecture

### Phase Structure

The pipeline must be restructured into 5 explicit phases. Phases 1-3 constitute
the pre-pass (currently absent). Phases 4-5 are writing. No notes are written
until Phase 4.

```
Phase 1: EPUB Extraction
  Input:  .epub file
  Output: notes/source/{N}-{slug}.md (verbatim chapter markdown)
  Tool:   capture-epub skill / epub-extract CLI
  Note:   Already implemented. No change needed.

Phase 2: Chapter Map  ← NEW
  Input:  notes/source/*.md
  Output: book-build/chapter-map.md
  How:    One agent per chapter; each returns a 1-paragraph chapter synopsis
          plus the chapter's label and index. Aggregated into a table.
  Purpose: Global view of the book's content before any concept selection.

Phase 3: Concept Inventory + Thread Skeleton  ← NEW
  Input:  book-build/chapter-map.md + notes/source/*.md (for a sampling read)
  Output: book-build/concept-inventory.md
          book-build/thread-skeleton.md
  How:    Single agent (or 2-3 parallel agents by Part) reads chapter synopses
          and samples source chapters, proposes:
          - Concept inventory: tabular name / description / source chapters / planned links
          - Thread skeleton: hierarchical tree with chapter refs
          Human review checkpoint: Remy approves concept names and skeleton before Phase 4.
  Purpose: Establishes canonical note names before any note is written.
           Enables inline linking in Phase 4.

Phase 4: Note Writing  ← MAJOR REDESIGN
  Input:  notes/source/*.md + book-build/concept-inventory.md +
          book-build/thread-skeleton.md + full concept name set
  Output: notes/concepts/*.md, notes/threads/*.md
  How:    One agent per chapter (or chapter group for large books).
          Each agent is given:
          - The source chapter(s) verbatim
          - The complete concept name set (from inventory)
          - The complete thread name set (from skeleton)
          - One nexus concept note as a quality example
          - One nexus thread note as a quality example
          - The rich JSON schema (see below)
          Agents return structured JSON; generator emits final markdown.
  Purpose: Notes can use inline [[links]] because names are known.
           Rich schema enforces Key Examples, Why It Matters, per-point structure.

Phase 5: Welcome + About + Validation
  Input:  All notes + book-build/ artifacts
  Output: notes/Welcome.md, notes/About.md
          book-build/validation-report.md
  How:    Single agent writes Welcome with multiple named reading path sections
          (organized by theme, not just by part).
          Internal validator + framework note-processor validator both run.
  Purpose: Navigation notes require the complete note set to write well.
```

### Rich JSON Schema

The schema for Phase 4 agent output. This is the single biggest change; the
generator template follows from it directly.

#### Concept schema

```json
{
  "name": "Capital",
  "snippet": "Value that valorizes itself through ceaseless circulation",
  "synthesis": "Marx defines capital not as a pile of money but as a self-moving process: [[Value]] in continuous motion between money-form and commodity-form, enlarging its own magnitude with each circuit. Only money deployed to purchase [[Labor-Power]] and return augmented is capital; money hoarded or spent on consumption is not. This makes capital not a thing but a social relation — the capitalist is personified value.",
  "key_examples": [
    {
      "label": "The general formula M-C-M' shows the logic of valorization",
      "setup": "Marx contrasts the simple commodity circuit C-M-C (sell to buy) with the capitalist circuit M-C-M' (buy to sell at a profit). The increment M'-M has no source in exchange alone.",
      "quote": "The independent form, i.e., the money-form, which the value of commodities assumes in the case of simple circulation, serves only one purpose, namely, their exchange, and vanishes in the final result of the movement.",
      "chapter_ref": "Chapter 4: The Transformation of Money into Capital, on the general formula"
    }
  ],
  "why_it_matters": "Understanding capital as a process rather than a thing explains why the capitalist cannot simply stop — the drive to valorize is structural, not personal. This connects to [[Surplus-Value]] (the increment that keeps the circuit going) and [[Labor-Power]] (the only commodity capable of producing more value than it costs). The [[Accumulation of Capital]] section shows this circuit operating on a social scale.",
  "source_chapters": [4]
}
```

Key rules:
- `synthesis` must contain at least 2 inline `[[links]]` to related concepts or threads
- `key_examples` must contain at least 1 entry; each entry must have a non-empty `quote`
- `why_it_matters` must contain at least 2 inline `[[links]]`
- `quote` must be a verbatim extract; length should be whatever best conveys the concept — one precise sentence is often enough, a dense passage may require more
- `chapter_ref` format: `"Chapter N: Title, on description"` or `"Part N: Title, on description"`

#### Thread point schema

```json
{
  "label": "Money becomes capital only by buying labor-power",
  "concept_links": ["Labor-Power", "Capital", "Surplus-Value"],
  "text": "The puzzle of the general formula — where does the increment come from if exchange is fair? — is solved not by finding fraud in the market but by finding a special commodity: [[Labor-Power]]. Unlike other commodities, labor-power creates more value than its own cost of reproduction. The capitalist pays for the worker's subsistence and receives the worker's full productive output, which exceeds it.",
  "quote": "He must be lucky enough to find, within the sphere of circulation, in the market, a commodity, whose use-value possesses the peculiar property of being a source of value.",
  "chapter_ref": "Chapter 4: The Transformation of Money into Capital, on the discovery of labor-power"
}
```

Key rules:
- `label` must be a bold-able heading (no terminal punctuation, ≤ 10 words)
- `text` must contain at least 1 inline `[[link]]` from `concept_links`
- `quote` should be present where a source quote is available (may be empty string if none)
- `concept_links` names must exist in the canonical concept name set (agents are given this list)

#### Full thread schema

```json
{
  "name": "Money Becomes Capital by Buying Labor-Power",
  "snippet": "Part Two: money turns into capital only when its owner finds labor-power on the market",
  "claim": "Money turns into capital not through any magic of circulation but by purchasing a unique commodity, labor-power, whose use produces more value than it costs — and this is the key to all surplus-value.",
  "points": [
    { "label": "...", "concept_links": [], "text": "...", "quote": "...", "chapter_ref": "..." }
  ],
  "source_chapters": [4]
}
```

### Generator Template (gen-book.mjs redesign)

The generator's output templates must match the rich schema. Below are the
target markdown structures.

#### Concept note target

```markdown
---
title: "Capital"
snippet: "Value that valorizes itself through ceaseless circulation"
type: "concept"
source_chapter: [4]
---
# Capital

[synthesis prose with inline [[links]]]

## Key Examples

**[example.label]**

[example.setup]

> [example.quote]
>
> — [example.chapter_ref]

## Why It Matters

[why_it_matters prose with inline [[links]]]

## Source References

- Chapter 4: The Transformation of Money into Capital — [description if available]
```

Rules for generator:
- If `key_examples` is empty (shouldn't happen): fall back to a bare `## Key Examples` section
  with a placeholder — do not silently drop the section
- If `why_it_matters` is empty: log a warning and use a fallback flat Related Notes section
- Source References: if `chapter_ref` from a key example includes the chapter, use it to
  build a richer source reference entry; otherwise use chapter label from config

#### Thread note target

```markdown
---
title: "Money Becomes Capital by Buying Labor-Power"
snippet: "..."
type: "thread"
parent: "Capital Is Self-Expanding Value Built on Unpaid Labor"
source_chapter: [4]
---
# Money Becomes Capital by Buying Labor-Power

[claim paragraph]

## The Argument

1. **[point.label]**
   [[Concept A]], [[Concept B]] — [point.text]

   > [point.quote]
   >
   > — [point.chapter_ref]

2. **[next point.label]**
   ...

## Sub-threads

- [[Child Thread A]]

## Source References

- Chapter 4: The Transformation of Money into Capital — primary
```

Rules for generator:
- Each point renders as: bold-labeled heading, then concept links + em-dash + text on
  the next line (matching nexus convention), then the blockquote if non-empty
- The `## Related Concepts` flat list is removed; links live inline in the step text
- Sub-threads remain as a flat list
- Source References use per-chapter descriptions derived from config labels

#### Welcome note target

The Welcome note must be restructured from a single flat list into multiple
named reading path sections. The generator cannot produce this automatically —
it requires a dedicated Welcome-writing agent in Phase 5 that receives the full
thread tree and concept list and writes categorized reading paths.

Target structure:
```markdown
---
title: "Welcome"
snippet: "Entry point to ..."
---
# [Book Title]

[2-paragraph book summary — what the book argues and why it matters]

These notes organize the book into [N] concept notes and [M] argument threads.

## Reading Paths

**Core Thesis**
- [[Root Thread]] — [brief description]

**[Theme Group 1 Name]**
- [[Thread A]] — [description]
- [[Thread B]] — [description]

**[Theme Group 2 Name]**
- [[Thread C]] — [description]
...

Use the Concept Dictionary to browse individual concepts, or open [[About]] for
source and method details.
```

The Welcome-writing agent must decide how to group threads thematically — that
is judgment that cannot be templated, only guided.

### SKILL.md Update Specification

Two files in `infinity-notes-skills` need updates.

#### `skills/author-notes/SKILL.md` — major update

**Add: Pre-pass mandate (new section before "Note Format")**

The skill must document the 3-pass process as mandatory, not optional. It must
explain *why* the pre-pass is required (you cannot write inline links until you
know what notes exist). Reference the practitioner recipe in
`.ai/analyses/01_book-to-infinity-notes-recipe.md` as the authoritative
full-length procedure.

The skill's own note format templates (already correct) should be cross-referenced
with explicit language: "Do not write any concept or thread note before completing
the concept inventory and thread skeleton. The pre-pass is not optional."

**Strengthen: Concept note template**

Current template shows Key Examples and Why It Matters but does not specify:
- Synthesis paragraph must include at least 2 inline `[[links]]`
- Each Key Example must have: (a) a framing sentence naming the example,
  (b) a setup paragraph, (c) a verbatim quote, (d) attribution in the format
  `— Chapter N: Title, on description`
- Why It Matters must include at least 2 inline `[[links]]`
- Source References must include a per-chapter description, not just the title

Add these as explicit checklist items.

**Strengthen: Thread note template**

Current template shows bold-labeled points but does not specify:
- Each point must be bold-labeled (a heading summarizing the step in ≤ 10 words)
- The line after the label must be: `[[Concept]] — prose explanation with inline links`
- A verbatim quote must follow if the source text has one that crystallizes the point
- The flat `## Related Concepts` section must NOT appear; links belong inline

Add these as explicit checklist items.

**Add: Quality bar section**

Add a section titled "Quality Bar" that:
- Points to `examples/nexus/` as the reference implementation
- Lists three notes that exemplify the standard: one concept and one thread
- States that Tier 3 (nexus standard) is the minimum acceptable output
- Describes the most common failure modes (Tier 1 and Tier 2 patterns) with
  specific symptoms to watch for

**Add: Inline linking requirements**

Add a dedicated section on inline linking that specifies:
- Every synthesis paragraph must link to 2-3 related concepts
- Every Why It Matters section must link to 2-3 related concepts/threads
- Every thread argument step must link to 1-2 concepts inline
- Links must represent real intellectual dependency, not association
- The flat `## Related Notes` / `## Related Concepts` pattern is a fallback,
  not the target; inline links are always preferred

**Strengthen: Source References format**

Specify the attribution format explicitly:
```
## Source References

- Chapter N: Title — what aspect of this concept is covered here
- Chapter M: Title — what aspect of this concept is covered here
```

And for quotes:
```
> Verbatim quote.
>
> — Chapter N: Title, on the specific topic being quoted
```

#### `skills/author-notes/SKILL.md` — minimal changes needed

The Note Format section's templates are already close to correct. The main
additions are the pre-pass mandate, quality bar section, inline linking
requirements, and source reference format.

The "Note Authoring Checklist" at the bottom should gain:
- `[ ]` Every concept note has a Key Examples section with ≥1 verbatim quote
- `[ ]` Every concept note has a Why It Matters section with ≥2 inline links
- `[ ]` Every thread note's argument steps are bold-labeled
- `[ ]` Every thread note's argument steps have inline concept links (not a flat list)
- `[ ]` Source References entries include per-chapter descriptions
- `[ ]` Concept inventory and thread skeleton exist in book-build/ before any note was written

---

## Implementation Plan

Three tracks. Tracks A and B are independent and can proceed in parallel.
Track C depends on Track B completing.

### Track A: Update `author-notes/SKILL.md`

1. Add pre-pass mandate section
2. Add quality bar section (nexus reference, failure mode descriptions)
3. Add inline linking requirements section
4. Strengthen concept note template with explicit requirements
5. Strengthen thread note template with explicit requirements
6. Strengthen source reference format
7. Update authoring checklist

This is text-only changes in `infinity-notes-skills`. Run `npm run lint:md`
and `npm run validate:skills` after editing.

### Track B: Redesign the automated pipeline

**B1: Update the JSON schema**

The synthesis agent schema must be updated to include:
- `concepts[].key_examples[]` with `{label, setup, quote, chapter_ref}`
- `concepts[].why_it_matters` string with inline links
- `threads[].points[]` changed from `string[]` to `{label, concept_links, text, quote, chapter_ref}[]`

**B2: Add Phase 2 (Chapter Map agent)**

A lightweight pre-pass agent that reads all source chapters and produces
`book-build/chapter-map.md`. One agent per chapter; aggregate results.

**B3: Add Phase 3 (Concept Inventory + Thread Skeleton agent)**

A medium-weight agent that reads the chapter map and proposes:
- Canonical concept name table with descriptions and planned links
- Thread skeleton as indented tree

This is a human checkpoint: Remy reviews and approves before Phase 4 begins.

**B4: Update Phase 4 synthesis agents**

Agents in Phase 4 receive:
- Source chapter(s) verbatim
- The complete approved concept name list (from inventory)
- The complete approved thread name set (from skeleton)
- A quality example: one nexus concept note + one nexus thread note embedded
  in the prompt
- The rich JSON schema (B1)

Return: rich JSON (not just names — full output, because names are now stable).

**B5: Redesign gen-book.mjs templates**

Update `gen-book.mjs` to render:
- Concept notes: synthesis → Key Examples (with framing + blockquotes) → Why It Matters → Source References with descriptions
- Thread notes: claim → bold-labeled steps (with inline links + blockquotes) → Sub-threads → Source References
- Welcome note: delegate to Phase 5 Welcome-writing agent instead of templating

**B6: Add Phase 5 Welcome-writing agent**

A single agent that receives the complete thread tree and writes the Welcome
note with multiple named reading path sections organized by theme, not by Part.

### Track C: Regenerate existing books

Once Track B is complete, regenerate all three books (a-world-appears, capital,
square-and-tower) using the redesigned pipeline. The existing `book-build/`
directory may not exist for these books; a lightweight Chapter Map pass can
reconstruct it. The Concept Inventory and Thread Skeleton will need to be
created and reviewed before the note-writing pass proceeds.

Order of operations per book:
1. Run Phase 2 (Chapter Map) from existing `notes/source/` chapter files
2. Run Phase 3 (Concept Inventory + Thread Skeleton); human review
3. Run Phase 4 (Note Writing) with full name set
4. Run Phase 5 (Welcome + Validation)
5. Deploy via `upload.sh`

---

## Open Questions

**Q1: Human review checkpoint for Phase 3**

The concept inventory and thread skeleton require judgment calls that are
better made by Remy than by a generator: what counts as a concept vs. an
example, whether two near-synonyms should be merged, whether the thread
hierarchy reflects the book's actual argument. How much of Phase 3 output
should be reviewed manually before Phase 4 begins?

Proposal: Phase 3 always produces a draft for review. Phase 4 does not
auto-start. Remy approves or edits the inventory and skeleton, then triggers
Phase 4.

**Q2: Quote length — RESOLVED**

No hard cap. Quotes should be as long as needed to convey the concept or idea
faithfully. A single crisp sentence is preferred when sufficient; a denser
passage may require 3-4 sentences. The criterion is "does this quote best
deliver the idea?" not "does it fit within N words." At least one quote per
concept is required.

**Q3: Concept name stability across chapters**

In large books (Capital: 25 chapters, Square and Tower: 60), a concept may be
named slightly differently in different chapters. The Phase 3 inventory
establishes canonical names, but Phase 4 agents (one per chapter group) may
still propose names that drift. Options:

A) Inject the full canonical name list into every Phase 4 agent prompt and
   require agents to use only names from the list for the concept_links field
B) Allow agents to propose new concepts in Phase 4 and merge into the canonical
   set before generating notes
C) Run a second inventory pass after Phase 4 to catch drift before generation

Proposal: Option A is simplest. Phase 4 agents may only use names from the
approved inventory for inline links; they may add new concepts but must flag
them explicitly. The generator then logs any unflagged new names as warnings.

**Q4: Schema versioning for gen-book.mjs**

The current `gen-book.mjs` is tied to the flat schema. The redesign will be
incompatible. Options:

A) Rename the current script and write a new `gen-book-v2.mjs`
B) Update `gen-book.mjs` in place, since the old section JSON files for the
   three books will be regenerated anyway
C) Make `gen-book.mjs` schema-version-aware and support both

Proposal: Option B. The three existing books will be fully regenerated with
the new pipeline; there is no need to preserve backward compatibility with
the flat schema. The old section JSON files in `/tmp/` are ephemeral.

**Q5: book-build/ directory placement**

Nexus stores planning artifacts in `book-build/` inside the example directory,
alongside `notes/` and `meta.json`. This is the right pattern for checked-in
books. For the automated pipeline, the same structure should be followed —
`book-build/` goes inside the book directory, not in `/tmp/`. This means the
pipeline must write Phase 2 and Phase 3 output to the book directory, not just
use it as in-memory state.

**Q6: Reusability of gen-book.mjs across future books**

The current `gen-book.mjs` lives in `/tmp/` and is not version-controlled.
Now that it is a core piece of the pipeline, it should live somewhere durable.
Options:

A) Add it to `infinity-notes-skills/scripts/` as a shared generation utility
B) Add it to `infinity-notes/scripts/` as an example-generation tool
C) Leave it as an ad-hoc script generated per book

Proposal: Option A. The script is conceptually part of the `author-notes`
skill and should be distributed alongside it. It can live at
`infinity-notes-skills/skills/author-notes/scripts/gen-book.mjs` with a
companion `book-config.schema.json` documenting the config format.

---

## Appendix A: Side-by-Side Quality Comparison

### Concept note: current vs. target

**Current (capital/notes/concepts/Capital.md, excerpt):**
```markdown
---
title: "Capital"
snippet: "Value that valorizes itself..."
type: "concept"
source_chapter: [4]
---
# Capital

Marx defines capital not as a thing (a pile of money or a stock of goods) but
as a self-moving process: value that passes back and forth between the money-
form and the commodity-form while continuously enlarging its own magnitude...

## Related Notes

- [[The General Formula for Capital]]
- [[Surplus-Value]]
- [[Labor-Power]]

## Source References

- Chapter 4. The Transformation of Money into Capital
```

**Target (modeled on nexus quality):**
```markdown
---
title: "Capital"
snippet: "Value that valorizes itself through ceaseless circulation"
type: "concept"
source_chapter: [4]
---
# Capital

Marx defines capital not as a thing but as a self-moving process: [[Value]] in
continuous motion between money-form and commodity-form, enlarging its own
magnitude with each circuit. Only money deployed to purchase [[Labor-Power]] and
return augmented is capital; money spent on consumption is not. This makes
capital not a quantity but a social relation sustained by the extraction of
[[Surplus-Value]].

## Key Examples

**The general formula M-C-M' reveals that selling at a profit is capital's
defining act**

The simple commodity circuit (C-M-C) moves from commodity to money to a
different commodity — selling one thing to buy another. The capitalist circuit
(M-C-M') begins with money and ends with more money; the purpose is not use
but self-expansion.

> "The circuit M-C-M ... is therefore in reality only M-C-M', i.e. M + ΔM —
> the original sum advanced, plus an increment."
>
> — Chapter 4: The Transformation of Money into Capital, on the general formula

**The capitalist is personified capital, not a person with a goal**

Marx insists that the drive to valorize is not a personal ambition but a
structural compulsion: the capitalist functions as the conscious bearer of the
movement M-C-M', whose soul is the self-expansion of value.

> "Use-values must therefore never be looked upon as the real aim of the
> capitalist; neither must the profit on any single transaction. The restless
> never-ending process of profit-making alone is what he aims at."
>
> — Chapter 4: The Transformation of Money into Capital, on the capitalist's motive

## Why It Matters

Capital's definition as a process rather than a thing explains why the capitalist
cannot simply stop accumulating — the drive is not personal greed but structural
compulsion. This connects to [[Accumulation of Capital]] (which shows the circuit
operating at the social scale) and to [[The Reserve Army of Labor]] (which shows
what happens when the circuit's pace forces labor out). The analysis of capital
as a process, not a stock, is also what makes the [[Rate of Surplus-Value]] the
key diagnostic tool: it measures how successfully the circuit extracts unpaid
labor on each pass.

## Source References

- Chapter 4: The Transformation of Money into Capital — defines capital through
  the general formula; introduces the capitalist as personified capital
```

### Thread note: current vs. target

**Current (capital/notes/threads/Value Originates in Labor and Appears as Money.md, excerpt):**
```markdown
## The Argument

1. Every commodity is both a use-value and a bearer of value, and its value
   is set by socially necessary labor time.
2. The labor that makes commodities has a double character: concrete labor
   makes use-values, abstract labor creates value.
3. The value-form develops step by step until one commodity, money, becomes
   the universal equivalent.
```

**Target:**
```markdown
## The Argument

1. **Every commodity has two faces: use-value and value**
   [[Commodity]] — A commodity satisfies a want (use-value) but also
   embodies abstract human labor (value). These two aspects exist in tension:
   use-value is concrete and qualitative; value is homogeneous and quantitative.
   The distinction underlies everything that follows.

   > "Every useful thing, as iron, paper, etc., may be looked at from the two
   > points of view of quality and quantity."
   >
   > — Chapter 1: The Commodity, on the dual nature of commodities

2. **Labor has a double character that mirrors the commodity's**
   [[Abstract Labor]], [[Socially Necessary Labor Time]] — The concrete labor
   that produces use-values (weaving, tailoring) is qualitatively different
   across trades. But all labor, as abstract human labor — expenditure of
   human energy — is commensurable. [[Value]] measures this abstract labor,
   not the concrete kind.

   > "On the one hand, all labor is, speaking physiologically, an expenditure
   > of human labor-power, and in its character of identical abstract human
   > labor, it creates and forms the value of commodities."
   >
   > — Chapter 1: The Commodity, on the dual character of labor
```

---

## Appendix B: File Locations Summary

| Artifact | Current location | Target location |
|---|---|---|
| EPUB extraction CLI | `infinity-notes-skills/skills/capture-epub/scripts/epub-extract/` | Same (no change) |
| Book generator script | `/tmp/gen-book.mjs` (ephemeral) | `infinity-notes-skills/skills/author-notes/scripts/gen-book.mjs` |
| Book config schema | Not documented | `infinity-notes-skills/skills/author-notes/scripts/book-config.schema.json` |
| Phase 2-3 artifacts | Not persisted | `examples/<book>/book-build/` |
| author-notes skill | `infinity-notes-skills/skills/author-notes/SKILL.md` | Same (content update) |
| Practitioner recipe | `.ai/analyses/01_book-to-infinity-notes-recipe.md` | Same (no change) |
