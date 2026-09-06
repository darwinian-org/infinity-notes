// Validate source mapping, editorial ledgers, adaptive graph depth, visuals, and Welcome paths.
// Usage: node validate-ledgers.mjs --book <bookDir> [--release] [--report <path>]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSchema } from "./schema-runtime.mjs";

const SHA256 = /^[a-f0-9]{64}$/u;
const LEDGER_SCHEMA = JSON.parse(
  readFileSync(new URL("./ledger-schema.json", import.meta.url), "utf8"),
);
// Runtime execution of the declared closed contracts: every artifact must
// satisfy its exact schema definition before semantic validation runs.

// Canonical milestone order. Each boundary is proven only by its stage
// predicate; the aggregate draft/release commands compose the same stages.
export const CANONICAL_MILESTONES = [
  "mapped",
  "gap-accepted",
  "graph-approved",
  "sections-authored",
  "rendered",
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
];

// The type a book declares on its profile. Every consumer that varies by type reads it
// through bookTypeOf, so a book that never declared one is untyped rather than invalid and
// keeps exactly the contract it was authored under.
export const BOOK_TYPES = new Set([
  "default",
  "treatise",
  "analysis",
  "practice",
  "formal",
  "history",
  "narrative",
]);

export function bookTypeOf(bookProfile) {
  return bookProfile?.book_type ?? "default";
}

