import {existsSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {REVIEW_SESSION, validateRecord} from "../domain/contracts.ts";
import {REVIEW_GATE_ADAPTERS} from "./gate-adapters.ts";
import {applyReviewDecision, assertPrivateCompletionReviewReady, reviewApplicationPaths} from "./applications.ts";
import type {ReviewPacket} from "./packets.ts";
import type {ReviewSession} from "./prepare.ts";
import {recordReviewDecision, verifyReviewDecision} from "./records.ts";
import {buildReviewPolicy, classifyReviewPolicy, policyPath as reviewPolicyPath} from "./policy.ts";
import {planAccountablePolicyMigration} from "./migrate-policy.ts";
import {atomicReplaceRecord, exclusiveCreateRecord} from "../filesystem/durable-fs.ts";
import {reviewPolicySha256 as hashReviewPolicy, type ReviewPolicy} from "@infinity-notes/review-contracts";

export interface ReviewFinishPlan {
  schema_version: 1;
  status: "planned";
  presentation_id: string;
  gate_id: string;
  packet_id: string;
  decision_status: "approved" | "changes_requested" | "rejected";
  expected_milestone: string;
  review_policy_sha256: string | null;
  policy_path: string | null;
  migration_paths: string[];
  changed_paths: string[];
  decision_path: string;
}

export interface ReviewFinishResult extends Omit<ReviewFinishPlan, "status"> {
  status: "applied" | "recorded";
  derived_milestone: string | null;
}

function sessionApplyAdapter(session: ReviewSession, configured: string | null): string | null {
  if (configured) return configured;
  if (session.human_decision_required === false) return null;
  if (session.human_decision_required === undefined) {
    if (session.gate_id === "gap-accepted") return "gap-review";
    if (session.gate_id === "decoder-accepted") return "decoder-review";
    if (session.gate_id === "release-eligible") return "release-eligibility-review";
  }
  return null;
}

function relativeDecisionPath(session: ReviewSession, packet: ReviewPacket): string {
  return `book-build/reviews/${session.gate_id}-${packet.packet_id.slice(0, 16)}.json`;
}

export function planReviewFinish({bookRoot, session, packet, decision}: {
  bookRoot: string;
  session: ReviewSession;
  packet: ReviewPacket;
  decision: unknown;
}): ReviewFinishPlan {
  validateRecord(session, REVIEW_SESSION);
  if (session.status !== "ready" || session.blockers.length > 0) {
    throw new Error(`review session is blocked: ${session.blockers.join("; ") || "not ready"}`);
  }
  if (session.packet_id !== packet.packet_id) throw new Error("review session packet binding mismatch");
  const adapter = REVIEW_GATE_ADAPTERS[session.gate_id];
  const applyAdapter = adapter ? sessionApplyAdapter(session, adapter.applyAdapter) : null;
  if (!adapter || !applyAdapter) {
    throw new Error(`review gate does not accept a human decision: ${session.gate_id}`);
  }
  const verified = verifyReviewDecision({bookRoot, packet, decision}) as Record<string, unknown>;
  const status = verified.status as "approved" | "changes_requested" | "rejected";
  if (status === "approved" && applyAdapter === "private-completion-review") {
    assertPrivateCompletionReviewReady(bookRoot);
  }
  const decisionPath = relativeDecisionPath(session, packet);
  let reviewPolicySha256: string | null = null;
  let policyPath: string | null = null;
  let migrationPaths: string[] = [];
  if (packet.schema_version === 2) {
    const classification = classifyReviewPolicy({bookRoot, presentationId: session.presentation_id});
    if (classification.state === "blocked" || classification.state === "retain-legacy") {
      throw new Error(`accountable review policy is unavailable: ${classification.blockers.join("; ") || classification.state}`);
    }
    let policy = classification.policy;
    if (classification.state === "eligible-unanchored" && status === "approved") {
      if (packet.review_policy_sha256 !== null || packet.expected_reviewer !== null) {
        throw new Error("unanchored review packet unexpectedly claims a policy reviewer");
      }
      policy = buildReviewPolicy(session.presentation_id, verified as {
        reviewer: {identity: string; role: string}; reviewed_at: string;
      });
      reviewPolicySha256 = hashReviewPolicy(policy);
      policyPath = reviewPolicyPath(reviewPolicySha256);
      migrationPaths = planAccountablePolicyMigration({bookRoot, presentationId: session.presentation_id,
        policy, anchorDecisionPath: decisionPath}).mutations.map((mutation) => mutation.path);
    } else {
      if (packet.review_policy_sha256 !== classification.policy_sha256) {
        throw new Error("review packet policy binding drift");
      }
      reviewPolicySha256 = classification.policy_sha256;
      policyPath = classification.policy_path;
      if (status === "approved") {
        migrationPaths = planAccountablePolicyMigration({bookRoot, presentationId: session.presentation_id})
          .mutations.map((mutation) => mutation.path);
      }
    }
  }
  const adapterPaths = status === "approved" ? reviewApplicationPaths(applyAdapter) : [];
  const changedPaths = status === "approved"
    ? [...(policyPath && !existsSync(join(resolve(bookRoot), policyPath)) ? [policyPath] : []),
      ...new Set([...migrationPaths, ...adapterPaths])]
    : [];
  return {
    schema_version: 1,
    status: "planned",
    presentation_id: session.presentation_id,
    gate_id: session.gate_id,
    packet_id: packet.packet_id,
    decision_status: status,
    expected_milestone: session.gate_id,
    review_policy_sha256: reviewPolicySha256,
    policy_path: policyPath,
    migration_paths: migrationPaths,
    changed_paths: changedPaths,
    decision_path: decisionPath,
  };
}

export function finishReview({bookRoot, session, packet, decision, apply, derive}: {
  bookRoot: string;
  session: ReviewSession;
  packet: ReviewPacket;
  decision: unknown;
  apply: boolean;
  derive: () => string | null;
}): ReviewFinishPlan | ReviewFinishResult {
  const plan = planReviewFinish({bookRoot, session, packet, decision});
  if (!apply) return plan;
  const root = resolve(bookRoot);
  const target = join(root, plan.decision_path);
  if (existsSync(target)) throw new Error(`review decision record already exists: ${plan.decision_path}`);
  const backups = new Map(plan.changed_paths.map((path) => {
    const absolute = join(root, path);
    return [path, existsSync(absolute) ? readFileSync(absolute) : null] as const;
  }));
  try {
    const classification = packet.schema_version === 2
      ? classifyReviewPolicy({bookRoot: root, presentationId: session.presentation_id}) : null;
    const verified = decision as {reviewer: {identity: string; role: string}; reviewed_at: string};
    let policy: ReviewPolicy | null = classification?.policy ?? null;
    if (packet.schema_version === 2 && classification?.state === "eligible-unanchored"
      && plan.decision_status === "approved") {
      policy = buildReviewPolicy(session.presentation_id, verified);
    }
    if (plan.decision_status === "approved" && plan.policy_path && !existsSync(join(root, plan.policy_path))) {
      if (!policy || hashReviewPolicy(policy) !== plan.review_policy_sha256) {
        throw new Error("review policy creation evidence drift");
      }
      exclusiveCreateRecord(join(root, plan.policy_path), policy);
    }
    recordReviewDecision({bookRoot: root, packet, decision, outputPath: target});
    if (plan.decision_status !== "approved") {
      return {...plan, status: "recorded", derived_milestone: derive()};
    }
    if (plan.changed_paths.length === 0) {
      return {...plan, status: "recorded", derived_milestone: derive()};
    }
    if (packet.schema_version === 2 && plan.migration_paths.length > 0) {
      const migration = classification?.state === "eligible-unanchored" && policy
        ? planAccountablePolicyMigration({bookRoot: root, presentationId: session.presentation_id,
          policy, anchorDecisionPath: plan.decision_path})
        : planAccountablePolicyMigration({bookRoot: root, presentationId: session.presentation_id});
      if (migration.policy_sha256 !== plan.review_policy_sha256
        || JSON.stringify(migration.mutations.map((item) => item.path)) !== JSON.stringify(plan.migration_paths)) {
        throw new Error("review policy migration plan drift");
      }
      for (const path of plan.migration_paths) atomicReplaceRecord(join(root, path), migration.next_records[path]);
    }
    const adapter = REVIEW_GATE_ADAPTERS[session.gate_id]!;
    const applyAdapter = sessionApplyAdapter(session, adapter.applyAdapter);
    if (!applyAdapter) throw new Error(`review gate does not accept a human decision: ${session.gate_id}`);
    applyReviewDecision({applyAdapter, bookRoot: root, packet, decision,
      decisionPath: plan.decision_path,
      ...(plan.review_policy_sha256 ? {reviewPolicySha256: plan.review_policy_sha256} : {}),
      decisionVerified: true});
    const derivedMilestone = derive();
    if (derivedMilestone !== plan.expected_milestone) {
      throw new Error(`review application did not reach ${plan.expected_milestone}; derived ${String(derivedMilestone)}`);
    }
    return {...plan, status: "applied", derived_milestone: derivedMilestone};
  } catch (error) {
    for (const [path, bytes] of backups) {
      if (bytes === null) rmSync(join(root, path), {force: true});
      else writeFileSync(join(root, path), bytes);
    }
    rmSync(target, {force: true});
    throw error;
  }
}
