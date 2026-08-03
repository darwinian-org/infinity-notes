// Collect workflow journal output into current rich section records.
// Usage: node collect-sections.mjs <bookDir> --kind concepts|threads --journal <path>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hashQuote, normalizeQuote } from "../book-rewrite/validate-sections.mjs";

function option(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? null : argv[index + 1];
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function assertSourcePath(value) {
  if (
    typeof value !== "string" ||
    !value ||
    isAbsolute(value) ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error(`unsafe source evidence path "${value}"`);
  }
}

function collectValues(node, key, output = []) {
  if (Array.isArray(node)) {
    for (const value of node) collectValues(value, key, output);
  } else if (node && typeof node === "object") {
    if (Array.isArray(node[key])) output.push(...node[key]);
    for (const value of Object.values(node)) collectValues(value, key, output);
  }
  return output;
}

function chapterReference(labels, chapterIndex, section) {
  const label = labels[chapterIndex] ?? labels[String(chapterIndex)] ??
    `Chapter ${chapterIndex}`;
  const topic = String(section ?? "").replace(/:/gu, " -")
    .replace(/\s+/gu, " ").trim();
  return `${label}, on ${topic || "source evidence"}`;
}

function evidence(item) {
  const candidate = item.source && typeof item.source === "object"
    ? item.source
    : item;
  const quote = String(candidate.quote ?? item.quote ?? "");
  assertSourcePath(candidate.file);
  return {
    file: candidate.file,
    chapter_index: candidate.chapter_index,
    section: candidate.section ?? "",
    quote,
    ...(normalizeQuote(quote) ? { quote_sha256: hashQuote(quote) } : {}),
  };
}

function uniqueByName(items) {
  const records = new Map();
  for (const item of items) {
    if (!item?.name) throw new Error("workflow journal contains an unnamed record");
    const previous = records.get(item.name);
    if (previous) throw new Error(`duplicate workflow record for "${item.name}"`);
    records.set(item.name, item);
  }
  return [...records.values()];
}

export function collectSections(book, kind, journal) {
  if (!["concepts", "threads"].includes(kind)) {
    throw new Error(`invalid kind "${kind}"`);
  }
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const config = readJson(join(buildDirectory, "book-config.json"));
  const inventory = readJson(join(buildDirectory, "inventory.clean.json"));
  const sourceRoot = resolve(config.sourceRoot);
  const records = [];
  const lines = readFileSync(resolve(journal), "utf8").split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`malformed journal line ${index + 1}`);
    }
    collectValues(value, kind, records);
  }
  const items = uniqueByName(records);
  const expected = new Set((inventory[kind] ?? []).map((record) => record.name));
  const actual = new Set(items.map((record) => record.name));
  const missing = [...expected].filter((name) => !actual.has(name));
  const unknown = [...actual].filter((name) => !expected.has(name));
  if (missing.length || unknown.length) {
    throw new Error(
      `assigned inventory mismatch; missing assigned: ${missing.join(", ") || "none"}; unknown: ${unknown.join(", ") || "none"}`,
    );
  }
  let mismatches = 0;
  const sourceCache = new Map();
  const inspectEvidence = (source) => {
    const path = join(sourceRoot, source.file);
    if (!sourceCache.has(path)) {
      sourceCache.set(path, existsSync(path) ? readFileSync(path, "utf8") : null);
    }
    const content = sourceCache.get(path);
    if (
      content === null ||
      (normalizeQuote(source.quote) &&
        !normalizeQuote(content).includes(normalizeQuote(source.quote)))
    ) {
      mismatches += 1;
    }
  };

  const output = kind === "concepts"
    ? {
      concepts: items.map((concept) => ({
        name: concept.name,
        snippet: concept.snippet,
        synthesis: concept.synthesis,
        key_examples: (concept.key_examples ?? []).map((example) => {
          const source = evidence(example);
          inspectEvidence(source);
          return {
            label: example.label,
            setup: example.setup,
            quote: source.quote,
            chapter_ref: example.chapter_ref ?? chapterReference(
              config.labels ?? {},
              source.chapter_index,
              source.section,
            ),
            source,
          };
        }),
        why_it_matters: concept.why_it_matters,
        source_chapters: concept.source_chapters ?? [],
        ...(concept.images ? { images: concept.images } : {}),
      })),
      threads: [],
    }
    : {
      concepts: [],
      threads: items.map((thread) => ({
        name: thread.name,
        snippet: thread.snippet,
        claim: thread.claim,
        parent: thread.parent ?? null,
        children: thread.children ?? [],
        ...(thread.strands ? { strands: thread.strands } : {}),
        points: (thread.points ?? []).map((point) => {
          const source = evidence(point);
          inspectEvidence(source);
          return {
            label: point.label,
            concept_links: point.concept_links ?? [],
            text: point.text,
            quote: source.quote,
            chapter_ref: point.chapter_ref ?? chapterReference(
              config.labels ?? {},
              source.chapter_index,
              source.section,
            ),
            source,
          };
        }),
        source_chapters: thread.source_chapters ?? [],
        ...(thread.images ? { images: thread.images } : {}),
      })),
    };
  const sectionsDirectory = join(buildDirectory, "sections");
  mkdirSync(sectionsDirectory, { recursive: true });
  writeFileSync(
    join(sectionsDirectory, `${kind}.json`),
    `${JSON.stringify(output, null, 2)}\n`,
  );
  return { count: output[kind].length, mismatches };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book] = argv;
    const kind = option(argv, "--kind");
    const journal = option(argv, "--journal");
    if (!book || !kind || !journal) {
      throw new Error(
        "usage: node collect-sections.mjs <bookDir> --kind concepts|threads --journal <path>",
      );
    }
    const result = collectSections(book, kind, journal);
    console.log(
      `Collected ${result.count} ${kind}; source mismatches requiring repair: ${result.mismatches}.`,
    );
  } catch (error) {
    console.error(`collect-sections: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
