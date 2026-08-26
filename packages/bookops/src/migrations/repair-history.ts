import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {contractViolation} from "../domain/errors.ts";
import {listAttempts, settleAttempt} from "../stores/epochs.ts";
import {listBlockers} from "../domain/blockers.ts";
import {existsSync, mkdirSync, renameSync} from "node:fs";
import {join} from "node:path";

export interface HistoryRepairAttempt {
  attempt_id: string;
  current_state: string;
  target_state: "quarantined";
  reason: string;
}

export interface HistoryRepairPlan {
  schema_version: 1;
  kind: "runtime/history-repair-plan";
  generated_at: string;
  attempts_sha256: string;
  attempts: HistoryRepairAttempt[];
  blockers_sha256: string;
  blockers: Array<{blocker_id: string; target_state: "quarantined"; reason: string}>;
}

function legacyAdoptionBlockers(runtimeRoot: string): Record<string, unknown>[] {
  return listBlockers(runtimeRoot).filter((blocker) =>
    blocker.blocker_id.startsWith("blk-adopt-") &&
    (blocker.blocked_attempt_id == null || blocker.blocked_epoch == null || blocker.blocked_artifact_fingerprint == null));
}

function blockersFingerprint(blockers: Record<string, unknown>[]): string {
  return sha256Hex(canonicalJson(blockers.map((blocker) => ({
    blocker_id: blocker.blocker_id,
    unblock_evidence_sha256: blocker.unblock_evidence_sha256,
  }))));
}

function unsettledAttempts(runtimeRoot: string): Record<string, unknown>[] {
  return listAttempts(runtimeRoot).filter((attempt) =>
    attempt.settled_at === null
    && (attempt.state === "allocated" || attempt.state === "verified"));
}

function attemptsFingerprint(attempts: Record<string, unknown>[]): string {
  return sha256Hex(canonicalJson(attempts.map((attempt) => ({
    attempt_id: attempt.attempt_id,
    state: attempt.state,
    settled_at: attempt.settled_at,
  }))));
}

export function planHistoryRepair(runtimeRoot: string, generatedAt: string): HistoryRepairPlan {
  const attempts = unsettledAttempts(runtimeRoot);
  const blockers = legacyAdoptionBlockers(runtimeRoot);
  return {
    schema_version: 1,
    kind: "runtime/history-repair-plan",
    generated_at: generatedAt,
    attempts_sha256: attemptsFingerprint(attempts),
    attempts: attempts.map((attempt) => ({
      attempt_id: String(attempt.attempt_id),
      current_state: String(attempt.state),
      target_state: "quarantined",
      reason: "pre-I332 attempt had no durable terminal disposition",
    })),
    blockers_sha256: blockersFingerprint(blockers),
    blockers: blockers.map((blocker) => ({
      blocker_id: String(blocker.blocker_id),
      target_state: "quarantined",
      reason: "pre-I332 adoption blocker lacked bound attempt, epoch, or artifact evidence",
    })),
  };
}

export function applyHistoryRepair(
  runtimeRoot: string,
  plan: HistoryRepairPlan,
  appliedAt: string,
): {quarantined: number; quarantined_attempts: number; quarantined_blockers: number} {
  if (plan.schema_version !== 1 || plan.kind !== "runtime/history-repair-plan") {
    throw contractViolation("history repair requires a schema-version-1 plan");
  }
  const current = unsettledAttempts(runtimeRoot);
  if (attemptsFingerprint(current) !== plan.attempts_sha256) {
    throw contractViolation("history repair plan drifted; regenerate and review it");
  }
  const currentIds = current.map((attempt) => String(attempt.attempt_id));
  const plannedIds = plan.attempts.map((attempt) => attempt.attempt_id);
  if (canonicalJson(currentIds) !== canonicalJson(plannedIds)) {
    throw contractViolation("history repair attempt set drifted");
  }
  const currentBlockers = legacyAdoptionBlockers(runtimeRoot);
  if (blockersFingerprint(currentBlockers) !== plan.blockers_sha256 ||
    canonicalJson(currentBlockers.map((blocker) => blocker.blocker_id)) !== canonicalJson(plan.blockers.map((blocker) => blocker.blocker_id))) {
    throw contractViolation("history repair blocker set drifted");
  }
  for (const attempt of plan.attempts) {
    settleAttempt(
      runtimeRoot,
      attempt.attempt_id,
      "quarantined",
      appliedAt,
      attempt.reason,
    );
  }
  const quarantineDirectory = join(runtimeRoot, "quarantine", "blockers");
  mkdirSync(quarantineDirectory, {recursive: true, mode: 0o700});
  for (const blocker of plan.blockers) {
    const source = join(runtimeRoot, "blockers", `${blocker.blocker_id}.json`);
    const target = join(quarantineDirectory, `${blocker.blocker_id}.json`);
    if (!existsSync(source) || existsSync(target)) throw contractViolation(`cannot quarantine legacy blocker without no-clobber source/target: ${blocker.blocker_id}`);
    renameSync(source, target);
  }
  return {quarantined: plan.attempts.length + plan.blockers.length,
    quarantined_attempts: plan.attempts.length, quarantined_blockers: plan.blockers.length};
}
