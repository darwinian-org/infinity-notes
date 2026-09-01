import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {
  buildRemediationPlan,
  buildMigrationInventory,
  classifyRemediationEntry,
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

function unresolved(overrides = {}) {
  return {
    class: "workspace-incomplete",
    corpus_sha256: null,
    evidence_paths: ["examples/book-x/meta.json"],
    id: "book-x",
    invalid_evidence: [],
    missing_paths: [],
    packet_sha256: null,
    source_status: "missing",
    workspace_path: "examples/book-x",
    ...overrides,
  };
}

test("assigns remediation lanes from explicit source and manifest evidence", () => {
  assert.equal(classifyRemediationEntry(unresolved({
    id: "why-we-sleep",
    missing_paths: ["examples/why-we-sleep/image-manifest.json"],
    source_status: "present",
    workspace_path: "examples/why-we-sleep",
  })).remediation_lane, "local-repair");

  assert.equal(classifyRemediationEntry(unresolved({
    corpus_sha256: corpus,
    evidence_paths: ["examples/book-x/book-build/source-manifest.json"],
    missing_paths: ["examples/book-x/book-build/source-private"],
  })).remediation_lane, "exact-corpus-recovery");

  assert.equal(classifyRemediationEntry(unresolved({
    corpus_sha256: corpus,
    evidence_paths: ["examples/book-x/book-build/source-manifest.json"],
    invalid_evidence: [{
      path: "examples/book-x/book-build/source-manifest.json",
      reason: "source manifest is obsolete schema 1",
    }],
    missing_paths: ["examples/book-x/book-build/source-private"],
  })).remediation_lane, "legacy-reintake");

  assert.equal(classifyRemediationEntry(unresolved({
    missing_paths: [
      "examples/book-x/book-build/source-manifest.json",
      "examples/book-x/book-build/source-private",
    ],
  })).remediation_lane, "full-reconstruction");

  const unknown = classifyRemediationEntry(unresolved({
    evidence_paths: [],
    missing_paths: ["examples/book-x/book-build/source-private"],
  }));
  assert.equal(unknown.remediation_lane, "owner-decision-required");
  assert.match(unknown.required_owner_input, /classify/i);
});

test("remediation plan is deterministic and binds every unresolved row", () => {
  const entries = [
    unresolved({id: "why-we-sleep", source_status: "present"}),
    unresolved({
      corpus_sha256: corpus,
      evidence_paths: ["examples/exact/book-build/source-manifest.json"],
      id: "exact",
      missing_paths: ["examples/exact/book-build/source-private"],
      workspace_path: "examples/exact",
    }),
    {id: "ready", class: "canonical-ready"},
  ];
  const first = buildRemediationPlan({
    inventory: {entries, inventory_sha256: "f".repeat(64)},
    recoveryCheckpointExists: (id) => id === "why-we-sleep",
  });
  const second = buildRemediationPlan({
    inventory: {entries, inventory_sha256: "f".repeat(64)},
    recoveryCheckpointExists: (id) => id === "why-we-sleep",
  });

  assert.deepEqual(first, second);
  assert.equal(first.entries.length, 2);
  assert.equal(first.counts["local-repair"], 1);
  assert.equal(first.counts["exact-corpus-recovery"], 1);
  const whyWeSleep = first.entries.find((entry) => entry.id === "why-we-sleep");
  assert.equal(whyWeSleep.recovery_checkpoint_present, true);
  assert.match(whyWeSleep.next_command, /bookops scan examples\/why-we-sleep/u);
  assert.match(first.remediation_sha256, /^[a-f0-9]{64}$/u);
});
