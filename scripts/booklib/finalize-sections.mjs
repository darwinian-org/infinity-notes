// ABOUTME: Strips wiki-reserved chars from note names and resolves every [[link]] to a real note
// ABOUTME: Usage: node finalize-sections.mjs <bookDir>  (rewrites sections/{concepts,threads}.json)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: finalize-sections.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const strip = (s) => String(s).replace(/[#\[\]|%\\]/g, "").replace(/\s{2,}/g, " ").trim();

const concepts = existsSync(path.join(BUILD, "sections", "concepts.json")) ? JSON.parse(readFileSync(path.join(BUILD, "sections", "concepts.json"), "utf8")) : [];
const threads = existsSync(path.join(BUILD, "sections", "threads.json")) ? JSON.parse(readFileSync(path.join(BUILD, "sections", "threads.json"), "utf8")) : [];

// canonical note-name set (names after stripping reserved chars)
const names = new Set(["Welcome", "About"]);
for (const c of concepts) names.add(strip(c.name));
for (const t of threads) names.add(strip(t.name));
const byLower = new Map([...names].map((n) => [n.toLowerCase(), n]));

let dropped = 0, rewritten = 0;
function resolve(target) {
  const t = strip(target);
  if (names.has(t)) return t;
  const ci = byLower.get(t.toLowerCase());
  if (ci) { if (ci !== t) rewritten++; return ci; }
  const base = t.toLowerCase().replace(/['’]s$/, "").replace(/s$/, "");
  const pm = byLower.get(base) || [...byLower.keys()].map((k) => [k, k.replace(/['’]s$/, "").replace(/s$/, "")]).find(([, b]) => b === base)?.[0];
  if (pm) { rewritten++; return byLower.get(pm); }
  return null;
}
// rewrite [[target|alias]] in free text: resolve target, else drop to plain text
const fixText = (s) => String(s || "").replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
  const [rawT, ...rest] = inner.split("|");
  const alias = rest.join("|").trim();
  const r = resolve(rawT);
  if (r) return alias && alias.toLowerCase() !== r.toLowerCase() ? `[[${r}|${alias}]]` : `[[${r}]]`;
  dropped++; return alias || strip(rawT);
});

for (const c of concepts) {
  c.name = strip(c.name);
  c.synthesis = fixText(c.synthesis);
  c.why_it_matters = fixText(c.why_it_matters);
  for (const e of (c.key_examples || [])) { e.label = strip(e.label); if (e.setup) e.setup = fixText(e.setup); }
}
for (const t of threads) {
  t.name = strip(t.name);
  if (t.parent) t.parent = resolve(t.parent) || strip(t.parent);
  for (const p of (t.points || [])) {
    p.label = strip(p.label);
    p.text = fixText(p.text);
    p.concept_links = (p.concept_links || []).map(resolve).filter(Boolean);
  }
}
writeFileSync(path.join(BUILD, "sections", "concepts.json"), JSON.stringify(concepts, null, 2) + "\n");
writeFileSync(path.join(BUILD, "sections", "threads.json"), JSON.stringify(threads, null, 2) + "\n");
console.log(`finalized: ${concepts.length} concepts, ${threads.length} threads; links rewritten:${rewritten} dropped-to-text:${dropped}`);
