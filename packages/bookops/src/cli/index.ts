// Read-only BookOps CLI shell. Mutating verbs are plan-only by default and
// require an explicit --apply; they additionally refuse to run before the
// private runtime boundary is verified.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  assertPrivateRuntimeBoundary,
  resolveBookOpsRoot,
  type GitInspector,
} from "../filesystem/paths.ts";
import { proposeMigration, proposalSha256, assertSeedCoversProposal } from "../migrations/propose.ts";
import { applyMigration } from "../migrations/apply.ts";
import { adoptBaseline } from "../migrations/adopt.ts";
import { deriveMilestoneRunner } from "../evidence/scanner.ts";

const VERSION = "0.1.0";

function gitInspectorFor(repositoryRoot: string): GitInspector {
  const git = (...args: string[]) =>
    spawnSync("git", ["-C", repositoryRoot, ...args], { encoding: "utf8" });
  return {
    ignoreSource(path: string) {
      const result = git("check-ignore", "-v", "--no-index", path);
      if (result.status !== 0 || !result.stdout.trim()) return null;
      const [source, line] = result.stdout.trim().split(":");
      return `${source}:${line ?? "?"}`;
    },
    isTracked(path: string) {
      return git("ls-files", "--error-unmatch", path).status === 0;
    },
    isStaged(path: string) {
      const result = git("diff", "--cached", "--name-only", "--", path);
      return result.status === 0 && result.stdout.trim().length > 0;
    },
  };
}

function implementationFingerprint(): string {
  try {
    const selfPath = new URL(import.meta.url).pathname;
    return createHash("sha256").update(readFileSync(selfPath)).digest("hex");
  } catch {
    return "unknown";
  }
}

function findRepositoryRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(joinDir(current, ".git"))) return current;
    const parent = resolve(current, "..");
    if (parent === current) {
      throw new Error(`bookops: no repository root above ${start}`);
    }
    current = parent;
  }
}

function joinDir(directory: string, name: string): string {
  return `${directory}/${name}`;
}

