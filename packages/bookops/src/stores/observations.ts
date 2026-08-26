// Content-addressed gate observations, stored independently of attempt
// acceptance. Acceptance is a separate gate-accepted event that references
// the observation id.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { GATE_OBSERVATION } from "../domain/contracts.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import { appendEvent } from "./events.ts";
import { assertNoProhibitedContent } from "./registry.ts";

function observationPath(runtimeRoot: string, presentationId: string, gateId: string, observationId: string): string {
  return runtimeChild(runtimeRoot, "observations", presentationId, gateId, `${observationId}.json`);
}

export function storeObservation(runtimeRoot: string, observation: Record<string, unknown>): void {
  assertNoProhibitedContent(observation, "gate observation");
  exclusiveCreateRecord(
    observationPath(runtimeRoot, String(observation.presentation_id), String(observation.gate_id), String(observation.observation_id)),
    {schema_version: 1, kind: GATE_OBSERVATION.kind, ...observation},
  );
}

export function showObservation(
  runtimeRoot: string,
  presentationId: string,
  gateId: string,
  observationId: string,
): Record<string, unknown> | null {
  const path = observationPath(runtimeRoot, presentationId, gateId, observationId);
  if (!existsSync(path)) return null;
  return readValidatedRecord<Record<string, unknown>>(path, GATE_OBSERVATION);
}

export function listObservations(runtimeRoot: string, presentationId: string): {gate: string; id: string}[] {
  const root = runtimeChild(runtimeRoot, "observations", presentationId);
  if (!existsSync(root)) return [];
  const results: {gate: string; id: string}[] = [];
  for (const gate of readdirSync(root).sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))) {
    const gateDirectory = join(root, gate);
    for (const name of readdirSync(gateDirectory).sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))) {
      if (name.endsWith(".json")) results.push({gate, id: name.replace(/\.json$/, "")});
    }
  }
  return results;
}

// Accept an observation through a gate-accepted event bound to the current
// coordinator, attempt, epoch, and fencing token.
export function acceptObservation(
  runtimeRoot: string,
  {
    observation, acceptance, scopeId, predecessor, recordedAt,
  }: {
    observation: Record<string, unknown>;
    acceptance: Record<string, unknown>;
    scopeId: string;
    predecessor: {event_id: string; contentHash: string} | null;
    recordedAt: string;
  },
): void {
  if (showObservation(runtimeRoot, String(observation.observation_id), String(observation.gate_id), String(observation.presentation_id)) === null) {
    throw new Error("acceptance requires a stored observation");
  }
  appendEvent(runtimeRoot, {
    event_id: contentId({observation_id: acceptance.observation_id, accepted_at: acceptance.accepted_at}),
    scope_id: scopeId,
    predecessor_id: predecessor?.event_id ?? null,
    predecessor_sha256: predecessor?.contentHash ?? null,
    payload_type: "gate-accepted",
    payload: {schema_version: 1, kind: "acceptance/gate", ...acceptance},
    recorded_at: recordedAt,
  });
}

import { createHash } from "node:crypto";
import { canonicalJson } from "../evidence/fingerprint.ts";

function contentId(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}
