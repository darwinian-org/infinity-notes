// ABOUTME: Generic: checks [[wiki-link]] resolution + reachability from Welcome
// ABOUTME: Usage: node link-check.mjs <bookDir>
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: link-check.mjs <bookDir>"); process.exit(2); }
const NOTES = path.join(BOOK, "notes");
function walk(dir, skip = new Set()) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!skip.has(e.name)) out.push(...walk(path.join(dir, e.name), skip)); }
    else if (e.name.endsWith(".md")) out.push(path.join(dir, e.name));
  }
  return out;
}
const base = (f) => path.basename(f, ".md");
const files = walk(NOTES, new Set(["source"]));
const names = new Set(files.map(base));
if (existsSync(path.join(NOTES, "source"))) for (const f of walk(path.join(NOTES, "source"))) names.add(base(f));
const linksOf = (t) => [...t.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].split(/[|#]/)[0].trim());
const broken = [], graph = new Map();
for (const f of files) { const t = readFileSync(f, "utf8"); const tg = linksOf(t); graph.set(base(f), tg); for (const x of tg) if (!names.has(x)) broken.push(`${path.relative(BOOK, f)} -> [[${x}]]`); }
const seen = new Set(["Welcome"]); const q = ["Welcome"];
while (q.length) { const n = q.shift(); for (const t of graph.get(n) || []) if (names.has(t) && !seen.has(t)) { seen.add(t); q.push(t); } }
const orphans = [...names].filter((n) => !seen.has(n) && !/^\d/.test(n));
console.log(`notes:${files.length} names:${names.size} broken:${broken.length} orphans:${orphans.length}`);
for (const b of broken.slice(0, 40)) console.log("  BROKEN " + b);
for (const o of orphans.slice(0, 60)) console.log("  ORPHAN " + o);
