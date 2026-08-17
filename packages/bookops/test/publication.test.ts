import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reconcilePublication, holdProductionLeaseForTest, type RemoteReleaseReader } from "../src/integrations/release/client.ts";
import { verifyChain } from "../src/stores/events.ts";
import { listBlockers } from "../src/domain/blockers.ts";
import { showLease } from "../src/stores/leases.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";

const NOW = new Date("2026-08-18T00:00:00.000Z");
const deadInspector: ProcessInspector = {isAlive: () => false, host: () => "t"};

const goodRemote: RemoteReleaseReader = {
  async reconstructClosure(releaseId) {
    return {
      releaseId,
      disposition: "live-verified",
      closureSha256: "a".repeat(64),
      planSha256: "b".repeat(64),
    };
  },
};

const brokenRemote: RemoteReleaseReader = {
  async reconstructClosure() {
    throw new Error("chain-incomplete: missing release/live-verification");
  },
};

describe("publication reconciliation", () => {
  it("records a live-verified closure event from immutable remote references", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-pub-"));
    try {
      const authority = {coordinator_instance_id: "coord-1", attempt_id: "a1", epoch: 1};
      const {fencing_token_sha256} = holdProductionLeaseForTest(runtimeRoot, authority, deadInspector, {
        acquiredAt: NOW.toISOString(), expiresAt: "2030-01-01T00:00:00.000Z",
      });
      const outcome = await reconcilePublication({
        runtimeRoot, presentationId: "book-a",
        authority: {...authority, fencing_token_sha256},
        remote: goodRemote, releaseId: "release-1", now: () => NOW,
      });
      expect(outcome.status).toBe("live-verified");
      expect(outcome.closureSha256).toBe("a".repeat(64));
      const chain = verifyChain(runtimeRoot, "presentations/book-a");
      expect(chain.head?.payload_type).toBe("publication-live-verified");
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("retains the local lease and projects release-incident-open on ambiguity", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-pub-"));
    try {
      const authority = {coordinator_instance_id: "coord-1", attempt_id: "a1", epoch: 1};
      const {fencing_token_sha256} = holdProductionLeaseForTest(runtimeRoot, authority, deadInspector, {
        acquiredAt: NOW.toISOString(), expiresAt: "2030-01-01T00:00:00.000Z",
      });
      const outcome = await reconcilePublication({
        runtimeRoot, presentationId: "book-a",
        authority: {...authority, fencing_token_sha256},
        remote: brokenRemote, releaseId: "release-1", now: () => NOW,
      });
      expect(outcome.status).toBe("release-incident-open");
      expect(outcome.incidentBlockerId).toBeTruthy();
      // The local production lease is retained for forensics.
      expect(showLease(runtimeRoot, "production")?.attempt_id).toBe("a1");
      const blocker = listBlockers(runtimeRoot, "book-a")[0];
      expect(blocker?.resolver_class).toBe("release-incident");
      expect(blocker?.lease_retained).toBe(true);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses reconciliation without exact production-lease authority", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-pub-"));
    try {
      await expect(reconcilePublication({
        runtimeRoot, presentationId: "book-a",
        authority: {coordinator_instance_id: "coord-1", attempt_id: "a1", epoch: 1, fencing_token_sha256: "0".repeat(64)},
        remote: goodRemote, releaseId: "release-1", now: () => NOW,
      })).rejects.toThrow(/no lease held/);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});
