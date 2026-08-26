// Observation persistence, currency, and acceptance. Shadow scans produce
// candidates; only a coordinator-owned observe command persists them; only
// a lease-bound attempt accepts them, and only while every observation
// predicate is still current.
import { join } from "node:path";
import { createHash } from "node:crypto";
import { appendEvent, eventContentHash, verifyChain } from "../stores/events.ts";
import { showObservation, storeObservation } from "../stores/observations.ts";
import { canonicalJson } from "./fingerprint.ts";
import { GATE_CATALOG, validatorBundleFingerprint } from "./gate-catalog.ts";
import { assertLeaseAuthority } from "../stores/leases.ts";
import type { ScanResult } from "./scanner.ts";

// Coordinator-owned promotion of a scan candidate into a stored immutable
// observation. No attempt is required, and nothing editorial advances: the
// observation records what was observed, nothing more.
export function observeGate({
  runtimeRoot, observation, coordinatorInstanceId, recordedAt,
}: {
  runtimeRoot: string;
  observation: ScanResult;
  coordinatorInstanceId: string;
  recordedAt: string;
}): void {
  storeObservation(runtimeRoot, {...observation});
  appendEvent(runtimeRoot, {
    event_id: contentId({observation_id: observation.observation_id, stored_at: recordedAt}),
    scope_id: `coordinator/${coordinatorInstanceId}`,
    predecessor_id: null,
    predecessor_sha256: null,
    payload_type: "observation-stored",
    payload: {
      presentation_id: observation.presentation_id,
      gate_id: observation.gate_id,
      observation_id: observation.observation_id,
      status: observation.status,
    },
    recorded_at: recordedAt,
  });
}

function contentId(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

// Time-bound authority inputs make an observation perishable; only gates
// without any such input may carry a null valid_until.
export const GATES_WITH_TIME_BOUND_INPUTS = new Set([
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
]);

export function expectedValidity(gateId: string, now: Date, horizonMs = 24 * 60 * 60 * 1000): string | null {
  if (!GATES_WITH_TIME_BOUND_INPUTS.has(gateId)) return null;
  return new Date(now.getTime() + horizonMs).toISOString();
}

// An observation is current only when a fresh scan of the same workspace
// reproduces its artifact and authority fingerprints and the validator
// bundle for its gate is unchanged.
export function observationIsCurrent({
  stored, fresh, repositoryRoot, now,
}: {
  stored: ScanResult;
  fresh: ScanResult;
  repositoryRoot: string;
  now: Date;
}): boolean {
  if (stored.presentation_id !== fresh.presentation_id) return false;
  if (stored.gate_id !== fresh.gate_id) return false;
  if (stored.artifact_fingerprint !== fresh.artifact_fingerprint) return false;
  if (stored.authority_bindings_fingerprint !== fresh.authority_bindings_fingerprint) return false;
  const gate = GATE_CATALOG.find((definition) => definition.gateId === stored.gate_id);
  if (gate === undefined) return false;
  if (stored.validator_bundle_fingerprint !== validatorBundleFingerprint(repositoryRoot, gate)) {
    return false;
  }
  if (stored.valid_until !== null && Date.parse(stored.valid_until) <= now.getTime()) {
    return false;
  }
  return true;
}

// Attempt-bound acceptance: requires a held lease with exact authority, a
// current observation, and appends a gate-accepted event to the
// presentation chain.
export function acceptObservationForAttempt({
  runtimeRoot, repositoryRoot, observation, fresh, authority, now,
}: {
  runtimeRoot: string;
  repositoryRoot: string;
  observation: ScanResult;
  fresh: ScanResult;
  authority: {
    resource_id: string;
    coordinator_instance_id: string;
    batch_id: string;
    attempt_id: string;
    epoch: number;
    fencing_token_sha256: string;
  };
  now: Date;
}): {event_id: string} {
  assertLeaseAuthority(runtimeRoot, authority);
  if (!observationIsCurrent({stored: observation, fresh, repositoryRoot, now})) {
    throw new Error(
      `observation ${observation.observation_id} is stale: predicates must be re-observed before acceptance`,
    );
  }
  // Idempotent: an already-stored identical observation is reused, never
  // duplicated.
  if (showObservation(runtimeRoot, observation.presentation_id, observation.gate_id, observation.observation_id) === null) {
    storeObservation(runtimeRoot, {...observation});
  }
  const scope = `presentations/${observation.presentation_id}`;
  const head = verifyChain(runtimeRoot, scope);
  if (head.problems.length > 0) {
    throw new Error(`presentation event chain is unhealthy: ${head.problems[0]?.detail}`);
  }
  const acceptedAt = now.toISOString();
  const event = {
    event_id: contentId({
      observation_id: observation.observation_id,
      attempt_id: authority.attempt_id,
      epoch: authority.epoch,
      accepted_at: acceptedAt,
    }),
    scope_id: scope,
    predecessor_id: head.head?.event_id ?? null,
    predecessor_sha256: head.head ? eventContentHash(head.head) : null,
    payload_type: "gate-accepted",
    payload: {
      schema_version: 1,
      kind: "acceptance/gate",
      observation_id: observation.observation_id,
      coordinator_instance_id: authority.coordinator_instance_id,
      batch_id: authority.batch_id,
      presentation_id: observation.presentation_id,
      attempt_id: authority.attempt_id,
      epoch: authority.epoch,
      fencing_token_sha256: authority.fencing_token_sha256,
      accepted_at: acceptedAt,
      milestone: observation.gate_id,
    },
    recorded_at: acceptedAt,
  };
  appendEvent(runtimeRoot, event);
  return {event_id: event.event_id};
}

