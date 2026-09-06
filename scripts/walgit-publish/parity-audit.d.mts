// ABOUTME: Type declarations for the parity audit's object classifier.
// ABOUTME: Lets TypeScript consumers compare built and live bytes through the single .mjs implementation.
export interface ClassifiedObject {
  path: string;
  kind: string;
  class: "identical" | "equivalent" | "differs" | "missing_live" | "extra_live";
  json_delta?: unknown;
}
export function classifyObjects(
  built: Array<{path: string; bytes: Buffer}>,
  live: Array<{path: string; bytes: Buffer}>,
): ClassifiedObject[];
