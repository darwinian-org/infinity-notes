// Canonicalize approved inventory records into the current book generator config.
// Usage: node prepare-config.mjs <bookDir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RESERVED = new Set(["about", "welcome"]);

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function cleanName(value) {
  return String(value ?? "")
    .replace(/[‘’ʼ]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(/[–—]/gu, "-")
    .replace(/\s*\/\s*/gu, " and ")
    .replace(/:/gu, " -")
    .replace(/[*?"<>|#\[\]%\\]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function chapters(record) {
  return record.source_chapters ?? record.chapters ?? [];
}

export function prepareConfig(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const inventory = readJson(join(buildDirectory, "inventory.json"));
  const manifestPath = join(buildDirectory, "source-manifest.json");
  const manifest = readJson(manifestPath);
  const meta = readJson(join(bookDirectory, "meta.json"));

  const concepts = (inventory.concept_inventory ?? []).map((record) => ({
    ...record,
    name: cleanName(record.name),
    chapters: chapters(record),
    source_chapters: chapters(record),
  }));
  const threads = (inventory.thread_skeleton ?? []).map((record) => ({
    ...record,
    name: cleanName(record.name),
    parent: record.parent ? cleanName(record.parent) : null,
    chapters: chapters(record),
    source_chapters: chapters(record),
  }));

  const names = new Map();
  for (const record of [...concepts, ...threads]) {
    if (!record.name) throw new Error("inventory contains an empty note name");
    const key = record.name.normalize("NFC").toLocaleLowerCase("und");
    if (RESERVED.has(key)) {
      throw new Error(`inventory note name "${record.name}" is reserved`);
    }
    const previous = names.get(key);
    if (previous) {
      throw new Error(
        `portable inventory collision between "${previous}" and "${record.name}"`,
      );
    }
    names.set(key, record.name);
  }
  const threadNames = new Set(threads.map((thread) => thread.name));
  for (const thread of threads) {
    if (thread.parent && !threadNames.has(thread.parent)) {
      throw new Error(`missing parent for "${thread.name}": ${thread.parent}`);
    }
  }
  const roots = threads.filter((thread) => !thread.parent);
  if (roots.length !== 1) {
    throw new Error(`expected exactly one root thread, found ${roots.length}`);
  }

  const labels = {};
  const sourceFiles = {};
  for (const file of manifest.files ?? []) {
    labels[file.chapter_index] = file.title;
    sourceFiles[file.chapter_index] = file.path;
  }
  const root = roots[0];
  const topThreads = threads.filter((thread) => thread.parent === root.name);
  const pathThreads = [root, ...topThreads];
  const config = {
    meta: { ...meta, language: meta.language ?? "en" },
    root_thread: root.name,
    labels,
    sourceFiles,
    bookDir: bookDirectory,
    sectionsDir: join(buildDirectory, "sections"),
    sourceRoot: manifest.source_root,
    source_manifest: manifestPath,
    ...(existsSync(join(bookDirectory, "image-manifest.json"))
      ? { image_manifest: join(bookDirectory, "image-manifest.json") }
      : {}),
    validation_report: join(buildDirectory, "validation-report.json"),
    welcome: {
      summary: [
        meta.description,
        "These notes reconstruct the source as an interconnected graph of concepts and arguments.",
      ].filter(Boolean),
      reading_paths: pathThreads.map((thread, index) => ({
        label: index === 0 ? "Central thesis" : thread.name,
        items: [{
          thread: thread.name,
          description: String(thread.claim ?? "").trim(),
        }],
      })),
    },
    about: {
      source_citation: `*${meta.title}* by ${(meta.authors ?? []).join(", ")}.`,
      method:
        "Mapped in two passes from a frozen source; generated records retain exact evidence and validation provenance.",
    },
  };
  const cleanInventory = {
    root_thread: root.name,
    concepts,
    threads,
  };
  writeFileSync(
    join(buildDirectory, "inventory.clean.json"),
    `${JSON.stringify(cleanInventory, null, 2)}\n`,
  );
  writeFileSync(
    join(buildDirectory, "book-config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
  );
  return { config, inventory: cleanInventory };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node prepare-config.mjs <bookDir>");
    }
    const result = prepareConfig(book);
    console.log(
      `Prepared ${result.inventory.concepts.length} concepts and ${result.inventory.threads.length} threads with root "${result.config.root_thread}".`,
    );
  } catch (error) {
    console.error(`prepare-config: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
