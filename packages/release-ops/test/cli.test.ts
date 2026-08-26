import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";
import {buildRemoteAwarePlan} from "../src/cli.ts";

const root = join(fileURLToPath(new URL("..", import.meta.url)));
const cli = join(root, "dist", "cli.js");

describe("release-ops CLI", () => {
  it("builds a Worker-compatible reviewed plan and lock without mutation", () => {
    const entry = {key: "books/_releases/release-1/books/book-a/meta.json", bytes: 2, sha256: "b".repeat(64)};
    const output = buildRemoteAwarePlan({schema_version: 1, release_id: "release-1", release_type: "addition",
      book_id: "book-a", target_prefix: "books/_releases/release-1/books", manifest_sha256: "a".repeat(64),
      entries: [entry]}, {pointer: {schema_version: 1, base_prefix: "books", layers: []}, pointerEtag: "etag-1",
      liveCatalogIds: [], targetInventoryCount: 0, recordedAt: "2026-08-23T00:00:00.000Z"});
    expect(output.plan.kind).toBe("release/plan");
    expect(output.plan.plan_sha256).toBe(output.lock.plan_sha256);
    expect(output.pointer.layers).toHaveLength(1);
  });

  it("exposes the one supported immutable protocol grammar", () => {
    const result = spawnSync(process.execPath, [cli, "--help"], {encoding: "utf8"});
    expect(result.status).toBe(0);
    for (const command of ["plan", "begin", "apply", "verify-target", "activate", "verify-pages", "verify-live", "close", "rollback", "abort-before-apply", "status", "curation"]) {
      expect(result.stdout).toMatch(new RegExp(`\\b${command}\\b`));
    }
  });

  it("never accepts a release token on the command line", () => {
    const result = spawnSync(process.execPath, [cli, "status", "--worker", "https://worker.test", "--token", "secret"], {encoding: "utf8"});
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/environment|token/i);
    expect(result.stderr).not.toContain("secret");
  });

  it("resolves root-script curation paths from INIT_CWD", () => {
    const repoRoot = join(root, "../..");
    const result = spawnSync(process.execPath, [cli, "curation", "check", "--root",
      "packages/frontend/src/data/curation", "--live", "http://127.0.0.1:1"], {
      cwd: root, encoding: "utf8", env: {...process.env, INIT_CWD: repoRoot},
    });
    expect(result.status).not.toBe(0);
    expect(result.stdout).not.toContain("curation root is missing");
    expect(result.stderr).toMatch(/fetch|connect/i);
  });
});
