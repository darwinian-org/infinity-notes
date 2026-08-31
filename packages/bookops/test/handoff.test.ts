import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildHandoffProjection, reconcileHandoff, writeHandoffProjection } from "../src/views/handoff.ts";
import { acquireResourceLease, makeFencingToken } from "../src/stores/leases.ts";
import {storeObservation} from "../src/stores/observations.ts";
import {appendEvent} from "../src/stores/events.ts";
import {createBlocker, resolveBlocker} from "../src/domain/blockers.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const FUTURE = "2030-01-01T00:00:00.000Z";
const TOKEN = makeFencingToken({seed: "handoff"});

const deadInspector: ProcessInspector = {
  isAlive: () => false,
  host: () => "test",
};

function setup(): {runtimeRoot: string; workspace: string; authority: Parameters<typeof buildHandoffProjection>[0]["authority"]} {
  const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-handoff-"));
  const workspace = join(runtimeRoot, "examples", "book-x");
  mkdirSync(join(workspace, "book-build"), {recursive: true});
  writeFileSync(join(workspace, "book-build", "source-manifest.json"), "{}\n");
  writeFileSync(join(workspace, "book-build", "coverage-ledger.json"), "{}\n");
  const authority = {
    resource_id: "book:book-x",
    coordinator_instance_id: "coord-1",
    batch_id: "batch-1",
    attempt_id: "attempt-1",
    epoch: 1,
    fencing_token_sha256: TOKEN,
  };
  acquireResourceLease({
    runtimeRoot,
    lease: {
      resource_id: authority.resource_id, batch_id: authority.batch_id,
      presentation_id: "book-x", attempt_id: authority.attempt_id,
      epoch: authority.epoch, fencing_token_sha256: TOKEN,
      coordinator_instance_id: authority.coordinator_instance_id, herdr: null,
      milestone: null, allowed_root: "examples/book-x",
      acquired_at: NOW, expires_at: FUTURE,
    },
    inspector: deadInspector,
  });
  return {runtimeRoot, workspace, authority};
}

const baseInput = (setup: ReturnType<typeof setup>) => ({
  runtimeRoot: setup.runtimeRoot,
  presentationId: "book-x",
  workspaceRoot: setup.workspace,
  workspaceRelativeRoot: "examples/book-x",
  milestone: "gap-accepted",
  acceptedObservationIds: [],
  acceptanceEventIds: [],
  checkpointId: null,
  authority: setup.authority,
  blockers: [],
  nextTransition: "graph-approved",
  decoderBindingSha256: null,
  publicationReference: null,
  implementationVersion: "bookops 0.1.0",
  generatedAt: NOW,
});

function observation() {
  return {
    schema_version: 1 as const,
    kind: "observation/gate" as const,
    observation_id: "a".repeat(64),
    presentation_id: "book-x",
    gate_id: "gap-accepted",
    canonical_workspace: "examples/book-x",
    artifact_fingerprint: "b".repeat(64),
    validator_bundle_fingerprint: "c".repeat(64),
    execution_environment_fingerprint: "d".repeat(64),
    authority_bindings_fingerprint: "e".repeat(64),
    external_state_fingerprint: null,
    checked_at: NOW,
    valid_until: null,
    status: "passed" as const,
    proven_milestone: "gap-accepted",
    findings: [],
  };
}

