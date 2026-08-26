import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {canonicalJson} from "@infinity-notes/review-contracts";
import {createReviewPacket} from "../src/reviews/packets.ts";
import {finishReview, planReviewFinish} from "../src/reviews/finish.ts";
import type {ReviewSession} from "../src/reviews/prepare.ts";
import {classifyReviewPolicy} from "../src/reviews/policy.ts";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "bookops-review-finish-"));
  mkdirSync(join(root, "book-build"));
  const coveragePath = join(root, "book-build", "coverage-ledger.json");
  writeFileSync(coveragePath, `${JSON.stringify({schema_version: 1,
    units: [{source_unit_id: "unit-1", review_status: "mapped"}],
    aggregate_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}, null, 2)}\n`);
  const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "gap-accepted",
    artifactPaths: ["book-build/coverage-ledger.json"], leadIdentity: "Lead Editor",
    generatedAt: "2026-08-25T00:00:00.000Z"});
  const session: ReviewSession = {
    schema_version: 1, kind: "review/session", session_id: "b".repeat(64),
    presentation_id: "book-a", gate_id: "gap-accepted", prerequisite_gate: "mapped",
    view: "coverage", packet_id: packet.packet_id, validator_fingerprint: "c".repeat(64),
    artifact_manifest_sha256: "d".repeat(64), generated_at: "2026-08-25T00:00:00.000Z",
    remote_policy: "forbidden", public_preview_eligible: false,
    material_questions: ["Is coverage complete?"], changed_artifacts: [], status: "ready", blockers: [],
  };
  const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
    status: "approved", reviewer: {identity: "Independent Human", role: "independent editor"},
    reviewed_at: "2026-08-25T01:00:00.000Z",
    rationale: "I reviewed every mapped unit, exclusion, qualification, and recorded gap in the bound dossier.", scores: []};
  return {root, coveragePath, packet, session, decision};
}

function accountableGraphFixture() {
  const root = mkdtempSync(join(tmpdir(), "bookops-review-finish-accountable-"));
  const build = join(root, "book-build");
  mkdirSync(join(build, "reviews"), {recursive: true});
  writeFileSync(join(root, "meta.json"), '{"id":"book-a"}\n');
  const reviewer = {identity: "Human Reviewer", role: "accountable editor"};
  const gapDecision = {schema_version: 1, kind: "review/decision", packet_id: "a".repeat(64),
    status: "approved", reviewer, reviewed_at: "2026-08-24T00:00:00.000Z",
    rationale: "I reviewed the exact coverage evidence and found no unresolved material gap.", scores: []};
  writeFileSync(join(build, "reviews", "gap-accepted-aaaaaaaaaaaaaaaa.json"), JSON.stringify(gapDecision));
  const records: Record<string, unknown> = {
    "source-manifest.json": {schema_version: 2}, "source-unit-map.json": {schema_version: 1},
    "visual-inventory.json": {schema_version: 1}, "image-manifest.json": {schema_version: 1},
    "coverage-ledger.json": {schema_version: 1, units: [{source_unit_id: "u1", reasoning: ["reason"],
      review_status: "independently_reviewed"}], aggregate_review: {status: "approved", reviewer,
      reviewed_at: gapDecision.reviewed_at, rationale: gapDecision.rationale}},
    "claim-ledger.json": {schema_version: 1, claims: [{claim_id: "C1", canonical_claim: "Claim",
      independent_review_outcome: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}],
      semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}},
    "thread-skeleton.json": {schema_version: 1, threads: [{thread_id: "T1", thread_name: "Root",
      approval_status: "candidate"}]},
    "book-profile.json": {schema_version: 1, profile_fingerprint: "b".repeat(64),
      editorial_approval: {status: "pending", reviewer: null, reviewed_at: null, rationale: null,
        reviewed_artifact_hashes: {}}, independent_approval: {status: "pending", reviewer: null,
        reviewed_at: null, rationale: null, reviewed_artifact_hashes: {}}},
  };
  for (const [name, value] of Object.entries(records)) writeFileSync(join(build, name), `${JSON.stringify(value)}\n`);
  const classification = classifyReviewPolicy({bookRoot: root, presentationId: "book-a"});
  if (!classification.policy) throw new Error("fixture policy was not anchored");
  const artifactPaths = Object.keys(records).map((name) => `book-build/${name}`);
  const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "graph-approved",
    artifactPaths, reviewPolicy: classification.policy, generatedAt: "2026-08-25T00:00:00.000Z"});
  const session: ReviewSession = {schema_version: 1, kind: "review/session", session_id: "c".repeat(64),
    presentation_id: "book-a", gate_id: "graph-approved", prerequisite_gate: "gap-accepted", view: "graph",
    packet_id: packet.packet_id, validator_fingerprint: "d".repeat(64), artifact_manifest_sha256: "e".repeat(64),
    generated_at: "2026-08-25T00:00:00.000Z", remote_policy: "forbidden", public_preview_eligible: false,
    material_questions: ["Is the graph faithful?"], changed_artifacts: [], status: "ready", blockers: []};
  const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id, status: "approved",
    reviewer, reviewed_at: "2026-08-25T01:00:00.000Z",
    rationale: "I reviewed every bound claim, distinction, parent edge, qualification, and graph relationship.", scores: []};
  return {root, build, packet, session, decision, classification};
}

