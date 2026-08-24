import {existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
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
        outputDirectory, cohortFile, sourceCommit: "7029b13",
        generatedAt: "2026-08-23T12:00:00.000Z", completedTasks: [1, 2, 3]});

      expect(result.dashboardPath).toBe(join(outputDirectory, "bookops_dashboard.html"));
      expect(result.executionGraphPath).toBe(join(outputDirectory, "bookops_operations_execution_graph.html"));
      expect(readFileSync(result.dashboardPath, "utf8")).toContain("BookOps Control Room");
      expect(readFileSync(result.executionGraphPath, "utf8")).toContain("Execution Atlas");
      expect(existsSync(join(runtimeRoot, "views", "fleet-status.json"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

function packageRoot(): string {
  return join(import.meta.dirname, "..");
}
