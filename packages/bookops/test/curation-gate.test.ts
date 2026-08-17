import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertCurationAuthority,
  canSelfCurate,
  curatedIdMayEnterPlan,
  curationLeaseHeld,
  detectSelfCuration,
} from "../src/evidence/curation-gate.ts";
import { acquireResourceLease, makeFencingToken, releaseResourceLease } from "../src/stores/leases.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";

const NOW = "2026-08-18T00:00:00.000Z";
const FUTURE = "2030-01-01T00:00:00.000Z";
const deadInspector: ProcessInspector = {isAlive: () => false, host: () => "t"};

describe("curation gate", () => {
  it("requires the shared:curation lease with exact authority", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-curation-"));
    try {
      const token = makeFencingToken({seed: "curation"});
      expect(() => assertCurationAuthority(runtimeRoot, {
        coordinator_instance_id: "coord-1", attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
      })).toThrow(/no lease held/);
      acquireResourceLease({
        runtimeRoot,
        lease: {
          resource_id: "shared:curation", batch_id: "batch-1", presentation_id: null,
          attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
          coordinator_instance_id: "coord-1", herdr: null, milestone: null,
          allowed_root: "packages/frontend/src/data/curation", acquired_at: NOW, expires_at: FUTURE,
        },
        inspector: deadInspector,
      });
      expect(curationLeaseHeld(runtimeRoot)).toBe(true);
      expect(() => assertCurationAuthority(runtimeRoot, {
        coordinator_instance_id: "coord-1", attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
      })).not.toThrow();
      expect(() => assertCurationAuthority(runtimeRoot, {
        coordinator_instance_id: "coord-2", attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
      })).toThrow(/coordinator mismatch/);
      releaseResourceLease(runtimeRoot, {
        resource_id: "shared:curation", coordinator_instance_id: "coord-1",
        attempt_id: "a1", epoch: 1, fencing_token_sha256: token,
      });
      expect(curationLeaseHeld(runtimeRoot)).toBe(false);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("a book can never self-curate and curated ids bind to the exact manifest", () => {
    expect(canSelfCurate()).toBe(false);
    const {selfCurated, added} = detectSelfCuration({
      presentationId: "book-x",
      curationBefore: ["book-a"],
      curationAfter: ["book-a", "book-x"],
    });
    expect(selfCurated).toBe(true);
    expect(added).toEqual(["book-x"]);
    expect(detectSelfCuration({
      presentationId: "book-x",
      curationBefore: ["book-a"],
      curationAfter: ["book-a", "book-y"],
    }).selfCurated).toBe(false);
    expect(curatedIdMayEnterPlan("book-a", ["book-a", "book-b"])).toBe(true);
    expect(curatedIdMayEnterPlan("book-c", ["book-a", "book-b"])).toBe(false);
  });
});
