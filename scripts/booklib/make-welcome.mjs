// ABOUTME: Generic: writes notes/Welcome.md (themed reading paths) + notes/About.md from the skeleton
// ABOUTME: Usage: node make-welcome.mjs <bookDir>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: make-welcome.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const cfg = JSON.parse(readFileSync(path.join(BUILD, "book-config.json"), "utf8"));
const inv = JSON.parse(readFileSync(path.join(BUILD, "inventory.clean.json"), "utf8"));
const meta = cfg.meta;
const authors = (meta.authors || []).join(", ");
const root = inv.threads.find((t) => t.name === cfg.root_thread) || inv.threads.find((t) => !t.parent);
const tops = inv.threads.filter((t) => t.parent === (root && root.name));
const topConcepts = inv.concepts.slice().sort((a, b) => (b.chapters?.length || 0) - (a.chapters?.length || 0)).slice(0, 10);

const y = (s) => JSON.stringify(s);
const paths = [
  `**Start here — the central thesis**`,
  `- [[${root.name}]] — ${(root.claim || "").split(". ")[0]}.`,
  ``,
  `**Major throughlines**`,
  ...tops.map((t) => `- [[${t.name}]] — ${(t.claim || "").split(". ")[0]}.`),
];
const conceptLinks = topConcepts.map((c) => `[[${c.name}]]`).join(", ");

const welcome = `---
title: Welcome
snippet: ${y(meta.description || `${meta.title} as interconnected notes`)}
---

# ${meta.title}

*By ${authors}*

${meta.description || ""} These notes reorganize the book into an interconnected graph: **${inv.concepts.length} concept notes** defining its ideas, people, and mechanisms, and **${inv.threads.length} argument threads** reconstructing its reasoning. Every quotation is verbatim from the source text.

## Reading Paths

${paths.join("\n")}

## Key concepts

${conceptLinks}

Browse every idea with the **Concept Dictionary** at the bottom of any page, or read [[About]] for how these notes were made and their source.
`;

const about = `---
title: About These Notes
snippet: How this site works and where the content comes from
---

# About These Notes

## Source

These notes are derived from **${meta.title}** by ${authors}. Every blockquote is a verbatim excerpt from the book, attributed to its chapter.

## How to Navigate

- **Concepts** — atomic entries defining the people, ideas, and mechanisms the book relies on. Browse them A–Z in the Concept Dictionary at the bottom of any page.
- **Threads** — hierarchical notes reconstructing the book's arguments, starting from the root, [[${root.name}]]. Follow the breadcrumb trail at the top of a thread to see where it sits.

Wiki-style links open a referenced note alongside the current one. Start from [[Welcome]] for curated reading paths.

## Method

The book was segmented into chapters, its concepts and argument structure were mapped, and each note was written with verbatim supporting quotations checked against the source.
`;

writeFileSync(path.join(BOOK, "notes", "Welcome.md"), welcome);
writeFileSync(path.join(BOOK, "notes", "About.md"), about);
console.log(`wrote Welcome (${tops.length} throughlines) + About for ${meta.title}`);
