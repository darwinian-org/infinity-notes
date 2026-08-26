# Task 8: EPUB-to-Notes Quality Pipeline

**Status**: Planning
**Created**: 2026-06-29
**Author**: Claude + Remy
**Priority**: High
**References**: [.ai/analyses/04_epub-to-notes-quality-architecture.md, examples/nexus/, infinity-notes-skills/skills/author-notes/SKILL.md, /tmp/gen-book.mjs]

---

## Objective

Bring the EPUB-to-notes automated pipeline to nexus quality (Tier 3). The
current pipeline produces structurally valid notes but lacks the quote density,
inline linking, and section richness of the `examples/nexus/` reference. This
task restructures the pipeline into 5 explicit phases (chapter map → concept
inventory + thread skeleton → note writing → welcome/validation), updates the
agent synthesis schema to produce rich structured data, redesigns the generator
templates to emit it, and updates the author-notes skill to mandate this process
for long-term replicability.

The quality gap and root causes are documented in detail in
`.ai/analyses/04_epub-to-notes-quality-architecture.md`.

## Success Criteria

- [ ] `author-notes/SKILL.md` documents the 3-pass process as mandatory
- [ ] `author-notes/SKILL.md` templates match nexus quality spec
- [ ] `gen-book.mjs` lives in `author-notes/scripts/` (versioned, not in /tmp)
- [ ] `gen-book.mjs` accepts the rich schema and emits nexus-quality notes
- [ ] `a-world-appears`, `capital`, `square-and-tower` regenerated and redeployed at nexus quality
- [ ] `npm run lint:md`, `npm run validate:skills`, `npm run sync:cards` all pass

---

## Track A: Update `author-notes/SKILL.md`

File: `infinity-notes-skills/skills/author-notes/SKILL.md`

All edits are content additions/replacements. The frontmatter (`name`,
`description`) does not change. After all edits, run:

```bash
cd /Users/pureicis/dev/infinity-notes-skills
npm run lint:md
npm run validate:skills
npm run sync:cards
```

### A1: Add pre-pass mandate section

Insert a new section titled `## Book Authoring Process` immediately after the
`## Concepts and Threads` section (before `## Note Format`). This section
documents the 3-pass procedure and the human review checkpoint.

**New section content:**

```markdown
## Book Authoring Process

Creating a book follows a 3-pass process. **Do not write any concept or thread
note until the pre-pass is complete.** The pre-pass establishes canonical note
names, which are required to write accurate `[[inline links]]` throughout the
book.

See `.ai/analyses/01_book-to-infinity-notes-recipe.md` for the full practitioner
recipe. This section provides the essential process for the automated pipeline.

### Pre-pass: Build planning artifacts

Before writing any note, create `book-build/` in the book root and produce
three planning artifacts.

**1. `book-build/chapter-map.md`**

Read each source chapter and write one paragraph per chapter summarizing its
main argument and the key ideas it introduces. Format:

```markdown
## Chapter N: Title

One paragraph summary of this chapter's argument and key ideas.
```

**2. `book-build/concept-inventory.md`**

From the chapter map, identify all concepts the book introduces. Record each as
a table row with canonical name, one-sentence description, source chapters, and
planned links to other concepts:

```markdown
| Name | Description | Chapters | Planned links |
|---|---|---|---|
| Information Network | Large-scale system coordinating behavior via information flow | 1, 3, 5 | Story, Document, Self-Correcting Mechanism |
```

Review the inventory and ask for each entry:
- Is this a reusable **concept** (a thing that can be defined) or an **example**
  (a specific instance)? Examples belong inside notes, not as separate notes.
- Is this a **concept** (describes what something is) or an **argument**
  (a claim the author makes)? Arguments → threads, not concepts.
- Are any entries near-synonyms that should be merged?
- Does every entry have a clearly distinct boundary from its neighbors?

**3. `book-build/thread-skeleton.md`**

Map the book's argument structure as an indented tree:

```markdown
Root Thesis Statement [Chapters 1, 2]
├── Sub-argument A [Chapter 1]
│   ├── Supporting point A1 [Chapter 1]
│   └── Supporting point A2 [Chapter 2]
└── Sub-argument B [Chapters 3-5]
    └── Detail B1 [Chapter 4]
