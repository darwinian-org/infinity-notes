// Shared scope helpers for stores.
import { runtimeChild } from "../filesystem/paths.ts";

export function runtimeChildSafe(runtimeRoot: string, ...segments: string[]): string {
  return runtimeChild(runtimeRoot, ...segments);
}

export function assertScopeId(value: string, label: string): string {
  if (!/^(?:coordinator|batches|presentations|resources)\/[\w.-]+$/.test(value)) {
    throw new Error(`${label} must be a scope id: ${value}`);
  }
  return value;
}
