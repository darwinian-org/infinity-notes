import {createHash} from "node:crypto";
import {buildReadyQueue, type SchedulerCandidate, type SchedulerState} from "./scheduler.ts";
import type {TickEffects, Assignment} from "./tick.ts";
import type {ProcessInspector} from "../integrations/process-inspector.ts";
import {allocateEpoch, createAttempt} from "../stores/epochs.ts";
import {acquireResourceLease, makeFencingToken} from "../stores/leases.ts";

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
}

export function createCoordinatorEffects(input: CoordinatorEffectsInput): TickEffects {
  return {
    reconcileCommittedOperations() {},
    inspectOwnershipAndProcesses: () => ({liveCoordinators: 1, ambiguousPriorWriter: false}),
    fenceOrRecoverAmbiguity() {},
    verifySettledAttempts() {},
    renewExactLeases: () => [],
    deriveReadyQueue: () => {
      const {assignments} = buildReadyQueue(input.candidates(), input.schedulerState());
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
