import {describe, expect, it} from "vitest";
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {
  createBlocker,
  listBlockers,
  listActiveBlockers,
  proposeAdoptionBlockerResolutions,
  resolveAdoptionBlockerFromObservation,
  type BlockerRecord,
} from "../src/domain/blockers.ts";
import {appendEvent, listScopeEvents} from "../src/stores/events.ts";
import {storeObservation} from "../src/stores/observations.ts";
import {canonicalJson, sha256Hex} from "../src/evidence/fingerprint.ts";

const NOW = "2026-08-31T00:00:00.000Z";
const HASH = "a".repeat(64);

function blocker(overrides: Partial<Omit<BlockerRecord, "schema_version" | "kind">> = {}) {
  return {
    blocker_id: "blk-adopt-book-x-mapped",
    presentation_id: "book-x",
    resource_id: "book:book-x",
    resolver_class: "editorial-work",
    reason: "mapped gate failed",
    unblock_evidence_sha256: HASH,
    created_at: NOW,
    lease_retained: false,
    ...overrides,
  };
}

function observation(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: 1 as const,
    kind: "observation/gate" as const,
    observation_id: "c".repeat(64),
    presentation_id: "book-x",
    gate_id: "gap-accepted",
    canonical_workspace: "examples/book-x",
    artifact_fingerprint: "d".repeat(64),
    validator_bundle_fingerprint: "e".repeat(64),
    execution_environment_fingerprint: "f".repeat(64),
    authority_bindings_fingerprint: "1".repeat(64),
    external_state_fingerprint: null,
    checked_at: "2026-08-31T01:00:00.000Z",
    valid_until: null,
    status: "passed" as const,
    proven_milestone: "gap-accepted",
    findings: [],
    ...overrides,
  };
}

describe("active blocker projection", () => {
  it("includes an unresolved blocker", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      expect(listActiveBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("removes a resolved blocker from the active projection without deleting history", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      appendEvent(runtimeRoot, {
        event_id: "b".repeat(64),
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "blocker-resolved",
        payload: {blocker_id: created.blocker_id, evidence_sha256: HASH},
        recorded_at: NOW,
      });

      expect(listActiveBlockers(runtimeRoot)).toEqual([]);
      expect(listBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("resolves an adoption blocker from a newer stored observation", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = observation();
      storeObservation(runtimeRoot, fresh);

      expect(resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      })).toBe("resolved");

      expect(listActiveBlockers(runtimeRoot)).toEqual([]);
      expect(listScopeEvents(runtimeRoot, "presentations/book-x")[0]?.payload).toMatchObject({
        blocker_id: created.blocker_id,
        observation_id: fresh.observation_id,
        observation_sha256: sha256Hex(canonicalJson(fresh)),
        proven_milestone: "gap-accepted",
      });
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("treats a duplicate adoption resolution as an idempotent no-op", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = observation();
      storeObservation(runtimeRoot, fresh);
      const input = {
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      };

      expect(resolveAdoptionBlockerFromObservation(input)).toBe("resolved");
      expect(resolveAdoptionBlockerFromObservation(input)).toBe("already-resolved");
      expect(listScopeEvents(runtimeRoot, "presentations/book-x")).toHaveLength(1);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses resolution evidence that is not a stored observation", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = observation();
      expect(() => resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      })).toThrow(/observation.*not stored/i);
      expect(listActiveBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a hash that does not bind the stored resolution observation", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = observation();
      storeObservation(runtimeRoot, fresh);
      expect(() => resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: HASH,
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      })).toThrow(/observation hash mismatch/i);
      expect(listActiveBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses an observation that does not advance above the failed gate", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = {...observation(), gate_id: "mapped", proven_milestone: "mapped"};
      storeObservation(runtimeRoot, fresh);
      expect(() => resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      })).toThrow(/does not advance above mapped/i);
      expect(listActiveBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a claimed milestone that differs from the stored observation", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = {...observation(), gate_id: "mapped", proven_milestone: "mapped"};
      storeObservation(runtimeRoot, fresh);
      expect(() => resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: "gap-accepted",
        recordedAt: fresh.checked_at,
      })).toThrow(/observation milestone mismatch/i);
      expect(listActiveBlockers(runtimeRoot)).toEqual([created]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("keeps unrelated blockers active after one resolution", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const resolved = createBlocker(runtimeRoot, blocker());
      const unrelated = createBlocker(runtimeRoot, blocker({
        blocker_id: "blk-adopt-book-x-gap-accepted",
        reason: "gap acceptance failed",
      }));
      const fresh = observation();
      storeObservation(runtimeRoot, fresh);
      resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: resolved,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      });

      expect(listActiveBlockers(runtimeRoot)).toEqual([unrelated]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses adoption resolution on an unhealthy presentation chain", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      const created = createBlocker(runtimeRoot, blocker());
      const fresh = observation();
      storeObservation(runtimeRoot, fresh);
      appendEvent(runtimeRoot, {
        event_id: "2".repeat(64),
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "gate-observed",
        payload: {},
        recorded_at: NOW,
      });
      const eventDirectory = join(runtimeRoot, "events", "presentations", "book-x");
      const eventPath = join(eventDirectory, readdirSync(eventDirectory)[0]!);
      const tampered = JSON.parse(readFileSync(eventPath, "utf8"));
      tampered.payload = {tampered: true};
      writeFileSync(eventPath, `${JSON.stringify(tampered, null, 2)}\n`);

      expect(() => resolveAdoptionBlockerFromObservation({
        runtimeRoot,
        blocker: created,
        observationId: fresh.observation_id,
        observationSha256: sha256Hex(canonicalJson(fresh)),
        provenMilestone: fresh.proven_milestone,
        recordedAt: fresh.checked_at,
      })).toThrow(/unhealthy event chain.*content hash mismatch/i);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("does not let an older high milestone mask a newer regressed observation", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-blockers-"));
    try {
      createBlocker(runtimeRoot, blocker());
      storeObservation(runtimeRoot, observation({
        observation_id: "5".repeat(64),
        checked_at: "2026-08-31T01:00:00.000Z",
      }));
      storeObservation(runtimeRoot, observation({
        observation_id: "6".repeat(64),
        gate_id: "mapped",
        checked_at: "2026-08-31T02:00:00.000Z",
        status: "failed",
        proven_milestone: "mapped",
        findings: [{code: "first-blocker:gap-accepted", detail: "regressed"}],
      }));

      expect(proposeAdoptionBlockerResolutions(runtimeRoot)).toEqual([]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});
