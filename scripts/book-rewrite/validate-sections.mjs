import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSafeAssetPath } from "./image-utils.mjs";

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

const IMAGE_KINDS = new Set(["source-figure", "editorial-diagram"]);
const IMAGE_PLACEMENTS = {
  concept: new Set([
    "after-synthesis",
    "after-key-examples",
    "after-why-it-matters",
  ]),
  thread: new Set([
    "after-claim",
    "after-argument",
    "after-sub-threads",
  ]),
};

function localizedText(value, language) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  return typeof value[language] === "string" ? value[language].trim() : "";
}

function validateImages(images, noteType, noteName, context) {
  if (images === undefined) return;
  const { errors, imageManifestFiles, language } = context;
  const location = `${noteType} "${noteName}"`;
  if (!Array.isArray(images)) {
    errors.push(`${location}: images must be an array`);
    return;
  }
  if (!imageManifestFiles || !language) {
    errors.push(
      `${location}: image manifest and language are required when section images exist`,
    );
    return;
  }
  const seen = new Set();
  for (const image of images) {
    const asset = image?.asset;
    const imageLocation = `${location} image "${asset ?? "<missing>"}"`;
    if (!isSafeAssetPath(asset) || /^(?:https?:|data:)/i.test(String(asset))) {
      errors.push(`${imageLocation}: unsafe image asset`);
      continue;
    }
    const key = `${asset}\0${image.placement}`;
    if (seen.has(key)) {
      errors.push(`${imageLocation}: duplicate image placement`);
    }
    seen.add(key);
    const manifestFile = imageManifestFiles.get(asset);
    if (!manifestFile) {
      errors.push(`${imageLocation}: unknown image asset "${asset}"`);
      continue;
    }
    if (manifestFile.publishable !== true) {
      errors.push(`${imageLocation}: image asset is not approved for publication`);
    }
    const alt = localizedText(image.alt, language);
    if (alt.length < 12 || alt.split(/\s+/u).length < 3) {
      errors.push(`${imageLocation}: localized alt "${language}" is missing or too weak`);
    }
    const caption = localizedText(image.caption, language);
    if (!caption) {
      errors.push(`${imageLocation}: localized caption "${language}" is missing`);
    }
    if (
      /[\r\n\u2028\u2029]/u.test(String(image.alt?.[language] ?? "")) ||
      /[\r\n\u2028\u2029]/u.test(String(image.caption?.[language] ?? "")) ||
      /[\r\n\u2028\u2029]/u.test(String(image.provenance ?? "")) ||
      /[\r\n\u2028\u2029]/u.test(String(image.rights ?? ""))
    ) {
      errors.push(`${imageLocation}: multiline image text is not allowed`);
    }
    if (!IMAGE_KINDS.has(image.kind)) {
      errors.push(`${imageLocation}: invalid image kind "${image.kind}"`);
    }
    if (!IMAGE_PLACEMENTS[noteType].has(image.placement)) {
      errors.push(
        `${imageLocation}: invalid ${noteType} placement "${image.placement}"`,
      );
    }
    for (const field of ["provenance", "rights"]) {
      if (image[field] !== manifestFile[field]) {
        errors.push(`${imageLocation}: ${field} does not match image manifest`);
      }
    }
  }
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
  validateImages(concept?.images, "concept", concept?.name, context);
}

function validateThread(thread, context) {
  const { errors } = context;
  const location = `thread "${thread?.name ?? "<unnamed>"}"`;
  const allowedStrands = new Set([
    "quantum physics",
    "Popperian epistemology",
    "universal computation",
    "Darwinian evolution",
  ]);
  if (!nonEmptyString(thread?.name)) errors.push(`${location}: missing name`);
  if (!nonEmptyString(thread?.snippet)) errors.push(`${location}: missing snippet`);
  if (!nonEmptyString(thread?.claim)) errors.push(`${location}: missing claim`);
  if (thread?.strands !== undefined) {
    if (
      !Array.isArray(thread.strands) ||
      thread.strands.length === 0 ||
      new Set(thread.strands).size !== thread.strands.length ||
      thread.strands.some((strand) => !allowedStrands.has(strand))
    ) {
      errors.push(
        `${location}: thread strands must be a non-empty unique array of canonical strand names`,
      );
    }
  }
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
  validateImages(thread?.images, "thread", thread?.name, context);
}

export function validateSections({
  manifestPath,
  sectionDirectory,
  imageManifestPath,
  language,
}) {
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
  const imageManifest = imageManifestPath
    ? loadJson(imageManifestPath, errors)
    : null;
  const imageManifestFiles = imageManifest
    ? new Map((imageManifest.files ?? []).map((file) => [file.path, file]))
    : null;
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
      imageManifestFiles,
      language,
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
      imageManifestPath: options["image-manifest"]
        ? resolve(options["image-manifest"])
        : undefined,
      language: options.language,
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
