// Durable multi-record operations with an explicit commit point and
// idempotent replay. Each operation is journaled; a crash after commit but
// before reconciliation replays (reconcile-only) instead of re-committing.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord, exclusiveCreateRecord } from "../filesystem/durable-fs.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import { contractViolation } from "../domain/errors.ts";

export type CommitReference =
  | {kind: "event"; eventId: string; eventSha256: string}
  | {kind: "ownership"; path: string; recordSha256: string};

export interface DurableOperation<Input, Payload> {
  operationType: string;
  validate(input: Input, current: {runtimeRoot: string}): void | Promise<void>;
  prepare(input: Input): Payload | Promise<Payload>;
  commit(payload: Payload): CommitReference | Promise<CommitReference>;
  reconcile(commit: CommitReference): void | Promise<void>;
}

export interface OperationJournalEntry {
  schema_version: 1;
  kind: "operation-journal";
  operation_id: string;
  operation_type: string;
  input_sha256: string;
  state: "committed" | "reconciled";
  commit: CommitReference;
}

function journalPath(runtimeRoot: string, operationId: string): string {
  return runtimeChild(runtimeRoot, "operations", `${operationId}.json`);
}

function operationId(operationType: string, input: unknown): string {
  return sha256Hex(canonicalJson({operationType, input}));
}

function readJournalEntry(runtimeRoot: string, operationId: string): OperationJournalEntry | null {
  const path = journalPath(runtimeRoot, operationId);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, "utf8")) as OperationJournalEntry;
  if (raw.schema_version !== 1 || raw.kind !== "operation-journal") {
    throw contractViolation(`invalid operation journal entry: ${path}`);
  }
  return raw;
}

export async function runOperation<Input, Payload>(
  operation: DurableOperation<Input, Payload>,
  input: Input,
  {runtimeRoot}: {runtimeRoot: string},
): Promise<CommitReference> {
  const id = operationId(operation.operationType, input);
  const existing = readJournalEntry(runtimeRoot, id);
  if (existing !== null) {
    // Idempotent replay: a journaled commit is reconciled, never repeated.
    // Projections are idempotent, so replay always re-reconciles.
    await operation.reconcile(existing.commit);
    atomicReplaceRecord(journalPath(runtimeRoot, id), {...existing, state: "reconciled"});
    return existing.commit;
  }
  await operation.validate(input, {runtimeRoot});
  const payload = await operation.prepare(input);
  const commit = await operation.commit(payload);
  const entry: OperationJournalEntry = {
    schema_version: 1,
    kind: "operation-journal",
    operation_id: id,
    operation_type: operation.operationType,
    input_sha256: sha256Hex(canonicalJson(input ?? null)),
    state: "committed",
    commit,
  };
  exclusiveCreateRecord(journalPath(runtimeRoot, id), entry);
  await operation.reconcile(commit);
  atomicReplaceRecord(journalPath(runtimeRoot, id), {...entry, state: "reconciled"});
  return commit;
}

export function listOperations(runtimeRoot: string): OperationJournalEntry[] {
  const directory = runtimeChild(runtimeRoot, "operations");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .map((name) => {
      const raw = JSON.parse(readFileSync(join(directory, name), "utf8")) as OperationJournalEntry;
      if (raw.schema_version !== 1 || raw.kind !== "operation-journal") {
        throw contractViolation(`invalid operation journal entry: ${name}`);
      }
      return raw;
    });
}
