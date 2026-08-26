import {existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync, spawnSync} from "node:child_process";
import {describe, expect, it} from "vitest";

describe("generated BookOps views", () => {
  it("retires the prose-only Python graph pipeline in favor of the evidence generator", () => {
    const repositoryRoot = join(packageRoot(), "..", "..");
    for (const name of ["bookops_graph_extract.py", "bookops_execution_graph_build.py"]) {
      const source = readFileSync(join(repositoryRoot, ".ai", "tasks", name), "utf8");
      expect(source).toContain("bookops:views");
      expect(source).not.toContain("/tmp/bookops_graph_data.json");
    }
    const legacyPlan = readFileSync(join(repositoryRoot, ".ai", "tasks", "bookops_operations_task_plan.md"), "utf8");
    expect(legacyPlan).toContain("Historical snapshot");
    expect(legacyPlan).not.toContain("source of truth for the execution graph board");
  });

  it("writes both views from fresh read-only evidence without caching into runtime", async () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-views-"));
    try {
      const repositoryRoot = join(root, "repo");
      const examplesRoot = join(repositoryRoot, "examples");
      const runtimeRoot = join(repositoryRoot, ".infinity-notes", "bookops");
      const outputDirectory = join(repositoryRoot, ".ai", "tasks");
      const cohortFile = join(root, "cohort.json");
      mkdirSync(examplesRoot, {recursive: true});
      writeFileSync(cohortFile, JSON.stringify({books: [{book_id: "book-a"}]}));

      const {generateBookOpsViews} = await import("../src/views/generate.ts");
      const result = generateBookOpsViews({repositoryRoot, examplesRoot, runtimeRoot,
        outputDirectory, cohortFile, sourceCommit: "7".repeat(40),
        generatedAt: "2026-08-23T12:00:00.000Z", completedTasks: [1, 2, 3]});

      expect(result.dashboardPath).toBe(join(outputDirectory, "bookops_dashboard.html"));
      expect(result.executionGraphPath).toBe(join(outputDirectory, "bookops_operations_execution_graph.html"));
      expect(result.factoryBlueprintPath).toBe(join(outputDirectory, "bookops_factory_blueprint.html"));
      expect(readFileSync(result.dashboardPath, "utf8")).toContain("BookOps Control Room");
      expect(readFileSync(result.executionGraphPath, "utf8")).toContain("Execution Atlas");
      expect(readFileSync(result.factoryBlueprintPath, "utf8")).toContain("Factory Blueprint");
      expect(readFileSync(result.dashboardPath, "utf8")).toContain("7".repeat(40));
      expect(existsSync(join(runtimeRoot, "views", "fleet-status.json"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("rejects unbound provenance and renders byte-identically from the same evidence", async () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-views-determinism-"));
    try {
      const repositoryRoot = join(root, "repo");
      const examplesRoot = join(repositoryRoot, "examples");
      const runtimeRoot = join(repositoryRoot, ".infinity-notes", "bookops");
      mkdirSync(examplesRoot, {recursive: true});
      const {generateBookOpsViews} = await import("../src/views/generate.ts");
      const common = {repositoryRoot, examplesRoot, runtimeRoot, sourceCommit: "a".repeat(40),
        generatedAt: "2026-08-23T12:00:00.000Z", completedTasks: [1, 2, 3]};
      expect(() => generateBookOpsViews({...common, sourceCommit: "short", outputDirectory: join(root, "bad")}))
        .toThrow(/full source commit/i);
      const one = generateBookOpsViews({...common, outputDirectory: join(root, "one")});
      const two = generateBookOpsViews({...common, outputDirectory: join(root, "two")});
      for (const key of ["dashboardPath", "executionGraphPath", "factoryBlueprintPath"] as const) {
        expect(readFileSync(one[key], "utf8")).toBe(readFileSync(two[key], "utf8"));
      }
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("writes default root-script views at the Git root rather than inside packages/bookops", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-view-root-script-"));
    try {
      execFileSync("git", ["-C", root, "init", "-q"]);
      mkdirSync(join(root, "packages", "bookops"), {recursive: true});
      mkdirSync(join(root, "examples"), {recursive: true});
      writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
      writeFileSync(join(root, "examples", ".keep"), "\n");
      execFileSync("git", ["-C", root, "add", "."]);
      execFileSync("git", ["-C", root, "-c", "user.email=t@t", "-c", "user.name=t",
        "commit", "-qm", "init"]);
      const sha = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {encoding: "utf8"}).trim();
      const builtGenerator = join(packageRoot(), "dist", "generate.js");
      const result = spawnSync(process.execPath, [builtGenerator, "--write", "--source-commit", sha,
        "--generated-at", "2026-08-24T00:00:00.000Z"], {
        cwd: join(root, "packages", "bookops"), encoding: "utf8",
      });
      expect(result.status, result.stderr).toBe(0);
      expect(existsSync(join(root, ".ai", "tasks", "bookops_dashboard.html"))).toBe(true);
      expect(existsSync(join(root, "packages", "bookops", ".ai"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});

function packageRoot(): string {
  return join(import.meta.dirname, "..");
}
