// Reviewed checkpoint restoration boundary. Planning records the exact
// checkpoint and current workspace fingerprints; apply creates a dedicated
// recovery attempt/epoch and restores only under its fenced book lease.
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {checkpointDirectory, verifyCheckpoint} from "./checkpoints.ts";
import {forensicInventory, restoreCheckpoint, type ForensicEntry} from "./restore.ts";
import {allocateEpoch, createAttempt, settleAttempt} from "../stores/epochs.ts";
import {acquireResourceLease, makeFencingToken, releaseResourceLease} from "../stores/leases.ts";
import type {ProcessInspector} from "../integrations/process-inspector.ts";
import {showBatch} from "../stores/batches.ts";
import {appendEvent, eventContentHash, verifyChain} from "../stores/events.ts";

export interface CheckpointRestorePlan {
  schema_version: 1;
  kind: "checkpoint/restore-plan";
  presentation_id: string;
  workspace_root: string;
  checkpoint_id: string;
  checkpoint_manifest_sha256: string;
  batch_id: string;
  coordinator_instance_id: string;
  selected_paths: string[];
  expected_current_entries: ForensicEntry[];
  planned_at: string;
}

export function planCheckpointRestore(input: {
  runtimeRoot: string;
  workspaceRoot: string;
  presentationId: string;
  checkpointId: string;
  batchId: string;
  coordinatorInstanceId: string;
  plannedAt: string;
}): CheckpointRestorePlan {
  const batch = showBatch(input.runtimeRoot, input.batchId);
  if (!batch || batch.status !== "open" || !(batch.presentations as string[]).includes(input.presentationId)) {
    throw new Error("checkpoint restore requires an open batch containing the presentation");
  }
  const directory = checkpointDirectory(input.runtimeRoot, input.presentationId, input.checkpointId);
  const verified = verifyCheckpoint(directory);
  if (verified.problems.length > 0 || !verified.manifest.restorable) {
    throw new Error(`checkpoint is not fully verified and restorable: ${verified.problems[0]?.detail ?? "identity-only"}`);
  }
  if (verified.manifest.presentation_id !== input.presentationId
    || verified.manifest.checkpoint_id !== input.checkpointId) {
    throw new Error("checkpoint identity binding mismatch");
  }
  const expected = [...forensicInventory(resolve(input.workspaceRoot), verified.manifest).values()]
    .sort((left, right) => left.path.localeCompare(right.path));
  return {schema_version: 1, kind: "checkpoint/restore-plan", presentation_id: input.presentationId,
    workspace_root: `examples/${input.presentationId}`, checkpoint_id: input.checkpointId,
    checkpoint_manifest_sha256: sha256Hex(canonicalJson(verified.manifest)), batch_id: input.batchId,
    coordinator_instance_id: input.coordinatorInstanceId,
    selected_paths: verified.manifest.entries.filter((entry) => entry.representation === "copy")
      .map((entry) => entry.path).sort(), expected_current_entries: expected, planned_at: input.plannedAt};
}

function validatePlan(plan: CheckpointRestorePlan, input: {
  presentationId: string;
  checkpointId: string;
  batchId: string;
  coordinatorInstanceId: string;
}): void {
  if (plan.schema_version !== 1 || plan.kind !== "checkpoint/restore-plan"
    || plan.presentation_id !== input.presentationId || plan.workspace_root !== `examples/${input.presentationId}`
    || plan.checkpoint_id !== input.checkpointId || plan.batch_id !== input.batchId
    || plan.coordinator_instance_id !== input.coordinatorInstanceId
    || !Array.isArray(plan.selected_paths) || !Array.isArray(plan.expected_current_entries)
    || Number.isNaN(Date.parse(plan.planned_at))) {
    throw new Error("reviewed checkpoint restore plan does not match the requested recovery");
  }
}

