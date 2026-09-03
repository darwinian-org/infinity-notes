// Closed immutable release-record contracts. Every record carries its
// release id and the hashes of its required predecessors; a terminal
// publication state can be reconstructed only from the complete chain.
export type ReleaseRecordKind =
  | "release/plan"
  | "release/target-verification"
  | "release/activation"
  | "release/pages-verification"
  | "release/live-verification"
  | "release/rollback-verification"
  | "release/closure";

const SHA256 = /^[a-f0-9]{64}$/;
const RELEASE_ID = /^[a-z0-9][a-z0-9-]{0,127}$/;
const SAFE_PREFIX = /^(?:[a-z0-9._-]+)(?:\/[a-z0-9._-]+)*$/i;

export interface ReleaseRecordProblem {
  rule: string;
  detail: string;
}

type Json = Record<string, unknown>;

export function validateReleaseRecord(value: unknown): {problems: ReleaseRecordProblem[]; record: Json | null} {
  const problems: ReleaseRecordProblem[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {problems: [{rule: "shape", detail: "record must be a JSON object"}], record: null};
  }
  const record = value as Json;
  if (record.schema_version !== 1) {
    problems.push({rule: "schema-version", detail: `expected 1, got ${String(record.schema_version)}`});
  }
  const kind = record.kind;
  if (typeof kind !== "string" || !kind.startsWith("release/")) {
    problems.push({rule: "kind", detail: `invalid kind ${String(kind)}`});
    return {problems, record: null};
  }
  if (typeof record.release_id !== "string" || !RELEASE_ID.test(record.release_id)) {
    problems.push({rule: "release-id", detail: `invalid release id ${String(record.release_id)}`});
  }
  if (typeof record.recorded_at !== "string" || Number.isNaN(Date.parse(record.recorded_at))) {
    problems.push({rule: "recorded-at", detail: "must be an ISO-8601 timestamp"});
  }
  const predecessors = record.predecessor_sha256s;
  if (!Array.isArray(predecessors) || !predecessors.every((entry) => typeof entry === "string" && SHA256.test(entry))) {
    problems.push({rule: "predecessors", detail: "must be a list of sha256 digests"});
  }

  const requireString = (key: string): boolean => {
    if (typeof record[key] !== "string" || (record[key] as string).length === 0) {
      problems.push({rule: key, detail: "must be a non-empty string"});
      return false;
    }
    return true;
  };
  const requireSha = (key: string): boolean => {
    if (typeof record[key] !== "string" || !SHA256.test(record[key] as string)) {
      problems.push({rule: key, detail: "must be a sha256 digest"});
      return false;
    }
    return true;
  };

  switch (kind) {
    case "release/plan":
      requireSha("plan_sha256");
      requireString("book_id");
      if (typeof record.entries !== "object" || record.entries === null) {
        problems.push({rule: "entries", detail: "plan must carry its exact inventory entries"});
      }
      break;
    case "release/target-verification":
      requireSha("plan_sha256");
      requireSha("target_inventory_sha256");
      requireString("source");
      if (record.source !== "worker-r2-bytes") {
        problems.push({rule: "source", detail: "target verification must be computed from actual R2 bytes by the Worker"});
      }
      break;
    case "release/activation":
      requireSha("plan_sha256");
      requireSha("target_verification_sha256");
      break;
    case "release/pages-verification":
      requireSha("activation_sha256");
      requireString("deployment_url");
      requireSha("frontend_commit_sha256");
      break;
    case "release/live-verification":
      requireSha("activation_sha256");
      requireSha("live_matrix_sha256");
      requireString("chat_probe_book_id");
      requireSha("chat_response_sha256");
      break;
    case "release/rollback-verification":
      requireSha("closure_sha256");
      requireSha("restored_pointer_sha256");
      break;
    case "release/closure":
      requireSha("plan_sha256");
      requireSha("target_verification_sha256");
      requireSha("activation_sha256");
      requireSha("resolved_routing_sha256");
      requireSha("resolved_catalog_sha256");
      requireSha("pages_verification_sha256");
      requireSha("live_verification_sha256");
      if (record.disposition !== "live-verified" && record.disposition !== "rollback-verified") {
        problems.push({rule: "disposition", detail: "must be live-verified or rollback-verified"});
      }
      break;
    default:
      problems.push({rule: "kind", detail: `unknown release record kind ${kind}`});
  }
  return {problems, record: problems.length === 0 ? record : null};
}

export interface ReleaseClosureReference {
  releaseId: string;
  planSha256: string;
  targetVerificationSha256: string;
  activationSha256: string;
  resolvedRoutingSha256: string;
  resolvedCatalogSha256: string;
  pagesVerificationSha256: string;
  liveOrRollbackVerificationSha256: string;
  closureSha256: string;
  disposition: "live-verified" | "rollback-verified";
}

export function closureReference(record: Json): ReleaseClosureReference {
  const {problems} = validateReleaseRecord(record);
  if (problems.length > 0 || record.kind !== "release/closure") {
    throw new Error(`not a valid closure record: ${problems.map((p) => p.detail).join("; ")}`);
  }
  return {
    releaseId: String(record.release_id),
    planSha256: String(record.plan_sha256),
    targetVerificationSha256: String(record.target_verification_sha256),
    activationSha256: String(record.activation_sha256),
    resolvedRoutingSha256: String(record.resolved_routing_sha256),
    resolvedCatalogSha256: String(record.resolved_catalog_sha256),
    pagesVerificationSha256: String(record.pages_verification_sha256),
    liveOrRollbackVerificationSha256: String(record.live_verification_sha256),
    // Only a real recorded digest counts; a closure record does not contain
    // its own hash, so callers that need it hash the stored bytes themselves.
    closureSha256: typeof record.closure_sha256 === "string" ? record.closure_sha256 : "",
    disposition: record.disposition as "live-verified" | "rollback-verified",
  };
}

export function isSafeReleasePrefix(value: string): boolean {
  return SAFE_PREFIX.test(value);
}
