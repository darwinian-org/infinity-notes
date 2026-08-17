---
name: capture-epub
description: Use when ingesting an EPUB file into an Infinity Notes book — extract each chapter to a verbatim source note under notes/source/ that you then refine into concepts and threads with author-notes.
---

# Capturing an EPUB into a Book

This skill turns an `.epub` file into raw source notes inside an existing
Infinity Notes book — one note per chapter, holding the chapter's full verbatim
markdown. These source notes are the starting material you distill into concept
and thread notes with the `author-notes` skill.

Create the target book first with the `create-book` skill.

## Input

- A path to an `.epub` file.
- The target book directory (the one containing `meta.json` and `notes/`).

If the book directory is not given, ask which book to target. If no epub path is
given, ask for one.

## Extract the chapters

The extractor lives in this skill under `scripts/epub-extract/`. The commands
below are relative to this skill's directory.

Install dependencies once:

```bash
cd scripts/epub-extract && npm install && cd -
```

Run the extractor against the epub:

```bash
npx tsx scripts/epub-extract/src/index.ts "/path/to/file.epub"
```

It prints a single JSON object to stdout:

```json
{
  "metadata": {
    "title": "...",
    "authors": ["..."],
    "language": "...",
    "publisher": "...",
    "description": "..."
  },
  "chapters": [
    { "index": 0, "id": "...", "label": "...", "markdown": "..." }
  ],
  "totalChapters": 12,
  "sourceFile": "/abs/path/to/file.epub"
}
```

## Write one source note per chapter

For each chapter, write a note to `notes/source/` in the target book.

Filename: `{chapter-index}-{chapter-label-slug}.md`. Zero-pad the index so the
files sort in reading order, e.g. `03-the-proper-study.md`.

Content:

```markdown
---
title: {chapter.label}
snippet: Chapter {chapter.index} of {metadata.title} — verbatim source text
source_chapter: [{chapter.index}]
---

> Source: **{metadata.title}** by {metadata.authors joined with ", "} —
> chapter {chapter.index} ({chapter.label})

{chapter.markdown verbatim}
```

Notes under `notes/source/` are discovered recursively like any other note, but
stay separate from the curated `concepts/` and `threads/` trees.

## Refine, then deploy

1. Read the captured source notes and distill them into `concepts/` and
   `threads/` notes with the `author-notes` skill, using `source_chapter` to
   trace each idea back to the chapter it came from.
2. Source notes are raw material, not part of the curated note graph — leave
   them in `notes/source/` for provenance or delete them once refined. Do not
   link them into the `[[Note Name]]` graph.
3. Publish with the `deploy-book` skill.

## Report

Report the book title, author(s), and number of chapters captured.

## Gotchas

- The extractor needs its npm dependencies installed first. If `npx tsx` fails
  with a module-not-found error, run `cd scripts/epub-extract && npm install`.
- Some epubs include front-matter chapters (title page, copyright, table of
  contents) that produce near-empty markdown. Capture them anyway; skip or
  delete the empty ones during refinement.
- Large books (50+ chapters) produce many source notes. That is expected.
- The script writes JSON to stdout and diagnostics to stderr. A non-zero exit
  means extraction failed — read stderr for the cause.
- `epub.flow` entries may lack human-readable labels; the extractor cross-
  references `epub.toc` for titles when available and falls back to `Chapter N`.
