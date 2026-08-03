// Build deterministic private Markdown source units from an explicit chapter specification.
// Usage: node build-source.mjs <bookDir>
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateManifest } from "../book-rewrite/source-manifest.mjs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function chapterRecord(value) {
  if (Array.isArray(value)) {
    const [file, chapterIndex, title, slug] = value;
    return {
      file,
      chapter_index: chapterIndex,
      title,
      slug,
      classification: "substantive",
    };
  }
  return {
    ...value,
    chapter_index: value.chapter_index ?? value.index,
    title: value.title ?? value.label,
    classification: value.classification ?? "substantive",
  };
}

function assertSlug(value) {
  if (
    typeof value !== "string" ||
    !value ||
    value === "." ||
    value === ".." ||
    /[\\/\u0000-\u001f\u007f:*?"<>|#\[\]%]/u.test(value)
  ) {
    throw new Error(`unsafe source slug "${value}"`);
  }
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
    throw new Error(`unsafe chapter source path "${value}"`);
  }
}

export function buildSource(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const spec = readJson(join(buildDirectory, "chapters.json"));
  const configuredSourceRoot = spec.source_root ?? spec.plibContent;
  if (!configuredSourceRoot) throw new Error("chapters.json requires source_root");
  const sourceInput = resolve(configuredSourceRoot);
  if (!spec.frozen_at || Number.isNaN(Date.parse(spec.frozen_at))) {
    throw new Error("chapters.json requires deterministic frozen_at");
  }
  if (!Array.isArray(spec.chapters) || spec.chapters.length === 0) {
    throw new Error("chapters.json requires at least one chapter");
  }
  const chapters = spec.chapters.map(chapterRecord);
  const seenIndexes = new Set();
  const seenSlugs = new Set();
  const seenPortableSlugs = new Map();
  for (const chapter of chapters) {
    assertSourcePath(chapter.file);
    assertSlug(chapter.slug);
    if (!Number.isInteger(chapter.chapter_index)) {
      throw new Error(`invalid chapter_index for "${chapter.slug}"`);
    }
    if (seenIndexes.has(chapter.chapter_index)) {
      throw new Error(`duplicate chapter_index ${chapter.chapter_index}`);
    }
    if (seenSlugs.has(chapter.slug)) {
      throw new Error(`duplicate source slug "${chapter.slug}"`);
    }
    const portableSlug = chapter.slug.normalize("NFC").toLocaleLowerCase("und");
    const previousPortableSlug = seenPortableSlugs.get(portableSlug);
    if (previousPortableSlug && previousPortableSlug !== chapter.slug) {
      throw new Error(
        `portable source slug collision between "${previousPortableSlug}" and "${chapter.slug}"`,
      );
    }
    seenIndexes.add(chapter.chapter_index);
    seenSlugs.add(chapter.slug);
    seenPortableSlugs.set(portableSlug, chapter.slug);
  }

  const sourceOutput = join(buildDirectory, "source-private");
  const staging = mkdtempSync(join(buildDirectory, ".source-private-stage-"));
  const backup = join(buildDirectory, ".source-private-backup");
  try {
    for (const chapter of chapters) {
      const inputPath = join(sourceInput, chapter.file);
      const body = readFileSync(inputPath, "utf8").trim();
      if (!body) throw new Error(`empty chapter source: ${chapter.file}`);
      const outputName = `${chapter.slug}.md`;
      const markdown = `---
title: ${JSON.stringify(chapter.title)}
chapter_index: ${chapter.chapter_index}
---

# ${chapter.title}

${body}
`;
      writeFileSync(join(staging, outputName), markdown);
      chapter.output = outputName;
    }
    const manifest = generateManifest({
      root: staging,
      include: "*.md",
      generatedAt: spec.frozen_at,
    });
    if (manifest.file_count !== chapters.length) {
      throw new Error(
        `private source manifest count mismatch: expected ${chapters.length}, found ${manifest.file_count}`,
      );
    }
    manifest.source_root = sourceOutput;
    manifest.files = manifest.files.map((file) => {
      const chapter = chapters.find((candidate) => candidate.output === file.path);
      return { ...file, classification: chapter.classification };
    });
    if (spec.edition) manifest.edition = spec.edition;
    if (spec.rights) manifest.rights = spec.rights;

    rmSync(backup, { recursive: true, force: true });
    if (existsSync(sourceOutput)) renameSync(sourceOutput, backup);
    try {
      renameSync(staging, sourceOutput);
      writeFileSync(
        join(buildDirectory, "source-manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
      );
    } catch (error) {
      if (existsSync(sourceOutput)) {
        rmSync(sourceOutput, { recursive: true, force: true });
      }
      if (existsSync(backup)) renameSync(backup, sourceOutput);
      throw error;
    }
    rmSync(backup, { recursive: true, force: true });
    return manifest;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node build-source.mjs <bookDir>");
    }
    const manifest = buildSource(book);
    console.log(
      `Built ${manifest.file_count} private source units (${manifest.corpus_sha256}).`,
    );
  } catch (error) {
    console.error(`build-source: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
