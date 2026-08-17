// ABOUTME: CLI script that extracts epub book content into structured JSON.
// ABOUTME: Outputs metadata, chapters (as markdown), and source info to stdout.

import EPub from "epub";
import TurndownService from "turndown";
import { resolve } from "path";
import { existsSync } from "fs";

interface ChapterOutput {
  index: number;
  id: string;
  label: string;
  markdown: string;
}

interface ExtractionOutput {
  metadata: {
    title: string;
    authors: string[];
    language: string;
    publisher: string;
    description: string;
  };
  chapters: ChapterOutput[];
  totalChapters: number;
  sourceFile: string;
}

function getChapterRaw(epub: any, id: string): Promise<string> {
  return new Promise((res, rej) => {
    epub.getChapterRaw(id, (err: Error | null, html: string) => {
      if (err) rej(err);
      else res(html);
    });
  });
}

function parseEpub(filepath: string): Promise<any> {
  return new Promise((res, rej) => {
    const epub = new EPub(filepath);
    epub.on("end", () => res(epub));
    epub.on("error", (err: Error) => rej(err));
    epub.parse();
  });
}

async function main() {
  const filepath = process.argv[2];

  if (!filepath) {
    process.stderr.write("Usage: epub-extract <path-to-epub>\n");
    process.exit(1);
  }

  const resolved = resolve(filepath);

  if (!existsSync(resolved)) {
    process.stderr.write(`File not found: ${resolved}\n`);
    process.exit(1);
  }

  const epub = await parseEpub(resolved);
  const turndown = new TurndownService();

  const meta = epub.metadata;
  const authors = meta.creator
    ? Array.isArray(meta.creator)
      ? meta.creator
      : [meta.creator]
    : [];

  // Build TOC lookup for chapter labels
  const tocLabels = new Map<string, string>();
  if (epub.toc) {
    for (const item of epub.toc) {
      if (item.id) tocLabels.set(item.id, item.title || "");
      if (item.href) {
        const hrefBase = item.href.split("#")[0];
        tocLabels.set(hrefBase, item.title || "");
      }
    }
  }

  const chapters: ChapterOutput[] = [];

  for (let i = 0; i < epub.flow.length; i++) {
    const entry = epub.flow[i];
    try {
      const html = await getChapterRaw(epub, entry.id);
      const markdown = turndown.turndown(html);
      const label =
        tocLabels.get(entry.id) ||
        tocLabels.get(entry.href) ||
        entry.title ||
        `Chapter ${i}`;

      chapters.push({
        index: i,
        id: entry.id,
        label,
        markdown,
      });
    } catch (err) {
      process.stderr.write(`Warning: failed to load chapter ${entry.id}: ${err}\n`);
      chapters.push({
        index: i,
        id: entry.id,
        label: entry.title || `Chapter ${i}`,
        markdown: "",
      });
    }
  }

  const output: ExtractionOutput = {
    metadata: {
      title: meta.title || "Unknown Title",
      authors,
      language: meta.language || "",
      publisher: meta.publisher || "",
      description: meta.description || "",
    },
    chapters,
    totalChapters: chapters.length,
    sourceFile: resolved,
  };

  process.stdout.write(JSON.stringify(output));
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});
