import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {applyReviewDecision} from "../src/reviews/applications.ts";

const reviewer = {identity: "Independent Human", role: "independent editor"};
const decision = {status: "approved", reviewer, reviewed_at: "2026-08-25T01:00:00.000Z",
  rationale: "I reviewed the exact bound evidence and found the material requirements satisfied.", scores: []};
const packet = {review_type: "graph-approved"} as never;

describe("gate-specific review applications", () => {
  it("applies one accountable graph decision and binds profile hashes to final bytes", () => {
    const root = mkdtempSync(join(tmpdir(), "review-app-accountable-"));
    mkdirSync(join(root, "book-build"));
    const build = join(root, "book-build");
    const policySha = "f".repeat(64);
    const path = "book-build/reviews/graph-approved-aaaaaaaaaaaaaaaa.json";
    const pending = {status: "pending", reviewer: null, reviewed_at: null, rationale: null,
      method: "human_accountable_review", review_policy_sha256: policySha, review_record_path: null};
    const files: Record<string, unknown> = {
      "source-manifest.json": {schema_version: 2}, "source-unit-map.json": {schema_version: 1},
      "coverage-ledger.json": {schema_version: 2}, "visual-inventory.json": {schema_version: 1},
      "image-manifest.json": {schema_version: 1},
      "claim-ledger.json": {schema_version: 2, claims: [{claim_id: "C1", accountable_review_outcome: pending}],
        semantic_distinctness_review: pending},
      "thread-skeleton.json": {schema_version: 2, threads: [{thread_id: "T1", approval_status: "candidate"}]},
      "book-profile.json": {schema_version: 2, profile_fingerprint: "e".repeat(64), review_policy_sha256: policySha,
        accountable_approval: {...pending, reviewed_artifact_hashes: {
          source_manifest: "0".repeat(64), source_unit_map: "0".repeat(64), coverage_ledger: "0".repeat(64),
          claim_ledger: "0".repeat(64), thread_skeleton: "0".repeat(64), visual_inventory: "0".repeat(64),
          image_manifest: "0".repeat(64), profile_fingerprint: "e".repeat(64),
        }}},
    };
    for (const [name, value] of Object.entries(files)) writeFileSync(join(build, name), `${JSON.stringify(value)}\n`);
    const accountableDecision = {...decision, reviewer: {identity: "Human Reviewer", role: "accountable editor"}};
    const accountablePacket = {schema_version: 2, review_type: "graph-approved",
      review_policy_sha256: policySha, expected_reviewer: accountableDecision.reviewer} as never;
    try {
      applyReviewDecision({applyAdapter: "graph-review", bookRoot: root, packet: accountablePacket,
        decision: accountableDecision, decisionPath: path});
      const claims = JSON.parse(readFileSync(join(build, "claim-ledger.json"), "utf8"));
      const skeleton = JSON.parse(readFileSync(join(build, "thread-skeleton.json"), "utf8"));
      const profile = JSON.parse(readFileSync(join(build, "book-profile.json"), "utf8"));
      expect(claims.claims[0].accountable_review_outcome).toMatchObject({status: "approved",
        reviewer: accountableDecision.reviewer, review_policy_sha256: policySha, review_record_path: path});
      expect(claims.semantic_distinctness_review.method).toBe("human_accountable_review");
      expect(skeleton.threads[0].approval_status).toBe("approved");
      expect(profile.accountable_approval).toMatchObject({status: "approved",
        reviewer: accountableDecision.reviewer, review_policy_sha256: policySha, review_record_path: path});
      expect(profile.accountable_approval.reviewed_artifact_hashes.claim_ledger).toBe(
        createHash("sha256").update(readFileSync(join(build, "claim-ledger.json"))).digest("hex"));
      expect(profile.accountable_approval.reviewed_artifact_hashes.thread_skeleton).toBe(
        createHash("sha256").update(readFileSync(join(build, "thread-skeleton.json"))).digest("hex"));
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("applies independent graph evidence while preserving prior lead approval", () => {
    const root = mkdtempSync(join(tmpdir(), "review-app-graph-"));
    mkdirSync(join(root, "book-build"));
    const hashes = {source_manifest: "a".repeat(64)};
    writeFileSync(join(root, "book-build", "claim-ledger.json"), JSON.stringify({claims: [{claim_id: "C1",
      independent_review_outcome: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}],
      semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}));
    writeFileSync(join(root, "book-build", "thread-skeleton.json"), JSON.stringify({threads: [{thread_id: "T1", approval_status: "candidate"}]}));
    writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({
      editorial_approval: {status: "approved", reviewer: {identity: "Lead Human", role: "lead editor"},
        reviewed_at: "2026-08-25T00:30:00.000Z", rationale: "Lead synthesis approved.", reviewed_artifact_hashes: hashes},
      independent_approval: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, reviewed_artifact_hashes: hashes},
    }));
    try {
      applyReviewDecision({applyAdapter: "graph-review", bookRoot: root, packet, decision});
      const claims = JSON.parse(readFileSync(join(root, "book-build", "claim-ledger.json"), "utf8"));
      const profile = JSON.parse(readFileSync(join(root, "book-build", "book-profile.json"), "utf8"));
      expect(claims.claims[0].independent_review_outcome).toMatchObject({status: "approved", reviewer});
      expect(claims.semantic_distinctness_review.method).toBe("human_editorial_review");
      expect(profile.editorial_approval.reviewer.identity).toBe("Lead Human");
      expect(profile.independent_approval).toMatchObject({status: "approved", reviewer});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("refuses independent graph application before truthful lead approval", () => {
    const root = mkdtempSync(join(tmpdir(), "review-app-graph-")); mkdirSync(join(root, "book-build"));
    writeFileSync(join(root, "book-build", "claim-ledger.json"), "{\"claims\":[]}\n");
    writeFileSync(join(root, "book-build", "thread-skeleton.json"), "{\"threads\":[]}\n");
    writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({editorial_approval: {status: "pending"}}));
    try { expect(() => applyReviewDecision({applyAdapter: "graph-review", bookRoot: root, packet, decision})).toThrow(/lead editorial approval/i); }
    finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("writes hash-bound decoder acceptance from complete human scores", () => {
    const root = mkdtempSync(join(tmpdir(), "review-app-decoder-")); mkdirSync(join(root, "book-build", "sections"), {recursive: true});
    writeFileSync(join(root, "book-build", "sections", "one.json"), "{}\n");
    writeFileSync(join(root, "book-build", "validation-report.json"), JSON.stringify({status: "passed"}));
    const scored = {...decision, scores: [{kind: "concept", id: "class", name: "Class", path: "concepts/Class.md",
      note_sha256: "a".repeat(64), disposition: "accepted", dimensions: [
        {dimension: "definition", score: 2, rationale: "The rendered definition is source-specific and sufficient."},
      ]}]};
    try {
      applyReviewDecision({applyAdapter: "decoder-review", bookRoot: root, packet, decision: scored});
      const report = JSON.parse(readFileSync(join(root, "book-build", "validation-report.json"), "utf8"));
      expect(report.decoder_acceptance).toMatchObject({rubric_version: 1, status: "passed", notes: scored.scores,
        review: {method: "human_decoder_review", reviewer}});
      expect(report.decoder_acceptance.section_records_sha256).toMatch(/^[a-f0-9]{64}$/);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("binds Welcome distinctness to the exact paths fingerprint", () => {
    const root = mkdtempSync(join(tmpdir(), "review-app-welcome-")); mkdirSync(join(root, "book-build"));
    writeFileSync(join(root, "book-build", "book-config.json"), JSON.stringify({welcome: {
      paths_fingerprint: "a".repeat(64), semantic_distinctness_review: {status: "pending"}}}));
    try {
      applyReviewDecision({applyAdapter: "private-completion-review", bookRoot: root, packet, decision});
      const config = JSON.parse(readFileSync(join(root, "book-build", "book-config.json"), "utf8"));
      expect(config.welcome.semantic_distinctness_review).toMatchObject({status: "approved", reviewer,
        method: "human_editorial_review", reviewed_paths_sha256: "a".repeat(64)});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
