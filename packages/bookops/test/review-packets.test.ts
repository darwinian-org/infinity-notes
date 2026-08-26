import {existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {createReviewPacket} from "../src/reviews/packets.ts";
import {applyGapReviewDecision, recordReviewDecision, verifyReviewDecision} from "../src/reviews/records.ts";
import {reviewPolicySha256, type ReviewPolicyV1} from "@infinity-notes/review-contracts";

const accountablePolicy: ReviewPolicyV1 = {
  schema_version: 1, kind: "review/policy", mode: "single_accountable_human_v1",
  presentation_id: "book-a", reviewer: {identity: "Human Reviewer", role: "accountable editor"},
  scope: ["gap-accepted", "graph-approved", "decoder-accepted", "private-authoring-complete", "release-eligible"],
  effective_at: "2026-08-23T00:00:00.000Z",
  authorization: {basis: "Owner-approved BookOps governance", reference: "architecture://I332-AHR-A1/v1.0"},
};

describe("hash-bound review packets", () => {
  it("binds accountable packet v2 to policy, expected reviewer, raw bytes, and reviewable core", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-"));
    try {
      mkdirSync(join(root, "book-build"));
      writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 2,
        units: [{source_unit_id: "u1", reasoning: ["reason"], review_status: "mapped"}],
        aggregate_review: {status: "pending"}}));
      const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "gap-accepted",
        artifactPaths: ["book-build/coverage-ledger.json"], reviewPolicy: accountablePolicy,
        generatedAt: "2026-08-23T00:00:00.000Z"});
      expect(packet).toMatchObject({schema_version: 2, review_policy_sha256: reviewPolicySha256(accountablePolicy),
        expected_reviewer: accountablePolicy.reviewer});
      expect(packet.artifacts[0]?.reviewable_core_sha256).toMatch(/^[a-f0-9]{64}$/u);
      const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
        status: "approved", reviewer: accountablePolicy.reviewer, reviewed_at: "2026-08-23T01:00:00.000Z",
        rationale: "I reviewed the exact accountable coverage dossier and found no unresolved material gap.", scores: []};
      expect(verifyReviewDecision({bookRoot: root, packet, decision})).toMatchObject({status: "approved"});
      expect(() => verifyReviewDecision({bookRoot: root, packet, decision: {...decision,
        reviewer: {identity: "Another Human", role: "accountable editor"}}})).toThrow(/policy|designated|accountable/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("binds exact artifacts and leaves every human field pending", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-"));
    try {
      mkdirSync(join(root, "book-build"));
      writeFileSync(join(root, "book-build", "coverage-ledger.json"), "{}\n");
      const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "gap",
        artifactPaths: ["book-build/coverage-ledger.json"], leadIdentity: "Lead Editor",
        generatedAt: "2026-08-23T00:00:00.000Z"});
      expect(packet.artifacts[0]).toMatchObject({path: "book-build/coverage-ledger.json"});
      expect(packet.artifacts[0]?.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(packet.decision_template).toEqual({status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("accepts safe human-readable Unicode note paths while rejecting traversal", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-paths-"));
    try {
      mkdirSync(join(root, "notes", "threads"), {recursive: true});
      const readable = "notes/threads/Class struggle — history’s motor.md";
      writeFileSync(join(root, readable), "# Thread\n");
      const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "decoder-accepted",
        artifactPaths: [readable], reviewPolicy: accountablePolicy,
        generatedAt: "2026-08-23T00:00:00.000Z"});
      expect(packet.artifacts[0]?.path).toBe(readable);
      expect(() => createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "decoder-accepted",
        artifactPaths: ["notes/../outside.md"], reviewPolicy: accountablePolicy,
        generatedAt: "2026-08-23T00:00:00.000Z"})).toThrow();
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("accepts a specific independent decision and rejects fabrication, generic rationale, sameness, and drift", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-"));
    try {
      mkdirSync(join(root, "book-build"));
      const artifact = join(root, "book-build", "claim-ledger.json");
      writeFileSync(artifact, "{\"claims\":[]}\n");
      const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "graph",
        artifactPaths: ["book-build/claim-ledger.json"], leadIdentity: "Lead Editor",
        generatedAt: "2026-08-23T00:00:00.000Z"});
      const valid = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
        status: "approved", reviewer: {identity: "Independent Human", role: "independent editor"},
        reviewed_at: "2026-08-23T01:00:00.000Z",
        rationale: "I reviewed the bound claims and evidence, including their distinctions and qualifications.", scores: []};
      expect(verifyReviewDecision({bookRoot: root, packet, decision: valid})).toMatchObject({status: "approved"});
      expect(() => verifyReviewDecision({bookRoot: root, packet, decision: {...valid, reviewer: {identity: "Codex AI", role: "reviewer"}}})).toThrow(/AI|fabricat/i);
      expect(() => verifyReviewDecision({bookRoot: root, packet, decision: {...valid, rationale: "Looks good."}})).toThrow(/rationale/i);
      expect(() => verifyReviewDecision({bookRoot: root, packet, decision: {...valid, reviewer: {identity: "Lead Editor", role: "independent editor"}}})).toThrow(/independent/i);
      writeFileSync(artifact, "{\"claims\":[1]}\n");
      expect(() => verifyReviewDecision({bookRoot: root, packet, decision: valid})).toThrow(/drift/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("records an immutable decision before applying approved gap review to the coverage ledger", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-"));
    try {
      mkdirSync(join(root, "book-build"));
      const coveragePath = join(root, "book-build", "coverage-ledger.json");
      writeFileSync(coveragePath, `${JSON.stringify({schema_version: 1,
        units: [{source_unit_id: "unit-1", review_status: "mapped"}],
        aggregate_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}, null, 2)}\n`);
      const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "gap-review",
        artifactPaths: ["book-build/coverage-ledger.json"], leadIdentity: "Lead Editor",
        generatedAt: "2026-08-23T00:00:00.000Z"});
      const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
        status: "approved", reviewer: {identity: "Independent Human", role: "independent editor"},
        reviewed_at: "2026-08-23T01:00:00.000Z",
        rationale: "I checked every mapped unit, exclusion, qualification, and recorded gap against the bound source map.", scores: []};
      const decisionPath = join(root, "book-build", "reviews", "gap.json");
      recordReviewDecision({bookRoot: root, packet, decision, outputPath: decisionPath});
      expect(existsSync(decisionPath)).toBe(true);
      applyGapReviewDecision({bookRoot: root, packet, decision});
      const coverage = JSON.parse(readFileSync(coveragePath, "utf8"));
      expect(coverage.units[0].review_status).toBe("independently_reviewed");
      expect(coverage.aggregate_review).toMatchObject({status: "approved", method: "human_editorial_review",
        reviewer: decision.reviewer});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
