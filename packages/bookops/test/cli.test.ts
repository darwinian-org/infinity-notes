import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {createBlocker, listActiveBlockers} from "../src/domain/blockers.ts";
import {storeObservation} from "../src/stores/observations.ts";
import {listScopeEvents} from "../src/stores/events.ts";
import {canonicalJson, sha256Hex} from "../src/evidence/fingerprint.ts";

const packageRoot = join(fileURLToPath(new URL("..", import.meta.url)));
const built = join(packageRoot, "dist", "index.js");

function makeRepo(withRule: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-cli-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  if (withRule) writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
  writeFileSync(join(root, "a.txt"), "a\n");
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  return root;
}

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [built, ...args], { cwd, encoding: "utf8" });
}

describe("bookops cli", () => {
  it("prints the version", () => {
    const root = makeRepo(true);
    try {
      const result = run(root, "version");
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("doctor reports an absent ignored runtime root as ready to initialize without writing", () => {
    const root = makeRepo(true);
    try {
      const result = run(root, "doctor");
      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.runtime_root_exists).toBe(false);
      expect(report.ready_to_initialize).toBe(true);
      expect(report.blocking_reason).toBeNull();
      expect(report.implementation_fingerprint).toMatch(/^[a-f0-9]{64}$/);
      expect(existsSync(report.runtime_root)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("doctor reports the blocking reason when the ignore rule is absent", () => {
    const root = makeRepo(false);
    try {
      const result = run(root, "doctor");
      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.ready_to_initialize).toBe(false);
      expect(report.blocking_reason).toMatch(/not ignored/);
      expect(existsSync(report.runtime_root)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("status is read-only and reports initialization state", () => {
    const root = makeRepo(true);
    try {
      const before = readdirSync(root).sort();
      const result = run(root, "status", "--json");
      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.initialized).toBe(false);
      expect(report.mode).toBe("read-only");
      expect(readdirSync(root).sort()).toEqual(before);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects unknown commands with usage and exit code 2", () => {
    const root = makeRepo(true);
    try {
      const result = run(root, "definitely-not-a-command");
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/unknown or missing command/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("requires an explicit blocker reconciliation mode", () => {
    const root = makeRepo(true);
    try {
      const result = run(root, "blockers", "reconcile");
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/usage: bookops blockers reconcile.*--dry-run\|--apply/);
      expect(existsSync(join(root, ".infinity-notes", "bookops"))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("prints exact blocker reconciliation proposals without writing in dry-run", () => {
    const root = makeRepo(true);
    const runtimeRoot = join(root, ".infinity-notes", "bookops");
    try {
      createBlocker(runtimeRoot, {
        blocker_id: "blk-adopt-book-x-mapped",
        presentation_id: "book-x",
        resource_id: "book:book-x",
        resolver_class: "editorial-work",
        reason: "mapped gate failed",
        unblock_evidence_sha256: "a".repeat(64),
        created_at: "2026-08-31T00:00:00.000Z",
        lease_retained: false,
      });
      const observation = {
        schema_version: 1 as const,
        kind: "observation/gate" as const,
        observation_id: "b".repeat(64),
        presentation_id: "book-x",
        gate_id: "gap-accepted",
        canonical_workspace: "examples/book-x",
        artifact_fingerprint: "c".repeat(64),
        validator_bundle_fingerprint: "d".repeat(64),
        execution_environment_fingerprint: "e".repeat(64),
        authority_bindings_fingerprint: "f".repeat(64),
        external_state_fingerprint: null,
        checked_at: "2026-08-31T01:00:00.000Z",
        valid_until: null,
        status: "passed" as const,
        proven_milestone: "gap-accepted",
        findings: [],
      };
      storeObservation(runtimeRoot, observation);

      const result = run(root, "blockers", "reconcile", "--dry-run");
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual({
        mode: "dry-run",
        proposals: [{
          blocker_id: "blk-adopt-book-x-mapped",
          presentation_id: "book-x",
          observation_id: observation.observation_id,
          observation_sha256: sha256Hex(canonicalJson(observation)),
          proven_milestone: "gap-accepted",
          checked_at: observation.checked_at,
        }],
      });
      expect(listScopeEvents(runtimeRoot, "presentations/book-x")).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("applies the proposed blocker resolutions and leaves a zero-proposal rerun", () => {
    const root = makeRepo(true);
    const runtimeRoot = join(root, ".infinity-notes", "bookops");
    try {
      createBlocker(runtimeRoot, {
        blocker_id: "blk-adopt-book-x-mapped",
        presentation_id: "book-x",
        resource_id: "book:book-x",
        resolver_class: "editorial-work",
        reason: "mapped gate failed",
        unblock_evidence_sha256: "a".repeat(64),
        created_at: "2026-08-31T00:00:00.000Z",
        lease_retained: false,
      });
      const observation = {
        schema_version: 1 as const,
        kind: "observation/gate" as const,
        observation_id: "b".repeat(64),
        presentation_id: "book-x",
        gate_id: "gap-accepted",
        canonical_workspace: "examples/book-x",
        artifact_fingerprint: "c".repeat(64),
        validator_bundle_fingerprint: "d".repeat(64),
        execution_environment_fingerprint: "e".repeat(64),
        authority_bindings_fingerprint: "f".repeat(64),
        external_state_fingerprint: null,
        checked_at: "2026-08-31T01:00:00.000Z",
        valid_until: null,
        status: "passed" as const,
        proven_milestone: "gap-accepted",
        findings: [],
      };
      storeObservation(runtimeRoot, observation);

      const applied = run(root, "blockers", "reconcile", "--apply");
      expect(applied.status).toBe(0);
      expect(JSON.parse(applied.stdout)).toEqual({
        mode: "apply",
        results: [{blocker_id: "blk-adopt-book-x-mapped", status: "resolved"}],
      });
      expect(listActiveBlockers(runtimeRoot)).toEqual([]);
      expect(listScopeEvents(runtimeRoot, "presentations/book-x")).toHaveLength(1);

      const rerun = run(root, "blockers", "reconcile", "--dry-run");
      expect(rerun.status).toBe(0);
      expect(JSON.parse(rerun.stdout)).toEqual({mode: "dry-run", proposals: []});
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
