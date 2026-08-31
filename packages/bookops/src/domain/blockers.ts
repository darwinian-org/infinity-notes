// Durable blockers: named, evidenced reasons a presentation cannot advance.
// A blocker carries its resolver class, the exact evidence required to
// unblock, the affected artifact hash, and whether the lease is retained.
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { BLOCKER } from "./contracts.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import { appendEvent, eventContentHash, listScopeEvents, verifyChain } from "../stores/events.ts";
import { listObservations, showObservation } from "../stores/observations.ts";
import { milestoneRank } from "../evidence/invalidation.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";

export interface BlockerRecord {
  schema_version: 1;
  kind: "blocker";
  blocker_id: string;
  presentation_id: string | null;
  resource_id: string;
  resolver_class: string;
  reason: string;
  unblock_evidence_sha256: string;
  created_at: string;
  lease_retained: boolean;
}

function blockerPath(runtimeRoot: string, blockerId: string): string {
  return runtimeChild(runtimeRoot, "blockers", `${blockerId}.json`);
}

export function createBlocker(runtimeRoot: string, record: Omit<BlockerRecord, "schema_version" | "kind">): BlockerRecord {
  const full: BlockerRecord = {schema_version: 1, kind: "blocker", ...record};
  exclusiveCreateRecord(blockerPath(runtimeRoot, full.blocker_id), full);
  return full;
}

export function listBlockers(runtimeRoot: string, presentationId?: string): BlockerRecord[] {
  const directory = runtimeChild(runtimeRoot, "blockers");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .map((name) => readValidatedRecord<BlockerRecord>(join(directory, name), BLOCKER))
    .filter((blocker) => presentationId === undefined || blocker.presentation_id === presentationId);
}

export function listActiveBlockers(runtimeRoot: string, presentationId?: string): BlockerRecord[] {
  const blockers = listBlockers(runtimeRoot, presentationId);
  const resolved = new Set<string>();
  for (const id of new Set(
    blockers
      .map((blocker) => blocker.presentation_id)
      .filter((id): id is string => id !== null),
  )) {
    for (const event of listScopeEvents(runtimeRoot, `presentations/${id}`)) {
      if (event.payload_type === "blocker-resolved" && typeof event.payload.blocker_id === "string") {
        resolved.add(event.payload.blocker_id);
      }
    }
  }
  return blockers.filter((blocker) => !resolved.has(blocker.blocker_id));
}

export interface AdoptionBlockerResolutionProposal {
  blocker_id: string;
  presentation_id: string;
  observation_id: string;
  observation_sha256: string;
  proven_milestone: string;
  checked_at: string;
}

function adoptionFailedGate(blocker: BlockerRecord): string | null {
  if (blocker.presentation_id === null) return null;
  const prefix = `blk-adopt-${blocker.presentation_id}-`;
  return blocker.blocker_id.startsWith(prefix)
    ? blocker.blocker_id.slice(prefix.length)
    : null;
}

export function proposeAdoptionBlockerResolutions(
  runtimeRoot: string,
  presentationId?: string,
): AdoptionBlockerResolutionProposal[] {
  const proposals: AdoptionBlockerResolutionProposal[] = [];
  for (const blocker of listActiveBlockers(runtimeRoot, presentationId)) {
    const failedGate = adoptionFailedGate(blocker);
    if (failedGate === null || blocker.presentation_id === null) continue;
    const candidates = listObservations(runtimeRoot, blocker.presentation_id)
      .map(({gate, id}) => showObservation(runtimeRoot, blocker.presentation_id!, gate, id))
      .filter((record): record is Record<string, unknown> => record !== null)
      .sort((left, right) => {
        const checkedAt = String(right.checked_at).localeCompare(String(left.checked_at));
        if (checkedAt !== 0) return checkedAt;
        return String(right.observation_id).localeCompare(String(left.observation_id));
      });
    const observation = candidates[0];
    if (
      observation === undefined
      || typeof observation.proven_milestone !== "string"
      || milestoneRank(observation.proven_milestone) <= milestoneRank(failedGate)
    ) continue;
    proposals.push({
      blocker_id: blocker.blocker_id,
      presentation_id: blocker.presentation_id,
      observation_id: String(observation.observation_id),
      observation_sha256: sha256Hex(canonicalJson(observation)),
      proven_milestone: String(observation.proven_milestone),
      checked_at: String(observation.checked_at),
    });
  }
  return proposals.sort((left, right) => left.blocker_id.localeCompare(right.blocker_id));
}

