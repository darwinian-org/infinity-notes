// Render canonical section records through the hardened book generator and validators.
// Usage: node render-notes.mjs <bookDir>
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  commitGeneratedTree,
  generateBook,
} from "../book-rewrite/gen-book.mjs";
import { validateBook } from "../book-rewrite/validate-notes.mjs";
import { validateSections } from "../book-rewrite/validate-sections.mjs";

const RESERVED_NAMES = new Set(["about", "welcome"]);

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function portableName(value) {
  return String(value).normalize("NFC").toLocaleLowerCase("und");
}

function canonicalSections(sectionDirectory) {
  return readdirSync(sectionDirectory)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const value = readJson(join(sectionDirectory, file));
      if (!Array.isArray(value)) return { file, value };
      if (file === "concepts.json") {
        return { file, value: { concepts: value, threads: [] } };
      }
      if (file === "threads.json") {
        return { file, value: { concepts: [], threads: value } };
      }
      throw new Error(
        `legacy array section "${file}" must be named concepts.json or threads.json`,
      );
    });
}

function assertSafeNames(sections) {
  const seen = new Map();
  for (const section of sections) {
    for (const [type, records] of [
      ["concept", section.value.concepts ?? []],
      ["thread", section.value.threads ?? []],
    ]) {
      for (const record of records) {
        const name = String(record?.name ?? "").trim();
        const key = portableName(name);
        if (RESERVED_NAMES.has(key)) {
          throw new Error(`note name "${name}" is reserved for navigation`);
        }
        const previous = seen.get(key);
        if (previous && (previous.name !== name || previous.type !== type)) {
          throw new Error(
            `portable note-name collision between "${previous.name}" and "${name}"`,
          );
        }
        seen.set(key, { name, type });
      }
    }
  }
}

function blockquoteValue(value, continuationPrefix) {
  const lines = String(value ?? "").replace(/\r\n?/g, "\n").split("\n");
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  while (lines.length > 0 && !lines.at(-1).trim()) lines.pop();
  if (lines.length === 0) return "";
  return lines
    .map((line, index) => {
      if (index === 0) return line;
      return `${continuationPrefix}${line}`.trimEnd();
    })
    .join("\n");
}

function rendererSections(sections) {
  return sections.map(({ file, value }) => {
    const rendered = structuredClone(value);
    for (const concept of rendered.concepts ?? []) {
      for (const example of concept.key_examples ?? []) {
        example.quote = blockquoteValue(example.quote, "> ");
      }
    }
    for (const thread of rendered.threads ?? []) {
      for (const point of thread.points ?? []) {
        point.quote = blockquoteValue(point.quote, "   > ");
      }
    }
    return { file, value: rendered };
  });
}

function safeValidationReportPath(buildDirectory, configuredPath) {
  const lexicalBuild = resolve(buildDirectory);
  const lexicalReport = resolve(configuredPath);
  const reportRelative = relative(lexicalBuild, lexicalReport);
  if (
    !reportRelative ||
    reportRelative === ".." ||
    reportRelative.startsWith(`..${sep}`) ||
    isAbsolute(reportRelative)
  ) {
    throw new Error("validation_report must be a file within book-build");
  }

  const canonicalBuild = realpathSync(lexicalBuild);
  const segments = reportRelative.split("/");
  let current = canonicalBuild;
  for (let index = 0; index < segments.length; index += 1) {
    current = join(current, segments[index]);
    if (!existsSync(current)) {
      if (index < segments.length - 1) {
        throw new Error(
          `validation_report parent directory must already exist: ${dirname(current)}`,
        );
      }
      continue;
    }
    const status = lstatSync(current);
    if (status.isSymbolicLink()) {
      throw new Error("validation_report path must not contain symlinks");
    }
    if (index < segments.length - 1 && !status.isDirectory()) {
      throw new Error("validation_report parent path must contain only directories");
    }
    if (index === segments.length - 1 && !status.isFile()) {
      throw new Error("validation_report target must be a regular file when it exists");
    }
  }
  if (reportRelative !== "validation-report.json") {
    throw new Error(
      "validation_report must use the dedicated book-build/validation-report.json target",
    );
  }
  return current;
}

function configPaths(bookDirectory, config) {
  const buildDirectory = join(bookDirectory, "book-build");
  const canonicalImageManifest = join(buildDirectory, "image-manifest.json");
  if (config.image_manifest && resolve(config.image_manifest) !== resolve(canonicalImageManifest)) {
    throw new Error("image_manifest must use canonical book-build/image-manifest.json");
  }
  return {
    buildDirectory,
    imageManifest: resolve(canonicalImageManifest),
    report: safeValidationReportPath(
      buildDirectory,
      config.validation_report ?? join(buildDirectory, "validation-report.json"),
    ),
    sections: resolve(config.sectionsDir ?? join(buildDirectory, "sections")),
    sourceManifest: resolve(
      config.source_manifest ?? join(buildDirectory, "source-manifest.json"),
    ),
  };
}

