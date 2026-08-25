import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {canonicalJson} from "../evidence/fingerprint.ts";
import {REVIEW_PACKET, REVIEW_PACKET_V2, validateRecord} from "../domain/contracts.ts";
import {reviewableCoreSha256, reviewPolicySha256, type ReviewPolicyV1} from "@infinity-notes/review-contracts";

const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

export interface LegacyReviewPacket {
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

export interface AccountableReviewPacket {
  schema_version: 2;
  kind: "review/packet";
  packet_id: string;
  presentation_id: string;
  review_type: string;
  review_policy_sha256: string | null;
  expected_reviewer: {identity: string; role: string} | null;
  generated_at: string;
  artifacts: Array<{path: string; sha256: string; bytes: number; reviewable_core_sha256: string | null}>;
  decision_template: {status: "pending"; reviewer: null; reviewed_at: null; rationale: null; scores: []};
}

export type ReviewPacket = LegacyReviewPacket | AccountableReviewPacket;

export function createReviewPacket({bookRoot, presentationId, reviewType, artifactPaths, leadIdentity, reviewPolicy, generatedAt}: {
  bookRoot: string; presentationId: string; reviewType: string; artifactPaths: string[];
  leadIdentity?: string | null; reviewPolicy?: ReviewPolicyV1 | null; generatedAt: string;
}): ReviewPacket {
  const root = resolve(bookRoot);
  const rawArtifacts = [...new Set(artifactPaths)].sort().map((path) => {
    if (path.startsWith("/") || path.includes("..")) throw new Error(`unsafe review artifact path: ${path}`);
    const bytes = readFileSync(join(root, path));
    return {path, sha256: sha256(bytes), bytes: bytes.byteLength};
  });
  if (rawArtifacts.length === 0) throw new Error("review packet requires at least one artifact");
  if (reviewPolicy !== undefined) {
    const policy = reviewPolicy;
    if (policy && policy.presentation_id !== presentationId) throw new Error("review policy presentation binding mismatch");
    const artifacts = rawArtifacts.map((artifact) => {
      if (!artifact.path.endsWith(".json")) return {...artifact, reviewable_core_sha256: null};
      const value = JSON.parse(readFileSync(join(root, artifact.path), "utf8"));
      try {
        return {...artifact, reviewable_core_sha256: reviewableCoreSha256(artifact.path, value)};
      } catch (error) {
        if (!(error instanceof Error) || !/unsupported reviewable artifact/iu.test(error.message)) throw error;
        return {...artifact, reviewable_core_sha256: null};
      }
    });
    const core = {presentation_id: presentationId, review_type: reviewType,
      review_policy_sha256: policy ? reviewPolicySha256(policy) : null,
      expected_reviewer: policy?.reviewer ?? null, generated_at: generatedAt, artifacts};
    const packet: AccountableReviewPacket = {schema_version: 2, kind: "review/packet",
      packet_id: sha256(canonicalJson(core)), ...core,
      decision_template: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []}};
    validateRecord(packet, REVIEW_PACKET_V2);
    return packet;
  }
  const core = {presentation_id: presentationId, review_type: reviewType,
    lead_identity: leadIdentity ?? null, generated_at: generatedAt, artifacts: rawArtifacts};
  const packet: LegacyReviewPacket = {schema_version: 1, kind: "review/packet",
    packet_id: sha256(canonicalJson(core)), ...core,
    decision_template: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []}};
  validateRecord(packet, REVIEW_PACKET);
  return packet;
}
