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
  | "release/closure"
  | "release/pre-chain";

export type RollbackTopology = "abort-before-apply" | "post-activation";
export type ClosureDisposition = "live-verified" | "rollback-verified" | "pre-chain";
export type PreChainEvidenceScope = "pointer-layer" | "pointer-layer+released-lock";

const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;
const RELEASE_ID = /^[a-z0-9][a-z0-9-]{0,127}$/;
const SAFE_PREFIX = /^(?:[a-z0-9._-]+)(?:\/[a-z0-9._-]+)*$/i;

// The evidence a plan binds is a closed set: every digest the human decision
// was made over, and nothing else, so the identity cannot be padded.
export const PLAN_EVIDENCE_KEYS = [
  "rights_grants",
  "source_manifest",
  "source_unit_map",
  "coverage_ledger",
  "handoff_record",
] as const;
export type PlanEvidenceKey = (typeof PLAN_EVIDENCE_KEYS)[number];

export type SourceProvenance =
  | {kind: "walgit"; slug: string; sha: string; packet_sha256: string}
  | {kind: "break-glass"; reason: string; event_id: string};

/** The identity fields a plan record binds (the custody guarantee). */
export interface ReleaseIdentityFields {
  release_identity_sha256: string;
  packet_sha256: string;
  walgit_sha: string;
  source_provenance: SourceProvenance;
  evidence_sha256s: Record<PlanEvidenceKey, string>;
  validator_commit: string;
  frontend_commit: string;
  target_prefix: string;
  pointer_before_sha256: string;
  /** Digest of the derived release manifest; the Worker's lock binds it. */
  manifest_sha256: string;
  /** Etag of the pointer the plan was made against; the Worker's lock binds it. */
  pointer_before_etag: string;
}

export interface ReleaseRecordProblem {
  rule: string;
  detail: string;
}

type Json = Record<string, unknown>;

// Mirrors the Worker's parseSourceProvenance exactly: the key set is closed
// so a provenance object cannot smuggle or omit fields.
export function validateSourceProvenance(value: unknown): value is SourceProvenance {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Json;
  const keys = Object.keys(record).sort().join(",");
  if (
    record.kind === "walgit" && keys === "kind,packet_sha256,sha,slug" &&
    typeof record.slug === "string" && RELEASE_ID.test(record.slug) &&
    typeof record.sha === "string" && SHA1.test(record.sha) &&
    typeof record.packet_sha256 === "string" && SHA256.test(record.packet_sha256)
  ) return true;
  return (
    record.kind === "break-glass" && keys === "event_id,kind,reason" &&
    typeof record.reason === "string" && record.reason.trim().length > 0 &&
    typeof record.event_id === "string" && SHA256.test(record.event_id)
  );
}

