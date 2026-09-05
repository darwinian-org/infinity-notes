// Build deterministic private Markdown source units from an explicit chapter specification.
// Usage: node build-source.mjs <bookDir>
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { generateManifest } from "../book-rewrite/source-manifest.mjs";
import { normalizedCorpusSha256 } from "./source-fingerprint.mjs";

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

function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (!record(value)) return value;
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])]),
  );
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

function aggregateAuthorizationStatus(candidates, scope) {
  const statuses = candidates.map(
    (candidate) => candidate.authorization_scopes[scope].status,
  );
  if (statuses.every((status) => status === "approved")) return "approved";
  if (statuses.includes("denied")) return "denied";
  if (statuses.includes("expired")) return "expired";
  return "pending";
}

function validateGovernance(skeleton, candidates) {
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
    const aggregate = aggregateAuthorizationStatus(candidates, scope);
    // The intent is frozen with the manifest; the candidate scopes are the living
    // authority. An intent still marked pending under a scope approved after the
    // freeze is stale, not wrong. An intent claiming approval the scope lacks is a
    // publication claim without authority and is always refused.
    if (entry.status === "approved" && aggregate !== "approved") {
      throw new Error(
        `intended_publication.${field}.status must not claim approved while aggregate ${scope} authorization status is ${aggregate}`,
      );
    }
    if (entry.status !== aggregate && !(entry.status === "pending" && aggregate === "approved")) {
      throw new Error(
        `intended_publication.${field}.status must match aggregate ${scope} authorization status`,
      );
    }
  }

  if (skeleton.normalization_target !== "book-build/source-private") {
    throw new Error(
      "normalization_target must be the safe explicit path book-build/source-private",
    );
  }
}

function validateEdition(edition, field) {
  if (!record(edition)) throw new Error(`${field} must be an object`);
  for (const name of ["title", "publisher", "language"]) {
    if (!meaningfulString(edition[name])) {
      throw new Error(`${field}.${name} must be meaningful`);
    }
  }
  if (!Number.isSafeInteger(edition.year) || edition.year < 1) {
    throw new Error(`${field}.year must be a positive integer`);
  }
}

const CANDIDATE_FINGERPRINT_FIELDS = [
  "id",
  "order",
  "volume",
  "path",
  "bytes",
  "sha256",
];

function validateCandidate(candidate, index, field = `candidates[${index}]`) {
  if (!record(candidate)) throw new Error(`${field} must be an object`);
  if (!meaningfulString(candidate.id)) {
    throw new Error(`${field}.id must be a meaningful stable ID`);
  }
  if (candidate.order !== index + 1) {
    throw new Error(`candidate order mismatch for ${candidate.id}: expected ${index + 1}`);
  }
  if (!meaningfulString(candidate.volume)) {
    throw new Error(`${field}.volume must be meaningful`);
  }
  validateEdition(candidate.edition, `${field}.edition`);
  if (!nonBlankString(candidate.path) || !isAbsolute(candidate.path)) {
    throw new Error(`${field}.path must be an absolute path`);
  }
  if (candidate.path !== resolve(candidate.path)) {
    throw new Error(`${field}.path must be a canonical absolute lexical path`);
  }
  if (!Number.isSafeInteger(candidate.bytes) || candidate.bytes < 0) {
    throw new Error(`${field}.bytes must be a non-negative safe integer`);
  }
  if (!nonBlankString(candidate.sha256) || !SHA256_PATTERN.test(candidate.sha256)) {
    throw new Error(`${field}.sha256 must be a lowercase SHA-256 digest`);
  }
}

function sameEdition(left, right) {
  return ["title", "publisher", "year", "language"]
    .every((field) => left?.[field] === right?.[field]);
}

function assertCandidateFingerprint(expected, actual, label) {
  for (const field of CANDIDATE_FINGERPRINT_FIELDS) {
    if (expected[field] !== actual?.[field]) {
      throw new Error(`${label} candidate ${field} mismatch for ${expected.id}`);
    }
  }
  if (!sameEdition(expected.edition, actual?.edition)) {
    throw new Error(`${label} candidate edition mismatch for ${expected.id}`);
  }
}

