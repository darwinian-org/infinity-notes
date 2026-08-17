// Foreground coordinator run loop. One process owns mutation for a batch;
// ticks run in the fixed deterministic order until termination. No daemon,
// no network service, no hidden mutation inbox.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  acquireCoordinatorOwnership,
  heartbeatCoordinatorOwnership,
  releaseCoordinatorOwnership,
  showCoordinatorOwnership,
  CoordinatorHeldError,
  type CoordinatorOwnership,
} from "./ownership.ts";
import { runCoordinatorTick, type TickEffects, type TickReport } from "./tick.ts";
import { reconcileRuntime } from "./reconcile.ts";
import type { ProcessInspector } from "../integrations/process-inspector.ts";

export interface CoordinatorRunInput {
  runtimeRoot: string;
  batchId: string;
  instanceId: string;
  implementationVersion: string;
  inspector: ProcessInspector;
  effects: TickEffects;
  clock: {now: () => Date; sleep: (ms: number) => Promise<void>};
  pollIntervalMs: number;
  signals: NodeJS.Signals[];
  maxTicks?: number;
}

export interface CoordinatorRunReport {
  status: "released" | "max-ticks" | "aborted";
  ticks: number;
  tickReports: TickReport[];
  finalHeartbeat: string | null;
}

const HEARTBEAT_MS = 30_000;
const EXPIRY_MS = 120_000;

export async function runCoordinator(input: CoordinatorRunInput): Promise<CoordinatorRunReport> {
  const {runtimeRoot, instanceId, inspector, effects, clock, pollIntervalMs} = input;
  const ownership: Omit<CoordinatorOwnership, "schema_version" | "kind"> = {
    host: inspector.host(),
    coordinator_instance_id: instanceId,
    pid: process.pid,
    process_started_at: new Date(spawn_start()).toISOString(),
    herdr_session_id: null,
    heartbeat_at: clock.now().toISOString(),
    expires_at: new Date(clock.now().getTime() + EXPIRY_MS).toISOString(),
    implementation_version: input.implementationVersion,
  };

  let acquired: CoordinatorOwnership;
  try {
    acquired = acquireCoordinatorOwnership({runtimeRoot, ownership, inspector}).ownership;
  } catch (error) {
    if (error instanceof CoordinatorHeldError) {
      throw new Error(`coordinator run refused: ${error.message}`, {cause: error});
    }
    throw error;
  }

  let aborted = false;
  const abort = () => { aborted = true; };
  for (const signal of input.signals) {
    process.on(signal, abort);
  }

  const tickReports: TickReport[] = [];
  let ticks = 0;
  try {
    for (;;) {
      if (aborted) break;
      if (input.maxTicks !== undefined && ticks >= input.maxTicks) {
        return {status: "max-ticks", ticks, tickReports, finalHeartbeat: ownership.heartbeat_at};
      }
      const heartbeatAt = clock.now();
      heartbeatCoordinatorOwnership(runtimeRoot, {
        coordinatorInstanceId: instanceId,
        heartbeatAt: heartbeatAt.toISOString(),
        expiresAt: new Date(heartbeatAt.getTime() + EXPIRY_MS).toISOString(),
      });
      ownership.heartbeat_at = heartbeatAt.toISOString();

      const tickReport = await runCoordinatorTick(effects);
      tickReports.push(tickReport);
      ticks += 1;
      if (tickReport.mutationStopped) break;
      await clock.sleep(pollIntervalMs);
    }
  } finally {
    for (const signal of input.signals) {
      process.removeListener(signal, abort);
    }
    if (existsSync(runtimeRoot) && showCoordinatorOwnership(runtimeRoot)?.coordinator_instance_id === instanceId) {
      releaseCoordinatorOwnership(runtimeRoot, {coordinatorInstanceId: instanceId});
    }
  }
  return {
    status: aborted ? "aborted" : "released",
    ticks,
    tickReports,
    finalHeartbeat: ownership.heartbeat_at,
  };
}

function spawn_start(): number {
  // Process start discriminator from the OS.
  const out = spawnSync("ps", ["-o", "lstart=", "-p", String(process.pid)], {encoding: "utf8"});
  if (out.status === 0 && out.stdout.trim()) return Date.parse(out.stdout.trim());
  return Date.now() - 1000;
}

// One-shot mutation guard: while a foreground coordinator owns the store,
// mutating one-shot commands refuse; read-only commands continue.
export function assertNoLiveCoordinator(runtimeRoot: string): void {
  const ownership = showCoordinatorOwnership(runtimeRoot);
  if (ownership === null) return;
  throw new Error(
    `mutation refused: coordinator ${ownership.coordinator_instance_id} owns the store (heartbeat ${ownership.heartbeat_at})`,
  );
}

export function implementationFingerprint(entry: string): string {
  return createHash("sha256").update(readFileSync(resolve(entry))).digest("hex");
}
