// ABOUTME: Tests the served-bytes capture: which live objects are source, how a tree is written from storage, and the record that binds it.
// ABOUTME: Storage is an in-memory list/get double so the capture logic runs without a network; the record is checked against the release-side verifier.
import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {preservationTreeDigest, verifyPreservedTree} from "./preservation-release.mjs";
import {captureBook, captureServedTree, isSourceObject, registrable, servedCaptureRecord} from "./served-capture.mjs";

const memoryStorage = (objects) => ({
  list: async (prefix) => Object.keys(objects).filter((key) => key.startsWith(prefix)).sort().map((key) => ({key, size: objects[key].length, lastModified: "2026-08-01T00:00:00.000Z"})),
  get: async (key) => (key in objects ? {bytes: Buffer.from(objects[key])} : null),
});

const served = {
  "infinity-notes/books/a/meta.json": '{\n  "id": "a",\n  "title": "A"\n}',
  "infinity-notes/books/a/notes/Welcome.md": "---\ntitle: \"Welcome\"\n---\n# Welcome\n",
  "infinity-notes/books/a/notes/concepts/Prior.md": "# Prior\n",
  "infinity-notes/books/a/assets/cover.jpg": "\xff\xd8\xff",
  "infinity-notes/books/a/_notes/Welcome.json": '{"path":"Welcome"}',
  "infinity-notes/books/a/_previews.json": "[]",
  "infinity-notes/books/a/_search_index.json": "[]",
  "infinity-notes/books/a/_asset-manifest.json": "{}",
  "infinity-notes/books/a/_upload-pending-prune.json": "{}",
  "infinity-notes/books/ab/meta.json": '{"id":"ab"}',
};

test("isSourceObject keeps meta, notes, and assets and drops every derived object", () => {
  assert.equal(isSourceObject("meta.json"), true);
  assert.equal(isSourceObject("notes/Welcome.md"), true);
  assert.equal(isSourceObject("notes/concepts/Prior.md"), true);
  assert.equal(isSourceObject("assets/cover.jpg"), true);
  for (const path of ["_notes/Welcome.json", "_previews.json", "_search_index.json", "_asset-manifest.json", "_upload-pending-prune.json", "_catalog.json"]) {
    assert.equal(isSourceObject(path), false, path);
  }
});

test("captureServedTree writes the source objects byte for byte, skips derived ones, and never crosses into a sibling prefix", async () => {
  const treeRoot = mkdtempSync(join(tmpdir(), "served-capture-"));
  try {
    const result = await captureServedTree({storage: memoryStorage(served), prefix: "infinity-notes/books/a", treeRoot});
    assert.deepEqual(result.files.map((file) => file.path), ["assets/cover.jpg", "meta.json", "notes/Welcome.md", "notes/concepts/Prior.md"]);
    assert.deepEqual(result.skipped, ["_asset-manifest.json", "_notes/Welcome.json", "_previews.json", "_search_index.json", "_upload-pending-prune.json"]);
    assert.equal(readFileSync(join(treeRoot, "notes", "Welcome.md"), "utf8"), served["infinity-notes/books/a/notes/Welcome.md"]);
    assert.equal(readFileSync(join(treeRoot, "meta.json"), "utf8"), served["infinity-notes/books/a/meta.json"]);
    assert.match(result.files.find((file) => file.path === "meta.json").sha256, /^[a-f0-9]{64}$/u);
  } finally {
    rmSync(treeRoot, {recursive: true, force: true});
  }
});

test("captureServedTree refuses a prefix that serves no book", async () => {
  const treeRoot = mkdtempSync(join(tmpdir(), "served-capture-"));
  try {
    await assert.rejects(captureServedTree({storage: memoryStorage(served), prefix: "infinity-notes/books/zzz", treeRoot}), /serves no meta\.json/u);
  } finally {
    rmSync(treeRoot, {recursive: true, force: true});
  }
});

test("servedCaptureRecord binds the tree with the digest the release verifier recomputes", async () => {
  const treeRoot = mkdtempSync(join(tmpdir(), "served-capture-"));
  try {
    await captureServedTree({storage: memoryStorage(served), prefix: "infinity-notes/books/a", treeRoot});
    const record = servedCaptureRecord({treeRoot, id: "a", source: {prefix: "infinity-notes/books/a", pointer_sha256: "e".repeat(64)}});
    assert.equal(record.kind, "walgit/preservation-record");
    assert.equal(record.source.kind, "published-storage");
    assert.equal(record.source.prefix, "infinity-notes/books/a");
    assert.equal(record.tree.tree_sha256, preservationTreeDigest(treeRoot));
    assert.equal(record.serving_disposition, "legacy-frozen-live");
    assert.match(record.non_claim, /not source/u);
    writeFileSync(join(treeRoot, "PRESERVATION.json"), `${JSON.stringify(record, null, 2)}\n`);
    const verified = verifyPreservedTree(treeRoot);
    assert.equal(verified.recordSha256, record.record_sha256);
    assert.equal(verified.treeSha256, record.tree.tree_sha256);
    assert.throws(() => servedCaptureRecord({treeRoot, id: "b", source: {prefix: "x", pointer_sha256: "e".repeat(64)}}), /meta\.json id/u);
  } finally {
    rmSync(treeRoot, {recursive: true, force: true});
  }
});

test("captureBook captures, binds, verifies, and compares the rebuilt book with what is served", async () => {
  const workRoot = mkdtempSync(join(tmpdir(), "served-capture-book-"));
  try {
    const storage = memoryStorage(served);
    const result = await captureBook({storage, id: "a", live: {prefix: "infinity-notes/books/a"}, pointerSha256: "e".repeat(64), workRoot});
    assert.equal(result.record.source.kind, "published-storage");
    assert.equal(result.record.tree.tree_sha256, preservationTreeDigest(result.treeRoot));
    assert.ok(readFileSync(join(result.treeRoot, "PRESERVATION.json"), "utf8").includes(result.record.record_sha256));
    const byPath = Object.fromEntries(result.parity.objects.map((row) => [row.path, row.class]));
    assert.equal(byPath["notes/Welcome.md"], "identical");
    assert.equal(byPath["notes/concepts/Prior.md"], "identical");
    assert.equal(byPath["assets/cover.jpg"], "identical");
    assert.equal(byPath["meta.json"], "equivalent");
    assert.equal(result.parity.verdict, "derived_drift");
    assert.equal(result.record.served_parity.verdict, "derived_drift");
    assert.deepEqual(result.record.served_parity.drift.map((row) => `${row.path}:${row.class}`), [
      "_asset-manifest.json:differs", "_notes/Welcome.json:differs", "_notes/concepts/Prior.json:missing_live",
      "_previews.json:differs", "_search_index.json:differs", "_upload-pending-prune.json:differs",
    ]);
    assert.equal(registrable(result.parity.verdict), true);
    assert.equal(registrable("source_drift"), false);
    assert.deepEqual(result.captured.skipped, ["_asset-manifest.json", "_notes/Welcome.json", "_previews.json", "_search_index.json", "_upload-pending-prune.json"]);
  } finally {
    rmSync(workRoot, {recursive: true, force: true});
  }
});
