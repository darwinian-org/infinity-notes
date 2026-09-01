import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {canonicalJson} from "./bookops-events.mjs";
import * as dispositions from "./migration-dispositions.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");

function inventory() {
  return {
    entries: [
      {class: "workspace-incomplete", id: "book-b"},
      {class: "workspace-incomplete", id: "book-a"},
      {class: "already-staged", id: "ready"},
    ],
    inventory_sha256: digest("inventory"),
    schema_version: 1,
  };
}

test("builds a closed deterministic registry and applies it atomically", () => {
  assert.equal(typeof dispositions.buildDispositionRegistry, "function");
  const sourceCandidates = new Map([
    ["book-a", digest("book-a-source")],
  ]);
  const liveSnapshots = new Map([
    ["book-a", digest("book-a-live")],
    ["book-b", digest("book-b-live")],
  ]);
  const evidence = new Map([
    ["book-a", digest("book-a-evidence")],
    ["book-b", digest("book-b-evidence")],
  ]);
  const first = dispositions.buildDispositionRegistry({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidence,
    inventory: inventory(),
    liveSnapshots,
    owner: {identity: "Remy", role: "catalog owner"},
    recoveryDispositions: new Map([["book-b", "repair-now"]]),
    sourceCandidates,
    successorIssueId: "I999",
  });
  const second = dispositions.buildDispositionRegistry({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidence,
    inventory: inventory(),
    liveSnapshots,
    owner: {identity: "Remy", role: "catalog owner"},
    recoveryDispositions: new Map([["book-b", "repair-now"]]),
    sourceCandidates,
    successorIssueId: "I999",
  });
  assert.deepEqual(first, second);
  assert.deepEqual(first.entries.map(({id}) => id), ["book-a", "book-b"]);
  assert.equal(first.entries[0].recovery_disposition, "reintake-ready");
  assert.equal(first.entries[1].recovery_disposition, "repair-now");
  assert.equal(first.entries[1].future_writes, "deny_until_canonical-ready");
  assert.equal(dispositions.undispositionedEntries({inventory: inventory(), registry: first}).length, 0);

  const root = mkdtempSync(join(tmpdir(), "walgit-disposition-apply-"));
  const path = join(root, "private", "dispositions.json");
  try {
    const written = dispositions.writeDispositionRegistry({path, registry: first});
    const bytes = readFileSync(path);
    const unchanged = dispositions.writeDispositionRegistry({path, registry: first});
    assert.equal(written.status, "written");
    assert.equal(written.mode, 0o600);
    assert.equal(unchanged.status, "unchanged");
    assert.equal(readFileSync(path).equals(bytes), true);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("rejects stale, leaking, write-authorizing, and contradictory dispositions", () => {
  assert.equal(typeof dispositions.buildDispositionRegistry, "function");
  const good = dispositions.buildDispositionRegistry({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidence: new Map([["book-a", digest("e-a")], ["book-b", digest("e-b")]]),
    inventory: inventory(),
    liveSnapshots: new Map([["book-a", digest("l-a")], ["book-b", digest("l-b")]]),
    owner: {identity: "Remy", role: "catalog owner"},
    sourceCandidates: new Map([["book-a", digest("s-a")]]),
    successorIssueId: "I999",
  });
  const validate = (registry) => dispositions.validateDispositionRegistry({
    inventory: inventory(),
    now: () => new Date("2026-09-02T00:00:00.000Z"),
    registry,
  });
  assert.doesNotThrow(() => validate(good));

  for (const mutate of [
    (value) => { value.inventory_sha256 = digest("stale"); },
    (value) => { value.entries[0].future_writes = "allow-manual"; },
    (value) => { value.entries[0].source_candidate_evidence_sha256 = "/Users/owner/source"; },
    (value) => { value.entries[1].source_candidate_evidence_sha256 = digest("unexpected"); },
    (value) => { value.entries.push({...value.entries[0]}); },
  ]) {
    const changed = structuredClone(good);
    mutate(changed);
    assert.throws(() => validate(changed));
  }
});

test("builds the owner registry directly from a current path-free evidence report", () => {
  assert.equal(typeof dispositions.buildDispositionRegistryFromEvidence, "function");
  const current = inventory();
  const evidenceCore = {
    entries: [
      {
        evidence_sha256: digest("book-a-evidence"),
        id: "book-a",
        live_snapshot: {live_snapshot_sha256: digest("book-a-live")},
        live_snapshot_sha256: digest("book-a-live"),
        physical_class: "workspace-incomplete",
        source_candidate_evidence_sha256: null,
        successor_issue_id: "I351",
      },
      {
        evidence_sha256: digest("book-b-evidence"),
        id: "book-b",
        live_snapshot: {live_snapshot_sha256: digest("book-b-live")},
        live_snapshot_sha256: digest("book-b-live"),
        physical_class: "workspace-incomplete",
        source_candidate_evidence_sha256: null,
        successor_issue_id: "I351",
      },
    ],
    inventory_sha256: current.inventory_sha256,
    kind: "walgit/catalog-disposition-evidence",
    schema_version: 1,
    successor_issue_id: "I351",
  };
  const evidenceReport = {
    ...evidenceCore,
    evidence_report_sha256: digest(canonicalJson(evidenceCore)),
  };
  assert.throws(() => dispositions.buildDispositionRegistryFromEvidence({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidenceReport: {...evidenceReport, evidence_report_sha256: digest("wrong")},
    inventory: current,
    owner: {identity: "Remy", role: "catalog owner"},
  }), /digest/i);
  const mismatchedSnapshotCore = structuredClone(evidenceCore);
  mismatchedSnapshotCore.entries[0].live_snapshot.live_snapshot_sha256 = digest("mismatch");
  const mismatchedSnapshot = {
    ...mismatchedSnapshotCore,
    evidence_report_sha256: digest(canonicalJson(mismatchedSnapshotCore)),
  };
  assert.throws(() => dispositions.buildDispositionRegistryFromEvidence({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidenceReport: mismatchedSnapshot,
    inventory: current,
    owner: {identity: "Remy", role: "catalog owner"},
  }), /snapshot/i);
  const registry = dispositions.buildDispositionRegistryFromEvidence({
    decidedAt: "2026-09-01T00:00:00.000Z",
    evidenceReport,
    inventory: current,
    owner: {identity: "Remy", role: "catalog owner"},
    recoveryDispositions: new Map([["book-b", "repair-now"]]),
  });
  assert.equal(registry.entries[0].recovery_disposition, "source-recovery-required");
  assert.equal(registry.entries[1].recovery_disposition, "repair-now");
  assert.equal(registry.entries.every((entry) => entry.successor_issue_id === "I351"), true);
});
