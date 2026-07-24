import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function escapeYaml(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function frontmatterArray(values) {
  return `[${[...new Set(values ?? [])].sort((a, b) => a - b).join(", ")}]`;
}

function assertName(name, type) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error(`${type} is missing a name`);
  }
  if (name.includes("/") || name.includes("\\")) {
    throw new Error(`${type} "${name}" contains a path separator`);
  }
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function mergeConcepts(sections) {
  const concepts = new Map();
  for (const section of sections) {
    for (const concept of section.concepts ?? []) {
      assertName(concept.name, "concept");
      const existing = concepts.get(concept.name);
      if (!existing) {
        concepts.set(concept.name, structuredClone(concept));
        continue;
      }
      for (const field of ["snippet", "synthesis", "why_it_matters"]) {
        if (existing[field] !== concept[field]) {
          throw new Error(`conflicting ${field} for concept "${concept.name}"`);
        }
      }
      existing.key_examples = [
        ...(existing.key_examples ?? []),
        ...(concept.key_examples ?? []),
      ].filter((example, index, all) =>
        all.findIndex((candidate) =>
          candidate.label === example.label &&
          candidate.source?.file === example.source?.file &&
          candidate.source?.section === example.source?.section
        ) === index
      );
      existing.source_chapters = [
        ...new Set([
          ...(existing.source_chapters ?? []),
          ...(concept.source_chapters ?? []),
        ]),
      ];
    }
  }
  return concepts;
}

function mergeThreads(sections) {
  const threads = new Map();
  for (const section of sections) {
    for (const thread of section.threads ?? []) {
      assertName(thread.name, "thread");
      if (!Array.isArray(thread.points) || thread.points.length === 0) {
        throw new Error(`thread "${thread.name}" has no rich points`);
      }
      if (thread.points.some((point) => typeof point === "string")) {
        throw new Error(`thread "${thread.name}" contains a legacy string point`);
      }

      const existing = threads.get(thread.name);
      if (!existing) {
        threads.set(thread.name, structuredClone(thread));
        continue;
      }
      for (const field of ["snippet", "claim", "parent"]) {
        if (!same(existing[field] ?? null, thread[field] ?? null)) {
          throw new Error(`conflicting ${field} for thread "${thread.name}"`);
        }
      }
      existing.points = [
        ...existing.points,
        ...thread.points,
      ].filter((point, index, all) =>
        all.findIndex((candidate) =>
          candidate.label === point.label &&
          candidate.source?.file === point.source?.file &&
          candidate.source?.section === point.source?.section
        ) === index
      );
      existing.children = [
        ...new Set([...(existing.children ?? []), ...(thread.children ?? [])]),
      ];
      existing.source_chapters = [
        ...new Set([
          ...(existing.source_chapters ?? []),
          ...(thread.source_chapters ?? []),
        ]),
      ];
    }
  }
  return threads;
}

function sourceReference(chapterRef) {
  return chapterRef.replace(/,\s+on\s+/, " — on ");
}

function sourceReferences(items) {
  const references = [];
  for (const item of items) {
    if (item?.chapter_ref && !references.includes(item.chapter_ref)) {
      references.push(item.chapter_ref);
    }
  }
  if (references.length === 0) return "";
  return `\n## Source References\n\n${references
    .map((reference) => `- ${sourceReference(reference)}`)
    .join("\n")}\n`;
}

export function renderConcept(concept) {
  let markdown = `---
title: "${escapeYaml(concept.name)}"
snippet: "${escapeYaml(concept.snippet)}"
type: "concept"
source_chapter: ${frontmatterArray(concept.source_chapters)}
---

# ${concept.name}

${concept.synthesis}

## Key Examples
`;
  for (const example of concept.key_examples ?? []) {
    markdown += `
**${example.label}**

${example.setup}

> ${example.quote}
>
> — ${example.chapter_ref}
`;
  }
  markdown += `
## Why It Matters

${concept.why_it_matters}
`;
  markdown += sourceReferences(concept.key_examples ?? []);
  return markdown;
}

export function renderThread(thread) {
  let markdown = `---
title: "${escapeYaml(thread.name)}"
snippet: "${escapeYaml(thread.snippet)}"
type: "thread"
`;
  if (thread.parent) markdown += `parent: "${escapeYaml(thread.parent)}"\n`;
  markdown += `source_chapter: ${frontmatterArray(thread.source_chapters)}
---

# ${thread.name}

${thread.claim}

## The Argument

`;
  for (let index = 0; index < thread.points.length; index += 1) {
    const point = thread.points[index];
    const links = [...new Set(point.concept_links ?? [])]
      .map((name) => `[[${name}]]`)
      .join(", ");
    markdown += `${index + 1}. **${point.label}**
`;
    markdown += links
      ? `   ${links} — ${point.text}\n`
      : `   ${point.text}\n`;
    if (point.quote) {
      markdown += `
   > ${point.quote}
   >
   > — ${point.chapter_ref}
`;
    }
    markdown += "\n";
  }
  if (thread.children?.length) {
    markdown += `## Sub-threads

${thread.children.map((child) => `- [[${child}]]`).join("\n")}

`;
  }
  markdown += sourceReferences(thread.points);
  return markdown;
}

