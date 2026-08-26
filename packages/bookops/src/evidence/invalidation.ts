// Dependency invalidation and milestone regression. Any changed upstream
// input, validator, environment, authority, expiry, or external state
// invalidates dependent observations; regression is declared only when a
// previously proven consecutive milestone actually moves backward, and a
// stale high milestone never masks the first currently invalid transition.
import { GATE_CATALOG } from "./gate-catalog.ts";
import type { ScanResult } from "./scanner.ts";

const ORDER = new Map(GATE_CATALOG.map((gate, index) => [gate.gateId, index]));

export function milestoneRank(milestone: string | null): number {
  if (milestone === null) return -1;
  return ORDER.get(milestone) ?? -1;
}

export interface InvalidatedObservation {
  observation_id: string;
  gate_id: string;
  reason: string;
}

// Compare stored observations against a fresh scan; every fingerprint
// difference names its exact reason.
export function invalidateObservations({
  stored, fresh,
}: {
  stored: ScanResult[];
  fresh: ScanResult;
}): {invalid: InvalidatedObservation[]; current: string[]} {
  const invalid: InvalidatedObservation[] = [];
  const current: string[] = [];
  for (const observation of stored) {
    if (observation.presentation_id !== fresh.presentation_id) continue;
    if (observation.gate_id !== fresh.gate_id || observation.artifact_fingerprint !== fresh.artifact_fingerprint) {
      invalid.push({
        observation_id: observation.observation_id,
        gate_id: observation.gate_id,
        reason: "artifact inputs changed",
      });
      continue;
    }
    if (observation.authority_bindings_fingerprint !== fresh.authority_bindings_fingerprint) {
      invalid.push({
        observation_id: observation.observation_id,
        gate_id: observation.gate_id,
        reason: "authority or policy inputs changed",
      });
      continue;
    }
    current.push(observation.observation_id);
  }
  return {invalid, current};
}

export interface Regression {
  regressed: boolean;
  from: string | null;
  to: string | null;
}

// Regression only when the highest previously accepted milestone is higher
// than the currently proven one.
export function detectRegression({
  previouslyAcceptedMilestones, currentMilestone,
}: {
  previouslyAcceptedMilestones: string[];
  currentMilestone: string | null;
}): Regression {
  const highest = previouslyAcceptedMilestones.reduce<string | null>(
    (best, milestone) => (milestoneRank(milestone) > milestoneRank(best) ? milestone : best),
    null,
  );
  const regressed = milestoneRank(highest) > milestoneRank(currentMilestone);
  return {regressed, from: regressed ? highest : null, to: regressed ? currentMilestone : null};
}

// The first invalid transition above the current milestone: a stale high
// acceptance never masks it.
export function firstInvalidTransition({
  previouslyAcceptedMilestones, currentMilestone,
}: {
  previouslyAcceptedMilestones: string[];
  currentMilestone: string | null;
}): string | null {
  const nextRank = milestoneRank(currentMilestone) + 1;
  const candidates = previouslyAcceptedMilestones
    .filter((milestone) => milestoneRank(milestone) >= nextRank)
    .sort((left, right) => milestoneRank(left) - milestoneRank(right));
  return candidates[0] ?? null;
}
