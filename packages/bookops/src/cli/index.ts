// Read-only BookOps CLI shell. Mutating verbs are plan-only by default and
// require an explicit --apply; they additionally refuse to run before the
// private runtime boundary is verified.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {assertMutationRuntime, resolveRuntimeContext} from "./runtime-context.ts";
import { proposeMigration, proposalSha256, assertSeedCoversProposal } from "../migrations/propose.ts";
import { applyMigration } from "../migrations/apply.ts";
import { adoptBaseline } from "../migrations/adopt.ts";
import { deriveMilestoneRunner } from "../evidence/scanner.ts";
import {BOOKOPS_CAPABILITIES} from "./capabilities.ts";
import {dispatchComposedCommand} from "./commands/operator.ts";
import {topLevelUsage} from "./commands/help.ts";
import {resolveRepositoryPath} from "./operator-paths.ts";

const VERSION = "0.1.0";

function implementationFingerprint(): string {
  try {
    const selfPath = new URL(import.meta.url).pathname;
    return createHash("sha256").update(readFileSync(selfPath)).digest("hex");
  } catch {
    return "unknown";
  }
}

function usage(): string {
  return topLevelUsage();
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === "--help" || command === "help") {
      process.stdout.write(`${usage()}\n`);
      return 0;
    }
    if (rest.includes("--help") && ["scan", "fleet", "work", "dashboard", "capabilities"].includes(command ?? "")) {
      const help: Record<string, string> = {
        scan: "usage: bookops scan <workspace> [--presentation <id>]",
        fleet: "usage: bookops fleet [--examples <path>] [--refresh] [--summary]",
        work: "usage: bookops work [--summary]",
        dashboard: "usage: bookops dashboard",
        capabilities: "usage: bookops capabilities [--json]",
      };
      process.stdout.write(`${help[command!]!}\n`);
      return 0;
    }
    if (command === "capabilities") {
      process.stdout.write(`${JSON.stringify(BOOKOPS_CAPABILITIES, null, 2)}\n`);
      return 0;
    }
    const context = resolveRuntimeContext();
    const composed = await dispatchComposedCommand(argv, {...context, now: () => new Date()});
    if (composed !== null) return composed;
    switch (command) {
      case "version": {
        process.stdout.write(`${VERSION}\n`);
        return 0;
      }
      case "doctor": {
        const context = resolveRuntimeContext();
        const {repositoryRoot, runtimeRoot} = context;
        const boundary = (() => {
          try {
            assertMutationRuntime(context);
            return { ready: true, reason: null as string | null };
          } catch (error) {
            return { ready: false, reason: (error as Error).message };
          }
        })();
        const report = {
          command: "doctor",
          repository_root: repositoryRoot,
          runtime_root: runtimeRoot,
          runtime_root_exists: existsSync(runtimeRoot),
          ready_to_initialize: boundary.ready,
          blocking_reason: boundary.reason,
          implementation_fingerprint: implementationFingerprint(),
        };
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        return 0;
      }
      case "status": {
        const json = rest.includes("--json");
        const {runtimeRoot} = resolveRuntimeContext();
        const exists = existsSync(runtimeRoot);
        const report = {
          command: "status",
          mode: "read-only",
          runtime_root: runtimeRoot,
          initialized: exists,
          implementation_fingerprint: implementationFingerprint(),
        };
        if (json) {
          process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        } else {
          process.stdout.write(
            `bookops ${VERSION}: runtime ${exists ? "initialized" : "not initialized"} at ${runtimeRoot}\n`,
          );
        }
        return 0;
      }
      case "scan": {
        const workspace = rest.find((argument) => !argument.startsWith("--"));
        if (!workspace) {
          process.stderr.write("usage: bookops scan <workspaceDir>\n");
          return 2;
        }
        const {repositoryRoot} = resolveRuntimeContext();
        const {scanPresentation} = await import("../evidence/scanner.ts");
        const presentationId = rest[rest.indexOf("--presentation") + 1] ?? workspace.split("/").pop() ?? "unknown";
        const result = scanPresentation({
          repositoryRoot, presentationId: String(presentationId),
          workspaceRoot: resolveRepositoryPath({repositoryRoot}, workspace), runner: deriveMilestoneRunner(repositoryRoot),
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return 0;
      }
      case "fleet": {
        const {repositoryRoot, runtimeRoot} = resolveRuntimeContext();
        const {scanFleet} = await import("../views/fleet-scan.ts");
        const forceRefresh = rest.includes("--refresh");
        const examplesIndex = rest.indexOf("--examples");
        const examplesRoot = examplesIndex >= 0 && rest[examplesIndex + 1]
          ? resolveRepositoryPath({repositoryRoot}, rest[examplesIndex + 1]!)
          : undefined;
        const result = scanFleet({repositoryRoot, runtimeRoot, forceRefresh, ...(examplesRoot ? {examplesRoot} : {})});
        if (rest.includes("--json") || rest.includes("--summary") === false) {
          // Full JSON is the default; --summary gives a compact overview
        }
        if (rest.includes("--summary")) {
          process.stdout.write(`${JSON.stringify({
            total: result.total_books,
            milestones: result.milestone_counts,
            duration_ms: result.scan_duration_ms,
            scanned_at: result.scanned_at,
          }, null, 2)}\n`);
        } else {
          process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        }
        return 0;
      }
      case "work": {
        const {repositoryRoot, runtimeRoot} = resolveRuntimeContext();
        const {readCachedFleetScan} = await import("../views/fleet-scan.ts");
        const {generateWorkQueue} = await import("../views/work-queue.ts");
        const fleet = readCachedFleetScan(runtimeRoot);
        if (fleet === null) {
          process.stderr.write("No cached fleet scan. Run: pnpm bookops fleet --refresh\n");
          return 1;
        }
        const queue = generateWorkQueue({fleetScan: fleet, runtimeRoot});
        if (rest.includes("--summary")) {
          process.stdout.write(`${JSON.stringify({
            total: queue.total_items,
            by_type: queue.by_type,
            by_priority: queue.by_priority,
          }, null, 2)}\n`);
        } else {
          process.stdout.write(`${JSON.stringify(queue, null, 2)}\n`);
        }
        return 0;
      }
      case "dashboard": {
        const {repositoryRoot, runtimeRoot} = resolveRuntimeContext();
        const {readCachedFleetScan, scanFleet} = await import("../views/fleet-scan.ts");
        const {generateWorkQueue} = await import("../views/work-queue.ts");
        const {renderDashboard, writeDashboard} = await import("../views/dashboard.ts");

        // Use cached scan, or run one if missing
        let fleet = readCachedFleetScan(runtimeRoot);
        if (fleet === null) {
          fleet = scanFleet({repositoryRoot, runtimeRoot});
        }
        const queue = generateWorkQueue({fleetScan: fleet, runtimeRoot});
        const html = renderDashboard({fleetScan: fleet, workQueue: queue});
        const outputPath = resolve(repositoryRoot, ".ai", "tasks", "bookops_dashboard.html");
        writeDashboard({html, outputPath});
        process.stdout.write(`Dashboard written to ${outputPath}\n`);
        process.stdout.write(`  ${fleet.total_books} books · ${queue.total_items} work items\n`);
        return 0;
      }
      case "migrate": {
        const [subcommand, ...migrateRest] = rest;
        const context = resolveRuntimeContext();
        const {repositoryRoot, runtimeRoot} = context;
        const flag = (name: string): string | undefined => {
          const index = migrateRest.indexOf(name);
          return index === -1 ? undefined : migrateRest[index + 1];
        };
        if (subcommand === "seed") {
          const proposalPath = flag("--proposal"), cohortPath = flag("--cohort"), out = flag("--out");
          const reviewedBy = flag("--reviewed-by"), reviewedAt = flag("--reviewed-at");
          if (!proposalPath || !cohortPath || !out || !reviewedBy || !reviewedAt) {
            process.stderr.write("usage: bookops migrate seed --proposal <path> --cohort <json> --reviewed-by <evidence> --reviewed-at <iso> --out <new-seed.json>\n");
            return 2;
          }
          const resolvedProposalPath = resolveRepositoryPath(context, proposalPath);
          const resolvedCohortPath = resolveRepositoryPath(context, cohortPath);
          const resolvedOut = resolveRepositoryPath(context, out);
          const proposal = JSON.parse(readFileSync(resolvedProposalPath, "utf8"));
          const cohort = JSON.parse(readFileSync(resolvedCohortPath, "utf8")) as {books?: Array<{book_id?: unknown; id?: unknown}>};
          const cohortIds = (cohort.books ?? []).map((book) => typeof book.book_id === "string" ? book.book_id : typeof book.id === "string" ? book.id : null)
            .filter((id): id is string => id !== null);
          const {buildSuccessorSeed} = await import("../migrations/seed.ts");
          const seed = buildSuccessorSeed({proposal, runtimeRoot, cohortIds, reviewedBy, reviewedAt});
          writeFileSync(resolvedOut, `${JSON.stringify(seed, null, 2)}\n`, {flag: "wx", mode: 0o600});
          process.stdout.write(`${JSON.stringify({entries: seed.entries.length,
            decisions: seed.entries.reduce<Record<string, number>>((counts, entry) => {
              counts[entry.decision] = (counts[entry.decision] ?? 0) + 1;
              return counts;
            }, {}), written_to: resolvedOut}, null, 2)}\n`);
          return 0;
        }
        if (subcommand === "propose") {
          const examplesRoot = resolveRepositoryPath(context, flag("--examples") ?? "examples");
          const catalogPath = flag("--catalog");
          const catalogIds = catalogPath
            ? readFileSync(resolveRepositoryPath(context, catalogPath), "utf8").split("\n").filter(Boolean) : [];
          const proposal = proposeMigration({
            repositoryRoot, examplesRoot, catalogIds,
            generatedAt: new Date().toISOString(),
          });
          const out = flag("--out");
          const resolvedOut = out ? resolveRepositoryPath(context, out) : null;
          if (resolvedOut) writeFileSync(resolvedOut, `${JSON.stringify(proposal, null, 2)}\n`);
          process.stdout.write(`${JSON.stringify({
            proposal_sha256: proposalSha256(proposal),
            presentations: proposal.presentations.length,
            dispositions: proposal.presentations.reduce<Record<string, number>>((counts, presentation) => {
              counts[presentation.disposition_proposed] = (counts[presentation.disposition_proposed] ?? 0) + 1;
              return counts;
            }, {}),
            written_to: resolvedOut,
          }, null, 2)}\n`);
          return 0;
        }
        if (subcommand === "apply") {
          const proposalPath = flag("--proposal");
          const seedPath = flag("--seed");
          if (!proposalPath || !seedPath) {
            process.stderr.write("usage: bookops migrate apply --proposal <path> --seed <path> [--apply]\n");
            return 2;
          }
          const proposal = JSON.parse(readFileSync(resolveRepositoryPath(context, proposalPath), "utf8"));
          const seed = JSON.parse(readFileSync(resolveRepositoryPath(context, seedPath), "utf8"));
          assertSeedCoversProposal(proposal, seed);
          const {repositoryFingerprint} = await import("../migrations/propose.ts");
          const instanceId = flag("--coordinator") ?? "coord-cli";
          const apply = migrateRest.includes("--apply");
          if (!apply) {
            const report = applyMigration({
              runtimeRoot, proposal, seed,
              currentRepositoryFingerprint: repositoryFingerprint(repositoryRoot),
              coordinatorInstanceId: instanceId,
              apply: false,
            });
            process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
            return 0;
          }
          assertMutationRuntime(context);
          // CLI apply requires an owning coordinator, acquired only after the
          // private runtime boundary and explicit apply intent are proven.
          const {acquireCoordinatorOwnership} = await import("../coordinator/ownership.ts");
          const inspector = (await import("../integrations/process-inspector.ts")).osProcessInspector();
          acquireCoordinatorOwnership({
            runtimeRoot,
            ownership: {
              host: inspector.host(),
              coordinator_instance_id: instanceId,
              pid: process.pid,
              process_started_at: new Date().toISOString(),
              herdr_session_id: null,
              heartbeat_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 60_000).toISOString(),
              implementation_version: `bookops ${VERSION}`,
            },
            inspector,
          });
          const {releaseCoordinatorOwnership} = await import("../coordinator/ownership.ts");
          try {
            const report = applyMigration({
              runtimeRoot, proposal, seed,
              currentRepositoryFingerprint: repositoryFingerprint(repositoryRoot),
              coordinatorInstanceId: instanceId,
              apply: true,
            });
            process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
            return 0;
          } finally {
            releaseCoordinatorOwnership(runtimeRoot, {coordinatorInstanceId: instanceId});
          }
        }
        if (subcommand === "adopt") {
          const presentationId = flag("--presentation");
          const workspaceRoot = flag("--workspace");
          if (!presentationId || !workspaceRoot || !migrateRest.includes("--apply")) {
            process.stderr.write("usage: bookops migrate adopt --presentation <id> --workspace <dir> --apply\n");
            return 2;
          }
          assertMutationRuntime(context);
          const coordinatorInstanceId = flag("--coordinator") ?? "coord-cli";
          const canonicalRepositoryRoot = resolveRepositoryPath(context, flag("--canonical-repository") ?? ".");
          const inspector = (await import("../integrations/process-inspector.ts")).osProcessInspector();
          const {acquireCoordinatorOwnership, releaseCoordinatorOwnership} = await import("../coordinator/ownership.ts");
          acquireCoordinatorOwnership({
            runtimeRoot,
            ownership: {
              host: inspector.host(),
              coordinator_instance_id: coordinatorInstanceId,
              pid: process.pid,
              process_started_at: new Date().toISOString(),
              herdr_session_id: null,
              heartbeat_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 60_000).toISOString(),
              implementation_version: `bookops ${VERSION}`,
            },
            inspector,
          });
          try {
            const resolvedWorkspaceRoot = resolve(canonicalRepositoryRoot, workspaceRoot);
            const workspaceRelativeRoot = resolvedWorkspaceRoot.startsWith(`${canonicalRepositoryRoot}/`)
              ? resolvedWorkspaceRoot.slice(canonicalRepositoryRoot.length + 1) : workspaceRoot;
            const report = adoptBaseline({
              runtimeRoot, repositoryRoot,
              presentationId, workspaceRoot: resolvedWorkspaceRoot,
              workspaceRelativeRoot,
              coordinatorInstanceId,
              batchId: flag("--batch") ?? "migration-baseline",
              inspector,
              runner: deriveMilestoneRunner(repositoryRoot),
              now: () => new Date(),
            });
            process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
            return report.status === "adopted" ? 0 : 1;
          } finally {
            releaseCoordinatorOwnership(runtimeRoot, {coordinatorInstanceId});
          }
        }
        process.stderr.write("usage: bookops migrate <propose|apply|adopt> [options]\n");
        return 2;
      }
      default: {
        process.stderr.write(`bookops: unknown or missing command\n${usage()}\n`);
        return 2;
      }
    }
  } catch (error) {
    process.stderr.write(`bookops: ${(error as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  void main().then((code) => {
    process.exitCode = code;
  });
}
