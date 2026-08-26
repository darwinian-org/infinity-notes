import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {runtimeChild} from "../filesystem/paths.ts";

export interface ReviewPreviewRecord {
  schema_version: 1;
  kind: "review/preview";
  presentation_id: string;
  packet_id: string;
  snapshot_id: string;
  deployment_name: string;
  url: string;
  expires_at: string;
  created_at: string;
  status: "active" | "closed";
  closed_at: string | null;
}

function path(runtimeRoot: string, presentationId: string): string {
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/u.test(presentationId)) throw new Error("preview presentation id is invalid");
  return runtimeChild(runtimeRoot, "review-previews", `${presentationId}.json`);
}

export function reviewPreview(runtimeRoot: string, presentationId: string): ReviewPreviewRecord | null {
  const target = path(runtimeRoot, presentationId);
  return existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) as ReviewPreviewRecord : null;
}

export function recordReviewPreview(runtimeRoot: string,
  input: Omit<ReviewPreviewRecord, "schema_version" | "kind" | "status" | "closed_at">): ReviewPreviewRecord {
  const existing = reviewPreview(runtimeRoot, input.presentation_id);
  if (existing?.status === "active") throw new Error(`review preview is already active at ${existing.url}`);
  if (!/^[a-f0-9]{64}$/u.test(input.packet_id) || !/^[a-f0-9]{64}$/u.test(input.snapshot_id) ||
    !input.deployment_name.startsWith("infinity-notes-review-") || Number.isNaN(Date.parse(input.expires_at))) {
    throw new Error("review preview identity is invalid");
  }
  const record: ReviewPreviewRecord = {schema_version: 1, kind: "review/preview", ...input,
    status: "active", closed_at: null};
  const target = path(runtimeRoot, input.presentation_id);
  mkdirSync(runtimeChild(runtimeRoot, "review-previews"), {recursive: true, mode: 0o700});
  writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`, {mode: 0o600});
  return record;
}

export function settleReviewPreview(runtimeRoot: string, presentationId: string, closedAt: string): ReviewPreviewRecord | null {
  const existing = reviewPreview(runtimeRoot, presentationId);
  if (!existing || existing.status === "closed") return existing;
  const closed: ReviewPreviewRecord = {...existing, status: "closed", closed_at: closedAt};
  writeFileSync(path(runtimeRoot, presentationId), `${JSON.stringify(closed, null, 2)}\n`, {mode: 0o600});
  return closed;
}
