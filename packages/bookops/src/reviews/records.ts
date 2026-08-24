import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {validateRecord, REVIEW_DECISION} from "../domain/contracts.ts";
import type {ReviewPacket} from "./packets.ts";

const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
const fabricated = /(?:\bai\b|codex|chatgpt|assistant|language model|default reviewer|unknown|pending)/iu;
const genericRationale = /^(?:looks? good|approved|lgtm|fine|passes?)\.?$/iu;

export function verifyReviewDecision({bookRoot, packet, decision}: {bookRoot: string; packet: ReviewPacket; decision: unknown}): Record<string, unknown> {
  validateRecord(decision, REVIEW_DECISION);
  const value = decision as Record<string, any>;
  if (value.packet_id !== packet.packet_id) throw new Error("review decision packet binding mismatch");
  if (value.status !== "approved" && value.status !== "changes_requested") throw new Error("review decision must be terminal");
  if (fabricated.test(value.reviewer.identity) || fabricated.test(value.reviewer.role)) {
    throw new Error("AI or fabricated reviewer identities are forbidden");
  }
  if (packet.lead_identity && value.reviewer.identity === packet.lead_identity) {
    throw new Error("independent reviewer must differ from the lead identity");
  }
  if (value.rationale.trim().length < 40 || genericRationale.test(value.rationale.trim())) {
    throw new Error("review rationale must be specific to the bound artifacts");
  }
  const reviewedAt = Date.parse(value.reviewed_at);
  if (!Number.isFinite(reviewedAt) || reviewedAt > Date.now() || reviewedAt < Date.parse(packet.generated_at)) {
    throw new Error("review timestamp is invalid, future, or stale relative to the packet");
  }
  const root = resolve(bookRoot);
  for (const artifact of packet.artifacts) {
    const bytes = readFileSync(join(root, artifact.path));
    if (bytes.byteLength !== artifact.bytes || sha256(bytes) !== artifact.sha256) {
      throw new Error(`review artifact drift: ${artifact.path}`);
    }
  }
  return value;
}
