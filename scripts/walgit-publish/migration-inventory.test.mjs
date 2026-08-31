import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {
  buildMigrationInventory,
  classifyMigrationEntry,
  formatUnresolvedEntry,
  unresolvedEntries,
  writeMigrationInventory,
} from "./migration-inventory.mjs";

const corpus = "c".repeat(64);
const packet = "p".repeat(64).replaceAll("p", "a");
const sha = "d".repeat(40);

function workspace(overrides = {}) {
  return {
    corpusSha256: corpus,
    evidencePaths: ["examples/book-x/meta.json"],
    exists: true,
    missingPaths: [],
    packetReady: true,
    packetSha256: packet,
    sourceStatus: "verified",
    workspacePath: "examples/book-x",
    ...overrides,
  };
}

test("classifies every evidence shape without a silent default", () => {
  assert.equal(classifyMigrationEntry({id: "book-x", workspace: workspace()}).class, "canonical-ready");
  assert.equal(classifyMigrationEntry({
    id: "book-x",
    workspace: workspace({packetSha256: null, sourceStatus: "missing"}),
  }).class, "packet-ready-source-missing");
  assert.equal(classifyMigrationEntry({
    id: "book-x",
    workspace: workspace({packetReady: false, packetSha256: null, missingPaths: ["examples/book-x/notes/About.md"]}),
  }).class, "workspace-incomplete");
  assert.equal(classifyMigrationEntry({
    id: "book-x",
    workspace: workspace({exists: false, packetReady: false, packetSha256: null, sourceStatus: "absent", workspacePath: null}),
  }).class, "live-only");
  assert.equal(classifyMigrationEntry({
    id: "book-x",
    staged: {eventId: "e".repeat(64), packetSha256: packet, walgitSha: sha},
    workspace: workspace(),
  }).class, "already-staged");

  assert.throws(() => classifyMigrationEntry({
    id: "book-x",
    workspace: workspace({packetReady: false, missingPaths: []}),
  }), /missing evidence paths/i);
  assert.throws(() => classifyMigrationEntry({id: "book-x", workspace: null}), /workspace evidence/i);
});

test("requires exact set parity and emits one sorted entry per live catalog id", () => {
  const inventory = buildMigrationInventory({
    catalogIds: ["book-b", "book-a"],
    liveIds: ["book-a", "book-b"],
    inspectWorkspace: (id) => workspace({workspacePath: `examples/${id}`} ),
    stagedById: new Map(),
  });
  assert.deepEqual(inventory.entries.map((entry) => entry.id), ["book-a", "book-b"]);
  assert.equal(inventory.counts["canonical-ready"], 2);
  assert.match(inventory.inventory_sha256, /^[a-f0-9]{64}$/u);

  assert.throws(() => buildMigrationInventory({
    catalogIds: ["book-a"],
    liveIds: ["book-a", "book-b"],
    inspectWorkspace: () => workspace(),
    stagedById: new Map(),
  }), /catalog set drift/i);
  assert.throws(() => buildMigrationInventory({
    catalogIds: ["book-a"],
    liveIds: ["book-a", "book-a"],
    inspectWorkspace: () => workspace(),
    stagedById: new Map(),
  }), /duplicate live catalog id/i);
});

test("private inventory apply is atomic, mode-0600, and byte-identical on rerun", () => {
  const root = mkdtempSync(join(tmpdir(), "walgit-migration-inventory-"));
  const path = join(root, "private", "inventory.json");
  const inventory = buildMigrationInventory({
    catalogIds: ["book-x"],
    liveIds: ["book-x"],
    inspectWorkspace: () => workspace(),
    stagedById: new Map(),
  });
  try {
    const first = writeMigrationInventory({inventory, path});
    const bytes = readFileSync(path);
    const second = writeMigrationInventory({inventory, path});
    assert.equal(first.status, "written");
    assert.equal(second.status, "unchanged");
    assert.equal(readFileSync(path).equals(bytes), true);
    assert.equal(first.mode, 0o600);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("unresolved view includes only source/workspace/live gaps", () => {
  const entries = [
    {id: "a", class: "canonical-ready"},
    {id: "b", class: "already-staged"},
    {id: "c", class: "packet-ready-source-missing"},
    {id: "d", class: "workspace-incomplete"},
    {id: "e", class: "live-only"},
  ];
  assert.deepEqual(unresolvedEntries({entries}).map((entry) => entry.id), ["c", "d", "e"]);
  assert.match(formatUnresolvedEntry({
    class: "workspace-incomplete",
    id: "d",
    invalid_evidence: [{path: "examples/d/image-manifest.json", reason: "manifest drift"}],
    missing_paths: [],
  }), /examples\/d\/image-manifest\.json.*manifest drift/iu);
});
