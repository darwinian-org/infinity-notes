export const LEGACY_ACCOUNTABLE_REVIEW_MODE: "single_accountable_human_v1";
export const ACCOUNTABLE_REVIEW_MODE: "single_accountable_human_v2";
export const LEGACY_ACCOUNTABLE_HUMAN_GATES: readonly [
  "gap-accepted",
  "graph-approved",
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
];
export const ACCOUNTABLE_HUMAN_GATES: readonly [
  "graph-approved",
  "private-authoring-complete",
];

export interface ReviewPolicyV1 {
  schema_version: 1;
  kind: "review/policy";
  mode: typeof LEGACY_ACCOUNTABLE_REVIEW_MODE;
  presentation_id: string;
  reviewer: {identity: string; role: string};
  scope: Array<(typeof LEGACY_ACCOUNTABLE_HUMAN_GATES)[number]>;
  effective_at: string;
  authorization: {basis: string; reference: string};
}

export interface ReviewPolicyV2 {
  schema_version: 2;
  kind: "review/policy";
  mode: typeof ACCOUNTABLE_REVIEW_MODE;
  presentation_id: string;
  reviewer: {identity: string; role: string};
  scope: Array<(typeof ACCOUNTABLE_HUMAN_GATES)[number]>;
  effective_at: string;
  authorization: {basis: string; reference: string};
}

export type ReviewPolicy = ReviewPolicyV1 | ReviewPolicyV2;

export interface AgentVerificationContext {
  presentationId?: string;
  attemptId?: string;
  epoch?: number;
  verifiedAt?: string;
  now?: Date | number;
}

export function canonicalJson(value: unknown): string;
export function sha256Hex(value: string | Uint8Array): string;
export function validateReviewPolicy(value: unknown): ReviewPolicy;
export function reviewPolicySha256(value: unknown): string;
export function reviewableCore(path: string, value: unknown): Record<string, unknown>;
export function reviewableCoreSha256(path: string, value: unknown): string;
export function validateCoverageVerificationRecord(
  value: unknown,
  context?: AgentVerificationContext,
): Record<string, unknown>;
export function validateDecoderVerificationRecord(
  value: unknown,
  context?: AgentVerificationContext,
): Record<string, unknown>;
