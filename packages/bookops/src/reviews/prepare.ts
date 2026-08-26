import {existsSync, lstatSync, readFileSync, readdirSync} from "node:fs";
import {join, relative, resolve, sep} from "node:path";
import {REVIEW_SESSION, validateRecord} from "../domain/contracts.ts";
import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {GATE_CATALOG, validatorBundleFingerprint} from "../evidence/gate-catalog.ts";
import {milestoneRank} from "../evidence/invalidation.ts";
import type {MilestoneReport} from "../evidence/scanner.ts";
import {REVIEW_GATE_ADAPTERS} from "./gate-adapters.ts";
import {privateCompletionReviewBlockers} from "./applications.ts";
import {createReviewPacket, type ReviewPacket} from "./packets.ts";
import {classifyReviewPolicy, type ReviewPolicyClassification} from "./policy.ts";

export interface ReviewSession {
  schema_version: 1;
  kind: "review/session";
  session_id: string;
  presentation_id: string;
  gate_id: string;
  prerequisite_gate: string | null;
  view: string;
  packet_id: string;
  validator_fingerprint: string;
  artifact_manifest_sha256: string;
  generated_at: string;
  remote_policy: "forbidden" | "public-safe-render-only";
  public_preview_eligible: boolean;
  human_decision_required?: boolean;
  agent_verification_required?: boolean;
  material_questions: string[];
  changed_artifacts: string[];
  status: "ready" | "blocked";
  blockers: string[];
}

export interface PrepareReviewSessionInput {
  repositoryRoot: string;
  bookRoot: string;
  presentationId: string;
  report: MilestoneReport;
  generatedAt: string;
  gateId?: string;
  leadIdentity?: string | null;
  previousArtifacts?: Record<string, string>;
}

export interface PreparedReviewSession {
  session: ReviewSession;
  packet: ReviewPacket;
}

function portable(root: string, absolute: string): string {
  return relative(root, absolute).split(sep).join("/");
}

function expandDeclaredPath(root: string, declared: string): string[] {
  const target = join(root, declared);
  const stats = lstatSync(target);
  if (stats.isSymbolicLink()) throw new Error(`review artifact must not be a symlink: ${declared}`);
  if (stats.isFile()) return [declared];
  if (!stats.isDirectory()) throw new Error(`review artifact must be a file or directory: ${declared}`);
  const files: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const absolute = join(directory, entry.name);
      const relativePath = portable(root, absolute);
      if (entry.isSymbolicLink()) throw new Error(`review artifact must not contain symlinks: ${relativePath}`);
      if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile()) files.push(relativePath);
      else throw new Error(`review artifact has unsupported filesystem type: ${relativePath}`);
    }
  };
  walk(target);
  return files;
}

function targetGate(report: MilestoneReport, explicit?: string): string {
  if (explicit) return explicit;
  if (report.first_blocker?.milestone) return report.first_blocker.milestone;
  const current = GATE_CATALOG.findIndex((gate) => gate.gateId === report.milestone);
  return GATE_CATALOG[Math.min(Math.max(current + 1, 0), GATE_CATALOG.length - 1)]!.gateId;
}

function legacyGatePrerequisiteBlockers(bookRoot: string, gateId: string): string[] {
  if (gateId !== "graph-approved") return [];
  try {
    const profile = JSON.parse(readFileSync(join(bookRoot, "book-build/book-profile.json"), "utf8")) as {
      editorial_approval?: {status?: unknown; reviewer?: {identity?: unknown}};
    };
    const approval = profile.editorial_approval;
    if (approval?.status === "approved" && typeof approval.reviewer?.identity === "string" &&
      approval.reviewer.identity.trim().length > 0) return [];
  } catch {
    return ["lead editorial approval could not be verified from book-build/book-profile.json"];
  }
  return ["lead editorial approval must be recorded before independent graph review"];
}

export function prepareReviewSession(input: PrepareReviewSessionInput): PreparedReviewSession {
  const repositoryRoot = resolve(input.repositoryRoot);
  const bookRoot = resolve(input.bookRoot);
  const gateId = targetGate(input.report, input.gateId);
  const gate = GATE_CATALOG.find((candidate) => candidate.gateId === gateId);
  const adapter = REVIEW_GATE_ADAPTERS[gateId];
  if (!gate || !adapter) throw new Error(`unknown review gate: ${gateId}`);

  const blockers: string[] = [];
  const artifactPaths: string[] = [];
  for (const declared of adapter.localArtifactPaths) {
    if (!existsSync(join(bookRoot, declared))) {
      blockers.push(`required review artifact is missing: ${declared}`);
      continue;
    }
    artifactPaths.push(...expandDeclaredPath(bookRoot, declared));
  }
  let policy: ReviewPolicyClassification;
  try {
    policy = classifyReviewPolicy({bookRoot, presentationId: input.presentationId});
  } catch {
    policy = {state: "blocked", policy: null, policy_sha256: null, policy_path: null,
      anchor_decision_path: null, blockers: ["review policy could not be classified from the current dossier"]};
  }
  blockers.push(...policy.blockers);
  if (gateId === "private-authoring-complete") {
    blockers.push(...privateCompletionReviewBlockers(bookRoot));
  }
  if (policy.state === "retain-legacy") blockers.push(...legacyGatePrerequisiteBlockers(bookRoot, gateId));
  if (input.gateId && input.report.first_blocker &&
    milestoneRank(gateId) > milestoneRank(input.report.first_blocker.milestone)) {
    blockers.push(`requested review gate is downstream of current blocker: ${input.report.first_blocker.milestone}`);
  }
  if (artifactPaths.length === 0) throw new Error(`review gate ${gateId} has no readable artifacts`);

  const packet = policy.state === "retain-legacy"
    ? createReviewPacket({bookRoot, presentationId: input.presentationId, reviewType: gateId,
      artifactPaths, leadIdentity: input.leadIdentity ?? null, generatedAt: input.generatedAt})
    : createReviewPacket({bookRoot, presentationId: input.presentationId, reviewType: gateId,
      artifactPaths, reviewPolicy: policy.policy, generatedAt: input.generatedAt});
  const artifactManifestSha256 = sha256Hex(canonicalJson(packet.artifacts));
  const changedArtifacts = input.previousArtifacts
    ? packet.artifacts.filter((artifact) => input.previousArtifacts?.[artifact.path] !== artifact.sha256)
      .map((artifact) => artifact.path)
    : [];
  const previewEligible = adapter.remotePolicy === "public-safe-render-only" &&
    milestoneRank(input.report.milestone) >= milestoneRank("rendered") && blockers.length === 0;
  const core = {
    schema_version: 1 as const,
    kind: "review/session" as const,
    presentation_id: input.presentationId,
    gate_id: gateId,
    prerequisite_gate: gate.prerequisite,
    view: adapter.view,
    packet_id: packet.packet_id,
    validator_fingerprint: validatorBundleFingerprint(repositoryRoot, gate),
    artifact_manifest_sha256: artifactManifestSha256,
    generated_at: input.generatedAt,
    remote_policy: adapter.remotePolicy,
    public_preview_eligible: previewEligible,
    human_decision_required: adapter.decisionContract !== null,
    agent_verification_required: gate.agentVerificationRequired,
    material_questions: [...adapter.materialQuestions],
    changed_artifacts: changedArtifacts,
    status: (blockers.length === 0 ? "ready" : "blocked") as "ready" | "blocked",
    blockers,
  };
  const session: ReviewSession = {...core, session_id: sha256Hex(canonicalJson(core))};
  validateRecord(session, REVIEW_SESSION);
  return {session, packet};
}
