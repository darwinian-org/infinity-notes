// Immutable owner authorization for bounded parallel authoring. Dispatch is
// permitted only while the exact authorization is effective and unrevoked.
import {existsSync, readFileSync} from "node:fs";
import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {contractViolation} from "../domain/errors.ts";
import {BATCH, BATCH_AUTHORIZATION, BATCH_AUTHORIZATION_V2, BATCH_AUTHORIZATION_REVOCATION, validateRecord} from "../domain/contracts.ts";
import {exclusiveCreateRecord, readValidatedRecord} from "../filesystem/durable-fs.ts";
import {runtimeChild} from "../filesystem/paths.ts";

const FABRICATED_IDENTITY = /(?:\bai\b|codex|chatgpt|assistant|language model|default reviewer|unknown|pending)/iu;

type RecordValue = Record<string, any>;

function authorizationPath(runtimeRoot: string, authorizationId: string): string {
  return runtimeChild(runtimeRoot, "batch-authorizations", `${authorizationId}.json`);
}

function revocationPath(runtimeRoot: string, authorizationId: string): string {
  return runtimeChild(runtimeRoot, "batch-authorization-revocations", `${authorizationId}.json`);
}

function exactSet(left: unknown[], right: unknown[]): boolean {
  return left.length === right.length
    && [...left].map(String).sort().every((value, index) => value === [...right].map(String).sort()[index]);
}

function fullAuthorization(record: RecordValue): RecordValue {
  return {schema_version: record.schema_version ?? 1, kind: BATCH_AUTHORIZATION.kind, ...record};
}

export function batchAuthorizationSha256(record: RecordValue): string {
  return sha256Hex(canonicalJson(fullAuthorization(record)));
}

function assertAuthorizationSemantics(record: RecordValue): void {
  const authors = record.author_identities as string[];
  if (record.schema_version === 2) {
    const reviewer = record.accountable_reviewer as {identity: string; role: string};
    if (authors.length === 0 || !reviewer?.identity || !reviewer?.role) {
      throw contractViolation("batch authorization must designate authors and one accountable human reviewer");
    }
    if (FABRICATED_IDENTITY.test(reviewer.identity) || FABRICATED_IDENTITY.test(reviewer.role)) {
      throw contractViolation("AI, pending, unknown, or synthetic accountable reviewers are forbidden");
    }
    if (record.reviewer_truth.human_only !== true
      || record.reviewer_truth.single_accountable_reviewer !== true
      || record.reviewer_truth.synthetic_approvals_prohibited !== true) {
      throw contractViolation("batch reviewer truth must require one human, accountable, non-synthetic signer");
    }
  } else {
    const reviewers = record.reviewer_identities as string[];
    if (authors.length === 0 || reviewers.length === 0) {
      throw contractViolation("batch authorization must designate at least one human author and independent reviewer");
    }
    if ([...authors, ...reviewers].some((identity) => FABRICATED_IDENTITY.test(identity))) {
      throw contractViolation("AI, pending, unknown, or fabricated batch identities are forbidden");
    }
    if (authors.some((identity) => reviewers.includes(identity))) {
      throw contractViolation("batch reviewer identities must be independent from author identities");
    }
    if (record.reviewer_truth.human_only !== true
      || record.reviewer_truth.independent_from_authors !== true
      || record.reviewer_truth.synthetic_approvals_prohibited !== true) {
      throw contractViolation("batch reviewer truth must require human, independent, non-synthetic approvals");
    }
  }
  if (record.public_identity_scan.required_before_each_release !== true
    || record.public_identity_scan.comparison !== "tracked-curation-vs-live-catalog"
    || record.public_identity_scan.owner_disposition_on_mismatch !== true) {
    throw contractViolation("batch authorization must require the canonical public identity scan and owner mismatch disposition");
  }
  if (record.repair_budget_per_presentation !== 1) {
    throw contractViolation("batch authorization must grant exactly one repair attempt per presentation");
  }
  if (record.max_parallel_production_releases !== 1) {
    throw contractViolation("production releases must remain serialized");
  }
  if ((record.presentations as string[]).length === 0) {
    throw contractViolation("batch authorization presentation cohort must not be empty");
  }
  const effectiveFrom = Date.parse(record.effective_from);
  const effectiveUntil = Date.parse(record.effective_until);
  const authorizedAt = Date.parse(record.authorized_at);
  if (effectiveFrom > effectiveUntil || authorizedAt > effectiveUntil) {
    throw contractViolation("batch authorization effective dates are invalid");
  }
  const revoked = record.revocation_state === "revoked";
  if (revoked !== (record.revoked_at !== null)) {
    throw contractViolation("batch authorization revocation state and revoked_at must agree");
  }
}

