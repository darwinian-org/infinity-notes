// Normalize path/wiki-reserved characters without discarding evidence or link aliases.
// Usage: node normalize-sections.mjs <bookDir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RESERVED = new Set(["about", "welcome"]);

function normalizeName(value) {
  return String(value ?? "")
    .replace(/\s*\/\s*/gu, " and ")
    .replace(/[:*?"<>|#\[\]%\\]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalizeLinks(value) {
  return String(value ?? "").replace(/\[\[([^\]\n]+)\]\]/gu, (_, inner) => {
    const [target, ...aliasParts] = inner.split("|");
    const canonicalTarget = normalizeName(target);
    const alias = aliasParts.join("|").trim();
    return alias
      ? `[[${canonicalTarget}|${alias}]]`
      : `[[${canonicalTarget}]]`;
  });
}

function sectionObject(value, file) {
  if (!Array.isArray(value)) return value;
  if (file === "concepts.json") return { concepts: value, threads: [] };
  if (file === "threads.json") return { concepts: [], threads: value };
  throw new Error(`legacy array section "${file}" has no declared record kind`);
}

export function normalizeSections(book) {
  const sectionsDirectory = join(resolve(book), "book-build", "sections");
  const pending = [];
  const seen = new Map();
  for (const file of ["concepts.json", "threads.json"]) {
    const path = join(sectionsDirectory, file);
    if (!existsSync(path)) continue;
    const section = sectionObject(JSON.parse(readFileSync(path, "utf8")), file);
    for (const concept of section.concepts ?? []) {
      concept.name = normalizeName(concept.name);
      concept.synthesis = normalizeLinks(concept.synthesis);
      concept.why_it_matters = normalizeLinks(concept.why_it_matters);
      for (const example of concept.key_examples ?? []) {
        example.label = normalizeName(example.label);
        example.setup = normalizeLinks(example.setup);
      }
    }
    for (const thread of section.threads ?? []) {
      thread.name = normalizeName(thread.name);
      if (thread.parent) thread.parent = normalizeName(thread.parent);
      if (thread.children) thread.children = thread.children.map(normalizeName);
      thread.claim = normalizeLinks(thread.claim);
      for (const point of thread.points ?? []) {
        point.label = normalizeName(point.label);
        point.text = normalizeLinks(point.text);
        point.concept_links = (point.concept_links ?? []).map(normalizeName);
      }
    }
    for (const record of [
      ...(section.concepts ?? []),
      ...(section.threads ?? []),
    ]) {
      if (!record.name) throw new Error(`${file} contains an empty note name`);
      const key = record.name.normalize("NFC").toLocaleLowerCase("und");
      if (RESERVED.has(key)) {
        throw new Error(`note name "${record.name}" is reserved`);
      }
      const previous = seen.get(key);
      if (previous) {
        throw new Error(
          `portable note-name collision between "${previous}" and "${record.name}"`,
        );
      }
      seen.set(key, record.name);
    }
    pending.push({ path, section });
  }
  for (const { path, section } of pending) {
    writeFileSync(path, `${JSON.stringify(section, null, 2)}\n`);
  }
  return { files: pending.length, notes: seen.size };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node normalize-sections.mjs <bookDir>");
    }
    const result = normalizeSections(book);
    console.log(`Normalized ${result.notes} note records across ${result.files} files.`);
  } catch (error) {
    console.error(`normalize-sections: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
