// Immutable attempts and exclusive epoch allocations. Epoch numbers never
// reset: the allocation records are the authority and head.json is only a
// rebuildable projection.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord, exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { contractViolation } from "../domain/errors.ts";
import { ATTEMPT, EPOCH_ALLOCATION, EPOCH_HEAD } from "../domain/contracts.ts";
import { join } from "node:path";
import { runtimeChild } from "../filesystem/paths.ts";

// Filesystem-safe directory for a resource id (book:x -> books/x).
function resourceDirectory(resourceId: string): string[] {
  if (resourceId.startsWith("book:")) return ["books", resourceId.slice("book:".length)];
  if (resourceId === "shared:platform") return ["shared-platform"];
  if (resourceId === "shared:curation") return ["shared-curation"];
  return ["production"];
}

export function createAttempt(runtimeRoot: string, record: Record<string, unknown>): void {
  exclusiveCreateRecord(
    runtimeChild(runtimeRoot, "attempts", `${String(record.attempt_id)}.json`),
    {schema_version: 1, kind: ATTEMPT.kind, ...record},
  );
}

export function showAttempt(runtimeRoot: string, attemptId: string): Record<string, unknown> | null {
  const path = runtimeChild(runtimeRoot, "attempts", `${attemptId}.json`);
  if (!existsSync(path)) return null;
  return readValidatedRecord<Record<string, unknown>>(path, ATTEMPT);
}

export function settleAttempt(
  runtimeRoot: string,
  attemptId: string,
  state: "settled" | "quarantined",
  settledAt: string,
  terminalReason?: string,
): void {
  const path = runtimeChild(runtimeRoot, "attempts", `${attemptId}.json`);
  if (!existsSync(path)) {
    throw contractViolation(`cannot settle an unknown attempt: ${attemptId}`);
  }
  const attempt = readValidatedRecord<Record<string, unknown>>(path, ATTEMPT);
  if (attempt.state === "settled" || attempt.state === "quarantined") {
    if (attempt.state === state) return;
    throw contractViolation(
      `attempt ${attemptId} is already terminal as ${String(attempt.state)}`,
    );
  }
  atomicReplaceRecord(path, {
    ...attempt,
    state,
    settled_at: settledAt,
    ...(terminalReason ? {terminal_reason: terminalReason} : {}),
  });
}

export function markAttemptVerified(runtimeRoot: string, attemptId: string): void {
  const path = runtimeChild(runtimeRoot, "attempts", `${attemptId}.json`);
  if (!existsSync(path)) throw contractViolation(`cannot verify an unknown attempt: ${attemptId}`);
  const attempt = readValidatedRecord<Record<string, unknown>>(path, ATTEMPT);
  if (attempt.state === "verified") return;
  if (attempt.state !== "allocated") {
    throw contractViolation(`attempt ${attemptId} cannot become verified from ${String(attempt.state)}`);
  }
  atomicReplaceRecord(path, {...attempt, state: "verified"});
}

export function listAttempts(runtimeRoot: string): Record<string, unknown>[] {
  const directory = runtimeChild(runtimeRoot, "attempts");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .map((name) => readValidatedRecord<Record<string, unknown>>(join(directory, name), ATTEMPT));
}

function allocationPath(runtimeRoot: string, resourceId: string, epoch: number): string {
  return join(runtimeChild(runtimeRoot, "epochs", ...resourceDirectory(resourceId)), "allocations", `${epoch}.json`);
}

function headPath(runtimeRoot: string, resourceId: string): string {
  return join(runtimeChild(runtimeRoot, "epochs", ...resourceDirectory(resourceId)), "head.json");
}

// The next epoch is one past the highest contiguous allocation. Removing
// head.json (or even the whole leases directory) can never reset this.
export function allocateEpoch(runtimeRoot: string, record: {resource_id: string; attempt_id: string; allocated_at: string}): number {
  const directory = join(runtimeChild(runtimeRoot, "epochs", ...resourceDirectory(record.resource_id)), "allocations");
  const allocated: number[] = [];
  if (existsSync(directory)) {
    for (const name of readdirSync(directory)) {
      const parsed = Number(name.replace(/\.json$/, ""));
      if (Number.isSafeInteger(parsed) && parsed > 0) allocated.push(parsed);
    }
  }
  allocated.sort((left, right) => left - right);
  let expected = 1;
  for (const epoch of allocated) {
    if (epoch !== expected) break;
    expected += 1;
  }
  exclusiveCreateRecord(allocationPath(runtimeRoot, record.resource_id, expected), {
    schema_version: 1,
    kind: EPOCH_ALLOCATION.kind,
    resource_id: record.resource_id,
    epoch: expected,
    attempt_id: record.attempt_id,
    allocated_at: record.allocated_at,
  });
  atomicReplaceRecord(headPath(runtimeRoot, record.resource_id), {
    schema_version: 1,
    kind: EPOCH_HEAD.kind,
    resource_id: record.resource_id,
    epoch: expected,
  });
  return expected;
}

export function rebuildEpochHead(runtimeRoot: string, resourceId: string): number {
  const directory = join(runtimeChild(runtimeRoot, "epochs", ...resourceDirectory(resourceId)), "allocations");
  const allocated: number[] = [];
  if (existsSync(directory)) {
    for (const name of readdirSync(directory)) {
      const parsed = Number(name.replace(/\.json$/, ""));
      if (Number.isSafeInteger(parsed) && parsed > 0) allocated.push(parsed);
    }
  }
  allocated.sort((left, right) => left - right);
  let head = 0;
  for (const epoch of allocated) {
    if (epoch !== head + 1) break;
    head = epoch;
  }
  atomicReplaceRecord(headPath(runtimeRoot, resourceId), {
    schema_version: 1,
    kind: EPOCH_HEAD.kind,
    resource_id: resourceId,
    epoch: head,
  });
  return head;
}

export function assertEpochAtLeast(runtimeRoot: string, resourceId: string, epoch: number): void {
  const path = headPath(runtimeRoot, resourceId);
  if (!existsSync(path)) {
    throw contractViolation(`no epoch head for ${resourceId}`);
  }
  const head = readValidatedRecord<{epoch: number}>(path, EPOCH_HEAD);
  if (head.epoch !== epoch) {
    throw contractViolation(
      `stale epoch ${epoch} for ${resourceId}: current head is ${head.epoch}; the lease was superseded`,
    );
  }
}
