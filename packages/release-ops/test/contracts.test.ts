// ABOUTME: Contract tests for immutable release-record validation.
// ABOUTME: Covers the pre-chain kind, rollback topologies, plan identity fields, and closure references.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { closureReference, validateReleaseRecord, validateSourceProvenance } from "../src/contracts.ts";

// The Worker digests JSON.stringify of the upload plan minus status/planSha256.
const workerDigest = (value: unknown) => createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");

const SHA = "a".repeat(64);
const SHA1 = "b".repeat(40);
const base = (kind: string, extra: Record<string, unknown>) => ({
  schema_version: 1,
  kind,
  release_id: "release-1",
  recorded_at: "2026-09-03T00:00:00.000Z",
  predecessor_sha256s: [],
  ...extra,
});

const identity = {
  release_identity_sha256: SHA,
  packet_sha256: SHA,
  walgit_sha: SHA1,
  source_provenance: {kind: "walgit", slug: "book-a", sha: SHA1, packet_sha256: SHA},
  evidence_sha256s: {
    rights_grants: SHA,
    source_manifest: SHA,
    source_unit_map: SHA,
    coverage_ledger: SHA,
    handoff_record: SHA,
  },
  validator_commit: SHA1,
  frontend_commit: SHA1,
  target_prefix: "books/_releases/release-1",
  pointer_before_sha256: SHA,
  manifest_sha256: SHA,
  pointer_before_etag: "etag-before",
  upload_plan: {
    schema_version: 1,
    releaseId: "release-1",
    targetPrefix: "books/_releases/release-1",
    bookIds: ["book-a"],
    manifestSha256: SHA,
    pointerBeforeSha256: SHA,
    pointerBeforeEtag: "etag-before",
    sourceProvenance: {kind: "walgit", slug: "book-a", sha: SHA1, packet_sha256: SHA},
    expectedInventory: [],
  },
};
const planDigest = workerDigest(identity.upload_plan);

describe("release/pre-chain records (D3)", () => {
  it("accepts a well-formed pre-chain record and references it with the pre-chain disposition", () => {
    const record = base("release/pre-chain", {
      layer_prefix: "infinity-notes/releases/old-1/books",
      manifest_sha256: SHA,
      evidence_scope: "pointer-layer",
      recorded_from_pointer_sha256: SHA,
    });
    const {problems} = validateReleaseRecord(record);
    expect(problems).toEqual([]);
    expect(closureReference(record).disposition).toBe("pre-chain");
  });

  it("requires a released-lock digest when the evidence scope claims one", () => {
    const record = base("release/pre-chain", {
      layer_prefix: "infinity-notes/releases/old-1/books",
      manifest_sha256: SHA,
      evidence_scope: "pointer-layer+released-lock",
      recorded_from_pointer_sha256: SHA,
    });
    expect(validateReleaseRecord(record).problems.map((p) => p.rule)).toContain("released_lock_sha256");
  });

  it("rejects an unknown evidence scope and an unsafe layer prefix", () => {
    const bad = base("release/pre-chain", {
      layer_prefix: "../escape",
      manifest_sha256: SHA,
      evidence_scope: "everything",
      recorded_from_pointer_sha256: SHA,
    });
    const rules = validateReleaseRecord(bad).problems.map((p) => p.rule);
    expect(rules).toContain("evidence_scope");
    expect(rules).toContain("layer_prefix");
  });
});

describe("rollback-verification topologies (D4)", () => {
  it("requires a topology", () => {
    const record = base("release/rollback-verification", {
      plan_sha256: SHA,
      restored_pointer_sha256: SHA,
    });
    expect(validateReleaseRecord(record).problems.map((p) => p.rule)).toContain("topology");
  });

  it("abort-before-apply requires a zero measured mutation count", () => {
    const record = base("release/rollback-verification", {
      topology: "abort-before-apply",
      plan_sha256: SHA,
      restored_pointer_sha256: SHA,
      target_mutation_count: 3,
    });
    expect(validateReleaseRecord(record).problems.map((p) => p.rule)).toContain("target_mutation_count");
  });

  it("post-activation requires the activation it reverses and the restored pointer etag", () => {
    const record = base("release/rollback-verification", {
      topology: "post-activation",
      plan_sha256: SHA,
      restored_pointer_sha256: SHA,
    });
    const rules = validateReleaseRecord(record).problems.map((p) => p.rule);
    expect(rules).toContain("activation_sha256");
    expect(rules).toContain("restored_pointer_etag");
  });

  it("accepts both well-formed topologies", () => {
    const abort = base("release/rollback-verification", {
      topology: "abort-before-apply",
      plan_sha256: SHA,
      restored_pointer_sha256: SHA,
      target_mutation_count: 0,
    });
    const post = base("release/rollback-verification", {
      topology: "post-activation",
      plan_sha256: SHA,
      activation_sha256: SHA,
      restored_pointer_sha256: SHA,
      restored_pointer_etag: "etag-1",
    });
    expect(validateReleaseRecord(abort).problems).toEqual([]);
    expect(validateReleaseRecord(post).problems).toEqual([]);
  });

  it("a rollback closure carries its topology and the rollback digest", () => {
    const closure = base("release/closure", {
      plan_sha256: SHA,
      rollback_verification_sha256: SHA,
      disposition: "rollback-verified",
      topology: "abort-before-apply",
    });
    expect(validateReleaseRecord(closure).problems).toEqual([]);
    const missingTopology = base("release/closure", {
      plan_sha256: SHA,
      rollback_verification_sha256: SHA,
      disposition: "rollback-verified",
    });
    expect(validateReleaseRecord(missingTopology).problems.map((p) => p.rule)).toContain("topology");
  });
});