// A record name becomes a note filename and a URL segment, and the note_coverage filter
// compares a note's basename to the concept name, so a separator silently defeats it too.
const UNRENDERABLE = /[\u0000-\u001f\u007f<>"|?#*:\\/]/u;

export function isRenderableName(name) {
  return typeof name === "string" && name.length > 0 && name === name.trim() && !UNRENDERABLE.test(name);
}

const REQUIRED_FILES = {
  sourceManifest: "source-manifest.json",
  sourceUnitMap: "source-unit-map.json",
  coverageLedger: "coverage-ledger.json",
  claimLedger: "claim-ledger.json",
  threadSkeleton: "thread-skeleton.json",
  visualInventory: "visual-inventory.json",
  bookProfile: "book-profile.json",
  bookConfig: "book-config.json",
};
const REVIEW_HASH_KEYS = [
  "source_manifest",
  "source_unit_map",
  "coverage_ledger",
  "claim_ledger",
  "thread_skeleton",
  "visual_inventory",
  "image_manifest",
  "profile_fingerprint",
];
const PUBLICATION_SCOPE = {
  source_visual: "source_visual_publication",
  derived_diagram: "derived_diagram_publication",
};

function record(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonBlank(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function meaningful(value) {
  return nonBlank(value) && !/^(?:unknown|pending|tbd|todo|placeholder|none|n\/?a)$/iu.test(value.trim());
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function hashObject(value) {
  return sha256(JSON.stringify(canonical(value)));
}

function planningCore(profile) {
  if (!record(profile)) return {};
  const core = Object.fromEntries(Object.entries(profile).filter(([key]) =>
    ![
      "profile_fingerprint",
      "editorial_approval",
      "independent_approval",
      "reviewer_separation_exception",
    ].includes(key)
  ));
  if (record(core.thread_exception)) {
    core.thread_exception = Object.fromEntries(
      Object.entries(core.thread_exception).filter(([key]) => key !== "independent_approval"),
    );
  }
  return core;
}

function duplicateValues(values) {
  const seen = new Set();
  const duplicates = new Set();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates].sort();
}

function validateLineLocator({ evidence, sourceUnit, sourceDirectory, label, errors }) {
  const match = evidence.locator.match(/^([^:]+):\s*(?:(complete unit)|(\d+)-(\d+|end))(?:\s*\([^)]*\))?$/u);
  if (!match) return;
  if (match[1] !== sourceUnit.path) {
    errors.push(`claim-ledger.json: ${label} locator names ${match[1]} but ${evidence.source_unit_id} maps to ${sourceUnit.path}`);
    return;
  }
  const sourcePath = join(sourceDirectory, sourceUnit.path);
  if (!existsSync(sourcePath)) {
    errors.push(`claim-ledger.json: ${label} locator source is missing (${sourceUnit.path})`);
    return;
  }
  if (match[2]) return;
  let lines;
  try {
    lines = readFileSync(sourcePath, "utf8").split(/\r?\n/u);
  } catch (error) {
    errors.push(`claim-ledger.json: ${label} locator source is unreadable (${sourceUnit.path}: ${error.message})`);
    return;
  }
  if (lines.at(-1) === "") lines.pop();
  const start = Number(match[3]);
  const end = match[4] === "end" ? lines.length : Number(match[4]);
  if (start < 1 || start > lines.length || end < start || end > lines.length) {
    errors.push(`claim-ledger.json: ${label} locator is outside ${sourceUnit.path} (${lines.length} lines): ${evidence.locator}`);
  }
}

function approvalTime(value) {
  if (!nonBlank(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function parseArgs(argv) {
  const options = { release: false };
  const seen = new Set();
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--release") {
      if (seen.has(token)) throw new Error("duplicate --release flag");
      seen.add(token);
      options.release = true;
      continue;
    }
    if (token === "--book" || token === "--report") {
      if (seen.has(token)) throw new Error(`duplicate ${token} option`);
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${token} requires a value`);
      seen.add(token);
      options[token.slice(2)] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown option ${token}`);
  }
  if (!options.book) {
    throw new Error("usage: node validate-ledgers.mjs --book <bookDir> [--release] [--report <path>]");
  }
  return options;
}

function loadJson(path, label, errors) {
  if (!existsSync(path)) {
    errors.push(`${label}: required artifact is missing (${path})`);
    return { value: null, bytes: null, sha256: null };
  }
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    errors.push(`${label}: artifact is unreadable (${error.message})`);
    return { value: null, bytes: null, sha256: null };
  }
  let value;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    errors.push(`${label}: artifact is not valid JSON (${error.message})`);
    return { value: null, bytes, sha256: sha256(bytes) };
  }
  if (!record(value)) errors.push(`${label}: artifact must be a JSON object`);
  return { value: record(value) ? value : null, bytes, sha256: sha256(bytes) };
}

// Handoff validation. Draft mode diagnoses without treating legacy prose as
// evidence. Release mode is the hard cut: only a current schema-v2
// coordinator projection whose artifact fingerprint binds the exact
// workspace can pass.
const HANDOFF_BOUND_PATHS = [
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/coverage-ledger.json",
  "book-build/claim-ledger.json",
  "book-build/thread-skeleton.json",
  "book-build/visual-inventory.json",
  "book-build/book-profile.json",
  "book-build/book-config.json",
];

function workspaceFingerprint(bookDirectory, extraPaths = []) {
  const paths = [...HANDOFF_BOUND_PATHS, ...extraPaths]
    .filter((relative) => existsSync(join(bookDirectory, relative)));
  if (paths.length === 0) return null;
  const files = paths
    .map((relative) => {
      const bytes = readFileSync(join(bookDirectory, relative));
      return {
        path: relative,
        type: "file",
        bytes: bytes.byteLength,
        sha256: sha256(bytes),
      };
    })
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return hashObject(files);
}

function validateLegacyHandoff(bookDirectory, buildDirectory, release, errors) {
  const handoffPath = join(buildDirectory, "handoff.json");
  if (!existsSync(handoffPath)) {
    if (release) {
      errors.push("handoff.json: release mode requires a current schema-v2 handoff projection");
    }
    return;
  }
  const handoff = loadJson(handoffPath, "handoff.json", errors).value;
  if (!release) {
    // Draft mode: diagnose legacy state without treating it as evidence.
    if (handoff?.schema_version === 1 && handoff?.status !== "private-authoring-complete") {
      errors.push("handoff.json: legacy handoff does not claim private-authoring-complete");
    }
    return;
  }
  // Release mode: the hard cut. A legacy status string, an author-authored
  // shape, a stale fingerprint, or a workspace mismatch can never release.
  if (handoff?.schema_version !== 2 || handoff?.kind !== "handoff") {
    errors.push("handoff.json: release mode accepts only a schema-v2 coordinator handoff projection");
    return;
  }
  if (!Array.isArray(handoff.acceptance_event_ids) || handoff.acceptance_event_ids.length === 0) {
    errors.push("handoff.json: release mode requires at least one bound acceptance event");
  }
  if (!Number.isSafeInteger(handoff.epoch) || (handoff.epoch ?? 0) < 1) {
    errors.push("handoff.json: release mode requires a current attempt epoch");
  }
  if (typeof handoff.attempt_id !== "string" || handoff.attempt_id.length === 0) {
    errors.push("handoff.json: release mode requires a bound coordinator attempt");
  }
  if (Array.isArray(handoff.blockers) && handoff.blockers.length > 0) {
    errors.push("handoff.json: unresolved release blockers must be empty");
  }
  const expected = workspaceFingerprint(bookDirectory);
  if (handoff.artifact_fingerprint !== expected) {
    errors.push("handoff.json: artifact fingerprint is stale relative to the current workspace");
  }
}

function requireSchemaOne(value, label, errors) {
  if (value?.schema_version !== 1) errors.push(`${label}: schema_version must be exact numeric 1`);
}

// The concept inventory is the upstream planning artifact; the coverage
// ledger must consume every planned concept before mapping can stand.
function checkInventoryReconciliation(inventory, coverageLedger, errors) {
  const covered = new Set(
    (coverageLedger?.units ?? []).flatMap((unit) => unit?.concepts ?? []),
  );
  const planned = new Set(
    (inventory?.concepts ?? [])
      .map((concept) => concept?.name)
      .filter((name) => typeof name === "string" && name.length > 0),
  );
  for (const concept of inventory?.concepts ?? []) {
    if (typeof concept?.name === "string" && concept.name.length > 0 && !covered.has(concept.name)) {
      errors.push(
        `concept-inventory.json: concept '${concept.name}' is not reconciled by coverage-ledger.json`,
      );
    }
  }
  for (const concept of covered) {
    if (typeof concept === "string" && concept.length > 0 && !planned.has(concept)) {
      errors.push(
        `coverage-ledger.json: concept '${concept}' is absent from concept-inventory.json`,
      );
    }
  }
}

function reconcileConceptInventory(buildDirectory, values, release, errors) {
  const inventoryPath = join(buildDirectory, "concept-inventory.json");
  if (release) {
    const inventory = loadJson(inventoryPath, "concept-inventory.json", errors);
    if (inventory.value) checkInventoryReconciliation(inventory.value, values.coverageLedger, errors);
    return;
  }
  if (!existsSync(inventoryPath)) return;
  const inventory = loadJson(inventoryPath, "concept-inventory.json", errors);
  if (inventory.value) checkInventoryReconciliation(inventory.value, values.coverageLedger, errors);
}

// Chapter-map evidence must cover exactly the source manifest's chapters.
// Books whose manifest declares no chapter indexes need no chapter map.
function reconcileChapterMap(buildDirectory, sourceManifest, release, errors) {
  const chapterIndexes = [
    ...new Set(
      (sourceManifest?.files ?? [])
        .map((file) => file?.chapter_index)
        .filter((index) => Number.isInteger(index)),
    ),
  ];
  if (chapterIndexes.length === 0) return;
  const chaptersPath = join(buildDirectory, "chapters.json");
  if (!release && !existsSync(chaptersPath)) return;
  const record = loadJson(chaptersPath, "chapters.json", errors).value;
  if (!record) return;
  const list = Array.isArray(record) ? record : record.chapters;
  if (!Array.isArray(list)) {
    errors.push("chapters.json: must contain a chapter array");
    return;
  }
  const mapped = new Set(
    list.map((entry) => entry?.chapter_index ?? entry?.index)
      .filter((index) => Number.isInteger(index)),
  );
  for (const index of chapterIndexes) {
    if (!mapped.has(index)) {
      errors.push(`chapters.json: source chapter ${index} has no chapter-map evidence`);
    }
  }
  for (const index of mapped) {
    if (!chapterIndexes.includes(index)) {
      errors.push(`chapters.json: chapter-map evidence ${index} is stale relative to the source manifest`);
    }
  }
}

function requireHashBinding(value, label, sourceHash, fingerprint, errors) {
  if (value?.source_manifest_sha256 !== sourceHash) {
    errors.push(`${label}: source manifest hash drift; expected ${sourceHash}`);
  }
  if (value?.source_fingerprint !== fingerprint) {
    errors.push(`${label}: source fingerprint mismatch; expected ${fingerprint}`);
  }
}

function validateApproval(approval, label, {
  errors,
  release,
  differentFrom,
  notBefore,
  expectedHashes,
  requireMethod,
}) {
  if (!release && (approval === null || approval === undefined || approval?.status === "pending")) return;
  if (!record(approval)) {
    errors.push(`${label}: approval object is required`);
    return;
  }
  if (approval.status !== "approved") errors.push(`${label}: status must be approved`);
  if (!record(approval.reviewer) || !meaningful(approval.reviewer.identity) || !meaningful(approval.reviewer.role)) {
    errors.push(`${label}: reviewer identity and role are required`);
  }
  if (differentFrom && approval.reviewer?.identity === differentFrom) {
    errors.push(`${label}: independent reviewer must be different from the lead/editorial author`);
  }
  const reviewedAt = approvalTime(approval.reviewed_at);
  if (reviewedAt === null || reviewedAt > Date.now()) {
    errors.push(`${label}: reviewed_at must be a valid non-future timestamp`);
  } else if (notBefore && reviewedAt < notBefore) {
    errors.push(`${label}: approval is stale relative to the reviewed artifacts`);
  }
  if (!meaningful(approval.rationale)) errors.push(`${label}: a meaningful rationale is required`);
  if (requireMethod && approval.method !== "human_editorial_review") {
    errors.push(`${label}: semantic distinctness must be reviewed by signed human_editorial_review evidence`);
  }
  if (expectedHashes) {
    if (!record(approval.reviewed_artifact_hashes)) {
      errors.push(`${label}: reviewed_artifact_hashes are required`);
    } else {
      for (const key of REVIEW_HASH_KEYS) {
        if (approval.reviewed_artifact_hashes[key] !== expectedHashes[key]) {
          errors.push(`${label}: ${key.replaceAll("_", " ")} hash mismatch`);
        }
      }
      for (const key of Object.keys(approval.reviewed_artifact_hashes)) {
        if (!REVIEW_HASH_KEYS.includes(key)) errors.push(`${label}: unknown reviewed artifact hash ${key}`);
      }
    }
  }
}

function validateReviewerSeparationException(exception, {
  bookId,
  errors,
  expectedHashes,
  generatedAt,
  reviewIdentities,
}) {
  const label = "book-profile.json: reviewer separation exception";
  if (!record(exception)) {
    errors.push(`${label}: an approved hash-bound exception is required for same-person review`);
    return false;
  }
  let valid = true;
  const reject = (message) => {
    errors.push(`${label}: ${message}`);
    valid = false;
  };
  if (exception.status !== "approved") reject("status must be approved");
  if (exception.book_id !== bookId) reject("book id must match the current presentation");
  if (exception.scope !== "rights-and-hash-only-rebind") {
    reject("scope must be rights-and-hash-only-rebind");
  }
  if (
    !record(exception.reviewer)
    || !meaningful(exception.reviewer.identity)
    || !meaningful(exception.reviewer.role)
  ) {
    reject("reviewer identity and role are required");
  }
  if (
    !record(exception.approved_by)
    || !meaningful(exception.approved_by.identity)
    || !meaningful(exception.approved_by.role)
  ) {
    reject("approver identity and role are required");
  }
  const identities = Object.values(reviewIdentities);
  const leadIdentity = reviewIdentities.editorial;
  if (
    !meaningful(leadIdentity)
    || identities.some((identity) => identity !== leadIdentity)
    || exception.reviewer?.identity !== leadIdentity
  ) {
    reject("reviewer identity must exactly match every same-person review record");
  }
  if (exception.approved_by?.identity !== leadIdentity) {
    reject("approver identity must exactly match the actual owner/reviewer identity");
  }
  const approvedAt = approvalTime(exception.approved_at);
  if (approvedAt === null || approvedAt > Date.now()) {
    reject("approved_at must be a valid non-future timestamp");
  } else if (generatedAt && approvedAt < generatedAt) {
    reject("approval is stale relative to the reviewed profile");
  }
  if (!meaningful(exception.rationale)) reject("a meaningful rationale is required");
  if (!record(exception.reviewed_artifact_hashes)) {
    reject("reviewed_artifact_hashes are required");
  } else {
    for (const key of REVIEW_HASH_KEYS) {
      if (exception.reviewed_artifact_hashes[key] !== expectedHashes[key]) {
        reject(`${key.replaceAll("_", " ")} hash mismatch`);
      }
    }
    for (const key of Object.keys(exception.reviewed_artifact_hashes)) {
      if (!REVIEW_HASH_KEYS.includes(key)) reject(`unknown reviewed artifact hash ${key}`);
    }
  }
  return valid;
}

// Stage: mapped — the finalized source manifest is exactly reconciled with
// the source-unit map. Returns the shared manifest index for later stages.
export function stageMapped({ sourceManifest, sourceUnitMap }, errors) {
  const manifestUnits = Array.isArray(sourceManifest?.files) ? sourceManifest.files : [];
  if (sourceManifest?.schema_version !== 2 || sourceManifest?.stage !== "finalized") {
    errors.push("source manifest: exact schema v2 finalized source is required");
  }
  if (!SHA256.test(sourceManifest?.corpus_sha256 ?? "")) {
    errors.push("source manifest: corpus_sha256 must be a lowercase SHA-256 digest");
  }
  const manifestIds = manifestUnits.map((unit) => unit?.source_unit_id);
  for (const duplicate of duplicateValues(manifestIds)) errors.push(`source manifest: duplicate source unit ${duplicate}`);

  requireSchemaOne(sourceUnitMap, "source-unit-map.json", errors);
  const mapped = Array.isArray(sourceUnitMap?.units) ? sourceUnitMap.units : [];
  const mappedIds = mapped.map((unit) => unit?.source_unit_id);
  for (const duplicate of duplicateValues(mappedIds)) errors.push(`source-unit-map.json: duplicate source unit ${duplicate}`);
  for (const id of manifestIds) {
    if (!mappedIds.includes(id)) errors.push(`source-unit-map.json: missing source unit ${id}`);
  }
  for (const id of mappedIds) {
    if (!manifestIds.includes(id)) errors.push(`source-unit-map.json: unknown source unit ${id}`);
  }
  const manifestById = new Map(manifestUnits.map((unit) => [unit.source_unit_id, unit]));
  for (const unit of mapped) {
    const expected = manifestById.get(unit?.source_unit_id);
    if (!expected) continue;
    if (unit.path !== expected.path || unit.order !== expected.order || unit.classification !== expected.classification) {
      errors.push(`source-unit-map.json: identity drift for source unit ${unit.source_unit_id}`);
    }
    for (const field of ["heading", "synopsis", "role"]) {
      if (!meaningful(unit[field])) errors.push(`source-unit-map.json: ${unit.source_unit_id} requires meaningful ${field}`);
    }
    if (!Array.isArray(unit.visual_references) || !Array.isArray(unit.cross_unit_relationships)) {
      errors.push(`source-unit-map.json: ${unit.source_unit_id} requires visual_references and cross_unit_relationships arrays`);
    }
    if (!meaningful(unit.mapping_status)) errors.push(`source-unit-map.json: ${unit.source_unit_id} requires mapping_status`);
  }
  return { manifestIds, manifestById, mappedIds };
}

// Stage: gap-accepted — every mapped unit has reasoned, independently
// reviewed editorial coverage.
export function stageGapAccepted({ bookProfile, coverageLedger }, { manifestIds }, errors) {
  const declaredType = bookProfile?.book_type;
  if (declaredType !== undefined && !BOOK_TYPES.has(declaredType)) {
    errors.push(`book-profile.json: unknown book_type ${JSON.stringify(declaredType)}`);
  }
  requireSchemaOne(coverageLedger, "coverage-ledger.json", errors);
  const coverage = Array.isArray(coverageLedger?.units) ? coverageLedger.units : [];
  const coverageIds = coverage.map((unit) => unit?.source_unit_id);
  for (const duplicate of duplicateValues(coverageIds)) errors.push(`coverage-ledger.json: duplicate source unit ${duplicate}`);
  for (const id of manifestIds) {
    if (!coverageIds.includes(id)) errors.push(`coverage-ledger.json: missing source unit ${id}`);
  }
  for (const id of coverageIds) {
    if (!manifestIds.includes(id)) errors.push(`coverage-ledger.json: unknown source unit ${id}`);
  }
  for (const name of new Set(coverage.flatMap((unit) => unit?.concepts ?? []))) {
    if (!isRenderableName(name)) {
      errors.push(`coverage-ledger.json: concept '${name}' cannot be rendered as a note name`);
    }
  }
  for (const unit of coverage) {
    for (const field of ["concepts", "claim_ids", "reasoning", "qualifications", "objections", "examples", "evidence", "note_coverage", "exclusions", "gaps"]) {
      if (!Array.isArray(unit?.[field])) errors.push(`coverage-ledger.json: ${unit?.source_unit_id} ${field} must be an array`);
    }
    for (const exclusion of unit?.exclusions ?? []) {
      if (!record(exclusion) || !meaningful(exclusion.reason) || !meaningful(exclusion.disposition)) {
        errors.push(`coverage-ledger.json: ${unit.source_unit_id} has an unreasoned exclusion`);
      }
    }
    if (unit.review_status !== "independently_reviewed") {
      errors.push(`coverage-ledger.json: ${unit?.source_unit_id} review_status must be independently_reviewed`);
    }
  }
  return { coverage };
}

function validateClaims({ claimLedger, coverage, manifestById, manifestIds, sourceDirectory, release, errors }) {
  requireSchemaOne(claimLedger, "claim-ledger.json", errors);
  const claims = Array.isArray(claimLedger?.claims) ? claimLedger.claims : [];
  const claimIds = claims.map((claim) => claim?.claim_id);
  for (const duplicate of duplicateValues(claimIds)) errors.push(`claim-ledger.json: duplicate claim ID ${duplicate}`);
  const normalizedClaims = new Map();
  for (const claim of claims) {
    const label = claim?.claim_id || "unnamed claim";
    if (!meaningful(claim?.claim_id)) errors.push("claim-ledger.json: missing claim ID");
    if (!meaningful(claim?.canonical_claim)) {
      errors.push(`claim-ledger.json: ${label} requires a canonical claim`);
    } else {
      const key = claim.canonical_claim.normalize("NFC").toLocaleLowerCase("und").replace(/\s+/gu, " ").trim();
      const previous = normalizedClaims.get(key);
      if (previous) errors.push(`claim-ledger.json: duplicate canonical claim ${label} duplicates ${previous}`);
      normalizedClaims.set(key, label);
    }
    if (!Array.isArray(claim?.evidence) || claim.evidence.length === 0) {
      errors.push(`claim-ledger.json: ${label} requires valid source evidence`);
    }
    for (const evidence of claim?.evidence ?? []) {
      if (!manifestIds.includes(evidence?.source_unit_id) || !meaningful(evidence?.locator)) {
        errors.push(`claim-ledger.json: ${label} has invalid evidence source unit or locator`);
      } else {
        validateLineLocator({
          evidence,
          sourceUnit: manifestById.get(evidence.source_unit_id),
          sourceDirectory,
          label,
          errors,
        });
      }
    }
    for (const field of ["qualifications", "reasoning_steps", "concepts"]) {
      if (!Array.isArray(claim?.[field])) errors.push(`claim-ledger.json: ${label} ${field} must be an array`);
    }
    if (!Array.isArray(claim?.reasoning_steps) || claim.reasoning_steps.length < 2) {
      errors.push(`claim-ledger.json: ${label} needs at least two reasoning steps`);
    }
    if (!meaningful(claim?.distinction_from_neighbors)) errors.push(`claim-ledger.json: ${label} requires reviewed distinction from neighbors`);
    if (!["accepted", "merged", "rejected", "deferred"].includes(claim?.disposition)) {
      errors.push(`claim-ledger.json: ${label} has invalid disposition`);
    }
    const form = claim?.editorial_form_review;
    if (!record(form) || !["claim", "topic_or_chapter_placeholder"].includes(form.candidate_shape) || !meaningful(form.rationale)) {
      errors.push(`claim-ledger.json: ${label} needs explicit editorial form disposition`);
    } else if (form.candidate_shape === "topic_or_chapter_placeholder" && !["merged", "rejected", "deferred"].includes(form.disposition)) {
      errors.push(`claim-ledger.json: ${label} topic/chapter-shaped placeholder needs an explicit non-accepted editorial disposition`);
    } else if (form.disposition !== claim.disposition) {
      errors.push(`claim-ledger.json: ${label} editorial form disposition must match claim disposition`);
    }
    validateApproval(claim?.independent_review_outcome, `claim-ledger.json: ${label} independent review`, {
      errors, release, differentFrom: null, notBefore: null,
    });
  }

  const known = new Set(claimIds);
  const covered = [];
  for (const unit of coverage) {
    for (const id of unit?.claim_ids ?? []) {
      if (!known.has(id)) errors.push(`coverage-ledger.json: ${unit.source_unit_id} references unknown claim ID ${id}`);
      covered.push(id);
    }
    for (const duplicate of duplicateValues(unit?.claim_ids ?? [])) {
      errors.push(`coverage-ledger.json: ${unit.source_unit_id} has duplicate claim ID ${duplicate}`);
    }
  }
  for (const claim of claims.filter((entry) => entry.disposition === "accepted")) {
    if (!covered.includes(claim.claim_id)) errors.push(`coverage-ledger.json: missing accepted claim ID ${claim.claim_id}`);
  }
  return { claims, claimIds, acceptedClaims: claims.filter((claim) => claim.disposition === "accepted") };
}

function validThreadException(profile, expectedHashes, leadIdentity, release, errors, reason) {
  const exception = profile?.thread_exception;
  if (!record(exception) || !meaningful(exception.rationale) || !meaningful(exception.source_scale_rationale)) {
    errors.push(`book-profile.json: ${reason} requires a written source-specific thread_exception`);
    return false;
  }
  validateApproval(exception.independent_approval, "book-profile.json: thread exception independent approval", {
    errors,
    release,
    differentFrom: leadIdentity,
    notBefore: approvalTime(profile.generated_at),
    expectedHashes,
  });
  return true;
}

function validateGraph({ threadSkeleton, acceptedClaims, conceptNames, profile, expectedHashes, release, errors }) {
  requireSchemaOne(threadSkeleton, "thread-skeleton.json", errors);
  const threads = Array.isArray(threadSkeleton?.threads) ? threadSkeleton.threads : [];
  const threadIds = threads.map((thread) => thread?.thread_id);
  const threadNames = threads.map((thread) => thread?.thread_name);
  const graphClaimIds = threads.map((thread) => thread?.claim_id);
  for (const duplicate of duplicateValues(threadIds)) errors.push(`thread-skeleton.json: duplicate thread ID ${duplicate}`);
  for (const duplicate of duplicateValues(threadNames)) errors.push(`thread-skeleton.json: duplicate thread name ${duplicate}`);
  for (const name of threadNames) {
    if (!isRenderableName(name)) {
      errors.push(`thread-skeleton.json: thread '${name}' cannot be rendered as a note name`);
    } else if (conceptNames.has(name)) {
      // Sibling note paths are keyed by name, so a collision makes one page unreachable.
      errors.push(`thread-skeleton.json: thread name '${name}' is already a concept name`);
    }
  }
  for (const duplicate of duplicateValues(graphClaimIds)) errors.push(`thread-skeleton.json: duplicate claim ID ${duplicate}`);
  const acceptedIds = acceptedClaims.map((claim) => claim.claim_id);
  for (const id of acceptedIds) if (!graphClaimIds.includes(id)) errors.push(`thread-skeleton.json: missing accepted claim ID ${id}`);
  for (const id of graphClaimIds) if (!acceptedIds.includes(id)) errors.push(`thread-skeleton.json: unknown or unapproved claim ID ${id}`);

  const byId = new Map(threads.map((thread) => [thread.thread_id, thread]));
  const roots = threads.filter((thread) => thread?.parent_thread_id === null);
  if (roots.length !== 1) errors.push(`thread-skeleton.json: expected exactly one root thread, found ${roots.length}`);
  for (const thread of threads) {
    if (!meaningful(thread?.thread_id) || !meaningful(thread?.thread_name)) errors.push("thread-skeleton.json: every thread needs stable ID and name");
    if (thread.parent_thread_id !== null && !byId.has(thread.parent_thread_id)) errors.push(`thread-skeleton.json: ${thread.thread_id} has unknown parent ${thread.parent_thread_id}`);
    if (thread.parent_thread_id !== null && !meaningful(thread.relationship)) errors.push(`thread-skeleton.json: ${thread.thread_id} requires a logical parent relationship`);
    if (thread.approval_status !== "approved") errors.push(`thread-skeleton.json: ${thread.thread_id} is not approved`);
  }

  const visiting = new Set();
  const visited = new Set();
  const computedDepth = new Map();
  function visit(id) {
    if (visiting.has(id)) {
      errors.push(`thread-skeleton.json: parent cycle includes ${id}`);
      return null;
    }
    if (visited.has(id)) return computedDepth.get(id);
    const thread = byId.get(id);
    if (!thread) return null;
    visiting.add(id);
    const depth = thread.parent_thread_id === null ? 1 : (() => {
      const parentDepth = visit(thread.parent_thread_id);
      return parentDepth === null ? null : parentDepth + 1;
    })();
    visiting.delete(id);
    visited.add(id);
    computedDepth.set(id, depth);
    if (depth !== null && thread.depth !== depth) errors.push(`thread-skeleton.json: ${id} declared depth ${thread.depth} does not match computed depth ${depth}`);
    return depth;
  }
  for (const id of threadIds) visit(id);
  if (roots.length === 1) {
    const reachable = new Set([roots[0].thread_id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const thread of threads) {
        if (reachable.has(thread.parent_thread_id) && !reachable.has(thread.thread_id)) {
          reachable.add(thread.thread_id);
          changed = true;
        }
      }
    }
    for (const id of threadIds) if (!reachable.has(id)) errors.push(`thread-skeleton.json: unreachable thread ${id}`);
  }
  const maxDepth = Math.max(0, ...[...computedDepth.values()].filter(Number.isFinite));
  if (maxDepth < 2 || maxDepth > 4) errors.push(`thread-skeleton.json: hierarchy depth ${maxDepth} must be within 2–4 levels`);
  const topLevelCount = roots.length === 1 ? threads.filter((thread) => thread.parent_thread_id === roots[0].thread_id).length : 0;
  const leadIdentity = profile?.editorial_approval?.reviewer?.identity;
  if (topLevelCount < 6 || topLevelCount > 9) {
    validThreadException(profile, expectedHashes, leadIdentity, release, errors, `top-level count ${topLevelCount} outside 6–9`);
  }
  if (threads.length < 30) {
    validThreadException(profile, expectedHashes, leadIdentity, release, errors, `below-30 graph (${threads.length} threads)`);
  }
  const band = profile?.thread_planning_band;
  if (band !== null) {
    if (
      !record(band) || !Number.isSafeInteger(band.minimum) ||
      !Number.isSafeInteger(band.maximum) || band.minimum < 1 || band.maximum < band.minimum
    ) {
      errors.push("book-profile.json: thread_planning_band requires positive ordered minimum and maximum integers");
    } else if (threads.length < band.minimum || threads.length > band.maximum) {
      validThreadException(
        profile,
        expectedHashes,
        leadIdentity,
        release,
        errors,
        `thread count ${threads.length} outside approved planning band ${band.minimum}–${band.maximum}`,
      );
    }
  }
  return { threads, threadIds, threadNames, roots, maxDepth, topLevelCount };
}

function validateVisuals({ visualInventory, sourceManifest, imageManifest, imageHash, manifestIds, claimIds, release, errors }) {
  requireSchemaOne(visualInventory, "visual-inventory.json", errors);
  if (visualInventory?.image_manifest_sha256 !== imageHash) errors.push("visual-inventory.json: image manifest hash drift");
  const units = Array.isArray(visualInventory?.units) ? visualInventory.units : [];
  const unitIds = units.map((unit) => unit?.source_unit_id);
  for (const duplicate of duplicateValues(unitIds)) errors.push(`visual-inventory.json: duplicate source unit ${duplicate}`);
  for (const id of manifestIds) if (!unitIds.includes(id)) errors.push(`visual-inventory.json: missing source unit ${id}`);
  for (const id of unitIds) if (!manifestIds.includes(id)) errors.push(`visual-inventory.json: unknown source unit ${id}`);

  const candidates = Array.isArray(visualInventory?.candidates) ? visualInventory.candidates : [];
  const candidateIds = candidates.map((candidate) => candidate?.visual_id);
  for (const duplicate of duplicateValues(candidateIds)) errors.push(`visual-inventory.json: duplicate visual candidate ${duplicate}`);
  const candidateById = new Map(candidates.map((candidate) => [candidate.visual_id, candidate]));
  const sourceCandidateById = new Map((sourceManifest?.candidates ?? []).map((candidate) => [candidate.id, candidate]));
  const imagesByPath = new Map((imageManifest?.files ?? []).map((file) => [file.path, file]));

  for (const unit of units) {
    if (!Array.isArray(unit?.candidate_ids)) errors.push(`visual-inventory.json: ${unit?.source_unit_id} candidate_ids must be an array`);
    for (const duplicate of duplicateValues(unit?.candidate_ids ?? [])) errors.push(`visual-inventory.json: ${unit.source_unit_id} has duplicate candidate ${duplicate}`);
    for (const id of unit?.candidate_ids ?? []) {
      const candidate = candidateById.get(id);
      if (!candidate) errors.push(`visual-inventory.json: ${unit.source_unit_id} references unknown visual candidate ${id}`);
      else if (candidate.source_unit_id !== unit.source_unit_id) errors.push(`visual-inventory.json: ${id} source unit mismatch`);
    }
    if (unit.visually_essential === true && (unit.candidate_ids ?? []).length === 0) {
      errors.push(`visual-inventory.json: visually essential source unit ${unit.source_unit_id} has neither a selected visual nor explicit reasoned exclusion`);
    }
    if (typeof unit?.visually_essential !== "boolean" || !meaningful(unit?.rationale)) {
      errors.push(`visual-inventory.json: ${unit?.source_unit_id} needs an essentiality decision and rationale`);
    }
  }

  for (const candidate of candidates) {
    const label = candidate?.visual_id || "unnamed visual";
    if (!manifestIds.includes(candidate?.source_unit_id)) errors.push(`visual-inventory.json: ${label} has unknown source unit`);
    if (!Number.isSafeInteger(candidate?.source_order) || candidate.source_order < 1) errors.push(`visual-inventory.json: ${label} requires positive source_order`);
    if (!meaningful(candidate?.argumentative_role)) errors.push(`visual-inventory.json: ${label} requires an argumentative role`);
    for (const id of candidate?.target_claim_ids ?? []) if (!claimIds.includes(id)) errors.push(`visual-inventory.json: ${label} references unknown claim ID ${id}`);
    if (candidate.disposition === "excluded") {
      if (!meaningful(candidate.exclusion_reason)) errors.push(`visual-inventory.json: ${label} exclusion requires a specific reason`);
      continue;
    }
    if (candidate.disposition !== "selected") {
      errors.push(`visual-inventory.json: ${label} must be selected or have an explicit reasoned exclusion`);
      continue;
    }
    if (!meaningful(candidate.selected_asset) || !imagesByPath.has(candidate.selected_asset)) {
      errors.push(`visual-inventory.json: ${label} selected asset is absent from the image manifest`);
    } else if (imagesByPath.get(candidate.selected_asset).publishable !== true) {
      errors.push(`visual-inventory.json: ${label} selected asset is not publishable`);
    }
    if (candidate.rights_decision?.status !== "approved" || !meaningful(candidate.rights_decision?.basis)) {
      errors.push(`visual-inventory.json: ${label} selected public material requires approved rights evidence`);
    }
    const expectedScope = PUBLICATION_SCOPE[candidate.publication_kind];
    if (!expectedScope || candidate.authorization_scope !== expectedScope) {
      errors.push(`visual-inventory.json: ${label} authorization scope does not match publication kind`);
    } else {
      const sourceCandidate = sourceCandidateById.get(candidate.candidate_id);
      if (!sourceCandidate) errors.push(`visual-inventory.json: ${label} references unknown source candidate ${candidate.candidate_id}`);
      else if (release && sourceCandidate.authorization_scopes?.[expectedScope]?.status !== "approved") {
        errors.push(`visual-inventory.json: ${label} ${expectedScope} authorization is not approved`);
      }
    }
  }
  const selectedAssets = new Set(candidates
    .filter((candidate) => candidate.disposition === "selected" && meaningful(candidate.selected_asset))
    .map((candidate) => candidate.selected_asset));
  for (const image of imageManifest?.files ?? []) {
    if (image?.publishable !== true || selectedAssets.has(image.path)) continue;
    const label = image?.path || "unnamed asset";
    const expectedScope = PUBLICATION_SCOPE[image?.publication_kind];
    if (!expectedScope || image.authorization_scope !== expectedScope) {
      errors.push(`image-manifest.json: cover-only/unselected publishable asset ${label} requires a valid publication_kind and matching authorization_scope`);
      continue;
    }
    const sourceCandidate = sourceCandidateById.get(image.source_candidate_id);
    if (!sourceCandidate) {
      errors.push(`image-manifest.json: cover-only/unselected publishable asset ${label} references unknown source candidate ${String(image.source_candidate_id)}`);
    } else if (release && sourceCandidate.authorization_scopes?.[expectedScope]?.status !== "approved") {
      errors.push(`image-manifest.json: cover-only/unselected publishable asset ${label} ${expectedScope} authorization is not approved`);
    }
  }
  return { candidates, selected: candidates.filter((candidate) => candidate.disposition === "selected") };
}

function validateWelcome({
  config,
  profile,
  graph,
  acceptedClaimIds,
  leadIdentity,
  separationExceptionValid,
  release,
  errors,
}) {
  const paths = Array.isArray(config?.welcome?.reading_paths) ? config.welcome.reading_paths : [];
  const approved = paths.filter((path) => path?.status === "approved");
  const minimum = Math.max(7, Number.isSafeInteger(profile?.welcome_path_minimum) ? profile.welcome_path_minimum : 7);
  if (approved.length < minimum) errors.push(`book-config.json: at least ${minimum} approved Welcome paths are required`);
  const pathIds = paths.map((path) => path?.path_id);
  for (const duplicate of duplicateValues(pathIds)) errors.push(`book-config.json: duplicate Welcome path ${duplicate}`);
  const knownThreads = new Set(graph.threads.filter((thread) => thread.approval_status === "approved").map((thread) => thread.thread_name));
  for (const path of paths) {
    const label = path?.path_id || "unnamed Welcome path";
    if (path.status !== "approved") errors.push(`book-config.json: ${label} is an unapproved Welcome path`);
    if (!meaningful(path.rationale)) errors.push(`book-config.json: ${label} requires a rationale`);
    if (!Array.isArray(path.representative_claim_ids) || path.representative_claim_ids.length === 0) {
      errors.push(`book-config.json: ${label} requires representative claim IDs`);
    }
    for (const duplicate of duplicateValues(path.representative_claim_ids ?? [])) errors.push(`book-config.json: ${label} has duplicate claim ID ${duplicate}`);
    for (const id of path.representative_claim_ids ?? []) if (!acceptedClaimIds.includes(id)) errors.push(`book-config.json: ${label} references unknown or unapproved claim ID ${id}`);
    if (!Array.isArray(path.items) || path.items.length === 0) errors.push(`book-config.json: ${label} requires reading-path items`);
    for (const item of path.items ?? []) {
      if (!knownThreads.has(item?.thread)) errors.push(`book-config.json: ${label} references invalid or unapproved thread ${item?.thread}`);
      if (!meaningful(item?.description)) errors.push(`book-config.json: ${label} item requires a description`);
    }
  }
  if (config?.root_thread !== graph.roots[0]?.thread_name || !paths.some((path) => path?.items?.some((item) => item.thread === graph.roots[0]?.thread_name))) {
    errors.push("book-config.json: approved Welcome paths must include the exact root thread");
  }
  const pathsFingerprint = hashObject(paths);
  if (config?.welcome?.paths_fingerprint !== pathsFingerprint) errors.push("book-config.json: Welcome paths fingerprint mismatch");
  const distinctness = config?.welcome?.semantic_distinctness_review;
  validateApproval(distinctness, "book-config.json: Welcome semantic distinctness review", {
    errors,
    release,
    differentFrom: separationExceptionValid ? null : leadIdentity,
    notBefore: null,
    requireMethod: true,
  });
  if ((release || distinctness?.status === "approved") && distinctness?.reviewed_paths_sha256 !== pathsFingerprint) {
    errors.push("book-config.json: Welcome semantic distinctness review hash mismatch");
  }
  return { paths, approved, pathsFingerprint };
}

function sameStringSet(left, right) {
  if (left.size !== right.size) return false;
  return [...left].every((value) => right.has(value));
}

function decoderSourceFiles(record, kind) {
  const evidence = kind === "concept"
    ? record?.key_examples ?? []
    : [...(record?.points ?? []), ...(record?.concrete_anchors ?? [])];
  return new Set(evidence.map((item) => item?.source?.file).filter(nonBlank));
}

function sectionRecordsHash(files) {
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.name);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function canonicalDecoderRecords(records, {
  idField,
  kind,
  errors,
}) {
  const byId = new Map();
  const idsByName = new Map();
  for (const record of records) {
    const id = record?.[idField];
    const name = record?.name;
    if (!meaningful(id) || !meaningful(name)) {
      errors.push(`decoder sections: every ${kind} record requires ${idField} and name`);
      continue;
    }
    const existing = byId.get(id);
    if (existing && existing.name !== name) {
      errors.push(`decoder sections: ${idField} ${id} has conflicting names ${existing.name} and ${name}`);
    } else if (!existing) {
      byId.set(id, { id, name, records: [] });
    }
    byId.get(id)?.records.push(record);
    const nameIds = idsByName.get(name) ?? new Set();
    nameIds.add(id);
    idsByName.set(name, nameIds);
  }
  for (const [name, ids] of idsByName) {
    if (ids.size > 1) {
      errors.push(`decoder sections: ${kind} ${name} has multiple stable IDs (${[...ids].sort().join(", ")})`);
    }
  }
  return byId;
}

// Stage: sections-authored — canonical decoder section records exist and
// reconcile exactly with the accepted claims and covered concepts.
export function stageSectionsAuthored({
  buildDirectory,
  acceptedClaims,
  claimLedger,
  coverage,
  graph,
  manifestById,
}, errors) {
  const sectionsDirectory = join(buildDirectory, "sections");
  if (!existsSync(sectionsDirectory)) {
    errors.push("decoder sections are required for release (book-build/sections)");
    return { sectionHash: null, conceptRecords: new Map(), threadRecords: new Map() };
  }
  const sectionFiles = readdirSync(sectionsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((left, right) => left.name.localeCompare(right.name, "en"))
    .map((entry) => {
      const path = join(sectionsDirectory, entry.name);
      const bytes = readFileSync(path);
      let value;
      try {
        value = JSON.parse(bytes.toString("utf8"));
      } catch (error) {
        errors.push(`decoder sections: ${entry.name} is invalid JSON (${error.message})`);
        value = {};
      }
      return { name: entry.name, bytes, value };
    });
  if (sectionFiles.length === 0) {
    errors.push("decoder sections are required for release (no section JSON found)");
  }
  const sectionHash = sectionRecordsHash(sectionFiles);
  const conceptRecords = canonicalDecoderRecords(
    sectionFiles.flatMap((file) => file.value?.concepts ?? []),
    { idField: "concept_id", kind: "concept", errors },
  );
  const threadRecords = canonicalDecoderRecords(
    sectionFiles.flatMap((file) => file.value?.threads ?? []),
    { idField: "claim_id", kind: "thread", errors },
  );

  const acceptedClaimIds = new Set(acceptedClaims.map((claim) => claim.claim_id));
  const claimById = new Map((claimLedger?.claims ?? []).map((claim) => [claim.claim_id, claim]));
  const graphByClaim = new Map(graph.threads.map((thread) => [thread.claim_id, thread]));
  const graphByThreadId = new Map(graph.threads.map((thread) => [thread.thread_id, thread]));
  for (const claim of acceptedClaims) {
    const canonicalRecord = threadRecords.get(claim.claim_id);
    if (!canonicalRecord) {
      errors.push(`accepted claim ${claim.claim_id} requires exactly one canonical decoder record`);
      continue;
    }
    const graphThread = graphByClaim.get(claim.claim_id);
    if (graphThread && canonicalRecord.name !== graphThread.thread_name) {
      errors.push(`accepted claim ${claim.claim_id} decoder name must match thread-skeleton.json (${graphThread.thread_name})`);
    }
    const expectedParent = graphThread?.parent_thread_id
      ? graphByThreadId.get(graphThread.parent_thread_id)?.thread_name
      : null;
    for (const record of canonicalRecord.records) {
      const actualParent = record.parent ?? null;
      if (actualParent !== expectedParent) {
        errors.push(`accepted claim ${claim.claim_id} decoder parent must match thread-skeleton.json (${expectedParent ?? "root"})`);
      }
      const expectedRole = graphThread?.depth === 1
        ? new Set(["root"])
        : graphThread?.depth === 2
          ? new Set(["major"])
          : new Set(["supporting", "leaf"]);
      if (!expectedRole.has(record.decoder_role)) {
        errors.push(`accepted claim ${claim.claim_id} decoder_role is inconsistent with thread-skeleton.json depth`);
      }
    }
    const expectedSources = new Set(
      (claimById.get(claim.claim_id)?.evidence ?? [])
        .map((entry) => manifestById.get(entry.source_unit_id)?.path)
        .filter(nonBlank),
    );
    const actualSources = new Set(
      canonicalRecord.records.flatMap((record) => [...decoderSourceFiles(record, "thread")]),
    );
    if (!sameStringSet(actualSources, expectedSources)) {
      errors.push(`accepted claim ${claim.claim_id} decoder source binding does not match claim-ledger.json`);
    }
  }
  for (const id of threadRecords.keys()) {
    if (!acceptedClaimIds.has(id)) {
      errors.push(`decoder sections: thread ${id} is not an accepted claim in claim-ledger.json`);
    }
  }

  const expectedConceptSources = new Map();
  for (const unit of coverage) {
    const path = manifestById.get(unit?.source_unit_id)?.path;
    for (const name of unit?.concepts ?? []) {
      if (!meaningful(name) || !path) continue;
      const sources = expectedConceptSources.get(name) ?? new Set();
      sources.add(path);
      expectedConceptSources.set(name, sources);
    }
  }
  const conceptByName = new Map([...conceptRecords.values()].map((record) => [record.name, record]));
  for (const [name, expectedSources] of expectedConceptSources) {
    const canonicalRecord = conceptByName.get(name);
    if (!canonicalRecord) {
      errors.push(`covered concept ${name} requires exactly one canonical decoder record`);
      continue;
    }
    const actualSources = new Set(
      canonicalRecord.records.flatMap((record) => [...decoderSourceFiles(record, "concept")]),
    );
    if (!sameStringSet(actualSources, expectedSources)) {
      errors.push(`concept ${name} decoder source binding does not match coverage-ledger.json`);
    }
  }
  for (const record of conceptRecords.values()) {
    if (!expectedConceptSources.has(record.name)) {
      errors.push(`decoder sections: concept ${record.name} is absent from coverage-ledger.json`);
    }
  }
  return { sectionHash, conceptRecords, threadRecords };
}

// Stage: decoder-accepted — a passed decoder-acceptance rubric is bound to
// the exact current section records and rendered note bytes.
export function stageDecoderAccepted({
  bookDirectory,
  buildDirectory,
  conceptRecords,
  threadRecords,
  sectionHash,
}, errors) {
  const validationReport = loadJson(
    join(buildDirectory, "validation-report.json"),
    "validation-report.json",
    errors,
  ).value;
  const acceptance = validationReport?.decoder_acceptance;
  if (validationReport?.status !== "passed") {
    errors.push("validation-report.json: mechanical validation status must be passed");
  }
  if (!record(acceptance) || acceptance.rubric_version !== 1 || acceptance.status !== "passed") {
    errors.push("validation-report.json: passed decoder_acceptance rubric version 1 is required");
  }
  if (acceptance?.section_records_sha256 !== sectionHash) {
    errors.push("validation-report.json: decoder acceptance section-record hash mismatch");
  }
  const acceptanceNotes = Array.isArray(acceptance?.notes) ? acceptance.notes : [];
  const acceptanceByKey = new Map();
  for (const note of acceptanceNotes) {
    const key = `${note?.kind}:${note?.id}`;
    if (acceptanceByKey.has(key)) {
      errors.push(`validation-report.json: duplicate decoder acceptance for ${note?.id}`);
    } else {
      acceptanceByKey.set(key, note);
    }
  }
  const expectedAcceptance = [
    ...[...conceptRecords.values()].map((record) => ({
      kind: "concept",
      id: record.id,
      name: record.name,
      dimensions: ["definition", "operation", "source_grounding", "boundaries", "book_role"],
    })),
    ...[...threadRecords.values()].map((record) => ({
      kind: "thread",
      id: record.id,
      name: record.name,
      dimensions: ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"],
    })),
  ];
  const expectedKeys = new Set(expectedAcceptance.map((item) => `${item.kind}:${item.id}`));
  const notesRoot = join(bookDirectory, "notes");
  for (const expected of expectedAcceptance) {
    const key = `${expected.kind}:${expected.id}`;
    const note = acceptanceByKey.get(key);
    if (!note) {
      errors.push(`validation-report.json: ${expected.id} requires exactly one decoder acceptance record`);
      continue;
    }
    const expectedPath = `${expected.kind === "concept" ? "concepts" : "threads"}/${expected.name}.md`;
    if (note.path !== expectedPath) {
      errors.push(`validation-report.json: ${expected.id} acceptance path must be ${expectedPath}`);
      continue;
    }
    const notePath = resolve(notesRoot, note.path);
    if (!notePath.startsWith(`${notesRoot}/`) || !existsSync(notePath)) {
      errors.push(`validation-report.json: ${expected.id} accepted note is missing or unsafe`);
    } else if (note.note_sha256 !== sha256(readFileSync(notePath))) {
      errors.push(`validation-report.json: ${expected.id} note hash mismatch`);
    }
    if (note.disposition !== "accepted") {
      errors.push(`validation-report.json: ${expected.id} decoder disposition must be accepted`);
    }
    const dimensions = Array.isArray(note.dimensions) ? note.dimensions : [];
    for (const duplicate of duplicateValues(
      dimensions.map((entry) => entry?.dimension),
    )) {
      errors.push(`validation-report.json: ${expected.id} has duplicate decoder dimension ${duplicate}`);
    }
    const byDimension = new Map(dimensions.map((entry) => [entry?.dimension, entry]));
    for (const dimension of expected.dimensions) {
      const score = byDimension.get(dimension);
      if (score?.score !== 2 || !meaningful(score?.rationale)) {
        errors.push(`validation-report.json: ${expected.id} ${dimension} requires score 2 with a meaningful rationale`);
      }
    }
    for (const dimension of byDimension.keys()) {
      if (!expected.dimensions.includes(dimension)) {
        errors.push(`validation-report.json: ${expected.id} has unknown decoder dimension ${dimension}`);
      }
    }
  }
  for (const [key, note] of acceptanceByKey) {
    if (!expectedKeys.has(key)) {
      errors.push(`validation-report.json: unexpected decoder acceptance ${note?.id}`);
    }
  }
  return { concepts: conceptRecords.size, threads: threadRecords.size };
}

// Lenient canonical context: stages own their missing-artifact errors so a
// milestone derivation can name the first blocked boundary precisely.
export function loadCanonicalContext({ book }) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const values = {};
  const hashes = {};
  const missing = new Set();
  const loadProblems = {};
  for (const [key, filename] of Object.entries(REQUIRED_FILES)) {
    const path = join(buildDirectory, filename);
    if (!existsSync(path)) {
      values[key] = null;
      hashes[key] = null;
      missing.add(key);
      continue;
    }
    const bytes = readFileSync(path);
    hashes[key] = sha256(bytes);
    try {
      const parsed = JSON.parse(bytes.toString("utf8"));
      if (!record(parsed)) {
        values[key] = null;
        (loadProblems[key] ??= []).push(`${filename}: artifact must be a JSON object`);
      } else {
        values[key] = parsed;
      }
    } catch (error) {
      values[key] = null;
      (loadProblems[key] ??= []).push(`${filename}: artifact is not valid JSON (${error.message})`);
    }
  }
  const imageManifestPath = join(bookDirectory, "image-manifest.json");
  const imageManifest = existsSync(imageManifestPath)
    ? (() => {
      const bytes = readFileSync(imageManifestPath);
      try {
        return { value: JSON.parse(bytes.toString("utf8")), sha256: sha256(bytes) };
      } catch {
        return { value: null, sha256: sha256(bytes), malformed: true };
      }
    })()
    : { value: null, sha256: null, missing: true };
  return { bookDirectory, buildDirectory, values, hashes, missing, loadProblems, imageManifest };
}

export function drainLoadProblems(context, keys, errors) {
  for (const key of keys) {
    for (const problem of context.loadProblems[key] ?? []) errors.push(problem);
  }
}

export function requirePresent(context, keys, errors) {
  for (const key of keys) {
    if (context.missing.has(key)) {
      errors.push(`${REQUIRED_FILES[key]}: required artifact is missing (${join(context.buildDirectory, REQUIRED_FILES[key])})`);
    }
  }
}

function schemaProblems(value, filename, definition, errors, prefix) {
  if (value === null || value === undefined) return;
  for (const problem of validateSchema(value, {$ref: `#/$defs/${definition}`}, LEDGER_SCHEMA)) {
    errors.push(prefix === undefined
      ? `${filename}: schema: ${problem}`
      : `${filename}: schema: ${prefix}: ${problem}`);
  }
}

// Stage: graph-approved — claims, planning profile, approvals, and the
// approved thread graph over accepted claims.
export function stageGraphApproved(context, { mapped, coverage, release }) {
  const { values, hashes, buildDirectory } = context;
  const errors = [];
  requirePresent(context, ["claimLedger", "threadSkeleton", "bookProfile"], errors);
  drainLoadProblems(context, ["claimLedger", "threadSkeleton", "bookProfile"], errors);
  schemaProblems(values.claimLedger, "claim-ledger.json", "claimLedger", errors);
  schemaProblems(values.threadSkeleton, "thread-skeleton.json", "threadSkeleton", errors);
  schemaProblems(values.bookProfile, "book-profile.json", "bookProfile", errors);
  for (const [key, label] of [
    ["claimLedger", "claim-ledger.json"],
    ["threadSkeleton", "thread-skeleton.json"],
    ["bookProfile", "book-profile.json"],
  ]) {
    if (values[key] !== null) {
      requireHashBinding(values[key], label, hashes.sourceManifest, values.sourceManifest?.corpus_sha256, errors);
    }
  }
  const claim = validateClaims({
    claimLedger: values.claimLedger,
    coverage,
    manifestById: mapped.manifestById,
    manifestIds: mapped.manifestIds,
    sourceDirectory: join(buildDirectory, "source-private"),
    release,
    errors,
  });

  const profileFingerprint = hashObject(planningCore(values.bookProfile));
  if (values.bookProfile?.profile_fingerprint !== profileFingerprint) errors.push("book-profile.json: planning profile fingerprint mismatch");
  if (values.bookProfile?.thread_planning_band === null && values.bookProfile?.thread_exception === null) {
    errors.push("book-profile.json: thread_planning_band or thread_exception is required");
  }
  if (!meaningful(values.bookProfile?.adaptive_depth_rationale)) errors.push("book-profile.json: adaptive_depth_rationale is required");
  if (!record(values.bookProfile?.source_scale) || !meaningful(values.bookProfile?.source_scale?.classification)) errors.push("book-profile.json: source_scale is required");
  const substantiveUnitCount = (values.sourceManifest?.files ?? [])
    .filter((unit) => unit?.classification === "substantive").length;
  if (values.bookProfile?.source_scale?.substantive_unit_count !== substantiveUnitCount) {
    errors.push(`book-profile.json: source_scale substantive_unit_count must match manifest (${substantiveUnitCount})`);
  }
  if (
    Number.isSafeInteger(values.sourceManifest?.word_count) &&
    values.bookProfile?.source_scale?.word_count !== values.sourceManifest.word_count
  ) {
    errors.push("book-profile.json: source_scale word_count must match the finalized source manifest");
  }

  const expectedHashes = {
    source_manifest: hashes.sourceManifest,
    source_unit_map: hashes.sourceUnitMap,
    coverage_ledger: hashes.coverageLedger,
    claim_ledger: hashes.claimLedger,
    thread_skeleton: hashes.threadSkeleton,
    visual_inventory: hashes.visualInventory,
    image_manifest: context.imageManifest.sha256,
    profile_fingerprint: profileFingerprint,
  };
  const generatedAt = approvalTime(values.bookProfile?.generated_at);
  const leadIdentity = values.bookProfile?.editorial_approval?.reviewer?.identity;
  const reviewIdentities = {
    editorial: leadIdentity,
    independent: values.bookProfile?.independent_approval?.reviewer?.identity,
    coverage: values.coverageLedger?.aggregate_review?.reviewer?.identity,
    distinctness: values.claimLedger?.semantic_distinctness_review?.reviewer?.identity,
    welcome: values.bookConfig?.welcome?.semantic_distinctness_review?.reviewer?.identity,
  };
  const hasOverlap = Object.values(reviewIdentities)
    .slice(1)
    .some((identity) => meaningful(leadIdentity) && identity === leadIdentity);
  const exceptionPresent = values.bookProfile?.reviewer_separation_exception !== undefined
    && values.bookProfile?.reviewer_separation_exception !== null;
  let separationExceptionValid = false;
  if (hasOverlap || exceptionPresent) {
    separationExceptionValid = validateReviewerSeparationException(
      values.bookProfile?.reviewer_separation_exception,
      {
        bookId: values.sourceManifest?.presentation_id,
        errors,
        expectedHashes,
        generatedAt,
        reviewIdentities,
      },
    );
    if (!hasOverlap && exceptionPresent) {
      errors.push("book-profile.json: reviewer separation exception: exception is allowed only for actual same-person review");
      separationExceptionValid = false;
    }
  }
  validateApproval(values.bookProfile?.editorial_approval, "book-profile.json: editorial approval", {
    errors, release, notBefore: generatedAt, expectedHashes,
  });
  validateApproval(values.bookProfile?.independent_approval, "book-profile.json: independent approval", {
    errors,
    release,
    differentFrom: separationExceptionValid ? null : leadIdentity,
    notBefore: generatedAt,
    expectedHashes,
  });
  validateApproval(values.coverageLedger?.aggregate_review, "coverage-ledger.json: aggregate review", {
    errors, release, differentFrom: separationExceptionValid ? null : leadIdentity, notBefore: null,
  });
  validateApproval(values.claimLedger?.semantic_distinctness_review, "claim-ledger.json: semantic distinctness review", {
    errors,
    release,
    differentFrom: separationExceptionValid ? null : leadIdentity,
    notBefore: null,
    requireMethod: true,
  });

  const graph = validateGraph({
    threadSkeleton: values.threadSkeleton,
    acceptedClaims: claim.acceptedClaims,
    conceptNames: new Set(coverage.flatMap((unit) => unit?.concepts ?? [])),
    profile: values.bookProfile,
    expectedHashes,
    release,
    errors,
  });
  return {
    errors,
    claim,
    graph,
    profileFingerprint,
    expectedHashes,
    leadIdentity,
    separationExceptionValid,
  };
}

// Stage: private-authoring-complete — visual obligations, identity, and
// approved Welcome paths over the completed editorial graph.
export function stageAuthoringComplete(context, {
  claim,
  graph,
  leadIdentity,
  separationExceptionValid,
  release,
}) {
  const { values, hashes, bookDirectory } = context;
  const errors = [];
  requirePresent(context, ["visualInventory", "bookConfig"], errors);
  drainLoadProblems(context, ["visualInventory", "bookConfig"], errors);
  if (context.imageManifest.missing || context.imageManifest.malformed) {
    errors.push(`image-manifest.json: required artifact is missing (${join(bookDirectory, "image-manifest.json")})`);
  }
  schemaProblems(values.visualInventory, "visual-inventory.json", "visualInventory", errors);
  if (values.visualInventory !== null) {
    requireHashBinding(values.visualInventory, "visual-inventory.json", hashes.sourceManifest, values.sourceManifest?.corpus_sha256, errors);
  }
  if (values.bookProfile?.image_manifest_sha256 !== context.imageManifest.sha256) errors.push("book-profile.json: image manifest hash drift");
  const visual = validateVisuals({
    visualInventory: values.visualInventory,
    sourceManifest: values.sourceManifest,
    imageManifest: context.imageManifest.value,
    imageHash: context.imageManifest.sha256,
    manifestIds: context.values.sourceManifest?.files?.map((unit) => unit?.source_unit_id) ?? [],
    claimIds: claim.claimIds,
    release,
    errors,
  });
  const welcome = validateWelcome({
    config: values.bookConfig,
    profile: values.bookProfile,
    graph,
    acceptedClaimIds: claim.acceptedClaims.map((entry) => entry.claim_id),
    leadIdentity,
    separationExceptionValid,
    release,
    errors,
  });
  schemaProblems(values.bookConfig?.welcome, "book-config.json", "approvedWelcome", errors, "welcome");
  return { errors, visual, welcome };
}

// Deterministic inventory hash over the rendered notes tree.
export function notesInventoryHash(bookDirectory) {
  const notesRoot = join(bookDirectory, "notes");
  if (!existsSync(notesRoot)) return null;
  const hash = createHash("sha256");
  const walk = (directory, prefix) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name, "en"))) {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      const path = join(directory, entry.name);
      hash.update(relative);
      hash.update("\0");
      if (entry.isDirectory()) {
        walk(path, relative);
      } else if (entry.isFile()) {
        const bytes = readFileSync(path);
        hash.update(String(bytes.byteLength));
        hash.update("\0");
        hash.update(sha256(bytes));
      }
      hash.update("\0");
    }
  };
  walk(notesRoot, "");
  return hash.digest("hex");
}

