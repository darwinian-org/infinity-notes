import { describe, expect, it } from "vitest";
import { detectRegression, firstInvalidTransition, invalidateObservations, milestoneRank } from "../src/evidence/invalidation.ts";
import type { ScanResult } from "../src/evidence/scanner.ts";

const HASH = "a".repeat(64);
const observation = (overrides: Partial<ScanResult>): ScanResult => ({
  schema_version: 1,
  kind: "observation/gate",
  observation_id: HASH,
  presentation_id: "book-x",
  gate_id: "mapped",
  canonical_workspace: "examples/book-x",
  artifact_fingerprint: HASH,
  validator_bundle_fingerprint: HASH,
  execution_environment_fingerprint: HASH,
  authority_bindings_fingerprint: HASH,
  external_state_fingerprint: null,
  checked_at: "2026-08-17T00:00:00.000Z",
  valid_until: null,
  status: "passed",
  findings: [],
  ...overrides,
});

describe("invalidation", () => {
  it("invalidates exactly the observations whose inputs changed", () => {
    const fresh = observation({});
    const unchanged = observation({observation_id: "1".repeat(64)});
    const artifactDrift = observation({observation_id: "2".repeat(64), artifact_fingerprint: "b".repeat(64)});
    const authorityDrift = observation({observation_id: "3".repeat(64), authority_bindings_fingerprint: "c".repeat(64)});
    const outcome = invalidateObservations({stored: [unchanged, artifactDrift, authorityDrift], fresh});
    expect(outcome.current).toEqual([unchanged.observation_id]);
    expect(outcome.invalid.map((entry) => entry.observation_id)).toEqual([artifactDrift.observation_id, authorityDrift.observation_id]);
    expect(outcome.invalid[0]?.reason).toBe("artifact inputs changed");
    expect(outcome.invalid[1]?.reason).toBe("authority or policy inputs changed");
  });
});

describe("regression", () => {
  it("declares regression only when a proven milestone moves backward", () => {
    expect(detectRegression({previouslyAcceptedMilestones: ["mapped", "graph-approved"], currentMilestone: "graph-approved"}))
      .toMatchObject({regressed: false});
    expect(detectRegression({previouslyAcceptedMilestones: ["graph-approved", "rendered"], currentMilestone: "gap-accepted"}))
      .toMatchObject({regressed: true, from: "rendered", to: "gap-accepted"});
    expect(detectRegression({previouslyAcceptedMilestones: [], currentMilestone: null}))
      .toMatchObject({regressed: false});
  });

  it("a stale high milestone never masks the first invalid transition", () => {
    expect(milestoneRank("rendered")).toBeGreaterThan(milestoneRank("gap-accepted"));
    const contiguousHistory = [
      "mapped", "gap-accepted", "graph-approved", "sections-authored",
      "rendered", "decoder-accepted", "release-eligible",
    ];
    expect(firstInvalidTransition({previouslyAcceptedMilestones: contiguousHistory, currentMilestone: "gap-accepted"}))
      .toBe("graph-approved");
    expect(firstInvalidTransition({previouslyAcceptedMilestones: ["mapped"], currentMilestone: "mapped"})).toBeNull();
  });
});
