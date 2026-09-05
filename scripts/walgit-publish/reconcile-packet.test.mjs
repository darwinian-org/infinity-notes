// ABOUTME: Tests the packet reconciliation rules of I369: production wins for meta and the systematic notes, the newer side wins for content drift, and the journal is exact.
// ABOUTME: Drives reconcileBook with in-memory doubles so a dry run writes nothing and an apply pushes exactly the reconciled tree.
import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {applyChanges, planReconciliation, reconcileBook, reconcileMeta} from "./reconcile-packet.mjs";

const b = (text) => Buffer.from(text, "utf8");
const T1 = "2026-08-11T22:00:00.000Z";
const T2 = "2026-08-31T09:00:00.000Z";

test("D-A: production replaces meta.json and the systematic notes; nothing else moves", () => {
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a","title":"A"}')}, {path: "notes/Welcome.md", bytes: b("old welcome")}, {path: "notes/About.md", bytes: b("about")}, {path: "notes/concepts/X.md", bytes: b("x")}],
    live: [{path: "meta.json", bytes: b('{"id":"a","title":"A","language":"en","coverImage":"assets/c.png","noteCount":3}')}, {path: "notes/Welcome.md", bytes: b("new welcome")}, {path: "notes/About.md", bytes: b("about")}, {path: "notes/concepts/X.md", bytes: b("x")}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.contentDrift, false);
  assert.equal(plan.winner, null);
  assert.deepEqual(plan.changes, [
    {path: "meta.json", action: "replace", from: "live", reason: "D-A"},
    {path: "notes/Welcome.md", action: "replace", from: "live", reason: "D-A"},
  ]);
  assert.deepEqual(plan.assetAdditions, []);
});

test("meta.json that differs only by noteCount is not a change", () => {
  const plan = planReconciliation({slug: "a", packet: [{path: "meta.json", bytes: b('{"id":"a","noteCount":3}')}], live: [{path: "meta.json", bytes: b('{"noteCount":5,"id":"a"}')}], packetTime: T1, liveTime: T1});
  assert.deepEqual(plan.changes, []);
});

test("D-B: when production is newer, every live source object replaces the packet's and packet-only notes are removed", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/concepts/A.md", bytes: b("a-old")}, {path: "notes/concepts/Old.md", bytes: b("gone")}],
    live: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/concepts/A.md", bytes: b("a-new")}, {path: "notes/concepts/New.md", bytes: b("added")}, {path: "assets/x.png", bytes: png}],
    packetTime: T1, liveTime: T2,
  });
  assert.equal(plan.contentDrift, true);
  assert.equal(plan.winner, "live");
  assert.deepEqual(plan.changes, [
    {path: "assets/x.png", action: "add", from: "live", reason: "D-A"},
    {path: "notes/concepts/A.md", action: "replace", from: "live", reason: "D-B"},
    {path: "notes/concepts/New.md", action: "add", from: "live", reason: "D-B"},
    {path: "notes/concepts/Old.md", action: "remove", from: "packet", reason: "D-B"},
  ]);
  assert.deepEqual(plan.assetAdditions.map((a) => [a.path, a.mime, a.bytes]), [["x.png", "image/png", 4]]);
  assert.match(plan.assetAdditions[0].sha256, /^[a-f0-9]{64}$/);
});

test("D-B: when the packet is newer, only D-A changes apply and the winner is recorded", () => {
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/concepts/A.md", bytes: b("a-newer")}],
    live: [{path: "meta.json", bytes: b('{"id":"a","language":"en"}')}, {path: "notes/concepts/A.md", bytes: b("a-old")}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.contentDrift, true);
  assert.equal(plan.winner, "packet");
  assert.deepEqual(plan.changes, [{path: "meta.json", action: "replace", from: "live", reason: "D-A"}]);
});

test("reconcileMeta strips noteCount and writes stable, sorted JSON with a trailing newline", () => {
  assert.equal(reconcileMeta(b('{"title":"A","noteCount":9,"id":"a"}')).toString("utf8"), '{\n  "id": "a",\n  "title": "A"\n}\n');
});

