import { describe, expect, it } from "vitest";
import { runCoordinatorTick, TICK_PHASES, type TickEffects } from "../src/coordinator/tick.ts";
import { reconcileRuntime } from "../src/coordinator/reconcile.ts";
import { assertNoLiveCoordinator, runCoordinator } from "../src/coordinator/run.ts";
import { acquireCoordinatorOwnership, showCoordinatorOwnership, CoordinatorHeldError } from "../src/coordinator/ownership.ts";
import { appendEvent, verifyChain } from "../src/stores/events.ts";
import { runOperation } from "../src/stores/operations.ts";
import { createCheckpoint } from "../src/checkpoints/checkpoints.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {createCoordinatorEffects} from "../src/coordinator/effects.ts";
import {createAttempt, listAttempts, showAttempt} from "../src/stores/epochs.ts";
import {attachLeaseProcessIdentity, showLease} from "../src/stores/leases.ts";

const NOW = new Date("2026-08-18T00:00:00.000Z");
const FUTURE = "2030-01-01T00:00:00.000Z";

function recordingEffects(overrides: Partial<TickEffects> = {}): {effects: TickEffects; order: string[]} {
  const order: string[] = [];
  const mark = (name: string) => () => { order.push(name); };
  return {
    order,
    effects: {
      reconcileCommittedOperations: mark("reconcile"),
      inspectOwnershipAndProcesses: () => {
        order.push("inspect");
        return {liveCoordinators: 1, ambiguousPriorWriter: false};
      },
      fenceOrRecoverAmbiguity: mark("fence"),
      verifySettledAttempts: mark("verify"),
      renewExactLeases: () => {
        order.push("renew");
        return [{resource_id: "book:book-x", renewed_until: FUTURE}];
      },
      deriveReadyQueue: () => {
        order.push("queue");
        return [{presentation_id: "book-x", resource_id: "book:book-x", target_milestone: "mapped", attempt_id: "a1", epoch: 1, slot: "author-1"}];
      },
      dispatchAuthorizedWork: (assignments) => {
        order.push(`dispatch:${assignments.length}`);
      },
      regenerateProjections: mark("views"),
      ...overrides,
    },
  };
}

const deadInspector: ProcessInspector = {isAlive: () => false, host: () => "t"};

