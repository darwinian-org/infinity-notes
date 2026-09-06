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

export type RollbackTopology = "abort-before-apply" | "post-activation" | "abandon-after-partial-apply";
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

// A preservation release binds one digest: the PRESERVATION.json that names
// every published byte and asserts no source, rights, or coverage position.
export const PRESERVATION_EVIDENCE_KEYS = ["preservation_record"] as const;

export type SourceProvenance =
  | {kind: "walgit"; slug: string; sha: string; packet_sha256: string}
  | {kind: "walgit-preservation"; slug: string; sha: string; record_sha256: string}
  | {kind: "break-glass"; reason: string; event_id: string};

/** The closed evidence set a plan must bind for its provenance kind. */
export const evidenceKeysFor = (provenance: unknown): readonly string[] =>
  provenance && typeof provenance === "object" && (provenance as {kind?: unknown}).kind === "walgit-preservation"
    ? PRESERVATION_EVIDENCE_KEYS
    : PLAN_EVIDENCE_KEYS;

/**
 * The exact upload-plan payload the Worker digests: JSON.stringify of this
 * object, in this key order, minus `status`/`planSha256`. The runner sends it
 * verbatim and the lock binds its digest.
 */
export interface UploadPlanPayload {
  schema_version: 1;
  releaseId: string;
  targetPrefix: string;
  bookIds: string[];
  manifestSha256: string;
  pointerBeforeSha256: string;
  pointerBeforeEtag: string;
  sourceProvenance: SourceProvenance;
  expectedInventory: Array<{key: string; bytes: number; sha256: string}>;
}

/** The identity fields a plan record binds (the custody guarantee). */
export interface ReleaseIdentityFields {
  release_identity_sha256: string;
  packet_sha256: string;
  walgit_sha: string;
  source_provenance: SourceProvenance;
  evidence_sha256s: Record<string, string>;
  validator_commit: string;
  frontend_commit: string;
  target_prefix: string;
  pointer_before_sha256: string;
  /** Digest of the derived release manifest; the Worker's lock binds it. */
  manifest_sha256: string;
  /** Etag of the pointer the plan was made against; the Worker's lock binds it. */
  pointer_before_etag: string;
  /** The Worker-digested upload plan; `plan_sha256` is its digest. */
  upload_plan: UploadPlanPayload;
  /**
   * Present only for an editorial-correction release, so the immutable chain records that
   * this release claimed a proven diff rather than a derived milestone, and exactly which
   * pages it changed. Without it a correction is indistinguishable from an ordinary
   * release after the fact.
   */
  correction?: {class: "editorial-correction"; changed: string[]; proven_against_pointer_sha256: string};
}

export interface ValidateOptions {
  /**
   * The caller's digest of `record.upload_plan`, computed with whatever hasher
   * it has (the client uses node:crypto, the Worker uses crypto.subtle). When
   * supplied it must equal `plan_sha256`. This module stays free of any hasher
   * so the Worker can bundle it.
   */
  uploadPlanDigest?: string;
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
  if (
    record.kind === "walgit-preservation" && keys === "kind,record_sha256,sha,slug" &&
    typeof record.slug === "string" && RELEASE_ID.test(record.slug) &&
    typeof record.sha === "string" && SHA1.test(record.sha) &&
    typeof record.record_sha256 === "string" && SHA256.test(record.record_sha256)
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

const sortedJson = (value: unknown): string =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v as Json).sort().map((k) => [k, (v as Json)[k]]))
      : v);