```

Review the skeleton and ask:
- Does the root capture the book's central thesis in one sentence?
- Does every parent-child relationship mean "supports or elaborates"? (If it
  means only "is related to", the child should be a concept or a link instead.)
- Is the tree 2-4 levels deep? Deeper = over-decomposing; 1 level = just
  listing chapters.

**Human review checkpoint.** After producing all three artifacts, stop and
review them with Remy before writing any notes. The concept names established in
the inventory and thread names established in the skeleton are the canonical
names used in all `[[links]]` throughout the book. Changing them later requires
editing every note that uses them.

### Writing notes

After the pre-pass is reviewed and approved, write notes with these inputs
always available:

- The source chapter text (from `notes/source/`)
- The complete canonical concept name list (from `book-build/concept-inventory.md`)
- The complete canonical thread name list (from `book-build/thread-skeleton.md`)

The canonical name lists are not optional context — they are required to write
inline links correctly. Every synthesis agent and every human practitioner must
have the full list before writing a single note.
```

### A2: Replace concept note template

Replace the existing concept note template (the markdown code block under
`### Concept note (\`notes/concepts/\`)`) with the following:

```markdown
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
it's included.

> Verbatim quote from the source.
>
> — Chapter N: Title, on description of what is being quoted

**Another example if needed**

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
- Chapter 3: Title — what aspect is covered here (extended examples, etc.)
```

**Required fields for every concept note:**
- Synthesis paragraph must contain ≥2 inline `[[links]]`
- `## Key Examples` must exist with ≥1 named example and verbatim quote
- `## Why It Matters` must exist and contain ≥2 inline `[[links]]`
- `## Source References` entries must each include a description after `—`

**Quote format and length:** Quotes should be exactly as long as needed to
faithfully convey the idea. A single crisp sentence is often sufficient; a
denser passage may require 2-4 sentences. There is no hard maximum. At least one
quote per concept is required.

**Attribution format:** `— Chapter N: Title, on brief description of what is quoted`
```

### A3: Replace thread note template

Replace the existing thread note template with the following:

```markdown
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
   the concept links into the argument. The [[Concept A]] does X, which leads
   to [[Concept B]] doing Y.

   > Verbatim quote crystallizing this point.
   >
   > — Chapter N: Title, on description

2. **Next step label**
   [[Concept]] — Prose with [[inline links]]...

   > Quote if one is available from the source.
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
- Each argument step must have a bold label (≤10 words, no terminal punctuation)
- The line after the label must be: `[[Concept]] — prose with [[inline links]]`
- A verbatim quote must follow each step when the source text supports it
- **Do not include a flat `## Related Concepts` section** — links belong inline
  in the step text

**Step format detail:**
The first token after the list item number is the bold label. The next line,
indented, starts with one or more `[[concept links]]` followed by an em-dash
and the explanatory prose. This mirrors the nexus convention exactly:

```markdown
1. **Label here**
   [[Concept A]], [[Concept B]] — Explanation prose using [[Concept A]] and
   connecting to [[Concept B]]...

   > Quote.
   >
   > — Chapter N: Title, on X
```
```

### A4: Add inline linking requirements section

Add a new section `### Inline linking requirements` inside `## Linking`, after
the existing `### When to link` subsection:

```markdown
### Inline linking requirements

Inline `[[links]]` inside prose are always preferred over a flat link list at
the bottom of the note. They give the reader context for why the linked note
matters at that specific point in the text.

**Minimum requirements:**
- Concept note synthesis paragraph: ≥2 inline `[[links]]`
- Concept note `## Why It Matters` section: ≥2 inline `[[links]]`
- Thread note each argument step body: ≥1 inline `[[link]]`

**Do not add** a flat `## Related Concepts` list to thread notes. If a concept
link isn't part of an argument step's prose, it shouldn't be there.

**Canonical names.** Links must use the exact canonical names from the concept
inventory and thread skeleton. If you find yourself wanting to link to something
that isn't in the canonical list, either add it to the inventory (if it's a new
concept) or don't link it (if it's a passing mention).
```

### A5: Add quality bar section

Add a new `## Quality Bar` section before `## Note Authoring Checklist`:

