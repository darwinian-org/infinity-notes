// Schema-v2 handoff projection. Handoffs are coordinator-generated
// projections of current accepted evidence: the milestone is computed from
// canonical state, never read from the handoff itself, and generation
// requires a current book lease. Author-authored, copied, stale, or
// path-mismatched projections are refused.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord } from "../filesystem/durable-fs.ts";
import { HANDOFF, validateRecord } from "../domain/contracts.ts";
import { contractViolation } from "../domain/errors.ts";
import { artifactFingerprint } from "../evidence/fingerprint.ts";
import { assertLeaseAuthority } from "../stores/leases.ts";
import { verifyChain } from "../stores/events.ts";
import { listObservations } from "../stores/observations.ts";

const HANDOFF_WORKSPACE_PATHS = [
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/coverage-ledger.json",
  "book-build/claim-ledger.json",
  "book-build/thread-skeleton.json",
  "book-build/visual-inventory.json",
  "book-build/book-profile.json",
  "book-build/book-config.json",
];

export interface HandoffInput {
  runtimeRoot: string;
  presentationId: string;
  workspaceRoot: string;
  /** Repository-relative workspace root as registered (e.g. examples/book-x). */
  workspaceRelativeRoot: string;
  milestone: string;
  acceptedObservationIds: string[];
  acceptanceEventIds: string[];
  checkpointId: string | null;
  authority: {
    resource_id: string;
    coordinator_instance_id: string;
    batch_id: string;
    attempt_id: string;
    epoch: number;
    fencing_token_sha256: string;
  };
  blockers: string[];
  nextTransition: string;
  decoderBindingSha256: string | null;
  publicationReference: {release_id: string; closure_sha256: string} | null;
  implementationVersion: string;
  generatedAt: string;
}

export function handoffPath(workspaceRoot: string): string {
  return join(workspaceRoot, "book-build", "handoff.json");
}

export function buildHandoffProjection(input: HandoffInput): Record<string, unknown> {
  // The lease is required for the handoff write; reprojection after lease
  // release uses a bounded coordinator-owned projection attempt and a new
  // epoch (the caller allocates it before calling).
  assertLeaseAuthority(input.runtimeRoot, input.authority);

  // Every accepted observation must exist and every referenced acceptance
  // event must be part of a healthy presentation chain.
  const knownObservations = new Set(
    listObservations(input.runtimeRoot, input.presentationId).map(({id}) => id),
  );
  for (const observationId of input.acceptedObservationIds) {
    if (!knownObservations.has(observationId)) {
      throw contractViolation(`handoff references an unstored observation: ${observationId}`);
    }
  }
  const chain = verifyChain(input.runtimeRoot, `presentations/${input.presentationId}`);
  if (chain.problems.length > 0) {
    throw contractViolation(`cannot project a handoff onto an unhealthy event chain`);
  }

  const existing = HANDOFF_WORKSPACE_PATHS.filter((relative) =>
    existsSync(join(input.workspaceRoot, relative)));
  const fingerprint = artifactFingerprint({workspace: input.workspaceRoot, paths: existing});

  return {
    schema_version: 2,
    kind: "handoff",
    presentation_id: input.presentationId,
    workspace_root: input.workspaceRelativeRoot,
    artifact_fingerprint: fingerprint.digest,
    milestone: input.milestone,
    gate_observations: [...input.acceptedObservationIds].sort((l, r) => (l < r ? -1 : 1)),
    acceptance_event_ids: [...input.acceptanceEventIds].sort((l, r) => (l < r ? -1 : 1)),
    checkpoint_id: input.checkpointId,
    batch_id: input.authority.batch_id,
    attempt_id: input.authority.attempt_id,
    epoch: input.authority.epoch,
    blockers: [...input.blockers].sort((l, r) => (l < r ? -1 : 1)),
    next_transition: input.nextTransition,
    decoder_binding_sha256: input.decoderBindingSha256,
    publication_reference: input.publicationReference,
    implementation_version: input.implementationVersion,
    generated_at: input.generatedAt,
  };
}

export function writeHandoffProjection(input: HandoffInput): Record<string, unknown> {
  const projection = buildHandoffProjection(input);
  validateRecord(projection, HANDOFF);
  atomicReplaceRecord(handoffPath(input.workspaceRoot), projection);
  return projection;
}

export interface HandoffReconciliation {
  eligible: boolean;
  reason: string;
}

// Reconcile an arriving handoff against canonical paths without treating
// its milestone field as evidence.
export function reconcileHandoff({
  workspaceRoot, presentationId, expectedMilestone,
}: {
  workspaceRoot: string;
  presentationId: string;
  expectedMilestone: string;
}): HandoffReconciliation {
  const path = handoffPath(workspaceRoot);
  if (!existsSync(path)) {
    return {eligible: false, reason: "no handoff present (projection drift)"};
  }
  let record: Record<string, unknown>;
  try {
    record = JSON.parse(readFileSync(path, "utf8"));
    validateRecord(record, HANDOFF);
  } catch (error) {
    return {eligible: false, reason: `handoff is invalid or unsupported (${(error as Error).message.split("\n")[0]})`};
  }
  if (record.presentation_id !== presentationId) {
    return {eligible: false, reason: `handoff workspace mismatch (${String(record.presentation_id)} != ${presentationId})`};
  }
  const existing = HANDOFF_WORKSPACE_PATHS.filter((relative) =>
    existsSync(join(workspaceRoot, relative)));
  const fingerprint = artifactFingerprint({workspace: workspaceRoot, paths: existing});
  if (record.artifact_fingerprint !== fingerprint.digest) {
    return {eligible: false, reason: "handoff artifact fingerprint is stale"};
  }
  // The handoff's own milestone claim is never evidence: eligibility only
  // requires that the independently derived milestone matches.
  if (record.milestone !== expectedMilestone) {
    return {eligible: false, reason: `handoff milestone ${String(record.milestone)} disagrees with the derived milestone ${expectedMilestone}`};
  }
  return {eligible: true, reason: "current"};
}