export function validateReleaseRecord(value: unknown, options: ValidateOptions = {}): {problems: ReleaseRecordProblem[]; record: Json | null} {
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
        problems.push({rule: "source_provenance", detail: "must be a walgit, walgit-preservation, or break-glass provenance with exactly its keys"});
      }
      {
        const evidence = record.evidence_sha256s;
        const keys = evidence && typeof evidence === "object" && !Array.isArray(evidence)
          ? Object.keys(evidence as Json).sort()
          : null;
        const expected = [...evidenceKeysFor(record.source_provenance)].sort();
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
      {
        // The upload plan is the single object the Worker digests; the
        // identity's snake-case fields must agree with it so the record has
        // one truth, and the caller-supplied digest must match plan_sha256.
        const up = record.upload_plan;
        if (!up || typeof up !== "object" || Array.isArray(up)) {
          problems.push({rule: "upload_plan", detail: "plan must carry the Worker-digested upload plan"});
        } else {
          const u = up as Json;
          const inv = u.expectedInventory;
          const invalidInventory = !Array.isArray(inv) || !inv.every((e) =>
            e && typeof e === "object" && typeof (e as Json).key === "string" &&
            Number.isSafeInteger((e as Json).bytes) && SHA256.test(String((e as Json).sha256)));
          if (
            u.schema_version !== 1 || typeof u.releaseId !== "string" || typeof u.targetPrefix !== "string" ||
            !Array.isArray(u.bookIds) || u.bookIds.length !== 1 || typeof u.manifestSha256 !== "string" ||
            typeof u.pointerBeforeSha256 !== "string" || typeof u.pointerBeforeEtag !== "string" ||
            !validateSourceProvenance(u.sourceProvenance) || invalidInventory
          ) {
            problems.push({rule: "upload_plan", detail: "upload plan is missing a field the Worker requires"});
          } else {
            const pairs: [string, unknown, unknown][] = [
              ["upload_plan.releaseId", u.releaseId, record.release_id],
              ["upload_plan.targetPrefix", u.targetPrefix, record.target_prefix],
              ["upload_plan.bookIds", (u.bookIds as unknown[])[0], record.book_id],
              ["upload_plan.manifestSha256", u.manifestSha256, record.manifest_sha256],
              ["upload_plan.pointerBeforeSha256", u.pointerBeforeSha256, record.pointer_before_sha256],
              ["upload_plan.pointerBeforeEtag", u.pointerBeforeEtag, record.pointer_before_etag],
              ["upload_plan.sourceProvenance", sortedJson(u.sourceProvenance), sortedJson(record.source_provenance)],
            ];
            for (const [rule, a, b] of pairs) {
              if (a !== b) problems.push({rule, detail: "must equal its identity counterpart"});
            }
            const norm = (list: unknown) => Array.isArray(list)
              ? sortedJson([...list].map((e) => ({key: (e as Json).key, bytes: (e as Json).bytes, sha256: (e as Json).sha256}))
                  .sort((x, y) => String(x.key).localeCompare(String(y.key))))
              : "";
            if (norm(inv) !== norm(record.entries)) {
              problems.push({rule: "upload_plan.expectedInventory", detail: "must equal the plan entries"});
            }
          }
        }
        if (options.uploadPlanDigest !== undefined && options.uploadPlanDigest !== record.plan_sha256) {
          problems.push({rule: "plan_sha256", detail: "must equal the Worker digest of upload_plan"});
        }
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
      requireSha("pointer_after_sha256");
      requireString("pointer_after_etag");
      // The routing and catalog the activation resolved travel inside the
      // record, so the immutable chain is self-contained and reconstructable.
      for (const [key, member] of [["resolved_routing", "book_to_prefix"], ["resolved_catalog", "books"]] as const) {
        const value = record[key];
        if (typeof value !== "object" || value === null || !(member in value)) {
          problems.push({rule: key, detail: `activation must carry the ${key} it produced, with ${member}`});
        }
      }
      requireSha("resolved_routing_sha256");
      requireSha("resolved_catalog_sha256");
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
      } else if (record.topology === "abandon-after-partial-apply") {
        // Uploads started and the release never went live: the count is
        // measured, and the objects stay because layers are never deleted.
        if (!Number.isInteger(record.target_mutation_count) || (record.target_mutation_count as number) < 1) {
          problems.push({rule: "target_mutation_count", detail: "abandon-after-partial-apply requires a measured mutation count of at least 1"});
        }
        if (record.objects_retained !== true) {
          problems.push({rule: "objects_retained", detail: "abandoned uploads are retained, never deleted; the record must state it"});
        }
      } else {
        problems.push({rule: "topology", detail: "must be abort-before-apply, post-activation, or abandon-after-partial-apply"});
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
        if (record.topology !== "abort-before-apply" && record.topology !== "post-activation" && record.topology !== "abandon-after-partial-apply") {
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
