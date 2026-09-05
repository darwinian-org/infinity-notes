// ABOUTME: Tests the helpers a preservation release relies on: verifying a fetched preserved tree against its PRESERVATION.json, and synthesizing the image manifest the release builder needs.
// ABOUTME: A tampered note, a missing record, or a digest mismatch must refuse; the synthesized manifest lists exactly the assets present with their real digests.
import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {canonicalJson} from "./bookops-events.mjs";
import {packetInventory} from "./packet-inventory.mjs";
import {preservationTreeDigest, synthesizeImageManifest, verifyPreservedTree} from "./preservation-release.mjs";
import {createHash} from "node:crypto";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const preservedFixture = ({withAsset = true} = {}) => {
  const root = mkdtempSync(join(tmpdir(), "preserved-"));
  mkdirSync(join(root, "notes", "concepts"), {recursive: true});
  writeFileSync(join(root, "meta.json"), '{"authors":["A"],"coverImage":"assets/cover.jpg","description":"d","id":"book-x","title":"X"}\n');
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "notes", "concepts", "One.md"), "# One\n");
  if (withAsset) {
    mkdirSync(join(root, "assets"), {recursive: true});
    writeFileSync(join(root, "assets", "cover.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  }
  const treeFiles = packetInventory(root).files.map(({bytes, path, sha256: digest}) => ({bytes, path, sha256: digest}));
  const record = {
    schema_version: 1, kind: "walgit/preservation-record", id: "book-x",
    source: {kind: "published-worker", worker_base_url: "https://worker.test"},
    tree: {files: treeFiles, tree_sha256: sha256(canonicalJson(treeFiles))},
    live_snapshot: {recorded_sha256: "a".repeat(64), current_sha256: "a".repeat(64), reconciles: true},
    absent_evidence: ["coverage_ledger", "handoff_record", "rights_grants", "source_manifest", "source_unit_map"],
    serving_disposition: "legacy-frozen-live",
    non_claim: "These are published outputs, not source.",
  };
  const full = {...record, record_sha256: sha256(canonicalJson(record))};
  writeFileSync(join(root, "PRESERVATION.json"), `${canonicalJson(full)}\n`);
  return {root, record: full};
};

test("preservationTreeDigest excludes PRESERVATION.json and equals the record's tree digest", () => {
  const {root, record} = preservedFixture();
  try {
    assert.equal(preservationTreeDigest(root), record.tree.tree_sha256);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("verifyPreservedTree accepts an intact tree and returns the record identity", () => {
  const {root, record} = preservedFixture();
  try {
    const verified = verifyPreservedTree(root);
    assert.deepEqual(verified, {id: "book-x", treeSha256: record.tree.tree_sha256, recordSha256: record.record_sha256, recordBytesSha256: sha256(readFileSync(join(root, "PRESERVATION.json"))), nonClaim: record.non_claim});
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("verifyPreservedTree refuses a tampered note, a forged record digest, and a missing record", () => {
  const tampered = preservedFixture();
  const forged = preservedFixture();
  const missing = preservedFixture();
  try {
    writeFileSync(join(tampered.root, "notes", "Welcome.md"), "# Welcome (edited)\n");
    assert.throws(() => verifyPreservedTree(tampered.root), /preservation-drift/);
    const record = JSON.parse(readFileSync(join(forged.root, "PRESERVATION.json"), "utf8"));
    record.non_claim = "changed";
    writeFileSync(join(forged.root, "PRESERVATION.json"), `${canonicalJson(record)}\n`);
    assert.throws(() => verifyPreservedTree(forged.root), /preservation-record/);
    rmSync(join(missing.root, "PRESERVATION.json"));
    assert.throws(() => verifyPreservedTree(missing.root), /preservation-record/);
  } finally {
    for (const f of [tampered, forged, missing]) rmSync(f.root, {recursive: true, force: true});
  }
});

test("synthesizeImageManifest writes both manifests listing exactly the assets present, and is idempotent", () => {
  const {root} = preservedFixture();
  try {
    const first = synthesizeImageManifest(root);
    assert.deepEqual(first.files.map((f) => [f.path, f.mime, f.bytes, f.publishable]), [["cover.jpg", "image/jpeg", 4, true]]);
    assert.match(first.files[0].sha256, /^[a-f0-9]{64}$/);
    for (const manifest of ["book-build/image-manifest.json", "image-manifest.json"]) {
      assert.equal(existsSync(join(root, manifest)), true);
      assert.deepEqual(JSON.parse(readFileSync(join(root, manifest), "utf8")).files, first.files);
    }
    const second = synthesizeImageManifest(root);
    assert.deepEqual(second, first);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("synthesizeImageManifest on a tree without assets writes an empty manifest", () => {
  const {root} = preservedFixture({withAsset: false});
  try {
    assert.deepEqual(synthesizeImageManifest(root).files, []);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
