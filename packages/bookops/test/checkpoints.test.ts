import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createCheckpoint,
  verifyCheckpoint,
  reconcileIncompleteCheckpoint,
  checkpointDirectory,
  checkpointSupportsStage,
  REQUIRED_CHECKPOINT_STAGES,
} from "../src/checkpoints/checkpoints.ts";
import {applyCheckpointRehearsal, planCheckpointRehearsal} from "../src/checkpoints/rehearse.ts";
import { createBlocker, listActiveBlockers, listBlockers, resolveBlockerFromObservation } from "../src/domain/blockers.ts";
import { verifyChain } from "../src/stores/events.ts";

const NOW = "2026-08-18T00:00:00.000Z";

function workspace(): {runtimeRoot: string; workspaceRoot: string} {
  const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-ckpt-"));
  const workspaceRoot = join(runtimeRoot, "examples", "book-x");
  mkdirSync(join(workspaceRoot, "notes", "concepts"), {recursive: true});
  mkdirSync(join(workspaceRoot, "book-build", "sections"), {recursive: true});
  mkdirSync(join(workspaceRoot, "book-build", "source-private"), {recursive: true});
  writeFileSync(join(workspaceRoot, "notes", "concepts", "A.md"), "# A\n\ncontent\n");
  writeFileSync(join(workspaceRoot, "book-build", "sections", "01.json"), '{"concepts":[]}');
  writeFileSync(join(workspaceRoot, "book-build", "coverage-ledger.json"), "{}\n");
  writeFileSync(join(workspaceRoot, "book-build", "source-private", "unit-1.md"), "private source bytes\n");
  writeFileSync(join(workspaceRoot, "meta.json"), '{"id":"book-x"}\n');
  return {runtimeRoot, workspaceRoot};
}

