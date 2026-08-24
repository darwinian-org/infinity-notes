import {existsSync, readFileSync, readdirSync} from "node:fs";
import {resolve} from "node:path";
import {BOOKOPS_CAPABILITIES} from "../capabilities.ts";
import {assertMutationRuntime} from "../runtime-context.ts";
import type {BookOpsCommand, CommandContext} from "./contracts.ts";
import {FAMILY_USAGE} from "./help.ts";
import {listAttempts, showAttempt} from "../../stores/epochs.ts";
import {listBlockers} from "../../domain/blockers.ts";
import {showBatch} from "../../stores/batches.ts";
import {showCoordinatorOwnership} from "../../coordinator/ownership.ts";
import {applyHistoryRepair, planHistoryRepair} from "../../migrations/repair-history.ts";
import {runtimeChild} from "../../filesystem/paths.ts";
import {runCoordinator} from "../../coordinator/run.ts";
import {restoreCheckpoint} from "../../checkpoints/restore.ts";
import {reconcilePublication} from "../../integrations/release/client.ts";
import {createReviewPacket} from "../../reviews/packets.ts";
import {verifyReviewDecision} from "../../reviews/records.ts";
import {scaffoldAuthoring} from "../../authoring/scaffold.ts";

function option(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

function json(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function capability(command: string) {
  return BOOKOPS_CAPABILITIES.find((entry) => entry.command === command) ?? null;
}

function help(family: string): number {
  process.stdout.write(`usage: ${FAMILY_USAGE[family]}\n`);
  return 0;
}

function checkpoints(runtimeRoot: string, presentationId: string): string[] {
  const directory = runtimeChild(runtimeRoot, "checkpoints", presentationId);
  if (!existsSync(directory)) return [];
  return readdirSync(directory, {withFileTypes: true}).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

const runtimeCommand: BookOpsCommand = {
  family: "runtime", usage: FAMILY_USAGE.runtime!, capability: capability("bookops runtime audit"),
  async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("runtime");
    const [subcommand] = argv;
    if (subcommand === "doctor") return Number.NaN;
    if (subcommand === "audit") {
      const attempts = listAttempts(context.runtimeRoot);
      json({mode: "read-only", runtime_root: context.runtimeRoot,
        initialized: existsSync(context.runtimeRoot),
        unsettled_attempts: attempts.filter((attempt) => attempt.state === "allocated" || attempt.state === "verified").length,
        blocker_records: listBlockers(context.runtimeRoot).length});
      return 0;
    }
    if (subcommand === "repair") {
      const plan = planHistoryRepair(context.runtimeRoot, context.now().toISOString());
      if (!argv.includes("--apply")) { json(plan); return 0; }
      assertMutationRuntime(context);
      json(applyHistoryRepair(context.runtimeRoot, plan, context.now().toISOString()));
      return 0;
    }
    if (subcommand === "reconcile") { json({mode: "read-only", status: "no journal adapter selected"}); return 0; }
    return help("runtime") || 2;
  },
};

const migrateSupplement: BookOpsCommand = {
  family: "migrate", usage: FAMILY_USAGE.migrate!, capability: capability("bookops migrate repair-history"),
  async run(argv, context) {
    if (argv.includes("--help")) return help("migrate");
    if (argv[0] !== "repair-history") return Number.NaN;
    const plan = planHistoryRepair(context.runtimeRoot, context.now().toISOString());
    if (!argv.includes("--apply")) { json(plan); return 0; }
    assertMutationRuntime(context);
    json(applyHistoryRepair(context.runtimeRoot, plan, context.now().toISOString()));
    return 0;
  },
};

const statusCommands: BookOpsCommand[] = [
  {family: "batch", usage: FAMILY_USAGE.batch!, capability: capability("bookops batch create|show|close"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("batch");
    if (argv[0] === "show") { json(showBatch(context.runtimeRoot, option(argv, "--id") ?? "")); return 0; }
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "assignment", usage: FAMILY_USAGE.assignment!, capability: capability("bookops assignment show|settle"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("assignment");
    if (argv[0] === "show") { json(showAttempt(context.runtimeRoot, option(argv, "--attempt") ?? "")); return 0; }
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "blocker", usage: FAMILY_USAGE.blocker!, capability: capability("bookops blocker list|resolve"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("blocker");
    if (argv[0] === "list") { json(listBlockers(context.runtimeRoot, option(argv, "--presentation"))); return 0; }
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "checkpoint", usage: FAMILY_USAGE.checkpoint!, capability: capability("bookops checkpoint list|restore"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("checkpoint");
    if (argv[0] === "list") { json(checkpoints(context.runtimeRoot, option(argv, "--presentation") ?? "")); return 0; }
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "coordinator", usage: FAMILY_USAGE.coordinator!, capability: capability("bookops coordinator run|step|status"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("coordinator");
    if (argv[0] === "status") { json(showCoordinatorOwnership(context.runtimeRoot)); return 0; }
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "review", usage: FAMILY_USAGE.review!, capability: capability("bookops review packet|record|verify"), async run(argv) {
    if (argv.includes("--help") || argv.length === 0) return help("review");
    const bookRoot = option(argv, "--book");
    if (!bookRoot) throw new Error("review command requires --book");
    if (argv[0] === "packet") {
      const artifacts = (option(argv, "--artifacts") ?? "").split(",").filter(Boolean);
      json(createReviewPacket({bookRoot, presentationId: option(argv, "--presentation") ?? resolve(bookRoot).split("/").pop()!,
        reviewType: option(argv, "--type") ?? "editorial", artifactPaths: artifacts,
        leadIdentity: option(argv, "--lead") ?? null, generatedAt: new Date().toISOString()}));
      return 0;
    }
    if (argv[0] === "verify" || argv[0] === "record") {
      const packetPath = option(argv, "--packet"), decisionPath = option(argv, "--decision");
      if (!packetPath || !decisionPath) throw new Error("review verify requires --packet and --decision");
      const packet = JSON.parse(readFileSync(packetPath, "utf8"));
      const decision = JSON.parse(readFileSync(decisionPath, "utf8"));
      json(verifyReviewDecision({bookRoot, packet, decision}));
      return 0;
    }
    return help("review") || 2;
  }},
  {family: "release", usage: FAMILY_USAGE.release!, capability: capability("bookops release reconcile|status"), async run(argv) {
    if (argv.includes("--help") || argv.length === 0) return help("release");
    if (argv[0] === "status" && !option(argv, "--worker")) { json({configured: false}); return 0; }
    json({status: "planned", task: 9, command: argv[0]}); return 0;
  }},
];

export const COMPOSED_COMMANDS: readonly BookOpsCommand[] = [runtimeCommand, migrateSupplement, ...statusCommands];

// Retain the production implementations in the built artifact while their
// fully effectful CLI adapters are completed in Tasks 6, 8, and 9.
export const PRODUCTION_ENTRYPOINTS = {runCoordinator, restoreCheckpoint, reconcilePublication, scaffoldAuthoring, createReviewPacket, verifyReviewDecision};

export async function dispatchComposedCommand(argv: string[], context: CommandContext): Promise<number | null> {
  const command = COMPOSED_COMMANDS.find((candidate) => candidate.family === argv[0]);
  if (!command) return null;
  const result = await command.run(argv.slice(1), context);
  return Number.isNaN(result) ? null : result;
}
