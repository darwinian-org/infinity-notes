import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";

import {canonicalJson} from "./bookops-events.mjs";
import {
  buildRemediationPlan,
  buildMigrationInventory,
  classifyRemediationEntry,
  classifyMigrationEntry,
  currentFinalizedManifestError,
  formatUnresolvedEntry,
  inspectCanonicalWorkspace,
  unresolvedEntries,
  writeMigrationInventory,
} from "./migration-inventory.mjs";

const corpus = "c".repeat(64);
const packet = "p".repeat(64).replaceAll("p", "a");
const sha = "d".repeat(40);
const CLI = fileURLToPath(new URL("./migration-inventory.mjs", import.meta.url));
const digest = (value) => createHash("sha256").update(value).digest("hex");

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

test("weak schema-2-looking manifests are re-intakes, not exact corpus recoveries", () => {
  const root = mkdtempSync(join(tmpdir(), "walgit-migration-weak-manifest-"));
  const book = join(root, "examples", "book-x");
  const writeJson = (relative, value) => {
    const path = join(book, relative);
    mkdirSync(join(path, ".."), {recursive: true});
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  };
  try {
    writeJson("meta.json", {id: "book-x"});
    mkdirSync(join(book, "notes", "concepts"), {recursive: true});
    writeFileSync(join(book, "notes", "Welcome.md"), "# Welcome\n");
    writeFileSync(join(book, "notes", "About.md"), "# About\n");
    writeFileSync(join(book, "notes", "concepts", "One.md"), "# One\n");
    writeJson("image-manifest.json", {schema_version: 1});
    writeJson("book-build/image-manifest.json", {schema_version: 1});
    writeJson("book-build/source-unit-map.json", {schema_version: 1});
    writeJson("book-build/coverage-ledger.json", {schema_version: 1});
    writeJson("book-build/source-manifest.json", {
      candidates: [{id: "operator-authored"}],
      corpus_sha256: corpus,
      files: [{candidate_id: "operator-authored", path: "notes/One.md", source_unit_id: "unit-1"}],
      presentation_id: "book-x",
      schema_version: 2,
      stage: "finalized",
    });

    const evidence = inspectCanonicalWorkspace({
      id: "book-x",
      projectRoot: root,
      workspacesRoot: join(root, "examples"),
    });
    assert.equal(evidence.invalidEvidence.some(({path}) => path.endsWith("source-manifest.json")), true);
    const entry = classifyMigrationEntry({id: "book-x", workspace: evidence});
    assert.equal(classifyRemediationEntry(entry).remediation_lane, "legacy-reintake");
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("current finalized manifests may transform normalized units into different canonical output bytes", () => {
  const candidate = {
    authorization_scopes: {private_processing: {status: "approved"}},
    bytes: 12,
    id: "source-v1",
    order: 1,
    path: "/approved/source.epub",
    sha256: digest("candidate"),
    volume: "single-volume",
  };
  const unit = {
    bytes: 10,
    candidate_id: candidate.id,
    classification: "substantive",
    order: 1,
    path: "normalized-input.md",
    sha256: digest("normalized"),
    source_unit_id: "unit-1",
    volume: candidate.volume,
  };
  const manifest = {
    candidates: [candidate],
    corpus_sha256: digest("canonical-corpus"),
    extraction: {
      normalized_source: {
        candidates: [candidate],
        corpus_sha256: digest("normalized-corpus"),
        file_count: 1,
        root: "/approved/normalized",
        units: [unit],
      },
      status: "validated",
    },
    file_count: 1,
    files: [{
      bytes: 14,
      candidate_id: candidate.id,
      classification: unit.classification,
      path: "canonical-output.md",
      sha256: digest("canonical"),
      source_unit_id: unit.source_unit_id,
      volume: unit.volume,
      words: 2,
    }],
    presentation_id: "book-x",
    schema_version: 2,
    stage: "finalized",
  };
  assert.equal(currentFinalizedManifestError(manifest, "book-x"), null);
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

test("undispositioned view accepts a closed frozen-live owner disposition without hiding physical gaps", () => {
  const root = mkdtempSync(join(tmpdir(), "walgit-migration-disposition-view-"));
  const inventoryPath = join(root, "inventory.json");
  const dispositionsPath = join(root, "dispositions.json");
  const inventory = buildMigrationInventory({
    catalogIds: ["book-x"],
    liveIds: ["book-x"],
    inspectWorkspace: () => workspace({
      missingPaths: ["examples/book-x/book-build/source-private"],
      packetReady: false,
      packetSha256: null,
      sourceStatus: "missing",
    }),
    stagedById: new Map(),
  });
  const core = {
    decided_at: "2026-09-01T00:00:00.000Z",
    entries: [{
      evidence_sha256: digest("book-x-evidence"),
      future_writes: "deny_until_reintake",
      id: "book-x",
      live_snapshot_sha256: digest("book-x-live"),
      physical_class: "workspace-incomplete",
      recovery_disposition: "source-recovery-required",
      serving_disposition: "legacy-frozen-live",
      source_candidate_evidence_sha256: null,
      successor_issue_id: "I999",
    }],
    inventory_sha256: inventory.inventory_sha256,
    kind: "walgit/catalog-dispositions",
    owner: {identity: "Remy", role: "catalog owner"},
    schema_version: 1,
  };
  try {
    writeMigrationInventory({inventory, path: inventoryPath});
    writeFileSync(dispositionsPath, `${JSON.stringify({
      ...core,
      disposition_sha256: digest(canonicalJson(core)),
    }, null, 2)}\n`, {mode: 0o600});
    const result = spawnSync(process.execPath, [
      CLI,
      "--show-undispositioned",
      "--output", inventoryPath,
      "--dispositions", dispositionsPath,
    ], {encoding: "utf8"});
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(unresolvedEntries(inventory).length, 1);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
