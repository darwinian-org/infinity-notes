// ABOUTME: Type declarations for the Walgit git client used by release custody.
// ABOUTME: Only the materialization entry point is declared; the rest stays script-internal.
export function fetchAndMaterializePacket(input: {
  baseUrl: string;
  slug: string;
  sha: string;
  tokenSource: unknown;
  destination: string;
  onSpawn?: unknown;
  tempRoot?: string;
}): Promise<unknown>;
export function pushTreeToWalgit(input: {
  baseUrl: string;
  slug: string;
  treeRoot: string;
  commitMessage: string;
  tokenSource: unknown;
  onSpawn?: unknown;
  tempRoot?: string;
  now?: () => Date;
}): Promise<{sha: string; slug: string; status: "pushed" | "existing"; verified: true}>;
export function pushPacketToWalgit(input: {
  baseUrl: string;
  slug: string;
  packetRoot: string;
  packetSha256: string;
  tokenSource: unknown;
  onSpawn?: unknown;
  tempRoot?: string;
  now?: () => Date;
}): Promise<{sha: string; slug: string; status: "pushed" | "existing"; verified: true; packetSha256: string}>;
export function ensureWalgitRepository(input: {
  baseUrl: string;
  slug: string;
  tokenSource: unknown;
  fetchImpl?: (url: URL | string, init?: RequestInit) => Promise<Response>;
}): Promise<{status: "created" | "existing"}>;
