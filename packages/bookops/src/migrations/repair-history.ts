import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {contractViolation} from "../domain/errors.ts";
import {listAttempts, settleAttempt} from "../stores/epochs.ts";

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
  };
}

export function applyHistoryRepair(
  runtimeRoot: string,
  plan: HistoryRepairPlan,
  appliedAt: string,
): {quarantined: number} {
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
  for (const attempt of plan.attempts) {
    settleAttempt(
      runtimeRoot,
      attempt.attempt_id,
      "quarantined",
      appliedAt,
      attempt.reason,
    );
  }
  return {quarantined: plan.attempts.length};
}
