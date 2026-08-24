import { describe, expect, it } from "vitest";
import {
  BATCH,
  BATCH_AUTHORIZATION,
  BATCH_AUTHORIZATION_REVOCATION,
  BLOCKER,
  CHECKPOINT,
  EVENT,
  EXTERNAL_REGISTRY,
  GATE_ACCEPTANCE,
  GATE_OBSERVATION,
  HANDOFF,
  LOCAL_REGISTRY,
  LEASE,
  MIGRATION,
  VIEW,
  ATTEMPT,
  EPOCH_ALLOCATION,
  EPOCH_HEAD,
  validateRecord,
} from "../src/domain/contracts.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const HASH = "a".repeat(64);

function base<T extends Record<string, unknown>>(contractKind: string, fields: T): T & {schema_version: number; kind: string} {
  return {schema_version: 1, kind: contractKind, ...fields} as T & {schema_version: number; kind: string};
}

describe("record contracts", () => {
  const samples: Array<[string, () => Record<string, unknown>, () => Record<string, unknown>]> = [
    ["local registry", () => base(LOCAL_REGISTRY.kind, {
      presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
      registered_at: NOW, status: "active", status_reason: "reviewed seed decision",
    }), LOCAL_REGISTRY as never],
    ];
  void samples;

  const table: Array<[string, unknown, Parameters<typeof validateRecord>[1]]> = [
    ["local registry valid", base(LOCAL_REGISTRY.kind, {
      presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
      registered_at: NOW, status: "active", status_reason: "reviewed seed decision",
    }), LOCAL_REGISTRY],
    ["external registry valid", base(EXTERNAL_REGISTRY.kind, {
      presentation_id: "book-y", remote_catalog_sha256: HASH, observed_at: NOW,
      disposition: "external-only", disposition_rationale: "published without a local workspace", retention: "keep",
    }), EXTERNAL_REGISTRY],
    ["batch valid", base(BATCH.kind, {
      batch_id: "batch-1", created_at: NOW, author_slots: 4, flex_verifier_slots: 1,
      no_worktrees: true, status: "open", immutable_since: null,
      presentations: ["book-x", "book-y"], authorization_id: "authorization-1",
      authorization_sha256: HASH, closed_at: null, closed_by: null, closure_reason: null,
    }), BATCH],
    ["batch authorization valid", base(BATCH_AUTHORIZATION.kind, {
      authorization_id: "authorization-1", batch_id: "batch-1",
      authorized_at: NOW, effective_from: NOW, effective_until: "2026-09-17T00:00:00.000Z",
      authorized_by: "conversation://owner-approval", revocation_state: "not-revoked", revoked_at: null,
      author_identities: ["human-author-1"], reviewer_identities: ["human-reviewer-1"],
      reviewer_truth: {human_only: true, independent_from_authors: true, synthetic_approvals_prohibited: true},
      public_identity_scan: {required_before_each_release: true, comparison: "tracked-curation-vs-live-catalog", owner_disposition_on_mismatch: true},
      repair_budget_per_presentation: 1, max_parallel_production_releases: 1,
      presentations: ["book-x", "book-y"],
    }), BATCH_AUTHORIZATION],
    ["batch authorization revocation valid", base(BATCH_AUTHORIZATION_REVOCATION.kind, {
      authorization_id: "authorization-1", batch_id: "batch-1", revoked_at: NOW,
      revoked_by: "conversation://owner-revocation", reason: "owner stopped the batch",
    }), BATCH_AUTHORIZATION_REVOCATION],
    ["event valid", base(EVENT.kind, {
      event_id: HASH, scope_id: "presentations/book-x", predecessor_id: null, predecessor_sha256: null,
      payload_type: "milestone-proven", payload: {milestone: "mapped"}, recorded_at: NOW,
    }), EVENT],
    ["gate observation valid", base(GATE_OBSERVATION.kind, {
      observation_id: HASH, presentation_id: "book-x", gate_id: "mapped",
      canonical_workspace: "examples/book-x", artifact_fingerprint: HASH,
      validator_bundle_fingerprint: HASH, execution_environment_fingerprint: HASH,
      authority_bindings_fingerprint: HASH, external_state_fingerprint: null,
      checked_at: NOW, valid_until: null, status: "passed", findings: [],
    }), GATE_OBSERVATION],
    ["gate acceptance valid", base(GATE_ACCEPTANCE.kind, {
      observation_id: HASH, coordinator_instance_id: "coord-1", batch_id: "batch-1",
      presentation_id: "book-x", attempt_id: "attempt-1", epoch: 3,
      fencing_token_sha256: HASH, accepted_at: NOW,
    }), GATE_ACCEPTANCE],
    ["attempt valid", base(ATTEMPT.kind, {
      attempt_id: "attempt-1", resource_id: "book:book-x", batch_id: "batch-1",
      presentation_id: "book-x", purpose: "authoring", state: "allocated",
      created_at: NOW, settled_at: null,
    }), ATTEMPT],
    ["epoch allocation valid", base(EPOCH_ALLOCATION.kind, {
      resource_id: "book:book-x", epoch: 3, attempt_id: "attempt-1", allocated_at: NOW,
    }), EPOCH_ALLOCATION],
    ["epoch head valid", base(EPOCH_HEAD.kind, {resource_id: "book:book-x", epoch: 3}), EPOCH_HEAD],
    ["lease valid", base(LEASE.kind, {
      resource_id: "production", batch_id: "batch-1", presentation_id: null, attempt_id: "attempt-1",
      epoch: 1, fencing_token_sha256: HASH, coordinator_instance_id: "coord-1", herdr: null,
      milestone: null, allowed_root: "examples/book-x", acquired_at: NOW, expires_at: NOW,
    }), LEASE],
    ["blocker valid", base(BLOCKER.kind, {
      blocker_id: "blocker-1", presentation_id: "book-x", resource_id: "book:book-x",
      resolver_class: "human-review", reason: "missing human review evidence",
      unblock_evidence_sha256: HASH, created_at: NOW, lease_retained: true,
    }), BLOCKER],
    ["checkpoint valid", base(CHECKPOINT.kind, {
      checkpoint_id: HASH, presentation_id: "book-x", stage: "sections-authored",
      restorable: true, paths: ["notes", "book-build/sections"],
      files_manifest_sha256: HASH, created_at: NOW,
    }), CHECKPOINT],
    ["handoff valid", {...base(HANDOFF.kind, {
      presentation_id: "book-x", workspace_root: "examples/book-x", artifact_fingerprint: HASH,
      milestone: "decoder-accepted", gate_observations: [HASH], acceptance_event_ids: [HASH],
      checkpoint_id: null, batch_id: "batch-1", attempt_id: "attempt-1", epoch: 3,
      blockers: [], next_transition: "private-authoring-complete", decoder_binding_sha256: HASH,
      publication_reference: null, implementation_version: "bookops 0.1.0", generated_at: NOW,
    }), schema_version: 2}, HANDOFF],
    ["migration valid", base(MIGRATION.kind, {
      migration_id: "migration-1", proposal_sha256: HASH, seed_sha256: HASH,
      repository_fingerprint: HASH, applied_at: NOW,
      created_record_count: 58, blocker_count: 3, event_heads: {presentations: 12},
      excluded: [], reviewed_by: "Owner", reviewed_at: NOW,
    }), MIGRATION],
    ["view valid", base(VIEW.kind, {view_id: "status", content_sha256: HASH, generated_at: NOW}), VIEW],
  ];

  it("accepts every valid sample", () => {
    for (const [label, sample, contract] of table) {
      expect(() => validateRecord(sample, contract), label).not.toThrow();
    }
  });

  it("rejects unknown schema versions, kinds, and fields", () => {
    const valid = table[0]![1] as Record<string, unknown>;
    expect(() => validateRecord({...valid, schema_version: 2}, LOCAL_REGISTRY)).toThrow(/schema_version/);
    expect(() => validateRecord({...valid, kind: "other"}, LOCAL_REGISTRY)).toThrow(/kind/);
    expect(() => validateRecord({...valid, mystery: true}, LOCAL_REGISTRY)).toThrow(/not an allowed field/);
  });

  it("rejects malformed hashes, timestamps, unsafe paths, and duplicate members", () => {
    const valid = table[0]![1] as Record<string, unknown>;
    expect(() => validateRecord({...valid, source_manifest_sha256: "XYZ"}, LOCAL_REGISTRY)).toThrow(/sha256/);
    expect(() => validateRecord({...valid, registered_at: "yesterday"}, LOCAL_REGISTRY)).toThrow(/ISO-8601/);
    expect(() => validateRecord({...valid, workspace_root: "../escape"}, LOCAL_REGISTRY)).toThrow(/relative path/);
    const batch = table[2]![1] as Record<string, unknown>;
    expect(() => validateRecord({...batch, presentations: ["book-x", "book-x"]}, BATCH)).toThrow(/duplicate/);
    const handoff = table[14]![1] as Record<string, unknown>;
    expect(() => validateRecord({...handoff, gate_observations: [HASH, HASH]}, HANDOFF)).toThrow(/duplicate/);
  });

  it("rejects fabricated non-applicable optional content", () => {
    const external = table[1]![1] as Record<string, unknown>;
    // The external contract has no workspace field at all: inventing one is
    // a fabrication, not an extension.
    expect(() => validateRecord({...external, workspace_root: "examples/invented"}, EXTERNAL_REGISTRY))
      .toThrow(/not an allowed field/);
  });
});
