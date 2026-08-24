// Fenced authoring settlement. An agent report is only a bounded claim; the
// canonical milestone oracle is rerun before any observation is accepted.
import {resolve} from "node:path";
import {assertAuthoringReport, type PromptAssignment} from "./prompts.ts";
import {showAttempt, settleAttempt} from "../stores/epochs.ts";
import {releaseResourceLease, showLease} from "../stores/leases.ts";
import {scanPresentation, type ScanRunner, type ScanResult} from "../evidence/scanner.ts";
import {acceptObservationForAttempt} from "../evidence/observations.ts";
import {milestoneRank} from "../evidence/invalidation.ts";
import {listActiveBlockers, resolveBlockerFromObservation} from "../domain/blockers.ts";
import {writeHandoffProjection} from "../views/handoff.ts";

type RecordValue = Record<string, any>;

export interface AssignmentSettlementInput {
  runtimeRoot: string;
  repositoryRoot: string;
  workspaceRoot: string;
  presentationId: string;
  attemptId: string;
  report: unknown;
  coordinatorInstanceId: string;
  now?: () => Date;
  runner?: ScanRunner;
}

function assignmentState(input: AssignmentSettlementInput): {
  attempt: RecordValue;
  lease: NonNullable<ReturnType<typeof showLease>>;
  assignment: PromptAssignment;
} {
  const attempt = showAttempt(input.runtimeRoot, input.attemptId);
  if (!attempt) throw new Error(`unknown assignment attempt: ${input.attemptId}`);
  if (attempt.presentation_id !== input.presentationId) throw new Error("assignment presentation binding mismatch");
  if (attempt.state !== "allocated" && attempt.state !== "verified") {
    throw new Error(`assignment ${input.attemptId} is already terminal as ${String(attempt.state)}`);
  }
  const resourceId = String(attempt.resource_id);
  const lease = showLease(input.runtimeRoot, resourceId);
  if (!lease || lease.attempt_id !== input.attemptId || lease.presentation_id !== input.presentationId) {
    throw new Error("assignment settlement requires its exact held book lease");
  }
  if (lease.coordinator_instance_id !== input.coordinatorInstanceId) {
    throw new Error("assignment settlement coordinator binding mismatch");
  }
  if (!lease.milestone) throw new Error("assignment lease has no target milestone");
  const assignment: PromptAssignment = {
    presentationId: input.presentationId,
    canonicalRoot: `examples/${input.presentationId}`,
    targetMilestone: lease.milestone,
    attemptId: input.attemptId,
    epoch: lease.epoch,
    fencingTokenSha256: lease.fencing_token_sha256,
  };
  assertAuthoringReport(input.report, assignment);
  return {attempt, lease, assignment};
}

export function planAuthoringAssignmentSettlement(input: AssignmentSettlementInput): {
  status: "planned";
  attempt_id: string;
  target_milestone: string;
  observation: ScanResult;
} {
  const {assignment} = assignmentState(input);
  const observation = scanPresentation({repositoryRoot: input.repositoryRoot,
    presentationId: input.presentationId, workspaceRoot: resolve(input.workspaceRoot),
    ...(input.runner ? {runner: input.runner} : {}), now: () => (input.now ?? (() => new Date()))().toISOString()});
  const claimed = (input.report as RecordValue).milestone_claimed;
  if (claimed !== observation.proven_milestone) {
    throw new Error(`authoring report milestone claim ${String(claimed)} disagrees with canonical ${String(observation.proven_milestone)}`);
  }
  if (milestoneRank(observation.proven_milestone) < milestoneRank(assignment.targetMilestone)) {
    throw new Error(`canonical evidence does not reach ${assignment.targetMilestone}`);
  }
  return {status: "planned", attempt_id: input.attemptId,
    target_milestone: assignment.targetMilestone, observation};
}

function nextTransition(milestone: string | null): string {
  const ordered = ["mapped", "gap-accepted", "graph-approved", "sections-authored", "rendered",
    "decoder-accepted", "private-authoring-complete", "release-eligible"];
  const index = milestone === null ? -1 : ordered.indexOf(milestone);
  return ordered[index + 1] ?? "publication-authorization";
}

