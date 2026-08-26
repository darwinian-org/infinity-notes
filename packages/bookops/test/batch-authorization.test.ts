import {describe, expect, it} from "vitest";
import {validateBatchAuthorization} from "../src/stores/batch-authorizations.ts";

function authorization(overrides: Record<string, unknown> = {}) {
  return {schema_version: 2, kind: "batch/authorization", authorization_id: "auth-29",
    batch_id: "batch-29", authorized_at: "2026-08-25T00:00:00.000Z",
    effective_from: "2026-08-25T00:00:00.000Z", effective_until: "2027-08-25T00:00:00.000Z",
    authorized_by: "Project Owner", revocation_state: "not-revoked", revoked_at: null,
    author_identities: ["agent:author-1", "agent:author-2"],
    accountable_reviewer: {identity: "Human Reviewer", role: "accountable editor"},
    reviewer_truth: {human_only: true, single_accountable_reviewer: true,
      synthetic_approvals_prohibited: true},
    public_identity_scan: {required_before_each_release: true,
      comparison: "tracked-curation-vs-live-catalog", owner_disposition_on_mismatch: true},
    repair_budget_per_presentation: 1, max_parallel_production_releases: 1,
    presentations: ["book-a", "book-b"], ...overrides};
}

describe("accountable batch authorization", () => {
  it("admits agent authors with exactly one accountable human reviewer", () => {
    const result = validateBatchAuthorization(authorization());
    expect(result).toMatchObject({schema_version: 2, accountable_reviewer: {
      identity: "Human Reviewer", role: "accountable editor"}});
    expect(result.authorization_sha256).toMatch(/^[a-f0-9]{64}$/u);
  });

  it("rejects synthetic, missing, or plural reviewer authority", () => {
    expect(() => validateBatchAuthorization(authorization({accountable_reviewer: {
      identity: "Codex", role: "AI reviewer"}}))).toThrow(/AI|synthetic|human/i);
    expect(() => validateBatchAuthorization(authorization({accountable_reviewer: null}))).toThrow(/reviewer|record/i);
    expect(() => validateBatchAuthorization(authorization({reviewer_identities: ["Human One", "Human Two"]})))
      .toThrow(/unknown|field|contract|reviewer/i);
  });
});
