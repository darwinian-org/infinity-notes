import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {BOOKOPS_CAPABILITIES} from "../capabilities.ts";
import {assertMutationRuntime} from "../runtime-context.ts";
import type {BookOpsCommand, CommandContext} from "./contracts.ts";
import {FAMILY_USAGE} from "./help.ts";
import {allocateEpoch, createAttempt, listAttempts, settleAttempt, showAttempt} from "../../stores/epochs.ts";
import {listActiveBlockers, listBlockers, resolveBlockerFromObservation} from "../../domain/blockers.ts";
import {closeBatch, createBatch, showBatch} from "../../stores/batches.ts";
import {assertBatchDispatchAuthorized, bindBatchAuthorization, recordBatchAuthorization,
  revokeBatchAuthorization, showBatchAuthorization, validateBatchAuthorization} from "../../stores/batch-authorizations.ts";
import {showCoordinatorOwnership} from "../../coordinator/ownership.ts";
import {applyHistoryRepair, planHistoryRepair} from "../../migrations/repair-history.ts";
import {runtimeChild} from "../../filesystem/paths.ts";
import {reconcilePublication, workerRemoteReleaseReader} from "../../integrations/release/client.ts";
import {createReviewPacket} from "../../reviews/packets.ts";
import {applyGapReviewDecision, recordReviewDecision, verifyReviewDecision} from "../../reviews/records.ts";
import {readCachedFleetScan} from "../../views/fleet-scan.ts";
import {generateWorkQueue} from "../../views/work-queue.ts";
import {buildReadyQueue, selectBoundedPresentation, type SchedulerCandidate} from "../../coordinator/scheduler.ts";
import {createCoordinatorEffects} from "../../coordinator/effects.ts";
import {runCoordinator as runCoordinatorLoop} from "../../coordinator/run.ts";
import {osProcessInspector} from "../../integrations/process-inspector.ts";
import {herdrClient} from "../../integrations/herdr/client.ts";
import {assignmentAgentName, dispatchHerdrAssignments, shellHerdrExecutor} from "../../integrations/herdr/shell-executor.ts";
import {buildAuthorPrompt, canonicalCommandsForAssignment} from "../../coordinator/prompts.ts";
import {acquireResourceLease, attachLeaseProcessIdentity, makeFencingToken,
  releaseResourceLease, renewResourceLease, showLease} from "../../stores/leases.ts";
import {deriveMilestoneRunner} from "../../evidence/scanner.ts";
import {GATE_CATALOG} from "../../evidence/gate-catalog.ts";
import {createCheckpoint} from "../../checkpoints/checkpoints.ts";
import {applyRuntimeImport, planRuntimeImport} from "../../migrations/import-runtime.ts";
import {planAuthoringAssignmentSettlement, quarantineAuthoringAssignment,
  settleAuthoringAssignment} from "../../coordinator/settlement.ts";
import {composePaneIdentity} from "../../integrations/herdr/identity.ts";
import {macProcessStartEpoch} from "../../integrations/process-inspector.ts";
import {writeStatusViews} from "../../views/project.ts";
import {applyCheckpointRestore, planCheckpointRestore} from "../../checkpoints/operator.ts";
import {applyCheckpointRehearsal, planCheckpointRehearsal} from "../../checkpoints/rehearse.ts";
import {checkpointDirectory} from "../../checkpoints/checkpoints.ts";
import {resolveRepositoryPath} from "../operator-paths.ts";
import {releaseHttpClient} from "@infinity-notes/release-ops/http-client";
import {listEventsForScope} from "../../stores/events.ts";
import {applyRuntimeReconciliation, planRuntimeReconciliation} from "../../coordinator/reconcile.ts";
import {prepareReviewSession, type ReviewSession} from "../../reviews/prepare.ts";
import {findReviewSession, latestReviewSession, recordReviewSession, reusableReviewSession} from "../../reviews/session-store.ts";
import {closeLocalReview, launchLocalReview, localReviewStatus} from "../../reviews/workbench-client.ts";
import {finishReview} from "../../reviews/finish.ts";
import type {ReviewPacket} from "../../reviews/packets.ts";
import {recordReviewPreview, reviewPreview, settleReviewPreview} from "../../reviews/preview-store.ts";
import {buildPublicPreviewSnapshot} from "@infinity-notes/review-workbench/staging/build-snapshot";
import {materializePreviewBundle} from "@infinity-notes/review-workbench/staging/materialize";
import {closePreviewDeployment, planPreviewDeployment, runPreviewDeployment} from "@infinity-notes/review-workbench/staging/wrangler";

