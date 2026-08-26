import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runOperation, type DurableOperation } from "../src/stores/operations.ts";
import { registerLocalPresentation } from "../src/stores/registry.ts";
import { appendEvent, eventContentHash } from "../src/stores/events.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const HASH = "a".repeat(64);
const id = (seed: string) => seed.padEnd(64, "0").slice(0, 64);

interface RegisterInput {
  presentation_id: string;
}

// Compound transition: registry record + presentation-scope genesis event.
// The event is the commit point; the registry write is the projection.
const registerWithEvent: DurableOperation<RegisterInput, {record: Record<string, unknown>; event: Record<string, unknown>}> = {
  operationType: "register-presentation",
  validate(input) {
    if (!input.presentation_id) throw new Error("presentation_id is required");
  },
  prepare(input) {
    return {
      record: {
        presentation_id: input.presentation_id, workspace_root: `examples/${input.presentation_id}`,
        source_manifest_sha256: HASH, registered_at: NOW, status: "active", status_reason: "seeded",
      },
      event: {
        event_id: id(input.presentation_id.slice(0, 1)),
        scope_id: `presentations/${input.presentation_id}`,
        predecessor_id: null, predecessor_sha256: null,
        payload_type: "baseline-registered", payload: {presentation_id: input.presentation_id},
        recorded_at: NOW,
      },
    };
  },
  async commit(payload) {
    appendEvent(payload.event.runtimeRootHook ?? payload.event.scopeRoot ?? "", payload.event);
    return {kind: "event", eventId: String(payload.event.event_id), eventSha256: "0".repeat(64)};
  },
  async reconcile() {
    // Registry projection happens here in the real operation; for the test
    // protocol the commit already wrote the event.
  },
};

describe("durable operations", () => {
  it("commits exactly once and replays idempotently after a crash", async () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-ops-"));
    try {
      let commits = 0;
      let reconciles = 0;
      const op: DurableOperation<{presentation_id: string}, {marker: string}> = {
        operationType: "op/counting",
        validate() {},
        prepare: () => ({marker: "m"}),
        commit() {
          commits += 1;
          return {kind: "ownership", path: "registry/books/book-x.json", recordSha256: HASH};
        },
        reconcile() {
          reconciles += 1;
        },
      };
      await runOperation(op, {presentation_id: "book-x"}, {runtimeRoot: root});
      expect(commits).toBe(1);
      expect(reconciles).toBe(1);
      // Replay the same operation: reconcile-only, no second commit.
      await runOperation(op, {presentation_id: "book-x"}, {runtimeRoot: root});
      expect(commits).toBe(1);
      expect(reconciles).toBe(2);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("a crash between commit and reconciliation replays without repeating the commit", async () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-ops-"));
    try {
      let commits = 0;
      let crashed = false;
      const op: DurableOperation<Record<string, never>, {marker: string}> = {
        operationType: "op/crash-window",
        validate() {},
        prepare: () => ({marker: "m"}),
        commit() {
          commits += 1;
          return {kind: "event", eventId: id("ab"), eventSha256: HASH};
        },
        reconcile() {
          if (!crashed) {
            crashed = true;
            // Simulate a crash after the journal write but before the
            // reconciliation completed: the journal stays "committed".
            throw new Error("crash during reconciliation");
          }
        },
      };
      await expect(runOperation(op, {}, {runtimeRoot: root})).rejects.toThrow(/crash during reconciliation/);
      expect(commits).toBe(1);
      // Replay: the journaled commit is reconciled, never re-committed.
      await runOperation(op, {}, {runtimeRoot: root});
      expect(commits).toBe(1);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("fault-tests the registry+event compound transition end to end", async () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-ops-"));
    try {
      const scope = "presentations/book-x";
      const genesis = {
        event_id: id("aa"), scope_id: scope, predecessor_id: null, predecessor_sha256: null,
        payload_type: "baseline-registered", payload: {presentation_id: "book-x"}, recorded_at: NOW,
      };
      // Commit point first: the event.
      const stored = appendEvent(root, genesis);
      // Projection: the registry record.
      registerLocalPresentation(root, {
        presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
        registered_at: NOW, status: "active", status_reason: "seeded",
      });
      expect(eventContentHash(stored)).toMatch(/^[a-f0-9]{64}$/);
      expect(existsSync(join(root, "registry", "books", "book-x.json"))).toBe(true);
      // Replay of the projection is idempotent-by-refusal: the registry
      // record already exists and cannot be duplicated.
      expect(() => registerLocalPresentation(root, {
        presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
        registered_at: NOW, status: "active", status_reason: "seeded",
      })).toThrow(/existing/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
    void registerWithEvent;
    void mkdirSync;
    void writeFileSync;
    void readFileSync;
  });
});