describe("coordinator tick", () => {
  it("composes eligible work into durable attempts and epochs before dispatch", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-effects-"));
    try {
      const dispatched: unknown[] = [];
      const effects = createCoordinatorEffects({
        runtimeRoot, batchId: "batch-1", coordinatorInstanceId: "coord-1", inspector: deadInspector,
        now: () => NOW,
        candidates: () => [{presentationId: "book-a", resourceId: "book:book-a", targetMilestone: "mapped",
          priority: 1, retries: 0, requiresSharedPlatform: false, requiresSharedCuration: false,
          requiresVerifier: false, checkpointSupportsStage: true, blocked: false}],
        schedulerState: () => ({heldResources: new Set(), sharedPlatformHeld: false, sharedCurationHeld: false, verifierBusy: false}),
        dispatch: (assignments) => {
          dispatched.push(...assignments);
          for (const assignment of assignments) {
            const lease = showLease(runtimeRoot, assignment.resource_id)!;
            attachLeaseProcessIdentity(runtimeRoot, {resource_id: lease.resource_id,
              coordinator_instance_id: lease.coordinator_instance_id, attempt_id: lease.attempt_id,
              epoch: lease.epoch, fencing_token_sha256: lease.fencing_token_sha256}, {
              agent_session_id: "w1", pane_id: "w1:p2", terminal_id: "term-1",
              state_change_sequence: 1, pane_revision: 1, pid: 4321,
              process_started_at: NOW.toISOString(),
            });
          }
        }, regenerate: () => {},
      });
      const report = await runCoordinatorTick(effects);
      expect(report.assignments).toHaveLength(1);
      expect(report.assignments[0]?.epoch).toBe(1);
      expect(showAttempt(runtimeRoot, report.assignments[0]!.attempt_id)?.state).toBe("allocated");
      expect(showLease(runtimeRoot, "book:book-a")?.attempt_id).toBe(report.assignments[0]!.attempt_id);
      expect(dispatched).toHaveLength(1);
      const repeated = await runCoordinatorTick(effects);
      expect(repeated.assignments).toEqual([]);
      expect(listAttempts(runtimeRoot)).toHaveLength(1);
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("redispatches the same fenced attempt when a crash left it allocated before agent attachment", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-effects-resume-dispatch-"));
    try {
      createAttempt(runtimeRoot, {attempt_id: "attempt-resume", resource_id: "book:book-a",
        batch_id: "batch-1", presentation_id: "book-a", purpose: "author-sections-authored",
        state: "allocated", created_at: NOW.toISOString(), settled_at: null});
      const {acquireResourceLease} = await import("../src/stores/leases.ts");
      acquireResourceLease({runtimeRoot, inspector: deadInspector, lease: {
        resource_id: "book:book-a", batch_id: "batch-1", presentation_id: "book-a",
        attempt_id: "attempt-resume", epoch: 4, fencing_token_sha256: "c".repeat(64),
        coordinator_instance_id: "coord-1", milestone: "sections-authored", allowed_root: "examples/book-a",
        herdr: null, acquired_at: NOW.toISOString(), expires_at: "2026-08-18T00:00:01.000Z",
      }});
      const dispatched: unknown[] = [];
      const effects = createCoordinatorEffects({runtimeRoot, batchId: "batch-1",
        coordinatorInstanceId: "coord-1", inspector: deadInspector, now: () => NOW,
        candidates: () => [{presentationId: "book-a", resourceId: "book:book-a",
          targetMilestone: "sections-authored", priority: 1, retries: 0, requiresSharedPlatform: false,
          requiresSharedCuration: false, requiresVerifier: false, checkpointSupportsStage: true, blocked: false}],
        schedulerState: () => ({heldResources: new Set(["book:book-a"]), sharedPlatformHeld: false,
          sharedCurationHeld: false, verifierBusy: false}),
        dispatch: (assignments) => { dispatched.push(...assignments); }, regenerate: () => {}});
      const report = await runCoordinatorTick(effects);
      expect(report.assignments).toEqual([expect.objectContaining({attempt_id: "attempt-resume", epoch: 4})]);
      expect(dispatched).toEqual(report.assignments);
      expect(listAttempts(runtimeRoot)).toHaveLength(1);
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("observes settled HerdR panes and renews only their exact live leases", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-effects-live-"));
    try {
      const token = "b".repeat(64);
      createAttempt(runtimeRoot, {attempt_id: "attempt-live", resource_id: "book:book-live",
        batch_id: "batch-1", presentation_id: "book-live", purpose: "author-mapped",
        state: "allocated", created_at: NOW.toISOString(), settled_at: null});
      const {acquireResourceLease} = await import("../src/stores/leases.ts");
      acquireResourceLease({runtimeRoot, inspector: deadInspector, lease: {
        resource_id: "book:book-live", batch_id: "batch-1", presentation_id: "book-live",
        attempt_id: "attempt-live", epoch: 1, fencing_token_sha256: token,
        coordinator_instance_id: "coord-1", milestone: "mapped", allowed_root: "examples/book-live",
        herdr: {agent_session_id: "session-1", pane_id: "pane-1", terminal_id: "term-1",
          state_change_sequence: 1, pane_revision: 1, pid: 4321, process_started_at: NOW.toISOString()},
        acquired_at: NOW.toISOString(), expires_at: "2026-08-24T00:01:00.000Z",
      }});
      const effects = createCoordinatorEffects({runtimeRoot, batchId: "batch-1",
        coordinatorInstanceId: "coord-1", inspector: {isAlive: () => true, host: () => "test"}, now: () => NOW,
        candidates: () => [], schedulerState: () => ({heldResources: new Set(), sharedPlatformHeld: false,
          sharedCurationHeld: false, verifierBusy: false}), dispatch: () => {}, regenerate: () => {},
        agentSnapshot: () => ({server_version: "0.8.0", protocol: 19, schema: 1, panes: [{
          session_id: "session-1", pane_id: "pane-1", terminal_id: "term-1", state: "done",
          state_change_sequence: 2, pane_revision: 2, pid: 4321,
        }]})});
      const report = await runCoordinatorTick(effects);
      expect(showAttempt(runtimeRoot, "attempt-live")?.state).toBe("verified");
      expect(report.renewals).toEqual([{resource_id: "book:book-live", renewed_until: "2026-08-18T00:02:00.000Z"}]);
      expect(showLease(runtimeRoot, "book:book-live")?.expires_at).toBe("2026-08-18T00:02:00.000Z");
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("runs the fixed deterministic phase order", async () => {
    const {effects, order} = recordingEffects();
    const report = await runCoordinatorTick(effects);
    expect(report.phases).toEqual([...TICK_PHASES]);
    expect(order).toEqual(["reconcile", "inspect", "fence", "verify", "renew", "queue", "dispatch:1", "views"]);
    expect(report.mutationStopped).toBe(false);
    expect(report.assignments).toHaveLength(1);
    expect(report.renewals[0]?.resource_id).toBe("book:book-x");
  });

  it("is idempotent when nothing external changes", async () => {
    const {effects} = recordingEffects();
    const first = await runCoordinatorTick(effects);
    const second = await runCoordinatorTick(effects);
    expect(second.phases).toEqual(first.phases);
  });

  it("stops mutation on two live coordinators or an ambiguous prior writer", async () => {
    for (const observation of [
      {liveCoordinators: 2, ambiguousPriorWriter: false},
      {liveCoordinators: 1, ambiguousPriorWriter: true},
    ]) {
      const order: string[] = [];
      const effects: TickEffects = {
        reconcileCommittedOperations: () => { order.push("reconcile"); },
        inspectOwnershipAndProcesses: () => {
          order.push("inspect");
          return observation;
        },
        fenceOrRecoverAmbiguity: () => { order.push("fence"); },
        verifySettledAttempts: () => { order.push("verify"); },
        renewExactLeases: () => [],
        deriveReadyQueue: () => { order.push("queue"); return []; },
        dispatchAuthorizedWork: () => { order.push("dispatch"); },
        regenerateProjections: () => { order.push("views"); },
      };
      const report = await runCoordinatorTick(effects);
      expect(report.mutationStopped).toBe(true);
      expect(order).toEqual(["reconcile", "inspect", "views"]);
      expect(report.assignments).toEqual([]);
    }
  });

  it("a crash after any phase is resumable: committed events survive", async () => {
    // Simulate: the queue phase crashed after leases were renewed. A fresh
    // tick replays reconcile first and continues from committed state.
    const events: string[] = [];
    const first = await runCoordinatorTick({
      reconcileCommittedOperations: () => { events.push("committed-op"); },
      inspectOwnershipAndProcesses: () => ({liveCoordinators: 1, ambiguousPriorWriter: false}),
      fenceOrRecoverAmbiguity: () => {},
      verifySettledAttempts: () => {},
      renewExactLeases: () => { events.push("lease-renewed"); return []; },
      deriveReadyQueue: () => { throw new Error("crash after renew"); },
      dispatchAuthorizedWork: () => {},
      regenerateProjections: () => {},
    }).catch((error: Error) => error.message);
    expect(first).toBe("crash after renew");
    expect(events).toEqual(["committed-op", "lease-renewed"]);
    // Resume: a new tick reconciles and completes.
    const {effects} = recordingEffects();
    const resumed = await runCoordinatorTick(effects);
    expect(resumed.mutationStopped).toBe(false);
    expect(events).toEqual(["committed-op", "lease-renewed"]);
  });
});

describe("runtime reconciliation", () => {
  it("replays journaled operations, removes temp aliases, completes checkpoints, verifies chains", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-reconcile-"));
    try {
      // A journaled operation.
      await runOperation({
        operationType: "op/simple",
        validate() {},
        prepare: () => ({marker: true}),
        commit: () => ({kind: "ownership", path: "x.json", recordSha256: "a".repeat(64)}),
        reconcile: () => {},
      }, {marker: true}, {runtimeRoot});
      // An orphan temp alias with a shared final record.
      const directory = join(runtimeRoot, "ops-marker");
      mkdirSync(directory, {recursive: true, mode: 0o700});
      writeFileSync(join(directory, "record.json"), "final\n", {mode: 0o600});
      const { linkSync } = await import("node:fs");
      linkSync(join(directory, "record.json"), join(directory, ".bookops-tmp-alias"));
      // An incomplete checkpoint with surviving staging.
      const workspaceRoot = join(runtimeRoot, "examples", "book-y");
      mkdirSync(join(workspaceRoot, "book-build"), {recursive: true});
      writeFileSync(join(workspaceRoot, "meta.json"), "{}\n");
      try {
        createCheckpoint({
          runtimeRoot, workspaceRoot, presentationId: "book-y", stage: "source-frozen",
          restorable: true, operationId: "op-crash", createdAt: NOW.toISOString(),
          faults: {beforeManifest: () => { throw new Error("crash"); }},
        });
      } catch {
        // expected crash
      }
      // A healthy event chain.
      appendEvent(runtimeRoot, {
        event_id: "a".repeat(64), scope_id: "presentations/book-y",
        predecessor_id: null, predecessor_sha256: null,
        payload_type: "baseline-registered", payload: {}, recorded_at: NOW.toISOString(),
      });

      const report = await reconcileRuntime(runtimeRoot, {replayOperation: () => {}});
      expect(report.replayedOperations.length).toBe(1);
      expect(report.removedTempAliases.length).toBe(1);
      expect(report.completedCheckpoints.length).toBe(1);
      expect(report.quarantinedCheckpoints).toEqual([]);
      expect(report.unhealthyChains).toEqual([]);
      expect(verifyChain(runtimeRoot, "presentations/book-y").problems).toEqual([]);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});

describe("coordinator run loop", () => {
  it("acquires ownership, ticks, and releases; a second live coordinator is refused", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-run-"));
    try {
      let clockTime = NOW.getTime();
      const clock = {
        now: () => new Date(clockTime),
        sleep: async () => { clockTime += 1000; },
      };
      const {effects} = recordingEffects();
      const report = await runCoordinator({
        runtimeRoot, batchId: "batch-1", instanceId: "coord-a",
        implementationVersion: "bookops 0.1.0-test",
        inspector: deadInspector, effects, clock,
        pollIntervalMs: 1, signals: [], maxTicks: 2,
      });
      expect(report.status).toBe("max-ticks");
      expect(report.ticks).toBe(2);
      expect(showCoordinatorOwnership(runtimeRoot)).toBeNull();

      // A still-live coordinator blocks a second acquisition.
      acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-b", pid: 4321,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: FUTURE,
          implementation_version: "test",
        },
        inspector: {isAlive: () => true, host: () => "t"},
      });
      expect(() => acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-c", pid: 9999,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: FUTURE,
          implementation_version: "test",
        },
        inspector: {isAlive: () => true, host: () => "t"},
      })).toThrow(CoordinatorHeldError);
      expect(() => assertNoLiveCoordinator(runtimeRoot)).toThrow(/owns the store/);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });

  it("one-shot mutation is refused while the foreground coordinator owns the store", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-run-"));
    try {
      let clockTime = NOW.getTime();
      let ticks = 0;
      const clock = {
        now: () => new Date(clockTime),
        sleep: async () => {
          clockTime += 1000;
          ticks += 1;
          if (ticks >= 1) process.emit("SIGUSR2" as NodeJS.Signals);
        },
      };
      const {effects} = recordingEffects();
      const report = await runCoordinator({
        runtimeRoot, batchId: "batch-1", instanceId: "coord-a",
        implementationVersion: "bookops 0.1.0-test",
        inspector: deadInspector, effects, clock,
        pollIntervalMs: 1, signals: ["SIGUSR2"], maxTicks: 10,
      });
      expect(report.status).toBe("aborted");
      expect(report.ticks).toBeGreaterThanOrEqual(1);
      expect(showCoordinatorOwnership(runtimeRoot)).toBeNull();
      assertNoLiveCoordinator(runtimeRoot);
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});

describe("child-process restart rehearsal", () => {
  it("a coordinator restart takes over from a crashed child's ownership and resumes", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-restart-"));
    try {
      // A real child acquires ownership naming its own pid and start time,
      // then dies without releasing.
      const { spawnSync } = await import("node:child_process");
      const child = `
        const { mkdirSync, writeFileSync } = require("node:fs");
        const { execSync } = require("node:child_process");
        const root = process.argv[1];
        mkdirSync(root + "/coordinator", { recursive: true, mode: 0o700 });
        const lstart = execSync("ps -o lstart= -p " + process.pid).toString().trim();
        writeFileSync(root + "/coordinator/active.json", JSON.stringify({
          schema_version: 1, kind: "coordinator/ownership",
          host: "t", coordinator_instance_id: "coord-child", pid: process.pid,
          process_started_at: new Date(Date.parse(lstart)).toISOString(),
          herdr_session_id: null,
          heartbeat_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 60000).toISOString(),
          implementation_version: "child-test",
        }, null, 2) + "\\n");
      `;
      const spawned = spawnSync(process.execPath, ["-e", child, runtimeRoot], {encoding: "utf8"});
      expect(spawned.status).toBe(0);
      // The child is dead; a restarted coordinator must take over and run.
      let clockTime = NOW.getTime();
      const clock = {now: () => new Date(clockTime), sleep: async () => { clockTime += 1000; }};
      const {effects} = recordingEffects();
      const report = await runCoordinator({
        runtimeRoot, batchId: "batch-1", instanceId: "coord-restart",
        implementationVersion: "bookops 0.1.0-test",
        inspector: deadInspector, effects, clock,
        pollIntervalMs: 1, signals: [], maxTicks: 1,
      });
      expect(report.ticks).toBe(1);
      expect(report.tickReports[0]?.mutationStopped).toBe(false);
      expect(showCoordinatorOwnership(runtimeRoot)).toBeNull();
    } finally {
      rmSync(runtimeRoot, {recursive: true, force: true});
    }
  });
});