export function resolveAdoptionBlockerFromObservation({
  runtimeRoot,
  blocker,
  observationId,
  observationSha256,
  provenMilestone,
  recordedAt,
}: {
  runtimeRoot: string;
  blocker: BlockerRecord;
  observationId: string;
  observationSha256: string;
  provenMilestone: string;
  recordedAt: string;
}): "resolved" | "already-resolved" {
  if (blocker.presentation_id === null) {
    throw new Error(`adoption blocker ${blocker.blocker_id} has no presentation`);
  }
  const failedGate = adoptionFailedGate(blocker);
  if (failedGate === null) {
    throw new Error(`blocker ${blocker.blocker_id} is not an adoption blocker`);
  }
  const scopeId = `presentations/${blocker.presentation_id}`;
  const events = listScopeEvents(runtimeRoot, scopeId);
  if (events.some((event) =>
    event.payload_type === "blocker-resolved" && event.payload.blocker_id === blocker.blocker_id)) {
    return "already-resolved";
  }
  const matches = listObservations(runtimeRoot, blocker.presentation_id)
    .filter(({id}) => id === observationId);
  if (matches.length !== 1) {
    throw new Error(`resolution observation ${observationId} is not stored exactly once`);
  }
  const stored = showObservation(
    runtimeRoot,
    blocker.presentation_id,
    matches[0]!.gate,
    observationId,
  );
  if (stored === null || sha256Hex(canonicalJson(stored)) !== observationSha256) {
    throw new Error(`resolution observation hash mismatch for ${observationId}`);
  }
  if (stored.proven_milestone !== provenMilestone) {
    throw new Error(`resolution observation milestone mismatch for ${observationId}`);
  }
  if (milestoneRank(provenMilestone) <= milestoneRank(failedGate)) {
    throw new Error(`resolution milestone ${provenMilestone} does not advance above ${failedGate}`);
  }

  const head = events.at(-1) ?? null;
  appendEvent(runtimeRoot, {
    event_id: sha256Hex(canonicalJson({
      blocker_id: blocker.blocker_id,
      observation_id: observationId,
      observation_sha256: observationSha256,
      proven_milestone: provenMilestone,
    })),
    scope_id: scopeId,
    predecessor_id: head?.event_id ?? null,
    predecessor_sha256: head ? eventContentHash(head) : null,
    payload_type: "blocker-resolved",
    payload: {
      blocker_id: blocker.blocker_id,
      observation_id: observationId,
      observation_sha256: observationSha256,
      proven_milestone: provenMilestone,
    },
    recorded_at: recordedAt,
  });
  return "resolved";
}

// Resolving a blocker appends a blocker-resolved event; the durable record
// itself is immutable history and is never edited.
export function resolveBlocker({
  runtimeRoot, blocker, evidenceSha256, scopeId, predecessor, recordedAt,
}: {
  runtimeRoot: string;
  blocker: BlockerRecord;
  evidenceSha256: string;
  scopeId: string;
  predecessor: {event_id: string; contentHash: string} | null;
  recordedAt: string;
}): void {
  if (evidenceSha256 !== blocker.unblock_evidence_sha256) {
    throw new Error(
      `unblock evidence hash mismatch for ${blocker.blocker_id}: expected ${blocker.unblock_evidence_sha256}`,
    );
  }
  const chain = verifyChain(runtimeRoot, scopeId);
  if (chain.problems.length > 0) {
    throw new Error(`cannot resolve a blocker onto an unhealthy chain: ${chain.problems[0]?.detail}`);
  }
  appendEvent(runtimeRoot, {
    event_id: createHash("sha256").update(canonicalJson({
      blocker_id: blocker.blocker_id, resolved_at: recordedAt, evidence: evidenceSha256,
    })).digest("hex"),
    scope_id: scopeId,
    predecessor_id: predecessor?.event_id ?? chain.head?.event_id ?? null,
    predecessor_sha256: predecessor ? predecessor.contentHash : chain.head ? eventContentHash(chain.head) : null,
    payload_type: "blocker-resolved",
    payload: {blocker_id: blocker.blocker_id, evidence_sha256: evidenceSha256},
    recorded_at: recordedAt,
  });
}
