import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve, join} from "node:path";
import {BOOKOPS_CAPABILITIES} from "../cli/capabilities.ts";
import {listBlockers} from "../domain/blockers.ts";
import {listAttempts} from "../stores/epochs.ts";
import {listLocalPresentations} from "../stores/registry.ts";
import {renderDashboard, writeDashboard, type DashboardRuntimeSummary} from "./dashboard.ts";
import {renderExecutionGraph} from "./execution-graph.ts";
import {scanFleet} from "./fleet-scan.ts";
import {generateWorkQueue} from "./work-queue.ts";

export interface GenerateBookOpsViewsInput {
  repositoryRoot: string;
  examplesRoot: string;
  runtimeRoot: string;
  outputDirectory: string;
  cohortFile?: string;
  sourceCommit: string;
  generatedAt: string;
  completedTasks: number[];
}

function readCohortIds(path: string | undefined): string[] {
  if (!path || !existsSync(path)) return [];
  const value = JSON.parse(readFileSync(path, "utf8")) as {books?: Array<{book_id?: unknown; id?: unknown}>};
  return (value.books ?? [])
    .map((book) => typeof book.book_id === "string" ? book.book_id : typeof book.id === "string" ? book.id : null)
    .filter((id): id is string => id !== null);
}

export function generateBookOpsViews(input: GenerateBookOpsViewsInput): {dashboardPath: string; executionGraphPath: string} {
  const fleetScan = scanFleet({
    repositoryRoot: input.repositoryRoot,
    runtimeRoot: input.runtimeRoot,
    examplesRoot: input.examplesRoot,
    forceRefresh: true,
    persistResult: false,
  });
  const workQueue = generateWorkQueue({fleetScan, runtimeRoot: input.runtimeRoot});
  const cohortIds = readCohortIds(input.cohortFile);
  const cohort = new Set(cohortIds);
  const registered = new Set(listLocalPresentations(input.runtimeRoot));
  const runtimeSummary: DashboardRuntimeSummary = {
    registeredPresentations: registered.size,
    blockerRecords: listBlockers(input.runtimeRoot).length,
    unsettledAttempts: listAttempts(input.runtimeRoot).filter((attempt) => attempt.state === "allocated" || attempt.state === "verified").length,
    cohortSize: cohort.size,
    cohortRegistered: cohortIds.filter((id) => registered.has(id)).length,
    cohortMappingBlocked: fleetScan.books.filter((book) => cohort.has(book.book) && book.blockerMilestone === "mapped").length,
  };

  mkdirSync(input.outputDirectory, {recursive: true});
  const dashboardPath = join(input.outputDirectory, "bookops_dashboard.html");
  const executionGraphPath = join(input.outputDirectory, "bookops_operations_execution_graph.html");
  writeDashboard({
    outputPath: dashboardPath,
    html: renderDashboard({fleetScan, workQueue, generatedAt: input.generatedAt, runtimeSummary}),
  });
  writeFileSync(executionGraphPath, renderExecutionGraph({
    capabilities: BOOKOPS_CAPABILITIES,
    generatedAt: input.generatedAt,
    sourceCommit: input.sourceCommit,
    completedTasks: input.completedTasks,
  }), {encoding: "utf8"});
  return {dashboardPath, executionGraphPath};
}

function flag(argv: string[], name: string, fallback?: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

export function main(argv: string[] = process.argv.slice(2)): number {
  if (argv.includes("--help")) {
    process.stdout.write("usage: bookops-views --repository <path> --runtime <path> --examples <path> --output <path> [--cohort <json>] --source-commit <sha> [--completed 1,2,3]\n");
    return 0;
  }
  const repositoryRoot = resolve(flag(argv, "--repository", process.cwd())!);
  const runtimeRoot = resolve(flag(argv, "--runtime", join(repositoryRoot, ".infinity-notes", "bookops"))!);
  const examplesRoot = resolve(flag(argv, "--examples", join(repositoryRoot, "examples"))!);
  const outputDirectory = resolve(flag(argv, "--output", join(repositoryRoot, ".ai", "tasks"))!);
  const sourceCommit = flag(argv, "--source-commit");
  if (!sourceCommit) throw new Error("bookops-views requires --source-commit");
  const completedTasks = (flag(argv, "--completed", "1,2,3") ?? "")
    .split(",").filter(Boolean).map((value) => Number(value));
  const cohortFile = flag(argv, "--cohort");
  const result = generateBookOpsViews({
    repositoryRoot, runtimeRoot, examplesRoot, outputDirectory,
    ...(cohortFile ? {cohortFile} : {}), sourceCommit,
    generatedAt: new Date().toISOString(), completedTasks,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  try { process.exitCode = main(); } catch (error) {
    process.stderr.write(`bookops-views: ${(error as Error).message}\n`);
    process.exitCode = 1;
  }
}
