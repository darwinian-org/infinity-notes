import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const INLINE_LINK_RE = /\[\[([^\]]+)\]\]/g;
const ATTRIBUTION_RE = /^.+,\s+on\s+.+$/;

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) {
      throw new Error(`unexpected argument: ${argument}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`missing value for ${argument}`);
    }
    values[argument.slice(2)] = value;
    index += 1;
  }
  for (const required of ["manifest", "dir"]) {
    if (!values[required]) {
      throw new Error(`missing required option --${required}`);
    }
  }
  return values;
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function countLinks(value) {
  return [...String(value ?? "").matchAll(INLINE_LINK_RE)].length;
}

export function normalizeQuote(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\s+/gu, " ")
    .trim();
}

export function hashQuote(value) {
  return createHash("sha256").update(normalizeQuote(value)).digest("hex");
}

function loadJson(path, errors) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    errors.push(`${path}: JSON parse error — ${error.message}`);
    return null;
  }
}

function evidenceLocation(noteType, noteName, itemLabel) {
  return `${noteType} "${noteName}" evidence "${itemLabel}"`;
}

function validateEvidence({
  evidence,
  renderedQuote,
  location,
  manifestFiles,
  sourceRoot,
  errors,
}) {
  if (!evidence || typeof evidence !== "object") {
    errors.push(`${location}: missing source evidence`);
    return;
  }
  if (!nonEmptyString(evidence.file)) {
    errors.push(`${location}: missing source file`);
    return;
  }

  const manifestFile = manifestFiles.get(evidence.file);
  if (!manifestFile) {
    errors.push(`${location}: unknown source file "${evidence.file}"`);
    return;
  }
  if (evidence.chapter_index !== manifestFile.chapter_index) {
    errors.push(
      `${location}: chapter_index ${evidence.chapter_index} does not match manifest chapter_index ${manifestFile.chapter_index}`,
    );
  }
  if (!nonEmptyString(evidence.section)) {
    errors.push(`${location}: missing source section`);
  }

  const normalizedRenderedQuote = normalizeQuote(renderedQuote);
  const normalizedEvidenceQuote = normalizeQuote(evidence.quote);
  if (normalizedRenderedQuote !== normalizedEvidenceQuote) {
    errors.push(`${location}: rendered quote does not match source.quote`);
  }

  if (!normalizedEvidenceQuote) {
    if (evidence.quote_sha256) {
      errors.push(`${location}: quote_sha256 must be omitted when quote is empty`);
    }
    return;
  }

  const expectedHash = hashQuote(evidence.quote);
  if (evidence.quote_sha256 !== expectedHash) {
    errors.push(`${location}: quote_sha256 mismatch`);
  }

  let sourceContent;
  try {
    sourceContent = readFileSync(join(sourceRoot, evidence.file), "utf8");
  } catch (error) {
    errors.push(`${location}: cannot read source file "${evidence.file}" — ${error.message}`);
    return;
  }
  if (!normalizeQuote(sourceContent).includes(normalizedEvidenceQuote)) {
    errors.push(`${location}: quote not found in source "${evidence.file}"`);
  }
}

function validateConcept(concept, context) {
  const { errors } = context;
  const location = `concept "${concept?.name ?? "<unnamed>"}"`;
  if (!nonEmptyString(concept?.name)) errors.push(`${location}: missing name`);
  if (!nonEmptyString(concept?.snippet)) errors.push(`${location}: missing snippet`);
  if (!nonEmptyString(concept?.synthesis)) {
    errors.push(`${location}: missing synthesis`);
  } else if (countLinks(concept.synthesis) < 2) {
    errors.push(`${location}: synthesis has fewer than 2 inline links`);
  }
  if (!Array.isArray(concept?.key_examples) || concept.key_examples.length === 0) {
    errors.push(`${location}: key_examples must be a non-empty array`);
  } else {
    for (const example of concept.key_examples) {
      const exampleLocation = evidenceLocation(
        "concept",
        concept.name,
        example?.label ?? "<unnamed>",
      );
      if (!nonEmptyString(example?.label)) errors.push(`${exampleLocation}: missing label`);
      if (!nonEmptyString(example?.setup)) errors.push(`${exampleLocation}: missing setup`);
      if (!nonEmptyString(example?.quote)) errors.push(`${exampleLocation}: missing quote`);
      if (!ATTRIBUTION_RE.test(example?.chapter_ref ?? "")) {
        errors.push(`${exampleLocation}: chapter_ref must include ", on description"`);
      }
      validateEvidence({
        evidence: example?.source,
        renderedQuote: example?.quote,
        location: exampleLocation,
        ...context,
      });
    }
  }
  if (!nonEmptyString(concept?.why_it_matters)) {
    errors.push(`${location}: missing why_it_matters`);
  } else if (countLinks(concept.why_it_matters) < 2) {
    errors.push(`${location}: why_it_matters has fewer than 2 inline links`);
  }
  if (!Array.isArray(concept?.source_chapters) || concept.source_chapters.length === 0) {
    errors.push(`${location}: source_chapters must be a non-empty array`);
  }
}

function validateThread(thread, context) {
  const { errors } = context;
  const location = `thread "${thread?.name ?? "<unnamed>"}"`;
  if (!nonEmptyString(thread?.name)) errors.push(`${location}: missing name`);
  if (!nonEmptyString(thread?.snippet)) errors.push(`${location}: missing snippet`);
  if (!nonEmptyString(thread?.claim)) errors.push(`${location}: missing claim`);
  if (!Array.isArray(thread?.points) || thread.points.length === 0) {
    errors.push(`${location}: points must be a non-empty array`);
  } else {
    for (const point of thread.points) {
      if (typeof point === "string") {
        errors.push(`${location}: legacy string point is not allowed`);
        continue;
      }
      const pointLocation = evidenceLocation(
        "thread",
        thread.name,
        point?.label ?? "<unnamed>",
      );
      if (!nonEmptyString(point?.label)) errors.push(`${pointLocation}: missing label`);
      if (!Array.isArray(point?.concept_links)) {
        errors.push(`${pointLocation}: concept_links must be an array`);
      }
      if (!nonEmptyString(point?.text)) {
        errors.push(`${pointLocation}: missing text`);
      } else if (countLinks(point.text) < 1) {
        errors.push(`${pointLocation}: text has no inline links`);
      }
      if (point?.quote === undefined || point?.quote === null) {
        errors.push(`${pointLocation}: quote must be present`);
      }
      if (!ATTRIBUTION_RE.test(point?.chapter_ref ?? "")) {
        errors.push(`${pointLocation}: chapter_ref must include ", on description"`);
      }
      validateEvidence({
        evidence: point?.source,
        renderedQuote: point?.quote,
        location: pointLocation,
        ...context,
      });
    }
  }
  if (!Array.isArray(thread?.source_chapters) || thread.source_chapters.length === 0) {
    errors.push(`${location}: source_chapters must be a non-empty array`);
  }
}

export function validateSections({ manifestPath, sectionDirectory }) {
  const errors = [];
  const manifest = loadJson(manifestPath, errors);
  if (!manifest) return { files: [], errors };
  if (!nonEmptyString(manifest.source_root)) {
    errors.push(`${manifestPath}: missing source_root`);
    return { files: [], errors };
  }

  const manifestFiles = new Map(
    (manifest.files ?? []).map((file) => [file.path, file]),
  );
  const files = readdirSync(sectionDirectory)
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (files.length === 0) {
    errors.push(`${sectionDirectory}: no section JSON files found`);
    return { files, errors };
  }

  for (const file of files) {
    const filePath = join(sectionDirectory, file);
    const section = loadJson(filePath, errors);
    if (!section) continue;
    const context = {
      errors,
      manifestFiles,
      sourceRoot: manifest.source_root,
    };
    for (const concept of section.concepts ?? []) validateConcept(concept, context);
    for (const thread of section.threads ?? []) validateThread(thread, context);
  }
  return { files, errors };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const result = validateSections({
      manifestPath: resolve(options.manifest),
      sectionDirectory: resolve(options.dir),
    });
    if (result.errors.length > 0) {
      console.error(`Section validation failed (${result.errors.length} errors):`);
      for (const error of result.errors) console.error(`- ${error}`);
      process.exitCode = 1;
      return;
    }
    console.log(`${result.files.length} section file(s) validated.`);
  } catch (error) {
    console.error(`validate-sections: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