function closureFinding(contract, path, sha256Value, detail) {
  return {contract, path, sha256: sha256Value, detail};
}

// Stage: release-eligible closure gates. Each gate emits a structured
// finding naming the contract, affected path, and hash.
export function stageReleaseClosure(context) {
  const errors = [];
  const findings = [];

  const quoteReviewPath = join(context.buildDirectory, "quote-review.json");
  const expectedNotesHash = notesInventoryHash(context.bookDirectory);
  let unusedQuotationAuthority = false;
  if (existsSync(quoteReviewPath)) {
    try {
      const quoteReview = JSON.parse(readFileSync(quoteReviewPath, "utf8"));
      const audit = quoteReview?.audit;
      const policy = quoteReview?.public_quote_policy;
      const reviewedAt = approvalTime(policy?.reviewed_at);
      const auditedAt = approvalTime(audit?.audited_at);
      unusedQuotationAuthority =
        audit?.status === "passed" && audit?.release === true &&
        audit?.notes_inventory_sha256 === expectedNotesHash && audit?.quote_count === 0 &&
        audit?.hard_failures === 0 && audit?.unresolved_warnings === 0 &&
        policy?.schema_version === 1 && policy?.mode === "paraphrase_only_no_source_quotations" &&
        policy?.status === "approved" && meaningful(policy?.reviewer?.identity) &&
        meaningful(policy?.reviewer?.role) && meaningful(policy?.rationale) &&
        reviewedAt !== null && reviewedAt <= Date.now() && auditedAt !== null && auditedAt <= Date.now() &&
        policy?.notes_inventory_sha256 === expectedNotesHash && policy?.quote_count === 0 &&
        policy?.inline_quoted_spans === 0 && policy?.unmarked_verbatim_runs === 0;
    } catch {
      unusedQuotationAuthority = false;
    }
  }

  // quotation-publication: approved authority is required when source wording
  // is public. A pending scope may remain unused only with a current, reviewed
  // zero-quotation audit bound to the exact public notes inventory.
  for (const candidate of context.values.sourceManifest?.candidates ?? []) {
    const status = candidate?.authorization_scopes?.quotation_publication?.status;
    if (status !== "approved" && !(status === "pending" && unusedQuotationAuthority)) {
      const detail = `quotation-publication: candidate ${String(candidate?.id ?? "unknown")} authorization is ${String(status ?? "missing")}; approved is required for release`;
      errors.push(detail);
      findings.push(closureFinding("quotation-publication", candidate?.path ?? null, candidate?.sha256 ?? null, detail));
    }
  }

  // quote-review: a current passed release audit bound to the exact notes tree.
  if (!existsSync(quoteReviewPath)) {
    const detail = "quote-review.json: a passed release audit outcome is required";
    errors.push(detail);
    findings.push(closureFinding("quote-review", "book-build/quote-review.json", null, detail));
  } else {
    try {
      const review = JSON.parse(readFileSync(quoteReviewPath, "utf8"));
      const audit = review?.audit;
      if (
        audit?.status !== "passed" ||
        audit?.release !== true ||
        typeof audit?.notes_inventory_sha256 !== "string" ||
        audit.notes_inventory_sha256 !== expectedNotesHash
      ) {
        const detail = "quote-review.json: audit outcome is not a current passed release audit of this notes tree";
        errors.push(detail);
        findings.push(closureFinding("quote-review", "book-build/quote-review.json", null, detail));
      }
    } catch (error) {
      const detail = `quote-review.json: audit outcome is unreadable (${error.message})`;
      errors.push(detail);
      findings.push(closureFinding("quote-review", "book-build/quote-review.json", null, detail));
    }
  }

  // public-identity: the published identity is exactly the reviewed identity.
  const configMeta = context.values.bookConfig?.meta;
  const metaPath = join(context.bookDirectory, "meta.json");
  let rootMeta = null;
  if (existsSync(metaPath)) {
    try {
      rootMeta = JSON.parse(readFileSync(metaPath, "utf8"));
    } catch {
      rootMeta = null;
    }
  }
  const identityProblems = [];
  if (!rootMeta) identityProblems.push("root meta.json is missing or unreadable");
  if (!meaningful(configMeta?.title)) identityProblems.push("book-config meta.title must be meaningful");
  if (!Array.isArray(configMeta?.authors) || configMeta.authors.length === 0 || !configMeta.authors.every(meaningful)) {
    identityProblems.push("book-config meta.authors must list at least one named author");
  }
  if (!meaningful(configMeta?.description)) identityProblems.push("book-config meta.description must be meaningful");
  if (rootMeta && (rootMeta.id !== configMeta?.id || rootMeta.title !== configMeta?.title)) {
    identityProblems.push("root meta.json identity does not match the reviewed book-config identity");
  }
  if (identityProblems.length > 0) {
    const detail = `public-identity: ${identityProblems.join("; ")}`;
    errors.push(detail);
    findings.push(closureFinding("public-identity", "meta.json", null, detail));
  }

  // decoder-realization: acceptance carries explicit human review provenance.
  let acceptance = null;
  const reportPath = join(context.buildDirectory, "validation-report.json");
  if (existsSync(reportPath)) {
    try {
      acceptance = JSON.parse(readFileSync(reportPath, "utf8"))?.decoder_acceptance;
    } catch {
      acceptance = null;
    }
  }
  const review = acceptance?.review;
  const realizationProblems = [];
  if (review?.method !== "human_decoder_review") {
    realizationProblems.push("acceptance must record method human_decoder_review");
  }
  if (!record(review?.reviewer) || !meaningful(review?.reviewer?.identity) || !meaningful(review?.reviewer?.role)) {
    realizationProblems.push("acceptance must record a named reviewer with a role");
  }
  const reviewedAt = approvalTime(review?.reviewed_at);
  if (reviewedAt === null || reviewedAt > Date.now()) {
    realizationProblems.push("acceptance must record a valid non-future reviewed_at");
  }
  if (realizationProblems.length > 0) {
    const detail = `decoder-realization: ${realizationProblems.join("; ")}`;
    errors.push(detail);
    findings.push(closureFinding("decoder-realization", "book-build/validation-report.json", null, detail));
  }

  // welcome-closure is enforced by validateWelcome under release strictness.
  return { errors, findings };
}

