import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync, readFileSync, readdirSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {buildLiveSnapshot, capturePublishedContent, captureLiveSnapshot} from "./migration-evidence.mjs";
import {buildPreservationRecord, buildPreservationTree} from "./preservation.mjs";
import {validatePacketTree} from "./packet-contract.mjs";
import {existsSync} from "node:fs";
import {packetInventory} from "./packet-inventory.mjs";

const sha256 = (v) => createHash("sha256").update(v).digest("hex");

function content(overrides = {}) {
  return {
    id: "book-x",
    catalogRow: {authors: [], description: "d", id: "book-x", title: "X"},
    previews: [{path: "About"}, {path: "Welcome"}, {path: "concepts/Prior"}],
    noteBodies: new Map([
      ["About", {markdown: "# About\n", path: "About"}],
      ["Welcome", {markdown: "# Welcome\n", path: "Welcome"}],
      ["concepts/Prior", {markdown: "# Prior\n", path: "concepts/Prior"}],
    ]),
    assetBodies: new Map([["cover.jpg", Buffer.from([0xff, 0xd8, 0xff])]]),
    ...overrides,
  };
}

function fakeFetch(c) {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/previews")) return new Response(JSON.stringify(c.previews), {status: 200});
    const noteMatch = path.match(/\/note\/(.+)$/u);
    if (noteMatch) {
      const key = decodeURIComponent(noteMatch[1]);
      return new Response(JSON.stringify(c.noteBodies.get(key)), {status: 200});
    }
    const assetMatch = path.match(/\/assets\/(.+)$/u);
    if (assetMatch) {
      const key = decodeURIComponent(assetMatch[1]);
      const bytes = c.assetBodies.get(key);
      if (!bytes) return new Response("", {status: 404});
      return new Response(bytes, {status: 200});
    }
    throw new Error(`unexpected fetch ${path}`);
  };
}

test("capturePublishedContent fetches once and captureLiveSnapshot delegates to it", async () => {
  const c = content();
  const captured = await capturePublishedContent({baseUrl: "https://w.test", catalogRow: c.catalogRow, fetchImpl: fakeFetch(c), id: "book-x"});
  assert.deepEqual(captured.previews, c.previews);
  assert.equal(captured.noteBodies.get("Welcome").markdown, "# Welcome\n");
  const snap = await captureLiveSnapshot({baseUrl: "https://w.test", catalogRow: c.catalogRow, fetchImpl: fakeFetch(c), id: "book-x"});
  assert.equal(snap.live_snapshot_sha256, buildLiveSnapshot(captured).live_snapshot_sha256);
});

test("buildPreservationTree writes meta, raw markdown notes, and served assets", () => {
  const root = mkdtempSync(join(tmpdir(), "pres-tree-"));
  try {
    buildPreservationTree(content(), root);
    const names = new Set();
    const walk = (dir, prefix = "") => {
      for (const e of readdirSync(dir, {withFileTypes: true})) {
        if (e.isDirectory()) walk(join(dir, e.name), `${prefix}${e.name}/`);
        else names.add(`${prefix}${e.name}`);
      }
    };
    walk(root);
    assert.deepEqual([...names].sort(), ["assets/cover.jpg", "meta.json", "notes/About.md", "notes/Welcome.md", "notes/concepts/Prior.md"]);
    assert.equal(readFileSync(join(root, "notes", "Welcome.md"), "utf8"), "# Welcome\n");
    assert.equal(JSON.parse(readFileSync(join(root, "meta.json"), "utf8")).id, "book-x");
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("buildPreservationRecord reconciles against a matching recorded snapshot", () => {
  const c = content();
  const recorded = buildLiveSnapshot(c);
  const root = mkdtempSync(join(tmpdir(), "pres-rec-"));
  try {
    buildPreservationTree(c, root);
    const record = buildPreservationRecord({treeRoot: root, content: c, recordedSnapshot: recorded, workerBaseUrl: "https://w.test", now: () => new Date("2026-09-03T00:00:00Z")});
    assert.equal(record.kind, "walgit/preservation-record");
    assert.equal(record.id, "book-x");
    assert.equal(record.live_snapshot.reconciles, true);
    assert.equal(record.live_snapshot.recorded_sha256, recorded.live_snapshot_sha256);
    assert.equal("drift" in record, false);
    assert.deepEqual(record.absent_evidence, ["coverage_ledger", "handoff_record", "rights_grants", "source_manifest", "source_unit_map"]);
    assert.equal(record.serving_disposition, "legacy-frozen-live");
    assert.match(record.record_sha256, /^[a-f0-9]{64}$/u);
    // tree.files binds every repo file except PRESERVATION.json
    const inv = packetInventory(root).files.map((f) => f.path);
    assert.deepEqual(record.tree.files.map((f) => f.path), inv);
    assert.equal(record.tree.files.some((f) => f.path === "PRESERVATION.json"), false);
    // record_sha256 is over the record without itself
    const {record_sha256, ...rest} = record;
    assert.equal(record_sha256, sha256(JSON.stringify(sortDeep(rest))));
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("buildPreservationRecord records drift when the live bytes changed since the snapshot", () => {
  const recorded = buildLiveSnapshot(content());
  const drifted = content();
  drifted.noteBodies.set("Welcome", {markdown: "# Welcome (edited)\n", path: "Welcome"});
  drifted.noteBodies.delete("concepts/Prior");
  drifted.previews = [{path: "About"}, {path: "Welcome"}, {path: "threads/New"}];
  drifted.noteBodies.set("threads/New", {markdown: "# New\n", path: "threads/New"});
  const root = mkdtempSync(join(tmpdir(), "pres-drift-"));
  try {
    buildPreservationTree(drifted, root);
    const record = buildPreservationRecord({treeRoot: root, content: drifted, recordedSnapshot: recorded, workerBaseUrl: "https://w.test", now: () => new Date("2026-09-03T00:00:00Z")});
    assert.equal(record.live_snapshot.reconciles, false);
    assert.deepEqual(record.drift.notes.changed, ["Welcome"]);
    assert.deepEqual(record.drift.notes.removed, ["concepts/Prior"]);
    assert.deepEqual(record.drift.notes.added, ["threads/New"]);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("a preservation tree can never pass the packet contract (enforcement by absence of a path)", () => {
  const root = mkdtempSync(join(tmpdir(), "pres-guard-"));
  try {
    buildPreservationTree(content(), root);
    // Structural guarantee: no book-build/ and no rights/, so it is not a packet.
    assert.equal(existsSync(join(root, "book-build")), false);
    assert.equal(existsSync(join(root, "rights")), false);
    // Both packet modes refuse it, so the intake job stops at packet-lint and
    // emits no dossier; the release runner can never start for this tree.
    assert.throws(() => validatePacketTree({root, slug: "book-x", mode: "operator"}), /image-manifest|book-build|source-manifest|rights|assetless/i);
    assert.throws(() => validatePacketTree({root, slug: "book-x", mode: "contributor"}), /assetless|author|book-build|source-manifest|rights|meta/i);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])]));
  return v;
}
