// Fenced authoring settlement. An agent report is only a bounded claim; the
// canonical milestone oracle is rerun before any observation is accepted.
import {resolve} from "node:path";
import {assertAuthoringReport, type PromptAssignment} from "./prompts.ts";
import {showAttempt, settleAttempt} from "../stores/epochs.ts";
import {releaseResourceLease, showLease} from "../stores/leases.ts";
import {scanPresentation, type ScanRunner, type ScanResult} from "../evidence/scanner.ts";
import {acceptObservationForAttempt} from "../evidence/observations.ts";
import {milestoneRank} from "../evidence/invalidation.ts";
import {listActiveBlockers, resolveBlockerFromObservation, type BlockerRecord} from "../domain/blockers.ts";
import {writeHandoffProjection, type HandoffInput} from "../views/handoff.ts";
import {applyAgentVerificationProjection, planAgentVerification,
  restoreAgentVerificationProjection, type AgentVerificationMode,
  type AgentVerificationPlan} from "../verifications/agent.ts";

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
  effects?: Partial<AssignmentSettlementEffects>;
}

interface AssignmentSettlementEffects {
  listActiveBlockers(runtimeRoot: string, presentationId?: string): BlockerRecord[];
  resolveBlockerFromObservation(input: Parameters<typeof resolveBlockerFromObservation>[0]): void;
  writeHandoffProjection(input: HandoffInput): Record<string, unknown>;
}

const DEFAULT_SETTLEMENT_EFFECTS: AssignmentSettlementEffects = {
  listActiveBlockers,
  resolveBlockerFromObservation,
  writeHandoffProjection,
};

const verificationMode = (milestone: string): AgentVerificationMode | null =>
  milestone === "gap-accepted" ? "coverage" : milestone === "decoder-accepted" ? "decoder" : null;

