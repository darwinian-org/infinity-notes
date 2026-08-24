// Durable blockers: named, evidenced reasons a presentation cannot advance.
// A blocker carries its resolver class, the exact evidence required to
// unblock, the affected artifact hash, and whether the lease is retained.
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { BLOCKER } from "./contracts.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import { appendEvent, eventContentHash, listEventsForScope, verifyChain, type EventRecord } from "../stores/events.ts";
import { canonicalJson } from "../evidence/fingerprint.ts";
import { milestoneRank } from "../evidence/invalidation.ts";
import type { ScanResult } from "../evidence/scanner.ts";

export interface BlockerRecord {
  schema_version: 1;
  kind: "blocker";
  blocker_id: string;
  presentation_id: string | null;
  resource_id: string;
  resolver_class: string;
  reason: string;
  unblock_evidence_sha256: string;
  gate_id?: string | null;
  blocked_observation_id?: string | null;
  blocked_artifact_fingerprint?: string | null;
  blocked_attempt_id?: string | null;
  blocked_epoch?: number | null;
  minimum_milestone?: string | null;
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
  return listBlockers(runtimeRoot, presentationId).filter((blocker) => {
    if (blocker.presentation_id === null) return true;
    const events = listEventsForScope(runtimeRoot, `presentations/${blocker.presentation_id}`);
    return !events.some((event) => event.payload_type === "blocker-resolved" && event.payload.blocker_id === blocker.blocker_id);
  });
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

export function resolveBlockerFromObservation({
  runtimeRoot, blocker, observation, scopeId, predecessor, recordedAt,
}: {
  runtimeRoot: string;
  blocker: BlockerRecord;
  observation: ScanResult;
  scopeId: string;
  predecessor: {event_id: string; contentHash: string} | null;
  recordedAt: string;
}): void {
  if (!blocker.gate_id || !blocker.minimum_milestone) {
    throw new Error(`blocker ${blocker.blocker_id} has no observation predicate`);
  }
  if (
    observation.presentation_id !== blocker.presentation_id
    || milestoneRank(observation.proven_milestone) < milestoneRank(blocker.minimum_milestone)
  ) {
    throw new Error(
      `blocker ${blocker.blocker_id} requires a fresh passing observation at ${blocker.minimum_milestone}`,
    );
  }
  const chain = verifyChain(runtimeRoot, scopeId);
  if (chain.problems.length > 0) {
    throw new Error(`cannot resolve a blocker onto an unhealthy chain: ${chain.problems[0]?.detail}`);
  }
  const evidenceSha256 = createHash("sha256").update(canonicalJson({
    blocker_id: blocker.blocker_id,
    observation_id: observation.observation_id,
    artifact_fingerprint: observation.artifact_fingerprint,
    proven_milestone: observation.proven_milestone,
  })).digest("hex");
  appendEvent(runtimeRoot, {
    event_id: createHash("sha256").update(canonicalJson({
      blocker_id: blocker.blocker_id,
      resolved_at: recordedAt,
      evidence: evidenceSha256,
    })).digest("hex"),
    scope_id: scopeId,
    predecessor_id: predecessor?.event_id ?? chain.head?.event_id ?? null,
    predecessor_sha256: predecessor ? predecessor.contentHash : chain.head ? eventContentHash(chain.head) : null,
    payload_type: "blocker-resolved",
    payload: {
      blocker_id: blocker.blocker_id,
      evidence_sha256: evidenceSha256,
      observation_id: observation.observation_id,
    },
    recorded_at: recordedAt,
  });
}
