# Book-to-Infinity-Notes: A Practitioner's Manual

## Overview

This manual describes a repeatable process for transforming a book into an
infinity-notes site — an interconnected, browseable knowledge graph that
compresses the book's ideas into navigable concept entries and argument threads,
with detailed references back to the source text.

The result is a site that serves two audiences: someone who has read the book and
wants a navigable reference, and someone who hasn't read the book and wants to
understand its ideas independently.

---

## Part 1: Setup

### 1.1 Prerequisites

**Inputs:**
- `SOURCE_BOOK_MD_ROOT` — a directory of markdown files extracted from the book
  (e.g., from EPUB conversion). Each file represents a chapter or section, with
  YAML frontmatter preserving metadata (chapter index, title, domain tags).
- A working installation of Node.js and pnpm.

**Outputs:**
- An infinity-notes site with two layers of interconnected notes:
  - **Concept notes** — atomic, reusable knowledge entries
  - **Thread notes** — hierarchical representations of the author's arguments

### 1.2 Scaffold the Project

```bash
pnpm dlx create-infinity-notes my-book-notes
```

Configure:
- **Site title** — the book's title or a descriptive name
- **Site description** — a one-sentence summary of what this note site covers
- **Author name** — the person creating the notes (not the book's author)

### 1.3 Directory Structure

After scaffolding, create the note directories:

```
notes/
├── Welcome.md              # Entry point — book overview + reading paths
├── About.md                # About this site, source citation, navigation guide
├── concepts/               # Atomic, reusable concept entries
│   ├── Concept-Name.md
│   └── ...
└── threads/                # Hierarchical argument/theme notes
    ├── Root-Argument.md
    ├── Sub-Argument.md
    └── ...
```

Remove the default starter notes (Getting Started.md, Example Note.md) — you
will replace them with book-derived content.

### 1.4 Frontmatter Schema

**Concept notes:**

```yaml
---
title: Human-Readable Concept Name
snippet: One-line description (used in hover previews and concept dictionary)
type: concept
source_chapter: [1, 3]       # Array of chapter indices where this concept appears
---
```

**Thread notes:**

```yaml
---
title: Human-Readable Thread Name
snippet: One-line summary of the argument this thread represents
type: thread
parent: Parent Thread Name    # The thread one level up in the hierarchy (omit for root)
source_chapter: [2]           # Array of chapter indices this thread draws from
---
```

**Welcome and About notes:**

```yaml
---
title: Welcome
snippet: Entry point to the [Book Title] infinity notes
---
```

No `type`, `parent`, or `source_chapter` fields needed on these.

### 1.5 Linking Conventions

- **`[[Concept Name]]`** — links to a concept note. The framework resolves this
  to the correct file in `concepts/` without the author needing to write the
  subdirectory path.
- **`[[Thread Name]]`** — links to a thread note. Same flat resolution.
- Links should represent real intellectual dependencies, not vague association.
  See the linking guidelines in Part 2 for detailed criteria.

---

## Part 2: Decomposition Recipes

Two recipes are provided. Recipe A (Two-Pass Hybrid) is recommended for most
books. Recipe B (Bottom-Up) is an alternative for books with less obvious
structure or when the practitioner prefers incremental discovery.

---

### Recipe A: Two-Pass Hybrid (Recommended)

#### Pass 1: The Mapping Read

**Goal:** Read the entire book and produce two working documents — a concept
inventory and a thread skeleton. These are planning artifacts, not finished
notes.

**Inputs:** `SOURCE_BOOK_MD_ROOT` (the chapter markdown files)
**Outputs:** `concept-inventory.md`, `thread-skeleton.md`

**Procedure:**

1. Read each chapter file in order, thoroughly. Do not skim — this is a real
   read. The purpose of calling it a "mapping read" is that the *output* is a
   map, not that the reading is shallow.

2. While reading, maintain two running documents:

**concept-inventory.md:**

```markdown
| Name | Description | Chapters | Notes |
|------|-------------|----------|-------|
| Zeugma | Figure of speech revealing hidden category boundaries | 0, 1 | Core illustrative device |
| Category Extension | Process by which concept boundaries grow through analogy | 1, 3, 4 | Central mechanism |
| Naive Analogy | Surface-level analogy based on superficial similarity | 7 | Has full chapter |
```

For each candidate concept, record:
- **Name** — what you'd call this note
- **Description** — one sentence capturing the essence
- **Chapters** — where it appears (by chapter index from the source files)
- **Notes** — anything that will help during the deep pass (e.g., "revisited with
  new examples in Ch.5", "overlaps with Category Extension — clarify boundary")

**thread-skeleton.md:**

```markdown
Analogy as the Core of Cognition (root) [Prologue]
├── Every Word Names a Living Category [Ch. 1-2]
│   ├── How Words Evoke Far More Than Dictionaries Capture [Ch. 1]
│   ├── How Phrases Build on Word Categories [Ch. 2]
│   └── How Context Shapes Category Boundaries [Ch. 1-2]
├── Analogy Is Invisible and Ubiquitous [Ch. 3]
│   ├── The Ocean of Analogies We Never Notice [Ch. 3]
│   └── Categorization Itself Is Analogy [Ch. 3-4]
├── Abstraction Emerges Through Analogy [Ch. 4]
│   ├── How Categories Slide Between Levels of Abstraction [Ch. 4]
│   └── How Concepts Grow Through Successive Analogies [Ch. 4]
├── Analogies Can Mislead [Ch. 5-6]
│   ├── How Surface-Level Analogies Manipulate Thinking [Ch. 5]
│   └── How We Learn to Manipulate Analogies Back [Ch. 6]
└── Analogies Can Transform Knowledge [Ch. 7-8]
    ├── Naive Analogies as Starting Points [Ch. 7]
    └── Scientific Analogies That Shook the World [Ch. 8]
```

Each node includes the chapter(s) it draws from. The tree represents the
author's *argument structure*, not the chapter order. Chapters are the author's
presentation sequence; the argument may cut across chapters or reorganize them.

3. After finishing the book, review both documents:

**Concept inventory review:**

Ask these questions for each entry:

- *Is this really a concept, or is it an example?* A concept is a reusable idea
  that appears in multiple contexts or serves as a building block for arguments.
  An example is a specific instance used to illustrate a concept. Examples belong
  *inside* concept notes, not as separate notes.

  Good concept: "Category Extension" — a mechanism invoked throughout the book.
  Not a concept: "The child who learns the word 'chair'" — an example of
  category extension.

- *Is this really a concept, or is it an argument?* Concepts describe *what
  something is*. Arguments describe *a claim the author is making*. If you can
  rephrase it as "Hofstadter argues that X," it's a thread, not a concept.

  Good concept: "Zeugma" — a thing that exists and can be defined.
  Not a concept: "Zeugmas reveal the hidden complexity of everyday words" — that's
  an argument (thread).

- *Does this concept recur, or is it a one-off?* Concepts that appear in only
  one passage and are never referenced again may not warrant their own note.
  They might be better as a paragraph within a related concept note.

- *Is this concept distinct from others in the inventory?* Look for entries that
  a reader would confuse with each other. Either merge them or write a clear
  note about how they differ.

- *Could this concept be split?* If the description requires "and" to capture
  two distinct ideas, consider splitting.

**Concept inventory red flags:**

| Symptom | Likely Problem | Action |
|---------|---------------|--------|
| Fewer than 10 entries for a full-length book | Grouping too coarsely | Re-read with finer attention to named ideas |
| More than 100 entries | Treating examples as concepts | Review each: is this a reusable idea or a specific instance? |
| Many entries from a single chapter, few from others | Uneven attention | Re-read underrepresented chapters |
| Entries that are just chapter titles | Copying structure, not analyzing | Rethink: what *concepts* does this chapter introduce? |

**Thread skeleton review:**

Ask these questions about the tree:

- *Does the root node capture the book's central thesis?* If you had to explain
  the book in one sentence, does the root node say it?

- *Do the top-level branches represent the major pillars of the argument?* If
  you read only these, would you understand the book's structure?

- *For each parent-child relationship: does the child *support* or *elaborate*
  the parent?* If the relationship is merely "is related to," it's not a valid
  hierarchy link. Related topics should be connected via `[[links]]` within
  notes, not via parent-child structure.

- *Is the tree deeper than 4 levels anywhere?* If so, you're probably
  over-decomposing. Consider whether some nodes can be paragraphs within their
  parent note rather than separate notes.

- *Is the tree only 1 level deep?* If so, you're probably just listing chapters.
  Look for the sub-arguments within each chapter.

- *Are there threads that don't fit the tree?* They might be:
  - A concept masquerading as a thread (move to concept inventory)
  - A cross-cutting theme (consider making it a concept that multiple threads link to)
  - Evidence that the tree needs restructuring

**Thread skeleton red flags:**

| Symptom | Likely Problem | Action |
|---------|---------------|--------|
| Tree mirrors the table of contents exactly | Copying chapters, not analyzing arguments | Ask: what is the author *arguing* in each chapter? |
| Nodes are named after chapters | Same problem | Rename to capture the *claim*, not the chapter title |
| Many sibling nodes at same level (>7) | Flat structure, not enough hierarchy | Group related siblings under a new parent |
| Orphan nodes that don't connect to the tree | Missing parent or wrong categorization | Find the argument it supports, or recategorize |

---

#### Pass 2: Deep Extraction

**Goal:** Write all concept notes and thread notes, chapter by chapter, guided
by the mapping artifacts.

**Inputs:** `SOURCE_BOOK_MD_ROOT`, `concept-inventory.md`, `thread-skeleton.md`
**Outputs:** All notes in `notes/concepts/` and `notes/threads/`

**For each chapter, in order:**

##### Step 2a: Re-read the chapter

Read the chapter carefully. You have already read it once during the mapping
pass; this time you are reading with specific extraction goals.

##### Step 2b: Write/expand concept notes

For each concept that appears in this chapter (check the inventory):

1. **If the concept note doesn't exist yet, create it:**

   a. Write the **synthesis paragraph** first. This is the most important part
   of the note. In 2-4 sentences, in your own words, explain what this concept
   is and why it matters. The test: could someone who has never read the book
   understand this concept from your paragraph alone?

   Good synthesis:
   > A zeugma is a figure of speech in which one word is applied to two others
   > in different senses — as in "I'll meet you in five minutes and the garden."
   > Hofstadter and Sander use zeugmas as a diagnostic tool: every zeugma
   > reveals that a seemingly simple word actually names a complex category with
   > multiple distinct senses that speakers navigate unconsciously.

   Bad synthesis:
   > Zeugma is a concept discussed in the prologue and chapter 1. It is a
   > figure of speech that Hofstadter finds interesting.

   The good version tells you what a zeugma *is*, gives an example, and explains
   *why it matters in the context of the book*. The bad version tells you nothing
   a table of contents wouldn't.

   b. Select **key quotes**. Criteria for a good quote:
   - It defines or crystallizes the concept better than your paraphrase could
   - It contains a vivid, memorable example
   - It shows the author's reasoning process, not just a conclusion
   - It would lose something essential if you paraphrased it

   For each quote, include:
   - The quote itself (blockquoted)
   - The chapter and approximate location (section heading if available)
   - A brief framing sentence before the quote explaining why it's included

   Good quote usage:
   > Hofstadter illustrates how "in" encompasses a vast invisible category:
   >
   > > "I'll meet you in five minutes and the garden" — here the word "in"
   > > is used in two completely different senses, temporal and spatial, yet
   > > no native speaker blinks an eye.
   >
   > — Prologue, "Giving Analogy its Due"

   Bad quote usage:
   > > [three paragraphs of block-quoted text with no framing]

   c. Write the **"Why It Matters"** section. This is where you connect the
   concept to the book's larger argument and to other concepts. This is where
   `[[links]]` naturally emerge.

   Ask: How does this concept serve the book's thesis? What other concepts does
   it depend on? What concepts depend on it?

   d. Add **source references**. List every chapter where this concept appears,
   with the section or topic within that chapter.

2. **If the concept note already exists (written for a prior chapter), expand it:**

   a. Does this chapter add new examples? Add them to the Key Examples section.

   b. Does this chapter deepen the definition? Update the synthesis paragraph.

   c. Does this chapter connect the concept to new ideas? Add links in the
   "Why It Matters" section.

   d. Update `source_chapter` in frontmatter to include this chapter index.

##### Step 2c: Write thread notes

For each thread node in the skeleton that maps to this chapter:

1. **State the author's claim** in one clear sentence at the top of the note.
   This is the thread's thesis — what the author is arguing in this part of
   the book.

   Good claim: "Hofstadter argues that every word in every language names not a
   fixed thing but a living, evolving category that grows through analogy with
   each new experience."

   Bad claim: "This section is about words and categories."

2. **Reconstruct the argument.** In your own words, lay out the supporting
   points in logical order. The author's presentation order may differ from the
   logical order — reorganize if it makes the argument clearer.

   For each supporting point:
   - State the point
   - Link to the concept(s) it invokes: "This is demonstrated through
     [[Zeugma]]s, which reveal..."
   - Include a key quote if the author's phrasing is particularly compelling

3. **Link to child threads** in a "Sub-threads" section at the end. These are
   the threads one level down in the skeleton.

4. **Set the `parent` frontmatter field** to the parent thread's name.

5. **Add source references.**

##### Step 2d: After each chapter, review

- Does the skeleton still hold? The deep read often reveals that the author's
  argument structure is different from what the mapping read suggested. Adjust
  the skeleton.
- Are there new concepts you missed in the mapping read? Add them to the
  inventory and write the note.
- Are there concepts in the inventory that, upon deeper reading, should be
  merged or split? Do it now rather than deferring to reconciliation.

---

#### Pass 3: Reconciliation

**Goal:** Ensure the complete note graph is coherent, well-linked, and ready
for site build.

##### Step 3a: Concept boundary audit

For each concept note, ask:

- **Self-containment test:** If I showed this note to someone unfamiliar with
  the book, would they understand what the concept is and isn't?
- **Snippet test:** Does the snippet work as a standalone tooltip preview? It
  should be one line, self-contained, and jargon-free.
- **Boundary test:** Could this concept be confused with another concept in the
  collection? If so, sharpen the distinction or merge.
- **Split test:** Does this concept contain two ideas connected by "and"? If
  so, consider splitting.
- **Coverage test:** Does the source_chapter list include every chapter where
  this concept meaningfully appears?

##### Step 3b: Thread hierarchy audit

For each thread note, ask:

- **Claim test:** Does the opening sentence state a clear claim? Can you
  rephrase it as "The author argues that X because Y"?
- **Parent test:** Is the parent-child relationship "supports/elaborates" or
  merely "is related to"? Only the former is valid.
- **Compression test:** If I read only the top-level threads, do I get the
  book's core argument in compressed form? If I then read a thread's children,
  do I get deeper understanding of that specific point?
- **Orphan test:** Are there thread notes with no parent that aren't the root?
  They need to be placed in the hierarchy or reconsidered.

##### Step 3c: Link audit

For every `[[link]]` across all notes, ask:

- **Necessity test:** If I removed this link, would the reader lose something
  important? If not, remove it.
- **Direction test:** Does this link help the reader of *this* note understand
  *this* note? A link is not a "see also" — it should serve the current context.
- **Bidirectional test:** The target note's "Links to this note" section will
  show this note. Does that make sense from the target's perspective? A concept
  note about "Zeugma" showing a backlink from "How Words Build Categories" is
  useful. A concept note about "Zeugma" showing a backlink from every thread
  in the book is noise.
- **Resolution test:** Does this link resolve to an actual note? Check that the
  name matches an existing file exactly.

**Link decision guidelines:**

| Situation | Link? | Reasoning |
|-----------|-------|-----------|
| Thread invokes a concept as part of its argument | Yes | The concept is essential to understanding the argument |
| Thread mentions a concept in passing | No | Passing mentions create noise in the backlinks |
| Two concepts have a dependency (understanding A requires understanding B) | Yes, from A to B | Reader of A needs B |
| Two concepts are loosely related but independent | No | Loose association isn't a link |
| Thread builds on another thread's conclusion | Yes | Argumentative dependency |
| Thread covers a similar topic to another thread | No | Similarity isn't dependency |

##### Step 3d: Write the Welcome note

The Welcome note is the entry point to the entire site. It has two sections:

1. **Book overview** (3-5 paragraphs):
   - What the book is about (title, authors, central thesis)
   - Why it matters (the book's significance and contribution)
   - What the reader will find in these notes

2. **Reading paths** — curated entry points for different interests:
   - "If you're interested in linguistics, start with [[thread about words]]"
   - "If you're interested in scientific discovery, start with [[thread about
     scientific analogies]]"
   - "For the core thesis, start with [[root thread]]"
   - Links to top-level thread nodes

##### Step 3e: Write the About note

- Source book citation (title, authors, publisher, year)
- How to navigate: what concepts and threads are, how linking works
- Who created these notes and when

---

### Recipe B: Bottom-Up (Alternative)

Use this recipe when:
- The book has no obvious argument structure (e.g., essay collections)
- You prefer to discover structure incrementally
- The book is very long and a full mapping read isn't practical

**Procedure:**

Same as Pass 2 of Recipe A, but without the concept inventory and thread
skeleton. The practitioner:

1. Reads chapter by chapter
2. Creates concept notes whenever a concept is encountered for the first time
3. Creates thread notes whenever an argument becomes apparent
4. Builds the hierarchy as it emerges — initially threads may be flat, and
   parent-child relationships are added as the structure becomes clear

**Important:** The reconciliation pass (Pass 3) will be substantially heavier
with this approach. Expect to:
- Merge many overlapping concept notes
- Restructure the thread hierarchy significantly
- Discover missing threads that connect existing ones
- Find that some early concept notes were actually threads, and vice versa

The trade-off is less upfront planning in exchange for more cleanup at the end.

---

## Part 3: Site Build & Deploy

### 3.1 Framework Modifications

The infinity-notes framework requires several modifications to support
book-derived sites. These are one-time changes to the codebase.

#### 3.1.1 Subdirectory Support

The note discovery system must recurse into `concepts/` and `threads/`
subdirectories. Changes needed:

- **Note discovery** (`server/helpers/notes.ts`): Recursive directory traversal
  to find `.md` files in all subdirectories under `notes/`.
- **Note path storage**: Notes store their path relative to the `notes/`
  directory, including the subdirectory (e.g., `concepts/Zeugma`).
- **URL routing**: Already handled — the existing `[...paths].tsx` catch-all
  route naturally supports paths like `/concepts/Zeugma`.

#### 3.1.2 Flat Link Resolution

Authors write `[[Zeugma]]`, not `[[concepts/Zeugma]]`. The framework must
resolve short names to full paths.

Resolution strategy:
1. Exact match on full path (for backwards compatibility and explicit links)
2. If no exact match, search all notes for one whose filename (basename without
   extension) matches the link text
3. If multiple matches found, this is an error — note names must be unique
   across all subdirectories

Changes needed:
- **Backlink resolution** (`server/helpers/notes.ts`): The `getHydratedNote()`
  function and the backlink scanner both need the resolution helper.
- **Markdown tokenizer** (`app/helpers/markdown.tsx`): No change needed — the
  regex already extracts the raw link text.
- **Client API** (`app/client/notes.ts`): URL-encode paths that contain slashes.

#### 3.1.3 Frontmatter Extensions

New optional fields: `type`, `parent`, `source_chapter`.

Changes needed:
- **TypeScript interfaces** (`app/interfaces/note.ts`): Add optional fields to
  `Note` and `NotePreview`.
- **Frontmatter parsing** (`server/helpers/notes.ts`): Extract new fields from
  YAML and assign to note objects.

#### 3.1.4 Concept Dictionary Component

A browseable A-Z dictionary of all concept notes, rendered at the bottom of
every note page.

Behavior:
- Collapsed by default. Header: "Concept Dictionary (N concepts)"
- A-Z letter bar — horizontal row of clickable letters
- Clicking a letter expands that letter's section (accordion — one letter at a time)
- Each entry shows: concept name + snippet
- Clicking an entry opens the concept note (stacks in the browser)

Changes needed:
- **New component** (`app/components/concept-dictionary.tsx`)
- **Integration** (`app/components/notes-browser-item.tsx`): Render below
  `<NoteLinks />`
- **Data**: Filter all notes by `type: concept`, include in server-side props.
  Piggyback on existing notes cache for performance.

#### 3.1.5 Thread Breadcrumb Component

A breadcrumb trail at the top of thread notes showing the path from root to
current note.

Behavior:
- Only appears on notes with `type: thread` and a `parent` field
- Shows: `Root Thread > Parent Thread > Current Thread`
- Each ancestor is a clickable link that stacks the parent note
- Walks the `parent` chain recursively (uses client-side notes cache)

Changes needed:
- **New component** (`app/components/thread-breadcrumb.tsx`)
- **Integration** (`app/components/notes-browser-item.tsx`): Render above the
  note title, only when `note.type === 'thread' && note.parent`.

#### 3.1.6 Note Type Badge

A subtle visual indicator near the note title showing "concept" or "thread."

Changes needed:
- Small addition to `notes-browser-item.tsx` — render a styled badge based on
  `note.type`.

### 3.2 Template Updates

The `create-infinity-notes` template should include:
- Empty `notes/concepts/` and `notes/threads/` subdirectories
- Example concept and thread notes demonstrating the format
- Updated starter Welcome note referencing the example notes

### 3.3 Verification Checklist

Before considering the site complete, verify:

- [ ] Every `[[link]]` resolves to an existing note (no broken links)
- [ ] Every concept note appears in the concept dictionary
- [ ] Every thread note with a `parent` has a working breadcrumb
- [ ] The Welcome page links to all top-level thread nodes
- [ ] Hover previews work for notes in subdirectories
- [ ] Stacking works across subdirectories
- [ ] Mobile fallback works for both note types
- [ ] No orphan notes — every note is reachable from Welcome
- [ ] All snippets read well as standalone tooltip text
- [ ] Source references are accurate (chapter indices match source files)

### 3.4 Deploy

Standard Next.js deployment. No special configuration beyond what infinity-notes
already requires. Recommended: Vercel for zero-config deployment.

---

## Appendix A: Concept Note Template

```markdown
---
title: [Concept Name]
snippet: [One-line description — self-contained, no jargon]
type: concept
source_chapter: [1, 3]
---

# [Concept Name]

[Synthesis paragraph: 2-4 sentences explaining what this concept is and why it
matters. Should be understandable without having read the book.]

## Key Examples

[Framing sentence for the quote:]

> [Key quote from the book]
>
> — [Chapter name], [section/location]

[Additional examples as needed, each with framing.]

## Why It Matters

[How this concept connects to the book's larger argument and to other concepts.
This is where [[links]] to other concepts and threads naturally appear.]

## Source References

- [Chapter name] — [what aspect of the concept is covered]
- [Chapter name] — [what aspect of the concept is covered]
```

## Appendix B: Thread Note Template

```markdown
---
title: [Thread Name]
snippet: [One-line summary of the argument]
type: thread
parent: [Parent Thread Name]
source_chapter: [2]
---

# [Thread Name]

[Opening claim: one sentence stating what the author argues in this part of
the book.]

## The Argument

[Reconstructed argument in logical order. For each supporting point:]

1. [Point stated clearly]
   [[Concept Link]] — [how the concept supports this point]

   > [Optional key quote if the author's phrasing is compelling]
   >
   > — [Chapter, section]

2. [Next point...]

## Sub-threads

- [[Child Thread 1]]
- [[Child Thread 2]]

## Source References

- [Chapter name] — [primary/supporting]
```

## Appendix C: Welcome Note Template

```markdown
---
title: [Book Title] — An Infinity Notes Exploration
snippet: Entry point to navigating [Book Title] as interconnected notes
---

# [Book Title]

*By [Author(s)], [Year]*

[2-3 paragraphs: What the book is about. Its central thesis. Why it matters.
Written for someone who may not have read the book.]

[1 paragraph: What these notes are — a compressed, navigable representation
of the book's ideas, organized as reusable concepts and hierarchical argument
threads.]

## Reading Paths

**The core argument:** Start with [[Root Thread]] to follow the author's
central thesis from beginning to end.

**By interest:**

- **[Topic 1]:** [[Relevant Thread]] explores [brief description]
- **[Topic 2]:** [[Relevant Thread]] covers [brief description]
- **[Topic 3]:** [[Relevant Thread]] examines [brief description]

**Individual concepts:** Use the Concept Dictionary at the bottom of any page
to browse and look up specific ideas.
```

## Appendix D: About Note Template

```markdown
---
title: About These Notes
snippet: How this site works and where the content comes from
---

# About These Notes

## Source

These notes are derived from **[Book Title]** by [Author(s)], published by
[Publisher], [Year].

## How to Navigate

This site organizes the book's ideas into two types of notes:

- **Concepts** — atomic entries defining individual ideas, terms, and
  mechanisms. Browse them via the Concept Dictionary at the bottom of any page.
- **Threads** — hierarchical notes tracing the author's arguments and themes.
  Follow the breadcrumb trail at the top of each thread to see where it fits
  in the larger argument.

Click any [[link]] to open that note alongside the current one. Notes stack
horizontally, so you can explore connections while keeping your context visible.

## Credits

Notes compiled by [Your Name], [Date].
```
