// ABOUTME: Strips wiki-link-reserved chars (# [ ] |) from note names + inline [[links]] in sections
// ABOUTME: Usage: node normalize-sections.mjs <bookDir>  (rewrites sections/{concepts,threads}.json)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: normalize-sections.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const norm = (s) => String(s).replace(/[#\[\]|]/g, "").replace(/\s{2,}/g, " ").trim();
const fixLinks = (s) => String(s || "").replace(/\[\[([^\]]+)\]\]/g, (_, inner) => `[[${norm(inner)}]]`);

let changed = 0;
for (const kind of ["concepts", "threads"]) {
  const f = path.join(BUILD, "sections", `${kind}.json`);
  if (!existsSync(f)) continue;
  const data = JSON.parse(readFileSync(f, "utf8"));
  for (const item of data) {
    if (item.name !== norm(item.name)) changed++;
    item.name = norm(item.name);
    if (item.parent) item.parent = norm(item.parent);
    if (Array.isArray(item.concept_links)) item.concept_links = item.concept_links.map(norm);
    if (typeof item.synthesis === "string") item.synthesis = fixLinks(item.synthesis);
    if (typeof item.why_it_matters === "string") item.why_it_matters = fixLinks(item.why_it_matters);
    if (Array.isArray(item.points)) for (const p of item.points) { p.label = norm(p.label); p.text = fixLinks(p.text); if (Array.isArray(p.concept_links)) p.concept_links = p.concept_links.map(norm); }
    if (Array.isArray(item.key_examples)) for (const e of item.key_examples) { e.label = norm(e.label); if (e.setup) e.setup = fixLinks(e.setup); }
  }
  writeFileSync(f, JSON.stringify(data, null, 2) + "\n");
  console.log(`${kind}: normalized (${data.length} items)`);
}
console.log(`names changed: ${changed}`);
