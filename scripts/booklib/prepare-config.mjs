// ABOUTME: Generic: canonicalizes concept/thread names + writes book-config.json + inventory.clean.json
// ABOUTME: Usage: node prepare-config.mjs <bookDir>  (reads book-build/inventory.json + source-manifest + meta.json)
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: prepare-config.mjs <bookDir>"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const inv = JSON.parse(readFileSync(path.join(BUILD, "inventory.json"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(BUILD, "source-manifest.json"), "utf8"));
const meta = JSON.parse(readFileSync(path.join(BOOK, "meta.json"), "utf8"));

const toAscii = (s) => s.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");
function clean(name) {
  let n = toAscii(name);
  n = n.replace(/\s*\([^)]*\)/g, "");     // drop parentheticals
  n = n.replace(/\s*\/\s*/g, " and ");    // slashes illegal in paths
  n = n.replace(/[:]/g, " -");            // colons awkward in URLs/keys
  n = n.replace(/[*?"<>|#\[\]%\\]/g, ""); // # [ ] | % \ are reserved by wiki-link parser / R2 keys
  n = n.replace(/\s+/g, " ").trim();
  return n;
}

const flag = [];
const UNSAFE = /[\/:*?"<>|]/;
const concepts = inv.concept_inventory.map((c) => {
  const name = clean(c.name);
  if (UNSAFE.test(name)) flag.push(`CONCEPT unsafe: ${name}`);
  return { name, description: c.description, chapters: c.chapters, notes: c.notes ?? "" };
});
const threads = inv.thread_skeleton.map((t) => {
  const name = clean(t.name);
  if (UNSAFE.test(name)) flag.push(`THREAD unsafe: ${name}`);
  return { name, claim: t.claim, parent: t.parent ? clean(t.parent) : null, chapters: t.chapters };
});

const seen = new Map();
for (const x of [...concepts, ...threads]) {
  const k = x.name.toLowerCase();
  if (seen.has(k)) flag.push(`DUPLICATE: ${x.name} <-> ${seen.get(k)}`);
  else seen.set(k, x.name);
}
const threadNames = new Set(threads.map((t) => t.name));
for (const t of threads) if (t.parent && !threadNames.has(t.parent)) flag.push(`parent missing: ${t.name} -> ${t.parent}`);
const roots = threads.filter((t) => !t.parent);
if (roots.length !== 1) flag.push(`expected 1 root thread, found ${roots.length}: ${roots.map((r) => r.name).join(" | ")}`);

const labels = {}, sourceFiles = {};
for (const f of manifest.files) { labels[f.chapter_index] = f.title; sourceFiles[f.chapter_index] = f.path; }

const config = {
  meta: { ...meta, language: "en" },
  root_thread: roots.length ? roots[0].name : clean(inv.root_thread || ""),
  labels, sourceFiles,
  bookDir: BOOK, sectionsDir: path.join(BUILD, "sections"), sourceRoot: manifest.source_root,
};
writeFileSync(path.join(BUILD, "inventory.clean.json"), JSON.stringify({ root_thread: config.root_thread, concepts, threads }, null, 2) + "\n");
writeFileSync(path.join(BUILD, "book-config.json"), JSON.stringify(config, null, 2) + "\n");
console.log(`concepts:${concepts.length} threads:${threads.length} root:"${config.root_thread}"`);
console.log(flag.length ? "FLAGS:\n" + flag.join("\n") : "clean — link/filename safe, tree valid");
