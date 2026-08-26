import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";
import {
  ACCOUNTABLE_HUMAN_GATES,
  ACCOUNTABLE_REVIEW_MODE,
  reviewPolicySha256,
  validateReviewPolicy,
  type ReviewPolicy,
  type ReviewPolicyV2,
} from "@infinity-notes/review-contracts";

type JsonRecord = Record<string, any>;

export type ReviewPolicyState = "accountable" | "eligible-unanchored" | "eligible-anchored" | "retain-legacy" | "blocked";

export interface ReviewPolicyClassification {
  state: ReviewPolicyState;
  policy: ReviewPolicy | null;
  policy_sha256: string | null;
  policy_path: string | null;
  anchor_decision_path: string | null;
  blockers: string[];
}

export function policyPath(policySha256: string): string {
  if (!/^[a-f0-9]{64}$/u.test(policySha256)) throw new Error("review policy path requires a SHA-256 identity");
  return `book-build/reviews/policies/${policySha256}.json`;
}

function readJson(path: string): JsonRecord {
  const value = JSON.parse(readFileSync(path, "utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} must contain a JSON record`);
  return value;
}

function hasCompletedDualEvidence(bookRoot: string): boolean {
  const profile = readJson(join(bookRoot, "book-build", "book-profile.json"));
  if (profile.editorial_approval?.status === "approved" || profile.independent_approval?.status === "approved") return true;
  const claims = readJson(join(bookRoot, "book-build", "claim-ledger.json"));
  if (claims.semantic_distinctness_review?.status === "approved") return true;
  if ((claims.claims ?? []).some((claim: JsonRecord) => claim.independent_review_outcome?.status === "approved")) return true;
  const skeleton = readJson(join(bookRoot, "book-build", "thread-skeleton.json"));
  return (skeleton.threads ?? []).some((thread: JsonRecord) => thread.approval_status === "approved");
}

export function buildReviewPolicy(presentationId: string, decision: {
  reviewer: {identity: string; role: string};
  reviewed_at: string;
}): ReviewPolicyV2 {
  return validateReviewPolicy({
    schema_version: 2,
    kind: "review/policy",
    mode: ACCOUNTABLE_REVIEW_MODE,
    presentation_id: presentationId,
    reviewer: decision.reviewer,
    scope: [...ACCOUNTABLE_HUMAN_GATES],
    effective_at: decision.reviewed_at,
    authorization: {
      basis: "Owner-approved single accountable human BookOps governance",
      reference: "architecture://I332-AHR-A1/v1.0",
    },
  });
}

function activePolicy(bookRoot: string, presentationId: string): ReviewPolicyClassification | null {
  const profile = readJson(join(bookRoot, "book-build", "book-profile.json"));
  if (profile.schema_version !== 2 || typeof profile.review_policy_sha256 !== "string") return null;
  const relative = policyPath(profile.review_policy_sha256);
  const absolute = join(bookRoot, relative);
  if (!existsSync(absolute)) return {state: "blocked", policy: null, policy_sha256: null,
    policy_path: relative, anchor_decision_path: null, blockers: ["active review policy record is missing"]};
  try {
    const policy = validateReviewPolicy(readJson(absolute));
    if (policy.presentation_id !== presentationId || reviewPolicySha256(policy) !== profile.review_policy_sha256) {
      throw new Error("active review policy identity mismatch");
    }
    return {state: "accountable", policy, policy_sha256: profile.review_policy_sha256,
      policy_path: relative, anchor_decision_path: null, blockers: []};
  } catch {
    return {state: "blocked", policy: null, policy_sha256: null,
      policy_path: relative, anchor_decision_path: null, blockers: ["active review policy record is invalid"]};
  }
}

export function classifyReviewPolicy({bookRoot, presentationId}: {bookRoot: string; presentationId: string}): ReviewPolicyClassification {
  const root = resolve(bookRoot);
  const meta = readJson(join(root, "meta.json"));
  if (meta.id !== presentationId) return {state: "blocked", policy: null, policy_sha256: null,
    policy_path: null, anchor_decision_path: null, blockers: ["presentation identity does not match meta.json"]};
  const active = activePolicy(root, presentationId);
  if (active) return active;
  if (hasCompletedDualEvidence(root)) return {state: "retain-legacy", policy: null, policy_sha256: null,
    policy_path: null, anchor_decision_path: null, blockers: []};

  const reviewRoot = join(root, "book-build", "reviews");
  const candidates = existsSync(reviewRoot) ? readdirSync(reviewRoot)
    .filter((name) => /^gap-accepted-[a-f0-9]{16}\.json$/u.test(name)).sort() : [];
  if (candidates.length === 0) return {state: "eligible-unanchored", policy: null, policy_sha256: null,
    policy_path: null, anchor_decision_path: null, blockers: []};
  const approved: Array<{path: string; decision: JsonRecord}> = [];
  try {
    for (const name of candidates) {
      const decision = readJson(join(reviewRoot, name));
      if (decision.kind === "review/decision" && decision.status === "approved") {
        approved.push({path: `book-build/reviews/${name}`, decision});
      }
    }
    const identities = new Set(approved.map(({decision}) => decision.reviewer?.identity));
    if (approved.length === 0 || identities.size !== 1 || identities.has(undefined)) {
      throw new Error("gap reviewer history is absent or ambiguous");
    }
    const coverage = readJson(join(root, "book-build", "coverage-ledger.json"));
    if (coverage.aggregate_review?.status !== "approved"
      || coverage.aggregate_review?.reviewer?.identity !== approved[0]!.decision.reviewer?.identity) {
      throw new Error("gap decision does not match approved coverage evidence");
    }
    const policy = buildReviewPolicy(presentationId, approved[0]!.decision as {
      reviewer: {identity: string; role: string}; reviewed_at: string;
    });
    const sha256 = reviewPolicySha256(policy);
    return {state: "eligible-anchored", policy, policy_sha256: sha256,
      policy_path: policyPath(sha256), anchor_decision_path: approved[0]!.path, blockers: []};
  } catch {
    return {state: "blocked", policy: null, policy_sha256: null,
      policy_path: null, anchor_decision_path: null, blockers: ["legacy gap review history cannot establish one truthful human policy"]};
  }
}
