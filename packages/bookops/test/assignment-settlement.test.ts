import {describe, expect, it} from "vitest";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAttempt, showAttempt} from "../src/stores/epochs.ts";
import {acquireResourceLease, makeFencingToken, showLease} from "../src/stores/leases.ts";
import {settleAuthoringAssignment} from "../src/coordinator/settlement.ts";
import {appendEvent, verifyChain} from "../src/stores/events.ts";

const NOW = new Date("2026-08-24T00:00:00.000Z");
const deadInspector = {isAlive: () => false, host: () => "test"};

function setup() {
  const storageRoot = mkdtempSync(join(tmpdir(), "bookops-settlement-"));
  const repositoryRoot = join(import.meta.dirname, "../../..");
  const runtimeRoot = join(storageRoot, ".infinity-notes", "bookops");
  const workspaceRoot = join(storageRoot, "examples", "book-a");
  mkdirSync(join(workspaceRoot, "book-build"), {recursive: true});
  writeFileSync(join(workspaceRoot, "meta.json"), "{}\n");
  appendEvent(runtimeRoot, {
    event_id: "a".repeat(64), scope_id: "presentations/book-a", predecessor_id: null,
    predecessor_sha256: null, payload_type: "baseline-registered", payload: {}, recorded_at: NOW.toISOString(),
  });
  const authority = {resource_id: "book:book-a", coordinator_instance_id: "coord-1",
    attempt_id: "attempt-1", epoch: 1, fencing_token_sha256: makeFencingToken("attempt-1")};
  createAttempt(runtimeRoot, {attempt_id: authority.attempt_id, resource_id: authority.resource_id,
    batch_id: "batch-1", presentation_id: "book-a", purpose: "author-mapped", state: "allocated",
    created_at: NOW.toISOString(), settled_at: null});
  acquireResourceLease({runtimeRoot, inspector: deadInspector, lease: {...authority,
    batch_id: "batch-1", presentation_id: "book-a", herdr: null, milestone: "mapped",
    allowed_root: "examples/book-a", acquired_at: NOW.toISOString(),
    expires_at: "2026-08-24T01:00:00.000Z"}});
  return {storageRoot, repositoryRoot, runtimeRoot, workspaceRoot, authority};
}

describe("assignment settlement", () => {
  it("accepts only a fresh target-reaching observation, writes the handoff, and releases authority", () => {
    const state = setup();
    try {
      const report = {attempt_id: "attempt-1", epoch: 1,
        fencing_token_sha256: state.authority.fencing_token_sha256, milestone_claimed: "mapped",
        commands_run: ["derive mapped"], files_changed: ["book-build/source-unit-map.json"], blockers: []};
      const result = settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: "attempt-1", report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => ({failed: false, report: {book: "book-a", release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: ["human review pending"]}}})});
      expect(result).toMatchObject({status: "settled", milestone: "mapped"});
      expect(showAttempt(state.runtimeRoot, "attempt-1")?.state).toBe("settled");
      expect(showLease(state.runtimeRoot, "book:book-a")).toBeNull();
      expect(verifyChain(state.runtimeRoot, "presentations/book-a").head?.payload_type).toBe("gate-accepted");
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });

  it("leaves the attempt and lease untouched when claimed evidence does not reach the assigned target", () => {
    const state = setup();
    try {
      const report = {attempt_id: "attempt-1", epoch: 1,
        fencing_token_sha256: state.authority.fencing_token_sha256, milestone_claimed: null,
        commands_run: [], files_changed: [], blockers: ["mapping remains invalid"]};
      expect(() => settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: "attempt-1", report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => ({failed: false, report: {book: "book-a", release: false, milestone: null,
          first_blocker: {milestone: "mapped", errors: ["mapping invalid"]}}})})).toThrow(/does not reach mapped/);
      expect(showAttempt(state.runtimeRoot, "attempt-1")?.state).toBe("allocated");
      expect(showLease(state.runtimeRoot, "book:book-a")).not.toBeNull();
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });
});