// Deterministic staged generation: renders the current sections into a
// temporary tree without touching canonical output. Callers own cleanup of
// {stagingBook, rendererInput}.
export function stageGeneration(book, { configPath: configuredConfigPath } = {}) {
  const bookDirectory = resolve(book);
  const configPath = configuredConfigPath
    ? resolve(configuredConfigPath)
    : join(bookDirectory, "book-build", "book-config.json");
  const config = readJson(configPath);
  const paths = configPaths(bookDirectory, config);
  if (!existsSync(paths.sourceManifest)) {
    throw new Error(`source manifest is required: ${paths.sourceManifest}`);
  }
  const sections = canonicalSections(paths.sections);
  if (sections.length === 0) throw new Error("no section JSON files found");
  assertSafeNames(sections);

  const usesImages = sections.some(({ value }) =>
    [...(value.concepts ?? []), ...(value.threads ?? [])]
      .some((record) => (record.images ?? []).length > 0)
  );
  const imageManifest = existsSync(paths.imageManifest)
    ? paths.imageManifest
    : undefined;
  if (usesImages && !imageManifest) {
    throw new Error(`image manifest is required: ${paths.imageManifest}`);
  }

  const parent = dirname(bookDirectory);
  const stagingBook = mkdtempSync(
    join(parent, `.${basename(bookDirectory)}-booklib-stage-`),
  );
  const rendererInput = mkdtempSync(
    join(parent, `.${basename(bookDirectory)}-booklib-sections-`),
  );
  try {
    for (const { file, value } of sections) {
      writeFileSync(
        join(rendererInput, file),
        `${JSON.stringify(value, null, 2)}\n`,
      );
    }
    const sectionValidation = validateSections({
      manifestPath: paths.sourceManifest,
      sectionDirectory: rendererInput,
      imageManifestPath: imageManifest,
      language: config.meta?.language ?? "en",
    });
    if (sectionValidation.errors.length > 0) {
      throw new Error(
        `section validation failed (${sectionValidation.errors.length} errors):\n- ${
          sectionValidation.errors.join("\n- ")
        }`,
      );
    }
    for (const { file, value } of rendererSections(sections)) {
      writeFileSync(
        join(rendererInput, file),
        `${JSON.stringify(value, null, 2)}\n`,
      );
    }
    if (existsSync(join(bookDirectory, "assets"))) {
      cpSync(join(bookDirectory, "assets"), join(stagingBook, "assets"), {
        recursive: true,
      });
    } else {
      mkdirSync(join(stagingBook, "assets"), { recursive: true });
    }
    const stagedConfig = {
      ...config,
      bookDir: stagingBook,
      sectionsDir: rendererInput,
    };
    const stagedConfigPath = join(rendererInput, "book-config.json");
    writeFileSync(
      stagedConfigPath,
      `${JSON.stringify(stagedConfig, null, 2)}\n`,
    );
    const generated = generateBook(stagedConfigPath);
    const report = validateBook({
      book: stagingBook,
      manifest: paths.sourceManifest,
      ...(imageManifest ? { "image-manifest": imageManifest } : {}),
      language: config.meta?.language ?? "en",
    });
    if (report.errors.length > 0) {
      throw new Error(
        `note validation failed (${report.errors.length} errors):\n- ${
          report.errors.map((error) => `${error.code}: ${error.message}`).join("\n- ")
        }`,
      );
    }
    return { stagingBook, rendererInput, generated, report, paths, config };
  } catch (error) {
    rmSync(stagingBook, { recursive: true, force: true });
    rmSync(rendererInput, { recursive: true, force: true });
    throw error;
  }
}

function stagedTreeInventory(root) {
  const entries = [];
  const walk = (directory, prefix) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name, "en"))) {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        entries.push({ path: relative, type: "directory" });
        walk(path, relative);
      } else if (entry.isFile()) {
        const bytes = readFileSync(path);
        entries.push({
          path: relative,
          type: "file",
          bytes: bytes.byteLength,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      } else {
        entries.push({ path: relative, type: `other:${entry.type}` });
      }
    }
  };
  walk(root, "");
  return entries;
}

export function renderNotes(book, {
  configPath,
  rename,
  remove,
  writeReport = writeFileSync,
} = {}) {
  const bookDirectory = resolve(book);
  const first = stageGeneration(book, { configPath });
  let second;
  try {
    second = stageGeneration(book, { configPath });
    try {
      const firstInventory = stagedTreeInventory(first.stagingBook);
      const secondInventory = stagedTreeInventory(second.stagingBook);
      if (JSON.stringify(firstInventory) !== JSON.stringify(secondInventory)) {
        throw new Error(
          "render is not deterministic: two staged generations of the same inputs differ",
        );
      }
    } finally {
      rmSync(second.stagingBook, { recursive: true, force: true });
      rmSync(second.rendererInput, { recursive: true, force: true });
    }
    const stagedReport = join(first.stagingBook, "staged-validation-report.json");
    writeReport(stagedReport, `${JSON.stringify(first.report, null, 2)}\n`);
    const committed = commitGeneratedTree(bookDirectory, first.stagingBook, {
      rename,
      remove,
      additionalMoves: [{
        name: "validation-report.json",
        source: stagedReport,
        target: first.paths.report,
      }],
    });
    return {
      concepts: first.generated.concepts,
      threads: first.generated.threads,
      report: first.paths.report,
      commit_status: committed.status,
      warning: committed.warning,
    };
  } finally {
    rmSync(first.stagingBook, { recursive: true, force: true });
    rmSync(first.rendererInput, { recursive: true, force: true });
  }
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    let configPath;
    if (extra.length === 2 && extra[0] === "--config") {
      configPath = extra[1];
    } else if (extra.length > 0) {
      throw new Error("usage: node render-notes.mjs <bookDir> [--config <render-config.json>]");
    }
    if (!book) {
      throw new Error("usage: node render-notes.mjs <bookDir> [--config <render-config.json>]");
    }
    const result = renderNotes(book, { configPath });
    if (result.warning) console.warn(`render-notes: ${result.warning}`);
    console.log(
      `Rendered and validated ${result.concepts} concepts and ${result.threads} threads.`,
    );
  } catch (error) {
    console.error(`render-notes: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
