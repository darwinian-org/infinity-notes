// Global resource leases with fencing. Book, shared-platform,
// shared-curation, and production scopes collide on the same final file
// across every open batch. Timeout alone never steals a lease: a live
// process holds it, and only a proven-absent process may be fenced.
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { atomicReplaceRecord, exclusiveCreateRecord } from "../filesystem/durable-fs.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { BookOpsError, contractViolation } from "../domain/errors.ts";
import type { ProcessInspector } from "../integrations/process-inspector.ts";
import { assertResourceId } from "../domain/ids.ts";
import { runtimeChild } from "../filesystem/paths.ts";

export interface LeaseRecord {
  schema_version: 1;
  kind: "lease";
  resource_id: string;
  batch_id: string;
  presentation_id: string | null;
  attempt_id: string;
  epoch: number;
  fencing_token_sha256: string;
  coordinator_instance_id: string;
  herdr: Record<string, unknown> | null;
  milestone: string | null;
  allowed_root: string;
  acquired_at: string;
  expires_at: string;
}

export function leasePath(runtimeRoot: string, resourceId: string): string {
  assertResourceId(resourceId, "resource id");
  if (resourceId.startsWith("book:")) {
    return runtimeChild(runtimeRoot, "leases", "books", `${resourceId.slice("book:".length)}.json`);
  }
  if (resourceId === "shared:platform") return join(runtimeRoot, "leases", "shared-platform.json");
  if (resourceId === "shared:curation") return join(runtimeRoot, "leases", "shared-curation.json");
  return join(runtimeRoot, "leases", "production.json");
}

export class LeaseHeldError extends BookOpsError {
  constructor(message: string) {
    super("BOOKOPS_LEASE_HELD", message);
    this.name = "LeaseHeldError";
  }
}

function readLease(path: string): LeaseRecord | null {
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, "utf8")) as LeaseRecord;
  if (raw.schema_version !== 1 || raw.kind !== "lease" || typeof raw.fencing_token_sha256 !== "string") {
    throw contractViolation(`corrupt lease record: ${path}`);
  }
  return raw;
}

function processAlive(inspector: ProcessInspector, lease: LeaseRecord): boolean {
  const herdr = lease.herdr as {pid?: number; process_started_at?: string} | null;
  if (herdr && typeof herdr.pid === "number" && typeof herdr.process_started_at === "string") {
    return inspector.isAlive({pid: herdr.pid, processStartedAt: herdr.process_started_at});
  }
  // Without process identity, an unexpired lease is conservatively live.
  return Date.parse(lease.expires_at) > Date.now();
}

export function acquireResourceLease({
  runtimeRoot, lease, inspector,
}: {
  runtimeRoot: string;
  lease: Omit<LeaseRecord, "schema_version" | "kind">;
  inspector: ProcessInspector;
}): {status: "acquired" | "fenced"} {
  const record: LeaseRecord = {schema_version: 1, kind: "lease", ...lease};
  const path = leasePath(runtimeRoot, record.resource_id);
  const existing = readLease(path);
  if (existing === null) {
    exclusiveCreateRecord(path, record);
    return {status: "acquired"};
  }
  const expired = Date.parse(existing.expires_at) <= Date.now();
  if (!expired) {
    throw new LeaseHeldError(`resource ${existing.resource_id} is leased by batch ${existing.batch_id} until ${existing.expires_at}`);
  }
  if (processAlive(inspector, existing)) {
    throw new LeaseHeldError(
      `resource ${existing.resource_id} lease is expired but its writer process is still live; timeout alone cannot steal the lease`,
    );
  }
  // Prior writer is proven absent: fence by replacement under a new epoch.
  // The caller must already have allocated the new attempt/epoch.
  atomicReplaceRecord(path, record);
  return {status: "fenced"};
}

// Exact agreement on coordinator, attempt, epoch, and fencing token is
// required for every lease-bound operation.
export function assertLeaseAuthority(
  runtimeRoot: string,
  expected: {resource_id: string; coordinator_instance_id: string; attempt_id: string; epoch: number; fencing_token_sha256: string},
): LeaseRecord {
  const path = leasePath(runtimeRoot, expected.resource_id);
  const lease = readLease(path);
  if (lease === null) {
    throw contractViolation(`no lease held for ${expected.resource_id}`);
  }
  const mismatches: string[] = [];
  if (lease.coordinator_instance_id !== expected.coordinator_instance_id) mismatches.push("coordinator");
  if (lease.attempt_id !== expected.attempt_id) mismatches.push("attempt");
  if (lease.epoch !== expected.epoch) mismatches.push("epoch");
  if (lease.fencing_token_sha256 !== expected.fencing_token_sha256) mismatches.push("fencing token");
  if (mismatches.length > 0) {
    throw contractViolation(
      `stale or foreign authority for ${expected.resource_id}: ${mismatches.join(", ")} mismatch`,
    );
  }
  return lease;
}

export function renewResourceLease(
  runtimeRoot: string,
  expected: {resource_id: string; coordinator_instance_id: string; attempt_id: string; epoch: number; fencing_token_sha256: string},
  {until}: {until: string},
): void {
  const lease = assertLeaseAuthority(runtimeRoot, expected);
  atomicReplaceRecord(leasePath(runtimeRoot, expected.resource_id), {...lease, expires_at: until});
}

export function releaseResourceLease(
  runtimeRoot: string,
  expected: {resource_id: string; coordinator_instance_id: string; attempt_id: string; epoch: number; fencing_token_sha256: string},
): void {
  assertLeaseAuthority(runtimeRoot, expected);
  rmSync(leasePath(runtimeRoot, expected.resource_id), {force: true});
}

export function showLease(runtimeRoot: string, resourceId: string): LeaseRecord | null {
  return readLease(leasePath(runtimeRoot, resourceId));
}

export function listLeases(runtimeRoot: string): LeaseRecord[] {
  const root = runtimeChild(runtimeRoot, "leases");
  if (!existsSync(root)) return [];
  const paths: string[] = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith(".json")) paths.push(path);
    }
  };
  walk(root);
  return paths.sort().map((path) => readLease(path)!).filter(Boolean);
}

export function attachLeaseProcessIdentity(
  runtimeRoot: string,
  expected: {resource_id: string; coordinator_instance_id: string; attempt_id: string; epoch: number; fencing_token_sha256: string},
  herdr: Record<string, unknown>,
): void {
  const lease = assertLeaseAuthority(runtimeRoot, expected);
  if (lease.herdr !== null) throw contractViolation(`lease ${lease.resource_id} already has a HerdR process identity`);
  atomicReplaceRecord(leasePath(runtimeRoot, expected.resource_id), {...lease, herdr});
}

export function makeFencingToken(seed: unknown): string {
  return sha256Hex(canonicalJson({seed, random: Math.random(), at: Date.now()}));
}
