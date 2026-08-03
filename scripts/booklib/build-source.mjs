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

const AUTHORIZATION_SCOPES = [
  "private_processing",
  "quotation_publication",
  "source_visual_publication",
  "derived_diagram_publication",
];

const GOVERNANCE_FIELDS = [
  "handling",
  "constraints",
  "intended_transformations",
  "intended_publication",
];

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function approvedManifestSkeleton(path) {
  if (!existsSync(path)) {
    throw new Error(
      "pre-extraction source-manifest skeleton is required before source access",
    );
  }
  const skeleton = readJson(path);
  if (
    !skeleton ||
    typeof skeleton !== "object" ||
    Array.isArray(skeleton) ||
    !skeleton.authorization_scopes ||
    typeof skeleton.authorization_scopes !== "object" ||
    Array.isArray(skeleton.authorization_scopes)
  ) {
    throw new Error(
      "pre-extraction source-manifest skeleton requires authorization_scopes",
    );
  }
  for (const scope of AUTHORIZATION_SCOPES) {
    const record = skeleton.authorization_scopes[scope];
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error(`authorization scope "${scope}" is missing`);
    }
  }
  for (const field of GOVERNANCE_FIELDS) {
    if (!(field in skeleton) || skeleton[field] === null) {
      throw new Error(`pre-extraction manifest is missing ${field}`);
    }
  }
  const privateProcessing = skeleton.authorization_scopes.private_processing;
  if (privateProcessing.status !== "approved") {
    throw new Error(
      `private_processing authorization is ${String(privateProcessing.status ?? "missing")}; approved is required before source access`,
    );
  }
  const expirationField = [
    "expires_at",
    "expires_on",
    "expiry_at",
    "expiry_date",
    "review_at",
    "review_by",
    "review_date",
  ].find((field) => privateProcessing[field] !== undefined);
  if (expirationField && privateProcessing[expirationField] !== null) {
    const expiration = Date.parse(privateProcessing[expirationField]);
    if (Number.isNaN(expiration)) {
      throw new Error(
        `private_processing authorization has invalid ${expirationField}`,
      );
    }
    if (expiration <= Date.now()) {
      throw new Error("private_processing authorization is expired");
    }
  }
  return skeleton;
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
  const manifestPath = join(buildDirectory, "source-manifest.json");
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

  const skeleton = approvedManifestSkeleton(manifestPath);

  const sourceOutput = join(buildDirectory, "source-private");
  const staging = mkdtempSync(join(buildDirectory, ".source-private-stage-"));
  const transaction = mkdtempSync(join(buildDirectory, ".source-commit-"));
  const backup = join(transaction, "source-private-backup");
  const stagedManifest = join(transaction, "source-manifest.json");
  let preserveTransaction = false;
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
    const generated = generateManifest({
      root: staging,
      include: "*.md",
      generatedAt: spec.frozen_at,
    });
    if (generated.file_count !== chapters.length) {
      throw new Error(
        `private source manifest count mismatch: expected ${chapters.length}, found ${generated.file_count}`,
      );
    }
    generated.source_root = sourceOutput;
    generated.files = generated.files.map((file) => {
      const chapter = chapters.find((candidate) => candidate.output === file.path);
      return { ...file, classification: chapter.classification };
    });
    const manifest = {
      ...skeleton,
      ...generated,
      stage: "finalized",
      ...(skeleton.edition === undefined && spec.edition
        ? { edition: spec.edition }
        : {}),
      ...(skeleton.rights === undefined && spec.rights
        ? { rights: spec.rights }
        : {}),
    };
    writeFileSync(stagedManifest, `${JSON.stringify(manifest, null, 2)}\n`);

    if (existsSync(sourceOutput)) renameSync(sourceOutput, backup);
    let committedSource = false;
    try {
      renameSync(staging, sourceOutput);
      committedSource = true;
      renameSync(stagedManifest, manifestPath);
    } catch (error) {
      try {
        if (committedSource && existsSync(sourceOutput)) {
          rmSync(sourceOutput, { recursive: true, force: true });
        }
        if (existsSync(backup)) renameSync(backup, sourceOutput);
      } catch (rollbackError) {
        preserveTransaction = true;
        throw new Error(
          `source commit failed (${error.message}); rollback failed (${rollbackError.message}); backup preserved at ${transaction}`,
        );
      }
      throw error;
    }
    return manifest;
  } finally {
    rmSync(staging, { recursive: true, force: true });
    if (!preserveTransaction) {
      rmSync(transaction, { recursive: true, force: true });
    }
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
