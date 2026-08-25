export const ACCOUNTABLE_REVIEW_MODE: "single_accountable_human_v1";
export const ACCOUNTABLE_HUMAN_GATES: readonly [
  "gap-accepted",
  "graph-approved",
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
];

export interface ReviewPolicyV1 {
  schema_version: 1;
  kind: "review/policy";
  mode: typeof ACCOUNTABLE_REVIEW_MODE;
  presentation_id: string;
  reviewer: {identity: string; role: string};
  scope: Array<(typeof ACCOUNTABLE_HUMAN_GATES)[number]>;
  effective_at: string;
  authorization: {basis: string; reference: string};
}

export function canonicalJson(value: unknown): string;
export function sha256Hex(value: string | Uint8Array): string;
export function validateReviewPolicy(value: unknown): ReviewPolicyV1;
export function reviewPolicySha256(value: unknown): string;
export function reviewableCore(path: string, value: unknown): Record<string, unknown>;
export function reviewableCoreSha256(path: string, value: unknown): string;