```markdown
## Quality Bar

The reference implementation is `examples/nexus/`. Every book produced with
these skills should match nexus quality. Use these notes as your standard:

- Exemplary concept: `examples/nexus/notes/concepts/Active Agent.md`
- Exemplary concept: `examples/nexus/notes/concepts/Self-Correcting Mechanism.md`
- Exemplary thread: `examples/nexus/notes/threads/Networks That Cannot Correct Errors Become Dangerous.md`
- Exemplary thread: `examples/nexus/notes/threads/Stories and Documents Build Human Networks.md`

**Concept note quality markers (all required):**
- Synthesis: 3-6 sentences with 2-3 inline `[[links]]`
- Key Examples: 2-4 named examples, each with framing prose + verbatim quote + `— Chapter N: Title, on X` attribution
- Why It Matters: full paragraph with 2-4 inline `[[links]]`
- Source References: per-chapter entries with description

**Thread note quality markers (all required):**
- Opening claim: 1-3 sentence paragraph
- Each argument step: bold label + `[[Concept]] —` prefix + full paragraph (2-4 sentences) + verbatim quote with attribution
- No flat `## Related Concepts` list
- Source References: per-chapter entries with description

**Common failure modes (do not ship these):**
- Tier 1: concept note has only a synthesis paragraph and a flat link list; thread steps are 1-sentence with no links or quotes
- Tier 2: concept has Why It Matters but no Key Examples quotes; thread steps have bold labels but no per-step quotes
- Tier 3 is the minimum: matches nexus quality in all categories
```

### A6: Expand authoring checklist

Add these items to the existing `## Note Authoring Checklist`:

```markdown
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
```

---

## Track B: Redesign the Automated Pipeline

### B1: Move and rewrite `gen-book.mjs`

**Current location:** `/tmp/gen-book.mjs` (ephemeral)
**Target location:** `infinity-notes-skills/skills/author-notes/scripts/gen-book.mjs`

Create `infinity-notes-skills/skills/author-notes/scripts/` directory and write
the new `gen-book.mjs` there. This is a substantial rewrite of the generator to
handle the rich schema. The config file format (root, parts, labels, aliases,
meta, etc.) does not change; only the section JSON schema changes.

**New concept emit function:**

