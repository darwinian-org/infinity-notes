import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  acquireCoordinatorOwnership,
  heartbeatCoordinatorOwnership,
  releaseCoordinatorOwnership,
  showCoordinatorOwnership,
  CoordinatorHeldError,
} from "../src/coordinator/ownership.ts";
import { allocateEpoch, rebuildEpochHead, assertEpochAtLeast } from "../src/stores/epochs.ts";
import {
  acquireResourceLease,
  assertLeaseAuthority,
  LeaseHeldError,
  makeFencingToken,
  releaseResourceLease,
  renewResourceLease,
  showLease,
} from "../src/stores/leases.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const LATER = "2030-01-01T00:05:00.000Z";

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "bookops-own-"));
}

function inspector(alive: (pid: number) => boolean): ProcessInspector {
  return {
    isAlive: ({pid, processStartedAt}) => alive(pid) && Boolean(processStartedAt),
    host: () => "test-host",
  };
}

function ownershipRecord(instanceId: string, pid: number, expiresAt: string) {
  return {
    host: "test-host",
    coordinator_instance_id: instanceId,
    pid,
    process_started_at: "2026-08-17T00:00:00.000Z",
    herdr_session_id: null,
    heartbeat_at: NOW,
    expires_at: expiresAt,
    implementation_version: "bookops 0.1.0",
  };
}

