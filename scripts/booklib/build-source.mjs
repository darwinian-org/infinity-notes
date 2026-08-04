// Build deterministic private Markdown source units from an explicit chapter specification.
// Usage: node build-source.mjs <bookDir>
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateManifest } from "../book-rewrite/source-manifest.mjs";

const AUTHORIZATION_SCOPES = [
  "private_processing",
  "quotation_publication",
  "source_visual_publication",
  "derived_diagram_publication",
];

const AUTHORIZATION_STATUSES = new Set([
  "pending",
  "approved",
  "denied",
  "expired",
]);

const ADMISSIBLE_EVIDENCE_BASES = new Set([
  "documented_lawful_copy_user_or_organization_attestation",
  "publisher_or_rightsholder_permission_or_license",
  "documented_public_domain_or_open_license_basis",
  "recorded_counsel_legal_or_fair_use_review",
]);

const EXPIRY_OR_REVIEW_FIELDS = [
  "expires_at",
  "expires_on",
  "expiry_at",
  "expiry_date",
  "review_at",
  "review_by",
  "review_date",
];

const GOVERNANCE_FIELDS = [
  "handling",
  "constraints",
  "intended_transformations",
  "intended_publication",
];

const PUBLICATION_BINDINGS = {
  quotations: "quotation_publication",
  source_visuals: "source_visual_publication",
  derived_diagrams: "derived_diagram_publication",
};

const SHA256_PATTERN = /^[a-f0-9]{64}$/u;

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function hasOwn(value, field) {
  return Object.prototype.hasOwnProperty.call(value, field);
}

function authorizationError(scope, field, detail) {
  throw new Error(`${scope} authorization ${field} ${detail}`);
}