function validateExtractionEvidence(extraction, field) {
  if (!record(extraction)) throw new Error(`${field} must be an object`);
  if (extraction.status !== "validated") {
    throw new Error(`${field}.status must be validated`);
  }
  if (
    !record(extraction.tool) ||
    !meaningfulString(extraction.tool.name) ||
    !meaningfulString(extraction.tool.version)
  ) {
    throw new Error(`${field}.tool must identify the extraction name and version`);
  }
  requireMeaningfulConstraints(extraction.rules, `${field}.rules`);
  const validation = extraction.validation;
  if (!record(validation)) throw new Error(`${field}.validation must be an object`);
  if (validation.outcome !== "passed" || validation.archive_test !== "passed") {
    throw new Error(`${field}.validation outcome and archive_test must be passed`);
  }
  if (!meaningfulString(validation.evidence_reference)) {
    throw new Error(`${field}.validation.evidence_reference must be meaningful`);
  }
  if (
    !record(validation.reviewer) ||
    !meaningfulString(validation.reviewer.identity) ||
    !meaningfulString(validation.reviewer.role)
  ) {
    throw new Error(`${field}.validation.reviewer must identify a reviewer and role`);
  }
  if (
    !nonBlankString(validation.validated_at) ||
    Number.isNaN(Date.parse(validation.validated_at)) ||
    Date.parse(validation.validated_at) > Date.now()
  ) {
    throw new Error(`${field}.validation.validated_at must be a valid non-future timestamp`);
  }
}

function validateNormalizedSource(binding, candidates, field = "normalized_source") {
  if (!record(binding)) throw new Error(`${field} must be an object`);
  if (!nonBlankString(binding.root) || !isAbsolute(binding.root)) {
    throw new Error(`${field}.root must be an absolute path`);
  }
  if (!SHA256_PATTERN.test(binding.corpus_sha256 ?? "")) {
    throw new Error(`${field}.corpus_sha256 must be a lowercase SHA-256 digest`);
  }
  if (!Number.isSafeInteger(binding.file_count) || binding.file_count < 1) {
    throw new Error(`${field}.file_count must be a positive safe integer`);
  }
  if (!Array.isArray(binding.candidates) || binding.candidates.length !== candidates.length) {
    throw new Error(`${field}.candidates must bind every ordered candidate`);
  }
  candidates.forEach((candidate, index) => {
    assertCandidateFingerprint(
      candidate,
      binding.candidates[index],
      `${field}.candidates[${index}]`,
    );
  });
  if (!Array.isArray(binding.units) || binding.units.length !== binding.file_count) {
    throw new Error(`${field}.units must match file_count`);
  }

  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const seenUnitIds = new Set();
  const seenPaths = new Set();
  const usedCandidates = new Set();
  for (let index = 0; index < binding.units.length; index += 1) {
    const unit = binding.units[index];
    const unitField = `${field}.units[${index}]`;
    if (!record(unit)) throw new Error(`${unitField} must be an object`);
    if (!meaningfulString(unit.source_unit_id)) {
      throw new Error(`${unitField}.source_unit_id must be meaningful`);
    }
    if (seenUnitIds.has(unit.source_unit_id)) {
      throw new Error(`duplicate source_unit_id ${unit.source_unit_id}`);
    }
    if (unit.order !== index + 1) {
      throw new Error(`${unitField}.order must preserve normalized source order`);
    }
    assertSourcePath(unit.path);
    if (seenPaths.has(unit.path)) {
      throw new Error(`duplicate normalized source path "${unit.path}"`);
    }
    const candidate = candidateById.get(unit.candidate_id);
    if (!candidate) {
      throw new Error(`normalized unit references unknown candidate ${unit.candidate_id}`);
    }
    if (unit.volume !== candidate.volume) {
      throw new Error(`${unitField}.volume mismatch for candidate ${candidate.id}`);
    }
    if (!Number.isSafeInteger(unit.bytes) || unit.bytes < 0) {
      throw new Error(`${unitField}.bytes must be a non-negative safe integer`);
    }
    if (!SHA256_PATTERN.test(unit.sha256 ?? "")) {
      throw new Error(`${unitField}.sha256 must be a lowercase SHA-256 digest`);
    }
    if (!meaningfulString(unit.classification)) {
      throw new Error(`${unitField}.classification must be meaningful`);
    }
    seenUnitIds.add(unit.source_unit_id);
    seenPaths.add(unit.path);
    usedCandidates.add(candidate.id);
  }
  for (const candidate of candidates) {
    if (!usedCandidates.has(candidate.id)) {
      throw new Error(`candidate ${candidate.id} has no normalized unit`);
    }
  }
}

