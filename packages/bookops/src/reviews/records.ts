import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, relative, resolve} from "node:path";
import {validateRecord, REVIEW_DECISION} from "../domain/contracts.ts";
import type {ReviewPacket} from "./packets.ts";
import {reviewableCoreSha256} from "@infinity-notes/review-contracts";
import {atomicReplaceRecord, exclusiveCreateRecord} from "../filesystem/durable-fs.ts";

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
  if (packet.schema_version === 1 && packet.lead_identity && value.reviewer.identity === packet.lead_identity) {
    throw new Error("independent reviewer must differ from the lead identity");
  }
  if (packet.schema_version === 2 && packet.expected_reviewer
    && (value.reviewer.identity !== packet.expected_reviewer.identity
      || value.reviewer.role !== packet.expected_reviewer.role)) {
    throw new Error("accountable review decision must match the designated policy reviewer");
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
    if (packet.schema_version === 2 && artifact.reviewable_core_sha256 !== null) {
      const record = JSON.parse(bytes.toString("utf8"));
      if (reviewableCoreSha256(artifact.path, record) !== artifact.reviewable_core_sha256) {
        throw new Error(`reviewable core drift: ${artifact.path}`);
      }
    }
  }
  return value;
}

export function recordReviewDecision({bookRoot, packet, decision, outputPath}: {
  bookRoot: string;
  packet: ReviewPacket;
  decision: unknown;
  outputPath: string;
}): Record<string, unknown> {
  const verified = verifyReviewDecision({bookRoot, packet, decision});
  const root = resolve(bookRoot), target = resolve(outputPath);
  const inside = relative(root, target);
  if (!inside || inside.startsWith("..")) throw new Error("review decision output must stay inside the private book workspace");
  exclusiveCreateRecord(target, verified);
  return verified;
}

export function applyGapReviewDecision({bookRoot, packet, decision, decisionPath, reviewPolicySha256,
  decisionVerified = false}: {
  bookRoot: string;
  packet: ReviewPacket;
  decision: unknown;
  decisionPath?: string;
  reviewPolicySha256?: string;
  decisionVerified?: boolean;
}): {updated: string} {
  if (packet.review_type !== "gap-review" && packet.review_type !== "gap" && packet.review_type !== "gap-accepted") {
    throw new Error("gap review application requires a gap-review packet");
  }
  const verified = (decisionVerified ? decision
    : verifyReviewDecision({bookRoot, packet, decision})) as Record<string, any>;
  if (verified.status !== "approved") throw new Error("only an approved gap review can advance coverage evidence");
  const coverageArtifact = packet.artifacts.find((artifact) => artifact.path === "book-build/coverage-ledger.json");
  if (!coverageArtifact) throw new Error("gap review packet must bind book-build/coverage-ledger.json");
  const coveragePath = join(resolve(bookRoot), coverageArtifact.path);
  const coverage = JSON.parse(readFileSync(coveragePath, "utf8")) as Record<string, any>;
  if (!Array.isArray(coverage.units)) throw new Error("coverage ledger units are missing");
  const next = packet.schema_version === 2
    ? (() => {
      const policySha256 = packet.review_policy_sha256 ?? reviewPolicySha256;
      if (!policySha256 || !decisionPath) {
        throw new Error("accountable gap review requires policy and decision bindings");
      }
      return {...coverage, schema_version: 2,
        units: coverage.units.map((unit: Record<string, unknown>) => ({...unit,
          review_status: "accountably_reviewed"})),
        aggregate_review: {status: "approved", reviewer: verified.reviewer,
          reviewed_at: verified.reviewed_at, rationale: verified.rationale,
          method: "human_accountable_review", review_policy_sha256: policySha256,
          review_record_path: decisionPath}};
    })()
    : {...coverage,
      units: coverage.units.map((unit: Record<string, unknown>) => ({...unit, review_status: "independently_reviewed"})),
      aggregate_review: {status: "approved", reviewer: verified.reviewer,
        reviewed_at: verified.reviewed_at, rationale: verified.rationale, method: "human_editorial_review"}};
  atomicReplaceRecord(coveragePath, next);
  return {updated: coverageArtifact.path};
}
