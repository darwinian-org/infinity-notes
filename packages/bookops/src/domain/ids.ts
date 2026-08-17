// Stable identifier construction and validation for BookOps records.
import { createHash } from "node:crypto";
import { contractViolation } from "./errors.ts";
import { canonicalJson } from "../evidence/fingerprint.ts";

const SHA256 = /^[a-f0-9]{64}$/;
const SCOPE_ID = /^(?:coordinator|batches|presentations|resources)\/[\w.-]+$/;
const RESOURCE_ID = /^(?:book:[\w.-]+|shared:platform|shared:curation|production)$/;

export function isSha256(value: unknown): value is string {
  return typeof value === "string" && SHA256.test(value);
}

export function contentAddressedId(payload: unknown): string {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

export function assertScopeId(value: string, label: string): string {
  if (!SCOPE_ID.test(value)) {
    throw contractViolation(`${label} must be a scope id (coordinator|batches|presentations|resources)/<id>: ${value}`);
  }
  return value;
}

export function assertResourceId(value: string, label: string): string {
  if (!RESOURCE_ID.test(value)) {
    throw contractViolation(`${label} must be a global resource id (book:<id>, shared:platform, shared:curation, production): ${value}`);
  }
  return value;
}

export function coordinatorScope(instanceId: string): string {
  return `coordinator/${instanceId}`;
}

export function batchScope(batchId: string): string {
  return `batches/${batchId}`;
}

export function presentationScope(presentationId: string): string {
  return `presentations/${presentationId}`;
}