function option(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

function assertStrictOptions(argv: string[], flags: Record<string, "value" | "boolean">,
  family = "review"): void {
  const seen = new Set<string>();
  for (let index = 1; index < argv.length; index += 1) {
    const flag = argv[index]!;
    const kind = flags[flag];
    if (!kind) throw new Error(`unknown ${family} option: ${flag}`);
    if (seen.has(flag)) throw new Error(`duplicate ${family} option: ${flag}`);
    seen.add(flag);
    if (kind === "value") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${family} option requires a value: ${flag}`);
      index += 1;
    }
  }
}

function privateReviewerIdentities(bookRoot: string): string[] {
  const identities = new Set<string>();
  const visit = (value: unknown, parentKey = ""): void => {
    if (Array.isArray(value)) { for (const item of value) visit(item, parentKey); return; }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === "identity" && typeof child === "string" && /review|approval|acceptance/iu.test(parentKey)) {
        identities.add(child);
      }
      visit(child, key === "reviewer" ? "reviewer" : parentKey || key);
    }
  };
  for (const name of ["coverage-ledger.json", "claim-ledger.json", "book-profile.json", "validation-report.json"]) {
    const path = resolve(bookRoot, "book-build", name);
    if (existsSync(path)) visit(JSON.parse(readFileSync(path, "utf8")));
  }
  return [...identities].sort();
}

function ensureReviewBuilds(repositoryRoot: string, includeReader: boolean): void {
  const workbenchIndex = resolve(repositoryRoot, "packages", "review-workbench", "dist", "index.html");
  const serverCli = resolve(repositoryRoot, "packages", "review-workbench", "dist-server", "server-cli.js");
  const commands: string[][] = [];
  if (!existsSync(workbenchIndex)) commands.push(["--filter", "@infinity-notes/review-workbench", "build"]);
  if (!existsSync(serverCli)) commands.push(["--filter", "@infinity-notes/review-workbench", "build:server"]);
  if (includeReader && !existsSync(resolve(repositoryRoot, "packages", "frontend", "dist", "index.html"))) {
    commands.push(["--filter", "@infinity-notes/frontend", "build"]);
  }
  for (const args of commands) {
    const result = spawnSync("pnpm", args, {cwd: repositoryRoot, encoding: "utf8"});
    if (result.status !== 0) throw new Error(`review build failed: ${result.stderr.trim() || result.stdout.trim()}`);
  }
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
  const directory = runtimeChild(runtimeRoot, "recovery", presentationId);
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
        blocker_records: listActiveBlockers(context.runtimeRoot).length});
      return 0;
    }
    if (subcommand === "import") {
      const sourceRoot = option(argv, "--source");
      if (!sourceRoot) throw new Error("runtime import requires --source <legacy-runtime-root>");
      const resolvedSourceRoot = resolveRepositoryPath(context, sourceRoot);
      const plan = planRuntimeImport({sourceRoot: resolvedSourceRoot, targetRoot: context.runtimeRoot});
      if (!argv.includes("--apply")) { json(plan); return plan.conflicts.length === 0 ? 0 : 1; }
      const reviewedPlanPath = option(argv, "--plan");
      if (!reviewedPlanPath) throw new Error("runtime import --apply requires --plan <reviewed-plan.json>");
      assertMutationRuntime(context);
      const reviewedPlan = JSON.parse(readFileSync(resolveRepositoryPath(context, reviewedPlanPath), "utf8"));
      json(applyRuntimeImport({sourceRoot: resolvedSourceRoot, targetRoot: context.runtimeRoot, reviewedPlan}));
      return 0;
    }
    if (subcommand === "repair") {
      const plan = planHistoryRepair(context.runtimeRoot, context.now().toISOString());
      if (!argv.includes("--apply")) { json(plan); return 0; }
      const reviewedPlanPath = option(argv, "--plan");
      if (!reviewedPlanPath) throw new Error("runtime repair --apply requires --plan <reviewed-plan.json>");
      assertMutationRuntime(context);
      json(applyHistoryRepair(context.runtimeRoot,
        JSON.parse(readFileSync(resolveRepositoryPath(context, reviewedPlanPath), "utf8")), context.now().toISOString()));
      return 0;
    }
    if (subcommand === "reconcile") {
      if (!argv.includes("--apply")) {
        const plan = planRuntimeReconciliation(context.runtimeRoot, context.now().toISOString());
        const out = option(argv, "--out");
        if (out) writeFileSync(resolveRepositoryPath(context, out), `${JSON.stringify(plan, null, 2)}\n`,
          {flag: "wx", mode: 0o600});
        json(plan); return 0;
      }
      const reviewedPlanPath = option(argv, "--plan");
      if (!reviewedPlanPath) throw new Error("runtime reconcile --apply requires --plan <reviewed-reconciliation-plan.json>");
      assertMutationRuntime(context);
      const report = await applyRuntimeReconciliation(context.runtimeRoot,
        JSON.parse(readFileSync(resolveRepositoryPath(context, reviewedPlanPath), "utf8")));
      json({status: "reconciled", replayed_operations: report.replayedOperations,
        removed_temporary_aliases: report.removedTempAliases,
        completed_checkpoints: report.completedCheckpoints,
        quarantined_checkpoints: report.quarantinedCheckpoints,
        unhealthy_chains: report.unhealthyChains});
      return 0;
    }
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
    const reviewedPlanPath = option(argv, "--plan");
    if (!reviewedPlanPath) throw new Error("repair-history --apply requires --plan <reviewed-plan.json>");
    assertMutationRuntime(context);
    json(applyHistoryRepair(context.runtimeRoot,
      JSON.parse(readFileSync(resolveRepositoryPath(context, reviewedPlanPath), "utf8")), context.now().toISOString()));
    return 0;
  },
};

const statusCommands: BookOpsCommand[] = [
  {family: "batch", usage: FAMILY_USAGE.batch!, capability: capability("bookops batch create"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("batch");
    if (argv[0] === "show") {
      assertStrictOptions(argv, {"--id": "value"}, "batch");
      const id = option(argv, "--id");
      if (!id) throw new Error("batch show requires --id <batch-id>");
      json(showBatch(context.runtimeRoot, id)); return 0;
    }
    if (argv[0] === "show-authorization") {
      assertStrictOptions(argv, {"--id": "value"}, "batch");
      const id = option(argv, "--id");
      if (!id) throw new Error("batch show-authorization requires --id <authorization-id>");
      json(showBatchAuthorization(context.runtimeRoot, id)); return 0;
    }
    if (argv[0] === "authorize") {
      const inputPath = option(argv, "--input");
      if (!inputPath) throw new Error("batch authorize requires --input <reviewed-authorization.json>");
      const record = JSON.parse(readFileSync(resolveRepositoryPath(context, inputPath), "utf8"));
      const validated = validateBatchAuthorization(record);
      if (!argv.includes("--apply")) { json({status: "planned", apply_required: true, authorization: validated}); return 0; }
      assertMutationRuntime(context);
      json({status: "authorized", ...recordBatchAuthorization(context.runtimeRoot, record)});
      return 0;
    }
    if (argv[0] === "revoke") {
      const inputPath = option(argv, "--input");
      if (!inputPath) throw new Error("batch revoke requires --input <reviewed-revocation.json>");
      const record = JSON.parse(readFileSync(resolveRepositoryPath(context, inputPath), "utf8"));
      if (!argv.includes("--apply")) { json({status: "planned", apply_required: true, revocation: record}); return 0; }
      assertMutationRuntime(context);
      revokeBatchAuthorization(context.runtimeRoot, record);
      json({status: "revoked", authorization_id: record.authorization_id, batch_id: record.batch_id});
      return 0;
    }
    if (argv[0] === "create") {
      const inputPath = option(argv, "--input");
      if (!inputPath) throw new Error("batch create requires --input <reviewed-batch.json>");
      const authorizationId = option(argv, "--authorization");
      if (!authorizationId) throw new Error("batch create requires --authorization <recorded-authorization-id>");
      const input = JSON.parse(readFileSync(resolveRepositoryPath(context, inputPath), "utf8"));
      const record = bindBatchAuthorization(context.runtimeRoot, input, authorizationId, context.now().toISOString());
      if (!argv.includes("--apply")) { json({status: "planned", apply_required: true, batch: record}); return 0; }
      assertMutationRuntime(context);
      createBatch(context.runtimeRoot, record);
      json({status: "created", batch_id: record.batch_id, authorization_id: authorizationId});
      return 0;
    }
    if (argv[0] === "close") {
      const batchId = option(argv, "--id"), closedBy = option(argv, "--closed-by"), reason = option(argv, "--reason");
      if (!batchId || !closedBy || !reason) throw new Error("batch close requires --id, --closed-by, and --reason");
      const plan = {status: "planned", batch_id: batchId, closed_by: closedBy,
        closure_reason: reason, closed_at: context.now().toISOString()};
      if (!argv.includes("--apply")) { json(plan); return 0; }
      assertMutationRuntime(context);
      const closed = closeBatch(context.runtimeRoot, batchId, {closedAt: context.now().toISOString(), closedBy, reason});
      json({status: "closed", batch_id: batchId, closed_at: closed.closed_at});
      return 0;
    }
    return help("batch") || 2;
  }},
  {family: "assignment", usage: FAMILY_USAGE.assignment!, capability: capability("bookops assignment show"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("assignment");
    if (argv[0] === "show") { json(showAttempt(context.runtimeRoot, option(argv, "--attempt") ?? "")); return 0; }
    if (argv[0] === "settle") {
      const attemptId = option(argv, "--attempt"), workspaceRoot = option(argv, "--workspace");
      const reportPath = option(argv, "--report"), coordinatorInstanceId = option(argv, "--coordinator");
      if (!attemptId || !workspaceRoot || !reportPath || !coordinatorInstanceId) {
        throw new Error("assignment settle requires --attempt, --workspace, --report, and --coordinator");
      }
      const attempt = showAttempt(context.runtimeRoot, attemptId);
      if (!attempt?.presentation_id) throw new Error(`unknown presentation assignment: ${attemptId}`);
      const input = {runtimeRoot: context.runtimeRoot, repositoryRoot: context.repositoryRoot,
        workspaceRoot: resolveRepositoryPath(context, workspaceRoot), presentationId: String(attempt.presentation_id), attemptId,
        report: JSON.parse(readFileSync(resolveRepositoryPath(context, reportPath), "utf8")), coordinatorInstanceId, now: context.now};
      if (option(argv, "--outcome") === "quarantined") {
        if (!argv.includes("--apply")) { json({status: "planned", outcome: "quarantined", attempt_id: attemptId}); return 0; }
        assertMutationRuntime(context); json(quarantineAuthoringAssignment(input)); return 0;
      }
      const planned = planAuthoringAssignmentSettlement(input);
      if (!argv.includes("--apply")) { json(planned); return 0; }
      assertMutationRuntime(context); json(settleAuthoringAssignment(input)); return 0;
    }
    return help("assignment") || 2;
  }},
  {family: "blocker", usage: FAMILY_USAGE.blocker!, capability: capability("bookops blocker list"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("blocker");
    if (argv[0] === "list") { json(listActiveBlockers(context.runtimeRoot, option(argv, "--presentation"))); return 0; }
    if (argv[0] === "resolve") {
      const blockerId = option(argv, "--id"), workspaceRoot = option(argv, "--workspace");
      if (!blockerId || !workspaceRoot) throw new Error("blocker resolve requires --id and --workspace");
      const blocker = listActiveBlockers(context.runtimeRoot).find((candidate) => candidate.blocker_id === blockerId);
      if (!blocker || blocker.presentation_id === null) throw new Error(`unknown active presentation blocker: ${blockerId}`);
      const {scanPresentation} = await import("../../evidence/scanner.ts");
      const observation = scanPresentation({repositoryRoot: context.repositoryRoot,
        presentationId: blocker.presentation_id, workspaceRoot: resolveRepositoryPath(context, workspaceRoot),
        runner: deriveMilestoneRunner(context.repositoryRoot), now: () => context.now().toISOString()});
      if (!argv.includes("--apply")) { json({status: "planned", blocker_id: blockerId, observation}); return 0; }
      assertMutationRuntime(context);
      resolveBlockerFromObservation({runtimeRoot: context.runtimeRoot, blocker, observation,
        scopeId: `presentations/${blocker.presentation_id}`, predecessor: null, recordedAt: context.now().toISOString()});
      json({status: "resolved", blocker_id: blockerId, observation_id: observation.observation_id});
      return 0;
    }
    return help("blocker") || 2;
  }},
  {family: "checkpoint", usage: FAMILY_USAGE.checkpoint!, capability: capability("bookops checkpoint list"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("checkpoint");
    if (argv[0] === "list") { json(checkpoints(context.runtimeRoot, option(argv, "--presentation") ?? "")); return 0; }
    if (argv[0] === "create") {
      const presentationId = option(argv, "--presentation"), workspaceRoot = option(argv, "--workspace");
      const stage = option(argv, "--stage"), operationId = option(argv, "--operation");
      if (!presentationId || !workspaceRoot || !stage || !operationId) {
        throw new Error("checkpoint create requires --presentation, --workspace, --stage, and --operation");
      }
      if (!argv.includes("--apply")) { json({status: "planned", presentation_id: presentationId, stage}); return 0; }
      assertMutationRuntime(context);
      const created = createCheckpoint({runtimeRoot: context.runtimeRoot,
        workspaceRoot: resolveRepositoryPath(context, workspaceRoot),
        presentationId, stage, restorable: !argv.includes("--identity-only"), operationId,
        createdAt: context.now().toISOString()});
      json({status: "created", checkpoint_id: created.checkpointId, stage});
      return 0;
    }
    if (argv[0] === "restore") {
      const presentationId = option(argv, "--presentation"), workspaceRoot = option(argv, "--workspace");
      const checkpointId = option(argv, "--checkpoint"), batchId = option(argv, "--batch");
      const coordinatorInstanceId = option(argv, "--coordinator");
      if (!presentationId || !workspaceRoot || !checkpointId || !batchId || !coordinatorInstanceId) {
        throw new Error("checkpoint restore requires --presentation, --workspace, --checkpoint, --batch, and --coordinator");
      }
      if (!argv.includes("--apply")) {
        const plan = planCheckpointRestore({runtimeRoot: context.runtimeRoot,
          workspaceRoot: resolveRepositoryPath(context, workspaceRoot),
          presentationId, checkpointId, batchId, coordinatorInstanceId, plannedAt: context.now().toISOString()});
        const out = option(argv, "--out");
        if (out) writeFileSync(resolveRepositoryPath(context, out), `${JSON.stringify(plan, null, 2)}\n`, {flag: "wx", mode: 0o600});
        json({status: "planned", checkpoint_id: checkpointId, plan_sha256: createHash("sha256").update(JSON.stringify(plan)).digest("hex")});
        return 0;
      }
      const planPath = option(argv, "--plan");
      if (!planPath) throw new Error("checkpoint restore --apply requires --plan <reviewed-restore-plan.json>");
      assertMutationRuntime(context);
      json(applyCheckpointRestore({runtimeRoot: context.runtimeRoot,
        workspaceRoot: resolveRepositoryPath(context, workspaceRoot),
        presentationId, checkpointId, batchId, coordinatorInstanceId,
        plan: JSON.parse(readFileSync(resolveRepositoryPath(context, planPath), "utf8")), inspector: osProcessInspector(), now: context.now}));
      return 0;
    }
    if (argv[0] === "rehearse") {
      const presentationId = option(argv, "--presentation"), checkpointId = option(argv, "--checkpoint");
      const targetRoot = option(argv, "--target");
      if (!presentationId || !checkpointId || !targetRoot) {
        throw new Error("checkpoint rehearse requires --presentation, --checkpoint, and --target");
      }
      const checkpointRoot = checkpointDirectory(context.runtimeRoot, presentationId, checkpointId);
      const target = resolveRepositoryPath(context, targetRoot);
      if (!argv.includes("--apply")) {
        const plan = planCheckpointRehearsal({checkpointDirectory: checkpointRoot, targetRoot: target});
        const out = option(argv, "--out");
        if (out) writeFileSync(resolveRepositoryPath(context, out), `${JSON.stringify(plan, null, 2)}\n`,
          {flag: "wx", mode: 0o600});
        json({status: "planned", checkpoint_id: checkpointId,
          checkpoint_manifest_sha256: plan.checkpoint_manifest_sha256,
          expected_inventory_sha256: plan.expected_inventory_sha256});
        return 0;
      }
      const planPath = option(argv, "--plan");
      if (!planPath) throw new Error("checkpoint rehearse --apply requires --plan <reviewed-rehearsal-plan.json>");
      assertMutationRuntime(context);
      json(applyCheckpointRehearsal({checkpointDirectory: checkpointRoot, targetRoot: target,
        plan: JSON.parse(readFileSync(resolveRepositoryPath(context, planPath), "utf8"))}));
      return 0;
    }
    return help("checkpoint") || 2;
  }},
  {family: "coordinator", usage: FAMILY_USAGE.coordinator!, capability: capability("bookops coordinator run"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("coordinator");
    if (argv[0] === "status") {
      assertStrictOptions(argv, {}, "coordinator");
      json(showCoordinatorOwnership(context.runtimeRoot)); return 0;
    }
    if (argv[0] === "step" || argv[0] === "run") {
      assertStrictOptions(argv, {"--batch": "value", "--presentation": "value", "--max-ticks": "value",
        "--session": "value", "--parent-pane": "value", "--instance": "value", "--target": "value",
        "--apply": "boolean"},
      "coordinator");
      const batchId = option(argv, "--batch");
      const batch = batchId ? showBatch(context.runtimeRoot, batchId) : null;
      const batchPresentationList = (batch?.presentations ?? []) as string[];
      const batchPresentations = new Set(batchPresentationList);
      const fleet = readCachedFleetScan(context.runtimeRoot);
      const queue = fleet ? generateWorkQueue({fleetScan: fleet, runtimeRoot: context.runtimeRoot}) : null;
      const workspaceRoots = new Map((fleet?.books ?? []).map((book) => [book.book, book.workspaceRoot]));
      const attempts = listAttempts(context.runtimeRoot);
      const requestedPresentation = option(argv, "--presentation") ?? null;
      const repairTarget = option(argv, "--target") ?? null;
      const candidates = selectBoundedPresentation((queue?.items ?? [])
        .filter((item) => item.action_status === "ready" && item.blocker_milestone
          && (!batchId || batchPresentations.has(item.book))
          && (!requestedPresentation || item.book === requestedPresentation))
        .map((item) => {
          if (repairTarget && repairTarget !== item.current_milestone) {
            throw new Error(`repair target must equal the current proven milestone ${String(item.current_milestone)}`);
          }
          const targetMilestone = repairTarget ?? item.blocker_milestone!;
          return {presentationId: item.book, resourceId: `book:${item.book}`,
          targetMilestone, priority: item.priority,
          retries: attempts.filter((attempt) => attempt.batch_id === batchId
            && attempt.presentation_id === item.book && attempt.state === "quarantined").length,
          requiresSharedPlatform: false, requiresSharedCuration: false,
          requiresVerifier: GATE_CATALOG.find((gate) => gate.gateId === targetMilestone)
            ?.agentVerificationRequired === true,
          checkpointSupportsStage: true, blocked: false};
        }), requestedPresentation, batchPresentationList);
      const schedulerState = () => ({heldResources: new Set(candidates.filter((candidate) => showLease(context.runtimeRoot, candidate.resourceId)).map((candidate) => candidate.resourceId)),
        sharedPlatformHeld: showLease(context.runtimeRoot, "shared:platform") !== null,
        sharedCurationHeld: showLease(context.runtimeRoot, "shared:curation") !== null,
        verifierBusy: false});
      const planned = buildReadyQueue(candidates, schedulerState()).assignments;
      if (!argv.includes("--apply")) {
        const assignments = planned.map((assignment) => {
          const canonicalRoot = workspaceRoots.get(assignment.presentationId);
          if (!canonicalRoot) throw new Error(`canonical workspace is absent from the current fleet scan: ${assignment.presentationId}`);
          return {...assignment, canonicalRoot,
            agentName: assignmentAgentName(assignment.presentationId, assignment.targetMilestone, assignment.attemptId)};
        });
        json({status: "planned", assignments}); return 0;
      }
      assertMutationRuntime(context);
      const sessionName = option(argv, "--session"), parentPane = option(argv, "--parent-pane");
      if (!batchId || !sessionName || !parentPane) throw new Error("coordinator apply requires --batch, --session, and --parent-pane");
      assertBatchDispatchAuthorized(context.runtimeRoot, batchId, context.now().toISOString());
      if (process.env.HERDR_ENV !== "1") {
        throw new Error("coordinator apply requires HERDR_ENV=1 before allocating any attempt or lease");
      }
      const inspector = osProcessInspector();
      const client = herdrClient(shellHerdrExecutor({cwd: context.repositoryRoot, sessionName}), process.env);
      if (!client.findPaneById(parentPane)) {
        throw new Error(`reviewed parent pane is absent from the named HerdR session: ${parentPane}`);
      }
      const effects = createCoordinatorEffects({runtimeRoot: context.runtimeRoot, batchId,
        coordinatorInstanceId: option(argv, "--instance") ?? "coord-cli", inspector, now: context.now,
        candidates: () => candidates, schedulerState,
        dispatch: (assignments) => {
          const dispatched = dispatchHerdrAssignments({client, reviewedSessionName: sessionName, parentPaneId: parentPane,
            assignments: assignments.map((assignment) => {
            const lease = showLease(context.runtimeRoot, assignment.resource_id)!;
            const canonicalRoot = workspaceRoots.get(assignment.presentation_id);
            if (!canonicalRoot) throw new Error(`canonical workspace is absent from the current fleet scan: ${assignment.presentation_id}`);
            return {name: assignmentAgentName(assignment.presentation_id, assignment.target_milestone,
              assignment.attempt_id), writableRoot: canonicalRoot,
              prompt: buildAuthorPrompt({presentationId: assignment.presentation_id,
                canonicalRoot, targetMilestone: assignment.target_milestone,
                attemptId: assignment.attempt_id, epoch: assignment.epoch,
                fencingTokenSha256: lease.fencing_token_sha256},
              canonicalCommandsForAssignment(canonicalRoot, assignment.target_milestone))};
            })});
          for (let index = 0; index < assignments.length; index += 1) {
            const assignment = assignments[index]!;
            const paneId = dispatched[index]!.paneId;
            const pane = client.findLivePaneById(paneId);
            if (!pane) throw new Error(`dispatched HerdR pane is absent from the reviewed session snapshot: ${paneId}`);
            const identity = composePaneIdentity(pane, {processStart: macProcessStartEpoch});
            if (!identity) throw new Error(`dispatched HerdR pane has no exact live process identity: ${paneId}`);
            const lease = showLease(context.runtimeRoot, assignment.resource_id)!;
            attachLeaseProcessIdentity(context.runtimeRoot, {resource_id: lease.resource_id,
              coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
              epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256}, {
              agent_session_id: identity.agentSessionId, pane_id: identity.paneId,
              terminal_id: identity.terminalId, state_change_sequence: identity.stateChangeSequence,
              pane_revision: identity.paneRevision, pid: identity.pid,
              process_started_at: identity.processStartedAt,
            });
            renewResourceLease(context.runtimeRoot, {resource_id: lease.resource_id,
              coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
              epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256}, {
              until: new Date(context.now().getTime() + 120_000).toISOString(),
            });
          }
        }, agentSnapshot: () => client.snapshot(), regenerate: () => { writeStatusViews(context.runtimeRoot); }});
      const maxTicks = argv[0] === "step" ? 1 : Number(option(argv, "--max-ticks") ?? 1);
      json(await runCoordinatorLoop({runtimeRoot: context.runtimeRoot, batchId,
        instanceId: option(argv, "--instance") ?? "coord-cli", implementationVersion: "bookops 0.1.0",
        inspector, effects, clock: {now: context.now, sleep: async () => {}}, pollIntervalMs: 1000,
        signals: [], maxTicks}));
      return 0;
    }
    return help("coordinator") || 2;
  }},
  {family: "review", usage: FAMILY_USAGE.review!, capability: capability("bookops review packet"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("review");
    if (!["open", "status", "close", "finish", "packet", "verify", "record", "apply-gap"].includes(argv[0]!)) return help("review") || 2;
    if (argv[0] === "open") {
      assertStrictOptions(argv, {"--presentation": "value", "--book": "value", "--gate": "value",
        "--lead": "value", "--plan": "boolean", "--no-browser": "boolean", "--stage": "boolean"});
      const presentationId = option(argv, "--presentation");
      if (!presentationId || !/^[a-z0-9][a-z0-9-]{0,127}$/u.test(presentationId)) {
        throw new Error("review open requires --presentation <slug-id>");
      }
      const bookRoot = resolveRepositoryPath(context, option(argv, "--book") ?? `examples/${presentationId}`);
      if (!existsSync(bookRoot)) throw new Error(`review book workspace is missing: ${bookRoot}`);
      const derived = deriveMilestoneRunner(context.repositoryRoot)({book: bookRoot, release: false});
      if (derived.failed || !derived.report) throw new Error(`review preparation failed: ${derived.detail ?? "milestone report unavailable"}`);
      const generatedAt = context.now().toISOString();
      let prepared = prepareReviewSession({repositoryRoot: context.repositoryRoot, bookRoot,
        presentationId, report: derived.report, generatedAt, gateId: option(argv, "--gate"),
        leadIdentity: option(argv, "--lead") ?? "bookops-authoring-lead"});
      const reusable = reusableReviewSession(context.runtimeRoot, {presentationId, bookRoot,
        gateId: prepared.session.gate_id, validatorFingerprint: prepared.session.validator_fingerprint,
        ...(prepared.packet.schema_version === 2
          ? {reviewPolicySha256: prepared.packet.review_policy_sha256} : {}),
        artifacts: prepared.packet.artifacts});
      if (reusable) prepared = {session: reusable.session as unknown as ReviewSession,
        packet: reusable.packet as unknown as ReviewPacket};
      if (argv.includes("--plan")) { json({status: "planned", ...prepared}); return 0; }
      if (argv.includes("--stage") && !prepared.session.public_preview_eligible) {
        throw new Error(`review staging is unavailable before a public-safe rendered bundle (${prepared.session.gate_id})`);
      }
      ensureReviewBuilds(context.repositoryRoot, argv.includes("--stage"));
      assertMutationRuntime(context);
      const binding = recordReviewSession({runtimeRoot: context.runtimeRoot, bookRoot,
        session: prepared.session as unknown as Record<string, unknown>,
        packet: prepared.packet as unknown as Record<string, unknown>, recordedAt: generatedAt});
      const bindingPath = resolve(context.runtimeRoot, "review-sessions", `${prepared.packet.packet_id}.json`);
      const processStatus = await launchLocalReview({repositoryRoot: context.repositoryRoot,
        runtimeRoot: context.runtimeRoot, presentationId, sessionId: prepared.session.session_id,
        packetId: prepared.packet.packet_id, bindingPath});
      let preview = reviewPreview(context.runtimeRoot, presentationId);
      if (argv.includes("--stage")) {
        if (preview?.status !== "active") {
          const expiresAt = new Date(context.now().getTime() + 72 * 60 * 60 * 1000).toISOString();
          const snapshot = buildPublicPreviewSnapshot({bookRoot, bookId: presentationId,
            packetId: prepared.packet.packet_id, gateId: prepared.session.gate_id,
            createdAt: generatedAt, expiresAt,
            privateIdentities: [option(argv, "--lead") ?? "bookops-authoring-lead", ...privateReviewerIdentities(bookRoot)]});
          const stagingParent = resolve(context.runtimeRoot, "review-staging");
          mkdirSync(stagingParent, {recursive: true, mode: 0o700});
          const assetsPath = resolve(stagingParent, snapshot.snapshot_id);
          materializePreviewBundle({snapshot,
            frontendDist: resolve(context.repositoryRoot, "packages", "frontend", "dist"), outputRoot: assetsPath});
          const deploymentPlan = planPreviewDeployment({snapshot,
            configPath: resolve(context.repositoryRoot, "packages", "review-workbench", "wrangler.toml"), assetsPath});
          const deployed = runPreviewDeployment({plan: deploymentPlan, env: process.env});
          if (!deployed.url) throw new Error("Wrangler deployed the preview without reporting a URL");
          preview = recordReviewPreview(context.runtimeRoot, {presentation_id: presentationId,
            packet_id: prepared.packet.packet_id, snapshot_id: snapshot.snapshot_id,
            deployment_name: deployed.deployment_name, url: deployed.url, expires_at: expiresAt,
            created_at: generatedAt});
        }
      }
      const browserUrl = preview?.status === "active" ? preview.url : processStatus.url;
      if (!argv.includes("--no-browser")) spawnSync("open", [browserUrl], {stdio: "ignore"});
      json({status: "open", presentation_id: presentationId, gate_id: prepared.session.gate_id,
        packet_id: prepared.packet.packet_id, session_id: binding.session_id, url: processStatus.url,
        preview_url: preview?.status === "active" ? preview.url : null,
        preview_expires_at: preview?.status === "active" ? preview.expires_at : null});
      return 0;
    }
    if (argv[0] === "status") {
      assertStrictOptions(argv, {"--presentation": "value"});
      const presentationId = option(argv, "--presentation");
      if (!presentationId) throw new Error("review status requires --presentation <id>");
      json({binding: latestReviewSession(context.runtimeRoot, presentationId),
        process: localReviewStatus(context.runtimeRoot, presentationId),
        preview: reviewPreview(context.runtimeRoot, presentationId)});
      return 0;
    }
    if (argv[0] === "close") {
      assertStrictOptions(argv, {"--presentation": "value", "--apply": "boolean"});
      const presentationId = option(argv, "--presentation");
      if (!presentationId) throw new Error("review close requires --presentation <id>");
      if (!argv.includes("--apply")) { json({status: "planned", presentation_id: presentationId,
        process: localReviewStatus(context.runtimeRoot, presentationId),
        preview: reviewPreview(context.runtimeRoot, presentationId)}); return 0; }
      assertMutationRuntime(context);
      const preview = reviewPreview(context.runtimeRoot, presentationId);
      let remote = null;
      if (preview?.status === "active") {
        remote = closePreviewDeployment({deploymentName: preview.deployment_name, env: process.env});
        settleReviewPreview(context.runtimeRoot, presentationId, context.now().toISOString());
      }
      json({local: closeLocalReview(context.runtimeRoot, presentationId), remote});
      return 0;
    }
    if (argv[0] === "finish") {
      assertStrictOptions(argv, {"--decision": "value", "--apply": "boolean"});
      const decisionPath = option(argv, "--decision");
      if (!decisionPath) throw new Error("review finish requires --decision <downloaded-json>");
      const decision = JSON.parse(readFileSync(resolveRepositoryPath(context, decisionPath), "utf8"));
      const binding = findReviewSession(context.runtimeRoot, String(decision.packet_id ?? ""));
      if (!binding) throw new Error("review decision has no matching private session binding");
      if (argv.includes("--apply")) assertMutationRuntime(context);
      const result = finishReview({bookRoot: binding.book_root,
        session: binding.session as unknown as ReviewSession,
        packet: binding.packet as unknown as ReviewPacket, decision, apply: argv.includes("--apply"),
        derive: () => {
          const derived = deriveMilestoneRunner(context.repositoryRoot)({book: binding.book_root, release: false});
          if (derived.failed) throw new Error(`post-review milestone derivation failed: ${derived.detail ?? "unknown"}`);
          return derived.report?.milestone ?? null;
        }});
      json(result);
      return 0;
    }
    const bookRootArgument = option(argv, "--book");
    if (!bookRootArgument) throw new Error("review command requires --book");
    const bookRoot = resolveRepositoryPath(context, bookRootArgument);
    if (argv[0] === "packet") {
      const artifacts = (option(argv, "--artifacts") ?? "").split(",").filter(Boolean);
      json(createReviewPacket({bookRoot, presentationId: option(argv, "--presentation") ?? resolve(bookRoot).split("/").pop()!,
        reviewType: option(argv, "--type") ?? "editorial", artifactPaths: artifacts,
        leadIdentity: option(argv, "--lead") ?? null, generatedAt: new Date().toISOString()}));
      return 0;
    }
    if (argv[0] === "verify" || argv[0] === "record" || argv[0] === "apply-gap") {
      const packetPath = option(argv, "--packet"), decisionPath = option(argv, "--decision");
      if (!packetPath || !decisionPath) throw new Error("review verify requires --packet and --decision");
      const packet = JSON.parse(readFileSync(resolveRepositoryPath(context, packetPath), "utf8"));
      const decision = JSON.parse(readFileSync(resolveRepositoryPath(context, decisionPath), "utf8"));
      if (argv[0] === "verify") { json(verifyReviewDecision({bookRoot, packet, decision})); return 0; }
      if (!argv.includes("--apply")) { json({status: "planned", command: argv[0], packet_id: packet.packet_id}); return 0; }
      if (argv[0] === "record") {
        const out = option(argv, "--out");
        if (!out) throw new Error("review record --apply requires --out inside the private book workspace");
        json(recordReviewDecision({bookRoot, packet, decision,
          outputPath: resolveRepositoryPath(context, out)}));
      } else {
        json(applyGapReviewDecision({bookRoot, packet, decision}));
      }
      return 0;
    }
    return help("review") || 2;
  }},
  {family: "release", usage: FAMILY_USAGE.release!, capability: capability("bookops release reconcile"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("release");
    if (!["status", "reconcile"].includes(argv[0]!)) return help("release") || 2;
    if (argv[0] === "status" && !option(argv, "--worker")) { json({configured: false}); return 0; }
    const worker = option(argv, "--worker"), token = process.env.INFINITY_NOTES_RELEASE_TOKEN;
    if (!worker || !token) {
      throw new Error("BookOps release inspection requires --worker and INFINITY_NOTES_RELEASE_TOKEN in the environment");
    }
    const client = releaseHttpClient({workerUrl: worker, token});
    if (argv[0] === "status") {
      const releaseId = option(argv, "--release-id");
      json(releaseId ? await client.status(releaseId) : await client.lockStatus());
      return 0;
    }
    if (argv[0] !== "reconcile") return help("release") || 2;
    const releaseId = option(argv, "--release-id"), presentationId = option(argv, "--presentation");
    const workspace = option(argv, "--workspace"), coordinatorInstanceId = option(argv, "--coordinator");
    if (!releaseId || !presentationId || !workspace || !coordinatorInstanceId) {
      throw new Error("bookops release reconcile requires --release-id, --presentation, --workspace, and --coordinator");
    }
    const workspaceRoot = resolveRepositoryPath(context, workspace);
    const derived = deriveMilestoneRunner(context.repositoryRoot)({book: workspaceRoot, release: true});
    if (derived.failed || derived.report?.milestone !== "release-eligible" || derived.report.first_blocker !== null) {
      throw new Error(`release reconciliation requires current release-eligible evidence for ${presentationId}`);
    }
    const existing = listEventsForScope(context.runtimeRoot, `presentations/${presentationId}`)
      .find((event) => (event.payload_type === "publication-live-verified"
        || event.payload_type === "publication-rollback-verified") && event.payload.release_id === releaseId);
    if (existing) { json({status: "already-reconciled", release_id: releaseId, event_id: existing.event_id}); return 0; }
    const remote = workerRemoteReleaseReader(client);
    const closure = await remote.reconstructClosure(releaseId);
    if (!argv.includes("--apply")) {
      json({status: "planned", presentation_id: presentationId, release_id: releaseId,
        disposition: closure.disposition, closure_sha256: closure.closureSha256,
        plan_sha256: closure.planSha256, apply_required: true});
      return 0;
    }
    assertMutationRuntime(context);
    const inspector = osProcessInspector();
    const attemptId = `attempt-release-reconcile-${presentationId}-${createHash("sha256")
      .update(`${releaseId}:${context.now().toISOString()}`).digest("hex").slice(0, 12)}`;
    createAttempt(context.runtimeRoot, {attempt_id: attemptId, resource_id: "production",
      batch_id: "release-reconcile", presentation_id: presentationId, purpose: `reconcile-${releaseId}`,
      state: "allocated", created_at: context.now().toISOString(), settled_at: null});
    const epoch = allocateEpoch(context.runtimeRoot, {resource_id: "production", attempt_id: attemptId,
      allocated_at: context.now().toISOString()});
    const fencingTokenSha256 = makeFencingToken({attemptId, epoch, releaseId});
    const authority = {coordinator_instance_id: coordinatorInstanceId, attempt_id: attemptId,
      epoch, fencing_token_sha256: fencingTokenSha256};
    acquireResourceLease({runtimeRoot: context.runtimeRoot, inspector, lease: {
      resource_id: "production", batch_id: "release-reconcile", presentation_id: presentationId,
      attempt_id: attemptId, epoch, fencing_token_sha256: fencingTokenSha256,
      coordinator_instance_id: coordinatorInstanceId, herdr: null, milestone: "release-reconcile",
      allowed_root: "production", acquired_at: context.now().toISOString(),
      expires_at: new Date(context.now().getTime() + 120_000).toISOString(),
    }});
    const outcome = await reconcilePublication({runtimeRoot: context.runtimeRoot, presentationId,
      authority, remote, releaseId, now: context.now});
    if (outcome.status !== "release-incident-open") {
      releaseResourceLease(context.runtimeRoot, {resource_id: "production", ...authority});
      settleAttempt(context.runtimeRoot, attemptId, "settled", context.now().toISOString(),
        `remote ${outcome.status} closure reconciled`);
    }
    json({...outcome, attempt_id: attemptId, epoch});
    return outcome.status === "release-incident-open" ? 1 : 0;
  }},
];

export const COMPOSED_COMMANDS: readonly BookOpsCommand[] = [runtimeCommand, migrateSupplement, ...statusCommands];

export async function dispatchComposedCommand(argv: string[], context: CommandContext): Promise<number | null> {
  const command = COMPOSED_COMMANDS.find((candidate) => candidate.family === argv[0]);
  if (!command) return null;
  const result = await command.run(argv.slice(1), context);
  return Number.isNaN(result) ? null : result;
}
