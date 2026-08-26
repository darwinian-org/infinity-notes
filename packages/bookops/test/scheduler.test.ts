import { describe, expect, it } from "vitest";
import {
  assertCapacityUnchanged,
  buildReadyQueue,
  DEFAULT_SLOT_CAPACITY,
  selectBoundedPresentation,
  type SchedulerCandidate,
} from "../src/coordinator/scheduler.ts";
import { assertAuthoringReport, assertPromptHygiene, buildAuthorPrompt,
  canonicalCommandsForAssignment } from "../src/coordinator/prompts.ts";

function candidate(overrides: Partial<SchedulerCandidate> = {}): SchedulerCandidate {
  return {
    presentationId: "book-a",
    resourceId: "book:book-a",
    targetMilestone: "mapped",
    priority: 1,
    retries: 0,
    requiresSharedPlatform: false,
    requiresSharedCuration: false,
    requiresVerifier: false,
    checkpointSupportsStage: true,
    blocked: false,
    ...overrides,
  };
}

const idleState = {heldResources: new Set<string>(), sharedPlatformHeld: false, sharedCurationHeld: false, verifierBusy: false};

describe("ready queue", () => {
  it("fills four author slots and one flex/verifier slot in priority order", () => {
    const candidates = [
      candidate({presentationId: "book-a", priority: 5}),
      candidate({presentationId: "book-b", priority: 3}),
      candidate({presentationId: "book-c", priority: 4}),
      candidate({presentationId: "book-d", priority: 2}),
      candidate({presentationId: "book-e", priority: 1}),
      candidate({presentationId: "book-f", priority: 9}),
    ];
    const {assignments, deferred} = buildReadyQueue(candidates, idleState);
    expect(assignments.map((a) => a.presentationId)).toEqual(["book-e", "book-d", "book-b", "book-c"]);
    expect(assignments.every((a) => a.slot.startsWith("author"))).toBe(true);
    expect(assignments[3]?.slot).toBe("author-4");
    expect(deferred.map((d) => d.presentationId)).toEqual(["book-a", "book-f"]);
    expect(deferred.every((d) => /no free author slot/.test(d.reason))).toBe(true);
  });

  it("defers blocked, unrestorable, exhausted, and conflicted candidates with reasons", () => {
    const candidates = [
      candidate({presentationId: "blocked", blocked: true}),
      candidate({presentationId: "unrestorable", checkpointSupportsStage: false}),
      candidate({presentationId: "exhausted", retries: 2}),
      candidate({presentationId: "leased", resourceId: "book:held"}),
      candidate({presentationId: "platform", requiresSharedPlatform: true}),
      candidate({presentationId: "curation", requiresSharedCuration: true}),
    ];
    const {assignments, deferred} = buildReadyQueue(candidates, {
      heldResources: new Set(["book:held"]),
      sharedPlatformHeld: true,
      sharedCurationHeld: true,
      verifierBusy: false,
    });
    expect(assignments).toEqual([]);
    const reasons = Object.fromEntries(deferred.map((d) => [d.presentationId, d.reason]));
    expect(reasons.blocked).toMatch(/blocked/);
    expect(reasons.unrestorable).toMatch(/material recovery/);
    expect(reasons.exhausted).toMatch(/retry budget/);
    expect(reasons.leased).toMatch(/leased/);
    expect(reasons.platform).toMatch(/shared platform/);
    expect(reasons.curation).toMatch(/shared curation/);
  });

  it("uses the single flex/verifier slot for verification work only", () => {
    const candidates = [
      candidate({presentationId: "v1", requiresVerifier: true}),
      candidate({presentationId: "v2", requiresVerifier: true}),
      candidate({presentationId: "author", requiresVerifier: false}),
    ];
    const {assignments} = buildReadyQueue(candidates, idleState);
    const verifiers = assignments.filter((a) => a.slot === "flex-verifier");
    expect(verifiers.map((v) => v.presentationId)).toEqual(["v1"]);
    expect(assignments.find((a) => a.presentationId === "author")?.slot).toMatch(/^author-/);
    expect(assignments.find((a) => a.presentationId === "v2")).toBeUndefined();
  });

  it("capacity is frozen on an active manifest; changes require a successor batch", () => {
    expect(() => assertCapacityUnchanged(
      {author_slots: 4, flex_verifier_slots: 1, status: "open"},
      DEFAULT_SLOT_CAPACITY,
    )).not.toThrow();
    expect(() => assertCapacityUnchanged(
      {author_slots: 4, flex_verifier_slots: 1, status: "open"},
      {authorSlots: 6, flexVerifierSlots: 1},
    )).toThrow(/successor batch/);
    expect(() => assertCapacityUnchanged(
      {author_slots: 4, flex_verifier_slots: 1, status: "closed"},
      DEFAULT_SLOT_CAPACITY,
    )).not.toThrow();
  });

  it("selects exactly one canary presentation only when it belongs to the reviewed batch", () => {
    const candidates = [candidate({presentationId: "book-a"}), candidate({presentationId: "book-b"})];
    expect(selectBoundedPresentation(candidates, "book-b", ["book-a", "book-b"]))
      .toEqual([candidates[1]]);
    expect(() => selectBoundedPresentation(candidates, "book-c", ["book-a", "book-b"]))
      .toThrow(/reviewed batch/);
    expect(() => selectBoundedPresentation(candidates, "../book-a", ["book-a"]))
      .toThrow(/slug/);
  });
});