describe("blockers", () => {
  it("creates durable blockers and lists them per presentation", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-block-"));
    try {
      createBlocker(root, {
        blocker_id: "blk-1", presentation_id: "book-x", resource_id: "book:book-x",
        resolver_class: "human-review", reason: "missing human review evidence",
        unblock_evidence_sha256: "a".repeat(64), created_at: NOW, lease_retained: true,
      });
      expect(listBlockers(root, "book-x")).toHaveLength(1);
      expect(listBlockers(root, "book-y")).toHaveLength(0);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("resolves a predicate blocker only from a fresh passing observation", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-block-"));
    try {
      const blocker = createBlocker(root, {
        blocker_id: "blk-1", presentation_id: "book-x", resource_id: "book:book-x",
        resolver_class: "editorial-work", reason: "mapped gate failed",
        unblock_evidence_sha256: "a".repeat(64),
        gate_id: "mapped", blocked_observation_id: "b".repeat(64),
        blocked_artifact_fingerprint: "c".repeat(64),
        blocked_attempt_id: "attempt-1", blocked_epoch: 1,
        minimum_milestone: "mapped",
        created_at: NOW, lease_retained: false,
      });
      const observation = {
        schema_version: 1 as const,
        kind: "observation/gate" as const,
        observation_id: "d".repeat(64),
        presentation_id: "book-x",
        gate_id: "mapped",
        canonical_workspace: "examples/book-x",
        artifact_fingerprint: "e".repeat(64),
        validator_bundle_fingerprint: "f".repeat(64),
        execution_environment_fingerprint: "1".repeat(64),
        authority_bindings_fingerprint: "2".repeat(64),
        external_state_fingerprint: null,
        checked_at: NOW,
        valid_until: null,
        status: "failed" as const,
        proven_milestone: null,
        findings: [],
      };

      expect(() => resolveBlockerFromObservation({
        runtimeRoot: root, blocker, observation,
        scopeId: "presentations/book-x", predecessor: null, recordedAt: NOW,
      })).toThrow(/passing observation/);

      resolveBlockerFromObservation({
        runtimeRoot: root,
        blocker,
        observation: {...observation, status: "passed", proven_milestone: "mapped"},
        scopeId: "presentations/book-x", predecessor: null, recordedAt: NOW,
      });
      expect(verifyChain(root, "presentations/book-x").head?.payload_type)
        .toBe("blocker-resolved");
      expect(listBlockers(root)).toHaveLength(1);
      expect(listActiveBlockers(root)).toEqual([]);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("checkpoints", () => {
  it("rehearses a verified checkpoint into an absent disposable tree without runtime history", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    const targetRoot = join(runtimeRoot, "rehearsal-target");
    try {
      const created = createCheckpoint({runtimeRoot, workspaceRoot, presentationId: "book-x",
        stage: "gap-accepted", restorable: true, operationId: "op-rehearse", createdAt: NOW});
      const beforeRuntimeEntries = readdirSync(runtimeRoot).sort();
      const plan = planCheckpointRehearsal({checkpointDirectory: created.directory, targetRoot});
      expect(existsSync(targetRoot)).toBe(false);
      const result = applyCheckpointRehearsal({checkpointDirectory: created.directory, targetRoot, plan});
      expect(result).toMatchObject({status: "rehearsed", checkpoint_id: created.checkpointId});
      expect(result.target_inventory_sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(existsSync(join(targetRoot, "meta.json"))).toBe(true);
      expect(existsSync(join(targetRoot, "book-build", "source-private"))).toBe(false);
      expect(readdirSync(runtimeRoot).filter((name) => name !== "rehearsal-target").sort()).toEqual(beforeRuntimeEntries);
      expect(() => applyCheckpointRehearsal({checkpointDirectory: created.directory, targetRoot, plan}))
        .toThrow(/absent/i);
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("creates required-stage checkpoints copying only approved roots with identity-only source material", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    try {
      const created = createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "sections-authored",
        restorable: true, operationId: "op-1", createdAt: NOW,
      });
      expect(REQUIRED_CHECKPOINT_STAGES).toContain("sections-authored");
      const manifestPath = join(created.directory, "manifest.json");
      expect(existsSync(manifestPath)).toBe(true);
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      const paths = manifest.entries.map((entry: {path: string}) => entry.path);
      expect(paths).toContain("notes");
      expect(paths).toContain("book-build/sections");
      expect(paths).toContain("meta.json");
      // source-private is represented by identity, never copied.
      const identityEntry = manifest.entries.find((entry: {path: string}) => entry.path === "book-build/source-private");
      expect(identityEntry).toMatchObject({representation: "identity"});
      expect(existsSync(join(created.directory, "files", "book-build", "source-private"))).toBe(false);
      const verification = verifyCheckpoint(created.directory);
      expect(verification.problems).toEqual([]);
      // No staging residue.
      expect(readdirSync(join(runtimeRoot, "recovery", "book-x")).filter((name) => name.startsWith(".stage-"))).toEqual([]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("supports every required stage and gates material recovery on restorability", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    try {
      for (const stage of REQUIRED_CHECKPOINT_STAGES) {
        const created = createCheckpoint({
          runtimeRoot, workspaceRoot, presentationId: "book-x", stage,
          restorable: true, operationId: `op-${stage}`, createdAt: NOW,
        });
        expect(verifyCheckpoint(created.directory).problems).toEqual([]);
      }
      expect(REQUIRED_CHECKPOINT_STAGES).toContain("gap-accepted");
      const material = createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "sections-authored",
        restorable: false, operationId: "op-identity", createdAt: NOW,
      });
      const manifest = JSON.parse(readFileSync(join(material.directory, "manifest.json"), "utf8"));
      expect(checkpointSupportsStage("sections-authored", manifest)).toBe(false);
      expect(checkpointSupportsStage("source-frozen", manifest)).toBe(true);
      expect(checkpointSupportsStage("sections-authored", null)).toBe(false);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("rejects unsafe stages and duplicate checkpoint directories", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    try {
      expect(() => createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "not-a-stage",
        restorable: true, operationId: "op-x", createdAt: NOW,
      })).toThrow(/unsupported checkpoint stage/);
      const first = createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "source-frozen",
        restorable: true, operationId: "op-1", createdAt: NOW,
      });
      expect(() => createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "source-frozen",
        restorable: true, operationId: "op-1", createdAt: NOW,
      })).toThrow(/already exists/);
      expect(first.checkpointId).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("verification rejects tampered bytes, extra files, and impermissible copies", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    try {
      const created = createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "graph-approved",
        restorable: true, operationId: "op-1", createdAt: NOW,
      });
      // Tampered checkpoint file.
      writeFileSync(join(created.directory, "files", "meta.json"), '{"id":"tampered"}\n');
      expect(verifyCheckpoint(created.directory).problems[0]?.detail).toMatch(/byte mismatch/);
      writeFileSync(join(created.directory, "files", "meta.json"), '{"id":"book-x"}\n');
      // Extra impermissible file.
      writeFileSync(join(created.directory, "files", "sneaky.json"), "{}\n");
      expect(verifyCheckpoint(created.directory).problems[0]?.detail).toMatch(/extra file/);
      rmSync(join(created.directory, "files", "sneaky.json"), {force: true});
      expect(verifyCheckpoint(created.directory).problems).toEqual([]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("reconciles crash windows: staging survives completes; otherwise quarantines", () => {
    const {runtimeRoot, workspaceRoot} = workspace();
    try {
      // Crash in the window after the manifest is prepared in staging but
      // before its exclusive publication into the final directory.
      let crashCheckpointId = "";
      try {
        createCheckpoint({
          runtimeRoot, workspaceRoot, presentationId: "book-x", stage: "sections-authored",
          restorable: true, operationId: "op-crash", createdAt: NOW,
          faults: {beforeManifest: () => { throw new Error("injected crash before manifest"); }},
        });
      } catch (error) {
        expect((error as Error).message).toMatch(/injected crash/);
      }
      // The final directory exists, populated but without its manifest.
      const recoveryEntries = readdirSync(join(runtimeRoot, "recovery", "book-x"))
        .filter((name) => !name.startsWith(".") && name !== "orphan-id.incomplete-op-orphan" && !name.endsWith(".incomplete-op-orphan"));
      crashCheckpointId = recoveryEntries.find((name) =>
        existsSync(join(runtimeRoot, "recovery", "book-x", name, "files")) &&
        !existsSync(join(runtimeRoot, "recovery", "book-x", name, "manifest.json"))) ?? "";
      expect(crashCheckpointId).not.toBe("");
      const reconciled = reconcileIncompleteCheckpoint({
        runtimeRoot, presentationId: "book-x", checkpointId: crashCheckpointId, operationId: "op-crash",
      });
      expect(reconciled.status).toBe("completed");
      const completedDir = join(runtimeRoot, "recovery", "book-x", crashCheckpointId, "manifest.json");
      expect(existsSync(completedDir)).toBe(true);
      expect(verifyCheckpoint(join(runtimeRoot, "recovery", "book-x", crashCheckpointId)).problems).toEqual([]);
      // Quarantine path: incomplete final directory without staging.
      const orphan = checkpointDirectory(runtimeRoot, "book-x", "orphan-id");
      mkdirSync(join(orphan, "files"), {recursive: true});
      writeFileSync(join(orphan, "files", "stray.md"), "partial\n");
      const quarantined = reconcileIncompleteCheckpoint({
        runtimeRoot, presentationId: "book-x", checkpointId: "orphan-id", operationId: "op-orphan",
      });
      expect(quarantined.status).toBe("quarantined");
      expect(existsSync(`${orphan}.incomplete-op-orphan`)).toBe(true);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});