function validateCandidateBindings(candidates, bindings, field) {
  if (!Array.isArray(bindings) || bindings.length !== candidates.length) {
    throw new Error(`${field} must bind every ordered candidate`);
  }
  candidates.forEach((candidate, index) => {
    assertCandidateFingerprint(candidate, bindings[index], `${field}[${index}]`);
  });
}

const FINALIZED_OUTPUT_FIELDS = [
  "generated_at",
  "source_root",
  "include",
  "corpus_sha256",
  "file_count",
  "word_count",
  "files",
];

function validateFinalizedOutput(manifest) {
  if (
    !nonBlankString(manifest.generated_at) ||
    Number.isNaN(Date.parse(manifest.generated_at))
  ) {
    throw new Error("finalized source manifest requires a valid generated_at");
  }
  if (!nonBlankString(manifest.source_root) || !isAbsolute(manifest.source_root)) {
    throw new Error("finalized source manifest requires an absolute source_root");
  }
  if (manifest.include !== "*.md") {
    throw new Error("finalized source manifest include must be *.md");
  }
  if (!SHA256_PATTERN.test(manifest.corpus_sha256 ?? "")) {
    throw new Error("finalized source manifest requires corpus_sha256");
  }
  if (
    !Number.isSafeInteger(manifest.file_count) ||
    manifest.file_count < 1 ||
    manifest.file_count !== manifest.extraction.normalized_source.file_count
  ) {
    throw new Error("finalized source manifest file_count must match normalized units");
  }
  if (!Number.isSafeInteger(manifest.word_count) || manifest.word_count < 0) {
    throw new Error("finalized source manifest requires a non-negative word_count");
  }
  if (!Array.isArray(manifest.files) || manifest.files.length !== manifest.file_count) {
    throw new Error("finalized source manifest files must match file_count");
  }

  const unitById = new Map(
    manifest.extraction.normalized_source.units.map((unit) => [unit.source_unit_id, unit]),
  );
  const seenUnits = new Set();
  for (const file of manifest.files) {
    if (!record(file)) throw new Error("finalized source manifest files must be objects");
    assertSourcePath(file.path);
    if (!Number.isSafeInteger(file.bytes) || file.bytes < 0) {
      throw new Error(`${file.path} finalized bytes must be a non-negative safe integer`);
    }
    if (!Number.isSafeInteger(file.words) || file.words < 0) {
      throw new Error(`${file.path} finalized words must be a non-negative safe integer`);
    }
    if (!SHA256_PATTERN.test(file.sha256 ?? "")) {
      throw new Error(`${file.path} finalized sha256 must be a lowercase SHA-256 digest`);
    }
    const unit = unitById.get(file.source_unit_id);
    if (!unit || seenUnits.has(file.source_unit_id)) {
      throw new Error(`${file.path} finalized source_unit_id is missing, unknown, or duplicate`);
    }
    for (const field of ["candidate_id", "volume", "classification"]) {
      if (file[field] !== unit[field]) {
        throw new Error(`${file.path} finalized ${field} must match its normalized unit`);
      }
    }
    seenUnits.add(file.source_unit_id);
  }
}

// source_root names where the book lived when it was frozen. A book is the same
// book wherever it lives, so the rerun binds to the location relative to the book
// (always book-build/source-private) rather than to the absolute path; packets strip
// source_root for the same reason.
const RELOCATABLE_OUTPUT_FIELDS = new Set(["source_root"]);

function relocatableTail(path) {
  return String(path).split(sep).slice(-2).join("/");
}

function assertDeterministicFinalizedRerun(manifest, generated) {
  const bound = FINALIZED_OUTPUT_FIELDS.filter((field) => !RELOCATABLE_OUTPUT_FIELDS.has(field));
  const previous = Object.fromEntries(bound.map((field) => [field, manifest[field]]));
  const current = Object.fromEntries(bound.map((field) => [field, generated[field]]));
  if (
    JSON.stringify(canonicalJson(previous)) !==
      JSON.stringify(canonicalJson(current))
  ) {
    throw new Error(
      "finalized source manifest is not bound to this deterministic rerun output",
    );
  }
  if (relocatableTail(manifest.source_root) !== relocatableTail(generated.source_root)) {
    throw new Error(
      "finalized source manifest source_root must be the book's book-build/source-private wherever the book lives",
    );
  }
}

