// BookOps release integration. Publication is an external authority:
// BookOps accepts only immutable remote record references reconstructed
// through protected inspection, retains the local production lease, and
// projects release-incident-open on any ambiguous failure.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEvent, eventContentHash, verifyChain } from "../../stores/events.ts";
import { assertLeaseAuthority, acquireResourceLease, releaseResourceLease, makeFencingToken } from "../../stores/leases.ts";
import { createBlocker, listActiveBlockers } from "../../domain/blockers.ts";
import type { ProcessInspector } from "../process-inspector.ts";

// Minimal remote reference mirror of release-ops' closure reconstruction.
export interface RemoteReleaseReader {
  /** Full chain reconstruction; throws on incomplete/invalid chains. */
  reconstructClosure(releaseId: string): Promise<{
    releaseId: string;
    disposition: "live-verified" | "rollback-verified";
    closureSha256: string;
    planSha256: string;
  }>;
}

export interface PublicationOutcome {
  status: "live-verified" | "rollback-verified" | "release-incident-open";
  releaseId: string | null;
  closureSha256: string | null;
  incidentBlockerId: string | null;
}

export function workerRemoteReleaseReader(client: {status(releaseId: string): Promise<unknown>}): RemoteReleaseReader {
  return {
    async reconstructClosure(releaseId) {
      const status = await client.status(releaseId) as {closure_reference?: unknown};
      const reference = status?.closure_reference;
      if (!reference || typeof reference !== "object") {
        throw new Error(`release ${releaseId} has no complete immutable closure reference`);
      }
      const value = reference as Record<string, unknown>;
      if (value.release_id !== releaseId
        || (value.disposition !== "live-verified" && value.disposition !== "rollback-verified")
        || typeof value.closure_sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(value.closure_sha256)
        || typeof value.plan_sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(value.plan_sha256)) {
        throw new Error(`release ${releaseId} has an invalid immutable closure reference`);
      }
      return {releaseId, disposition: value.disposition,
        closureSha256: value.closure_sha256, planSha256: value.plan_sha256};
    },
  };
}

// Reconcile a release for a presentation. Preconditions: current
// release-eligible milestone, curated identity, and the local production
// lease held under exact authority.
export async function reconcilePublication({
  runtimeRoot,
  presentationId,
  authority,
  remote,
  releaseId,
  now,
}: {
  runtimeRoot: string;
  presentationId: string;
  authority: {
    coordinator_instance_id: string;
    attempt_id: string;
    epoch: number;
    fencing_token_sha256: string;
  };
  remote: RemoteReleaseReader;
  releaseId: string;
  now: () => Date;
}): Promise<PublicationOutcome> {
  // The local production lease supplements, never replaces, the remote lock.
  assertLeaseAuthority(runtimeRoot, {
    resource_id: "production",
    coordinator_instance_id: authority.coordinator_instance_id,
    attempt_id: authority.attempt_id,
    epoch: authority.epoch,
    fencing_token_sha256: authority.fencing_token_sha256,
  });

  try {
    const closure = await remote.reconstructClosure(releaseId);
    const chain = verifyChain(runtimeRoot, `presentations/${presentationId}`);
    if (chain.problems.length > 0) {
      throw new Error(`presentation event chain is unhealthy: ${chain.problems[0]?.detail}`);
    }
    // Only immutable remote record references are recorded.
    appendEvent(runtimeRoot, {
      event_id: makeFencingToken({release: releaseId, closure: closure.closureSha256}),
      scope_id: `presentations/${presentationId}`,
      predecessor_id: chain.head?.event_id ?? null,
      predecessor_sha256: chain.head ? eventContentHash(chain.head) : null,
      payload_type: closure.disposition === "live-verified" ? "publication-live-verified" : "publication-rollback-verified",
      payload: {
        release_id: closure.releaseId,
        closure_sha256: closure.closureSha256,
        plan_sha256: closure.planSha256,
      },
      recorded_at: now().toISOString(),
    });
    return {
      status: closure.disposition,
      releaseId: closure.releaseId,
      closureSha256: closure.closureSha256,
      incidentBlockerId: null,
    };
  } catch (error) {
    // Ambiguous failure: retain the local lease and project an open incident.
    const blockerId = `blk-release-incident-${releaseId}`.replace(/[^\w.-]/g, "-");
    if (!listActiveBlockers(runtimeRoot, presentationId).some((blocker) => blocker.blocker_id === blockerId)) {
      createBlocker(runtimeRoot, {
        blocker_id: blockerId,
        presentation_id: presentationId,
        resource_id: "production",
        resolver_class: "release-incident",
        reason: `release reconciliation failed: ${(error as Error).message.split("\n")[0]}`,
        unblock_evidence_sha256: makeFencingToken({incident: releaseId}),
        created_at: now().toISOString(),
        lease_retained: true,
      });
    }
    return {
      status: "release-incident-open",
      releaseId,
      closureSha256: null,
      incidentBlockerId: blockerId,
    };
  }
}

// Test-only helper: hold the production lease for reconciliation preconditions.
export function holdProductionLeaseForTest(
  runtimeRoot: string,
  authority: {coordinator_instance_id: string; attempt_id: string; epoch: number},
  inspector: ProcessInspector,
  at: {acquiredAt: string; expiresAt: string},
): {fencing_token_sha256: string} {
  const token = makeFencingToken(authority);
  acquireResourceLease({
    runtimeRoot,
    lease: {
      resource_id: "production",
      batch_id: "release-batch",
      presentation_id: null,
      attempt_id: authority.attempt_id,
      epoch: authority.epoch,
      fencing_token_sha256: token,
      coordinator_instance_id: authority.coordinator_instance_id,
      herdr: null,
      milestone: null,
      allowed_root: "production",
      acquired_at: at.acquiredAt,
      expires_at: at.expiresAt,
    },
    inspector,
  });
  return {fencing_token_sha256: token};
}

export function releaseProductionLeaseForTest(
  runtimeRoot: string,
  authority: {coordinator_instance_id: string; attempt_id: string; epoch: number; fencing_token_sha256: string},
): void {
  releaseResourceLease(runtimeRoot, {resource_id: "production", ...authority});
}

export {mkdtempSync, rmSync, join, tmpdir};