function verificationPlan(input: AssignmentSettlementInput, assignment: PromptAssignment): AgentVerificationPlan | null {
  const mode = verificationMode(assignment.targetMilestone);
  if (!mode) return null;
  return planAgentVerification({mode, bookRoot: resolve(input.workspaceRoot),
    inputPath: resolve(input.workspaceRoot, "book-build", `${mode}-verification.json`),
    authority: {attemptId: assignment.attemptId, epoch: assignment.epoch},
    now: (input.now ?? (() => new Date()))()});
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
  observation: ScanResult | null;
  verification_projection: null | {mode: AgentVerificationMode; target_path: string; before_sha256: string; after_sha256: string};
} {
  const {assignment} = assignmentState(input);
  const verification = verificationPlan(input, assignment);
  if (verification) {
    return {status: "planned", attempt_id: input.attemptId, target_milestone: assignment.targetMilestone,
      observation: null, verification_projection: {mode: verification.mode, target_path: verification.targetPath,
        before_sha256: verification.beforeSha256, after_sha256: verification.afterSha256}};
  }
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
    target_milestone: assignment.targetMilestone, observation, verification_projection: null};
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
  reconciliation_warnings: string[];
} {
  const now = input.now ?? (() => new Date());
  const {attempt, lease, assignment} = assignmentState(input);
  const agentPlan = verificationPlan({...input, now}, assignment);
  const planned = agentPlan ? null : planAuthoringAssignmentSettlement({...input, now});
  let terminalReason = "assignment settlement failed after canonical acceptance began";
  let projection: ReturnType<typeof applyAgentVerificationProjection> | null = null;
  let acceptanceCommitted = false;
  const effects = {...DEFAULT_SETTLEMENT_EFFECTS, ...input.effects};
  try {
    if (agentPlan) projection = applyAgentVerificationProjection({bookRoot: resolve(input.workspaceRoot), plan: agentPlan});
    const observation = agentPlan
      ? scanPresentation({repositoryRoot: input.repositoryRoot, presentationId: input.presentationId,
        workspaceRoot: resolve(input.workspaceRoot), ...(input.runner ? {runner: input.runner} : {}),
        now: () => now().toISOString()})
      : planned!.observation!;
    const claimed = (input.report as RecordValue).milestone_claimed;
    if (claimed !== observation.proven_milestone) {
      throw new Error(`authoring report milestone claim ${String(claimed)} disagrees with canonical ${String(observation.proven_milestone)}`);
    }
    if (milestoneRank(observation.proven_milestone) < milestoneRank(assignment.targetMilestone)) {
      throw new Error(`canonical evidence does not reach ${assignment.targetMilestone}`);
    }
    const accepted = acceptObservationForAttempt({runtimeRoot: input.runtimeRoot,
      repositoryRoot: input.repositoryRoot, observation, fresh: observation,
      authority: {resource_id: lease.resource_id, coordinator_instance_id: lease.coordinator_instance_id,
        batch_id: lease.batch_id, attempt_id: lease.attempt_id, epoch: lease.epoch,
        fencing_token_sha256: lease.fencing_token_sha256}, now: now()});
    acceptanceCommitted = true;
    terminalReason = `canonical milestone ${observation.proven_milestone} accepted`;
    const reconciliationWarnings: string[] = [];
    let activeBlockers: BlockerRecord[] = [];
    try {
      activeBlockers = effects.listActiveBlockers(input.runtimeRoot, input.presentationId);
    } catch (error) {
      reconciliationWarnings.push(`blocker inventory requires reconciliation: ${(error as Error).message}`);
    }
    for (const blocker of activeBlockers) {
      if (blocker.minimum_milestone
        && milestoneRank(observation.proven_milestone) >= milestoneRank(blocker.minimum_milestone)) {
        try {
          effects.resolveBlockerFromObservation({runtimeRoot: input.runtimeRoot, blocker,
            observation, scopeId: `presentations/${input.presentationId}`,
            predecessor: null, recordedAt: now().toISOString()});
        } catch (error) {
          reconciliationWarnings.push(`blocker ${blocker.blocker_id} requires reconciliation: ${(error as Error).message}`);
        }
      }
    }
    let remainingBlockers = activeBlockers.map((blocker) => blocker.blocker_id);
    try {
      remainingBlockers = effects.listActiveBlockers(input.runtimeRoot, input.presentationId)
        .map((blocker) => blocker.blocker_id);
    } catch (error) {
      reconciliationWarnings.push(`post-acceptance blocker inventory requires reconciliation: ${(error as Error).message}`);
    }
    try {
      effects.writeHandoffProjection({runtimeRoot: input.runtimeRoot, presentationId: input.presentationId,
        workspaceRoot: resolve(input.workspaceRoot), workspaceRelativeRoot: `examples/${input.presentationId}`,
        milestone: observation.proven_milestone!, acceptedObservationIds: [observation.observation_id],
        acceptanceEventIds: [accepted.event_id], checkpointId: null,
        authority: {resource_id: lease.resource_id, coordinator_instance_id: lease.coordinator_instance_id,
          batch_id: lease.batch_id, attempt_id: lease.attempt_id, epoch: lease.epoch,
          fencing_token_sha256: lease.fencing_token_sha256},
        blockers: remainingBlockers,
        nextTransition: nextTransition(observation.proven_milestone), decoderBindingSha256: null,
        publicationReference: null, implementationVersion: "bookops 0.1.0", generatedAt: now().toISOString()});
    } catch (error) {
      reconciliationWarnings.push(`handoff projection requires reconciliation: ${(error as Error).message}`);
    }
    return {status: "settled", attempt_id: input.attemptId,
      milestone: observation.proven_milestone!, observation_id: observation.observation_id,
      acceptance_event_id: accepted.event_id, reconciliation_warnings: reconciliationWarnings};
  } catch (error) {
    if (projection && !acceptanceCommitted) {
      restoreAgentVerificationProjection({bookRoot: resolve(input.workspaceRoot), projection});
    }
    if (acceptanceCommitted) terminalReason = "canonical milestone accepted; post-acceptance reconciliation failed";
    throw error;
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
