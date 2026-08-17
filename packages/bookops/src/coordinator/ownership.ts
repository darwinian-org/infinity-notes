// Exclusive coordinator ownership. One live coordinator owns mutation; an
// expired-but-live owner blocks takeover; a proven-dead owner can be
// replaced by exactly one takeover claimant. Timeout alone never suffices.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord, exclusiveCreateRecord } from "../filesystem/durable-fs.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { BookOpsError, contractViolation } from "../domain/errors.ts";
import type { ProcessInspector } from "../integrations/process-inspector.ts";

export interface CoordinatorOwnership {
  schema_version: 1;
  kind: "coordinator/ownership";
  host: string;
  coordinator_instance_id: string;
  pid: number;
  process_started_at: string;
  herdr_session_id: string | null;
  heartbeat_at: string;
  expires_at: string;
  implementation_version: string;
}

function activePath(runtimeRoot: string): string {
  return join(runtimeRoot, "coordinator", "active.json");
}

function takeoverPath(runtimeRoot: string, instanceId: string): string {
  return join(runtimeRoot, "coordinator", `takeover-${instanceId}.json`);
}

export class CoordinatorHeldError extends BookOpsError {
  constructor(message: string) {
    super("BOOKOPS_COORDINATOR_HELD", message);
    this.name = "CoordinatorHeldError";
  }
}

export class AmbiguousWriterError extends BookOpsError {
  constructor(message: string) {
    super("BOOKOPS_LEASE_HELD", message);
    this.name = "AmbiguousWriterError";
  }
}

function readOwnership(path: string): CoordinatorOwnership | null {
  if (!existsSync(path)) return null;
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as CoordinatorOwnership;
    if (raw.schema_version !== 1 || raw.kind !== "coordinator/ownership" || !raw.coordinator_instance_id) {
      throw new Error("malformed");
    }
    return raw;
  } catch {
    // A corrupt ownership record is ambiguous: mutation must stop.
    throw new AmbiguousWriterError(`coordinator ownership record is corrupt: ${path}`);
  }
}

export interface AcquireCoordinatorInput {
  runtimeRoot: string;
  ownership: Omit<CoordinatorOwnership, "schema_version" | "kind">;
  inspector: ProcessInspector;
}

export function acquireCoordinatorOwnership({
  runtimeRoot, ownership, inspector,
}: AcquireCoordinatorInput): {status: "acquired" | "takeover"; ownership: CoordinatorOwnership} {
  const record: CoordinatorOwnership = {schema_version: 1, kind: "coordinator/ownership", ...ownership};
  const path = activePath(runtimeRoot);
  const existing = readOwnership(path);
  if (existing === null) {
    exclusiveCreateRecord(path, record);
    return {status: "acquired", ownership: record};
  }
  const now = Date.now();
  const expired = Date.parse(existing.expires_at) <= now;
  const live = inspector.isAlive({pid: existing.pid, processStartedAt: existing.process_started_at});
  if (live) {
    throw new CoordinatorHeldError(
      expired
        ? `coordinator ${existing.coordinator_instance_id} is expired but its process is still live; takeover is refused`
        : `coordinator ${existing.coordinator_instance_id} currently owns mutation`,
    );
  }
  // The prior owner is proven absent: exactly one takeover claim wins.
  const claim = {
    schema_version: 1 as const,
    kind: "coordinator/takeover" as const,
    replaces_instance_id: existing.coordinator_instance_id,
    proven_absent: {pid: existing.pid, process_started_at: existing.process_started_at},
    claimed_at: record.heartbeat_at,
    claim_sha256: sha256Hex(canonicalJson(record)),
  };
  exclusiveCreateRecord(takeoverPath(runtimeRoot, record.coordinator_instance_id), claim);
  atomicReplaceRecord(path, record);
  return {status: "takeover", ownership: record};
}

export function heartbeatCoordinatorOwnership(
  runtimeRoot: string,
  {coordinatorInstanceId, heartbeatAt, expiresAt}: {coordinatorInstanceId: string; heartbeatAt: string; expiresAt: string},
): void {
  const path = activePath(runtimeRoot);
  const existing = readOwnership(path);
  if (existing === null || existing.coordinator_instance_id !== coordinatorInstanceId) {
    throw contractViolation("only the owning coordinator may heartbeat");
  }
  atomicReplaceRecord(path, {...existing, heartbeat_at: heartbeatAt, expires_at: expiresAt});
}

export function releaseCoordinatorOwnership(
  runtimeRoot: string,
  {coordinatorInstanceId}: {coordinatorInstanceId: string},
): void {
  const path = activePath(runtimeRoot);
  const existing = readOwnership(path);
  if (existing === null || existing.coordinator_instance_id !== coordinatorInstanceId) {
    throw contractViolation("only the owning coordinator may release ownership");
  }
  rmSync(path, {force: true});
}


export function showCoordinatorOwnership(runtimeRoot: string): CoordinatorOwnership | null {
  return readOwnership(activePath(runtimeRoot));
}
