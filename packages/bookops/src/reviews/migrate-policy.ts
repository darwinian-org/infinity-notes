import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {canonicalJson, reviewableCoreSha256, sha256Hex} from "@infinity-notes/review-contracts";
import {classifyReviewPolicy, type ReviewPolicyState} from "./policy.ts";
import {reviewPolicySha256, type ReviewPolicy} from "@infinity-notes/review-contracts";

type JsonRecord = Record<string, any>;

export interface PolicyMigrationMutation {
  path: string;
  before_sha256: string;
  after_sha256: string;
  before_reviewable_core_sha256: string;
  after_reviewable_core_sha256: string;
}

export interface AccountablePolicyMigrationPlan {
  schema_version: 1;
  kind: "review/policy-migration-plan";
  status: ReviewPolicyState;
  presentation_id: string;
  policy_sha256: string | null;
  policy_path: string | null;
  anchor_decision_path: string | null;
  blockers: string[];
  mutations: PolicyMigrationMutation[];
  next_records: Record<string, JsonRecord>;
}

const PATHS = [
  "book-build/book-profile.json",
  "book-build/claim-ledger.json",
  "book-build/coverage-ledger.json",
  "book-build/thread-skeleton.json",
] as const;

function readRecord(root: string, path: string): JsonRecord {
  const value = JSON.parse(readFileSync(join(root, path), "utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} must contain a record`);
  return value;
}

function accountableApproval(value: JsonRecord | undefined, policySha256: string, reviewRecordPath: string | null): JsonRecord {
  return {status: value?.status ?? "pending", reviewer: value?.reviewer ?? null,
    reviewed_at: value?.reviewed_at ?? null, rationale: value?.rationale ?? null,
    method: "human_accountable_review", review_policy_sha256: policySha256,
    review_record_path: reviewRecordPath};
}

function nextCoverage(value: JsonRecord, policySha256: string, anchorDecisionPath: string): JsonRecord {
  if (value.aggregate_review?.method === "independent_agent_coverage_verification") return value;
  return {...value, schema_version: 2,
    units: (value.units ?? []).map((unit: JsonRecord) => ({...unit,
      review_status: unit.review_status === "independently_reviewed" ? "accountably_reviewed" : unit.review_status})),
    aggregate_review: accountableApproval(value.aggregate_review, policySha256, anchorDecisionPath)};
}

function nextClaims(value: JsonRecord, policySha256: string): JsonRecord {
  return {...value, schema_version: 2, claims: (value.claims ?? []).map((claim: JsonRecord) => {
    const {independent_review_outcome, ...rest} = claim;
    return {...rest, accountable_review_outcome: accountableApproval(independent_review_outcome, policySha256, null)};
  }), semantic_distinctness_review: accountableApproval(value.semantic_distinctness_review, policySha256, null)};
}

function nextSkeleton(value: JsonRecord): JsonRecord {
  return {...value, schema_version: 2};
}

function nextProfile(value: JsonRecord, policySha256: string): JsonRecord {
  const {editorial_approval, independent_approval, profile_fingerprint: _old, ...rest} = value;
  const pending = independent_approval ?? editorial_approval;
  const threadException = rest.thread_exception && typeof rest.thread_exception === "object"
    ? (() => {
      const {independent_approval: exceptionApproval, ...exceptionRest} = rest.thread_exception;
      return {...exceptionRest, accountable_approval: {...accountableApproval(exceptionApproval, policySha256, null),
        reviewed_artifact_hashes: exceptionApproval?.reviewed_artifact_hashes ?? {}}};
    })() : rest.thread_exception;
  const next = {...rest, schema_version: 2, thread_exception: threadException,
    review_policy_sha256: policySha256, accountable_approval: {...accountableApproval(pending, policySha256, null),
      reviewed_artifact_hashes: pending?.reviewed_artifact_hashes ?? {}}};
  return {...next, profile_fingerprint: reviewableCoreSha256("book-build/book-profile.json", next)};
}

export function planAccountablePolicyMigration({bookRoot, presentationId, policy: proposedPolicy,
  anchorDecisionPath: proposedAnchorDecisionPath}: {
  bookRoot: string;
  presentationId: string;
  policy?: ReviewPolicy;
  anchorDecisionPath?: string;
}): AccountablePolicyMigrationPlan {
  const root = resolve(bookRoot);
  const classification = proposedPolicy && proposedAnchorDecisionPath
    ? {state: "eligible-anchored" as const, policy: proposedPolicy,
      policy_sha256: reviewPolicySha256(proposedPolicy),
      policy_path: `book-build/reviews/policies/${reviewPolicySha256(proposedPolicy)}.json`,
      anchor_decision_path: proposedAnchorDecisionPath, blockers: []}
    : classifyReviewPolicy({bookRoot: root, presentationId});
  const empty: AccountablePolicyMigrationPlan = {schema_version: 1, kind: "review/policy-migration-plan",
    status: classification.state, presentation_id: presentationId,
    policy_sha256: classification.policy_sha256, policy_path: classification.policy_path,
    anchor_decision_path: classification.anchor_decision_path, blockers: classification.blockers,
    mutations: [], next_records: {}};
  if (classification.state !== "eligible-anchored" || !classification.policy_sha256
    || !classification.anchor_decision_path) return empty;

  const before = Object.fromEntries(PATHS.map((path) => [path, readRecord(root, path)]));
  const nextRecords: Record<string, JsonRecord> = {
    "book-build/book-profile.json": nextProfile(before["book-build/book-profile.json"]!, classification.policy_sha256),
    "book-build/claim-ledger.json": nextClaims(before["book-build/claim-ledger.json"]!, classification.policy_sha256),
    "book-build/coverage-ledger.json": nextCoverage(before["book-build/coverage-ledger.json"]!,
      classification.policy_sha256, classification.anchor_decision_path),
    "book-build/thread-skeleton.json": nextSkeleton(before["book-build/thread-skeleton.json"]!),
  };
  const mutations = PATHS.filter((path) => canonicalJson(before[path]) !== canonicalJson(nextRecords[path])).map((path) => {
    const beforeBytes = readFileSync(join(root, path));
    const afterBytes = `${canonicalJson(nextRecords[path])}\n`;
    return {path, before_sha256: sha256Hex(beforeBytes), after_sha256: sha256Hex(afterBytes),
      before_reviewable_core_sha256: reviewableCoreSha256(path, before[path]),
      after_reviewable_core_sha256: reviewableCoreSha256(path, nextRecords[path])};
  });
  return {...empty, mutations, next_records: nextRecords};
}
