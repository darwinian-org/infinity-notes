import {createHash} from "node:crypto";
import {buildReadyQueue, type SchedulerCandidate, type SchedulerState} from "./scheduler.ts";
import type {TickEffects, Assignment} from "./tick.ts";
import type {ProcessInspector} from "../integrations/process-inspector.ts";
import {allocateEpoch, createAttempt, listAttempts, markAttemptVerified} from "../stores/epochs.ts";
import {acquireResourceLease, listLeases, makeFencingToken, renewResourceLease} from "../stores/leases.ts";
import {reconcileRuntime} from "./reconcile.ts";
import {classifyPane, type HerdrSnapshot} from "../integrations/herdr/contracts.ts";
import {showCoordinatorOwnership} from "./ownership.ts";

export interface CoordinatorEffectsInput {
  runtimeRoot: string;
  batchId: string;
  coordinatorInstanceId: string;
  inspector: ProcessInspector;
  now: () => Date;
  candidates: () => SchedulerCandidate[];
  schedulerState: () => SchedulerState;
  dispatch(assignments: Assignment[]): Promise<void> | void;
  regenerate(): Promise<void> | void;
  agentSnapshot?: () => HerdrSnapshot;
}

export function createCoordinatorEffects(input: CoordinatorEffectsInput): TickEffects {
  return {
    async reconcileCommittedOperations() {
      const report = await reconcileRuntime(input.runtimeRoot, {replayOperation(operation) {
        if (operation.state === "committed") {
          throw new Error(`operation ${operation.operation_id} requires its ${operation.operation_type} replay adapter`);
        }
      }});
      if (report.unhealthyChains.length > 0 || report.quarantinedCheckpoints.length > 0) {
        throw new Error(`runtime reconciliation found unsafe history: ${report.unhealthyChains[0]?.detail ?? report.quarantinedCheckpoints[0]}`);
      }
    },
    inspectOwnershipAndProcesses: () => {
      const ownership = showCoordinatorOwnership(input.runtimeRoot);
      if (ownership === null) return {liveCoordinators: 0, ambiguousPriorWriter: false};
      const live = input.inspector.isAlive({pid: ownership.pid, processStartedAt: ownership.process_started_at});
      return {liveCoordinators: live ? 1 : 0,
        ambiguousPriorWriter: ownership.coordinator_instance_id !== input.coordinatorInstanceId || !live};
    },
    fenceOrRecoverAmbiguity() {},
    verifySettledAttempts() {
      if (!input.agentSnapshot) return;
      const snapshot = input.agentSnapshot();
      for (const attempt of listAttempts(input.runtimeRoot)) {
        if (attempt.batch_id !== input.batchId || attempt.state !== "allocated") continue;
        const lease = listLeases(input.runtimeRoot).find((candidate) => candidate.attempt_id === attempt.attempt_id);
        const identity = lease?.herdr as {agent_session_id?: string; pane_id?: string} | null | undefined;
        if (!lease || !identity?.agent_session_id || !identity.pane_id) continue;
        const pane = snapshot.panes.find((candidate) => candidate.session_id === identity.agent_session_id
          && candidate.pane_id === identity.pane_id);
        if (classifyPane(pane).kind === "settled-awaiting-verification") {
          markAttemptVerified(input.runtimeRoot, String(attempt.attempt_id));
        }
      }
    },
    renewExactLeases: () => {
      const renewals = [] as Array<{resource_id: string; renewed_until: string | null; reason?: string}>;
      for (const lease of listLeases(input.runtimeRoot)) {
        if (lease.batch_id !== input.batchId || lease.coordinator_instance_id !== input.coordinatorInstanceId) continue;
        const identity = lease.herdr as {pid?: number; process_started_at?: string} | null;
        if (!identity || typeof identity.pid !== "number" || typeof identity.process_started_at !== "string") {
          renewals.push({resource_id: lease.resource_id, renewed_until: null, reason: "no exact HerdR process identity"});
          continue;
        }
        if (!input.inspector.isAlive({pid: identity.pid, processStartedAt: identity.process_started_at})) {
          renewals.push({resource_id: lease.resource_id, renewed_until: null, reason: "recorded HerdR process is absent"});
          continue;
        }
        const until = new Date(input.now().getTime() + 120_000).toISOString();
        renewResourceLease(input.runtimeRoot, {resource_id: lease.resource_id,
          coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
          epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256}, {until});
        renewals.push({resource_id: lease.resource_id, renewed_until: until});
      }
      return renewals;
    },
    deriveReadyQueue: () => {
      const candidates = input.candidates();
      const attempts = listAttempts(input.runtimeRoot);
      const candidatesByPresentation = new Map(candidates.map((candidate) => [candidate.presentationId, candidate]));
      const leasesByAttempt = new Map(listLeases(input.runtimeRoot).map((lease) => [lease.attempt_id, lease]));
      const pendingDispatches = attempts
        .filter((attempt) => attempt.batch_id === input.batchId && attempt.state === "allocated")
        .map((attempt) => ({attempt, lease: leasesByAttempt.get(attempt.attempt_id),
          candidate: candidatesByPresentation.get(String(attempt.presentation_id))}))
        .filter(({lease, candidate}) => lease?.coordinator_instance_id === input.coordinatorInstanceId
          && lease.herdr === null && Boolean(lease.milestone) && Boolean(candidate))
        .sort((left, right) => String(left.attempt.presentation_id).localeCompare(String(right.attempt.presentation_id)))
        .slice(0, 4)
        .map(({attempt, lease}, index) => ({presentation_id: String(attempt.presentation_id),
          resource_id: String(attempt.resource_id), target_milestone: String(lease!.milestone),
          attempt_id: String(attempt.attempt_id), epoch: lease!.epoch,
          slot: `author-${index + 1}` as Assignment["slot"]}));
      if (pendingDispatches.length > 0) return pendingDispatches;
      const active = new Set(attempts
        .filter((attempt) => attempt.batch_id === input.batchId
          && (attempt.state === "allocated" || attempt.state === "verified"))
        .map((attempt) => String(attempt.presentation_id)));
      const {assignments} = buildReadyQueue(candidates.filter((candidate) => !active.has(candidate.presentationId)), input.schedulerState());
      return assignments.map((assignment, index) => {
        const attemptId = `attempt-${createHash("sha256").update(JSON.stringify({
          batch: input.batchId, presentation: assignment.presentationId,
          milestone: assignment.targetMilestone, at: input.now().toISOString(), index,
        })).digest("hex").slice(0, 20)}`;
        createAttempt(input.runtimeRoot, {
          attempt_id: attemptId, resource_id: assignment.resourceId, batch_id: input.batchId,
          presentation_id: assignment.presentationId, purpose: `author-${assignment.targetMilestone}`,
          state: "allocated", created_at: input.now().toISOString(), settled_at: null,
        });
        const epoch = allocateEpoch(input.runtimeRoot, {
          resource_id: assignment.resourceId, attempt_id: attemptId, allocated_at: input.now().toISOString(),
        });
        const fencingTokenSha256 = makeFencingToken({attemptId, epoch, coordinator: input.coordinatorInstanceId});
        acquireResourceLease({runtimeRoot: input.runtimeRoot, inspector: input.inspector, lease: {
          resource_id: assignment.resourceId, batch_id: input.batchId,
          presentation_id: assignment.presentationId, attempt_id: attemptId, epoch,
          fencing_token_sha256: fencingTokenSha256, coordinator_instance_id: input.coordinatorInstanceId,
          herdr: null, milestone: assignment.targetMilestone,
          allowed_root: `examples/${assignment.presentationId}`,
          acquired_at: input.now().toISOString(),
          expires_at: new Date(input.now().getTime() + 120_000).toISOString(),
        }});
        return {presentation_id: assignment.presentationId, resource_id: assignment.resourceId,
          target_milestone: assignment.targetMilestone, attempt_id: attemptId, epoch, slot: assignment.slot};
      });
    },
    dispatchAuthorizedWork: input.dispatch,
    regenerateProjections: input.regenerate,
  };
}