function validateSourceIdentity({ skeleton, spec, meta, chapters }) {
  const candidates = skeleton.candidates;
  const normalizedSource = skeleton.extraction.normalized_source;
  if (!meaningfulString(skeleton.presentation_id)) {
    throw new Error("presentation_id must be a meaningful non-placeholder string");
  }
  if (skeleton.presentation_id !== meta.id) {
    throw new Error("presentation_id does not match meta.id");
  }
  if (skeleton.presentation_id !== spec.presentation_id) {
    throw new Error("presentation_id does not match chapters.json presentation_id");
  }

  validateCandidateBindings(candidates, spec.candidates, "chapters.json candidates");
  validateExtractionEvidence(spec.extraction, "chapters.json extraction");
  validateNormalizedSource(
    spec.extraction.normalized_source,
    candidates,
    "chapters.json extraction.normalized_source",
  );
  if (
    JSON.stringify(canonicalJson(spec.extraction)) !==
      JSON.stringify(canonicalJson(skeleton.extraction))
  ) {
    throw new Error("chapters.json extraction does not match reviewed manifest extraction");
  }
  if (spec.source_root !== normalizedSource.root) {
    throw new Error("chapters.json source_root must match normalized_source.root");
  }
  if (spec.normalization_target !== skeleton.normalization_target) {
    throw new Error(
      "chapters.json normalization_target must match reviewed manifest normalization_target",
    );
  }
  if (normalizedSource.file_count !== chapters.length) {
    throw new Error("normalized_source.file_count must match chapters.json chapters");
  }
  const unitById = new Map(
    normalizedSource.units.map((unit) => [unit.source_unit_id, unit]),
  );
  const seenUnits = new Set();
  for (const chapter of chapters) {
    if (!meaningfulString(chapter.source_unit_id)) {
      throw new Error(`${chapter.file} source_unit_id is required`);
    }
    if (seenUnits.has(chapter.source_unit_id)) {
      throw new Error(`duplicate source_unit_id ${chapter.source_unit_id} in chapters.json`);
    }
    const unit = unitById.get(chapter.source_unit_id);
    if (!unit) {
      throw new Error(`chapters.json references unknown source_unit_id ${chapter.source_unit_id}`);
    }
    for (const [chapterField, unitField] of [
      ["file", "path"],
      ["candidate_id", "candidate_id"],
      ["volume", "volume"],
      ["bytes", "bytes"],
      ["sha256", "sha256"],
      ["classification", "classification"],
    ]) {
      if (chapter[chapterField] !== unit[unitField]) {
        throw new Error(
          `${chapter.file} ${chapterField} mismatch with normalized source unit ${unit.source_unit_id}`,
        );
      }
    }
    seenUnits.add(chapter.source_unit_id);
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

function canonicalCandidateFiles(candidates) {
  const seenRealPaths = new Map();
  const seenFileIdentities = new Map();
  return candidates.map((candidate) => {
    const path = canonicalFile(candidate.path, `${candidate.id} candidate path`);
    const previousRealPath = seenRealPaths.get(path);
    if (previousRealPath) {
      throw new Error(
        `duplicate candidate real path for ${previousRealPath} and ${candidate.id}`,
      );
    }
    seenRealPaths.set(path, candidate.id);

    const stats = lstatSync(path, { bigint: true });
    const fileIdentity = `${stats.dev}:${stats.ino}`;
    if (fileIdentity !== "0:0") {
      const previousIdentity = seenFileIdentities.get(fileIdentity);
      if (previousIdentity) {
        throw new Error(
          `duplicate candidate file identity (inode alias) for ${previousIdentity} and ${candidate.id}`,
        );
      }
      seenFileIdentities.set(fileIdentity, candidate.id);
    }
    return { candidate, path };
  });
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

function validateAuthorizationRecord(candidate, scope, authorization, usedIds) {
  const label = `${candidate.id} ${scope}`;
  if (!record(authorization)) {
    throw new Error(`authorization scope "${scope}" is missing for ${candidate.id}`);
  }
  if (!meaningfulString(authorization.authorization_id)) {
    authorizationError(label, "authorization_id", "must be a meaningful stable ID");
  }
  if (usedIds.has(authorization.authorization_id)) {
    authorizationError(label, "authorization_id", "is reused across candidates or scopes");
  }
  usedIds.add(authorization.authorization_id);
  if (authorization.candidate_id !== candidate.id) {
    authorizationError(label, "candidate_id", `must equal ${candidate.id}`);
  }
  if (authorization.candidate_path !== candidate.path) {
    authorizationError(label, "candidate_path", "must match the reviewed candidate path");
  }

  const approved = authorization.status === "approved";
  if (!hasOwn(authorization, "status") || !AUTHORIZATION_STATUSES.has(authorization.status)) {
    authorizationError(label, "status", "must be pending, approved, denied, or expired");
  }

  if (!hasOwn(authorization, "evidence_basis")) {
    authorizationError(label, "evidence_basis", "is required (explicit null is allowed while pending)");
  }
  if (
    authorization.evidence_basis !== null &&
    !ADMISSIBLE_EVIDENCE_BASES.has(authorization.evidence_basis)
  ) {
    authorizationError(label, "evidence_basis", "is not an admissible evidence basis");
  }
  if (approved && authorization.evidence_basis === null) {
    authorizationError(label, "evidence_basis", "must be non-null when approved");
  }

  if (!hasOwn(authorization, "evidence_reference")) {
    authorizationError(label, "evidence_reference", "is required (explicit null is allowed while pending)");
  }
  if (
    authorization.evidence_reference !== null &&
    !meaningfulString(authorization.evidence_reference)
  ) {
    authorizationError(label, "evidence_reference", "must be a meaningful non-placeholder string or null");
  }
  if (approved && authorization.evidence_reference === null) {
    authorizationError(label, "evidence_reference", "must be non-null when approved");
  }

  const actorField = hasOwn(authorization, "reviewer")
    ? "reviewer"
    : hasOwn(authorization, "authorizer")
      ? "authorizer"
      : null;
  if (!actorField) {
    authorizationError(label, "reviewer_or_authorizer", "is required (explicit null is allowed while pending)");
  }
  const actor = actorField ? authorization[actorField] : null;
  if (actor !== null && (typeof actor !== "object" || Array.isArray(actor))) {
    authorizationError(label, actorField, "must be an identity/role object or null");
  }
  if (actor !== null) {
    if (!hasOwn(actor, "identity")) {
      authorizationError(label, `${actorField}_identity`, "is required");
    }
    if (actor.identity !== null && !meaningfulString(actor.identity)) {
      authorizationError(label, `${actorField}_identity`, "must be a meaningful non-placeholder string or null");
    }
    if (!hasOwn(actor, "role")) {
      authorizationError(label, `${actorField}_role`, "is required");
    }
    if (actor.role !== null && !meaningfulString(actor.role)) {
      authorizationError(label, `${actorField}_role`, "must be a meaningful non-placeholder string or null");
    }
    if (approved && actor.identity === null) {
      authorizationError(label, `${actorField}_identity`, "must be non-null when approved");
    }
    if (approved && actor.role === null) {
      authorizationError(label, `${actorField}_role`, "must be non-null when approved");
    }
  } else if (approved) {
    authorizationError(label, actorField, "must be non-null when approved");
  }

  if (!hasOwn(authorization, "confirmed_at")) {
    authorizationError(label, "confirmed_at", "is required (explicit null is allowed while pending)");
  }
  if (
    authorization.confirmed_at !== null &&
    (!nonBlankString(authorization.confirmed_at) || Number.isNaN(Date.parse(authorization.confirmed_at)))
  ) {
    authorizationError(label, "confirmed_at", "must be a valid timestamp or null");
  }
  if (approved && authorization.confirmed_at === null) {
    authorizationError(label, "confirmed_at", "must be non-null when approved");
  }
  if (authorization.confirmed_at !== null && Date.parse(authorization.confirmed_at) > Date.now()) {
    authorizationError(label, "confirmed_at", "cannot be in the future");
  }

  if (!hasOwn(authorization, "permitted_scope")) {
    authorizationError(label, "permitted_scope", "is required (explicit null is allowed while pending)");
  }
  const permittedScopes = Array.isArray(authorization.permitted_scope)
    ? authorization.permitted_scope
    : authorization.permitted_scope === null
      ? null
      : [authorization.permitted_scope];
  if (
    permittedScopes !== null &&
    (permittedScopes.length !== 1 || permittedScopes[0] !== scope)
  ) {
    authorizationError(label, "permitted_scope", `must contain only ${scope}`);
  }
  if (approved && permittedScopes === null) {
    authorizationError(label, "permitted_scope", "must be non-null when approved");
  }

  if (!hasOwn(authorization, "constraints")) {
    authorizationError(label, "constraints", "is required (explicit null is allowed while pending)");
  }
  if (
    authorization.constraints !== null &&
    !(
      meaningfulString(authorization.constraints) ||
      (Array.isArray(authorization.constraints) &&
        authorization.constraints.length > 0 &&
        authorization.constraints.every(meaningfulString))
    )
  ) {
    authorizationError(label, "constraints", "must contain one or more non-blank constraints or null");
  }
  if (approved && authorization.constraints === null) {
    authorizationError(label, "constraints", "must be non-null when approved");
  }

  const boundaryFields = EXPIRY_OR_REVIEW_FIELDS.filter((field) => hasOwn(authorization, field));
  if (boundaryFields.length === 0) {
    authorizationError(label, "expiry_or_review_date", "is required (explicit null is allowed while pending)");
  }
  let nonNullBoundaryCount = 0;
  for (const field of boundaryFields) {
    const value = authorization[field];
    if (value === null) continue;
    nonNullBoundaryCount += 1;
    if (!nonBlankString(value) || Number.isNaN(Date.parse(value))) {
      authorizationError(label, "expiry_or_review_date", `${field} must be a valid timestamp or null`);
    }
    if (approved && Date.parse(value) <= Date.now()) {
      authorizationError(label, "expiry_or_review_date", `${field} is expired`);
    }
  }
  if (approved && nonNullBoundaryCount === 0) {
    authorizationError(label, "expiry_or_review_date", "must be non-null when approved");
  }
}

function validateCandidateMetadata(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error("source manifest candidates must be a non-empty ordered array");
  }
  const seenCandidateIds = new Set();
  const seenCandidatePaths = new Set();
  const seenVolumes = new Set();
  const usedAuthorizationIds = new Set();
  candidates.forEach((candidate, index) => {
    validateCandidate(candidate, index);
    if (seenCandidateIds.has(candidate.id)) {
      throw new Error(`duplicate candidate id ${candidate.id}`);
    }
    if (seenCandidatePaths.has(candidate.path)) {
      throw new Error(`duplicate candidate path ${candidate.path}`);
    }
    if (seenVolumes.has(candidate.volume)) {
      throw new Error(`duplicate candidate volume ${candidate.volume}`);
    }
    seenCandidateIds.add(candidate.id);
    seenCandidatePaths.add(candidate.path);
    seenVolumes.add(candidate.volume);
    if (!record(candidate.authorization_scopes)) {
      throw new Error(`candidate ${candidate.id} requires authorization_scopes`);
    }
    for (const scope of AUTHORIZATION_SCOPES) {
      validateAuthorizationRecord(
        candidate,
        scope,
        candidate.authorization_scopes[scope],
        usedAuthorizationIds,
      );
    }
  });
}

function requireApprovedPrivateProcessing(candidates) {
  for (const candidate of candidates) {
    const privateProcessing = candidate.authorization_scopes.private_processing;
    if (privateProcessing.status !== "approved") {
      throw new Error(
        `${candidate.id} private_processing authorization is ${String(privateProcessing.status ?? "missing")}; approved is required before source access`,
      );
    }
  }
}

const BYTE_DERIVED_MANIFEST_FIELDS = [
  "extraction",
  "files",
  "corpus_sha256",
  "file_count",
  "word_count",
  "generated_at",
  "source_root",
  "include",
];

// Metadata-only boundary before any source byte is touched. The injected
// candidate reader exists so callers can prove it is never invoked here.
export function validatePreExtraction({ manifest, readCandidate }) {
  void readCandidate;
  if (!record(manifest)) throw new Error("source manifest must be an object");
  if (manifest.stage !== "pre-extraction") {
    throw new Error(
      `validatePreExtraction requires stage pre-extraction (got ${String(manifest.stage ?? "missing")})`,
    );
  }
  if (manifest.schema_version !== 2) {
    throw new Error("source manifest schema_version must be exact numeric 2");
  }
  for (const field of BYTE_DERIVED_MANIFEST_FIELDS) {
    if (hasOwn(manifest, field) && manifest[field] !== null && manifest[field] !== undefined) {
      throw new Error(
        `pre-extraction manifest must not carry byte-derived field ${field}`,
      );
    }
  }
  validateCandidateMetadata(manifest.candidates);
  requireApprovedPrivateProcessing(manifest.candidates);
  validateGovernance(manifest, manifest.candidates);
  return { stage: "pre-extraction" };
}

// Extraction boundary: reviewed metadata plus verified candidate and
// normalized-source bytes, all through the injected readers.
export function validateExtraction({ manifest, readCandidate, readNormalizedUnit }) {
  if (!record(manifest)) throw new Error("source manifest must be an object");
  if (!new Set(["extraction_validated", "finalized"]).has(manifest.stage)) {
    throw new Error(
      `validateExtraction requires stage extraction_validated or finalized (got ${String(manifest.stage ?? "missing")})`,
    );
  }
  if (manifest.schema_version !== 2) {
    throw new Error("source manifest schema_version must be exact numeric 2");
  }
  validateCandidateMetadata(manifest.candidates);
  requireApprovedPrivateProcessing(manifest.candidates);
  validateGovernance(manifest, manifest.candidates);
  if (manifest.stage === "finalized" && !record(manifest.extraction?.normalized_source)) {
    throw new Error("finalized source manifest requires extraction.normalized_source");
  }
  validateExtractionEvidence(manifest.extraction, "extraction");
  validateNormalizedSource(
    manifest.extraction.normalized_source,
    manifest.candidates,
    "extraction.normalized_source",
  );
  if (typeof readCandidate !== "function") {
    throw new Error("validateExtraction requires an injected candidate reader");
  }
  for (const candidate of manifest.candidates) {
    const bytes = readCandidate(candidate);
    verifyBytes(bytes, candidate, `${candidate.id} candidate`);
  }
  if (typeof readNormalizedUnit !== "function") {
    throw new Error("validateExtraction requires an injected normalized-source reader");
  }
  for (const unit of manifest.extraction.normalized_source.units) {
    const bytes = readNormalizedUnit(unit);
    verifyBytes(bytes, unit, `normalized source unit ${unit.source_unit_id}`);
  }
  return { stage: manifest.stage };
}

function validatedManifest(path) {
  if (!existsSync(path)) {
    throw new Error(
      "pre-extraction source-manifest skeleton is required before source access",
    );
  }
  const skeleton = readJson(path);
  if (!record(skeleton)) {
    throw new Error("source manifest must be an object");
  }
  if (skeleton.stage === "pre-extraction") {
    throw new Error(
      "source manifest stage pre-extraction cannot build source; extraction_validated is required",
    );
  }
  if (!new Set(["extraction_validated", "finalized"]).has(skeleton.stage)) {
    throw new Error(`unsupported source manifest stage ${String(skeleton.stage ?? "missing")}`);
  }
  if (skeleton.schema_version !== 2) {
    throw new Error("source manifest schema_version must be exact numeric 2");
  }
  validateCandidateMetadata(skeleton.candidates);
  requireApprovedPrivateProcessing(skeleton.candidates);
  validateGovernance(skeleton, skeleton.candidates);
  if (skeleton.stage === "finalized" && !record(skeleton.extraction?.normalized_source)) {
    throw new Error("finalized source manifest requires extraction.normalized_source");
  }
  validateExtractionEvidence(skeleton.extraction, "extraction");
  validateNormalizedSource(
    skeleton.extraction.normalized_source,
    skeleton.candidates,
    "extraction.normalized_source",
  );
  if (skeleton.stage === "finalized") validateFinalizedOutput(skeleton);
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

function loadChaptersSpec(bookDirectory) {
  const spec = readJson(join(bookDirectory, "book-build", "chapters.json"));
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
  return { spec, chapters };
}

function readNormalizedSourceFiles({ skeleton, spec, chapters }) {
  const candidateFiles = canonicalCandidateFiles(skeleton.candidates);
  const sourceInput = canonicalDirectory(spec.source_root ?? spec.plibContent, "source root");
  for (const { candidate, path } of candidateFiles) {
    const candidateBytes = readFileSync(path);
    verifyBytes(candidateBytes, candidate, `${candidate.id} candidate`);
  }

  const normalizedFiles = chapters.map((chapter) => {
    const path = containedSourceFile(sourceInput, chapter.file);
    const bytes = readFileSync(path);
    verifyBytes(bytes, chapter, chapter.file);
    return { chapter, path: chapter.file, bytes };
  });
  const normalizedCorpus = normalizedCorpusSha256(normalizedFiles);
  if (normalizedCorpus !== skeleton.extraction.normalized_source.corpus_sha256) {
    throw new Error("normalized source corpus_sha256 mismatch");
  }
  return normalizedFiles;
}

function rebuildStagedUnits({ chapters, normalizedFiles, spec, stagingParent }) {
  const staging = mkdtempSync(join(stagingParent, ".source-private-stage-"));
  for (const sourceFile of normalizedFiles) {
    const { chapter } = sourceFile;
    const body = sourceFile.bytes.toString("utf8").trim();
    if (!body) throw new Error(`empty chapter source: ${chapter.file}`);
    const outputName = `${chapter.slug}.md`;
    const markdown = `---
title: ${JSON.stringify(chapter.title)}
chapter_index: ${chapter.chapter_index}
source_unit_id: ${JSON.stringify(chapter.source_unit_id)}
candidate_id: ${JSON.stringify(chapter.candidate_id)}
volume: ${JSON.stringify(chapter.volume)}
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
  generated.files = generated.files.map((file) => {
    const chapter = chapters.find((candidate) => candidate.output === file.path);
    return {
      ...file,
      classification: chapter.classification,
      source_unit_id: chapter.source_unit_id,
      candidate_id: chapter.candidate_id,
      volume: chapter.volume,
    };
  });
  return { staging, generated };
}

// Read-only finalization proof: rebuilds the finalized output from the
// normalized source into a temporary directory outside the book, compares it
// against the canonical manifest and the canonical committed bytes, and never
// replaces or mutates any canonical artifact.
export function verifyFinalizedSource({ book }) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const manifestPath = join(buildDirectory, "source-manifest.json");
  const { spec, chapters } = loadChaptersSpec(bookDirectory);
  const skeleton = validatedManifest(manifestPath);
  if (skeleton.stage !== "finalized") {
    throw new Error("verifyFinalizedSource requires a finalized source manifest");
  }
  const meta = readJson(join(bookDirectory, "meta.json"));
  validateSourceIdentity({ skeleton, spec, meta, chapters });
  const normalizedFiles = readNormalizedSourceFiles({ skeleton, spec, chapters });

  const canonicalRoot = join(buildDirectory, "source-private");
  const canonicalFiles = new Map(
    (skeleton.files ?? []).map((file) => [file.path, file]),
  );
  const presentPaths = new Set(
    readdirSync(canonicalRoot).filter((entry) => entry.endsWith(".md")),
  );
  if (presentPaths.size !== canonicalFiles.size) {
    throw new Error(
      `canonical source-private inventory mismatch: manifest lists ${canonicalFiles.size} files, found ${presentPaths.size}`,
    );
  }
  for (const [path, expected] of canonicalFiles) {
    if (!presentPaths.has(path)) {
      throw new Error(`canonical source unit ${path} is missing`);
    }
    const bytes = readFileSync(join(canonicalRoot, path));
    verifyBytes(bytes, expected, `canonical source unit ${path}`);
  }

  const stagingParent = realpathSync(tmpdir());
  const { staging, generated } = rebuildStagedUnits({ chapters, normalizedFiles, spec, stagingParent });
  try {
    generated.source_root = canonicalRoot;
    assertDeterministicFinalizedRerun(skeleton, generated);
    return {
      stage: "finalized",
      rebuiltIdentical: true,
      corpus_sha256: skeleton.corpus_sha256,
      file_count: skeleton.file_count,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function buildSource(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const manifestPath = join(buildDirectory, "source-manifest.json");
  const { spec, chapters } = loadChaptersSpec(bookDirectory);

  const skeleton = validatedManifest(manifestPath);
  const meta = readJson(join(bookDirectory, "meta.json"));
  validateSourceIdentity({ skeleton, spec, meta, chapters });
  const normalizedFiles = readNormalizedSourceFiles({ skeleton, spec, chapters });

  const sourceOutput = join(buildDirectory, "source-private");
  const transaction = mkdtempSync(join(buildDirectory, ".source-commit-"));
  const backup = join(transaction, "source-private-backup");
  const stagedManifest = join(transaction, "source-manifest.json");
  let preserveTransaction = false;
  const { staging, generated } = rebuildStagedUnits({ chapters, normalizedFiles, spec, stagingParent: buildDirectory });
  try {
    generated.source_root = sourceOutput;
    if (skeleton.stage === "finalized") {
      assertDeterministicFinalizedRerun(skeleton, generated);
    }
    const manifest = {
      ...skeleton,
      ...generated,
      schema_version: skeleton.schema_version,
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
