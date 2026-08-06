// Resolve every canonical wikilink and relationship without silently dropping targets.
// Usage: node finalize-sections.mjs <bookDir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function sectionObject(value, file) {
  if (!Array.isArray(value)) return value;
  return file === "concepts.json"
    ? { concepts: value, threads: [] }
    : { concepts: [], threads: value };
}

export function finalizeSections(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const sectionsDirectory = join(buildDirectory, "sections");
  const sections = [];
  for (const file of ["concepts.json", "threads.json"]) {
    const path = join(sectionsDirectory, file);
    if (existsSync(path)) {
      sections.push({ path, value: sectionObject(readJson(path), file) });
    }
  }
  const inventoryPath = join(buildDirectory, "inventory.clean.json");
  const inventory = existsSync(inventoryPath)
    ? readJson(inventoryPath)
    : { concepts: [], threads: [] };
  const conceptNames = new Set((inventory.concepts ?? []).map((record) => record.name));
  const threadNames = new Set((inventory.threads ?? []).map((record) => record.name));
  for (const { value } of sections) {
    for (const record of value.concepts ?? []) conceptNames.add(record.name);
    for (const record of value.threads ?? []) threadNames.add(record.name);
  }
  const names = new Set(["Welcome", "About", ...conceptNames, ...threadNames]);
  const byPortableName = new Map();
  for (const name of names) {
    const key = name.normalize("NFC").toLocaleLowerCase("und");
    const previous = byPortableName.get(key);
    if (previous && previous !== name) {
      throw new Error(
        `portable canonical-name collision between "${previous}" and "${name}"`,
      );
    }
    byPortableName.set(key, name);
  }
  const unresolved = [];
  const resolveName = (target, location, allowed = names, relationship = "link") => {
    const trimmed = String(target ?? "").trim();
    if (allowed.has(trimmed)) return trimmed;
    const resolved = byPortableName.get(
      trimmed.normalize("NFC").toLocaleLowerCase("und"),
    );
    if (resolved && allowed.has(resolved)) return resolved;
    unresolved.push(`${location}: invalid ${relationship} [[${trimmed}]]`);
    return trimmed;
  };
  const resolveLinks = (value, location) =>
    String(value ?? "").replace(/\[\[([^\]\n]+)\]\]/gu, (_, inner) => {
      const [target, ...aliasParts] = inner.split("|");
      const resolved = resolveName(target, location);
      const alias = aliasParts.join("|").trim();
      return alias ? `[[${resolved}|${alias}]]` : `[[${resolved}]]`;
    });

  for (const { value } of sections) {
    for (const concept of value.concepts ?? []) {
      concept.synthesis = resolveLinks(concept.synthesis, concept.name);
      concept.why_it_matters = resolveLinks(concept.why_it_matters, concept.name);
      for (const example of concept.key_examples ?? []) {
        example.setup = resolveLinks(example.setup, `${concept.name}/${example.label}`);
      }
    }
    for (const thread of value.threads ?? []) {
      if (thread.parent) {
        thread.parent = resolveName(
          thread.parent,
          thread.name,
          threadNames,
          "thread parent",
        );
      }
      if (thread.children) {
        thread.children = thread.children.map((child) =>
          resolveName(child, thread.name, threadNames, "thread child")
        );
      }
      thread.claim = resolveLinks(thread.claim, thread.name);
      for (const point of thread.points ?? []) {
        point.text = resolveLinks(point.text, `${thread.name}/${point.label}`);
        point.concept_links = (point.concept_links ?? []).map((target) =>
          resolveName(
            target,
            `${thread.name}/${point.label}`,
            conceptNames,
            "concept link",
          )
        );
      }
    }
  }
  if (unresolved.length > 0) {
    throw new Error(`unresolved canonical links:\n- ${unresolved.join("\n- ")}`);
  }
  for (const { path, value } of sections) {
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  }
  return { files: sections.length, names: names.size };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node finalize-sections.mjs <bookDir>");
    }
    const result = finalizeSections(book);
    console.log(`Finalized ${result.files} section files against ${result.names} names.`);
  } catch (error) {
    console.error(`finalize-sections: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