```javascript
// Emit concept note with: synthesis → Key Examples → Why It Matters → Source References
function emitConceptNote(c, concepts, threads, CFG) {
  // synthesis paragraph (already contains inline [[links]] from agent)
  let body = `---\ntitle: "${c.name}"\nsnippet: "${escapeSnippet(c.snippet)}"\ntype: "concept"\nsource_chapter: ${fmArray(c.chapters)}\n---\n# ${c.name}\n\n${c.synthesis}\n`;

  // Key Examples section (required)
  if (c.key_examples && c.key_examples.length > 0) {
    body += `\n## Key Examples\n`;
    for (const ex of c.key_examples) {
      body += `\n**${ex.label}**\n\n${ex.setup}\n`;
      if (ex.quote && ex.quote.trim()) {
        body += `\n> ${ex.quote}\n>\n> — ${ex.chapter_ref}\n`;
      }
    }
  } else {
    // fallback: warn and use old-style single quote if present
    console.warn(`WARNING: concept "${c.name}" has no key_examples`);
    if (c.quote && c.quote.trim()) {
      body += `\n## Key Examples\n\n> ${c.quote}\n>\n> — *${CFG.meta.title}*\n`;
    }
  }

  // Why It Matters section (required)
  if (c.why_it_matters && c.why_it_matters.trim()) {
    body += `\n## Why It Matters\n\n${c.why_it_matters}\n`;
  } else {
    // fallback: warn and use flat related links
    console.warn(`WARNING: concept "${c.name}" has no why_it_matters`);
    const related = resolveRelated(c.related || [], concepts, threads, c.name);
    if (related.length > 0) {
      body += `\n## Related Notes\n\n${related.map(r => `- [[${r}]]`).join("\n")}\n`;
    }
  }

  // Source References
  body += buildConceptSourceRefs(c, CFG);

  return body;
}
```

**New thread emit function:**

```javascript
// Emit thread note with: claim → bold-labeled steps (with inline links + quotes) → Sub-threads → Source References
function emitThreadNote(t, concepts, CFG) {
  let fm = `---\ntitle: "${t.name}"\nsnippet: "${escapeSnippet(t.snippet)}"\ntype: "thread"\n`;
  if (t.parent) fm += `parent: "${t.parent}"\n`;
  if (t.chapters && t.chapters.size) fm += `source_chapter: ${fmArray(t.chapters)}\n`;
  fm += `---\n# ${t.name}\n\n${t.claim}\n\n## The Argument\n\n`;

  for (let i = 0; i < t.points.length; i++) {
    const p = t.points[i];
    if (typeof p === "string") {
      // legacy flat string (root/part threads from config)
      fm += `${i + 1}. ${p}\n`;
    } else {
      // rich structured point from agent
      const links = (p.concept_links || [])
        .filter(l => concepts.has(l) || threads.has(l))
        .map(l => `[[${l}]]`)
        .join(", ");
      fm += `${i + 1}. **${p.label}**\n`;
      if (links) {
        fm += `   ${links} — ${p.text}\n`;
      } else {
        fm += `   ${p.text}\n`;
      }
      if (p.quote && p.quote.trim()) {
        fm += `\n   > ${p.quote}\n   >\n   > — ${p.chapter_ref}\n`;
      }
      fm += "\n";
    }
  }

  if (t.children && t.children.length) {
    fm += `\n## Sub-threads\n\n${t.children.map(c => `- [[${c}]]`).join("\n")}\n`;
  }

  fm += buildThreadSourceRefs(t, CFG);
  return fm;
}
```

**Source References helpers:**

```javascript
// Build source refs for a concept using chapter_ref from key_examples when available
function buildConceptSourceRefs(c, CFG) {
  if (!c.chapters || !c.chapters.size) return "";
  // Collect chapter refs from key_examples if available
  const exampleRefs = {};
  for (const ex of c.key_examples || []) {
    if (ex.chapter_ref) {
      // extract chapter number from ref like "Chapter 4: Title, on X"
      const match = ex.chapter_ref.match(/^Chapter (\d+):/);
      if (match) exampleRefs[parseInt(match[1])] = ex.chapter_ref.replace(/,\s*on.*$/, "");
    }
  }
  const lines = [...c.chapters].sort((a, b) => a - b).map(ch => {
    const label = CFG.labels[String(ch)] || `Chapter ${ch}`;
    const ref = exampleRefs[ch] || label;
    return `- ${ref}`;
  });
  return `\n## Source References\n\n${lines.join("\n")}\n`;
}

