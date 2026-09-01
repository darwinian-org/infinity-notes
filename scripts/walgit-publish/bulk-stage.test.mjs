import assert from "node:assert/strict";
import test from "node:test";

import {runBulkStage} from "./bulk-stage.mjs";

const digest = (character) => character.repeat(64);
const commit = (character) => character.repeat(40);

function inventory(count = 12) {
  const entries = Array.from({length: count}, (_, index) => ({
    class: "canonical-ready",
    corpus_sha256: digest("c"),
    id: `book-${String(index + 1).padStart(2, "0")}`,
    packet_sha256: digest("a"),
    workspace_path: `examples/book-${String(index + 1).padStart(2, "0")}`,
  }));
  entries.push({class: "workspace-incomplete", id: "blocked-book"});
  return {entries, inventory_sha256: digest("f"), schema_version: 1};
}

function effects(calls, overrides = {}) {
  return {
    async appendJournal({row}) { calls.push(`journal:${row.slug}`); },
    async capacity({totalBytes}) { calls.push(`capacity:${totalBytes}`); return {status: "ok"}; },
    async ensureRepository({entry}) { calls.push(`ensure:${entry.id}`); return {status: "ready"}; },
    async materialize({entry}) { calls.push(`materialize:${entry.id}`); },
    async prepare({entry}) {
      calls.push(`prepare:${entry.id}`);
      return {bytes: 10, corpusSha256: digest("c"), packetSha256: entry.packet_sha256};
    },
    async push({entry}) {
      calls.push(`push:${entry.id}`);
      return {sha: commit("d"), status: "pushed", verified: true};
    },
    async reconcile({expectedRepositoryIds}) {
      calls.push(`reconcile:${[...expectedRepositoryIds].sort().join(",")}`);
      return {count: expectedRepositoryIds.size, status: "passed"};
    },
    ...overrides,
  };
}

test("dry-run is the default, proposes at most ten, and never mutates", async () => {
  const calls = [];
  const result = await runBulkStage({inventory: inventory(), journalEntries: [], wave: 1}, effects(calls));
  assert.equal(result.mode, "dry-run");
  assert.equal(result.proposals.length, 10);
  assert.equal(result.estimatedBytes, 100);
  assert.equal(result.proposals.some((entry) => entry.slug === "blocked-book"), false);
  assert.equal(calls.some((call) => call.startsWith("push:") || call.startsWith("journal:") || call.startsWith("reconcile:")), false);
});

test("apply requires an explicit wave and refuses batches above ten", async () => {
  await assert.rejects(runBulkStage({apply: true, inventory: inventory(), journalEntries: []}, effects([])), /explicit wave/i);
  await assert.rejects(runBulkStage({apply: true, batchSize: 11, inventory: inventory(), journalEntries: [], wave: 1}, effects([])), /at most 10/i);
});

test("apply appends durable progress before advancing and reconciles repository count", async () => {
  const calls = [];
  const result = await runBulkStage({
    apply: true,
    batchSize: 2,
    initialRepositoryIds: new Set(["existing"]),
    inventory: inventory(),
    journalEntries: [],
    wave: 1,
  }, effects(calls));
  assert.equal(result.completed.length, 2);
  assert.deepEqual(calls, [
    "prepare:book-01", "prepare:book-02", "capacity:20",
    "ensure:book-01", "materialize:book-01", "push:book-01", "journal:book-01",
    "ensure:book-02", "materialize:book-02", "push:book-02", "journal:book-02",
    "reconcile:book-01,book-02,existing",
  ]);
});

test("resume skips exact journaled packets and changed workspaces create a new SHA", async () => {
  const calls = [];
  const old = {
    event_id: digest("e"),
    packet_sha256: digest("a"),
    slug: "book-01",
    verification_status: "passed",
    walgit_sha: commit("1"),
  };
  const result = await runBulkStage({
    apply: true,
    batchSize: 2,
    initialRepositoryIds: new Set(["book-01"]),
    inventory: inventory(),
    journalEntries: [old],
    wave: 1,
  }, effects(calls, {
    async prepare({entry}) {
      calls.push(`prepare:${entry.id}`);
      return {
        bytes: 10,
        corpusSha256: digest("c"),
        packetSha256: entry.id === "book-01" ? digest("b") : entry.packet_sha256,
      };
    },
    async push({entry}) {
      calls.push(`push:${entry.id}`);
      return {sha: entry.id === "book-01" ? commit("2") : commit("3"), status: "pushed", verified: true};
    },
  }));
  assert.equal(result.completed.length, 2);
  assert.ok(calls.includes("push:book-01"), "changed packet must create a new commit");

  const resumedCalls = [];
  const exact = {...old, packet_sha256: digest("a")};
  await runBulkStage({
    apply: true,
    batchSize: 1,
    initialRepositoryIds: new Set(["book-01"]),
    inventory: inventory(),
    journalEntries: [exact],
    wave: 1,
  }, effects(resumedCalls));
  assert.equal(resumedCalls.some((call) => call.startsWith("push:")), false);
  assert.equal(resumedCalls.some((call) => call.startsWith("materialize:")), false);
  assert.equal(resumedCalls.some((call) => call.startsWith("ensure:")), false);
});

test("a failed push stops the wave after preserving earlier journal progress", async () => {
  const calls = [];
  await assert.rejects(runBulkStage({
    apply: true,
    batchSize: 3,
    initialRepositoryIds: new Set(),
    inventory: inventory(),
    journalEntries: [],
    wave: 1,
  }, effects(calls, {
    async push({entry}) {
      calls.push(`push:${entry.id}`);
      if (entry.id === "book-02") throw new Error("synthetic push failure");
      return {sha: commit("d"), status: "pushed", verified: true};
    },
  })), /synthetic push failure/);
  assert.ok(calls.includes("journal:book-01"));
  assert.equal(calls.includes("journal:book-02"), false);
  assert.equal(calls.includes("prepare:book-03"), true);
  assert.equal(calls.includes("ensure:book-03"), false);
  assert.equal(calls.includes("materialize:book-03"), false);
  assert.equal(calls.includes("push:book-03"), false);
});

test("repository creation failure stops before packet materialization", async () => {
  const calls = [];
  await assert.rejects(runBulkStage({
    apply: true,
    batchSize: 1,
    initialRepositoryIds: new Set(),
    inventory: inventory(),
    journalEntries: [],
    wave: 1,
  }, effects(calls, {
    async ensureRepository({entry}) {
      calls.push(`ensure:${entry.id}`);
      throw new Error("repository creation failed");
    },
  })), /repository creation failed/);
  assert.deepEqual(calls.slice(-2), ["capacity:10", "ensure:book-01"]);
  assert.equal(calls.some((call) => call.startsWith("materialize:")), false);
  assert.equal(calls.some((call) => call.startsWith("journal:")), false);
});

test("capacity or remote verification failures abort without false success", async () => {
  const capacityCalls = [];
  await assert.rejects(runBulkStage({
    apply: true,
    batchSize: 1,
    initialRepositoryIds: new Set(),
    inventory: inventory(),
    journalEntries: [],
    wave: 1,
  }, effects(capacityCalls, {async capacity() { throw new Error("storage budget exceeded"); }})), /storage budget exceeded/);
  assert.equal(capacityCalls.some((call) => call.startsWith("materialize:")), false);

  await assert.rejects(runBulkStage({
    apply: true,
    batchSize: 1,
    initialRepositoryIds: new Set(),
    inventory: inventory(),
    journalEntries: [],
    wave: 1,
  }, effects([], {async push() { return {sha: commit("d"), status: "pushed", verified: false}; }})), /verification/i);
});
