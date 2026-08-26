import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {runtimeChild} from "../filesystem/paths.ts";

export interface StoredReviewSession {
  schema_version: 1;
  kind: "review/session-binding";
  packet_id: string;
  session_id: string;
  presentation_id: string;
  book_root: string;
  recorded_at: string;
  session: Record<string, unknown>;
  packet: Record<string, unknown>;
}

function directory(runtimeRoot: string): string { return runtimeChild(runtimeRoot, "review-sessions"); }

export function recordReviewSession({runtimeRoot, bookRoot, session, packet, recordedAt}: {
  runtimeRoot: string; bookRoot: string; session: Record<string, unknown>; packet: Record<string, unknown>; recordedAt: string;
}): StoredReviewSession {
  const packetId = String(packet.packet_id ?? ""), sessionId = String(session.session_id ?? "");
  if (!/^[a-f0-9]{64}$/u.test(packetId) || !/^[a-f0-9]{64}$/u.test(sessionId)) throw new Error("review session binding requires valid identities");
  const record: StoredReviewSession = {schema_version: 1, kind: "review/session-binding", packet_id: packetId,
    session_id: sessionId, presentation_id: String(session.presentation_id ?? packet.presentation_id ?? ""),
    book_root: resolve(bookRoot), recorded_at: recordedAt, session, packet};
  const root = directory(runtimeRoot); mkdirSync(root, {recursive: true, mode: 0o700});
  const target = join(root, `${packetId}.json`);
  if (existsSync(target)) {
    const existing = JSON.parse(readFileSync(target, "utf8")) as StoredReviewSession;
    if (existing.session_id !== record.session_id || existing.book_root !== record.book_root) {
      throw new Error("existing review session binding conflicts with current evidence");
    }
    return existing;
  }
  writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`, {flag: "wx", mode: 0o600});
  return record;
}

export function findReviewSession(runtimeRoot: string, packetId: string): StoredReviewSession | null {
  if (!/^[a-f0-9]{64}$/u.test(packetId)) return null;
  const path = join(directory(runtimeRoot), `${packetId}.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as StoredReviewSession : null;
}

export function latestReviewSession(runtimeRoot: string, presentationId: string): StoredReviewSession | null {
  const root = directory(runtimeRoot); if (!existsSync(root)) return null;
  const records = readdirSync(root).filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(root, name), "utf8")) as StoredReviewSession)
    .filter((record) => record.presentation_id === presentationId)
    .sort((left, right) => right.recorded_at.localeCompare(left.recorded_at));
  return records[0] ?? null;
}

export function reusableReviewSession(runtimeRoot: string, input: {
  presentationId: string;
  bookRoot: string;
  gateId: string;
  validatorFingerprint: string;
  reviewPolicySha256?: string | null;
  artifacts: Array<{path: string; sha256: string; bytes: number; reviewable_core_sha256?: string | null}>;
}): StoredReviewSession | null {
  const existing = latestReviewSession(runtimeRoot, input.presentationId);
  if (!existing || existing.book_root !== resolve(input.bookRoot) || existing.session.gate_id !== input.gateId ||
    existing.session.validator_fingerprint !== input.validatorFingerprint) return null;
  if (input.reviewPolicySha256 !== undefined
    && (existing.packet.review_policy_sha256 ?? null) !== input.reviewPolicySha256) return null;
  const stored = (existing.packet.artifacts as Array<{path: string; sha256: string; bytes: number; reviewable_core_sha256?: string | null}> | undefined) ?? [];
  const canonical = (values: Array<{path: string; sha256: string; bytes: number; reviewable_core_sha256?: string | null}>) => JSON.stringify([...values]
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return canonical(stored) === canonical(input.artifacts) ? existing : null;
}
