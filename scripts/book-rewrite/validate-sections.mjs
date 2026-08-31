import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSafeAssetPath } from "./image-utils.mjs";
import { trappedMathSpans } from "./math-validation.mjs";
import { validateSchema } from "../booklib/schema-runtime.mjs";

const SECTION_SCHEMA = JSON.parse(
  readFileSync(new URL("./section-schema.json", import.meta.url), "utf8"),
);

const INLINE_LINK_RE = /\[\[([^\]]+)\]\]/g;
const ATTRIBUTION_RE = /^.+,\s+on\s+.+$/;
const CONCEPT_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
// Hierarchical claim_ids (e.g. "T01.1") are canonical in the frozen claim-ledger
// and thread-skeleton for books with nested depth-3 threads, so the decoder
// section claim_id must permit the same dotted notation used there.
const CLAIM_ID_RE = /^[A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*$/u;
const CONCEPT_ROLES = new Set(["central", "supporting"]);
const THREAD_ROLES = new Set(["root", "major", "supporting", "leaf"]);
const REASONING_KINDS = new Set([
  "premise",
  "mechanism",
  "evidence",
  "inference",
  "objection",
  "reply",
  "implication",
]);
const LINK_ROLES = new Set([
  "prerequisite",
  "evidence",
  "elaboration",
  "qualification",
  "counterpoint",
  "application",
]);
const THREAD_DEPTH = {
  root: { moves: 4, anchors: 2 },
  major: { moves: 3, anchors: 1 },
  supporting: { moves: 2, anchors: 1 },
  leaf: { moves: 2, anchors: 1 },
};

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

function validateStableId(value, field, location, errors, expression) {
  if (!expression.test(String(value ?? ""))) {
    errors.push(`${location}: ${field} must be a stable hyphenated ID`);
  }
}

function validateMeaningfulArray(value, field, location, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${location}: ${field} must be an array`);
    return;
  }
  for (const item of value) {
    if (!nonEmptyString(item)) errors.push(`${location}: ${field} contains an empty item`);
  }
}

function validateNoTrappedMath(value, location, errors) {
  for (const span of trappedMathSpans(value)) {
    errors.push(
      `${location}: wraps math in a code span; use $…$ so KaTeX renders it`,
    );
  }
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
  const manifestChapterIndex = manifestFile.chapter_index ?? manifestFile.order;
  if (evidence.chapter_index !== manifestChapterIndex) {
    errors.push(
      `${location}: chapter_index ${evidence.chapter_index} does not match manifest chapter_index ${manifestChapterIndex}`,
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
  validateStableId(concept?.concept_id, "concept_id", location, errors, CONCEPT_ID_RE);
  if (!CONCEPT_ROLES.has(concept?.decoder_role)) {
    errors.push(`${location}: decoder_role must be central or supporting`);
  }
  if (!nonEmptyString(concept?.name)) errors.push(`${location}: missing name`);
  if (!nonEmptyString(concept?.snippet)) errors.push(`${location}: missing snippet`);
  if (!nonEmptyString(concept?.definition)) {
    errors.push(`${location}: missing definition`);
  } else {
    validateNoTrappedMath(concept.definition, `${location}: definition`, errors);
  }
  if (!nonEmptyString(concept?.operation)) {
    errors.push(`${location}: missing operation`);
  } else {
    validateNoTrappedMath(concept.operation, `${location}: operation`, errors);
  }
  if (!Array.isArray(concept?.boundaries) || concept.boundaries.length === 0) {
    errors.push(`${location}: boundaries must be a non-empty array`);
  } else {
    for (const boundary of concept.boundaries) {
      const neighbor = boundary?.neighbor ?? "<unnamed>";
      if (!nonEmptyString(boundary?.neighbor)) {
        errors.push(`${location}: boundary is missing neighbor`);
      }
      if (!nonEmptyString(boundary?.positive_distinction)) {
        errors.push(`${location}: boundary "${neighbor}" is missing positive_distinction`);
      }
      if (!nonEmptyString(boundary?.negative_distinction)) {
        errors.push(`${location}: boundary "${neighbor}" is missing negative_distinction`);
      }
      if (
        nonEmptyString(boundary?.positive_distinction) &&
        boundary.positive_distinction.trim() === boundary?.negative_distinction?.trim()
      ) {
        errors.push(`${location}: boundary "${neighbor}" needs distinct positive and negative explanations`);
      }
    }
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
      if (example?.quote === undefined || example?.quote === null) {
        errors.push(`${exampleLocation}: quote must be present`);
      }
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
  if (!nonEmptyString(concept?.book_role)) {
    errors.push(`${location}: missing book_role`);
  } else if (countLinks(concept.book_role) < 1) {
    errors.push(`${location}: book_role must link the concept to a substantive note`);
  }
  if (concept?.failure_modes !== undefined) {
    validateMeaningfulArray(
      concept.failure_modes,
      "failure_modes",
      location,
      errors,
    );
  }
  if (!Array.isArray(concept?.source_chapters) || concept.source_chapters.length === 0) {
    errors.push(`${location}: source_chapters must be a non-empty array`);
  }
  validateImages(concept?.images, "concept", concept?.name, context);
}

function validateThread(thread, context) {
  const { errors } = context;
  const location = `thread "${thread?.name ?? "<unnamed>"}"`;
  validateStableId(thread?.claim_id, "claim_id", location, errors, CLAIM_ID_RE);
  if (!THREAD_ROLES.has(thread?.decoder_role)) {
    errors.push(`${location}: decoder_role must be root, major, supporting, or leaf`);
  }
  if (!nonEmptyString(thread?.name)) errors.push(`${location}: missing name`);
  if (!nonEmptyString(thread?.snippet)) errors.push(`${location}: missing snippet`);
  if (!nonEmptyString(thread?.question)) errors.push(`${location}: missing question`);
  if (!nonEmptyString(thread?.claim)) {
    errors.push(`${location}: missing claim`);
  } else {
    validateNoTrappedMath(thread.claim, `${location}: claim`, errors);
  }
  // Strand vocabulary is book-scoped policy, never a shared universal enum.
  // The shared contract validates shape; values are constrained only when the
  // caller supplies the book's declared strand policy.
  if (thread?.strands !== undefined) {
    if (
      !Array.isArray(thread.strands) ||
      thread.strands.length === 0 ||
      new Set(thread.strands).size !== thread.strands.length ||
      thread.strands.some((strand) => typeof strand !== "string" || strand.length === 0)
    ) {
      errors.push(
        `${location}: thread strands must be a non-empty unique array of strand names`,
      );
    } else if (
      context.strandPolicy !== undefined &&
      thread.strands.some((strand) => !context.strandPolicy.includes(strand))
    ) {
      errors.push(
        `${location}: thread strands must belong to the book's declared strand policy`,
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
      if (!REASONING_KINDS.has(point?.kind)) {
        errors.push(`${pointLocation}: invalid or missing reasoning kind`);
      }
      if (!nonEmptyString(point?.label)) errors.push(`${pointLocation}: missing label`);
      if (!Array.isArray(point?.concept_links)) {
        errors.push(`${pointLocation}: concept_links must be an array`);
      }
      if (!nonEmptyString(point?.text)) {
        errors.push(`${pointLocation}: missing text`);
      } else if (countLinks(point.text) < 1) {
        errors.push(`${pointLocation}: text has no inline links`);
      }
      if (nonEmptyString(point?.text)) {
        validateNoTrappedMath(point.text, `${pointLocation}: text`, errors);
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
  if (!Array.isArray(thread?.concrete_anchors) || thread.concrete_anchors.length === 0) {
    errors.push(`${location}: concrete_anchors must be a non-empty array`);
  } else {
    for (const anchor of thread.concrete_anchors) {
      const anchorLocation = evidenceLocation(
        "thread",
        thread.name,
        anchor?.label ?? "<unnamed anchor>",
      );
      if (!nonEmptyString(anchor?.label)) errors.push(`${anchorLocation}: missing label`);
      if (!nonEmptyString(anchor?.explanation)) {
        errors.push(`${anchorLocation}: missing anchor explanation`);
      } else {
        validateNoTrappedMath(
          anchor.explanation,
          `${anchorLocation}: explanation`,
          errors,
        );
      }
      if (anchor?.quote === undefined || anchor?.quote === null) {
        errors.push(`${anchorLocation}: quote must be present`);
      }
      if (!ATTRIBUTION_RE.test(anchor?.chapter_ref ?? "")) {
        errors.push(`${anchorLocation}: chapter_ref must include ", on description"`);
      }
      validateEvidence({
        evidence: anchor?.source,
        renderedQuote: anchor?.quote,
        location: anchorLocation,
        ...context,
      });
    }
  }
  if (!nonEmptyString(thread?.qualification)) {
    errors.push(`${location}: missing qualification`);
  }
  if (!nonEmptyString(thread?.consequence)) {
    errors.push(`${location}: missing consequence`);
  }
  if (!Array.isArray(thread?.link_roles) || thread.link_roles.length === 0) {
    errors.push(`${location}: link_roles must be a non-empty array`);
  } else {
    for (const link of thread.link_roles) {
      const target = link?.target ?? "<unnamed>";
      if (!nonEmptyString(link?.target)) errors.push(`${location}: link_roles target is missing`);
      if (!LINK_ROLES.has(link?.role)) {
        errors.push(`${location}: link_roles target "${target}" has invalid role`);
      }
      if (!nonEmptyString(link?.explanation)) {
        errors.push(`${location}: link_roles target "${target}" is missing explanation`);
      }
    }
  }
  if (!Array.isArray(thread?.source_chapters) || thread.source_chapters.length === 0) {
    errors.push(`${location}: source_chapters must be a non-empty array`);
  }
  validateImages(thread?.images, "thread", thread?.name, context);
}

function consistentField(records, field, location, errors) {
  const values = [...new Set(records.map((record) => record?.[field] ?? null))];
  if (values.length > 1) {
    errors.push(`${location}: ${field} must be consistent across section records`);
  }
  return values[0];
}

function recordsById(records, field, label, errors) {
  const grouped = new Map();
  for (const record of records) {
    const id = record?.[field];
    if (!CLAIM_ID_RE.test(String(id ?? ""))) continue;
    const current = grouped.get(id) ?? [];
    current.push(record);
    grouped.set(id, current);
  }
  for (const [id, matches] of grouped) {
    consistentField(matches, "name", `${label} "${id}"`, errors);
    consistentField(matches, "decoder_role", `${label} "${id}"`, errors);
  }
  return grouped;
}

function validateDecoderCollections(concepts, threads, errors) {
  const conceptsById = recordsById(concepts, "concept_id", "concept", errors);
  for (const [id, records] of conceptsById) {
    const role = records[0].decoder_role;
    const exampleCount = records.reduce(
      (count, record) => count + (record.key_examples?.length ?? 0),
      0,
    );
    const minimum = role === "central" ? 2 : 1;
    if (exampleCount < minimum) {
      errors.push(`concept "${id}" with ${role} decoder_role needs at least ${minimum} source-backed examples`);
    }
  }

  const threadsById = recordsById(threads, "claim_id", "thread", errors);
  const canonicalThreads = [];
  for (const [id, records] of threadsById) {
    const location = `thread "${id}"`;
    const role = records[0].decoder_role;
    const parent = consistentField(records, "parent", location, errors);
    const moves = records.reduce(
      (count, record) => count + (record.points?.length ?? 0),
      0,
    );
    const anchors = records.reduce(
      (count, record) => count + (record.concrete_anchors?.length ?? 0),
      0,
    );
    const expected = THREAD_DEPTH[role];
    if (expected && moves < expected.moves) {
      errors.push(`${location} with ${role} decoder_role needs at least ${expected.moves} reasoning moves`);
    }
    if (expected && anchors < expected.anchors) {
      errors.push(`${location} with ${role} decoder_role needs at least ${expected.anchors} concrete anchors`);
    }
    canonicalThreads.push({ id, name: records[0].name, parent, role });
  }

  const threadByName = new Map(canonicalThreads.map((thread) => [thread.name, thread]));
  const childCounts = new Map();
  for (const thread of canonicalThreads) {
    if (thread.parent) {
      childCounts.set(thread.parent, (childCounts.get(thread.parent) ?? 0) + 1);
    }
  }
  for (const thread of canonicalThreads) {
    if (!thread.parent && thread.role !== "root") {
      errors.push(`root thread "${thread.name}" must use decoder_role root`);
    }
    if (thread.role === "root" && thread.parent) {
      errors.push(`thread "${thread.name}" uses decoder_role root but has parent "${thread.parent}"`);
    }
    if (thread.role !== "root" && !thread.parent) continue;
    if (thread.role === "major") {
      const parent = threadByName.get(thread.parent);
      if (!parent || parent.role !== "root") {
        errors.push(`major thread "${thread.name}" must have a root decoder parent`);
      }
    }
    if (["supporting", "leaf"].includes(thread.role) && !thread.parent) {
      errors.push(`${thread.role} thread "${thread.name}" requires a parent`);
    }
    if (thread.role === "leaf" && (childCounts.get(thread.name) ?? 0) > 0) {
      errors.push(`leaf thread "${thread.name}" cannot have child threads`);
    }
  }
}

export function validateSections({
  manifestPath,
  sectionDirectory,
  imageManifestPath,
  language,
  strandPolicy,
  sourceRoot,
}) {
  const errors = [];
  const manifest = loadJson(manifestPath, errors);
  if (!manifest) return { files: [], errors };
  const effectiveSourceRoot = sourceRoot ?? manifest.source_root;
  if (!nonEmptyString(effectiveSourceRoot)) {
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

  const concepts = [];
  const threads = [];

  for (const file of files) {
    const filePath = join(sectionDirectory, file);
    const section = loadJson(filePath, errors);
    if (!section) continue;
    const isSectionRecord =
      typeof section === "object" &&
      !Array.isArray(section) &&
      ("concepts" in section || "threads" in section);
    if (isSectionRecord) {
      // The closed section contract executes for every file that claims to be
      // a section record. Neighbors that carry neither collection (chapter
      // descriptors, legacy array exports) are invisible to section
      // validation and are classified by the migration importer instead.
      for (const problem of validateSchema(section, SECTION_SCHEMA)) {
        errors.push(`${file}: schema: ${problem}`);
      }
    }
    const context = {
      errors,
      manifestFiles,
      sourceRoot: effectiveSourceRoot,
      imageManifestFiles,
      language,
      strandPolicy,
    };
    for (const concept of section.concepts ?? []) {
      concepts.push(concept);
      validateConcept(concept, context);
    }
    for (const thread of section.threads ?? []) {
      threads.push(thread);
      validateThread(thread, context);
    }
  }
  validateDecoderCollections(concepts, threads, errors);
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