// Build source refs for a thread using chapter_ref from points when available
function buildThreadSourceRefs(t, CFG) {
  if (!t.chapters || !t.chapters.size) return "";
  const pointRefs = {};
  for (const p of t.points || []) {
    if (typeof p === "object" && p.chapter_ref) {
      const match = p.chapter_ref.match(/^Chapter (\d+):/);
      if (match) pointRefs[parseInt(match[1])] = p.chapter_ref.replace(/,\s*on.*$/, "");
    }
  }
  const lines = [...t.chapters].sort((a, b) => a - b).map(ch => {
    const label = CFG.labels[String(ch)] || `Chapter ${ch}`;
    const ref = pointRefs[ch] || label;
    return `- ${ref}`;
  });
  return `\n## Source References\n\n${lines.join("\n")}\n`;
}
```

**Changed: Welcome.md**

The generator no longer emits Welcome.md from a template. Instead it outputs a
`book-build/welcome-context.json` file containing the full thread tree and
concept count, which the Phase 5 Welcome-writing agent uses. Add this at the end
of the generation step:

```javascript
writeFileSync(join(BOOK_DIR, "book-build", "welcome-context.json"), JSON.stringify({
  meta: CFG.meta,
  welcomeBlurb: CFG.welcomeBlurb,
  rootThread: root,
  threadTree: buildThreadTree(threads),  // root → {name, children: [{name, children}]}
  conceptCount: concepts.size,
  threadCount: threads.size,
}, null, 2));
```

The Phase 5 agent reads this file and writes `notes/Welcome.md` with grouped
reading paths.

**Unchanged:** Everything else in gen-book.mjs (config loading, EPUB alias
resolution, concept deduplication, file emission structure, validate step,
`About.md` template, `meta.json`, `upload.sh`).

**File header (required):**

```javascript
// ABOUTME: Generates an Infinity Notes book from synthesized section JSON + a book config.
// ABOUTME: Accepts rich schema (key_examples, why_it_matters, structured points) and emits nexus-quality notes.
```

### B2: Rich section JSON schema

This is the output schema that Phase 4 synthesis agents must return. Document it
as a comment block at the top of `gen-book.mjs` and as a standalone JSON schema
file at `infinity-notes-skills/skills/author-notes/scripts/section-schema.json`.

**Concept object:**

```json
{
  "name": "Commodity",
  "snippet": "An external object produced for exchange rather than the producer's own use",
  "synthesis": "Marx treats the commodity as capital's cell-form. A commodity is simultaneously a [[Use-Value]] (a useful object) and a bearer of [[Value]] (congealed abstract labor). Only objects produced for others and destined for exchange are commodities; use-values produced for one's own consumption are not. This double character underlies everything that follows.",
  "key_examples": [
    {
      "label": "Linen and coats illustrate equivalent value",
      "setup": "Marx opens with a simple exchange: 20 yards of linen = 1 coat. The equation implies they share a common substance that is neither their physical form nor their use.",
      "quote": "The valid exchange-values of a given commodity express something equal; secondly, exchange-value, generally, is only the mode of expression, the phenomenal form, of something contained in it.",
      "chapter_ref": "Chapter 1: The Commodity, on the value-form"
    }
  ],
  "why_it_matters": "The commodity's double character is not a curiosity — it is the conceptual hinge on which all of Marx's analysis turns. [[Surplus-Value]] arises because [[Labor-Power]] is a commodity whose use-value exceeds its own value. [[Commodity Fetishism]] emerges because social relations between people take the form of relations between things. Without grasping the commodity's double character, the rest of the analysis remains opaque.",
  "source_chapters": [1]
}
```

**Thread point object:**

```json
{
  "label": "Every commodity is both use-value and exchange-value",
  "concept_links": ["Commodity", "Use-Value", "Value"],
  "text": "A [[Commodity]] satisfies a human want (its [[Use-Value]]) but is also the bearer of [[Value]] (abstract labor congealed in it). These two aspects are in tension: use-value is concrete and qualitative; value is homogeneous and quantitative. This double character is not an optional analysis — it is what the commodity actually is.",
  "quote": "The utility of a thing makes it a use-value. But this utility is not a thing of air. Being limited by the physical properties of the commodity, it has no existence apart from that commodity.",
  "chapter_ref": "Chapter 1: The Commodity, on use-value"
}
```

**Thread object:**

```json
{
  "name": "Exchange-Value Conceals a Common Substance Called Value",
  "snippet": "Marx argues from stable exchange proportions to a hidden common substance: abstract human labor",
  "claim": "The stable proportions in which commodities exchange prove they share a common social substance, abstract human labor, which Marx names value.",
  "points": [ /* array of point objects */ ],
  "source_chapters": [1]
}
```

**Key validation rules** (gen-book.mjs must enforce these and log warnings):
- Every concept must have ≥1 `key_examples` entry
- Every concept must have a non-empty `why_it_matters`
- Every thread point must be an object (not a string) for chapter-level threads
- Every `concept_links[]` entry must exist in the canonical concept or thread name set

### B3: Phase 2 — Chapter Map (prompt template)

Document in `author-notes/SKILL.md` under a new `### Phase 2: Chapter Map`
subsection within `## Book Authoring Process`. The Phase 2 agent receives
each source chapter note from `notes/source/` and returns a one-paragraph
synopsis.

**Agent prompt template for Phase 2 (one agent per chapter or chapter group):**

```
Read the following source chapter and write:
1. A one-paragraph synopsis (3-5 sentences) of this chapter's main argument
   and the key ideas it introduces
2. A list of candidate concept names — reusable terms this chapter defines
   or relies on (5-15 concepts)

Chapter: {chapter.label} (index {chapter.index})

[CHAPTER TEXT]

Return JSON:
{
  "index": {chapter.index},
  "label": "{chapter.label}",
  "synopsis": "...",
  "candidate_concepts": ["Concept A", "Concept B", ...]
}
```

Aggregate all chapter results into `book-build/chapter-map.md`:

```markdown
# Chapter Map: {book.title}

## Chapter N: Title

{synopsis}

**Candidate concepts:** Concept A, Concept B, Concept C
```

