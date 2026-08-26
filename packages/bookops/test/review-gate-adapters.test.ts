import {describe, expect, it} from "vitest";
import {GATE_CATALOG} from "../src/evidence/gate-catalog.ts";
import {
  OPERATION_REVIEW_ADAPTERS,
  REVIEW_GATE_ADAPTERS,
} from "../src/reviews/gate-adapters.ts";
import {REVIEW_SESSION, validateRecord} from "../src/domain/contracts.ts";

const SHA = "a".repeat(64);

describe("review gate adapters", () => {
  it("registers exactly one adapter for every canonical milestone gate", () => {
    expect(Object.keys(REVIEW_GATE_ADAPTERS).sort()).toEqual(
      GATE_CATALOG.map((gate) => gate.gateId).sort(),
    );
    for (const gate of GATE_CATALOG) {
      expect(gate.reviewAdapterId).toBe(gate.gateId);
      expect(REVIEW_GATE_ADAPTERS[gate.gateId]?.gateId).toBe(gate.gateId);
    }
  });

  it("requires a decision and apply adapter only at human milestone gates", () => {
    for (const gate of GATE_CATALOG) {
      const adapter = REVIEW_GATE_ADAPTERS[gate.gateId]!;
      expect(Boolean(adapter.decisionContract)).toBe(gate.humanEvidenceRequired);
      expect(Boolean(adapter.applyAdapter)).toBe(gate.humanEvidenceRequired);
    }
  });

  it("registers reviewed operational decisions without pretending they are milestones", () => {
    expect(Object.keys(OPERATION_REVIEW_ADAPTERS).sort()).toEqual([
      "batch-authorization",
      "blocker-resolution",
      "checkpoint-restore",
      "curation-decision",
      "release-transition",
      "runtime-reconciliation",
    ]);
    expect(Object.values(OPERATION_REVIEW_ADAPTERS).every((adapter) => adapter.decisionContract)).toBe(true);
  });

  it("validates a closed review session record", () => {
    const session = {
      schema_version: 1,
      kind: "review/session",
      session_id: SHA,
      presentation_id: "book-a",
      gate_id: "gap-accepted",
      prerequisite_gate: "mapped",
      view: "coverage",
      packet_id: SHA,
      validator_fingerprint: SHA,
      artifact_manifest_sha256: SHA,
      generated_at: "2026-08-25T00:00:00.000Z",
      remote_policy: "forbidden",
      public_preview_eligible: false,
      human_decision_required: false,
      agent_verification_required: true,
      material_questions: ["Does every source unit have adequate coverage?"],
      changed_artifacts: [],
      status: "ready",
      blockers: [],
    };
    expect(() => validateRecord(session, REVIEW_SESSION)).not.toThrow();
    expect(() => validateRecord({...session, invented: true}, REVIEW_SESSION)).toThrow(/invented/);
  });
});
