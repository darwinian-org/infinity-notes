// Registry store: reviewed local presentations and non-authorable external
// records. Registry membership is never source-processing or publication
// permission, and registry records may never carry private source material,
// reviewer identities, or secrets.
import { join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import {
  atomicReplaceRecord,
  exclusiveCreateRecord,
  readValidatedRecord,
} from "../filesystem/durable-fs.ts";
import { contractViolation } from "../domain/errors.ts";
import { EXTERNAL_REGISTRY, LOCAL_REGISTRY, WALGIT_REGISTRY } from "../domain/contracts.ts";
import { runtimeChild } from "../filesystem/paths.ts";

const PROHIBITED_KEY = /(?:reviewer|secret|token|password|credential|api[_-]?key|authorization)/i;
const PROHIBITED_VALUE_PATH = /(?:^|\/)(?:source-private|source-normalized)(?:\/|$)/;

export function assertNoProhibitedContent(value: unknown, label: string): void {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) assertNoProhibitedContent(item, label);
    return;
  }
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    if (PROHIBITED_KEY.test(key)) {
      throw contractViolation(`${label} must not contain reviewer identities or secrets (field '${key}')`);
    }
    if (typeof inner === "string" && PROHIBITED_VALUE_PATH.test(inner)) {
      throw contractViolation(`${label} must not reference private source paths ('${inner}')`);
    }
    assertNoProhibitedContent(inner, label);
  }
}

export interface RegistryStore {
  runtimeRoot: string;
}

function localPath(runtimeRoot: string, presentationId: string): string {
  return runtimeChild(runtimeRoot, "registry", "books", `${presentationId}.json`);
}

function externalPath(runtimeRoot: string, presentationId: string): string {
  return runtimeChild(runtimeRoot, "registry", "external", `${presentationId}.json`);
}

function walgitPath(runtimeRoot: string, presentationId: string): string {
  return runtimeChild(runtimeRoot, "registry", "walgit", `${presentationId}.json`);
}

export function recordWalgitPresentation(
  runtimeRoot: string,
  record: Record<string, unknown>,
): void {
  assertNoProhibitedContent(record, "walgit registry record");
  exclusiveCreateRecord(walgitPath(runtimeRoot, String(record.presentation_id)), {
    schema_version: 1,
    kind: WALGIT_REGISTRY.kind,
    ...record,
  });
}

export function showWalgitPresentation(runtimeRoot: string, presentationId: string): Record<string, unknown> | null {
  const path = walgitPath(runtimeRoot, presentationId);
  return existsSync(path) ? readValidatedRecord<Record<string, unknown>>(path, WALGIT_REGISTRY) : null;
}

export function listWalgitPresentations(runtimeRoot: string): string[] {
  const directory = runtimeChild(runtimeRoot, "registry", "walgit");
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)).sort();
}

/** Adoption is a status change that names the workspace the packet became. */
export function setWalgitPresentationStatus(
  runtimeRoot: string,
  presentationId: string,
  status: "observed" | "adopted" | "refused" | "retired",
  reason: string,
  adoptedWorkspaceRoot: string | null = null,
): void {
  const path = walgitPath(runtimeRoot, presentationId);
  if (!existsSync(path)) {
    throw contractViolation(`cannot change status of an unobserved walgit presentation: ${presentationId}`);
  }
  const record = readValidatedRecord<Record<string, unknown>>(path, WALGIT_REGISTRY);
  atomicReplaceRecord(path, {
    ...record,
    status,
    status_reason: reason,
    adopted_workspace_root: adoptedWorkspaceRoot ?? record.adopted_workspace_root ?? null,
  });
}

export function registerLocalPresentation(
  runtimeRoot: string,
  record: Record<string, unknown>,
): void {
  assertNoProhibitedContent(record, "local registry record");
  exclusiveCreateRecord(localPath(runtimeRoot, String(record.presentation_id)), {
    schema_version: 1,
    kind: LOCAL_REGISTRY.kind,
    ...record,
  });
}

export function recordExternalPresentation(
  runtimeRoot: string,
  record: Record<string, unknown>,
): void {
  // External records are observations of remote state; they are never
  // schedulable and never invent a local workspace.
  assertNoProhibitedContent(record, "external registry record");
  if ("workspace_root" in record) {
    throw contractViolation("external registry records must not invent a local workspace");
  }
  exclusiveCreateRecord(externalPath(runtimeRoot, String(record.presentation_id)), {
    schema_version: 1,
    kind: EXTERNAL_REGISTRY.kind,
    ...record,
  });
}

export function showLocalPresentation(runtimeRoot: string, presentationId: string): Record<string, unknown> | null {
  const path = localPath(runtimeRoot, presentationId);
  if (!existsSync(path)) return null;
  return readValidatedRecord<Record<string, unknown>>(path, LOCAL_REGISTRY);
}

export function listLocalPresentations(runtimeRoot: string): string[] {
  const directory = runtimeChild(runtimeRoot, "registry", "books");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.replace(/\.json$/, ""))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

/**
 * Records how a book reached production. Separate from `status`, which is about whether
 * the book is being worked on: a retired book can still have been grandfathered, and a
 * paused one can still have derived its milestone.
 */
export function setLocalPresentationPublicationBasis(
  runtimeRoot: string,
  presentationId: string,
  basis: "unpublished" | "derived" | "grandfathered" | "editorial-correction",
  reason: string,
): void {
  const path = localPath(runtimeRoot, presentationId);
  if (!existsSync(path)) {
    throw contractViolation(`cannot set the publication basis of an unregistered presentation: ${presentationId}`);
  }
  const record = readValidatedRecord<Record<string, unknown>>(path, LOCAL_REGISTRY);
  atomicReplaceRecord(path, {...record, publication_basis: basis, status_reason: reason});
}

export function setLocalPresentationStatus(
  runtimeRoot: string,
  presentationId: string,
  status: "active" | "paused" | "retired",
  reason: string,
  changedAt: string,
): void {
  const path = localPath(runtimeRoot, presentationId);
  if (!existsSync(path)) {
    throw contractViolation(`cannot change status of an unregistered presentation: ${presentationId}`);
  }
  const record = readValidatedRecord<Record<string, unknown>>(path, LOCAL_REGISTRY);
  const next = {...record, status, status_reason: reason, changed_at: changedAt};
  delete (next as Record<string, unknown>).changed_at;
  atomicReplaceRecord(path, {
    ...record,
    status,
    status_reason: reason,
  });
}
