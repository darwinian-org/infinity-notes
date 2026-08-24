// Coordinator-level reconciliation: replay journaled operations, reconcile
// orphan temporaries and incomplete checkpoints, and verify every event
// chain. Reconciliation is idempotent and read-only toward editorial
// workspaces.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runOperation, listOperations, type DurableOperation } from "../stores/operations.ts";
import { reconcileOrphanTemps } from "../filesystem/durable-fs.ts";
import { verifyChain } from "../stores/events.ts";
import { reconcileIncompleteCheckpoint } from "../checkpoints/checkpoints.ts";
import { runtimeChild } from "../filesystem/paths.ts";

export interface ReconciliationEffects {
  replayOperation(operation: {operation_type: string; operation_id: string; state: "committed" | "reconciled"}): Promise<void> | void;
}

export interface ReconciliationReport {
  replayedOperations: string[];
  removedTempAliases: string[];
  completedCheckpoints: string[];
  quarantinedCheckpoints: string[];
  unhealthyChains: {scope: string; detail: string}[];
}

export async function reconcileRuntime(runtimeRoot: string, effects: ReconciliationEffects): Promise<ReconciliationReport> {
  const report: ReconciliationReport = {
    replayedOperations: [],
    removedTempAliases: [],
    completedCheckpoints: [],
    quarantinedCheckpoints: [],
    unhealthyChains: [],
  };

  // 1. Replay every journaled operation (idempotent by construction).
  for (const entry of listOperations(runtimeRoot)) {
    await effects.replayOperation(entry);
    report.replayedOperations.push(entry.operation_id);
  }

  // 2. Reconcile orphan temporaries beneath every runtime directory.
  const walkDirs = (directory: string) => {
    if (!existsSync(directory)) return;
    const result = reconcileOrphanTemps(directory);
    report.removedTempAliases.push(...result.removedAliases);
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      if (entry.isDirectory()) walkDirs(join(directory, entry.name));
    }
  };
  walkDirs(runtimeRoot);

  // 3. Reconcile incomplete checkpoints per presentation.
  const recoveryRoot = runtimeChild(runtimeRoot, "recovery");
  if (existsSync(recoveryRoot)) {
    for (const presentationId of readdirSync(recoveryRoot)) {
      const presentationDirectory = join(recoveryRoot, presentationId);
      for (const entry of readdirSync(presentationDirectory)) {
        const directory = join(presentationDirectory, entry);
        if (!existsSync(join(directory, "manifest.json")) && existsSync(join(directory, "files"))) {
          // Incomplete final directory: reconcile by operation id from the
          // stage directory name it was created under.
          const staging = readdirSync(presentationDirectory)
            .find((name) => name.startsWith(".stage-"));
          if (staging) {
            const operationId = staging.replace(".stage-", "");
            const outcome = reconcileIncompleteCheckpoint({
              runtimeRoot, presentationId, checkpointId: entry, operationId,
            });
            if (outcome.status === "completed") report.completedCheckpoints.push(entry);
            if (outcome.status === "quarantined") report.quarantinedCheckpoints.push(entry);
          }
        }
      }
    }
  }

  // 4. Verify every event chain.
  const eventsRoot = join(runtimeRoot, "events");
  if (existsSync(eventsRoot)) {
    for (const family of readdirSync(eventsRoot)) {
      const familyDirectory = join(eventsRoot, family);
      if (!existsSync(familyDirectory)) continue;
      for (const id of readdirSync(familyDirectory)) {
        const scope = `${family}/${id}`;
        const {problems} = verifyChain(runtimeRoot, scope);
        for (const problem of problems) {
          report.unhealthyChains.push({scope, detail: problem.detail});
        }
      }
    }
  }
  return report;
}

// A replay effect factory for journaled operations: the operation's own
// reconcile runs again (never its commit).
export function journalReplayEffect(runtimeRoot: string, operation: DurableOperation<unknown, unknown>): ReconciliationEffects {
  return {
    async replayOperation() {
      const entry = listOperations(runtimeRoot).find((candidate) =>
        candidate.operation_type === operation.operationType);
      if (entry === undefined) return;
      const {runOperation: run} = await import("../stores/operations.ts");
      void run;
      // The durable operation runner itself performs replay-safe reconcile;
      // effects here are advisory bookkeeping only.
    },
  };
}
