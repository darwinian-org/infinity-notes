import {createHash} from "node:crypto";
import {basename} from "node:path";

export const LEGACY_ACCOUNTABLE_REVIEW_MODE = "single_accountable_human_v1";
export const ACCOUNTABLE_REVIEW_MODE = "single_accountable_human_v2";

export const LEGACY_ACCOUNTABLE_HUMAN_GATES = Object.freeze([
  "gap-accepted",
  "graph-approved",
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
]);
export const ACCOUNTABLE_HUMAN_GATES = Object.freeze([
  "graph-approved",
  "private-authoring-complete",
]);

const FABRICATED_IDENTITY = /(?:\bai\b|codex|chatgpt|assistant|language model|default reviewer|unknown|pending)/iu;
const PRESENTATION_ID = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const ATTEMPT_ID = /^[a-z0-9][a-z0-9-]{0,191}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const GENERIC_EVIDENCE = /^(?:looks? good|approved|lgtm|fine|passes?)\.?$/iu;
const POLICY_KEYS = [
  "schema_version", "kind", "mode", "presentation_id", "reviewer", "scope",
  "effective_at", "authorization",
];

function record(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonBlank(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function exactKeys(value, keys, label) {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unknown or missing fields`);
  }
}

function meaningfulEvidence(value) {
  return nonBlank(value) && value.trim().length >= 20 && !GENERIC_EVIDENCE.test(value.trim());
}

function validateAgentEnvelope(value, {
  label, kind, presentationId, attemptId, epoch, verifiedAt, now = new Date(),
}) {
  if (value.schema_version !== 1 || value.kind !== kind) {
    throw new Error(`${label} schema or kind is invalid`);
  }
  if (!PRESENTATION_ID.test(value.presentation_id ?? "")) {
    throw new Error(`${label} presentation identity is invalid`);
  }
  if (!ATTEMPT_ID.test(value.attempt_id ?? "") || !Number.isSafeInteger(value.epoch) || value.epoch < 1) {
    throw new Error(`${label} attempt and epoch are invalid`);
  }
  if (presentationId !== undefined && value.presentation_id !== presentationId) {
    throw new Error(`${label} presentation identity does not match canonical metadata`);
  }
  if (attemptId !== undefined && value.attempt_id !== attemptId) {
    throw new Error(`${label} attempt does not match accepted authority`);
  }
  if (epoch !== undefined && value.epoch !== epoch) {
    throw new Error(`${label} epoch does not match accepted authority`);
  }
  if (verifiedAt !== undefined && value.verified_at !== verifiedAt) {
    throw new Error(`${label} timestamp does not match accepted evidence`);
  }
  const timestamp = Date.parse(value.verified_at ?? "");
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(timestamp) || !Number.isFinite(nowMs) || timestamp > nowMs) {
    throw new Error(`${label} timestamp is invalid or future`);
  }
  if (value.status !== "passed" || !Array.isArray(value.blockers) || value.blockers.length !== 0) {
    throw new Error(`${label} cannot pass with blockers or a non-passed status`);
  }
}

export function validateCoverageVerificationRecord(value, context = {}) {
  const label = "coverage verification";
  exactKeys(value, ["schema_version", "kind", "presentation_id", "attempt_id", "epoch", "verified_at",
    "source_manifest_sha256", "source_unit_map_sha256", "coverage_ledger_sha256", "status", "blockers",
    "aggregate_rationale", "units"], label);
  validateAgentEnvelope(value, {...context, label, kind: "agent/coverage-verification"});
  for (const field of ["source_manifest_sha256", "source_unit_map_sha256", "coverage_ledger_sha256"]) {
    if (!SHA256.test(value[field] ?? "")) throw new Error(`${label} ${field} must be a SHA-256 digest`);
  }
  if (!meaningfulEvidence(value.aggregate_rationale)) {
    throw new Error(`${label} requires a specific aggregate rationale`);
  }
  if (!Array.isArray(value.units) || value.units.length === 0) {
    throw new Error(`${label} requires at least one substantive unit result`);
  }
  const seen = new Set();
  for (const unit of value.units) {
    exactKeys(unit, ["source_unit_id", "status", "rationale"], "coverage unit verification");
    if (!nonBlank(unit.source_unit_id) || seen.has(unit.source_unit_id)) {
      throw new Error(`${label} has a missing or duplicate substantive unit`);
    }
    seen.add(unit.source_unit_id);
    if (unit.status !== "passed" || !meaningfulEvidence(unit.rationale)) {
      throw new Error(`${label} requires a passed status and specific rationale for ${unit.source_unit_id}`);
    }
  }
  return value;
}

export function validateDecoderVerificationRecord(value, context = {}) {
  const label = "decoder verification";
  exactKeys(value, ["schema_version", "kind", "presentation_id", "attempt_id", "epoch", "verified_at",
    "section_records_sha256", "rendered_notes_sha256", "status", "blockers", "notes"], label);
  validateAgentEnvelope(value, {...context, label, kind: "agent/decoder-verification"});
  for (const field of ["section_records_sha256", "rendered_notes_sha256"]) {
    if (!SHA256.test(value[field] ?? "")) throw new Error(`${label} ${field} must be a SHA-256 digest`);
  }
  if (!Array.isArray(value.notes) || value.notes.length === 0) {
    throw new Error(`${label} requires at least one decoder note`);
  }
  const seen = new Set();
  const seenPaths = new Set();
  for (const note of value.notes) {
    exactKeys(note, ["kind", "id", "name", "path", "note_sha256", "disposition", "dimensions"], "decoder note");
    const key = `${String(note.kind)}:${String(note.id)}`;
    const expectedDimensions = note.kind === "concept"
      ? ["definition", "operation", "source_grounding", "boundaries", "book_role"]
      : note.kind === "thread"
        ? ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"]
        : null;
    if (!expectedDimensions || !nonBlank(note.id) || !nonBlank(note.name) || seen.has(key)) {
      throw new Error(`${label} has an invalid or duplicate decoder identity`);
    }
    seen.add(key);
    const pathPrefix = note.kind === "concept" ? "concepts/" : "threads/";
    if (!nonBlank(note.path) || !note.path.startsWith(pathPrefix) || note.path.includes("..")
      || seenPaths.has(note.path) || !SHA256.test(note.note_sha256 ?? "") || note.disposition !== "accepted") {
      throw new Error(`${label} has invalid decoder path, hash, or disposition for ${note.id}`);
    }
    seenPaths.add(note.path);
    if (!Array.isArray(note.dimensions) || note.dimensions.length !== expectedDimensions.length) {
      throw new Error(`${label} dimension coverage mismatch for ${note.id}`);
    }
    const dimensions = new Set();
    for (const dimension of note.dimensions) {
      exactKeys(dimension, ["dimension", "score", "rationale"], "decoder dimension");
      if (!expectedDimensions.includes(dimension.dimension) || dimensions.has(dimension.dimension)) {
        throw new Error(`${label} has a duplicate or unknown dimension for ${note.id}`);
      }
      dimensions.add(dimension.dimension);
      if (dimension.score !== 2 || !meaningfulEvidence(dimension.rationale)) {
        throw new Error(`${label} requires explicit score 2 and specific rationale for ${note.id} ${dimension.dimension}`);
      }
    }
  }
  return value;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

export function canonicalJson(value) {
  return JSON.stringify(canonical(value));
}

export function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function validateReviewPolicy(value) {
  if (!record(value)) throw new Error("review policy must be a record");
  exactKeys(value, POLICY_KEYS, "review policy");
  const legacy = value.schema_version === 1 && value.mode === LEGACY_ACCOUNTABLE_REVIEW_MODE;
  const current = value.schema_version === 2 && value.mode === ACCOUNTABLE_REVIEW_MODE;
  if ((!legacy && !current) || value.kind !== "review/policy") {
    throw new Error("review policy has an unsupported schema, kind, or mode");
  }
  if (!nonBlank(value.presentation_id) || !PRESENTATION_ID.test(value.presentation_id)) {
    throw new Error("review policy presentation_id must be a slug identity");
  }
  if (!record(value.reviewer)) throw new Error("review policy reviewer must be a record");
  exactKeys(value.reviewer, ["identity", "role"], "review policy reviewer");
  if (!nonBlank(value.reviewer.identity) || !nonBlank(value.reviewer.role)
    || FABRICATED_IDENTITY.test(value.reviewer.identity) || FABRICATED_IDENTITY.test(value.reviewer.role)) {
    throw new Error("review policy requires a truthful human reviewer identity and role");
  }
  const expectedScope = legacy ? LEGACY_ACCOUNTABLE_HUMAN_GATES : ACCOUNTABLE_HUMAN_GATES;
  if (!Array.isArray(value.scope) || value.scope.length !== expectedScope.length
    || new Set(value.scope).size !== value.scope.length
    || [...value.scope].sort().some((gate, index) => gate !== [...expectedScope].sort()[index])) {
    throw new Error("review policy scope must contain every accountable human gate exactly once");
  }
  if (!nonBlank(value.effective_at) || !Number.isFinite(Date.parse(value.effective_at))) {
    throw new Error("review policy effective_at must be an ISO-8601 timestamp");
  }
  if (!record(value.authorization)) throw new Error("review policy authorization must be a record");
  exactKeys(value.authorization, ["basis", "reference"], "review policy authorization");
  if (!nonBlank(value.authorization.basis) || !nonBlank(value.authorization.reference)) {
    throw new Error("review policy authorization requires a basis and reference");
  }
  return value;
}

export function reviewPolicySha256(value) {
  return sha256Hex(canonicalJson(validateReviewPolicy(value)));
}

function cloneRecord(value) {
  if (!record(value)) throw new Error("reviewable artifact must be a record");
  return structuredClone(value);
}

export function reviewableCore(path, value) {
  const core = cloneRecord(value);
  switch (basename(path)) {
    case "coverage-ledger.json":
      delete core.aggregate_review;
      if (Array.isArray(core.units)) for (const unit of core.units) {
        if (record(unit)) delete unit.review_status;
      }
      break;
    case "claim-ledger.json":
      delete core.semantic_distinctness_review;
      if (Array.isArray(core.claims)) for (const claim of core.claims) {
        if (!record(claim)) continue;
        delete claim.accountable_review_outcome;
        delete claim.independent_review_outcome;
      }
      break;
    case "thread-skeleton.json":
      if (Array.isArray(core.threads)) for (const thread of core.threads) {
        if (record(thread)) delete thread.approval_status;
      }
      break;
    case "book-profile.json":
      delete core.review_policy_sha256;
      delete core.profile_fingerprint;
      delete core.accountable_approval;
      delete core.editorial_approval;
      delete core.independent_approval;
      if (record(core.thread_exception)) {
        delete core.thread_exception.accountable_approval;
        delete core.thread_exception.independent_approval;
      }
      break;
    default:
      throw new Error(`unsupported reviewable artifact: ${path}`);
  }
  return core;
}

export function reviewableCoreSha256(path, value) {
  return sha256Hex(canonicalJson(reviewableCore(path, value)));
}
