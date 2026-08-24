import {execFileSync, spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

const packageRoot = join(fileURLToPath(new URL("..", import.meta.url)));
const built = join(packageRoot, "dist", "index.js");

function repo(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-capabilities-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
  mkdirSync(join(root, "examples"));
  writeFileSync(join(root, "a.txt"), "a\n");
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  return root;
}

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [built, ...args], {cwd, encoding: "utf8"});
}

describe("operator capability catalog", () => {
  it("generates top-level help from every supported command family", () => {
    const root = repo();
    try {
      const result = run(root, "--help");
      expect(result.status).toBe(0);
      for (const family of ["runtime", "migrate", "batch", "coordinator", "assignment", "blocker", "checkpoint", "review", "scan", "fleet", "work", "dashboard", "release", "capabilities"]) {
        expect(result.stdout).toMatch(new RegExp(`\\b${family}\\b`));
      }
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("provides read-only help for every family without initializing runtime", () => {
    const root = repo();
    try {
      const before = readdirSync(root).sort();
      for (const family of ["runtime", "migrate", "batch", "coordinator", "assignment", "blocker", "checkpoint", "review", "release"]) {
        const result = run(root, family, "--help");
        expect(result.status, `${family}: ${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(`bookops ${family}`);
      }
      expect(readdirSync(root).sort()).toEqual(before);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("provides read-only help for projection commands without scanning or writing", () => {
    const root = repo();
    try {
      const before = readdirSync(root).sort();
      for (const command of ["scan", "fleet", "work", "dashboard", "capabilities"]) {
        const result = run(root, command, "--help");
        expect(result.status, `${command}: ${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(`bookops ${command}`);
      }
      expect(readdirSync(root).sort()).toEqual(before);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("exposes machine-readable capability proof matching CLI help", () => {
    const root = repo();
    try {
      const result = run(root, "capabilities", "--json");
      expect(result.status).toBe(0);
      const capabilities = JSON.parse(result.stdout);
      expect(capabilities.length).toBeGreaterThan(12);
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops runtime audit", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops runtime audit", status: "code-ready", integration_tested: false}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops coordinator run", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops review verify", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops release reconcile", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "release-ops rollback", implemented: true, cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "release-ops curation check", target_task: 11}));
      expect(capabilities.every((entry: {command: string}) => !entry.command.includes("|"))).toBe(true);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("runs runtime audit and repair-history planning without runtime writes", () => {
    const root = repo();
    try {
      const audit = run(root, "runtime", "audit", "--json");
      expect(audit.status).toBe(0);
      expect(JSON.parse(audit.stdout)).toMatchObject({mode: "read-only", unsettled_attempts: 0, blocker_records: 0});
      const repair = run(root, "migrate", "repair-history");
      expect(repair.status).toBe(0);
      expect(JSON.parse(repair.stdout)).toMatchObject({kind: "runtime/history-repair-plan", attempts: []});
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("requires the exact reviewed history plan at the mutation boundary", () => {
    const root = repo();
    try {
      const result = run(root, "migrate", "repair-history", "--apply");
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/--plan <reviewed-plan\.json>/);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("exposes read-only status surfaces for batches, assignments, blockers, checkpoints, coordinator, and release", () => {
    const root = repo();
    try {
      const cases: Array<[string[], unknown]> = [
        [["batch", "show", "--id", "missing"], null],
        [["assignment", "show", "--attempt", "missing"], null],
        [["blocker", "list"], []],
        [["checkpoint", "list", "--presentation", "missing"], []],
        [["coordinator", "status"], null],
        [["release", "status"], {configured: false}],
      ];
      for (const [args, expected] of cases) {
        const result = run(root, ...args);
        expect(result.status, `${args.join(" ")}: ${result.stderr}`).toBe(0);
        expect(JSON.parse(result.stdout)).toEqual(expected);
      }
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("keeps bounded coordinator step and run in read-only plan mode by default", () => {
    const root = repo();
    try {
      for (const args of [["coordinator", "step"], ["coordinator", "run", "--max-ticks", "2"]]) {
        const result = run(root, ...args);
        expect(result.status).toBe(0);
        expect(JSON.parse(result.stdout)).toMatchObject({status: "planned", assignments: []});
      }
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
