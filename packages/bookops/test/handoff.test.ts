import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildHandoffProjection, reconcileHandoff, writeHandoffProjection } from "../src/views/handoff.ts";
import { acquireResourceLease, makeFencingToken } from "../src/stores/leases.ts";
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
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "gap-accepted"}))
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
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "mapped"}))
        .toMatchObject({eligible: false, reason: /no handoff present/});
      writeHandoffProjection(baseInput(s));
      // Artifact drift invalidates the projection without lowering anything.
      writeFileSync(join(s.workspace, "book-build", "coverage-ledger.json"), '{"changed":true}\n');
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "gap-accepted"}))
        .toMatchObject({eligible: false, reason: /stale/});
      // A disagreement with the independently derived milestone is refused:
      // the handoff's own claim is never evidence.
      writeFileSync(join(s.workspace, "book-build", "coverage-ledger.json"), "{}\n");
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "mapped"}))
        .toMatchObject({eligible: false, reason: /disagrees/});
      // Workspace mismatch.
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "other", expectedMilestone: "gap-accepted"}))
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
      expect(reconcileHandoff({workspaceRoot: s.workspace, presentationId: "book-x", expectedMilestone: "release-eligible"}))
        .toMatchObject({eligible: false, reason: /invalid/});
    } finally {
      rmSync(s.runtimeRoot, {recursive: true, force: true});
    }
  });
});
