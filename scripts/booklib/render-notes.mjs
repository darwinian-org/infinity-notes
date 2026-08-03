// ABOUTME: Generic: renders sections/{concepts,threads}.json into notes/concepts + notes/threads
// ABOUTME: Usage: node render-notes.mjs <bookDir>
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: render-notes.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const cfg = JSON.parse(readFileSync(path.join(BUILD, "book-config.json"), "utf8"));
const labels = cfg.labels;

const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : []);
const asArray = (x) => (Array.isArray(x) ? x : x.concepts || x.threads || []);
const concepts = asArray(readJson(path.join(BUILD, "sections", "concepts.json")));
const threads = asArray(readJson(path.join(BUILD, "sections", "threads.json")));

const safeFile = (name) => name.replace(/\s*\/\s*/g, " and ").replace(/[:*?"<>|#\[\]%\\]/g, "").replace(/\s{2,}/g, " ").trim();
const yaml = (s) => JSON.stringify(s);
const label = (ci) => labels[ci] || labels[String(ci)] || `Chapter ${ci}`;
const chapterRef = (ci, section) => { const s = String(section || "").replace(/:/g, " -").replace(/\s+/g, " ").trim(); return s ? `${label(ci)}, on ${s}` : label(ci); };
const itemQuote = (x) => (x.source && x.source.quote) || x.quote || "";
const itemRef = (x) => x.chapter_ref || chapterRef(x.chapter_index ?? x.source?.chapter_index, x.section ?? x.source?.section);
const blockquote = (quote, ref) => { const q = String(quote || "").replace(/\s*\n\s*/g, " ").trim(); return q ? `> ${q}\n>\n> — ${ref}\n` : ""; };
const sourceRefs = (chapters) => [...new Set(chapters)].sort((a, b) => a - b).map((ci) => `- ${label(ci)}`).join("\n");

function renderConcept(c) {
  const fm = ["---", `title: ${yaml(c.name)}`, `snippet: ${yaml(c.snippet)}`, "type: concept", `source_chapter: [${[...new Set(c.source_chapters)].sort((a, b) => a - b).join(", ")}]`, "---", ""].join("\n");
  const parts = [fm, `# ${c.name}`, "", c.synthesis.trim(), ""];
  const ex = (c.key_examples || []).filter((e) => e && itemQuote(e).trim());
  if (ex.length) { parts.push("## Key Examples", ""); for (const e of ex) { parts.push(`**${e.label.trim()}**`, ""); if (e.setup && e.setup.trim()) parts.push(e.setup.trim(), ""); parts.push(blockquote(itemQuote(e), itemRef(e))); } }
  parts.push("## Why It Matters", "", c.why_it_matters.trim(), "");
  parts.push("## Source References", "", sourceRefs(c.source_chapters), "");
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
function renderThread(t, kids) {
  const fm = ["---", `title: ${yaml(t.name)}`, `snippet: ${yaml(t.snippet)}`, "type: thread"];
  if (t.parent) fm.push(`parent: ${yaml(t.parent)}`);
  fm.push(`source_chapter: [${[...new Set(t.source_chapters)].sort((a, b) => a - b).join(", ")}]`, "---", "");
  const parts = [fm.join("\n"), `# ${t.name}`, "", t.claim.trim(), "", "## The Argument", ""];
  (t.points || []).forEach((p, i) => {
    const links = (p.concept_links || []).map((n) => `[[${n}]]`).join(", ");
    parts.push(`${i + 1}. **${p.label.trim()}**`, `   ${links ? `${links} — ${p.text.trim()}` : p.text.trim()}`, "");
    const bq = blockquote(itemQuote(p), itemRef(p));
    if (bq) parts.push(bq.split("\n").map((l) => (l ? `   ${l}` : l)).join("\n"));
  });
  const k = kids.get(t.name) || [];
  if (k.length) { parts.push("## Sub-threads", ""); for (const n of k.sort()) parts.push(`- [[${n}]]`); parts.push(""); }
  parts.push("## Source References", "", sourceRefs(t.source_chapters), "");
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

const cDir = path.join(BOOK, "notes", "concepts"), tDir = path.join(BOOK, "notes", "threads");
for (const d of [cDir, tDir]) { if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith(".md")) rmSync(path.join(d, f)); mkdirSync(d, { recursive: true }); }
const kids = new Map();
for (const t of threads) if (t.parent) kids.set(t.parent, [...(kids.get(t.parent) || []), t.name]);
let nc = 0, nt = 0;
for (const c of concepts) { writeFileSync(path.join(cDir, `${safeFile(c.name)}.md`), renderConcept(c)); nc++; }
for (const t of threads) { writeFileSync(path.join(tDir, `${safeFile(t.name)}.md`), renderThread(t, kids)); nt++; }
console.log(`Rendered ${nc} concept notes, ${nt} thread notes.`);