export function validateBatchAuthorization(record: RecordValue): RecordValue & {authorization_sha256: string} {
  const full = fullAuthorization(record);
  validateRecord(full, full.schema_version === 2 ? BATCH_AUTHORIZATION_V2 : BATCH_AUTHORIZATION);
  assertAuthorizationSemantics(full);
  return {...full, authorization_sha256: batchAuthorizationSha256(full)};
}

export function recordBatchAuthorization(runtimeRoot: string, record: RecordValue): RecordValue & {authorization_sha256: string} {
  const validated = validateBatchAuthorization(record);
  const {authorization_sha256, ...full} = validated;
  exclusiveCreateRecord(authorizationPath(runtimeRoot, String(full.authorization_id)), full);
  return {...full, authorization_sha256};
}

export function showBatchAuthorization(runtimeRoot: string, authorizationId: string): RecordValue | null {
  const path = authorizationPath(runtimeRoot, authorizationId);
  if (!existsSync(path)) return null;
  const value = JSON.parse(readFileSync(path, "utf8")) as RecordValue;
  validateRecord(value, value.schema_version === 2 ? BATCH_AUTHORIZATION_V2 : BATCH_AUTHORIZATION);
  return value;
}

export function revokeBatchAuthorization(runtimeRoot: string, record: RecordValue): void {
  const full = {schema_version: 1, kind: BATCH_AUTHORIZATION_REVOCATION.kind, ...record};
  validateRecord(full, BATCH_AUTHORIZATION_REVOCATION);
  const authorization = showBatchAuthorization(runtimeRoot, String(full.authorization_id));
  if (!authorization || authorization.batch_id !== full.batch_id) {
    throw contractViolation("batch authorization revocation does not bind an existing authorization and batch");
  }
  if (Date.parse(full.revoked_at) < Date.parse(authorization.authorized_at)) {
    throw contractViolation("batch authorization revocation predates its authorization");
  }
  exclusiveCreateRecord(revocationPath(runtimeRoot, String(full.authorization_id)), full);
}

function assertAuthorizationAppliesToBatch(
  runtimeRoot: string,
  batch: RecordValue,
  authorization: RecordValue,
  now: string,
): void {
  const authorizationId = String(authorization.authorization_id);
  if (authorization.batch_id !== batch.batch_id) throw contractViolation("batch authorization batch binding mismatch");
  assertAuthorizationSemantics(authorization);
  if (authorization.revocation_state !== "not-revoked" || authorization.revoked_at !== null
    || existsSync(revocationPath(runtimeRoot, authorizationId))) {
    throw contractViolation(`batch authorization ${authorizationId} is revoked`);
  }
  const at = Date.parse(now);
  if (at < Date.parse(authorization.effective_from)) throw contractViolation("batch authorization is not yet effective");
  if (at > Date.parse(authorization.effective_until)) throw contractViolation("batch authorization is expired");
  if (!exactSet(batch.presentations as unknown[], authorization.presentations as unknown[])) {
    throw contractViolation("batch presentation cohort differs from its exact authorization");
  }
  if (batch.author_slots !== 4 || batch.flex_verifier_slots !== 1 || batch.no_worktrees !== true) {
    throw contractViolation("authorized BookOps batches require immutable 4+1 capacity with no worktrees");
  }
}

export function bindBatchAuthorization(
  runtimeRoot: string,
  batch: RecordValue,
  authorizationId: string,
  now: string,
): RecordValue {
  const authorization = showBatchAuthorization(runtimeRoot, authorizationId);
  if (!authorization) throw contractViolation(`batch authorization is missing: ${authorizationId}`);
  assertAuthorizationAppliesToBatch(runtimeRoot, batch, authorization, now);
  return {...batch, authorization_id: authorizationId,
    authorization_sha256: batchAuthorizationSha256(authorization)};
}

export function assertBatchDispatchAuthorized(runtimeRoot: string, batchId: string, now: string): RecordValue {
  const batchPath = runtimeChild(runtimeRoot, "batches", `${batchId}.json`);
  if (!existsSync(batchPath)) throw contractViolation(`unknown batch: ${batchId}`);
  const batch = readValidatedRecord<RecordValue>(batchPath, BATCH);
  if (batch.status !== "open") throw contractViolation(`batch ${batchId} is closed and cannot dispatch`);
  const authorizationId = batch.authorization_id;
  if (typeof authorizationId !== "string" || typeof batch.authorization_sha256 !== "string") {
    throw contractViolation(`batch ${batchId} is legacy/unbound and cannot dispatch; create an authorized successor batch`);
  }
  const authorization = showBatchAuthorization(runtimeRoot, authorizationId);
  if (!authorization) throw contractViolation(`batch authorization is missing: ${authorizationId}`);
  if (batchAuthorizationSha256(authorization) !== batch.authorization_sha256) {
    throw contractViolation("batch authorization hash binding mismatch");
  }
  assertAuthorizationAppliesToBatch(runtimeRoot, batch, authorization, now);
  return authorization;
}
