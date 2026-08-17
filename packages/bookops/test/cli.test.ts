import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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
});
