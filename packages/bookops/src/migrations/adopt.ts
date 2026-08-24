// Per-book baseline adoption: allocate a migration-verification attempt
// and immutable epoch, acquire the global book lease, rerun mechanically
// reproducible gates, store observations, accept only current observations
// under that attempt, create only justified checkpoints, project handoff v2
// last, and release the lease. A failed adoption stays registered and
// visibly blocked — never silently complete.
import { sha256Hex } from "../evidence/fingerprint.ts";
import { canonicalJson } from "../evidence/fingerprint.ts";
import { createAttempt, allocateEpoch, settleAttempt } from "../stores/epochs.ts";
import { createCheckpoint } from "../checkpoints/checkpoints.ts";
import { acquireResourceLease, assertLeaseAuthority, makeFencingToken, releaseResourceLease } from "../stores/leases.ts";
import { createBlocker, listBlockers } from "../domain/blockers.ts";
import type { ProcessInspector } from "../integrations/process-inspector.ts";
import { scanPresentation, type ScanResult, type ScanRunner } from "../evidence/scanner.ts";
import { storeObservation } from "../stores/observations.ts";
import { acceptObservationForAttempt } from "../evidence/observations.ts";
import { writeHandoffProjection } from "../views/handoff.ts";
import { milestoneRank } from "../evidence/invalidation.ts";
import { showLocalPresentation } from "../stores/registry.ts";
import { contractViolation } from "../domain/errors.ts";

const CHECKPOINTABLE_RANK = milestoneRank("source-frozen");

export interface AdoptBaselineInput {
  runtimeRoot: string;
  repositoryRoot: string;
  presentationId: string;
  workspaceRoot: string;
  workspaceRelativeRoot?: string;
  coordinatorInstanceId: string;
  batchId: string;
  inspector: ProcessInspector;
  runner: ScanRunner;
  now: () => Date;
}

export interface AdoptionReport {
  presentationId: string;
  status: "adopted" | "blocked";
  milestone: string | null;
  attemptId: string;
  epoch: number;
  observationId: string;
  acceptanceEventId: string | null;
  blockerId: string | null;
  checkpointCreated: boolean;
  handoffWritten: boolean;
  reusedBlocker?: boolean;
}

function blockerFingerprint(scan: ScanResult): string {
  return sha256Hex(canonicalJson({
    gate_id: scan.gate_id,
    proven_milestone: scan.proven_milestone,
    findings: scan.findings,
  }));
}