function accountableGapFixture() {
  const root = mkdtempSync(join(tmpdir(), "bookops-review-finish-gap-v2-"));
  const build = join(root, "book-build");
  mkdirSync(build, {recursive: true});
  writeFileSync(join(root, "meta.json"), '{"id":"book-a"}\n');
  const records: Record<string, unknown> = {
    "coverage-ledger.json": {schema_version: 1, units: [{source_unit_id: "u1", reasoning: ["reason"],
      review_status: "mapped"}], aggregate_review: {status: "pending", reviewer: null,
      reviewed_at: null, rationale: null}},
    "claim-ledger.json": {schema_version: 1, claims: [{claim_id: "C1", canonical_claim: "Claim",
      independent_review_outcome: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}],
      semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}},
    "thread-skeleton.json": {schema_version: 1, threads: [{thread_id: "T1", thread_name: "Root",
      approval_status: "candidate"}]},
    "book-profile.json": {schema_version: 1, profile_fingerprint: "b".repeat(64),
      editorial_approval: {status: "pending", reviewer: null, reviewed_at: null, rationale: null,
        reviewed_artifact_hashes: {}}, independent_approval: {status: "pending", reviewer: null,
        reviewed_at: null, rationale: null, reviewed_artifact_hashes: {}}},
  };
  for (const [name, value] of Object.entries(records)) writeFileSync(join(build, name), `${JSON.stringify(value)}\n`);
  const packet = createReviewPacket({bookRoot: root, presentationId: "book-a", reviewType: "gap-accepted",
    artifactPaths: Object.keys(records).map((name) => `book-build/${name}`), reviewPolicy: null,
    generatedAt: "2026-08-25T00:00:00.000Z"});
  const session: ReviewSession = {schema_version: 1, kind: "review/session", session_id: "c".repeat(64),
    presentation_id: "book-a", gate_id: "gap-accepted", prerequisite_gate: "mapped", view: "coverage",
    packet_id: packet.packet_id, validator_fingerprint: "d".repeat(64), artifact_manifest_sha256: "e".repeat(64),
    generated_at: "2026-08-25T00:00:00.000Z", remote_policy: "forbidden", public_preview_eligible: false,
    material_questions: ["Is coverage complete?"], changed_artifacts: [], status: "ready", blockers: []};
  const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id, status: "approved",
    reviewer: {identity: "Human Reviewer", role: "accountable editor"}, reviewed_at: "2026-08-25T01:00:00.000Z",
    rationale: "I reviewed every mapped unit, exclusion, qualification, and material gap in the exact dossier.", scores: []};
  return {root, build, packet, session, decision};
}