export function validateLedgers({ book, release = false }) {
  const context = loadCanonicalContext({ book });
  const { bookDirectory, buildDirectory, values, hashes } = context;
  const errors = [];

  // Stage: mapped — source manifest and unit map reconcile exactly.
  requirePresent(context, ["sourceManifest", "sourceUnitMap"], errors);
  drainLoadProblems(context, ["sourceManifest", "sourceUnitMap"], errors);
  schemaProblems(values.sourceUnitMap, "source-unit-map.json", "sourceUnitMap", errors);
  if (values.sourceUnitMap !== null) {
    requireHashBinding(values.sourceUnitMap, "source-unit-map.json", hashes.sourceManifest, values.sourceManifest?.corpus_sha256, errors);
  }
  reconcileChapterMap(buildDirectory, values.sourceManifest, release, errors);
  const mapped = stageMapped(values, errors);
  const { manifestIds, manifestById } = mapped;

  // Stage: gap-accepted — reasoned, reviewed coverage for every unit.
  requirePresent(context, ["coverageLedger"], errors);
  drainLoadProblems(context, ["coverageLedger"], errors);
  schemaProblems(values.coverageLedger, "coverage-ledger.json", "coverageLedger", errors);
  if (values.coverageLedger !== null) {
    requireHashBinding(values.coverageLedger, "coverage-ledger.json", hashes.sourceManifest, values.sourceManifest?.corpus_sha256, errors);
  }
  reconcileConceptInventory(buildDirectory, values, release, errors);
  const gap = stageGapAccepted(values, mapped, errors);
  const { coverage } = gap;

  // Stage: graph-approved.
  const graphStage = stageGraphApproved(context, { mapped, coverage, release });
  errors.push(...graphStage.errors);
  const { claim, graph, profileFingerprint } = graphStage;

  // Release-only extras that precede section and acceptance evidence.
  validateLegacyHandoff(bookDirectory, buildDirectory, release, errors);
  if (release) {
    const canonicalImageManifest = loadJson(
      join(buildDirectory, "image-manifest.json"),
      "book-build/image-manifest.json",
      errors,
    ).value;
    if (
      canonicalImageManifest &&
      (canonicalImageManifest.schema_version !== 1 || !Array.isArray(canonicalImageManifest.files))
    ) {
      errors.push("book-build/image-manifest.json: must be a schema-version-1 manifest with files");
    }
  }

  // Stage: sections-authored and decoder-accepted (release evidence).
  let decoder = { concepts: 0, threads: 0, sectionHash: null };
  let closure = { errors: [], findings: [] };
  if (release) {
    const sections = stageSectionsAuthored({
      buildDirectory,
      acceptedClaims: claim.acceptedClaims,
      claimLedger: values.claimLedger,
      coverage,
      graph,
      manifestById,
    }, errors);
    decoder = stageDecoderAccepted({
      bookDirectory,
      buildDirectory,
      conceptRecords: sections.conceptRecords,
      threadRecords: sections.threadRecords,
      sectionHash: sections.sectionHash,
    }, errors);
    decoder.sectionHash = sections.sectionHash;
    closure = stageReleaseClosure(context);
    errors.push(...closure.errors);
  }

  // Stage: private-authoring-complete.
  const authoring = stageAuthoringComplete(context, {
    claim,
    graph,
    leadIdentity: graphStage.leadIdentity,
    separationExceptionValid: graphStage.separationExceptionValid,
    release,
  });
  errors.push(...authoring.errors);
  const { visual, welcome } = authoring;

  errors.sort((left, right) => left.localeCompare(right, "en"));
  return {
    schema_version: 1,
    book: bookDirectory,
    mode: release ? "release" : "draft",
    status: errors.length === 0 ? "passed" : "failed",
    errors,
    ...(release ? {closure: closure.findings} : {}),
    counts: {
      source_units: manifestIds.length,
      claims: claim.claims.length,
      accepted_claims: claim.acceptedClaims.length,
      threads: graph.threads.length,
      top_level_threads: graph.topLevelCount,
      hierarchy_depth: graph.maxDepth,
      visual_candidates: visual.candidates.length,
      selected_visuals: visual.selected.length,
      welcome_paths: welcome.paths.length,
      approved_welcome_paths: welcome.approved.length,
      decoder_concepts: decoder.concepts,
      decoder_threads: decoder.threads,
    },
    fingerprints: {
      source_manifest_sha256: hashes.sourceManifest,
      image_manifest_sha256: context.imageManifest.sha256,
      source_fingerprint: values.sourceManifest?.corpus_sha256,
      profile_fingerprint: profileFingerprint,
      welcome_paths_sha256: welcome.pathsFingerprint,
      decoder_sections_sha256: decoder.sectionHash,
    },
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const report = validateLedgers({ book: options.book, release: options.release });
    const output = `${JSON.stringify(report, null, 2)}\n`;
    if (options.report) {
      const reportPath = resolve(options.report);
      if (!isAbsolute(reportPath)) throw new Error("--report must resolve to an absolute path");
      writeFileSync(reportPath, output);
    }
    process.stdout.write(output);
    if (report.errors.length > 0) {
      for (const error of report.errors) console.error(`- ${error}`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`validate-ledgers: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