### B4: Phase 3 — Concept Inventory + Thread Skeleton (prompt template)

Document in `author-notes/SKILL.md` under `### Phase 3: Concept Inventory and Thread Skeleton`.

This is a single-agent pass that reads the complete chapter map and proposes
the canonical concept inventory and thread skeleton. The agent should be given:
- `book-build/chapter-map.md` (full chapter map)
- The book's title, authors, description

**Agent prompt template:**

```
You are planning an Infinity Notes book for "{book.title}" by {book.authors}.

Here is a map of all chapters and their candidate concepts:

{chapter-map.md contents}

Your task is to produce two planning artifacts.

## Artifact 1: Concept Inventory

A table of ALL canonical concept names for this book. Apply these rules:
- Each concept is a reusable idea (a thing that can be defined), not an
  example and not an argument
- Arguments → threads, not concepts (if you can rephrase it as "the author
  argues that X", it's a thread)
- Examples → inside notes, not separate notes
- Merge near-synonyms into one canonical name
- 15-60 concepts is typical for a full-length book

Format:
| Name | Description | Chapters | Planned links |
|---|---|---|---|
| Concept Name | One-sentence definition | 1, 3 | RelatedA, RelatedB |

## Artifact 2: Thread Skeleton

The book's argument structure as an indented tree. Rules:
- Root: the book's central thesis in one bold sentence
- Each parent-child relationship must mean "supports or elaborates" (not "is related to")
- Depth 2-4 levels; no more
- Each node is labeled as a thread title (a complete argument claim)
- Each node includes its source chapters in brackets

Format:
Root Thread Title [Ch 1-3]
├── Part-level thread A [Ch 1-2]
│   ├── Chapter-level thread A1 [Ch 1]
│   └── Chapter-level thread A2 [Ch 2]
└── Part-level thread B [Ch 3]

## Output

Return both artifacts as plain markdown, separated by ---
```

After the agent returns, write:
- `book-build/concept-inventory.md` 
- `book-build/thread-skeleton.md`

**Stop and wait for human review before proceeding to Phase 4.**

### B5: Phase 4 — Note Writing (prompt template)

Document in `author-notes/SKILL.md` under `### Phase 4: Note Writing`.

One agent per chapter or chapter group (for large books, group by part).
Each agent receives:

1. Source chapter(s) verbatim
2. The complete approved concept name list (as a flat array)
3. The complete approved thread name list (as a flat array)
4. One exemplary nexus concept note (verbatim)
5. One exemplary nexus thread note (verbatim)
6. The rich section JSON schema

**Agent prompt template:**

```
You are synthesizing source material from "{book.title}" into structured notes.

## Source Chapter(s)

{source chapter text from notes/source/}

## Approved Canonical Names

You MUST use ONLY the following names for [[inline links]]. Do not invent
new names or variations.

CONCEPTS (use exactly as shown):
{concept_inventory_names as JSON array}

THREADS (use exactly as shown):
{thread_skeleton_names as JSON array}

## Quality Examples

The following notes show the required quality and format.

### Example Concept Note
{Active Agent.md from examples/nexus/notes/concepts/ — verbatim}

### Example Thread Note
{Networks That Cannot Correct Errors Become Dangerous.md — verbatim}

## Output Schema

Return a JSON object with this exact structure:

{
  "concepts": [
    {
      "name": "string — exact name from approved concepts list",
      "snippet": "string — one-line description",
      "synthesis": "string — 3-6 sentences with ≥2 [[inline links]] from approved names",
      "key_examples": [
        {
          "label": "string — ≤10 word descriptive heading for this example",
          "setup": "string — 1-3 sentences explaining the example",
          "quote": "string — verbatim quote from source text",
          "chapter_ref": "string — 'Chapter N: Title, on description'"
        }
      ],
      "why_it_matters": "string — paragraph with ≥2 [[inline links]] from approved names",
      "source_chapters": [/* chapter index numbers */]
    }
  ],
  "threads": [
    {
      "name": "string — exact name from approved threads list",
      "snippet": "string — one-line argument summary",
      "claim": "string — 1-3 sentences stating the argument",
      "points": [
        {
          "label": "string — ≤10 word bold heading, no terminal punctuation",
          "concept_links": ["string — names from approved concepts list"],
          "text": "string — 2-4 sentences with [[inline links]] from approved names",
          "quote": "string — verbatim quote (empty string if none available)",
          "chapter_ref": "string — 'Chapter N: Title, on description'"
        }
      ],
      "source_chapters": [/* chapter index numbers */]
    }
  ]
}

## Requirements

Every concept MUST have:
- ≥1 key_examples entry with a non-empty verbatim quote
- A non-empty why_it_matters with ≥2 [[inline links]]
- Synthesis with ≥2 [[inline links]]

Every thread point MUST have:
- A bold label (no terminal punctuation)
- ≥1 concept_link from the approved list
- 2-4 sentence text with at least one [[inline link]]
- A quote (empty string only if the source genuinely offers nothing quotable)

Only include concepts that appear in this chapter's source text.
Only include threads whose argument is primarily developed in this chapter.
```