test("applyChanges writes, removes, and extends both image manifests once", () => {
  const dir = mkdtempSync(join(tmpdir(), "reconcile-"));
  try {
    mkdirSync(join(dir, "notes", "concepts"), {recursive: true});
    mkdirSync(join(dir, "book-build"), {recursive: true});
    writeFileSync(join(dir, "meta.json"), '{"id":"a"}');
    writeFileSync(join(dir, "notes", "Welcome.md"), "old");
    writeFileSync(join(dir, "notes", "concepts", "Old.md"), "gone");
    writeFileSync(join(dir, "book-build", "image-manifest.json"), '{"schema_version":1,"files":[]}\n');
    writeFileSync(join(dir, "image-manifest.json"), '{"schema_version":1,"files":[]}\n');
    const live = new Map([
      ["meta.json", b('{"id":"a","language":"en","noteCount":2}')],
      ["notes/Welcome.md", b("new")],
      ["assets/x.png", Buffer.from([1, 2, 3])],
    ]);
    const plan = {
      changes: [
        {path: "assets/x.png", action: "add", from: "live", reason: "D-B"},
        {path: "meta.json", action: "replace", from: "live", reason: "D-A"},
        {path: "notes/Welcome.md", action: "replace", from: "live", reason: "D-A"},
        {path: "notes/concepts/Old.md", action: "remove", from: "packet", reason: "D-B"},
      ],
      assetAdditions: [{path: "x.png", sha256: "f".repeat(64), mime: "image/png"}],
    };
    const written = applyChanges({checkout: dir, plan, liveBytes: live});
    assert.deepEqual(written.sort(), ["assets/x.png", "book-build/image-manifest.json", "image-manifest.json", "meta.json", "notes/Welcome.md", "notes/concepts/Old.md"]);
    assert.equal(readFileSync(join(dir, "meta.json"), "utf8"), '{\n  "id": "a",\n  "language": "en"\n}\n');
    assert.equal(readFileSync(join(dir, "notes", "Welcome.md"), "utf8"), "new");
    assert.equal(existsSync(join(dir, "notes", "concepts", "Old.md")), false);
    assert.deepEqual(readFileSync(join(dir, "assets", "x.png")), Buffer.from([1, 2, 3]));
    for (const manifest of ["book-build/image-manifest.json", "image-manifest.json"]) {
      const parsed = JSON.parse(readFileSync(join(dir, manifest), "utf8"));
      assert.deepEqual(parsed.files, [{path: "x.png", sha256: "f".repeat(64), mime: "image/png", publishable: true}]);
    }
    applyChanges({checkout: dir, plan, liveBytes: live});
    assert.equal(JSON.parse(readFileSync(join(dir, "book-build", "image-manifest.json"), "utf8")).files.length, 1, "a second apply adds nothing twice");
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

const doubles = ({packetSha256 = "1".repeat(64), files = {"meta.json": '{"id":"a"}', "notes/Welcome.md": "old"}, live = {"meta.json": '{"id":"a","language":"en"}', "notes/Welcome.md": "new"}} = {}) => {
  const pushes = [];
  return {
    pushes,
    entry: {id: "a", walgit_sha: "a".repeat(40), packet_sha256: "1".repeat(64)},
    livePrefixes: {a: {served_from: "base", release_id: null, prefix: "infinity-notes/books/a"}},
    r2: {
      list: async (prefix) => Object.keys(live).map((path) => ({key: `${prefix}${path}`, size: live[path].length, lastModified: T1})),
      get: async (key) => { const path = key.replace("infinity-notes/books/a/", ""); return live[path] === undefined ? null : {bytes: b(live[path]), sha256: "x"}; },
    },
    fetchPacket: async () => {
      const dir = mkdtempSync(join(tmpdir(), "reconcile-fetch-"));
      for (const [path, text] of Object.entries(files)) { mkdirSync(join(dir, path, ".."), {recursive: true}); writeFileSync(join(dir, path), text); }
      return {checkout: dir, packetSha256, committedAt: T2, cleanup: () => rmSync(dir, {recursive: true, force: true})};
    },
    push: async ({treeRoot, slug}) => { pushes.push({slug, files: Object.keys(files).filter((p) => existsSync(join(treeRoot, p)))}); return {sha: "b".repeat(40), status: "pushed", verified: true}; },
    digest: () => "2".repeat(64),
    now: () => "2026-09-05T06:00:00.000Z",
  };
};

test("reconcileBook dry-run plans without pushing and reports the changes", async () => {
  const d = doubles();
  const result = await reconcileBook({...d, apply: false});
  assert.equal(result.status, "planned");
  assert.deepEqual(result.changes.map((c) => c.path), ["meta.json", "notes/Welcome.md"]);
  assert.equal(d.pushes.length, 0);
});

test("reconcileBook apply pushes the reconciled tree and journals before and after identities", async () => {
  const d = doubles();
  const result = await reconcileBook({...d, apply: true});
  assert.equal(result.status, "pushed");
  assert.equal(d.pushes.length, 1);
  assert.deepEqual(result.journal, {
    slug: "a",
    walgit_sha_before: "a".repeat(40),
    walgit_sha_after: "b".repeat(40),
    packet_sha256_before: "1".repeat(64),
    packet_sha256_after: "2".repeat(64),
    live_prefix: "infinity-notes/books/a",
    packet_time: T2,
    live_time: T1,
    content_drift: false,
    winner: null,
    changes: [
      {path: "meta.json", action: "replace", from: "live", reason: "D-A"},
      {path: "notes/Welcome.md", action: "replace", from: "live", reason: "D-A"},
    ],
    reconciled_at: "2026-09-05T06:00:00.000Z",
  });
});

test("reconcileBook refuses a packet whose digest is not the inventory's, before any read of storage", async () => {
  const d = doubles({packetSha256: "9".repeat(64)});
  const listed = [];
  d.r2.list = async (prefix) => { listed.push(prefix); return []; };
  const result = await reconcileBook({...d, apply: true});
  assert.equal(result.status, "packet_mismatch");
  assert.deepEqual(listed, []);
  assert.equal(d.pushes.length, 0);
});

test("reconcileBook with nothing to change reports unchanged and does not push", async () => {
  const d = doubles({files: {"meta.json": '{"id":"a","language":"en"}', "notes/Welcome.md": "new"}});
  const result = await reconcileBook({...d, apply: true});
  assert.equal(result.status, "unchanged");
  assert.equal(d.pushes.length, 0);
});

test("D-A: assets production serves that the packet lacks are added, and do not count as content drift", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/Welcome.md", bytes: b("w")}],
    live: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/Welcome.md", bytes: b("w")}, {path: "assets/cover.jpg", bytes: png}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.contentDrift, false);
  assert.equal(plan.winner, null);
  assert.deepEqual(plan.changes, [{path: "assets/cover.jpg", action: "add", from: "live", reason: "D-A"}]);
  assert.deepEqual(plan.assetAdditions.map((a) => [a.path, a.mime]), [["cover.jpg", "image/jpeg"]]);
});

test("an asset that differs only in bytes follows production under D-A and is not content drift; the manifest entry is updated", () => {
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/Welcome.md", bytes: b("w")}, {path: "assets/cover.jpg", bytes: Buffer.from([1, 1, 1])}],
    live: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/Welcome.md", bytes: b("w")}, {path: "assets/cover.jpg", bytes: Buffer.from([2, 2, 2])}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.contentDrift, false);
  assert.deepEqual(plan.changes, [{path: "assets/cover.jpg", action: "replace", from: "live", reason: "D-A"}]);
  assert.deepEqual(plan.assetAdditions.map((a) => [a.path, a.mime, a.bytes]), [["cover.jpg", "image/jpeg", 3]]);
});

test("when the packet wins a content-drift book, its own assets stand", () => {
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/concepts/A.md", bytes: b("newer")}, {path: "assets/cover.jpg", bytes: Buffer.from([1])}],
    live: [{path: "meta.json", bytes: b('{"id":"a"}')}, {path: "notes/concepts/A.md", bytes: b("older")}, {path: "assets/cover.jpg", bytes: Buffer.from([2])}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.contentDrift, true);
  assert.equal(plan.winner, "packet");
  assert.deepEqual(plan.changes, []);
});

test("applyChanges updates an existing manifest entry's digest and size for a replaced asset", () => {
  const dir = mkdtempSync(join(tmpdir(), "reconcile-asset-"));
  try {
    mkdirSync(join(dir, "book-build"), {recursive: true});
    mkdirSync(join(dir, "assets"), {recursive: true});
    writeFileSync(join(dir, "assets", "cover.jpg"), Buffer.from([1, 1, 1]));
    writeFileSync(join(dir, "book-build", "image-manifest.json"), JSON.stringify({schema_version: 1, files: [{path: "cover.jpg", sha256: "0".repeat(64), bytes: 3, mime: "image/jpeg", publishable: true, provenance: "kept"}]}));
    const plan = {changes: [{path: "assets/cover.jpg", action: "replace", from: "live", reason: "D-A"}], assetAdditions: [{path: "cover.jpg", sha256: "f".repeat(64), mime: "image/jpeg", bytes: 2}]};
    applyChanges({checkout: dir, plan, liveBytes: new Map([["assets/cover.jpg", Buffer.from([2, 2])]])});
    const files = JSON.parse(readFileSync(join(dir, "book-build", "image-manifest.json"), "utf8")).files;
    assert.deepEqual(files, [{path: "cover.jpg", sha256: "f".repeat(64), bytes: 2, mime: "image/jpeg", publishable: true, provenance: "kept"}]);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

test("when the packet wins a content-drift book, production-only assets are still added so the cover it serves survives", () => {
  const plan = planReconciliation({
    slug: "a",
    packet: [{path: "meta.json", bytes: b('{"id":"a","coverImage":"assets/cover.jpg"}')}, {path: "notes/concepts/A.md", bytes: b("newer")}],
    live: [{path: "meta.json", bytes: b('{"id":"a","coverImage":"assets/cover.jpg"}')}, {path: "notes/concepts/A.md", bytes: b("older")}, {path: "assets/cover.jpg", bytes: Buffer.from([9, 9])}],
    packetTime: T2, liveTime: T1,
  });
  assert.equal(plan.winner, "packet");
  assert.deepEqual(plan.changes, [{path: "assets/cover.jpg", action: "add", from: "live", reason: "D-A"}]);
  assert.deepEqual(plan.assetAdditions.map((a) => [a.path, a.bytes]), [["cover.jpg", 2]]);
});
