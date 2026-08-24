import {existsSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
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
import {runCoordinator} from "../../coordinator/run.ts";
import {restoreCheckpoint} from "../../checkpoints/restore.ts";
import {reconcilePublication, workerRemoteReleaseReader} from "../../integrations/release/client.ts";
import {createReviewPacket} from "../../reviews/packets.ts";
import {applyGapReviewDecision, recordReviewDecision, verifyReviewDecision} from "../../reviews/records.ts";
import {scaffoldAuthoring} from "../../authoring/scaffold.ts";
import {readCachedFleetScan} from "../../views/fleet-scan.ts";
import {generateWorkQueue} from "../../views/work-queue.ts";
import {buildReadyQueue, type SchedulerCandidate} from "../../coordinator/scheduler.ts";
import {createCoordinatorEffects} from "../../coordinator/effects.ts";
import {runCoordinator as runCoordinatorLoop} from "../../coordinator/run.ts";
import {osProcessInspector} from "../../integrations/process-inspector.ts";
import {herdrClient} from "../../integrations/herdr/client.ts";
import {dispatchHerdrAssignments, shellHerdrExecutor} from "../../integrations/herdr/shell-executor.ts";
import {buildAuthorPrompt} from "../../coordinator/prompts.ts";
import {acquireResourceLease, attachLeaseProcessIdentity, makeFencingToken,
  releaseResourceLease, showLease} from "../../stores/leases.ts";
import {deriveMilestoneRunner} from "../../evidence/scanner.ts";
import {createCheckpoint} from "../../checkpoints/checkpoints.ts";
import {applyRuntimeImport, planRuntimeImport} from "../../migrations/import-runtime.ts";
import {planAuthoringAssignmentSettlement, quarantineAuthoringAssignment,
  settleAuthoringAssignment} from "../../coordinator/settlement.ts";
import {composePaneIdentity} from "../../integrations/herdr/identity.ts";
import {macProcessStartEpoch} from "../../integrations/process-inspector.ts";
import {writeStatusViews} from "../../views/project.ts";
import {applyCheckpointRestore, planCheckpointRestore} from "../../checkpoints/operator.ts";
import {resolveRepositoryPath} from "../operator-paths.ts";
import {releaseHttpClient} from "@infinity-notes/release-ops/http-client";
import {listEventsForScope} from "../../stores/events.ts";
import {applyRuntimeReconciliation, planRuntimeReconciliation} from "../../coordinator/reconcile.ts";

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
    if (argv[0] === "show") { json(showBatch(context.runtimeRoot, option(argv, "--id") ?? "")); return 0; }
    if (argv[0] === "show-authorization") {
      json(showBatchAuthorization(context.runtimeRoot, option(argv, "--id") ?? "")); return 0;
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
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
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
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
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
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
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
    json({status: "planned", apply_required: true, command: argv[0]}); return 0;
  }},
  {family: "coordinator", usage: FAMILY_USAGE.coordinator!, capability: capability("bookops coordinator run"), async run(argv, context) {
    if (argv.includes("--help") || argv.length === 0) return help("coordinator");
    if (argv[0] === "status") { json(showCoordinatorOwnership(context.runtimeRoot)); return 0; }
    if (argv[0] === "step" || argv[0] === "run") {
      const batchId = option(argv, "--batch");
      const batch = batchId ? showBatch(context.runtimeRoot, batchId) : null;
      const batchPresentations = new Set((batch?.presentations ?? []) as string[]);
      const fleet = readCachedFleetScan(context.runtimeRoot);
      const queue = fleet ? generateWorkQueue({fleetScan: fleet, runtimeRoot: context.runtimeRoot}) : null;
      const attempts = listAttempts(context.runtimeRoot);
      const candidates: SchedulerCandidate[] = (queue?.items ?? [])
        .filter((item) => item.action_status === "ready" && item.blocker_milestone
          && (!batchId || batchPresentations.has(item.book)))
        .map((item) => ({presentationId: item.book, resourceId: `book:${item.book}`,
          targetMilestone: item.blocker_milestone!, priority: item.priority,
          retries: attempts.filter((attempt) => attempt.batch_id === batchId
            && attempt.presentation_id === item.book && attempt.state === "quarantined").length,
          requiresSharedPlatform: false, requiresSharedCuration: false,
          requiresVerifier: item.type === "W2", checkpointSupportsStage: true, blocked: false}));
      const schedulerState = () => ({heldResources: new Set(candidates.filter((candidate) => showLease(context.runtimeRoot, candidate.resourceId)).map((candidate) => candidate.resourceId)),
        sharedPlatformHeld: showLease(context.runtimeRoot, "shared:platform") !== null,
        sharedCurationHeld: showLease(context.runtimeRoot, "shared:curation") !== null,
        verifierBusy: false});
      const planned = buildReadyQueue(candidates, schedulerState()).assignments;
      if (!argv.includes("--apply")) { json({status: "planned", assignments: planned}); return 0; }
      assertMutationRuntime(context);
      const sessionName = option(argv, "--session"), parentPane = option(argv, "--parent-pane");
      if (!batchId || !sessionName || !parentPane) throw new Error("coordinator apply requires --batch, --session, and --parent-pane");
      assertBatchDispatchAuthorized(context.runtimeRoot, batchId, context.now().toISOString());
      if (process.env.HERDR_ENV !== "1") {
        throw new Error("coordinator apply requires HERDR_ENV=1 before allocating any attempt or lease");
      }
      const inspector = osProcessInspector();
      const client = herdrClient(shellHerdrExecutor({cwd: context.repositoryRoot, sessionName}), process.env);
      if (!client.findPane(sessionName, parentPane)) {
        throw new Error(`reviewed parent pane is absent from the named HerdR session: ${parentPane}`);
      }
      const effects = createCoordinatorEffects({runtimeRoot: context.runtimeRoot, batchId,
        coordinatorInstanceId: option(argv, "--instance") ?? "coord-cli", inspector, now: context.now,
        candidates: () => candidates, schedulerState,
        dispatch: (assignments) => {
          const dispatched = dispatchHerdrAssignments({client, reviewedSessionName: sessionName, parentPaneId: parentPane,
            assignments: assignments.map((assignment) => {
            const lease = showLease(context.runtimeRoot, assignment.resource_id)!;
            return {name: `${assignment.presentation_id}-${assignment.target_milestone}`,
              prompt: buildAuthorPrompt({presentationId: assignment.presentation_id,
                canonicalRoot: `examples/${assignment.presentation_id}`, targetMilestone: assignment.target_milestone,
                attemptId: assignment.attempt_id, epoch: assignment.epoch,
                fencingTokenSha256: lease.fencing_token_sha256}, [])};
            })});
          for (let index = 0; index < assignments.length; index += 1) {
            const assignment = assignments[index]!;
            const paneId = dispatched[index]!.paneId;
            const pane = client.findPane(sessionName, paneId);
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

// Retain the production implementations in the built artifact while their
// fully effectful CLI adapters are completed in Tasks 6, 8, and 9.
export const PRODUCTION_ENTRYPOINTS = {runCoordinator, restoreCheckpoint, reconcilePublication, scaffoldAuthoring, createReviewPacket, verifyReviewDecision};

export async function dispatchComposedCommand(argv: string[], context: CommandContext): Promise<number | null> {
  const command = COMPOSED_COMMANDS.find((candidate) => candidate.family === argv[0]);
  if (!command) return null;
  const result = await command.run(argv.slice(1), context);
  return Number.isNaN(result) ? null : result;
}