### B6: Phase 5 — Welcome Writer (prompt template)

Document in `author-notes/SKILL.md` under `### Phase 5: Welcome and About`.

After all notes are generated, a single agent writes `notes/Welcome.md`.

**Agent prompt template:**

```
Write the Welcome.md note for an Infinity Notes book.

## Book Information

{book-build/welcome-context.json contents}

## Thread Tree

{full thread hierarchy from welcome-context.json, formatted as indented tree}

## Requirements

The Welcome note must have:
1. Book title as H1
2. 2-3 paragraph summary: what the book argues and why it matters (not just a
   description — capture the thesis)
3. Reading path sections organized by THEME, not by Part order. Group threads
   that address the same reader question together. Use section headings like:
   - "Core Thesis"
   - "[Topic A]"
   - "[Topic B]"
   Each section lists 2-5 related threads with brief descriptions:
   `- [[Thread Name]] — one phrase describing what this thread covers`
4. A closing line linking to [[About]]

## Output

Return the complete Welcome.md content as a markdown string. Do NOT include
frontmatter — the generator will add it.
```

The generator wraps the returned content with:

```markdown
---
title: "Welcome"
snippet: "Entry point to the {book.title} infinity notes"
---
{returned content}
```

### B7: Validate and test

The `validate-book.mjs` at `/tmp/validate-book.mjs` should be moved to
`infinity-notes-skills/skills/author-notes/scripts/validate-book.mjs`.

Add these additional validation checks:

```javascript
// Check concept quality
for (const f of conceptFiles) {
  const content = readFileSync(f, "utf8");
  const hasKeyExamples = content.includes("## Key Examples");
  const hasWhyItMatters = content.includes("## Why It Matters");
  const hasBlockquote = content.includes("\n> ");
  const name = f.split("/").pop().replace(/\.md$/, "");
  if (!hasKeyExamples) warnings.push(`Concept "${name}" missing ## Key Examples`);
  if (!hasWhyItMatters) warnings.push(`Concept "${name}" missing ## Why It Matters`);
  if (!hasBlockquote) warnings.push(`Concept "${name}" has no verbatim quote`);
}