function usage(): string {
  return [
    "usage: bookops <command> [options]",
    "",
    "read-only commands:",
    "  doctor                          report runtime-root readiness without writing",
    "  status [--json]                 report runtime state without writing",
    "  version                         print the CLI version",
    "",
    "migration commands:",
    "  migrate propose [--examples <dir>] [--catalog <ids-file>] [--out <path>]",
    "  migrate apply --proposal <path> --seed <path> [--apply]",
    "  migrate adopt --presentation <id> --workspace <dir> --apply",
    "  blockers reconcile [--presentation <id>] [--dry-run|--apply]",
    "  scan <workspaceDir> [--presentation <id>]",
    "",
    "mutating commands are plan-only by default and require --apply after",
    "the private runtime boundary is verified.",
  ].join("\n");
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case "version": {
        process.stdout.write(`${VERSION}\n`);
        return 0;
      }
      case "doctor": {
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({ repositoryRoot });
        const boundary = (() => {
          try {
            assertPrivateRuntimeBoundary({
              repositoryRoot,
              runtimeRoot,
              gitInspector: gitInspectorFor(repositoryRoot),
            });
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
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({ repositoryRoot });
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
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
        const {scanPresentation} = await import("../evidence/scanner.ts");
        const presentationId = rest[rest.indexOf("--presentation") + 1] ?? workspace.split("/").pop() ?? "unknown";
        const result = scanPresentation({
          repositoryRoot, presentationId: String(presentationId),
          workspaceRoot: resolve(workspace), runner: deriveMilestoneRunner(repositoryRoot),
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return 0;
      }
      case "fleet": {
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
        const {scanFleet} = await import("../views/fleet-scan.ts");
        const forceRefresh = rest.includes("--refresh");
        const result = scanFleet({repositoryRoot, runtimeRoot, forceRefresh});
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
      case "blockers": {
        const [subcommand] = rest;
        const dryRun = rest.includes("--dry-run");
        const apply = rest.includes("--apply");
        if (subcommand !== "reconcile" || dryRun === apply) {
          process.stderr.write(
            "usage: bookops blockers reconcile [--presentation <id>] [--dry-run|--apply]\n",
          );
          return 2;
        }
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
        const presentationIndex = rest.indexOf("--presentation");
        const presentationId = presentationIndex === -1
          ? undefined
          : rest[presentationIndex + 1];
        if (presentationIndex !== -1 && !presentationId) {
          process.stderr.write(
            "usage: bookops blockers reconcile [--presentation <id>] [--dry-run|--apply]\n",
          );
          return 2;
        }
        const {proposeAdoptionBlockerResolutions} = await import("../domain/blockers.ts");
        const proposals = proposeAdoptionBlockerResolutions(runtimeRoot, presentationId);
        if (dryRun) {
          process.stdout.write(`${JSON.stringify({mode: "dry-run", proposals}, null, 2)}\n`);
          return 0;
        }
        assertPrivateRuntimeBoundary({
          repositoryRoot,
          runtimeRoot,
          gitInspector: gitInspectorFor(repositoryRoot),
        });
        const {
          listActiveBlockers,
          resolveAdoptionBlockerFromObservation,
        } = await import("../domain/blockers.ts");
        const blockers = new Map(
          listActiveBlockers(runtimeRoot, presentationId)
            .map((blocker) => [blocker.blocker_id, blocker]),
        );
        const results = proposals.map((proposal) => ({
          blocker_id: proposal.blocker_id,
          status: resolveAdoptionBlockerFromObservation({
            runtimeRoot,
            blocker: blockers.get(proposal.blocker_id)!,
            observationId: proposal.observation_id,
            observationSha256: proposal.observation_sha256,
            provenMilestone: proposal.proven_milestone,
            recordedAt: new Date().toISOString(),
          }),
        }));
        process.stdout.write(`${JSON.stringify({mode: "apply", results}, null, 2)}\n`);
        return 0;
      }
      case "work": {
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
        const {readCachedFleetScan} = await import("../views/fleet-scan.ts");
        const {generateWorkQueue} = await import("../views/work-queue.ts");
        const fleet = readCachedFleetScan(runtimeRoot);
        if (fleet === null) {
          process.stderr.write("No cached fleet scan. Run: pnpm bookops fleet scan --refresh\n");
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
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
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
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({repositoryRoot});
        const flag = (name: string): string | undefined => {
          const index = migrateRest.indexOf(name);
          return index === -1 ? undefined : migrateRest[index + 1];
        };
        if (subcommand === "propose") {
          const examplesRoot = flag("--examples") ?? resolve(repositoryRoot, "examples");
          const catalogIds = (flag("--catalog") ? readFileSync(flag("--catalog")!, "utf8").split("\n").filter(Boolean) : []);
          const proposal = proposeMigration({
            repositoryRoot, examplesRoot, catalogIds,
            generatedAt: new Date().toISOString(),
          });
          const out = flag("--out");
          if (out) writeFileSync(out, `${JSON.stringify(proposal, null, 2)}\n`);
          process.stdout.write(`${JSON.stringify({
            proposal_sha256: proposalSha256(proposal),
            presentations: proposal.presentations.length,
            dispositions: proposal.presentations.reduce<Record<string, number>>((counts, presentation) => {
              counts[presentation.disposition_proposed] = (counts[presentation.disposition_proposed] ?? 0) + 1;
              return counts;
            }, {}),
            written_to: out ?? null,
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
          const proposal = JSON.parse(readFileSync(proposalPath, "utf8"));
          const seed = JSON.parse(readFileSync(seedPath, "utf8"));
          assertSeedCoversProposal(proposal, seed);
          const {repositoryFingerprint} = await import("../migrations/propose.ts");
          const instanceId = flag("--coordinator") ?? "coord-cli";
          // CLI apply requires an owning coordinator: acquire it now.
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
          const report = applyMigration({
            runtimeRoot, proposal, seed,
            currentRepositoryFingerprint: repositoryFingerprint(repositoryRoot),
            coordinatorInstanceId: instanceId,
            apply: migrateRest.includes("--apply"),
          });
          const {releaseCoordinatorOwnership} = await import("../coordinator/ownership.ts");
          releaseCoordinatorOwnership(runtimeRoot, {coordinatorInstanceId: instanceId});
          process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
          return 0;
        }
        if (subcommand === "adopt") {
          const presentationId = flag("--presentation");
          const workspaceRoot = flag("--workspace");
          if (!presentationId || !workspaceRoot || !migrateRest.includes("--apply")) {
            process.stderr.write("usage: bookops migrate adopt --presentation <id> --workspace <dir> --apply\n");
            return 2;
          }
          const report = adoptBaseline({
            runtimeRoot, repositoryRoot,
            presentationId, workspaceRoot: resolve(workspaceRoot),
            coordinatorInstanceId: flag("--coordinator") ?? "coord-cli",
            batchId: flag("--batch") ?? "migration-baseline",
            inspector: (await import("../integrations/process-inspector.ts")).osProcessInspector(),
            runner: deriveMilestoneRunner(repositoryRoot),
            now: () => new Date(),
            release: migrateRest.includes("--release"),
          });
          process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
          return report.status === "adopted" ? 0 : 1;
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