export function adoptBaseline(input: AdoptBaselineInput): AdoptionReport {
  const {runtimeRoot, repositoryRoot, presentationId, workspaceRoot, coordinatorInstanceId, batchId, inspector, runner, now} = input;
  const workspaceRelativeRoot = input.workspaceRelativeRoot ?? workspaceRoot.replace(/^.*[\\/]examples[\\/]/, "examples/");
  const resourceId = `book:${presentationId}`;

  if (showLocalPresentation(runtimeRoot, presentationId) === null) {
    throw contractViolation(
      `baseline adoption requires a registered presentation: ${presentationId}`,
    );
  }

  // A retry against the exact same first blocker is a read-only observation,
  // not a new execution attempt. Preserve the original attempt/epoch and
  // immutable blocker until the workspace produces different evidence.
  const existingBlockers = listBlockers(runtimeRoot, presentationId)
    .filter((blocker) => blocker.blocker_id.startsWith(`blk-adopt-${presentationId}-`));
  if (existingBlockers.length > 0) {
    const preflight = scanPresentation({
      repositoryRoot, presentationId, workspaceRoot, runner,
      now: () => now().toISOString(),
    });
    const fingerprint = blockerFingerprint(preflight);
    const existing = existingBlockers.find((blocker) =>
      blocker.gate_id === preflight.gate_id
      && blocker.blocked_artifact_fingerprint === fingerprint
      && typeof blocker.blocked_attempt_id === "string"
      && Number.isSafeInteger(blocker.blocked_epoch));
    if (existing) {
      return {
        presentationId,
        status: "blocked",
        milestone: preflight.proven_milestone,
        attemptId: existing.blocked_attempt_id!,
        epoch: existing.blocked_epoch!,
        observationId: existing.blocked_observation_id ?? preflight.observation_id,
        acceptanceEventId: null,
        blockerId: existing.blocker_id,
        checkpointCreated: false,
        handoffWritten: false,
        reusedBlocker: true,
      };
    }
  }

  // Real verification attempt + immutable epoch + global book lease before
  // any acceptance or projection write.
  const attemptId = `attempt-migration-${presentationId}-${sha256Hex(canonicalJson({at: now().toISOString()})).slice(0, 8)}`;
  createAttempt(runtimeRoot, {
    attempt_id: attemptId,
    resource_id: resourceId,
    batch_id: batchId,
    presentation_id: presentationId,
    purpose: "migration-verification",
    state: "allocated",
    created_at: now().toISOString(),
    settled_at: null,
  });
  const epoch = allocateEpoch(runtimeRoot, {resource_id: resourceId, attempt_id: attemptId, allocated_at: now().toISOString()});
  const fencingToken = makeFencingToken({attemptId, epoch});
  acquireResourceLease({
    runtimeRoot,
    lease: {
      resource_id: resourceId, batch_id: batchId, presentation_id: presentationId,
      attempt_id: attemptId, epoch, fencing_token_sha256: fencingToken,
      coordinator_instance_id: coordinatorInstanceId, herdr: null, milestone: null,
      allowed_root: workspaceRelativeRoot, acquired_at: now().toISOString(),
      expires_at: new Date(now().getTime() + 60_000).toISOString(),
    },
    inspector,
  });
  const authority = {
    resource_id: resourceId,
    coordinator_instance_id: coordinatorInstanceId,
    attempt_id: attemptId,
    epoch,
    fencing_token_sha256: fencingToken,
  };

  const scan = scanPresentation({
    repositoryRoot, presentationId, workspaceRoot, runner, now: () => now().toISOString(),
  });
  storeObservation(runtimeRoot, {...scan});

  const report: AdoptionReport = {
    presentationId,
    status: "blocked",
    milestone: scan.proven_milestone,
    attemptId,
    epoch,
    observationId: scan.observation_id,
    acceptanceEventId: null,
    blockerId: null,
    checkpointCreated: false,
    handoffWritten: false,
  };

  let terminalState: "settled" | "quarantined" = "quarantined";
  try {
    if (scan.status === "failed" && scan.proven_milestone === null) {
      // Nothing proven: the book stays registered and visibly blocked with
      // its first exact blocker — a truthful adoption outcome, not a failure
      // of the migration.
      const blockerId = `blk-adopt-${presentationId}-${scan.gate_id}`.replace(/[^\w.-]/g, "-");
      createBlocker(runtimeRoot, {
        blocker_id: blockerId,
        presentation_id: presentationId,
        resource_id: resourceId,
        resolver_class: "editorial-work",
        reason: scan.findings[0]?.detail ?? `first invalid transition at ${scan.gate_id}`,
        unblock_evidence_sha256: blockerFingerprint(scan),
        gate_id: scan.gate_id,
        blocked_observation_id: scan.observation_id,
        blocked_artifact_fingerprint: blockerFingerprint(scan),
        blocked_attempt_id: attemptId,
        blocked_epoch: epoch,
        minimum_milestone: scan.gate_id,
        created_at: now().toISOString(),
        lease_retained: false,
      });
      report.blockerId = blockerId;
      terminalState = "settled";
      return report;
    }

    // Accept only the current observation under this attempt.
    const accepted = acceptObservationForAttempt({
      runtimeRoot,
      repositoryRoot,
      observation: scan,
      fresh: scan,
      authority: {...authority, batch_id: batchId},
      now: now(),
    });
    report.acceptanceEventId = accepted.event_id;
    report.status = "adopted";

    // Checkpoints only as justified by the proven current milestone.
    if (milestoneRank(scan.proven_milestone) >= CHECKPOINTABLE_RANK) {
      createCheckpoint({
        runtimeRoot, workspaceRoot, presentationId,
        stage: scan.proven_milestone === null ? "source-frozen" : nearestCheckpointStage(scan.proven_milestone),
        restorable: true,
        operationId: attemptId,
        createdAt: now().toISOString(),
      });
      report.checkpointCreated = true;
    }

    // Handoff v2 and views are written last.
    writeHandoffProjection({
      runtimeRoot,
      presentationId,
      workspaceRoot,
      workspaceRelativeRoot,
      milestone: scan.proven_milestone ?? "mapped",
      acceptedObservationIds: [scan.observation_id],
      acceptanceEventIds: [accepted.event_id],
      checkpointId: null,
      authority: {...authority, batch_id: batchId},
      blockers: [],
      nextTransition: nextTransition(scan.proven_milestone),
      decoderBindingSha256: null,
      publicationReference: null,
      implementationVersion: "bookops 0.1.0",
      generatedAt: now().toISOString(),
    });
    report.handoffWritten = true;
    terminalState = "settled";
    return report;
  } finally {
    releaseResourceLease(runtimeRoot, authority);
    settleAttempt(
      runtimeRoot,
      attemptId,
      terminalState,
      now().toISOString(),
      terminalState === "settled"
        ? `baseline adoption ${report.status}`
        : "baseline adoption failed before a durable outcome",
    );
  }
}


function nearestCheckpointStage(milestone: string): "source-frozen" | "graph-approved" | "sections-authored" | "private-authoring-complete" | "release-eligible" {
  switch (milestone) {
    case "mapped":
    case "gap-accepted":
      return "source-frozen";
    case "graph-approved":
      return "graph-approved";
    case "sections-authored":
    case "rendered":
      return "sections-authored";
    case "decoder-accepted":
    case "private-authoring-complete":
      return "private-authoring-complete";
    default:
      return "release-eligible";
  }
}

function nextTransition(milestone: string | null): string {
  const order = ["mapped", "gap-accepted", "graph-approved", "sections-authored", "rendered", "decoder-accepted", "private-authoring-complete", "release-eligible"];
  const index = milestone === null ? -1 : order.indexOf(milestone);
  return order[index + 1] ?? "release-eligible";
}
