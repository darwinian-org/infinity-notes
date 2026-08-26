// Immutable batch manifests. A batch becomes immutable when its first
// attempt starts; a presentation can never belong to two open batches.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord, exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { contractViolation } from "../domain/errors.ts";
import { ATTEMPT, BATCH } from "../domain/contracts.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import {listAttempts} from "./epochs.ts";
import {listLeases} from "./leases.ts";

function batchPath(runtimeRoot: string, batchId: string): string {
  return runtimeChild(runtimeRoot, "batches", `${batchId}.json`);
}

function listBatches(runtimeRoot: string): {id: string; record: Record<string, unknown>}[] {
  const directory = runtimeChild(runtimeRoot, "batches");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .map((name) => ({
      id: name.replace(/\.json$/, ""),
      record: readValidatedRecord<Record<string, unknown>>(join(directory, name), BATCH),
    }));
}

function batchHasAttempts(runtimeRoot: string, batchId: string): boolean {
  const attemptsRoot = runtimeChild(runtimeRoot, "attempts");
  if (!existsSync(attemptsRoot)) return false;
  for (const name of readdirSync(attemptsRoot)) {
    const record = readValidatedRecord<Record<string, unknown>>(join(attemptsRoot, name), ATTEMPT);
    if (record.batch_id === batchId) return true;
  }
  return false;
}

export function createBatch(runtimeRoot: string, record: Record<string, unknown>): void {
  const batchId = String(record.batch_id);
  const presentations = (record.presentations ?? []) as string[];
  for (const {id, record: existing} of listBatches(runtimeRoot)) {
    if (existing.status === "open") {
      const overlap = presentations.filter((presentation) =>
        ((existing.presentations ?? []) as string[]).includes(presentation));
      if (overlap.length > 0) {
        throw contractViolation(
          `presentation ${overlap[0]} already belongs to open batch ${id}`,
        );
      }
    }
  }
  exclusiveCreateRecord(batchPath(runtimeRoot, batchId), {
    schema_version: 1,
    kind: BATCH.kind,
    ...record,
  });
}

export function showBatch(runtimeRoot: string, batchId: string): Record<string, unknown> | null {
  const path = batchPath(runtimeRoot, batchId);
  if (!existsSync(path)) return null;
  return readValidatedRecord<Record<string, unknown>>(path, BATCH);
}

export function startBatchImmutability(runtimeRoot: string, batchId: string, since: string): void {
  const path = batchPath(runtimeRoot, batchId);
  const record = readValidatedRecord<Record<string, unknown>>(path, BATCH);
  if (record.immutable_since !== null && record.immutable_since !== undefined) return;
  atomicReplaceRecord(path, {...record, status: "open", immutable_since: since});
}

export function assertBatchMutable(runtimeRoot: string, batchId: string): void {
  const record = showBatch(runtimeRoot, batchId);
  if (record === null) {
    throw contractViolation(`unknown batch: ${batchId}`);
  }
  if (record.immutable_since !== null && record.immutable_since !== undefined) {
    throw contractViolation(`batch ${batchId} became immutable at ${String(record.immutable_since)}`);
  }
  if (batchHasAttempts(runtimeRoot, batchId)) {
    throw contractViolation(`batch ${batchId} has attempts and is immutable`);
  }
}

export function openBatchIds(runtimeRoot: string): string[] {
  return listBatches(runtimeRoot)
    .filter(({record}) => record.status === "open")
    .map(({id}) => id);
}

export function closeBatch(runtimeRoot: string, batchId: string, closure: {
  closedAt: string;
  closedBy: string;
  reason: string;
}): Record<string, unknown> {
  const path = batchPath(runtimeRoot, batchId);
  const record = showBatch(runtimeRoot, batchId);
  if (!record) throw contractViolation(`unknown batch: ${batchId}`);
  if (record.status === "closed") return record;
  const unsettled = listAttempts(runtimeRoot).filter((attempt) => attempt.batch_id === batchId
    && (attempt.state === "allocated" || attempt.state === "verified"));
  if (unsettled.length > 0) {
    throw contractViolation(`batch ${batchId} has ${unsettled.length} unsettled attempt(s)`);
  }
  const leases = listLeases(runtimeRoot).filter((lease) => lease.batch_id === batchId);
  if (leases.length > 0) throw contractViolation(`batch ${batchId} retains ${leases.length} lease(s)`);
  if (!closure.closedBy.trim() || !closure.reason.trim()) {
    throw contractViolation("batch closure requires non-blank authority and reason");
  }
  const closed = {...record, status: "closed", closed_at: closure.closedAt,
    closed_by: closure.closedBy, closure_reason: closure.reason};
  atomicReplaceRecord(path, closed);
  return closed;
}