// A layer prefix becomes an R2 key root; dot segments must not be able to
// escape it even though SAFE_PREFIX permits dots inside a segment.
const safeLayerPrefix = (value: unknown): boolean =>
  typeof value === "string" &&
  SAFE_PREFIX.test(value) &&
  value.split("/").every((segment) => segment !== "." && segment !== "..");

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
  const requireSha1 = (key: string): boolean => {
    if (typeof record[key] !== "string" || !SHA1.test(record[key] as string)) {
      problems.push({rule: key, detail: "must be a 40-hex git commit sha"});
      return false;
    }
    return true;
  };
  const requireSafePrefix = (key: string): boolean => {
    if (!safeLayerPrefix(record[key])) {
      problems.push({rule: key, detail: "must be a safe object-key prefix with no dot segments"});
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
      requireSha("release_identity_sha256");
      requireSha("packet_sha256");
      requireSha1("walgit_sha");
      if (!validateSourceProvenance(record.source_provenance)) {
        problems.push({rule: "source_provenance", detail: "must be a walgit or break-glass provenance with exactly its keys"});
      }
      {
        const evidence = record.evidence_sha256s;
        const keys = evidence && typeof evidence === "object" && !Array.isArray(evidence)
          ? Object.keys(evidence as Json).sort()
          : null;
        const expected = [...PLAN_EVIDENCE_KEYS].sort();
        const closed = keys !== null && keys.length === expected.length && keys.every((k, i) => k === expected[i]);
        const allSha = closed && expected.every((k) => SHA256.test(String((evidence as Json)[k])));
        if (!closed || !allSha) {
          problems.push({rule: "evidence_sha256s", detail: `must carry exactly ${expected.join(", ")} as sha256 digests`});
        }
      }
      requireSha1("validator_commit");
      requireSha1("frontend_commit");
      requireSafePrefix("target_prefix");
      requireSha("pointer_before_sha256");
      // The lock the Worker parses is composed from the plan, so the plan
      // must carry everything that lock binds.
      requireSha("manifest_sha256");
      requireString("pointer_before_etag");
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
      requireSha("pointer_after_sha256");
      requireString("pointer_after_etag");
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
      requireSha("plan_sha256");
      requireSha("restored_pointer_sha256");
      if (record.topology === "abort-before-apply") {
        // The count is measured against the target prefix, never asserted.
        if (record.target_mutation_count !== 0) {
          problems.push({rule: "target_mutation_count", detail: "abort-before-apply requires a measured mutation count of exactly 0"});
        }
      } else if (record.topology === "post-activation") {
        requireSha("activation_sha256");
        requireString("restored_pointer_etag");
      } else {
        problems.push({rule: "topology", detail: "must be abort-before-apply or post-activation"});
      }
      break;
    case "release/closure":
      requireSha("plan_sha256");
      if (record.disposition === "live-verified") {
        requireSha("target_verification_sha256");
        requireSha("activation_sha256");
        requireSha("resolved_routing_sha256");
        requireSha("resolved_catalog_sha256");
        requireSha("pages_verification_sha256");
        requireSha("live_verification_sha256");
      } else if (record.disposition === "rollback-verified") {
        requireSha("rollback_verification_sha256");
        if (record.topology !== "abort-before-apply" && record.topology !== "post-activation") {
          problems.push({rule: "topology", detail: "a rollback closure must name its topology"});
        }
      } else {
        problems.push({rule: "disposition", detail: "must be live-verified or rollback-verified"});
      }
      break;
    case "release/pre-chain":
      requireSafePrefix("layer_prefix");
      requireSha("manifest_sha256");
      requireSha("recorded_from_pointer_sha256");
      if (record.evidence_scope === "pointer-layer+released-lock") {
        requireSha("released_lock_sha256");
      } else if (record.evidence_scope !== "pointer-layer") {
        problems.push({rule: "evidence_scope", detail: "must be pointer-layer or pointer-layer+released-lock"});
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
  disposition: ClosureDisposition;
  topology?: RollbackTopology;
}

const digestOrEmpty = (value: unknown): string =>
  typeof value === "string" && SHA256.test(value) ? value : "";

export function closureReference(record: Json): ReleaseClosureReference {
  const {problems} = validateReleaseRecord(record);
  if (problems.length > 0 || (record.kind !== "release/closure" && record.kind !== "release/pre-chain")) {
    throw new Error(`not a valid closure record: ${problems.map((p) => p.detail).join("; ")}`);
  }
  if (record.kind === "release/pre-chain") {
    // A grandfathered release: recognized history, never a verified closure.
    return {
      releaseId: String(record.release_id),
      planSha256: "",
      targetVerificationSha256: "",
      activationSha256: "",
      resolvedRoutingSha256: "",
      resolvedCatalogSha256: "",
      pagesVerificationSha256: "",
      liveOrRollbackVerificationSha256: "",
      closureSha256: "",
      disposition: "pre-chain",
    };
  }
  const rollback = record.disposition === "rollback-verified";
  return {
    releaseId: String(record.release_id),
    planSha256: String(record.plan_sha256),
    targetVerificationSha256: digestOrEmpty(record.target_verification_sha256),
    activationSha256: digestOrEmpty(record.activation_sha256),
    resolvedRoutingSha256: digestOrEmpty(record.resolved_routing_sha256),
    resolvedCatalogSha256: digestOrEmpty(record.resolved_catalog_sha256),
    pagesVerificationSha256: digestOrEmpty(record.pages_verification_sha256),
    liveOrRollbackVerificationSha256: rollback
      ? digestOrEmpty(record.rollback_verification_sha256)
      : digestOrEmpty(record.live_verification_sha256),
    // Only a real recorded digest counts; a closure record does not contain
    // its own hash, so callers that need it hash the stored bytes themselves.
    closureSha256: digestOrEmpty(record.closure_sha256),
    disposition: record.disposition as ClosureDisposition,
    ...(rollback ? {topology: record.topology as RollbackTopology} : {}),
  };
}

export function isSafeReleasePrefix(value: string): boolean {
  return SAFE_PREFIX.test(value);
}