describe("review finish", () => {
  it("plans reader-architecture approval for a canonical pending-human dossier", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-finish-welcome-ready-"));
    const build = join(root, "book-build");
    mkdirSync(build, {recursive: true});
    const paths = Array.from({length: 7}, (_, index) => ({path_id: `path-${index + 1}`,
      label: `Route ${index + 1}`, status: "approved",
      rationale: `Route ${index + 1} preserves a distinct source-grounded entrance into the root argument.`,
      representative_claim_ids: ["C1"], items: [{thread: "Root", description: "Decode the root claim."}]}));
    const fingerprint = createHash("sha256").update(canonicalJson(paths)).digest("hex");
    writeFileSync(join(build, "book-config.json"), JSON.stringify({root_thread: "Root", welcome: {
      summary: ["A complete map."], reading_paths: paths, paths_fingerprint: fingerprint,
      semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}}));
    writeFileSync(join(build, "book-profile.json"), JSON.stringify({welcome_path_minimum: 7}));
    writeFileSync(join(build, "thread-skeleton.json"), JSON.stringify({threads: [
      {thread_name: "Root", claim_id: "C1", parent_thread_id: null, approval_status: "approved"},
    ]}));
    const packet = createReviewPacket({bookRoot: root, presentationId: "book-a",
      reviewType: "private-authoring-complete", artifactPaths: ["book-build/book-config.json"],
      leadIdentity: "Lead Editor", generatedAt: "2026-08-25T00:00:00.000Z"});
    const session: ReviewSession = {schema_version: 1, kind: "review/session", session_id: "b".repeat(64),
      presentation_id: "book-a", gate_id: "private-authoring-complete", prerequisite_gate: "decoder-accepted",
      view: "whole-book", packet_id: packet.packet_id, validator_fingerprint: "c".repeat(64),
      artifact_manifest_sha256: "d".repeat(64), generated_at: "2026-08-25T00:00:00.000Z",
      remote_policy: "public-safe-render-only", public_preview_eligible: true,
      material_questions: ["Is reader architecture complete?"], changed_artifacts: [], status: "ready", blockers: []};
    const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
      status: "approved", reviewer: {identity: "Human Reviewer", role: "accountable editor"},
      reviewed_at: "2026-08-25T01:00:00.000Z",
      rationale: "I reviewed the exact reader architecture and its decode paths.", scores: []};
    try {
      expect(planReviewFinish({bookRoot: root, session, packet, decision}))
        .toMatchObject({status: "planned", gate_id: "private-authoring-complete",
          changed_paths: ["book-build/book-config.json"]});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("refuses to plan reader-architecture approval for non-canonical Welcome paths", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-review-finish-welcome-"));
    const build = join(root, "book-build");
    mkdirSync(build, {recursive: true});
    writeFileSync(join(build, "book-config.json"), JSON.stringify({root_thread: "Root", welcome: {
      summary: ["A proposed map."], reading_paths: [{label: "Root route",
        items: [{thread: "Root", description: "Decode the root."}]}]}}));
    writeFileSync(join(build, "book-profile.json"), JSON.stringify({welcome_path_minimum: 7}));
    writeFileSync(join(build, "thread-skeleton.json"), JSON.stringify({threads: [
      {thread_name: "Root", claim_id: "C1", approval_status: "approved"},
    ]}));
    const packet = createReviewPacket({bookRoot: root, presentationId: "book-a",
      reviewType: "private-authoring-complete", artifactPaths: ["book-build/book-config.json"],
      leadIdentity: "Lead Editor", generatedAt: "2026-08-25T00:00:00.000Z"});
    const session: ReviewSession = {schema_version: 1, kind: "review/session", session_id: "b".repeat(64),
      presentation_id: "book-a", gate_id: "private-authoring-complete", prerequisite_gate: "decoder-accepted",
      view: "whole-book", packet_id: packet.packet_id, validator_fingerprint: "c".repeat(64),
      artifact_manifest_sha256: "d".repeat(64), generated_at: "2026-08-25T00:00:00.000Z",
      remote_policy: "public-safe-render-only", public_preview_eligible: true,
      material_questions: ["Is reader architecture complete?"], changed_artifacts: [], status: "ready", blockers: []};
    const decision = {schema_version: 1, kind: "review/decision", packet_id: packet.packet_id,
      status: "approved", reviewer: {identity: "Human Reviewer", role: "accountable editor"},
      reviewed_at: "2026-08-25T01:00:00.000Z",
      rationale: "I reviewed the exact reader architecture and its decode paths.", scores: []};
    try {
      expect(() => planReviewFinish({bookRoot: root, session, packet, decision}))
        .toThrow(/Welcome.*unknown or missing|path_id|at least 7/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("uses the first approved gap decision to create policy and accountable v2 evidence", () => {
    const f = accountableGapFixture();
    try {
      const plan = planReviewFinish({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision});
      expect(plan.review_policy_sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(plan.policy_path).toBe(`book-build/reviews/policies/${plan.review_policy_sha256}.json`);
      expect(plan.changed_paths).toEqual([
        plan.policy_path, "book-build/book-profile.json", "book-build/claim-ledger.json",
        "book-build/coverage-ledger.json", "book-build/thread-skeleton.json",
      ]);
      const result = finishReview({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision,
        apply: true, derive: () => JSON.parse(readFileSync(join(f.build, "coverage-ledger.json"), "utf8"))
          .aggregate_review.status === "approved" ? "gap-accepted" : "mapped"});
      expect(result).toMatchObject({status: "applied", derived_milestone: "gap-accepted"});
      const coverage = JSON.parse(readFileSync(join(f.build, "coverage-ledger.json"), "utf8"));
      expect(coverage).toMatchObject({schema_version: 2, aggregate_review: {status: "approved",
        reviewer: f.decision.reviewer, method: "human_accountable_review",
        review_policy_sha256: plan.review_policy_sha256, review_record_path: result.decision_path}});
      expect(coverage.units[0].review_status).toBe("accountably_reviewed");
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("plans and atomically applies policy migration plus accountable graph evidence", () => {
    const f = accountableGraphFixture();
    try {
      const plan = planReviewFinish({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision});
      expect(plan).toMatchObject({status: "planned", gate_id: "graph-approved",
        review_policy_sha256: f.classification.policy_sha256, policy_path: f.classification.policy_path});
      expect(plan.changed_paths).toEqual([
        f.classification.policy_path,
        "book-build/book-profile.json", "book-build/claim-ledger.json",
        "book-build/coverage-ledger.json", "book-build/thread-skeleton.json",
      ]);
      const result = finishReview({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision,
        apply: true, derive: () => {
          const profile = JSON.parse(readFileSync(join(f.build, "book-profile.json"), "utf8"));
          const claims = JSON.parse(readFileSync(join(f.build, "claim-ledger.json"), "utf8"));
          const skeleton = JSON.parse(readFileSync(join(f.build, "thread-skeleton.json"), "utf8"));
          return profile.accountable_approval?.status === "approved"
            && claims.claims.every((claim: any) => claim.accountable_review_outcome?.status === "approved")
            && skeleton.threads.every((thread: any) => thread.approval_status === "approved")
            ? "graph-approved" : "gap-accepted";
        }});
      expect(result).toMatchObject({status: "applied", derived_milestone: "graph-approved"});
      expect(existsSync(join(f.root, f.classification.policy_path!))).toBe(true);
      expect(JSON.parse(readFileSync(join(f.build, "coverage-ledger.json"), "utf8")).schema_version).toBe(2);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("establishes human graph policy after agent coverage without rewriting verification evidence", () => {
    const f = accountableGraphFixture();
    try {
      rmSync(join(f.build, "reviews", "gap-accepted-aaaaaaaaaaaaaaaa.json"));
      const coveragePath = join(f.build, "coverage-ledger.json");
      const agentCoverage = {schema_version: 2, units: [{source_unit_id: "u1", reasoning: ["reason"],
        review_status: "agent_verified"}], aggregate_review: {status: "approved",
        method: "independent_agent_coverage_verification", verifier: {attempt_id: "attempt-gap-1", epoch: 1},
        verified_at: "2026-08-24T00:00:00.000Z", rationale: "Every substantive unit was independently verified.",
        verification_record_path: "book-build/coverage-verification.json",
        verification_record_sha256: "f".repeat(64)}};
      writeFileSync(coveragePath, `${JSON.stringify(agentCoverage)}\n`);
      const packet = createReviewPacket({bookRoot: f.root, presentationId: "book-a", reviewType: "graph-approved",
        artifactPaths: f.packet.artifacts.map((artifact) => artifact.path), reviewPolicy: null,
        generatedAt: "2026-08-25T00:00:00.000Z"});
      const session: ReviewSession = {...f.session, packet_id: packet.packet_id,
        human_decision_required: true, agent_verification_required: false};
      const decision = {...f.decision, packet_id: packet.packet_id};
      const beforeCoverage = readFileSync(coveragePath);
      const plan = planReviewFinish({bookRoot: f.root, session, packet, decision});
      expect(plan.review_policy_sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(plan.migration_paths).not.toContain("book-build/coverage-ledger.json");
      const result = finishReview({bookRoot: f.root, session, packet, decision, apply: true,
        derive: () => "graph-approved"});
      expect(result).toMatchObject({status: "applied", derived_milestone: "graph-approved"});
      expect(readFileSync(coveragePath)).toEqual(beforeCoverage);
      const policy = JSON.parse(readFileSync(join(f.root, result.policy_path!), "utf8"));
      expect(policy).toMatchObject({schema_version: 2, scope: ["graph-approved", "private-authoring-complete"]});
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("restores every migrated byte and removes new immutable targets when post-derive fails", () => {
    const f = accountableGraphFixture();
    try {
      const paths = ["book-profile.json", "claim-ledger.json", "coverage-ledger.json", "thread-skeleton.json"];
      const before = Object.fromEntries(paths.map((name) => [name, readFileSync(join(f.build, name))]));
      expect(() => finishReview({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision,
        apply: true, derive: () => "gap-accepted"})).toThrow(/did not reach graph-approved/i);
      for (const name of paths) expect(readFileSync(join(f.build, name))).toEqual(before[name]);
      expect(existsSync(join(f.root, f.classification.policy_path!))).toBe(false);
      expect(existsSync(join(f.root, `book-build/reviews/graph-approved-${f.packet.packet_id.slice(0, 16)}.json`))).toBe(false);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("plans an approved gap transition without writing", () => {
    const f = fixture();
    try {
      const before = readFileSync(f.coveragePath, "utf8");
      const plan = planReviewFinish({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision});
      expect(plan).toMatchObject({status: "planned", gate_id: "gap-accepted",
        expected_milestone: "gap-accepted", changed_paths: ["book-build/coverage-ledger.json"]});
      expect(readFileSync(f.coveragePath, "utf8")).toBe(before);
      expect(existsSync(join(f.root, "book-build", "reviews"))).toBe(false);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("records and applies an approved gap decision before deriving the new milestone", () => {
    const f = fixture();
    try {
      const result = finishReview({bookRoot: f.root, session: f.session, packet: f.packet, decision: f.decision,
        apply: true, derive: () => {
          const coverage = JSON.parse(readFileSync(f.coveragePath, "utf8"));
          return coverage.aggregate_review.status === "approved" ? "gap-accepted" : "mapped";
        }});
      expect(result).toMatchObject({status: "applied", derived_milestone: "gap-accepted"});
      const coverage = JSON.parse(readFileSync(f.coveragePath, "utf8"));
      expect(coverage.units[0].review_status).toBe("independently_reviewed");
      expect(coverage.aggregate_review.reviewer).toEqual(f.decision.reviewer);
      expect(existsSync(join(f.root, result.decision_path))).toBe(true);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("records changes requested without advancing or rewriting reviewed artifacts", () => {
    const f = fixture();
    try {
      const before = readFileSync(f.coveragePath, "utf8");
      const result = finishReview({bookRoot: f.root, session: f.session, packet: f.packet,
        decision: {...f.decision, status: "changes_requested",
          rationale: "The coverage ledger omits a material qualification in unit-1 and needs a focused repair."},
        apply: true, derive: () => "mapped"});
      expect(result).toMatchObject({status: "recorded", derived_milestone: "mapped"});
      expect(readFileSync(f.coveragePath, "utf8")).toBe(before);
      expect(existsSync(join(f.root, result.decision_path))).toBe(true);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });

  it("rejects drift before creating a review record or mutating the workspace", () => {
    const f = fixture();
    try {
      writeFileSync(f.coveragePath, "{\"drift\":true}\n");
      const before = readFileSync(f.coveragePath, "utf8");
      expect(() => finishReview({bookRoot: f.root, session: f.session, packet: f.packet,
        decision: f.decision, apply: true, derive: () => "mapped"})).toThrow(/drift/i);
      expect(readFileSync(f.coveragePath, "utf8")).toBe(before);
      expect(existsSync(join(f.root, "book-build", "reviews"))).toBe(false);
    } finally { rmSync(f.root, {recursive: true, force: true}); }
  });
});
