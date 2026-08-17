import { describe, expect, it } from "vitest";
import {
  assertCapacityUnchanged,
  buildReadyQueue,
  DEFAULT_SLOT_CAPACITY,
  type SchedulerCandidate,
} from "../src/coordinator/scheduler.ts";
import { assertPromptHygiene, buildAuthorPrompt } from "../src/coordinator/prompts.ts";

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
    expect(assignments.map((a) => a.presentationId)).toEqual(["book-f", "book-a", "book-c", "book-b"]);
    expect(assignments.every((a) => a.slot.startsWith("author"))).toBe(true);
    expect(assignments[3]?.slot).toBe("author-4");
    expect(deferred.map((d) => d.presentationId)).toEqual(["book-d", "book-e"]);
    expect(deferred.every((d) => /no free author slot/.test(d.reason))).toBe(true);
  });

  it("defers blocked, unrestorable, exhausted, and conflicted candidates with reasons", () => {
    const candidates = [
      candidate({presentationId: "blocked", blocked: true}),
      candidate({presentationId: "unrestorable", checkpointSupportsStage: false}),
      candidate({presentationId: "exhausted", retries: 3}),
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
});

describe("bounded prompts", () => {
  const assignment = {
    presentationId: "book-x",
    canonicalRoot: "examples/book-x",
    targetMilestone: "gap-accepted",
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
});
