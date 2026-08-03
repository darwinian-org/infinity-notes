// ABOUTME: Generic: repairs near-miss quotes in sections/<kind>.json to exact source substrings
// ABOUTME: Usage: node repair-quotes.mjs <bookDir> <concepts|threads>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2], kind = process.argv[3];
if (!BOOK || !kind) { console.error("usage: repair-quotes.mjs <bookDir> <concepts|threads>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const cfg = JSON.parse(readFileSync(path.join(BUILD, "book-config.json"), "utf8"));
const SRCROOT = cfg.sourceRoot;
const file = path.join(BUILD, "sections", `${kind}.json`);

const sha = (s) => createHash("sha256").update(s).digest("hex");
const strip = (s) => s.replace(/\[\d+\]\([^)]*\)/gu, "");
const fold = (s) => s.replace(/[‘’‛]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");
const cache = new Map();
const readSrc = (f) => { if (!cache.has(f)) { const p = path.join(SRCROOT, f); cache.set(f, existsSync(p) ? readFileSync(p, "utf8") : null); } return cache.get(f); };

let ok = 0, repaired = 0, dropped = 0; const drops = [];
function fix(q, f) {
  const t = readSrc(f);
  if (t == null) return { status: "drop", why: "source missing" };
  if (t.includes(q) || strip(t).includes(strip(q))) return { status: "ok", quote: q };
  const fT = fold(t), fQ = fold(q); const i = fT.indexOf(fQ);
  if (i >= 0) { const exact = t.slice(i, i + q.length); if (fold(exact) === fQ) return { status: "repaired", quote: exact }; }
  return { status: "drop", why: "not a verbatim substring" };
}
const data = JSON.parse(readFileSync(file, "utf8"));
for (const item of data) {
  if (Array.isArray(item.key_examples)) item.key_examples = item.key_examples.filter((e) => {
    const r = fix(e.source.quote, e.source.file);
    if (r.status === "ok") { ok++; return true; }
    if (r.status === "repaired") { e.source.quote = r.quote; e.source.quote_sha256 = sha(r.quote); repaired++; return true; }
    dropped++; drops.push(`${item.name} [${e.source.file}]: ${r.why}`); return false;
  });
  if (Array.isArray(item.points)) for (const p of item.points) {
    if (!p.source) continue;
    const r = fix(p.source.quote, p.source.file);
    if (r.status === "ok") ok++;
    else if (r.status === "repaired") { p.source.quote = r.quote; p.source.quote_sha256 = sha(r.quote); repaired++; }
    else { dropped++; drops.push(`${item.name} [${p.source.file}]: ${r.why}`); p.source = null; }
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
console.log(`${kind}: ok:${ok} repaired:${repaired} dropped:${dropped}`);
for (const d of drops) console.log("  DROP " + d);
for (const item of data) if (Array.isArray(item.key_examples) && item.key_examples.length === 0) console.log("  WARN no key_examples: " + item.name);
