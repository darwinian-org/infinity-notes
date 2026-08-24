import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {canonicalJson} from "../evidence/fingerprint.ts";
import {REVIEW_PACKET, validateRecord} from "../domain/contracts.ts";

const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

export interface ReviewPacket {
  schema_version: 1;
  kind: "review/packet";
  packet_id: string;
  presentation_id: string;
  review_type: string;
  lead_identity: string | null;
  generated_at: string;
  artifacts: Array<{path: string; sha256: string; bytes: number}>;
  decision_template: {status: "pending"; reviewer: null; reviewed_at: null; rationale: null; scores: []};
}

export function createReviewPacket({bookRoot, presentationId, reviewType, artifactPaths, leadIdentity, generatedAt}: {
  bookRoot: string; presentationId: string; reviewType: string; artifactPaths: string[];
  leadIdentity?: string | null; generatedAt: string;
}): ReviewPacket {
  const root = resolve(bookRoot);
  const artifacts = [...new Set(artifactPaths)].sort().map((path) => {
    if (path.startsWith("/") || path.includes("..")) throw new Error(`unsafe review artifact path: ${path}`);
    const bytes = readFileSync(join(root, path));
    return {path, sha256: sha256(bytes), bytes: bytes.byteLength};
  });
  if (artifacts.length === 0) throw new Error("review packet requires at least one artifact");
  const core = {presentation_id: presentationId, review_type: reviewType,
    lead_identity: leadIdentity ?? null, generated_at: generatedAt, artifacts};
  const packet: ReviewPacket = {schema_version: 1, kind: "review/packet",
    packet_id: sha256(canonicalJson(core)), ...core,
    decision_template: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []}};
  validateRecord(packet, REVIEW_PACKET);
  return packet;
}
