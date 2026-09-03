// ABOUTME: Type declarations for the shared live matrix used by the release runner.
// ABOUTME: The matrix returns digests only; prose never leaves the probe.
export interface LiveCheck { name: string; path: string; sha256: string }
export function verifyLiveSurfaces(input: {
  baseUrl: string;
  slug: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
}): Promise<{status: "passed"; checks: LiveCheck[]; liveMatrixSha256: string; chatResponseSha256: string}>;
export function verifyLiveEvidenceFile(input: {path: string; releaseId: string}): {sha256: string};
