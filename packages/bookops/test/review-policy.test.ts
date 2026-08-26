import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {classifyReviewPolicy, policyPath} from "../src/reviews/policy.ts";

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-review-policy-"));
  mkdirSync(join(root, "book-build", "reviews"), {recursive: true});
  writeFileSync(join(root, "meta.json"), '{"id":"book-a"}\n');
  writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 1,
    units: [{source_unit_id: "u1", review_status: "mapped"}],
    aggregate_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}));
  writeFileSync(join(root, "book-build", "claim-ledger.json"), JSON.stringify({schema_version: 1,
    claims: [{claim_id: "C1", independent_review_outcome: {status: "pending", reviewer: null}}],
    semantic_distinctness_review: {status: "pending", reviewer: null}}));
  writeFileSync(join(root, "book-build", "thread-skeleton.json"), JSON.stringify({schema_version: 1,
    threads: [{thread_id: "T1", approval_status: "candidate"}]}));
  writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({schema_version: 1,
    editorial_approval: {status: "pending", reviewer: null}, independent_approval: {status: "pending", reviewer: null}}));
  return root;
}

function gapDecision(identity = "Human Reviewer") {
  return {schema_version: 1, kind: "review/decision", packet_id: "a".repeat(64), status: "approved",
    reviewer: {identity, role: "accountable editor"}, reviewed_at: "2026-08-25T01:00:00.000Z",
    rationale: "I reviewed the exact coverage evidence and found no unresolved material gap.", scores: []};
}

describe("accountable review policy classification", () => {
  it("classifies an untouched legacy book as eligible but unanchored", () => {
    const root = fixture();
    try {
      expect(classifyReviewPolicy({bookRoot: root, presentationId: "book-a"})).toMatchObject({
        state: "eligible-unanchored", policy: null, blockers: [],
      });
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("imports one immutable gap reviewer as the proposed policy anchor", () => {
    const root = fixture();
    try {
      const decision = gapDecision();
      writeFileSync(join(root, "book-build", "reviews", "gap-accepted-aaaaaaaaaaaaaaaa.json"), JSON.stringify(decision));
      writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 1,
        units: [{source_unit_id: "u1", review_status: "independently_reviewed"}],
        aggregate_review: {status: "approved", reviewer: decision.reviewer,
          reviewed_at: decision.reviewed_at, rationale: decision.rationale}}));
      const result = classifyReviewPolicy({bookRoot: root, presentationId: "book-a"});
      expect(result.state).toBe("eligible-anchored");
      expect(result.policy).toMatchObject({schema_version: 2, mode: "single_accountable_human_v2",
        scope: ["graph-approved", "private-authoring-complete"], reviewer: decision.reviewer});
      expect(result.policy_sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(result.policy_path).toBe(policyPath(result.policy_sha256!));
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("blocks ambiguous or fabricated gap reviewer history", () => {
    const root = fixture();
    try {
      for (const [suffix, identity] of [["a", "Human One"], ["b", "Human Two"]]) {
        writeFileSync(join(root, "book-build", "reviews", `gap-accepted-${suffix.repeat(16)}.json`), JSON.stringify(gapDecision(identity)));
      }
      expect(classifyReviewPolicy({bookRoot: root, presentationId: "book-a"})).toMatchObject({state: "blocked"});
      rmSync(join(root, "book-build", "reviews"), {recursive: true, force: true});
      mkdirSync(join(root, "book-build", "reviews"), {recursive: true});
      writeFileSync(join(root, "book-build", "reviews", "gap-accepted-cccccccccccccccc.json"), JSON.stringify(gapDecision("Codex")));
      expect(classifyReviewPolicy({bookRoot: root, presentationId: "book-a"})).toMatchObject({state: "blocked"});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("retains completed dual-person graph evidence as legacy v1", () => {
    const root = fixture();
    try {
      writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({schema_version: 1,
        editorial_approval: {status: "approved", reviewer: {identity: "Lead Human", role: "editor"}},
        independent_approval: {status: "approved", reviewer: {identity: "Second Human", role: "reviewer"}}}));
      expect(classifyReviewPolicy({bookRoot: root, presentationId: "book-a"})).toMatchObject({
        state: "retain-legacy", policy: null,
      });
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