export function settleAuthoringAssignment(input: AssignmentSettlementInput): {
  status: "settled";
  attempt_id: string;
  milestone: string;
  observation_id: string;
  acceptance_event_id: string;
} {
  const now = input.now ?? (() => new Date());
  const planned = planAuthoringAssignmentSettlement({...input, now});
  const {attempt, lease} = assignmentState(input);
  let terminalReason = "assignment settlement failed after canonical acceptance began";
  try {
    const accepted = acceptObservationForAttempt({runtimeRoot: input.runtimeRoot,
      repositoryRoot: input.repositoryRoot, observation: planned.observation, fresh: planned.observation,
      authority: {resource_id: lease.resource_id, coordinator_instance_id: lease.coordinator_instance_id,
        batch_id: lease.batch_id, attempt_id: lease.attempt_id, epoch: lease.epoch,
        fencing_token_sha256: lease.fencing_token_sha256}, now: now()});
    for (const blocker of listActiveBlockers(input.runtimeRoot, input.presentationId)) {
      if (blocker.minimum_milestone
        && milestoneRank(planned.observation.proven_milestone) >= milestoneRank(blocker.minimum_milestone)) {
        resolveBlockerFromObservation({runtimeRoot: input.runtimeRoot, blocker,
          observation: planned.observation, scopeId: `presentations/${input.presentationId}`,
          predecessor: null, recordedAt: now().toISOString()});
      }
    }
    writeHandoffProjection({runtimeRoot: input.runtimeRoot, presentationId: input.presentationId,
      workspaceRoot: resolve(input.workspaceRoot), workspaceRelativeRoot: `examples/${input.presentationId}`,
      milestone: planned.observation.proven_milestone!, acceptedObservationIds: [planned.observation.observation_id],
      acceptanceEventIds: [accepted.event_id], checkpointId: null,
      authority: {resource_id: lease.resource_id, coordinator_instance_id: lease.coordinator_instance_id,
        batch_id: lease.batch_id, attempt_id: lease.attempt_id, epoch: lease.epoch,
        fencing_token_sha256: lease.fencing_token_sha256},
      blockers: listActiveBlockers(input.runtimeRoot, input.presentationId).map((blocker) => blocker.blocker_id),
      nextTransition: nextTransition(planned.observation.proven_milestone), decoderBindingSha256: null,
      publicationReference: null, implementationVersion: "bookops 0.1.0", generatedAt: now().toISOString()});
    terminalReason = `canonical milestone ${planned.observation.proven_milestone} accepted`;
    return {status: "settled", attempt_id: input.attemptId,
      milestone: planned.observation.proven_milestone!, observation_id: planned.observation.observation_id,
      acceptance_event_id: accepted.event_id};
  } finally {
    releaseResourceLease(input.runtimeRoot, {resource_id: lease.resource_id,
      coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
      epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256});
    settleAttempt(input.runtimeRoot, String(attempt.attempt_id),
      terminalReason.startsWith("canonical milestone") ? "settled" : "quarantined",
      now().toISOString(), terminalReason);
  }
}

export function quarantineAuthoringAssignment(input: Omit<AssignmentSettlementInput, "runner">): {
  status: "quarantined";
  attempt_id: string;
} {
  const {attempt, lease} = assignmentState(input);
  const blockers = (input.report as RecordValue).blockers;
  if (!Array.isArray(blockers) || blockers.length === 0) {
    throw new Error("quarantine requires at least one bounded blocker in the exact assignment report");
  }
  releaseResourceLease(input.runtimeRoot, {resource_id: lease.resource_id,
    coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
    epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256});
  settleAttempt(input.runtimeRoot, String(attempt.attempt_id), "quarantined",
    (input.now ?? (() => new Date()))().toISOString(), `agent-reported blocker: ${String(blockers[0])}`);
  return {status: "quarantined", attempt_id: input.attemptId};
}
