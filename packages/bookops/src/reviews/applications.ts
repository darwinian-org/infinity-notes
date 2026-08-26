import {applyGapReviewDecision} from "./records.ts";
import type {ReviewPacket} from "./packets.ts";

export function reviewApplicationPaths(applyAdapter: string | null): string[] {
  switch (applyAdapter) {
    case "gap-review": return ["book-build/coverage-ledger.json"];
    case "graph-review": return [
      "book-build/claim-ledger.json", "book-build/thread-skeleton.json", "book-build/book-profile.json",
    ];
    case "decoder-review": return ["book-build/validation-report.json"];
    case "private-completion-review": return ["book-build/book-config.json"];
    case "release-eligibility-review": return [];
    case null: return [];
    default: throw new Error(`unknown review apply adapter: ${applyAdapter}`);
  }
}

export function applyReviewDecision({applyAdapter, bookRoot, packet, decision, decisionPath, reviewPolicySha256,
  decisionVerified = false}: {
  applyAdapter: string;
  bookRoot: string;
  packet: ReviewPacket;
  decision: unknown;
  decisionPath?: string;
  reviewPolicySha256?: string;
  decisionVerified?: boolean;
}): void {
  if (applyAdapter === "gap-review") {
    applyGapReviewDecision({bookRoot, packet, decision, decisionPath, reviewPolicySha256,
      decisionVerified});
    return;
  }
  const value = decision as {status?: unknown; reviewer?: unknown; reviewed_at?: unknown; rationale?: unknown; scores?: unknown};
  if (value.status !== "approved" || !value.reviewer || typeof value.reviewed_at !== "string" ||
    typeof value.rationale !== "string") throw new Error("review application requires a verified approved human decision");
  const approval = {status: "approved", reviewer: value.reviewer, reviewed_at: value.reviewed_at,
    rationale: value.rationale};
  if (applyAdapter === "graph-review") {
    const claimPath = join(bookRoot, "book-build", "claim-ledger.json");
    const skeletonPath = join(bookRoot, "book-build", "thread-skeleton.json");
    const profilePath = join(bookRoot, "book-build", "book-profile.json");
    const claims = JSON.parse(readFileSync(claimPath, "utf8")) as Record<string, any>;
    const skeleton = JSON.parse(readFileSync(skeletonPath, "utf8")) as Record<string, any>;
    const profile = JSON.parse(readFileSync(profilePath, "utf8")) as Record<string, any>;
    if (packet.schema_version === 2) {
      const policySha256 = packet.review_policy_sha256 ?? reviewPolicySha256;
      if (!policySha256 || !decisionPath) throw new Error("accountable graph review requires policy and decision bindings");
      const accountable = {...approval, method: "human_accountable_review",
        review_policy_sha256: policySha256, review_record_path: decisionPath};
      const nextClaims = {...claims, claims: (claims.claims ?? []).map((claim: Record<string, unknown>) =>
        ({...claim, accountable_review_outcome: {...accountable}})),
      semantic_distinctness_review: {...accountable}};
      const nextSkeleton = {...skeleton, threads: (skeleton.threads ?? []).map((thread: Record<string, unknown>) =>
        ({...thread, approval_status: "approved"}))};
      const rawHash = (name: string) => createHash("sha256").update(readFileSync(join(bookRoot, "book-build", name))).digest("hex");
      const recordHash = (record: Record<string, unknown>) => createHash("sha256")
        .update(`${canonicalJson(record)}\n`).digest("hex");
      const reviewedArtifactHashes = {
        source_manifest: rawHash("source-manifest.json"), source_unit_map: rawHash("source-unit-map.json"),
        coverage_ledger: rawHash("coverage-ledger.json"), claim_ledger: recordHash(nextClaims),
        thread_skeleton: recordHash(nextSkeleton), visual_inventory: rawHash("visual-inventory.json"),
        image_manifest: rawHash("image-manifest.json"), profile_fingerprint: profile.profile_fingerprint,
      };
      const nextProfile = {...profile, accountable_approval: {...accountable, reviewed_artifact_hashes: reviewedArtifactHashes}};
      atomicReplaceRecord(claimPath, nextClaims);
      atomicReplaceRecord(skeletonPath, nextSkeleton);
      atomicReplaceRecord(profilePath, nextProfile);
      return;
    }
    if (profile.editorial_approval?.status !== "approved" || !profile.editorial_approval?.reviewer?.identity) {
      throw new Error("lead editorial approval must be recorded before independent graph approval");
    }
    if ((value.reviewer as {identity?: unknown}).identity === profile.editorial_approval.reviewer.identity) {
      throw new Error("independent graph reviewer must differ from the lead editor");
    }
    claims.claims = (claims.claims ?? []).map((claim: Record<string, unknown>) =>
      ({...claim, independent_review_outcome: {...approval}}));
    claims.semantic_distinctness_review = {...approval, method: "human_editorial_review"};
    skeleton.threads = (skeleton.threads ?? []).map((thread: Record<string, unknown>) =>
      ({...thread, approval_status: "approved"}));
    profile.independent_approval = {...approval,
      reviewed_artifact_hashes: profile.independent_approval?.reviewed_artifact_hashes};
    atomicReplaceRecord(claimPath, claims);
    atomicReplaceRecord(skeletonPath, skeleton);
    atomicReplaceRecord(profilePath, profile);
    return;
  }
  if (applyAdapter === "decoder-review") {
    if (!Array.isArray(value.scores) || value.scores.length === 0) {
      throw new Error("decoder review requires complete per-decoder score records");
    }
    for (const note of value.scores as Array<{dimensions?: Array<{score?: unknown}>}>) {
      if (!Array.isArray(note.dimensions) || note.dimensions.length === 0 ||
        note.dimensions.some((dimension) => dimension.score !== 2)) {
        throw new Error("decoder approval requires every reviewed dimension to score 2");
      }
    }
    const sections = join(bookRoot, "book-build", "sections");
    const hash = createHash("sha256");
    for (const name of readdirSync(sections).filter((item) => item.endsWith(".json")).sort()) {
      hash.update(name); hash.update("\0"); hash.update(readFileSync(join(sections, name))); hash.update("\0");
    }
    const reportPath = join(bookRoot, "book-build", "validation-report.json");
    const report = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>;
    report.decoder_acceptance = {rubric_version: 1, status: "passed",
      section_records_sha256: hash.digest("hex"), notes: value.scores,
      review: {method: "human_decoder_review", reviewer: value.reviewer, reviewed_at: value.reviewed_at}};
    atomicReplaceRecord(reportPath, report);
    return;
  }
  if (applyAdapter === "private-completion-review") {
    assertPrivateCompletionReviewReady(bookRoot);
    const configPath = join(bookRoot, "book-build", "book-config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, any>;
    if (!config.welcome?.paths_fingerprint) throw new Error("Welcome paths fingerprint is required before review application");
    config.welcome.semantic_distinctness_review = {...approval, method: "human_editorial_review",
      reviewed_paths_sha256: config.welcome.paths_fingerprint};
    atomicReplaceRecord(configPath, config);
    return;
  }
  if (applyAdapter === "release-eligibility-review") return;
  throw new Error(`review apply adapter is not implemented: ${applyAdapter}`);
}
import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {atomicReplaceRecord} from "../filesystem/durable-fs.ts";
import {canonicalJson} from "@infinity-notes/review-contracts";

const meaningful = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const record = (value: unknown): value is Record<string, any> => Boolean(value)
  && typeof value === "object" && !Array.isArray(value);
const exactKeys = (value: unknown, expected: string[]): boolean => record(value)
  && Object.keys(value).sort().join("\0") === [...expected].sort().join("\0");

export function privateCompletionReviewBlockers(bookRoot: string): string[] {
  const build = join(bookRoot, "book-build");
  let config: Record<string, any>, profile: Record<string, any>, skeleton: Record<string, any>;
  try {
    config = JSON.parse(readFileSync(join(build, "book-config.json"), "utf8"));
    profile = JSON.parse(readFileSync(join(build, "book-profile.json"), "utf8"));
    skeleton = JSON.parse(readFileSync(join(build, "thread-skeleton.json"), "utf8"));
  } catch (error) {
    return [`Welcome review prerequisites are unreadable: ${(error as Error).message}`];
  }
  const blockers: string[] = [];
  const paths = config.welcome?.reading_paths;
  if (!Number.isSafeInteger(profile.welcome_path_minimum) || profile.welcome_path_minimum < 7) {
    blockers.push("Welcome path minimum must be an integer of at least 7");
  }
  const minimum = Math.max(7, Number.isSafeInteger(profile.welcome_path_minimum)
    ? profile.welcome_path_minimum : 7);
  if (!exactKeys(config.welcome, ["summary", "reading_paths", "paths_fingerprint", "semantic_distinctness_review"])) {
    blockers.push("Welcome record has unknown or missing fields before architecture review");
  }
  if (!exactKeys(config.welcome?.semantic_distinctness_review,
    ["status", "reviewer", "reviewed_at", "rationale"])
    || config.welcome.semantic_distinctness_review.status !== "pending"
    || config.welcome.semantic_distinctness_review.reviewer !== null
    || config.welcome.semantic_distinctness_review.reviewed_at !== null
    || config.welcome.semantic_distinctness_review.rationale !== null) {
    blockers.push("Welcome semantic distinctness review must be an exact pending record before human review");
  }
  if (!Array.isArray(config.welcome?.summary) || config.welcome.summary.length === 0
    || !config.welcome.summary.every(meaningful)) {
    blockers.push("Welcome review requires a non-empty summary");
  }
  if (!Array.isArray(paths) || paths.length < minimum) {
    blockers.push(`Welcome review requires at least ${minimum} canonical reading paths`);
    return blockers;
  }
  const approvedThreads = new Map((skeleton.threads ?? [])
    .filter((thread: Record<string, unknown>) => thread.approval_status === "approved")
    .map((thread: Record<string, unknown>) => [thread.thread_name, thread.claim_id]));
  const approvedClaims = new Set(approvedThreads.values());
  const pathIds = new Set<string>();
  const graphRoots = (skeleton.threads ?? [])
    .filter((thread: Record<string, unknown>) => thread.parent_thread_id === null);
  if (graphRoots.length !== 1) blockers.push("Welcome review requires exactly one approved graph root");
  const graphRoot = graphRoots[0]?.thread_name;
  if (!meaningful(config.root_thread) || config.root_thread !== graphRoot) {
    blockers.push("Welcome configured root must equal the graph root");
  }
  let includesRoot = false;
  for (const [index, path] of paths.entries()) {
    const label = `Welcome path ${index + 1}`;
    if (!exactKeys(path, ["path_id", "label", "status", "rationale", "representative_claim_ids", "items"])) {
      blockers.push(`${label} has unknown or missing fields`);
    }
    if (!meaningful(path?.path_id) || pathIds.has(path.path_id)) {
      blockers.push(`${label} requires a unique path_id`);
    } else pathIds.add(path.path_id);
    if (!meaningful(path?.label)) blockers.push(`${label} requires a label`);
    if (path?.status !== "approved") blockers.push(`${label} status must be approved before architecture review`);
    if (!meaningful(path?.rationale)) blockers.push(`${label} requires a source-specific rationale`);
    if (!Array.isArray(path?.representative_claim_ids) || path.representative_claim_ids.length === 0) {
      blockers.push(`${label} requires representative claim IDs`);
    } else {
      if (new Set(path.representative_claim_ids).size !== path.representative_claim_ids.length) {
        blockers.push(`${label} has duplicate representative claim IDs`);
      }
      for (const claimId of path.representative_claim_ids) {
        if (!approvedClaims.has(claimId)) blockers.push(`${label} references unknown or unapproved claim ${String(claimId)}`);
      }
    }
    if (!Array.isArray(path?.items) || path.items.length === 0) {
      blockers.push(`${label} requires at least one route item`);
      continue;
    }
    for (const item of path.items) {
      if (!exactKeys(item, ["thread", "description"])) {
        blockers.push(`${label} route item has unknown or missing fields`);
      }
      if (!approvedThreads.has(item?.thread)) {
        blockers.push(`${label} references unknown or unapproved thread ${String(item?.thread)}`);
      }
      if (!meaningful(item?.description)) blockers.push(`${label} route item requires a description`);
      if (item?.thread === config.root_thread) includesRoot = true;
    }
  }
  if (!includesRoot) {
    blockers.push("Welcome paths must include the configured root thread");
  }
  const fingerprint = createHash("sha256").update(canonicalJson(paths)).digest("hex");
  if (config.welcome?.paths_fingerprint !== fingerprint) {
    blockers.push("Welcome paths fingerprint must match the exact canonical reading paths");
  }
  return blockers;
}

export function assertPrivateCompletionReviewReady(bookRoot: string): void {
  const blockers = privateCompletionReviewBlockers(bookRoot);
  if (blockers.length > 0) throw new Error(blockers[0]);
}
