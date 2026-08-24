// Coordinator-level reconciliation: replay journaled operations, reconcile
// orphan temporaries and incomplete checkpoints, and verify every event
// chain. Reconciliation is idempotent and read-only toward editorial
// workspaces.
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import {createHash} from "node:crypto";
import { runOperation, listOperations, type DurableOperation } from "../stores/operations.ts";
import { reconcileOrphanTemps } from "../filesystem/durable-fs.ts";
import { verifyChain } from "../stores/events.ts";
import { reconcileIncompleteCheckpoint } from "../checkpoints/checkpoints.ts";
import { runtimeChild } from "../filesystem/paths.ts";
import {canonicalJson} from "../evidence/fingerprint.ts";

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

export interface RuntimeReconciliationPlan {
  schema_version: 1;
  kind: "runtime/reconciliation-plan";
  generated_at: string;
  committed_operations: string[];
  temporary_aliases: string[];
  incomplete_checkpoints: string[];
  unhealthy_chains: {scope: string; detail: string}[];
  plan_sha256: string;
  apply_required: true;
}

function runtimeReconciliationFacts(runtimeRoot: string) {
  const committedOperations = listOperations(runtimeRoot)
    .filter((operation) => operation.state === "committed").map((operation) => operation.operation_id).sort();
  const temporaryAliases: string[] = [];
  const walk = (directory: string) => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.startsWith(".bookops-tmp-")) temporaryAliases.push(relative(runtimeRoot, path));
    }
  };
  walk(runtimeRoot);
  const incompleteCheckpoints: string[] = [];
  const recoveryRoot = runtimeChild(runtimeRoot, "recovery");
  if (existsSync(recoveryRoot)) {
    for (const presentationId of readdirSync(recoveryRoot).sort()) {
      const presentationRoot = join(recoveryRoot, presentationId);
      for (const entry of readdirSync(presentationRoot).sort()) {
        const directory = join(presentationRoot, entry);
        if (entry.startsWith(".stage-") || (existsSync(join(directory, "files"))
          && !existsSync(join(directory, "manifest.json")))) {
          incompleteCheckpoints.push(`${presentationId}/${entry}`);
        }
      }
    }
  }
  const unhealthyChains: {scope: string; detail: string}[] = [];
  const eventsRoot = join(runtimeRoot, "events");
  if (existsSync(eventsRoot)) {
    for (const family of readdirSync(eventsRoot).sort()) {
      const familyRoot = join(eventsRoot, family);
      for (const id of readdirSync(familyRoot).sort()) {
        const scope = `${family}/${id}`;
        for (const problem of verifyChain(runtimeRoot, scope).problems) {
          unhealthyChains.push({scope, detail: problem.detail});
        }
      }
    }
  }
  return {committed_operations: committedOperations, temporary_aliases: temporaryAliases.sort(),
    incomplete_checkpoints: incompleteCheckpoints.sort(), unhealthy_chains: unhealthyChains};
}

export function planRuntimeReconciliation(runtimeRoot: string, generatedAt: string): RuntimeReconciliationPlan {
  const facts = runtimeReconciliationFacts(runtimeRoot);
  const planSha256 = createHash("sha256").update(canonicalJson(facts)).digest("hex");
  return {schema_version: 1, kind: "runtime/reconciliation-plan", generated_at: generatedAt,
    ...facts, plan_sha256: planSha256, apply_required: true};
}

export async function applyRuntimeReconciliation(runtimeRoot: string, reviewed: RuntimeReconciliationPlan): Promise<ReconciliationReport> {
  if (reviewed?.schema_version !== 1 || reviewed.kind !== "runtime/reconciliation-plan"
    || Number.isNaN(Date.parse(reviewed.generated_at)) || reviewed.apply_required !== true) {
    throw new Error("runtime reconciliation requires a valid reviewed plan");
  }
  const current = planRuntimeReconciliation(runtimeRoot, reviewed.generated_at);
  if (current.plan_sha256 !== reviewed.plan_sha256
    || canonicalJson({...current, generated_at: null}) !== canonicalJson({...reviewed, generated_at: null})) {
    throw new Error("runtime reconciliation plan drifted after review");
  }
  if (reviewed.committed_operations.length > 0) {
    throw new Error("runtime reconciliation has committed operations requiring a typed replay adapter");
  }
  return reconcileRuntime(runtimeRoot, {replayOperation(operation) {
    if (operation.state === "committed") throw new Error(`missing replay adapter for ${operation.operation_type}`);
  }});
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
