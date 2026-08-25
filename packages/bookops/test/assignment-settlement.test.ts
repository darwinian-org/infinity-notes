import {describe, expect, it} from "vitest";
import {createHash} from "node:crypto";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAttempt, showAttempt} from "../src/stores/epochs.ts";
import {acquireResourceLease, makeFencingToken, showLease} from "../src/stores/leases.ts";
import {settleAuthoringAssignment} from "../src/coordinator/settlement.ts";
import {appendEvent, verifyChain} from "../src/stores/events.ts";

const NOW = new Date("2026-08-24T00:00:00.000Z");
const deadInspector = {isAlive: () => false, host: () => "test"};
const sha256 = (value: Buffer | string): string => createHash("sha256").update(value).digest("hex");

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

function setupDecoder() {
  const state = setup();
  const prior = showAttempt(state.runtimeRoot, state.authority.attempt_id)!;
  // Use a separate isolated runtime because setup() owns a mapped lease.
  rmSync(state.storageRoot, {recursive: true, force: true});
  void prior;
  const storageRoot = mkdtempSync(join(tmpdir(), "bookops-settlement-decoder-"));
  const repositoryRoot = join(import.meta.dirname, "../../..");
  const runtimeRoot = join(storageRoot, ".infinity-notes", "bookops");
  const workspaceRoot = join(storageRoot, "examples", "book-a");
  const build = join(workspaceRoot, "book-build");
  mkdirSync(join(build, "sections"), {recursive: true});
  mkdirSync(join(workspaceRoot, "notes", "concepts"), {recursive: true});
  writeFileSync(join(workspaceRoot, "meta.json"), '{"id":"book-a"}\n');
  const sectionName = "unit-1.json";
  const sectionBytes = Buffer.from(`${JSON.stringify({concepts: [{
    concept_id: "class-struggle", name: "Class Struggle", decoder_role: "central",
  }], threads: []})}\n`);
  writeFileSync(join(build, "sections", sectionName), sectionBytes);
  const notePath = "concepts/Class Struggle.md";
  const noteBytes = Buffer.from("# Class Struggle\n\nA coherent source-specific decoder.\n");
  writeFileSync(join(workspaceRoot, "notes", notePath), noteBytes);
  const validationPath = join(build, "validation-report.json");
  writeFileSync(validationPath, '{"status":"passed"}\n');
  const attemptId = "attempt-decoder-1", epoch = 2;
  const authority = {resource_id: "book:book-a", coordinator_instance_id: "coord-1",
    attempt_id: attemptId, epoch, fencing_token_sha256: makeFencingToken(attemptId)};
  appendEvent(runtimeRoot, {event_id: "b".repeat(64), scope_id: "presentations/book-a", predecessor_id: null,
    predecessor_sha256: null, payload_type: "baseline-registered", payload: {}, recorded_at: NOW.toISOString()});
  createAttempt(runtimeRoot, {attempt_id: attemptId, resource_id: authority.resource_id,
    batch_id: "batch-1", presentation_id: "book-a", purpose: "verify-decoder", state: "allocated",
    created_at: NOW.toISOString(), settled_at: null});
  acquireResourceLease({runtimeRoot, inspector: deadInspector, lease: {...authority,
    batch_id: "batch-1", presentation_id: "book-a", herdr: null, milestone: "decoder-accepted",
    allowed_root: "examples/book-a", acquired_at: NOW.toISOString(), expires_at: "2026-08-24T01:00:00.000Z"}});
  const sectionHash = createHash("sha256").update(sectionName).update("\0").update(sectionBytes).update("\0").digest("hex");
  const notesHash = createHash("sha256").update(notePath).update("\0").update(sha256(noteBytes)).update("\0").digest("hex");
  const proposal = {schema_version: 1, kind: "agent/decoder-verification", presentation_id: "book-a",
    attempt_id: attemptId, epoch, verified_at: NOW.toISOString(), section_records_sha256: sectionHash,
    rendered_notes_sha256: notesHash, status: "passed", blockers: [], notes: [{kind: "concept",
      id: "class-struggle", name: "Class Struggle", path: notePath, note_sha256: sha256(noteBytes),
      disposition: "accepted", dimensions: ["definition", "operation", "source_grounding", "boundaries", "book_role"]
        .map((dimension) => ({dimension, score: 2,
          rationale: `The ${dimension} is source-specific, coherent, and sufficient for this decoder role.`}))}]};
  writeFileSync(join(build, "decoder-verification.json"), `${JSON.stringify(proposal, null, 2)}\n`);
  const report = {attempt_id: attemptId, epoch, fencing_token_sha256: authority.fencing_token_sha256,
    milestone_claimed: "decoder-accepted", commands_run: ["verify decoder"],
    files_changed: ["book-build/decoder-verification.json"], blockers: []};
  return {storageRoot, repositoryRoot, runtimeRoot, workspaceRoot, authority, validationPath, report};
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

  it("projects agent verification only under its held lease before canonical acceptance", () => {
    const state = setupDecoder();
    try {
      const result = settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: state.authority.attempt_id, report: state.report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => {
          const projected = JSON.parse(readFileSync(state.validationPath, "utf8"));
          expect(projected.decoder_acceptance.verification).toMatchObject({
            attempt_id: state.authority.attempt_id, epoch: state.authority.epoch});
          return {failed: false, report: {book: "book-a", release: false, milestone: "decoder-accepted",
            first_blocker: {milestone: "private-authoring-complete", errors: ["reader architecture pending"]}}};
        }});
      expect(result).toMatchObject({status: "settled", milestone: "decoder-accepted"});
      expect(showAttempt(state.runtimeRoot, state.authority.attempt_id)?.state).toBe("settled");
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });

  it("settles accepted agent evidence when handoff projection requires reconciliation", () => {
    const state = setupDecoder();
    try {
      const result = settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: state.authority.attempt_id, report: state.report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => ({failed: false, report: {book: "book-a", release: false, milestone: "decoder-accepted",
          first_blocker: {milestone: "private-authoring-complete", errors: ["reader architecture pending"]}}}),
        effects: {writeHandoffProjection: () => { throw new Error("injected handoff failure"); }}});
      expect(result).toMatchObject({status: "settled", milestone: "decoder-accepted",
        reconciliation_warnings: [expect.stringMatching(/handoff.*injected handoff failure/i)]});
      expect(JSON.parse(readFileSync(state.validationPath, "utf8")).decoder_acceptance.verification)
        .toMatchObject({attempt_id: state.authority.attempt_id, epoch: state.authority.epoch});
      expect(showAttempt(state.runtimeRoot, state.authority.attempt_id)?.state).toBe("settled");
      expect(showLease(state.runtimeRoot, "book:book-a")).toBeNull();
      expect(verifyChain(state.runtimeRoot, "presentations/book-a").head?.payload_type).toBe("gate-accepted");
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });

  it("settles accepted evidence while leaving a failed blocker resolution active for reconciliation", () => {
    const state = setup();
    try {
      const report = {attempt_id: "attempt-1", epoch: 1,
        fencing_token_sha256: state.authority.fencing_token_sha256, milestone_claimed: "mapped",
        commands_run: ["derive mapped"], files_changed: ["book-build/source-unit-map.json"], blockers: []};
      const blocker = {schema_version: 1 as const, kind: "blocker" as const, blocker_id: "blk-mapped",
        presentation_id: "book-a", resource_id: "book:book-a", resolver_class: "mapping",
        reason: "mapping pending", unblock_evidence_sha256: "c".repeat(64), gate_id: "mapped",
        blocked_observation_id: null, blocked_artifact_fingerprint: null, blocked_attempt_id: null,
        blocked_epoch: null, minimum_milestone: "mapped", created_at: NOW.toISOString(), lease_retained: false};
      const result = settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: "attempt-1", report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => ({failed: false, report: {book: "book-a", release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: ["verification pending"]}}}),
        effects: {listActiveBlockers: () => [blocker],
          resolveBlockerFromObservation: () => { throw new Error("injected blocker failure"); }}});
      expect(result).toMatchObject({status: "settled", milestone: "mapped",
        reconciliation_warnings: [expect.stringMatching(/blocker blk-mapped.*injected blocker failure/i)]});
      expect(showAttempt(state.runtimeRoot, "attempt-1")?.state).toBe("settled");
      expect(showLease(state.runtimeRoot, "book:book-a")).toBeNull();
      expect(verifyChain(state.runtimeRoot, "presentations/book-a").head?.payload_type).toBe("gate-accepted");
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });

  it("rolls back projected agent evidence when the canonical scan cannot prove the target", () => {
    const state = setupDecoder();
    try {
      const before = readFileSync(state.validationPath);
      expect(() => settleAuthoringAssignment({runtimeRoot: state.runtimeRoot,
        repositoryRoot: state.repositoryRoot, workspaceRoot: state.workspaceRoot,
        presentationId: "book-a", attemptId: state.authority.attempt_id, report: state.report,
        coordinatorInstanceId: "coord-1", now: () => NOW,
        runner: () => ({failed: false, report: {book: "book-a", release: false, milestone: "rendered",
          first_blocker: {milestone: "decoder-accepted", errors: ["agent verification rejected"]}}})}))
        .toThrow(/milestone claim decoder-accepted disagrees with canonical rendered/);
      expect(readFileSync(state.validationPath)).toEqual(before);
      expect(showAttempt(state.runtimeRoot, state.authority.attempt_id)?.state).toBe("quarantined");
      expect(showLease(state.runtimeRoot, "book:book-a")).toBeNull();
    } finally { rmSync(state.storageRoot, {recursive: true, force: true}); }
  });
});