describe("plan identity (custody)", () => {
  const plan = (extra: Record<string, unknown>) =>
    base("release/plan", {plan_sha256: planDigest, book_id: "book-a", entries: [], ...extra});

  it("accepts a plan that binds its full release identity", () => {
    expect(validateReleaseRecord(plan(identity), {uploadPlanDigest: planDigest}).problems).toEqual([]);
  });

  it("requires the lock-composition fields the Worker's lock needs: manifest_sha256 and pointer_before_etag", () => {
    const {manifest_sha256: _m, pointer_before_etag: _e, ...withoutLockFields} = identity;
    const rules = validateReleaseRecord(plan(withoutLockFields)).problems.map((p) => p.rule);
    expect(rules).toContain("manifest_sha256");
    expect(rules).toContain("pointer_before_etag");
  });

  it("requires the upload plan the Worker will digest", () => {
    const {upload_plan: _u, ...withoutUploadPlan} = identity;
    expect(validateReleaseRecord(plan(withoutUploadPlan)).problems.map((p) => p.rule)).toContain("upload_plan");
  });

  it("binds plan_sha256 to the Worker's digest of the upload plan", () => {
    const mismatched = validateReleaseRecord(plan({...identity, plan_sha256: "c".repeat(64)}), {uploadPlanDigest: planDigest});
    expect(mismatched.problems.map((p) => p.rule)).toContain("plan_sha256");
    expect(validateReleaseRecord(plan(identity), {uploadPlanDigest: planDigest}).problems).toEqual([]);
  });

  it("requires the identity fields to agree with their upload-plan counterparts", () => {
    const disagree = {...identity, upload_plan: {...identity.upload_plan, targetPrefix: "books/_releases/other"}};
    const record = plan({...disagree, plan_sha256: workerDigest(disagree.upload_plan)});
    expect(validateReleaseRecord(record).problems.map((p) => p.rule)).toContain("upload_plan.targetPrefix");
  });

  it("rejects a plan with no release identity", () => {
    const rules = validateReleaseRecord(plan({})).problems.map((p) => p.rule);
    for (const field of [
      "release_identity_sha256", "packet_sha256", "walgit_sha", "source_provenance",
      "evidence_sha256s", "validator_commit", "frontend_commit", "target_prefix", "pointer_before_sha256",
    ]) expect(rules).toContain(field);
  });

  it("requires the closed evidence set and rejects extra or missing digests", () => {
    const missing = {...identity, evidence_sha256s: {rights_grants: SHA}};
    expect(validateReleaseRecord(plan(missing)).problems.map((p) => p.rule)).toContain("evidence_sha256s");
    const extra = {...identity, evidence_sha256s: {...identity.evidence_sha256s, bonus: SHA}};
    expect(validateReleaseRecord(plan(extra)).problems.map((p) => p.rule)).toContain("evidence_sha256s");
  });

  it("validates source provenance with the Worker's exact key set", () => {
    const wrongKeys = {...identity, source_provenance: {kind: "walgit", slug: "book-a", sha: SHA1}};
    expect(validateReleaseRecord(plan(wrongKeys)).problems.map((p) => p.rule)).toContain("source_provenance");
    const provenance = {kind: "break-glass", reason: "incident", event_id: SHA};
    const uploadPlan = {...identity.upload_plan, sourceProvenance: provenance};
    const breakGlass = {...identity, source_provenance: provenance, upload_plan: uploadPlan, plan_sha256: workerDigest(uploadPlan)};
    expect(validateReleaseRecord(plan(breakGlass), {uploadPlanDigest: workerDigest(uploadPlan)}).problems).toEqual([]);
  });
});

