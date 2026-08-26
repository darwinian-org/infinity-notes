import {readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {planAccountablePolicyMigration} from "../src/reviews/migrate-policy.ts";
import {buildReviewPolicy} from "../src/reviews/policy.ts";

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-policy-migration-"));
  mkdirSync(join(root, "book-build", "reviews"), {recursive: true});
  writeFileSync(join(root, "meta.json"), '{"id":"book-a"}\n');
  const reviewer = {identity: "Human Reviewer", role: "accountable editor"};
  writeFileSync(join(root, "book-build", "reviews", "gap-accepted-aaaaaaaaaaaaaaaa.json"), JSON.stringify({
    schema_version: 1, kind: "review/decision", packet_id: "a".repeat(64), status: "approved", reviewer,
    reviewed_at: "2026-08-25T01:00:00.000Z",
    rationale: "I reviewed the exact coverage evidence and found no unresolved material gap.", scores: [],
  }));
  writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 1,
    units: [{source_unit_id: "u1", reasoning: ["reason"], review_status: "independently_reviewed"}],
    aggregate_review: {status: "approved", reviewer, reviewed_at: "2026-08-25T01:00:00.000Z",
      rationale: "I reviewed the exact coverage evidence and found no unresolved material gap."}}));
  writeFileSync(join(root, "book-build", "claim-ledger.json"), JSON.stringify({schema_version: 1,
    claims: [{claim_id: "C1", canonical_claim: "Claim", independent_review_outcome: {status: "pending", reviewer: null}}],
    semantic_distinctness_review: {status: "pending", reviewer: null}}));
  writeFileSync(join(root, "book-build", "thread-skeleton.json"), JSON.stringify({schema_version: 1,
    threads: [{thread_id: "T1", thread_name: "Root", approval_status: "candidate"}]}));
  writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({schema_version: 1,
    adaptive_depth_rationale: "Source responsive.", profile_fingerprint: "a".repeat(64),
    editorial_approval: {status: "pending", reviewer: null}, independent_approval: {status: "pending", reviewer: null}}));
  return root;
}

describe("accountable policy migration planning", () => {
  it("plans deterministic v2 projections without writing the book", () => {
    const root = fixture();
    try {
      const before = readFileSync(join(root, "book-build", "coverage-ledger.json"));
      const first = planAccountablePolicyMigration({bookRoot: root, presentationId: "book-a"});
      const second = planAccountablePolicyMigration({bookRoot: root, presentationId: "book-a"});
      expect(second).toEqual(first);
      expect(first.status).toBe("eligible-anchored");
      expect(first.policy_sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(first.mutations.map((item) => item.path)).toEqual([
        "book-build/book-profile.json", "book-build/claim-ledger.json",
        "book-build/coverage-ledger.json", "book-build/thread-skeleton.json",
      ]);
      expect(first.mutations.every((item) => item.before_sha256 !== item.after_sha256)).toBe(true);
      expect(first.next_records["book-build/coverage-ledger.json"].units[0].review_status).toBe("accountably_reviewed");
      expect(first.next_records["book-build/claim-ledger.json"].claims[0]).toHaveProperty("accountable_review_outcome");
      expect(first.next_records["book-build/claim-ledger.json"].claims[0]).not.toHaveProperty("independent_review_outcome");
      expect(first.next_records["book-build/claim-ledger.json"].claims[0].accountable_review_outcome).toMatchObject({
        method: "human_accountable_review", review_policy_sha256: first.policy_sha256, review_record_path: null,
      });
      expect(first.next_records["book-build/claim-ledger.json"].semantic_distinctness_review).toMatchObject({
        method: "human_accountable_review", review_policy_sha256: first.policy_sha256, review_record_path: null,
      });
      expect(first.next_records["book-build/book-profile.json"]).toHaveProperty("accountable_approval");
      expect(first.next_records["book-build/book-profile.json"]).not.toHaveProperty("editorial_approval");
      expect(first.next_records["book-build/book-profile.json"].accountable_approval).toMatchObject({
        method: "human_accountable_review", review_policy_sha256: first.policy_sha256, review_record_path: null,
      });
      expect(readFileSync(join(root, "book-build", "coverage-ledger.json"))).toEqual(before);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("returns no mutation plan for completed dual-person evidence", () => {
    const root = fixture();
    try {
      const profilePath = join(root, "book-build", "book-profile.json");
      const profile = JSON.parse(readFileSync(profilePath, "utf8"));
      profile.editorial_approval = {status: "approved", reviewer: {identity: "Lead Human", role: "editor"}};
      profile.independent_approval = {status: "approved", reviewer: {identity: "Second Human", role: "reviewer"}};
      writeFileSync(profilePath, JSON.stringify(profile));
      expect(planAccountablePolicyMigration({bookRoot: root, presentationId: "book-a"})).toMatchObject({
        status: "retain-legacy", mutations: [], next_records: {},
      });
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("preserves agent coverage evidence when the first graph decision establishes human policy", () => {
    const root = fixture();
    try {
      rmSync(join(root, "book-build", "reviews", "gap-accepted-aaaaaaaaaaaaaaaa.json"));
      const coveragePath = join(root, "book-build", "coverage-ledger.json");
      const agentCoverage = {schema_version: 2, units: [{source_unit_id: "u1", reasoning: ["reason"],
        review_status: "agent_verified"}], aggregate_review: {status: "approved",
        method: "independent_agent_coverage_verification", verifier: {attempt_id: "attempt-gap-1", epoch: 1},
        verified_at: "2026-08-25T00:30:00.000Z", rationale: "Every substantive unit was independently verified.",
        verification_record_path: "book-build/coverage-verification.json",
        verification_record_sha256: "f".repeat(64)}};
      writeFileSync(coveragePath, JSON.stringify(agentCoverage));
      const policy = buildReviewPolicy("book-a", {reviewer: {identity: "Human Reviewer", role: "accountable editor"},
        reviewed_at: "2026-08-25T01:00:00.000Z"});
      const plan = planAccountablePolicyMigration({bookRoot: root, presentationId: "book-a", policy,
        anchorDecisionPath: "book-build/reviews/graph-approved-bbbbbbbbbbbbbbbb.json"});
      expect(plan.mutations.map((mutation) => mutation.path)).not.toContain("book-build/coverage-ledger.json");
      expect(plan.next_records["book-build/coverage-ledger.json"]).toEqual(agentCoverage);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