describe("coordinator ownership", () => {
  it("creates exclusively and rejects a live second coordinator", () => {
    const root = tempRoot();
    try {
      const result = acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-1", 4321, LATER),
        inspector: inspector(() => true),
      });
      expect(result.status).toBe("acquired");
      expect(() => acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-2", 9999, LATER),
        inspector: inspector(() => true),
      })).toThrow(CoordinatorHeldError);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("refuses takeover of an expired-but-live owner and fences a proven-dead one exactly once", () => {
    const root = tempRoot();
    try {
      acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-1", 4321, NOW),
        inspector: inspector(() => true),
      });
      // Expired but the process is still live.
      expect(() => acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-2", 9999, LATER),
        inspector: ((): ProcessInspector => ({
          isAlive: ({pid}) => pid === 4321,
          host: () => "h",
        }))(),
      })).toThrow(/expired but its process is still live/);
      // Proven dead: takeover succeeds and is recorded.
      const takeover = acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-2", 9999, LATER),
        inspector: ((): ProcessInspector => ({
          isAlive: ({pid}) => pid === 9999,
          host: () => "h",
        }))(),
      });
      expect(takeover.status).toBe("takeover");
      expect(showCoordinatorOwnership(root)?.coordinator_instance_id).toBe("coord-2");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("treats a corrupt ownership record as an ambiguous writer and stops mutation", () => {
    const root = tempRoot();
    try {
      mkdirSync(join(root, "coordinator"), {recursive: true});
      writeFileSync(join(root, "coordinator", "active.json"), "{not json");
      expect(() => acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-2", 1, LATER),
        inspector: inspector(() => false),
      })).toThrow(/corrupt/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("heartbeats and releases only by the owning instance", () => {
    const root = tempRoot();
    try {
      acquireCoordinatorOwnership({
        runtimeRoot: root,
        ownership: ownershipRecord("coord-1", 4321, NOW),
        inspector: inspector(() => true),
      });
      heartbeatCoordinatorOwnership(root, {coordinatorInstanceId: "coord-1", heartbeatAt: LATER, expiresAt: "2030-01-01T00:10:00.000Z"});
      expect(showCoordinatorOwnership(root)?.expires_at).toBe("2030-01-01T00:10:00.000Z");
      expect(() => heartbeatCoordinatorOwnership(root, {coordinatorInstanceId: "coord-9", heartbeatAt: LATER, expiresAt: LATER})).toThrow();
      releaseCoordinatorOwnership(root, {coordinatorInstanceId: "coord-1"});
      expect(showCoordinatorOwnership(root)).toBeNull();
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("epochs", () => {
  it("allocates contiguously and never resets after head or lease removal", () => {
    const root = tempRoot();
    try {
      expect(allocateEpoch(root, {resource_id: "book:book-x", attempt_id: "a1", allocated_at: NOW})).toBe(1);
      expect(allocateEpoch(root, {resource_id: "book:book-x", attempt_id: "a2", allocated_at: NOW})).toBe(2);
      expect(allocateEpoch(root, {resource_id: "book:book-x", attempt_id: "a3", allocated_at: NOW})).toBe(3);
      rmSync(join(root, "epochs", "books", "book-x", "head.json"), {force: true});
      expect(rebuildEpochHead(root, "book:book-x")).toBe(3);
      // Removing an interior allocation breaks contiguity: the rebuilt head
      // regresses to 1 and an old epoch-3 authority claim is rejected.
      rmSync(join(root, "epochs", "books", "book-x", "allocations", "2.json"), {force: true});
      expect(rebuildEpochHead(root, "book:book-x")).toBe(1);
      expect(() => assertEpochAtLeast(root, "book:book-x", 3)).toThrow(/stale epoch/);
      // The next allocation must fill the contiguous hole rather than jump.
      expect(allocateEpoch(root, {resource_id: "book:book-x", attempt_id: "a4", allocated_at: NOW})).toBe(2);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("leases", () => {
  it("holds book, shared, and production resources with exact fencing", () => {
    const root = tempRoot();
    try {
      const token = makeFencingToken({attempt: "a1"});
      const acquire = (resourceId: string) => acquireResourceLease({
        runtimeRoot: root,
        lease: {
          resource_id: resourceId, batch_id: "batch-1", presentation_id: null,
          attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
          coordinator_instance_id: "coord-1", herdr: {pid: 4321, process_started_at: NOW},
          milestone: null, allowed_root: "examples/book-x", acquired_at: NOW, expires_at: LATER,
        },
        inspector: inspector(() => false),
      });
      expect(acquire("book:book-x").status).toBe("acquired");
      expect(acquire("shared:platform").status).toBe("acquired");
      expect(acquire("shared:curation").status).toBe("acquired");
      expect(acquire("production").status).toBe("acquired");

      // Second acquisition while unexpired is refused.
      expect(() => acquireResourceLease({
        runtimeRoot: root,
        lease: {
          resource_id: "book:book-x", batch_id: "batch-2", presentation_id: null,
          attempt_id: "a2", epoch: 2, fencing_token_sha256: makeFencingToken("a2"),
          coordinator_instance_id: "coord-2", herdr: null, milestone: null,
          allowed_root: "examples/book-x", acquired_at: NOW, expires_at: LATER,
        },
        inspector: inspector(() => false),
      })).toThrow(LeaseHeldError);

      // Fencing: exact agreement required.
      expect(() => assertLeaseAuthority(root, {
        resource_id: "book:book-x", coordinator_instance_id: "coord-1", attempt_id: "a1",
        epoch: 1, fencing_token_sha256: "0".repeat(64),
      })).toThrow(/fencing token mismatch/);
      assertLeaseAuthority(root, {
        resource_id: "book:book-x", coordinator_instance_id: "coord-1", attempt_id: "a1",
        epoch: 1, fencing_token_sha256: token,
      });

      renewResourceLease(root, {
        resource_id: "book:book-x", coordinator_instance_id: "coord-1", attempt_id: "a1",
        epoch: 1, fencing_token_sha256: token,
      }, {until: "2030-01-01T00:10:00.000Z"});
      expect(showLease(root, "book:book-x")?.expires_at).toBe("2030-01-01T00:10:00.000Z");
      releaseResourceLease(root, {
        resource_id: "book:book-x", coordinator_instance_id: "coord-1", attempt_id: "a1",
        epoch: 1, fencing_token_sha256: token,
      });
      expect(showLease(root, "book:book-x")).toBeNull();
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("timeout alone cannot steal a lease from a live writer", () => {
    const root = tempRoot();
    try {
      const token = makeFencingToken("a1");
      acquireResourceLease({
        runtimeRoot: root,
        lease: {
          resource_id: "production", batch_id: "batch-1", presentation_id: null,
          attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
          coordinator_instance_id: "coord-1", herdr: {pid: 4321, process_started_at: NOW},
          milestone: null, allowed_root: "examples/book-x", acquired_at: NOW, expires_at: NOW,
        },
        inspector: inspector(() => false),
      });
      // Expired (expires_at in the past) but pid 4321 is alive.
      expect(() => acquireResourceLease({
        runtimeRoot: root,
        lease: {
          resource_id: "production", batch_id: "batch-2", presentation_id: null,
          attempt_id: "a2", epoch: 2, fencing_token_sha256: makeFencingToken("a2"),
          coordinator_instance_id: "coord-2", herdr: null, milestone: null,
          allowed_root: "examples/book-x", acquired_at: NOW, expires_at: LATER,
        },
        inspector: ((): ProcessInspector => ({isAlive: ({pid}) => pid === 4321, host: () => "h"}))(),
      })).toThrow(/timeout alone cannot steal/);
      // Once the writer is proven dead, fencing succeeds.
      const fenced = acquireResourceLease({
        runtimeRoot: root,
        lease: {
          resource_id: "production", batch_id: "batch-2", presentation_id: null,
          attempt_id: "a2", epoch: 2, fencing_token_sha256: makeFencingToken("a2"),
          coordinator_instance_id: "coord-2", herdr: null, milestone: null,
          allowed_root: "examples/book-x", acquired_at: NOW, expires_at: LATER,
        },
        inspector: inspector(() => false),
      });
      expect(fenced.status).toBe("fenced");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