export function applyCheckpointRestore(input: {
  runtimeRoot: string;
  workspaceRoot: string;
  presentationId: string;
  checkpointId: string;
  batchId: string;
  coordinatorInstanceId: string;
  plan: CheckpointRestorePlan;
  inspector: ProcessInspector;
  now: () => Date;
}): {status: "restored"; presentation_id: string; attempt_id: string; epoch: number; restored_paths: string[]; event_id: string} {
  validatePlan(input.plan, input);
  const current = planCheckpointRestore({...input, plannedAt: input.plan.planned_at});
  if (current.checkpoint_manifest_sha256 !== input.plan.checkpoint_manifest_sha256
    || canonicalJson(current.expected_current_entries) !== canonicalJson(input.plan.expected_current_entries)
    || canonicalJson(current.selected_paths) !== canonicalJson(input.plan.selected_paths)) {
    throw new Error("checkpoint restore plan drifted from the checkpoint or current workspace");
  }
  const chain = verifyChain(input.runtimeRoot, `presentations/${input.presentationId}`);
  if (chain.problems.length > 0) throw new Error(`checkpoint restore requires a healthy event chain: ${chain.problems[0]?.detail}`);
  const planSha = sha256Hex(canonicalJson(input.plan));
  const attemptId = `attempt-restore-${input.presentationId}-${planSha.slice(0, 12)}`;
  const resourceId = `book:${input.presentationId}`;
  createAttempt(input.runtimeRoot, {attempt_id: attemptId, resource_id: resourceId,
    batch_id: input.batchId, presentation_id: input.presentationId, purpose: "checkpoint-restore",
    state: "allocated", created_at: input.now().toISOString(), settled_at: null});
  const epoch = allocateEpoch(input.runtimeRoot, {resource_id: resourceId, attempt_id: attemptId,
    allocated_at: input.now().toISOString()});
  const token = makeFencingToken({attemptId, epoch, planSha});
  let leaseAcquired = false;
  let restored = false;
  try {
    acquireResourceLease({runtimeRoot: input.runtimeRoot, inspector: input.inspector, lease: {
      resource_id: resourceId, batch_id: input.batchId, presentation_id: input.presentationId,
      attempt_id: attemptId, epoch, fencing_token_sha256: token,
      coordinator_instance_id: input.coordinatorInstanceId, herdr: null,
      milestone: "checkpoint-restore", allowed_root: `examples/${input.presentationId}`,
      acquired_at: input.now().toISOString(), expires_at: new Date(input.now().getTime() + 120_000).toISOString(),
    }});
    leaseAcquired = true;
    const report = restoreCheckpoint({runtimeRoot: input.runtimeRoot, workspaceRoot: resolve(input.workspaceRoot),
      checkpointDirectory: checkpointDirectory(input.runtimeRoot, input.presentationId, input.checkpointId),
      authority: {resource_id: resourceId, coordinator_instance_id: input.coordinatorInstanceId,
        attempt_id: attemptId, epoch, fencing_token_sha256: token},
      expectedCurrentEntries: new Map(input.plan.expected_current_entries.map((entry) => [entry.path, entry])),
      selectedPaths: input.plan.selected_paths});
    const recordedAt = input.now().toISOString();
    const eventId = createHash("sha256").update(canonicalJson({attemptId, epoch,
      checkpoint: input.checkpointId, recordedAt})).digest("hex");
    appendEvent(input.runtimeRoot, {event_id: eventId, scope_id: `presentations/${input.presentationId}`,
      predecessor_id: chain.head?.event_id ?? null,
      predecessor_sha256: chain.head ? eventContentHash(chain.head) : null,
      payload_type: "checkpoint-restored", payload: {checkpoint_id: input.checkpointId,
        attempt_id: attemptId, epoch, restored_paths: report.restoredPaths}, recorded_at: recordedAt});
    restored = true;
    return {status: "restored", presentation_id: input.presentationId, attempt_id: attemptId,
      epoch, restored_paths: report.restoredPaths, event_id: eventId};
  } finally {
    if (leaseAcquired) releaseResourceLease(input.runtimeRoot, {resource_id: resourceId,
      coordinator_instance_id: input.coordinatorInstanceId, attempt_id: attemptId,
      epoch, fencing_token_sha256: token});
    settleAttempt(input.runtimeRoot, attemptId, restored ? "settled" : "quarantined",
      input.now().toISOString(), restored ? `checkpoint ${input.checkpointId} restored` : "checkpoint restore failed");
  }
}
