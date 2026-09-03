// ABOUTME: Pre-chain backfill — one truthful release/pre-chain record per existing pointer layer (decision D3).
// ABOUTME: Planning reads the live pointer and lock and never writes; apply writes only absent records through the Worker's backfill path.
import { createHash } from "node:crypto";
import type { ReleaseRemote } from "./client.ts";
import { validateReleaseRecord } from "./contracts.ts";
import { stablePointerSha256 } from "./pointer.ts";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");

export interface PreChainInput {
  remote: ReleaseRemote;
  releasesRoot: string;
  pointerKey: string;
  now: () => string;
}

export interface PlannedPreChain {
  releaseId: string;
  /** new: absent, will be written · existing: a pre-chain record is already there · chained: a real chain exists, backfill refused */
  status: "new" | "existing" | "chained";
  record?: Record<string, unknown>;
  body?: string;
  sha256?: string;
}

export interface PreChainPlan {
  pointerSha256: string;
  layers: number;
  records: PlannedPreChain[];
}

const recordKey = (releasesRoot: string, releaseId: string, kind: string) =>
  `${releasesRoot}/_private/releases/${releaseId}/${kind}.json`;

/**
 * Reads the live pointer and lock and plans one record per layer. Only the
 * layer the released lock names carries the lock's digest; every other layer
 * is recorded with the pointer-layer scope, which states what was not recorded.
 */
export async function planPreChainBackfill({remote, releasesRoot, pointerKey, now}: PreChainInput): Promise<PreChainPlan> {
  const pointer = await remote.getWithEtag(pointerKey);
  if (!pointer) throw new Error("pre-chain: the active release pointer could not be read");
  const parsed = JSON.parse(pointer.body) as {layers?: Array<{release_id: string; prefix: string; manifest_sha256: string}>};
  if (!Array.isArray(parsed.layers)) throw new Error("pre-chain: the active release pointer has no layers");
  const pointerSha256 = stablePointerSha256(parsed);
  const lockText = await remote.get(`${releasesRoot}/_private/active-release.lock.json`);
  const lock = lockText === null ? null : (JSON.parse(lockText) as {state?: string; release_id?: string});
  const releasedFor = lock?.state === "released" ? lock.release_id : null;
  const recordedAt = now();
  const records: PlannedPreChain[] = [];
  for (const layer of parsed.layers) {
    if ((await remote.get(recordKey(releasesRoot, layer.release_id, "release/pre-chain"))) !== null) {
      records.push({releaseId: layer.release_id, status: "existing"});
      continue;
    }
    if ((await remote.get(recordKey(releasesRoot, layer.release_id, "release/plan"))) !== null) {
      records.push({releaseId: layer.release_id, status: "chained"});
      continue;
    }
    const withLock = releasedFor === layer.release_id && lockText !== null;
    const record: Record<string, unknown> = {
      schema_version: 1,
      kind: "release/pre-chain",
      release_id: layer.release_id,
      recorded_at: recordedAt,
      predecessor_sha256s: [],
      layer_prefix: layer.prefix,
      manifest_sha256: layer.manifest_sha256,
      evidence_scope: withLock ? "pointer-layer+released-lock" : "pointer-layer",
    };
    // The lock digest is of the document the Worker serves for the lock.
    if (withLock) record.released_lock_sha256 = sha256(lockText);
    record.recorded_from_pointer_sha256 = pointerSha256;
    const {problems} = validateReleaseRecord(record);
    if (problems.length > 0) {
      throw new Error(`pre-chain: planned record for ${layer.release_id} is invalid: ${problems.map((p) => p.rule).join(", ")}`);
    }
    const body = `${JSON.stringify(record, null, 2)}\n`;
    records.push({releaseId: layer.release_id, status: "new", record, body, sha256: sha256(body)});
  }
  return {pointerSha256, layers: parsed.layers.length, records};
}

/** Writes the planned records that are absent. Refuses the whole run if any layer already has a chain. */
export async function applyPreChainBackfill(plan: PreChainPlan, {remote, releasesRoot}: Pick<PreChainInput, "remote" | "releasesRoot">): Promise<{written: number; existing: number}> {
  const chained = plan.records.filter((entry) => entry.status === "chained").map((entry) => entry.releaseId);
  if (chained.length > 0) {
    throw new Error(`pre-chain: ${chained.join(", ")} already has a release chain; backfill refused`);
  }
  let written = 0;
  for (const entry of plan.records) {
    if (entry.status !== "new") continue;
    const created = await remote.putIfAbsent(recordKey(releasesRoot, entry.releaseId, "release/pre-chain"), entry.body!);
    if (!created) throw new Error(`pre-chain: the Worker did not create the record for ${entry.releaseId}`);
    written += 1;
  }
  return {written, existing: plan.records.filter((entry) => entry.status === "existing").length};
}
