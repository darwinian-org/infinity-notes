import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {resolve, join} from "node:path";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {BOOKOPS_CAPABILITIES} from "../cli/capabilities.ts";
import {listActiveBlockers} from "../domain/blockers.ts";
import {listAttempts} from "../stores/epochs.ts";
import {listLocalPresentations} from "../stores/registry.ts";
import {renderDashboard, writeDashboard, type DashboardRuntimeSummary} from "./dashboard.ts";
import {renderExecutionGraph} from "./execution-graph.ts";
import {renderFactoryBlueprint} from "./factory-blueprint.ts";
import {scanFleet} from "./fleet-scan.ts";
import {generateWorkQueue} from "./work-queue.ts";
import {resolveRuntimeContext} from "../cli/runtime-context.ts";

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

function validateProvenance(input: GenerateBookOpsViewsInput): void {
  if (!/^[a-f0-9]{40,64}$/u.test(input.sourceCommit)) throw new Error("BookOps views require a full source commit SHA");
  if (Number.isNaN(Date.parse(input.generatedAt))) throw new Error("BookOps views require an ISO generated-at timestamp");
  if (new Set(input.completedTasks).size !== input.completedTasks.length ||
    input.completedTasks.some((task) => !Number.isInteger(task) || task < 1 || task > 16)) {
    throw new Error("completed I332 task evidence must contain unique task numbers from 1 through 16");
  }
}

export function generateBookOpsViews(input: GenerateBookOpsViewsInput): {dashboardPath: string; executionGraphPath: string; factoryBlueprintPath: string} {
  validateProvenance(input);
  const observedFleetScan = scanFleet({
    repositoryRoot: input.repositoryRoot,
    runtimeRoot: input.runtimeRoot,
    examplesRoot: input.examplesRoot,
    forceRefresh: true,
    persistResult: false,
  });
  // The evidence timestamp is supplied by the provenance manifest so two
  // renders over unchanged authority bytes are byte-identical.
  const fleetScan = {...observedFleetScan, scanned_at: input.generatedAt};
  const workQueue = generateWorkQueue({fleetScan, runtimeRoot: input.runtimeRoot});
  const cohortIds = readCohortIds(input.cohortFile);
  const cohort = new Set(cohortIds);
  const registered = new Set(listLocalPresentations(input.runtimeRoot));
  const runtimeSummary: DashboardRuntimeSummary = {
    registeredPresentations: registered.size,
    blockerRecords: listActiveBlockers(input.runtimeRoot).length,
    unsettledAttempts: listAttempts(input.runtimeRoot).filter((attempt) => attempt.state === "allocated" || attempt.state === "verified").length,
    cohortSize: cohort.size,
    cohortRegistered: cohortIds.filter((id) => registered.has(id)).length,
    cohortMappingBlocked: fleetScan.books.filter((book) => cohort.has(book.book) && book.blockerMilestone === "mapped").length,
  };
  const evidenceSha256 = createHash("sha256").update(JSON.stringify({
    cohort_ids: [...cohortIds].sort(),
    registered_presentations: [...registered].sort(),
    runtime_summary: runtimeSummary,
    fleet: [...fleetScan.books].sort((left, right) => left.book.localeCompare(right.book)).map((book) => ({
      book: book.book,
      milestone: book.milestone,
      blocker_milestone: book.blockerMilestone,
      blocker_errors: book.blockerErrors,
      release_milestone: book.releaseMilestone,
      release_blocker_milestone: book.releaseBlockerMilestone,
      release_blocker_errors: book.releaseBlockerErrors,
      has_notes: book.hasNotes,
      has_manifest: book.hasManifest,
      manifest_schema: book.manifestSchema,
    })),
    capabilities: BOOKOPS_CAPABILITIES,
  })).digest("hex");

  mkdirSync(input.outputDirectory, {recursive: true});
  const dashboardPath = join(input.outputDirectory, "bookops_dashboard.html");
  const executionGraphPath = join(input.outputDirectory, "bookops_operations_execution_graph.html");
  const factoryBlueprintPath = join(input.outputDirectory, "bookops_factory_blueprint.html");
  writeDashboard({
    outputPath: dashboardPath,
    html: renderDashboard({fleetScan, workQueue, generatedAt: input.generatedAt, runtimeSummary,
      sourceCommit: input.sourceCommit, evidenceSha256}),
  });
  writeFileSync(executionGraphPath, renderExecutionGraph({
    capabilities: BOOKOPS_CAPABILITIES,
    generatedAt: input.generatedAt,
    sourceCommit: input.sourceCommit,
    evidenceSha256,
    completedTasks: input.completedTasks,
  }), {encoding: "utf8"});
  writeFileSync(factoryBlueprintPath, renderFactoryBlueprint({
    capabilities: BOOKOPS_CAPABILITIES,
    generatedAt: input.generatedAt,
    sourceCommit: input.sourceCommit,
    evidenceSha256,
    completedTasks: input.completedTasks,
  }), {encoding: "utf8"});
  return {dashboardPath, executionGraphPath, factoryBlueprintPath};
}