describe("bounded prompts", () => {
  const assignment = {
    presentationId: "book-x",
    canonicalRoot: "examples/book-x",
    targetMilestone: "mapped",
    attemptId: "attempt-1",
    epoch: 3,
    fencingTokenSha256: "a".repeat(64),
  };

  it("carries scope, authority assertions, canonical commands, and prohibitions", () => {
    const prompt = buildAuthorPrompt(assignment, ["node scripts/booklib/derive-milestone.mjs examples/book-x"]);
    expect(prompt).toContain("examples/book-x");
    expect(prompt).toContain("attempt-1");
    expect(prompt).toContain("epoch 3");
    expect(prompt).toContain("a".repeat(64));
    expect(prompt).toContain("derive-milestone.mjs");
    expect(prompt).toContain("never grant source-processing or publication rights");
    expect(prompt).toContain("book-build/source-private/");
    expect(prompt).toContain('"fencing_token_sha256"');
    assertPromptHygiene(prompt);
  });

  it("rejects prompts that leak private material, identities, or credentials", () => {
    expect(() => assertPromptHygiene("read book-build/source-private/unit-1.md")).toThrow(/hygiene/);
    expect(() => assertPromptHygiene("reviewer_identity = 'Remy Kim'")).toThrow(/hygiene/);
    expect(() => assertPromptHygiene("api_key: 'abcd1234'")).toThrow(/hygiene/);
  });

  it("grants mapping one assigned read-only source capability and narrow write roots", () => {
    const prompt = buildAuthorPrompt({...assignment, targetMilestone: "mapped"}, []);
    expect(prompt).toContain("Allowed read-only path: examples/book-x/book-build/source-private/");
    expect(prompt).toContain("Allowed write paths: book-build/source-unit-map.json, book-build/coverage-ledger.json");
    expect(prompt).toContain("other books' example directories");
    expect(prompt).toContain("Never copy source excerpts into prompts, reports, runtime records, or public notes");
    assertPromptHygiene(prompt);
  });

  it("grants a sections canary its exact external root, private source read, and section-only writes", () => {
    const sections = {...assignment, canonicalRoot: "/private/library/examples/book-x",
      targetMilestone: "sections-authored"};
    const prompt = buildAuthorPrompt(sections, [
      "node scripts/booklib/validate-ledgers.mjs --book /private/library/examples/book-x --through sections-authored",
    ]);
    expect(prompt).toContain("Your canonical book root is exactly: /private/library/examples/book-x.");
    expect(prompt).toContain("Allowed read-only path: /private/library/examples/book-x/book-build/source-private/");
    expect(prompt).toContain("Allowed write paths: book-build/sections/");
    expect(prompt).toContain("--through sections-authored");
    expect(() => assertAuthoringReport({attempt_id: "attempt-1", epoch: 3,
      fencing_token_sha256: "a".repeat(64), milestone_claimed: "sections-authored", commands_run: [],
      files_changed: ["book-build/sections/unit-001.json"], blockers: []}, sections)).not.toThrow();
    expect(() => assertAuthoringReport({attempt_id: "attempt-1", epoch: 3,
      fencing_token_sha256: "a".repeat(64), milestone_claimed: "sections-authored", commands_run: [],
      files_changed: ["notes/Welcome.md"], blockers: []}, sections)).toThrow(/approved output/);
  });

  it("derives target-specific canonical validation commands from the exact assigned root", () => {
    const sections = canonicalCommandsForAssignment("/private/library/examples/book-x", "sections-authored");
    expect(sections.join("\n")).toContain("validate-sections.mjs");
    expect(sections.join("\n")).toContain("--through sections-authored");
    expect(sections.join("\n")).toContain("/private/library/examples/book-x");
    const rendered = canonicalCommandsForAssignment("/private/library/examples/book-x", "rendered");
    expect(rendered.join("\n")).toContain('render-notes.mjs "/private/library/examples/book-x"');
    expect(rendered.join("\n")).toContain('derive-milestone.mjs "/private/library/examples/book-x"');
  });

  it("dispatches decoder verification as supporting input while retaining human architecture gates", () => {
    const rendered = {...assignment, targetMilestone: "rendered"};
    const report = {attempt_id: "attempt-1", epoch: 3, fencing_token_sha256: "a".repeat(64),
      milestone_claimed: "rendered", commands_run: [], files_changed: [
        "book-build/book-config.json", "book-build/validation-report.json", "notes/",
        "book-build/sections/canonical-sections.json", "book-build/images/",
        "meta.json",
      ], blockers: []};
    expect(() => assertAuthoringReport(report, rendered)).not.toThrow();
    const decoder = {...assignment, targetMilestone: "decoder-accepted"};
    const verifierPrompt = buildAuthorPrompt(decoder, []);
    expect(verifierPrompt).toContain("independently verifying");
    expect(verifierPrompt).toContain("supporting, non-operative input");
    expect(verifierPrompt).toContain("Allowed write paths: book-build/decoder-verification.json");
    expect(verifierPrompt).toContain('"kind": "agent/decoder-verification"');
    expect(verifierPrompt).toContain('"section_records_sha256"');
    expect(verifierPrompt).toContain('definition, operation, source_grounding, boundaries, book_role');
    expect(verifierPrompt).toContain('claim, reasoning, source_grounding, qualification, consequence, connections');
    expect(() => assertAuthoringReport({...report, milestone_claimed: "decoder-accepted",
      files_changed: ["book-build/decoder-verification.json"]}, decoder)).not.toThrow();
    expect(() => assertAuthoringReport({...report, milestone_claimed: "rendered",
      files_changed: ["book-build/decoder-verification.json"]}, decoder)).toThrow(/target milestone/i);
    expect(() => assertAuthoringReport({...report, milestone_claimed: "rendered", files_changed: [],
      blockers: ["Decoder verification found a material repair scope."]}, decoder)).not.toThrow();
    expect(() => buildAuthorPrompt({...assignment, targetMilestone: "graph-approved"}, []))
      .toThrow(/human-gated/);
  });

  it("dispatches coverage verification with source read and proposal-only writes", () => {
    const gap = {...assignment, targetMilestone: "gap-accepted"};
    const prompt = buildAuthorPrompt(gap, []);
    expect(prompt).toContain("independently verifying");
    expect(prompt).toContain("Allowed read-only path: examples/book-x/book-build/source-private/");
    expect(prompt).toContain("Allowed write paths: book-build/coverage-verification.json");
    expect(prompt).toContain("cannot approve or apply canonical state");
    expect(prompt).toContain('"kind": "agent/coverage-verification"');
    expect(prompt).toContain('"source_manifest_sha256"');
    expect(prompt).toContain('"coverage_ledger_sha256"');
  });

  it("rejects reports with source excerpts, cross-book paths, private-source writes, or unapproved outputs", () => {
    const base = {attempt_id: "attempt-1", epoch: 3, fencing_token_sha256: "a".repeat(64),
      milestone_claimed: "mapped", commands_run: [], files_changed: ["book-build/source-unit-map.json"], blockers: []};
    expect(() => assertAuthoringReport({...base, source_excerpt: "copied source"}, assignment)).toThrow(/excerpt/i);
    expect(() => assertAuthoringReport({...base, files_changed: ["../book-y/book-build/source-unit-map.json"]}, assignment)).toThrow(/outside|path/i);
    expect(() => assertAuthoringReport({...base, files_changed: ["book-build/source-private/unit.md"]}, assignment)).toThrow(/private source/i);
    expect(() => assertAuthoringReport({...base, files_changed: ["notes/Welcome.md"]}, assignment)).toThrow(/approved output/i);
    expect(() => assertAuthoringReport(base, assignment)).not.toThrow();
  });
});
