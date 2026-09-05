// ABOUTME: Type declarations for preservation-release.mjs, the helpers a preservation release relies on.
// ABOUTME: Mirrors the runtime exports exactly so release-ops custody can call them under the typechecker.

export interface VerifiedPreservedTree {
  id: string;
  treeSha256: string;
  recordSha256: string;
  recordBytesSha256: string;
  nonClaim: string;
}

export interface SynthesizedImageManifest {
  schema_version: 1;
  files: Array<{path: string; sha256: string; bytes: number; mime: string; publishable: true}>;
}

export function preservationTreeDigest(treeRoot: string): string;
export function verifyPreservedTree(treeRoot: string): VerifiedPreservedTree;
export function synthesizeImageManifest(treeRoot: string): SynthesizedImageManifest;
