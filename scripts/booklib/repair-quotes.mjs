// Repair only character-for-character typographic near-misses; never drop evidence.
// Usage: node repair-quotes.mjs <bookDir> <concepts|threads>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hashQuote, normalizeQuote } from "../book-rewrite/validate-sections.mjs";

function fold(value) {
  return String(value)
    .replace(/[‘’‛]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(/[–—]/gu, "-");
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

function exactTypographicMatch(content, candidate) {
  if (content.includes(candidate)) return { match: candidate, ambiguous: false };
  const foldedContent = fold(content);
  const foldedCandidate = fold(candidate);
  const matches = new Set();
  let cursor = 0;
  while (cursor <= foldedContent.length - foldedCandidate.length) {
    const index = foldedContent.indexOf(foldedCandidate, cursor);
    if (index === -1) break;
    const exact = content.slice(index, index + candidate.length);
    if (fold(exact) === foldedCandidate) matches.add(exact);
    cursor = index + 1;
  }
  if (matches.size === 0) return { match: null, ambiguous: false };
  if (matches.size > 1) return { match: null, ambiguous: true };
  return { match: [...matches][0], ambiguous: false };
}

function sectionObject(value, kind) {
  if (!Array.isArray(value)) return value;
  return kind === "concepts"
    ? { concepts: value, threads: [] }
    : { concepts: [], threads: value };
}

export function repairQuotes(book, kind) {
  if (!["concepts", "threads"].includes(kind)) {
    throw new Error(`invalid kind "${kind}"`);
  }
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const config = JSON.parse(
    readFileSync(join(buildDirectory, "book-config.json"), "utf8"),
  );
  const sourceRoot = resolve(config.sourceRoot);
  const sectionPath = join(buildDirectory, "sections", `${kind}.json`);
  const section = sectionObject(
    JSON.parse(readFileSync(sectionPath, "utf8")),
    kind,
  );
  const cache = new Map();
  const source = (file) => {
    assertSourcePath(file);
    if (!cache.has(file)) {
      const path = join(sourceRoot, file);
      cache.set(file, existsSync(path) ? readFileSync(path, "utf8") : null);
    }
    return cache.get(file);
  };
  const unresolved = [];
  let repaired = 0;
  let exact = 0;
  const repair = (item, location) => {
    if (!item.source || typeof item.source !== "object") {
      unresolved.push(`${location}: missing evidence object`);
      return;
    }
    const content = source(item.source.file);
    if (content === null) {
      unresolved.push(`${location}: missing source ${item.source.file}`);
      return;
    }
    const candidate = String(item.source.quote ?? item.quote ?? "");
    if (!normalizeQuote(candidate)) {
      item.quote = "";
      item.source.quote = "";
      delete item.source.quote_sha256;
      exact += 1;
      return;
    }
    const { match, ambiguous } = exactTypographicMatch(content, candidate);
    if (ambiguous) {
      unresolved.push(`${location}: ambiguous typographic near-matches`);
      return;
    }
    if (match === null) {
      unresolved.push(`${location}: not an exact typographic near-match`);
      return;
    }
    if (match === candidate) exact += 1;
    else repaired += 1;
    item.quote = match;
    item.source.quote = match;
    item.source.quote_sha256 = hashQuote(match);
  };
  for (const concept of section.concepts ?? []) {
    for (const example of concept.key_examples ?? []) {
      repair(example, `${concept.name}/${example.label}`);
    }
  }
  for (const thread of section.threads ?? []) {
    for (const point of thread.points ?? []) {
      repair(point, `${thread.name}/${point.label}`);
    }
  }
  if (unresolved.length > 0) {
    throw new Error(`quote repair failed closed:\n- ${unresolved.join("\n- ")}`);
  }
  writeFileSync(sectionPath, `${JSON.stringify(section, null, 2)}\n`);
  return { exact, repaired };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, kind, ...extra] = argv;
    if (!book || !kind || extra.length > 0) {
      throw new Error("usage: node repair-quotes.mjs <bookDir> <concepts|threads>");
    }
    const result = repairQuotes(book, kind);
    console.log(`Quotes exact: ${result.exact}; repaired: ${result.repaired}.`);
  } catch (error) {
    console.error(`repair-quotes: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
