import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCheckpoint, reconcileIncompleteCheckpoint } from "../src/checkpoints/checkpoints.ts";
import { forensicInventory, restoreCheckpoint } from "../src/checkpoints/restore.ts";
import { acquireResourceLease, makeFencingToken } from "../src/stores/leases.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";

const NOW = "2026-08-18T00:00:00.000Z";
const FUTURE = "2030-01-01T00:00:00.000Z";

const deadInspector: ProcessInspector = {isAlive: () => false, host: () => "t"};

function scenario() {
  const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-crash-"));
  const workspaceRoot = join(runtimeRoot, "examples", "book-x");
  mkdirSync(join(workspaceRoot, "book-build"), {recursive: true});
  writeFileSync(join(workspaceRoot, "book-build", "coverage-ledger.json"), "ledger-v1\n");
  writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-x\",\"v\":1}\n");
  const token = makeFencingToken({seed: "recovery"});
  acquireResourceLease({
    runtimeRoot,
    lease: {
      resource_id: "book:book-x", batch_id: "batch-1", presentation_id: "book-x",
      attempt_id: "attempt-recovery", epoch: 2, fencing_token_sha256: token,
      coordinator_instance_id: "coord-1", herdr: null, milestone: null,
      allowed_root: "examples/book-x", acquired_at: NOW, expires_at: FUTURE,
    },
    inspector: deadInspector,
  });
  const authority = {
    resource_id: "book:book-x",
    coordinator_instance_id: "coord-1",
    attempt_id: "attempt-recovery",
    epoch: 2,
    fencing_token_sha256: token,
  };
  return {runtimeRoot, workspaceRoot, authority};
}

function checkpointOf(runtimeRoot: string, workspaceRoot: string) {
  return createCheckpoint({
    runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "graph-approved",
    restorable: true, operationId: "op-ckpt", createdAt: NOW,
  });
}

describe("restore", () => {
  it("restores authorized state through a verified temporary tree", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      const checkpoint = checkpointOf(runtimeRoot, workspaceRoot);
      // Authorized drift: the workspace changed after the checkpoint.
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-x\",\"v\":2}\n");
      const expected = new Map(forensicInventory(workspaceRoot, checkpoint.manifest));
      const report = restoreCheckpoint({
        runtimeRoot, workspaceRoot, checkpointDirectory: checkpoint.directory,
        authority, expectedCurrentEntries: expected,
      });
      expect(report.restoredPaths).toContain("meta.json");
      expect(readFileSync(join(workspaceRoot, "meta.json"), "utf8")).toBe("{\"id\":\"book-x\",\"v\":1}\n");
      expect(report.skippedIdentityPaths).toEqual([]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("requires fencing before any restore write", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      const checkpoint = checkpointOf(runtimeRoot, workspaceRoot);
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-x\",\"v\":2}\n");
      const before = readFileSync(join(workspaceRoot, "meta.json"), "utf8");
      expect(() => restoreCheckpoint({
        runtimeRoot, workspaceRoot, checkpointDirectory: checkpoint.directory,
        authority: {...authority, fencing_token_sha256: "0".repeat(64)},
        expectedCurrentEntries: new Map(forensicInventory(workspaceRoot, checkpoint.manifest)),
      })).toThrow(/fencing token mismatch/);
      expect(readFileSync(join(workspaceRoot, "meta.json"), "utf8")).toBe(before);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses to overwrite unexplained newer work", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      const checkpoint = checkpointOf(runtimeRoot, workspaceRoot);
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-x\",\"v\":2}\n");
      const expected = new Map(forensicInventory(workspaceRoot, checkpoint.manifest));
      // The authorized snapshot lags behind reality: v1 authorized, v2 on disk.
      const v1 = expected.get("meta.json");
      expected.set("meta.json", {...v1!, sha256: "f".repeat(64)});
      expect(() => restoreCheckpoint({
        runtimeRoot, workspaceRoot, checkpointDirectory: checkpoint.directory,
        authority, expectedCurrentEntries: expected,
      })).toThrow(/unexplained newer work/);
      expect(readFileSync(join(workspaceRoot, "meta.json"), "utf8")).toBe("{\"id\":\"book-x\",\"v\":2}\n");
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("refuses a tampered checkpoint before touching the workspace", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      const checkpoint = checkpointOf(runtimeRoot, workspaceRoot);
      writeFileSync(join(checkpoint.directory, "files", "meta.json"), "{\"id\":\"forged\"}\n");
      const before = readFileSync(join(workspaceRoot, "meta.json"), "utf8");
      expect(() => restoreCheckpoint({
        runtimeRoot, workspaceRoot, checkpointDirectory: checkpoint.directory,
        authority, expectedCurrentEntries: new Map(forensicInventory(workspaceRoot, checkpoint.manifest)),
      })).toThrow(/verification/);
      expect(readFileSync(join(workspaceRoot, "meta.json"), "utf8")).toBe(before);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("a crash between the temporary tree and the commit leaves the workspace untouched", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      const checkpoint = checkpointOf(runtimeRoot, workspaceRoot);
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-x\",\"v\":2}\n");
      const before = readFileSync(join(workspaceRoot, "meta.json"), "utf8");
      expect(() => restoreCheckpoint({
        runtimeRoot, workspaceRoot, checkpointDirectory: checkpoint.directory,
        authority, expectedCurrentEntries: new Map(forensicInventory(workspaceRoot, checkpoint.manifest)),
        faults: {afterTempTree: () => { throw new Error("injected crash after temp tree"); }},
      })).toThrow(/injected crash/);
      expect(readFileSync(join(workspaceRoot, "meta.json"), "utf8")).toBe(before);
      // No restore residue in the workspace.
      expect(readdirSync(workspaceRoot).sort()).toEqual(["book-build", "meta.json"]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("process disappearance alone never restores: reconciliation never touches the workspace", () => {
    const {runtimeRoot, workspaceRoot, authority} = scenario();
    try {
      // A checkpoint crashes before its manifest; the writer process is gone.
      try {
        createCheckpoint({
          runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "sections-authored",
          restorable: true, operationId: "op-crash", createdAt: NOW,
          faults: {beforeManifest: () => { throw new Error("crash"); }},
        });
      } catch {
        // expected
      }
      writeFileSync(join(workspaceRoot, "book-build", "coverage-ledger.json"), "ledger-v2-by-someone\n");
      const before = readFileSync(join(workspaceRoot, "book-build", "coverage-ledger.json"), "utf8");
      // Reconciliation repairs control state only.
      const entries = readdirSync(join(runtimeRoot, "recovery", "book-x"));
      const incomplete = entries.find((name) =>
        existsSync(join(runtimeRoot, "recovery", "book-x", name, "files")) &&
        !existsSync(join(runtimeRoot, "recovery", "book-x", name, "manifest.json")));
      expect(incomplete).toBeTruthy();
      reconcileIncompleteCheckpoint({
        runtimeRoot, presentationId: "book-x", checkpointId: incomplete!, operationId: "op-crash",
      });
      expect(readFileSync(join(workspaceRoot, "book-build", "coverage-ledger.json"), "utf8")).toBe(before);
      void authority;
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});