function renderWelcome(config) {
  let markdown = `---
title: "Welcome"
snippet: "Entry point to ${escapeYaml(config.meta.title)}"
---

# ${config.meta.title}

${config.welcome.summary.join("\n\n")}

## Reading Paths
`;
  for (const readingPath of config.welcome.reading_paths) {
    markdown += `
**${readingPath.label}**

${readingPath.items
    .map((item) => `- [[${item.thread}]] — ${item.description}`)
    .join("\n")}
`;
  }
  markdown += `
Read [[About]] for the source, method, and complete coverage.
`;
  return markdown;
}

function renderAbout(config, concepts, threads) {
  return `---
title: "About"
snippet: "Source, method, and coverage for ${escapeYaml(config.meta.title)}"
---

# About These Notes

## Source

${config.about.source_citation}

## Method

${config.about.method}

## Concepts

${[...concepts.keys()].sort().map((name) => `- [[${name}]]`).join("\n")}

## Thread Organization

${[...threads.values()]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((thread) => `- [[${thread.name}]]${thread.parent ? ` — supports [[${thread.parent}]]` : " — root"}`)
    .join("\n")}
`;
}

function validateConfig(config, threads) {
  if (!config.meta?.id || !config.meta?.title || !Array.isArray(config.meta?.authors)) {
    throw new Error("missing complete meta context");
  }
  if (
    !config.welcome ||
    !Array.isArray(config.welcome.summary) ||
    config.welcome.summary.length === 0 ||
    !Array.isArray(config.welcome.reading_paths) ||
    config.welcome.reading_paths.length === 0
  ) {
    throw new Error("missing Welcome context");
  }
  if (!config.about?.source_citation || !config.about?.method) {
    throw new Error("missing About context");
  }
  if (!threads.has(config.root_thread)) {
    throw new Error(`root thread "${config.root_thread}" not found in sections`);
  }
}

function writeGeneratedTree(root, config, concepts, threads) {
  const notes = join(root, "notes");
  const conceptDirectory = join(notes, "concepts");
  const threadDirectory = join(notes, "threads");
  mkdirSync(conceptDirectory, { recursive: true });
  mkdirSync(threadDirectory, { recursive: true });

  for (const concept of concepts.values()) {
    writeFileSync(
      join(conceptDirectory, `${concept.name}.md`),
      renderConcept(concept),
    );
  }
  for (const thread of threads.values()) {
    writeFileSync(
      join(threadDirectory, `${thread.name}.md`),
      renderThread(thread),
    );
  }
  writeFileSync(join(notes, "Welcome.md"), renderWelcome(config));
  writeFileSync(join(notes, "About.md"), renderAbout(config, concepts, threads));
  writeFileSync(join(root, "meta.json"), `${JSON.stringify(config.meta, null, 2)}\n`);
}

function replacePath(generatedPath, targetPath) {
  rmSync(targetPath, { recursive: true, force: true });
  mkdirSync(dirname(targetPath), { recursive: true });
  renameSync(generatedPath, targetPath);
}

export function generateBook(configPath) {
  const config = readJson(configPath);
  const bookDirectory = resolve(config.bookDir);
  const sectionsDirectory = resolve(config.sectionsDir);
  const sectionFiles = readdirSync(sectionsDirectory)
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (sectionFiles.length === 0) {
    throw new Error(`no section JSON files found in ${sectionsDirectory}`);
  }
  const sections = sectionFiles.map((file) => readJson(join(sectionsDirectory, file)));
  const concepts = mergeConcepts(sections);
  const threads = mergeThreads(sections);
  validateConfig(config, threads);

  const stagingRoot = mkdtempSync(join(tmpdir(), "infinity-notes-book-"));
  try {
    writeGeneratedTree(stagingRoot, config, concepts, threads);
    replacePath(
      join(stagingRoot, "notes", "concepts"),
      join(bookDirectory, "notes", "concepts"),
    );
    replacePath(
      join(stagingRoot, "notes", "threads"),
      join(bookDirectory, "notes", "threads"),
    );
    replacePath(
      join(stagingRoot, "notes", "Welcome.md"),
      join(bookDirectory, "notes", "Welcome.md"),
    );
    replacePath(
      join(stagingRoot, "notes", "About.md"),
      join(bookDirectory, "notes", "About.md"),
    );
    replacePath(join(stagingRoot, "meta.json"), join(bookDirectory, "meta.json"));
  } finally {
    rmSync(stagingRoot, { recursive: true, force: true });
  }
  return {
    bookDirectory,
    concepts: concepts.size,
    threads: threads.size,
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [configPath, ...extra] = argv;
    if (!configPath || extra.length > 0) {
      throw new Error("usage: node gen-book.mjs <book-config.json>");
    }
    const result = generateBook(resolve(configPath));
    console.log(
      `Generated ${result.concepts} concepts and ${result.threads} threads in ${result.bookDirectory}`,
    );
  } catch (error) {
    console.error(`gen-book: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