describe("activation records the pointer it produced", () => {
  it("requires pointer_after digest and etag", () => {
    const record = base("release/activation", {plan_sha256: SHA, target_verification_sha256: SHA});
    const rules = validateReleaseRecord(record).problems.map((p) => p.rule);
    expect(rules).toContain("pointer_after_sha256");
    expect(rules).toContain("pointer_after_etag");
  });
});

describe("activation carries the routing and catalog it resolved", () => {
  const activation = (extra: Record<string, unknown>) =>
    base("release/activation", {plan_sha256: SHA, target_verification_sha256: SHA, pointer_after_sha256: SHA, pointer_after_etag: "etag-1", ...extra});

  it("requires the inline resolved routing and catalog with their digests", () => {
    const rules = validateReleaseRecord(activation({})).problems.map((p) => p.rule);
    for (const field of ["resolved_routing", "resolved_routing_sha256", "resolved_catalog", "resolved_catalog_sha256"]) expect(rules).toContain(field);
  });

  it("accepts a well-formed activation", () => {
    const record = activation({
      resolved_routing: {schema_version: 1, book_to_prefix: {"book-a": "books/_releases/release-1"}},
      resolved_routing_sha256: SHA,
      resolved_catalog: {schema_version: 1, books: [{id: "book-a"}]},
      resolved_catalog_sha256: SHA,
    });
    expect(validateReleaseRecord(record).problems).toEqual([]);
  });
});

describe("abandon-after-partial-apply (G1 decision 2026-09-03)", () => {
  const rollback = (extra: Record<string, unknown>) =>
    base("release/rollback-verification", {topology: "abandon-after-partial-apply", plan_sha256: SHA, restored_pointer_sha256: SHA, ...extra});

  it("accepts a measured non-zero count with retention stated; rejects a zero count or an unstated retention", () => {
    expect(validateReleaseRecord(rollback({target_mutation_count: 3, objects_retained: true})).problems).toEqual([]);
    expect(validateReleaseRecord(rollback({target_mutation_count: 0, objects_retained: true})).problems.map((p) => p.rule)).toContain("target_mutation_count");
    expect(validateReleaseRecord(rollback({target_mutation_count: 3})).problems.map((p) => p.rule)).toContain("objects_retained");
  });

  it("closes with the rollback-verified disposition and carries its topology into the reference", () => {
    const closure = base("release/closure", {plan_sha256: SHA, rollback_verification_sha256: SHA, disposition: "rollback-verified", topology: "abandon-after-partial-apply"});
    expect(validateReleaseRecord(closure).problems).toEqual([]);
    expect(closureReference(closure).topology).toBe("abandon-after-partial-apply");
  });
});

describe("preservation provenance (I369)", () => {
  const preservation = {kind: "walgit-preservation", slug: "book-a", sha: SHA1, record_sha256: SHA};
  const planWith = (provenance: Record<string, unknown>, evidence: Record<string, string>) => {
    const upload_plan = {...identity.upload_plan, sourceProvenance: provenance};
    return base("release/plan", {
      ...identity,
      book_id: "book-a",
      entries: identity.upload_plan.expectedInventory,
      source_provenance: provenance,
      evidence_sha256s: evidence,
      upload_plan,
      plan_sha256: workerDigest(upload_plan),
    });
  };

  it("accepts the preservation kind with exactly its keys and rejects packet keys on it", () => {
    expect(validateSourceProvenance(preservation)).toBe(true);
    expect(validateSourceProvenance({...preservation, packet_sha256: SHA})).toBe(false);
    const {record_sha256: _digest, ...missing} = preservation;
    expect(validateSourceProvenance(missing)).toBe(false);
  });

  it("a preservation plan binds exactly the preservation record as evidence; a packet plan still binds the five", () => {
    const ok = planWith(preservation, {preservation_record: SHA});
    expect(validateReleaseRecord(ok, {uploadPlanDigest: workerDigest(ok.upload_plan)}).problems).toEqual([]);
    const packetKeysOnPreservation = planWith(preservation, identity.evidence_sha256s);
    expect(validateReleaseRecord(packetKeysOnPreservation).problems.map((p) => p.rule)).toContain("evidence_sha256s");
    const preservationKeysOnPacket = planWith(identity.source_provenance, {preservation_record: SHA});
    expect(validateReleaseRecord(preservationKeysOnPacket).problems.map((p) => p.rule)).toContain("evidence_sha256s");
  });
});
