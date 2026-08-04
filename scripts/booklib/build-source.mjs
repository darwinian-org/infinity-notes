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
    (permittedScopes.length === 0 ||
      permittedScopes.some((value) => !nonBlankString(value)) ||
      !permittedScopes.includes(scope))
  ) {
    authorizationError(scope, "permitted_scope", `must explicitly include ${scope}`);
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