// Check thread quality
for (const f of threadFiles) {
  const content = readFileSync(f, "utf8");
  const hasBoldLabels = /\d+\. \*\*/.test(content);
  const name = f.split("/").pop().replace(/\.md$/, "");
  if (!hasBoldLabels && !name.match(/^(Welcome|About)/)) {
    warnings.push(`Thread "${name}" has no bold-labeled argument steps`);
  }
}
```

Warnings (not errors) for quality checks — the graph validity checks remain
hard errors as before.

---

## Track C: Regenerate Existing Books

For each book, execute the full 5-phase pipeline with the new tools. The
source EPUBs are still available at their original iCloud paths.

### Shared EPUBs

```
A World Appears: ~/Library/Mobile Documents/com~apple~CloudDocs/epub_books/A World Appears_...libgen.li.epub
Capital Vol 1:   ~/Library/Mobile Documents/com~apple~CloudDocs/epub_books/Capital_...isbn13...Anna's Archive.epub
Square & Tower:  ~/Library/Mobile Documents/com~apple~CloudDocs/epub_books/Ferguson, Niall - The Square and the Tower...libgen.li
```

(Exact filenames confirmed at time of original extraction; verify before running.)

### Per-book steps

Repeat for each of the three books. Steps are sequential within a book;
books can be processed in parallel.

**Step 1: Re-extract source chapters**

Run the capture-epub skill on the EPUB. This writes `notes/source/{N}-{slug}.md`
to the book directory. The book directories already exist in
`infinity-notes/examples/`; the source notes will be new. They won't be
deployed (source notes are not part of the curated note graph).

**Step 2: Phase 2 — Chapter map**

Run chapter map agents (one per chapter) from `notes/source/`. Write
`book-build/chapter-map.md`.

**Step 3: Phase 3 — Concept inventory and thread skeleton**

Run the concept inventory + thread skeleton agent from the chapter map.
Write `book-build/concept-inventory.md` and `book-build/thread-skeleton.md`.

**Stop. Review with Remy. Do not proceed until approved.**

For Capital and Square and Tower, the existing `book-config.json` provides a
strong starting point for the thread skeleton's part/chapter groupings. The
Phase 3 agent should be shown the existing config's `parts` array as context.

**Step 4: Phase 4 — Note writing**

Run synthesis agents (one per part or chapter group, depending on book size)
using the approved canonical names. Write section JSON files to a temp
directory (e.g., `book-build/sections/`). Run gen-book.mjs.

**Step 5: Phase 5 — Welcome and validation**

Run Welcome writer agent. Run framework validator. Fix any broken links.

**Step 6: Deploy**

Run `./upload.sh` from the book directory. Confirm live API returns updated
note count. Verify on ohmybeliefs.com.

### Expected note counts after regeneration

| Book | Current notes | Expected after regen |
|---|---|---|
| a-world-appears | 48 | ~48 (same graph, richer content) |
| capital | 129 | ~129 (same graph, richer content) |
| square-and-tower | 106 | ~106 (same graph, richer content) |

Note counts should not change significantly — the same concepts and threads
should emerge from the same source material. The difference is content depth,
not graph size.

---

## Implementation Order

```
A1-A6  (SKILL.md edits)         — independent, can start immediately
A8     (lint + validate + sync)  — after A1-A6

B1     (gen-book.mjs rewrite)    — independent, can start immediately
B2     (section-schema.json)     — alongside B1
B3-B6  (phase prompts in SKILL.md) — after A1, alongside B1
B7     (validate-book.mjs)       — after B1

C      (book regeneration)       — after A and B complete
C per-book: Step 3 requires human review before Step 4
```

Tracks A and B are fully independent of each other and can proceed in parallel.
Within Track B, B1 and B2 are the critical path (they block the actual note
generation); B3-B6 are documentation that can accompany SKILL.md edits.

---

## Notes and Constraints

**Source note exclusion from the deployed graph.** When regenerating books,
`notes/source/` files must NOT be uploaded. The `upload.sh` script uses
`find notes -name '*.md'` which would pick them up. Update the upload script
for all three regenerated books to exclude the source subdirectory:

```bash
find notes -name '*.md' ! -path 'notes/source/*' | while read -r file; do
```

Or simply delete `notes/source/` after the Phase 4 synthesis is complete,
before deployment.

**Existing /tmp section JSON files.** The section JSON files for capital
(`/tmp/capital-sections/U*.json`) and square-and-tower (`/tmp/square-sections/P*.json`)
still exist and use the flat schema. They will not be used for regeneration —
Phase 4 will re-run synthesis from source chapters using the new rich schema.

**book-config.json reuse.** The existing config files (`/tmp/capital-config.json`,
`/tmp/square-config.json`) contain the book metadata, labels, parts, and
aliases that were carefully crafted. These should be reused as the base config
for regeneration. They may need minor updates to align with any revised concept
names from the Phase 3 inventory.

**A World Appears config.** A World Appears was generated from a bespoke
`gen-aworld.mjs` script with a hard-coded data structure (`/tmp/aworld-book.json`).
For regeneration, it needs a proper `book-config.json` in the standard format.
Create this from the existing `gen-aworld.mjs` structure before Track C.

**git state.** The three books are gitignored in the infinity-notes repo (by
design — derived from copyrighted EPUBs). The new `book-build/` directories
will also be gitignored. The infinity-notes-skills changes (SKILL.md + new
scripts) should be committed as a single clean commit.