describe("handoff projection", () => {
  it("generates a valid schema-v2 projection bound to current artifacts and authority", () => {
    const s = setup();
    try {
      const projection = writeHandoffProjection(baseInput(s));
      expect(projection.schema_version).toBe(2);
      expect(projection.milestone).toBe("gap-accepted");
      expect(projection.artifact_fingerprint).toMatch(/^[a-f0-9]{64}$/);
      const onDisk = JSON.parse(readFileSync(join(s.workspace, "book-build", "handoff.json"), "utf8"));
      expect(onDisk.epoch).toBe(1);
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "gap-accepted"}))
        .toMatchObject({eligible: true});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses projection without lease authority", () => {
    const s = setup();
    try {
      const input = baseInput(s);
      input.authority = {...s.authority, fencing_token_sha256: "0".repeat(64)};
      expect(() => buildHandoffProjection(input)).toThrow(/fencing token mismatch/);
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("reports projection drift and refuses stale or mismatched handoffs", () => {
    const s = setup();
    try {
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "mapped"}))
        .toMatchObject({eligible: false, reason: /no handoff present/});
      writeHandoffProjection(baseInput(s));
      // Artifact drift invalidates the projection without lowering anything.
      writeFileSync(join(s.workspace, "book-build", "coverage-ledger.json"), '{"changed":true}\n');
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "gap-accepted"}))
        .toMatchObject({eligible: false, reason: /stale/});
      // A disagreement with the independently derived milestone is refused:
      // the handoff's own claim is never evidence.
      writeFileSync(join(s.workspace, "book-build", "coverage-ledger.json"), "{}\n");
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "mapped"}))
        .toMatchObject({eligible: false, reason: /disagrees/});
      // Workspace mismatch.
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "other", expectedMilestone: "gap-accepted"}))
        .toMatchObject({eligible: false, reason: /mismatch/});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses author-authored handoffs (missing coordinator fields fail the closed contract)", () => {
    const s = setup();
    try {
      const forged = {schema_version: 2, kind: "handoff", presentation_id: "book-x", milestone: "release-eligible"};
      writeFileSync(join(s.workspace, "book-build", "handoff.json"), JSON.stringify(forged));
      expect(reconcileHandoff({runtimeRoot: s.runtimeRoot, workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "release-eligible"}))
        .toMatchObject({eligible: false, reason: /invalid/});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a handoff whose observation is absent from the runtime store", () => {
    const s = setup();
    try {
      writeHandoffProjection(baseInput(s));
      const path = join(s.workspace, "book-build", "handoff.json");
      const handoff = JSON.parse(readFileSync(path, "utf8"));
      handoff.gate_observations = ["a".repeat(64)];
      writeFileSync(path, `${JSON.stringify(handoff, null, 2)}\n`);

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toMatchObject({eligible: false, reason: /unstored observation/});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a fabricated acceptance event id", () => {
    const s = setup();
    try {
      const stored = observation();
      storeObservation(s.runtimeRoot, stored);
      writeHandoffProjection({
        ...baseInput(s),
        acceptedObservationIds: [stored.observation_id],
        acceptanceEventIds: ["f".repeat(64)],
      });

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toMatchObject({eligible: false, reason: /acceptance event.*not.*chain/i});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses an acceptance event bound to a different observation", () => {
    const s = setup();
    try {
      const stored = observation();
      storeObservation(s.runtimeRoot, stored);
      const acceptanceEventId = "f".repeat(64);
      appendEvent(s.runtimeRoot, {
        event_id: acceptanceEventId,
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "gate-accepted",
        payload: {
          observation_id: "9".repeat(64),
          presentation_id: "book-x",
          milestone: "gap-accepted",
        },
        recorded_at: NOW,
      });
      writeHandoffProjection({
        ...baseInput(s),
        acceptedObservationIds: [stored.observation_id],
        acceptanceEventIds: [acceptanceEventId],
      });

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toMatchObject({eligible: false, reason: /acceptance event.*observation/i});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a release handoff while the runtime projects an active blocker", () => {
    const s = setup();
    try {
      createBlocker(s.runtimeRoot, {
        blocker_id: "blk-active-book-x",
        presentation_id: "book-x",
        resource_id: "book:book-x",
        resolver_class: "editorial-work",
        reason: "still blocked",
        unblock_evidence_sha256: "8".repeat(64),
        created_at: NOW,
        lease_retained: false,
      });
      writeHandoffProjection({...baseInput(s), milestone: "release-eligible"});

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "release-eligible",
      })).toMatchObject({eligible: false, reason: /active blocker.*blk-active-book-x/i});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses an acceptance event whose presentation payload is mismatched", () => {
    const s = setup();
    try {
      const stored = observation();
      storeObservation(s.runtimeRoot, stored);
      const acceptanceEventId = "f".repeat(64);
      appendEvent(s.runtimeRoot, {
        event_id: acceptanceEventId,
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "gate-accepted",
        payload: {
          observation_id: stored.observation_id,
          presentation_id: "other",
          milestone: "gap-accepted",
        },
        recorded_at: NOW,
      });
      writeHandoffProjection({
        ...baseInput(s),
        acceptedObservationIds: [stored.observation_id],
        acceptanceEventIds: [acceptanceEventId],
      });

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toMatchObject({eligible: false, reason: /acceptance event.*presentation/i});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses an acceptance event whose milestone payload is mismatched", () => {
    const s = setup();
    try {
      const stored = observation();
      storeObservation(s.runtimeRoot, stored);
      const acceptanceEventId = "f".repeat(64);
      appendEvent(s.runtimeRoot, {
        event_id: acceptanceEventId,
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "gate-accepted",
        payload: {
          observation_id: stored.observation_id,
          presentation_id: "book-x",
          milestone: "mapped",
        },
        recorded_at: NOW,
      });
      writeHandoffProjection({
        ...baseInput(s),
        acceptedObservationIds: [stored.observation_id],
        acceptanceEventIds: [acceptanceEventId],
      });

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toMatchObject({eligible: false, reason: /acceptance event.*milestone/i});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("accepts a current handoff backed by a stored observation and matching acceptance event", () => {
    const s = setup();
    try {
      const stored = observation();
      storeObservation(s.runtimeRoot, stored);
      const acceptanceEventId = "f".repeat(64);
      appendEvent(s.runtimeRoot, {
        event_id: acceptanceEventId,
        scope_id: "presentations/book-x",
        predecessor_id: null,
        predecessor_sha256: null,
        payload_type: "gate-accepted",
        payload: {
          observation_id: stored.observation_id,
          presentation_id: "book-x",
          milestone: "gap-accepted",
        },
        recorded_at: NOW,
      });
      writeHandoffProjection({
        ...baseInput(s),
        acceptedObservationIds: [stored.observation_id],
        acceptanceEventIds: [acceptanceEventId],
      });

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "gap-accepted",
      })).toEqual({eligible: true, reason: "current"});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });

  it("does not treat resolved blocker history as an active release blocker", () => {
    const s = setup();
    try {
      const evidence = "8".repeat(64);
      const blocker = createBlocker(s.runtimeRoot, {
        blocker_id: "blk-history-book-x",
        presentation_id: "book-x",
        resource_id: "book:book-x",
        resolver_class: "release-incident",
        reason: "historical incident",
        unblock_evidence_sha256: evidence,
        created_at: NOW,
        lease_retained: false,
      });
      resolveBlocker({
        runtimeRoot: s.runtimeRoot,
        blocker,
        evidenceSha256: evidence,
        scopeId: "presentations/book-x",
        predecessor: null,
        recordedAt: NOW,
      });
      writeHandoffProjection({...baseInput(s), milestone: "release-eligible"});

      expect(reconcileHandoff({
        runtimeRoot: s.runtimeRoot,
        workspaceRoot: s.workspace,
        presentationId: "book-x",
        expectedMilestone: "release-eligible",
      })).toEqual({eligible: true, reason: "current"});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });
});
