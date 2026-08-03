// ABOUTME: Generic: collects synthesis-agent results from a workflow journal into sections/*.json
// ABOUTME: Usage: node collect-sections.mjs <bookDir> --kind concepts|threads --journal <path>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const kind = arg("--kind"), journal = arg("--journal");
if (!BOOK || !kind || !journal) { console.error("usage: collect-sections.mjs <bookDir> --kind concepts|threads --journal <path>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const cfg = JSON.parse(readFileSync(path.join(BUILD, "book-config.json"), "utf8"));
const labels = cfg.labels, SRCROOT = cfg.sourceRoot;

const label = (ci) => labels[ci] || labels[String(ci)] || `Chapter ${ci}`;
const chapterRef = (ci, section) => { const s = String(section || "").replace(/:/g, " -").replace(/\s+/g, " ").trim(); return s ? `${label(ci)}, on ${s}` : label(ci); };
const sha = (s) => createHash("sha256").update(s).digest("hex");
const strip = (s) => s.replace(/\[\d+\]\([^)]*\)/gu, "");

function collect(node, key, out) {
  if (Array.isArray(node)) { for (const x of node) collect(x, key, out); return out; }
  if (node && typeof node === "object") { if (Array.isArray(node[key])) out.push(...node[key]); for (const v of Object.values(node)) collect(v, key, out); }
  return out;
}
const items = [];
for (const l of readFileSync(journal, "utf8").trim().split("\n").filter(Boolean)) { let o; try { o = JSON.parse(l); } catch { continue; } collect(o, kind, items); }
const byName = new Map();
for (const it of items) if (it && it.name && !byName.has(it.name)) byName.set(it.name, it);

const cache = new Map();
const readSrc = (f) => { if (!cache.has(f)) { const p = path.join(SRCROOT, f); cache.set(f, existsSync(p) ? readFileSync(p, "utf8") : null); } return cache.get(f); };
const mismatches = [];
const mkSource = (q) => {
  const src = { file: q.file, chapter_index: q.chapter_index, section: q.section || "", quote: q.quote, quote_sha256: sha(q.quote || "") };
  const t = readSrc(q.file);
  if (!(t != null && (t.includes(q.quote) || strip(t).includes(strip(q.quote))))) mismatches.push({ file: q.file, quote: (q.quote || "").slice(0, 60) });
  return src;
};

let out;
if (kind === "concepts") {
  out = [...byName.values()].map((c) => ({ name: c.name, snippet: c.snippet, synthesis: c.synthesis, why_it_matters: c.why_it_matters, source_chapters: c.source_chapters || [],
    key_examples: (c.key_examples || []).map((e) => ({ label: e.label, setup: e.setup, chapter_ref: chapterRef(e.chapter_index, e.section), source: mkSource(e) })) }));
} else {
  out = [...byName.values()].map((t) => ({ name: t.name, snippet: t.snippet, claim: t.claim, parent: t.parent ?? null, source_chapters: t.source_chapters || [],
    points: (t.points || []).map((p) => ({ label: p.label, concept_links: p.concept_links || [], text: p.text, chapter_ref: chapterRef(p.chapter_index, p.section), source: (p.quote && p.quote.trim()) ? mkSource(p) : null })) }));
}
mkdirSync(path.join(BUILD, "sections"), { recursive: true });
writeFileSync(path.join(BUILD, "sections", `${kind}.json`), JSON.stringify(out, null, 2) + "\n");
const qc = out.reduce((n, x) => n + (kind === "concepts" ? x.key_examples.length : x.points.filter((p) => p.source).length), 0);
console.log(`${kind}: ${out.length} items, ${qc} quotes, mismatches: ${mismatches.length}`);
for (const m of mismatches.slice(0, 20)) console.log(`  MISMATCH ${m.file}: "${m.quote}..."`);