function nonBlankString(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function meaningfulString(value) {
  return nonBlankString(value) &&
    !/^(?:unknown|pending|tbd|todo|invented|placeholder|none|n\/?a|not applicable|request(?:ed)?_to_process|file[_ ]possession)$/iu.test(
      value.trim(),
    );
}

function record(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireMeaningfulConstraints(value, field) {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every(meaningfulString)
  ) {
    throw new Error(`${field} must be a non-empty list of meaningful constraints`);
  }
}

function validateGovernance(skeleton) {
  for (const field of GOVERNANCE_FIELDS) {
    if (!(field in skeleton) || skeleton[field] === null) {
      throw new Error(`pre-extraction manifest is missing ${field}`);
    }
  }

  if (!record(skeleton.handling)) {
    throw new Error("handling must be an object");
  }
  for (const field of ["text_quotations", "source_visuals"]) {
    if (!record(skeleton.handling[field])) {
      throw new Error(`handling.${field} must be an object`);
    }
    requireMeaningfulConstraints(
      skeleton.handling[field].constraints,
      `handling.${field}.constraints`,
    );
  }

  if (!record(skeleton.constraints)) {
    throw new Error("constraints must be an object");
  }
  if (!meaningfulString(skeleton.constraints.storage)) {
    throw new Error("constraints.storage must be a meaningful non-placeholder string");
  }
  if (typeof skeleton.constraints.redistribution !== "boolean") {
    throw new Error("constraints.redistribution must be an explicit boolean");
  }

  if (
    !Array.isArray(skeleton.intended_transformations) ||
    skeleton.intended_transformations.length === 0 ||
    !skeleton.intended_transformations.every(meaningfulString)
  ) {
    throw new Error(
      "intended_transformations must be a non-empty list of meaningful transformations",
    );
  }

  if (!record(skeleton.intended_publication)) {
    throw new Error("intended_publication must be an object");
  }
  for (const [field, scope] of Object.entries(PUBLICATION_BINDINGS)) {
    const entry = skeleton.intended_publication[field];
    if (!record(entry)) {
      throw new Error(`intended_publication.${field} must be an object`);
    }
    if (entry.authorization_scope !== scope) {
      throw new Error(
        `intended_publication.${field}.authorization_scope must be ${scope}`,
      );
    }
    if (entry.status !== skeleton.authorization_scopes[scope].status) {
      throw new Error(
        `intended_publication.${field}.status must match ${scope} authorization status`,
      );
    }
  }

  if (skeleton.normalization_target !== "book-build/source-private") {
    throw new Error(
      "normalization_target must be the safe explicit path book-build/source-private",
    );
  }
}

function validateCandidate(candidate, field = "candidate") {
  if (!record(candidate)) throw new Error(`${field} must be an object`);
  if (!meaningfulString(candidate.identity)) {
    throw new Error(`${field}.identity must be a meaningful non-placeholder string`);
  }
  if (!nonBlankString(candidate.path) || !isAbsolute(candidate.path)) {
    throw new Error(`${field}.path must be an absolute path`);
  }
  if (!Number.isSafeInteger(candidate.bytes) || candidate.bytes < 0) {
    throw new Error(`${field}.bytes must be a non-negative safe integer`);
  }
  if (!nonBlankString(candidate.sha256) || !SHA256_PATTERN.test(candidate.sha256)) {
    throw new Error(`${field}.sha256 must be a lowercase SHA-256 digest`);
  }
}

function validateNormalizedSource(binding, field = "normalized_source") {
  if (!record(binding)) throw new Error(`${field} must be an object`);
  if (!nonBlankString(binding.root) || !isAbsolute(binding.root)) {
    throw new Error(`${field}.root must be an absolute path`);
  }
  if (!meaningfulString(binding.candidate_identity)) {
    throw new Error(`${field}.candidate_identity must be meaningful`);
  }
  if (!SHA256_PATTERN.test(binding.candidate_sha256 ?? "")) {
    throw new Error(`${field}.candidate_sha256 must be a lowercase SHA-256 digest`);
  }
  if (!SHA256_PATTERN.test(binding.corpus_sha256 ?? "")) {
    throw new Error(`${field}.corpus_sha256 must be a lowercase SHA-256 digest`);
  }
  if (!Number.isSafeInteger(binding.file_count) || binding.file_count < 1) {
    throw new Error(`${field}.file_count must be a positive safe integer`);
  }
}

function validateSourceIdentity({ skeleton, spec, meta, chapters }) {
  validateCandidate(skeleton.candidate);
  validateNormalizedSource(skeleton.normalized_source);
  if (!meaningfulString(skeleton.presentation_id)) {
    throw new Error("presentation_id must be a meaningful non-placeholder string");
  }
  if (skeleton.presentation_id !== meta.id) {
    throw new Error("presentation_id does not match meta.id");
  }
  if (skeleton.presentation_id !== spec.presentation_id) {
    throw new Error("presentation_id does not match chapters.json presentation_id");
  }

  validateCandidate(spec.candidate, "chapters.json candidate");
  for (const field of ["identity", "path", "bytes", "sha256"]) {
    if (skeleton.candidate[field] !== spec.candidate[field]) {
      throw new Error(
        `candidate.${field} in chapters.json does not match reviewed manifest candidate.${field}`,
      );
    }
  }
  validateNormalizedSource(spec.normalized_source, "chapters.json normalized_source");
  for (const field of [
    "root",
    "candidate_identity",
    "candidate_sha256",
    "corpus_sha256",
    "file_count",
  ]) {
    if (skeleton.normalized_source[field] !== spec.normalized_source[field]) {
      throw new Error(
        `normalized_source.${field} in chapters.json does not match reviewed manifest normalized_source.${field}`,
      );
    }
  }
  if (spec.source_root !== skeleton.normalized_source.root) {
    throw new Error("chapters.json source_root must match normalized_source.root");
  }
  if (spec.normalization_target !== skeleton.normalization_target) {
    throw new Error(
      "chapters.json normalization_target must match reviewed manifest normalization_target",
    );
  }
  if (
    skeleton.normalized_source.candidate_identity !== skeleton.candidate.identity ||
    skeleton.normalized_source.candidate_sha256 !== skeleton.candidate.sha256
  ) {
    throw new Error(
      "normalized_source candidate_identity and candidate_sha256 must bind the reviewed candidate",
    );
  }
  if (skeleton.normalized_source.file_count !== chapters.length) {
    throw new Error("normalized_source.file_count must match chapters.json chapters");
  }
  for (const chapter of chapters) {
    if (!Number.isSafeInteger(chapter.bytes) || chapter.bytes < 0) {
      throw new Error(`${chapter.file} bytes must be a non-negative safe integer`);
    }
    if (!SHA256_PATTERN.test(chapter.sha256 ?? "")) {
      throw new Error(`${chapter.file} sha256 must be a lowercase SHA-256 digest`);
    }
  }
}

function canonicalDirectory(path, label) {
  if (!isAbsolute(path)) throw new Error(`${label} must be an absolute path`);
  const lexical = resolve(path);
  const canonical = realpathSync(path);
  if (lexical !== canonical) {
    throw new Error(`${label} must be canonical and contain no symlink components`);
  }
  if (!lstatSync(path).isDirectory()) throw new Error(`${label} must be a directory`);
  return canonical;
}

function canonicalFile(path, label) {
  if (!isAbsolute(path)) throw new Error(`${label} must be an absolute path`);
  const lexical = resolve(path);
  const canonical = realpathSync(path);
  if (lexical !== canonical) {
    throw new Error(`${label} must be canonical and contain no symlink components`);
  }
  if (!lstatSync(path).isFile()) throw new Error(`${label} must be a regular file`);
  return canonical;
}

function containedSourceFile(sourceRoot, sourcePath) {
  const lexical = resolve(sourceRoot, sourcePath);
  const fromRoot = relative(sourceRoot, lexical);
  if (!fromRoot || fromRoot.startsWith("..") || isAbsolute(fromRoot)) {
    throw new Error(`${sourcePath} must be contained in normalized source root`);
  }
  const canonical = realpathSync(lexical);
  if (canonical !== lexical) {
    throw new Error(`${sourcePath} must be canonical and contain no symlink components`);
  }
  if (!lstatSync(lexical).isFile()) {
    throw new Error(`${sourcePath} must be a regular source file`);
  }
  const canonicalRelative = relative(sourceRoot, canonical);
  if (canonicalRelative.startsWith("..") || isAbsolute(canonicalRelative)) {
    throw new Error(`${sourcePath} must be contained in normalized source root`);
  }
  return canonical;
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function verifyBytes(bytes, expected, label) {
  if (bytes.byteLength !== expected.bytes) {
    throw new Error(`${label} bytes mismatch`);
  }
  if (digest(bytes) !== expected.sha256) {
    throw new Error(`${label} sha256 mismatch`);
  }
}

function normalizedCorpusSha256(files) {
  const hash = createHash("sha256");
  for (const file of [...files].sort((left, right) =>
    left.path.localeCompare(right.path, "en")
  )) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function validateAuthorizationRecord(scope, record) {
  const approved = record.status === "approved";
  if (!hasOwn(record, "status") || !AUTHORIZATION_STATUSES.has(record.status)) {
    authorizationError(scope, "status", "must be pending, approved, denied, or expired");
  }

  if (!hasOwn(record, "evidence_basis")) {
    authorizationError(scope, "evidence_basis", "is required (explicit null is allowed while pending)");
  }
  if (
    record.evidence_basis !== null &&
    !ADMISSIBLE_EVIDENCE_BASES.has(record.evidence_basis)
  ) {
    authorizationError(scope, "evidence_basis", "is not an admissible evidence basis");
  }
  if (approved && record.evidence_basis === null) {
    authorizationError(scope, "evidence_basis", "must be non-null when approved");
  }

  if (!hasOwn(record, "evidence_reference")) {
    authorizationError(scope, "evidence_reference", "is required (explicit null is allowed while pending)");
  }
  if (
    record.evidence_reference !== null &&
    !meaningfulString(record.evidence_reference)
  ) {
    authorizationError(scope, "evidence_reference", "must be a meaningful non-placeholder string or null");
  }
  if (approved && record.evidence_reference === null) {
    authorizationError(scope, "evidence_reference", "must be non-null when approved");
  }

  const actorField = hasOwn(record, "reviewer")
    ? "reviewer"
    : hasOwn(record, "authorizer")
      ? "authorizer"
      : null;
  if (!actorField) {
    authorizationError(scope, "reviewer_or_authorizer", "is required (explicit null is allowed while pending)");
  }
  const actor = actorField ? record[actorField] : null;
  if (actor !== null && (typeof actor !== "object" || Array.isArray(actor))) {
    authorizationError(scope, actorField, "must be an identity/role object or null");
  }
  if (actor !== null) {
    if (!hasOwn(actor, "identity")) {
      authorizationError(scope, `${actorField}_identity`, "is required");
    }
    if (actor.identity !== null && !meaningfulString(actor.identity)) {
      authorizationError(scope, `${actorField}_identity`, "must be a meaningful non-placeholder string or null");
    }
    if (!hasOwn(actor, "role")) {
      authorizationError(scope, `${actorField}_role`, "is required");
    }
    if (actor.role !== null && !meaningfulString(actor.role)) {
      authorizationError(scope, `${actorField}_role`, "must be a meaningful non-placeholder string or null");
    }
    if (approved && actor.identity === null) {
      authorizationError(scope, `${actorField}_identity`, "must be non-null when approved");
    }
    if (approved && actor.role === null) {
      authorizationError(scope, `${actorField}_role`, "must be non-null when approved");
    }
  } else if (approved) {
    authorizationError(scope, actorField, "must be non-null when approved");
  }

  if (!hasOwn(record, "confirmed_at")) {
    authorizationError(scope, "confirmed_at", "is required (explicit null is allowed while pending)");
  }
  if (
    record.confirmed_at !== null &&
    (!nonBlankString(record.confirmed_at) || Number.isNaN(Date.parse(record.confirmed_at)))
  ) {
    authorizationError(scope, "confirmed_at", "must be a valid timestamp or null");
  }
  if (approved && record.confirmed_at === null) {
    authorizationError(scope, "confirmed_at", "must be non-null when approved");
  }
  if (record.confirmed_at !== null && Date.parse(record.confirmed_at) > Date.now()) {
    authorizationError(scope, "confirmed_at", "cannot be in the future");
  }

  if (!hasOwn(record, "permitted_scope")) {
    authorizationError(scope, "permitted_scope", "is required (explicit null is allowed while pending)");
  }
  const permittedScopes = Array.isArray(record.permitted_scope)
    ? record.permitted_scope
    : record.permitted_scope === null
      ? null
      : [record.permitted_scope];
  if (
    permittedScopes !== null &&
    (permittedScopes.length !== 1 || permittedScopes[0] !== scope)
  ) {
    authorizationError(scope, "permitted_scope", `must contain only ${scope}`);
  }
  if (approved && permittedScopes === null) {
    authorizationError(scope, "permitted_scope", "must be non-null when approved");
  }

  if (!hasOwn(record, "constraints")) {
    authorizationError(scope, "constraints", "is required (explicit null is allowed while pending)");
  }
  if (
    record.constraints !== null &&
    !(
      meaningfulString(record.constraints) ||
      (Array.isArray(record.constraints) &&
        record.constraints.length > 0 &&
        record.constraints.every(meaningfulString))
    )
  ) {
    authorizationError(scope, "constraints", "must contain one or more non-blank constraints or null");
  }
  if (approved && record.constraints === null) {
    authorizationError(scope, "constraints", "must be non-null when approved");
  }

  const boundaryFields = EXPIRY_OR_REVIEW_FIELDS.filter((field) => hasOwn(record, field));
  if (boundaryFields.length === 0) {
    authorizationError(scope, "expiry_or_review_date", "is required (explicit null is allowed while pending)");
  }
  let nonNullBoundaryCount = 0;
  for (const field of boundaryFields) {
    const value = record[field];
    if (value === null) continue;
    nonNullBoundaryCount += 1;
    if (!nonBlankString(value) || Number.isNaN(Date.parse(value))) {
      authorizationError(scope, "expiry_or_review_date", `${field} must be a valid timestamp or null`);
    }
    if (approved && Date.parse(value) <= Date.now()) {
      authorizationError(scope, "expiry_or_review_date", `${field} is expired`);
    }
  }
  if (approved && nonNullBoundaryCount === 0) {
    authorizationError(scope, "expiry_or_review_date", "must be non-null when approved");
  }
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
    validateAuthorizationRecord(scope, record);
  }
  validateGovernance(skeleton);
  const privateProcessing = skeleton.authorization_scopes.private_processing;
  if (privateProcessing.status !== "approved") {
    throw new Error(
      `private_processing authorization is ${String(privateProcessing.status ?? "missing")}; approved is required before source access`,
    );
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
  if (!spec.frozen_at || Number.isNaN(Date.parse(spec.frozen_at))) {
    throw new Error("chapters.json requires deterministic frozen_at");
  }
  if (!Array.isArray(spec.chapters) || spec.chapters.length === 0) {
    throw new Error("chapters.json requires at least one chapter");
  }
  const chapters = spec.chapters.map(chapterRecord);
  const seenIndexes = new Set();
  const seenSourcePaths = new Set();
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
    if (seenSourcePaths.has(chapter.file)) {
      throw new Error(`duplicate chapter source path "${chapter.file}"`);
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
    seenSourcePaths.add(chapter.file);
    seenSlugs.add(chapter.slug);
    seenPortableSlugs.set(portableSlug, chapter.slug);
  }

  const skeleton = approvedManifestSkeleton(manifestPath);
  const meta = readJson(join(bookDirectory, "meta.json"));
  validateSourceIdentity({ skeleton, spec, meta, chapters });
  const sourceInput = canonicalDirectory(configuredSourceRoot, "source root");
  const candidatePath = canonicalFile(skeleton.candidate.path, "candidate path");
  const candidateBytes = readFileSync(candidatePath);
  verifyBytes(candidateBytes, skeleton.candidate, "candidate");

  const normalizedFiles = chapters.map((chapter) => {
    const path = containedSourceFile(sourceInput, chapter.file);
    const bytes = readFileSync(path);
    verifyBytes(bytes, chapter, chapter.file);
    return { chapter, path: chapter.file, bytes };
  });
  const normalizedCorpus = normalizedCorpusSha256(normalizedFiles);
  if (normalizedCorpus !== skeleton.normalized_source.corpus_sha256) {
    throw new Error("normalized source corpus_sha256 mismatch");
  }

  const sourceOutput = join(buildDirectory, "source-private");
  const staging = mkdtempSync(join(buildDirectory, ".source-private-stage-"));
  const transaction = mkdtempSync(join(buildDirectory, ".source-commit-"));
  const backup = join(transaction, "source-private-backup");
  const stagedManifest = join(transaction, "source-manifest.json");
  let preserveTransaction = false;
  try {
    for (const sourceFile of normalizedFiles) {
      const { chapter } = sourceFile;
      const body = sourceFile.bytes.toString("utf8").trim();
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
