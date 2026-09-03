// ABOUTME: Type declarations for the BookOps event helpers the release runner uses.
// ABOUTME: Only the incident and blocker surfaces are declared; the rest stays script-internal.
export function recordReleaseIncident(input: {
  runtimeRoot: string;
  slug: string;
  releaseId: string;
  phase: string;
  error: string;
  resumeCommand: string;
  now?: () => Date;
}): {blockerId: string; eventId: string; status: string};
export function listActiveWalgitBlockers(runtimeRoot: string, slug: string): Array<Record<string, unknown>>;
export function recordPreservationRegistration(input: {
  runtimeRoot: string;
  slug: string;
  walgitSha: string;
  preservationRecordSha256: string;
  liveSnapshotSha256: string;
  reconciles: boolean;
  now?: () => Date;
}): {eventId: string; status: string};
export function appendBookOpsEvent(input: {
  runtimeRoot: string;
  slug: string;
  eventId: string;
  payloadType: string;
  payload: Record<string, unknown>;
  recordedAt: string;
}): {eventId: string; record: Record<string, unknown>; status: string};
export function listBookOpsEvents(runtimeRoot: string, slug: string): Array<Record<string, unknown>>;