function flag(argv: string[], name: string, fallback?: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

export function main(argv: string[] = process.argv.slice(2)): number {
  if (argv.includes("--help")) {
    process.stdout.write("usage: bookops-views <--write|--check> --repository <path> --runtime <path> --examples <path> --output <path> [--cohort <json>] --source-commit <full-sha> --generated-at <iso> [--completed 1,2,3]\n");
    return 0;
  }
  const write = argv.includes("--write");
  const check = argv.includes("--check");
  if (write === check) throw new Error("bookops-views requires exactly one of --write or --check")
  const invocation = resolveRuntimeContext();
  const repositoryRoot = resolve(invocation.repositoryRoot, flag(argv, "--repository", ".")!);
  const runtimeRoot = resolve(repositoryRoot, flag(argv, "--runtime", ".infinity-notes/bookops")!);
  const examplesRoot = resolve(repositoryRoot, flag(argv, "--examples", "examples")!);
  const outputDirectory = resolve(repositoryRoot, flag(argv, "--output", ".ai/tasks")!);
  const sourceCommit = flag(argv, "--source-commit");
  if (!sourceCommit) throw new Error("bookops-views requires --source-commit");
  const actualCommit = execFileSync("git", ["rev-parse", "HEAD"], {cwd: repositoryRoot, encoding: "utf8"}).trim();
  if (actualCommit !== sourceCommit) throw new Error("bookops-views source commit does not match repository HEAD");
  const generatedAt = flag(argv, "--generated-at") ?? process.env.SOURCE_DATE_EPOCH;
  if (!generatedAt) throw new Error("bookops-views requires --generated-at or SOURCE_DATE_EPOCH");
  const normalizedGeneratedAt = /^\d+$/u.test(generatedAt)
    ? new Date(Number(generatedAt) * 1000).toISOString()
    : generatedAt;
  const completedTasks = (flag(argv, "--completed", "1,2,3") ?? "")
    .split(",").filter(Boolean).map((value) => Number(value));
  const cohortArgument = flag(argv, "--cohort");
  const cohortFile = cohortArgument ? resolve(repositoryRoot, cohortArgument) : undefined;
  const renderDirectory = check ? mkdtempSync(join(tmpdir(), "bookops-views-check-")) : outputDirectory;
  try {
    const result = generateBookOpsViews({
      repositoryRoot, runtimeRoot, examplesRoot, outputDirectory: renderDirectory,
      ...(cohortFile ? {cohortFile} : {}), sourceCommit,
      generatedAt: normalizedGeneratedAt, completedTasks,
    });
    if (check) {
      for (const name of ["bookops_dashboard.html", "bookops_operations_execution_graph.html", "bookops_factory_blueprint.html"]) {
        const tracked = join(outputDirectory, name);
        const rendered = join(renderDirectory, name);
        if (!existsSync(tracked) || readFileSync(tracked, "utf8") !== readFileSync(rendered, "utf8")) {
          throw new Error(`generated BookOps view is stale: ${name}`);
        }
      }
    }
    process.stdout.write(`${JSON.stringify({...result, mode: check ? "check" : "write"}, null, 2)}\n`);
  } finally {
    if (check) rmSync(renderDirectory, {recursive: true, force: true});
  }
  return 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  try { process.exitCode = main(); } catch (error) {
    process.stderr.write(`bookops-views: ${(error as Error).message}\n`);
    process.exitCode = 1;
  }
}
