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
