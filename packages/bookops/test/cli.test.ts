import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(fileURLToPath(new URL("..", import.meta.url)));
const built = join(packageRoot, "dist", "index.js");

function makeRepo(withRule: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-cli-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  if (withRule) writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
  mkdirSync(join(root, "examples"));
  writeFileSync(join(root, "examples", ".keep"), "\n");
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

  it("keeps migration plan mode byte-for-byte read-only toward the runtime", () => {
    const root = makeRepo(true);
    const inputs = mkdtempSync(join(tmpdir(), "bookops-cli-migration-"));
    try {
      const proposalPath = join(inputs, "proposal.json");
      const seedPath = join(inputs, "seed.json");
      const proposal = run(
        root,
        "migrate", "propose",
        "--examples", join(root, "examples"),
        "--out", proposalPath,
      );
      expect(proposal.status).toBe(0);
      writeFileSync(seedPath, `${JSON.stringify({
        schema_version: 1,
        kind: "migration/seed",
        reviewed_by: "Test Reviewer",
        reviewed_at: "2026-08-24T00:00:00.000Z",
        entries: [],
      }, null, 2)}\n`);

      const runtimeRoot = join(root, ".infinity-notes", "bookops");
      const result = run(
        root,
        "migrate", "apply",
        "--proposal", proposalPath,
        "--seed", seedPath,
      );

      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({status: "planned"});
      expect(existsSync(runtimeRoot)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(inputs, { recursive: true, force: true });
    }
  });

  it("refuses an adoption apply before touching an unsafe runtime", () => {
    const root = makeRepo(false);
    try {
      const workspace = join(root, "examples", "empty-book");
      mkdirSync(join(workspace, "book-build"), {recursive: true});
      const result = run(
        root,
        "migrate", "adopt",
        "--presentation", "empty-book",
        "--workspace", workspace,
        "--apply",
      );

      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/runtime root is not ignored/);
      expect(existsSync(join(root, ".infinity-notes", "bookops"))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("resolves documented relative workspace paths from the Git root when pnpm runs inside the package", () => {
    const root = makeRepo(true);
    try {
      const packageCwd = join(root, "packages", "bookops");
      const workspace = join(root, "examples", "book-x");
      mkdirSync(packageCwd, {recursive: true});
      mkdirSync(workspace, {recursive: true});
      mkdirSync(join(root, "scripts", "booklib"), {recursive: true});
      writeFileSync(join(workspace, "meta.json"), "{\"id\":\"book-x\"}\n");
      writeFileSync(join(root, "scripts", "booklib", "derive-milestone.mjs"), `
        import {existsSync} from "node:fs";
        const book = process.argv.at(-1);
        if (!existsSync(book + "/meta.json")) process.exit(2);
        process.stdout.write(JSON.stringify({book, release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: ["human review pending"]}}));
      `);
      writeFileSync(join(root, "scripts", "booklib", "validate-ledgers.mjs"), "// validator fixture\n");
      writeFileSync(join(root, "scripts", "booklib", "schema-runtime.mjs"), "// schema fixture\n");
      writeFileSync(join(root, "scripts", "booklib", "ledger-schema.json"), "{}\n");
      const result = run(packageCwd, "scan", "examples/book-x", "--presentation", "book-x");
      expect(result.status, result.stderr).toBe(0);
      const observation = JSON.parse(result.stdout);
      expect(observation.proven_milestone).toBe("mapped");
      expect(observation.canonical_workspace).toBe("examples/book-x");
      expect(JSON.stringify(observation.findings)).not.toContain("scan-error");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
