// ABOUTME: Generic: builds notes/source/*.md + source-manifest.json from a book's chapters.json
// ABOUTME: Usage: node build-source.mjs <bookDir>  (reads <bookDir>/book-build/chapters.json)
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: build-source.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const spec = JSON.parse(readFileSync(path.join(BUILD, "chapters.json"), "utf8"));
// spec = { title, author, plibContent, chapters: [ [plibFile, index, label, slug], ... ] }
const SRC_IN = spec.plibContent; // absolute path to plib .../content/chapters
const SOURCE_OUT = path.join(BOOK, "notes", "source");

const words = (s) => (s.match(/\b[\w'’-]+\b/g) ?? []).length;
const sha = (b) => createHash("sha256").update(b).digest("hex");

mkdirSync(SOURCE_OUT, { recursive: true });
mkdirSync(BUILD, { recursive: true });

const files = [];
let corpus = "";
for (const [plibFile, idx, label, slug] of spec.chapters) {
  const body = readFileSync(path.join(SRC_IN, plibFile), "utf8").trim();
  const kind = idx === 0 ? "Introduction" : `Chapter ${idx}`;
  const snippet = `${label} — verbatim source text from ${spec.title}`;
  const front =
    `---\n` +
    `title: ${JSON.stringify(label)}\n` +
    `snippet: ${JSON.stringify(snippet)}\n` +
    `source_chapter: [${idx}]\n` +
    `chapter_index: ${idx}\n` +
    `---\n\n` +
    `> Source: **${spec.title}** by ${spec.author} — ${label}\n\n`;
  const content = front + body + "\n";
  writeFileSync(path.join(SOURCE_OUT, `${slug}.md`), content);
  corpus += content;
  files.push({ path: `${slug}.md`, bytes: Buffer.byteLength(content), words: words(body), sha256: sha(content), chapter_index: idx, title: label, classification: "substantive" });
}

const manifest = {
  schema_version: 1,
  generated_at: new Date().toISOString(),
  source_root: SOURCE_OUT,
  include: "*.md",
  corpus_sha256: sha(corpus),
  file_count: files.length,
  word_count: files.reduce((n, f) => n + f.words, 0),
  files,
};
writeFileSync(path.join(BUILD, "source-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`${spec.title}: wrote ${files.length} source notes, ${manifest.word_count} words`);
