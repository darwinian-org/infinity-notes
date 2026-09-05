// ABOUTME: Tests the pure parts of the packet-versus-live parity audit: live-prefix resolution, per-object classification, and book verdicts.
// ABOUTME: Also drives auditBook with in-memory doubles so packet mismatches and unbuildable packets never reach storage.
import assert from "node:assert/strict";
import test from "node:test";

import {auditBook, classifyObjects, errorChain, reconciledEntry, resolveLivePrefixes, verdictFor} from "./parity-audit.mjs";

const pointer = {
  schema_version: 1,
  base_prefix: "infinity-notes/books",
  layers: [
    {release_id: "old", prefix: "infinity-notes/releases/old/books"},
    {release_id: "new", prefix: "infinity-notes/releases/new/books"},
  ],
};

test("resolveLivePrefixes: newest layer wins, then base, else unresolved", () => {
  const map = resolveLivePrefixes(pointer, {old: [{id: "a"}, {id: "b"}], new: [{id: "b"}]}, [{id: "a"}, {id: "c"}]);
  assert.deepEqual(map.a, {served_from: "layer", release_id: "old", prefix: "infinity-notes/releases/old/books/a"});
  assert.deepEqual(map.b, {served_from: "layer", release_id: "new", prefix: "infinity-notes/releases/new/books/b"});
  assert.deepEqual(map.c, {served_from: "base", release_id: null, prefix: "infinity-notes/books/c"});
  assert.equal(map.d, undefined);
});

const built = [
  {path: "meta.json", bytes: Buffer.from('{"id":"a","title":"A"}')},
  {path: "notes/Welcome.md", bytes: Buffer.from("# Welcome\n")},
  {path: "_previews.json", bytes: Buffer.from('{"items":[1,2]}')},
  {path: "_notes/Welcome.json", bytes: Buffer.from('{"path":"Welcome"}')},
  {path: "assets/cover.png", bytes: Buffer.from([1, 2, 3])},
];

test("classifyObjects: identical, equivalent JSON, differs, missing_live, extra_live, with kinds", () => {
  const live = [
    {path: "meta.json", bytes: Buffer.from('{"title":"A","id":"a"}')},
    {path: "notes/Welcome.md", bytes: Buffer.from("# Welcome\n")},
    {path: "_previews.json", bytes: Buffer.from('{"items":[1,2,3]}')},
    {path: "assets/cover.png", bytes: Buffer.from([1, 2, 3])},
    {path: "_search_index.json", bytes: Buffer.from("{}")},
  ];
  const objects = classifyObjects(built, live);
  const byPath = Object.fromEntries(objects.map((o) => [o.path, o]));
  assert.deepEqual(byPath["meta.json"], {path: "meta.json", kind: "source", class: "equivalent"});
  assert.deepEqual(byPath["notes/Welcome.md"], {path: "notes/Welcome.md", kind: "source", class: "identical"});
  assert.deepEqual(byPath["_previews.json"], {path: "_previews.json", kind: "derived", class: "differs", json_delta: {changed: ["items"], only_built: [], only_live: []}});
  assert.deepEqual(byPath["_notes/Welcome.json"], {path: "_notes/Welcome.json", kind: "derived", class: "missing_live"});
  assert.deepEqual(byPath["assets/cover.png"], {path: "assets/cover.png", kind: "source", class: "identical"});
  assert.deepEqual(byPath["_search_index.json"], {path: "_search_index.json", kind: "derived", class: "extra_live"});
  assert.equal(objects.length, 6);
});

test("verdictFor ranks packet_mismatch and unbuildable first, then source over derived drift, extras never count", () => {
  const ok = [{path: "meta.json", kind: "source", class: "identical"}, {path: "_previews.json", kind: "derived", class: "equivalent"}, {path: "_x.json", kind: "derived", class: "extra_live"}];
  assert.equal(verdictFor({objects: ok, packetMatches: true}), "reproducible");
  assert.equal(verdictFor({objects: [...ok, {path: "_notes/a.json", kind: "derived", class: "differs"}], packetMatches: true}), "derived_drift");
  assert.equal(verdictFor({objects: [...ok, {path: "notes/a.md", kind: "source", class: "missing_live"}, {path: "_notes/a.json", kind: "derived", class: "differs"}], packetMatches: true}), "source_drift");
  assert.equal(verdictFor({objects: ok, packetMatches: false}), "packet_mismatch");
  assert.equal(verdictFor({objects: [], packetMatches: true, buildError: "missing approved asset"}), "unbuildable");
});

test("auditBook stops at packet_mismatch and unbuildable without reading storage", async () => {
  const reads = [];
  const r2 = {list: async (prefix) => { reads.push(prefix); return []; }, get: async () => null};
  const entry = {id: "a", walgit_sha: "a".repeat(40), packet_sha256: "1".repeat(64)};
  const live = {a: {served_from: "base", release_id: null, prefix: "infinity-notes/books/a"}};

  const mismatch = await auditBook({entry, livePrefixes: live, r2, fetchPacket: async () => ({checkout: "/tmp/x", packetSha256: "2".repeat(64), cleanup: () => {}}), build: () => []});
  assert.equal(mismatch.verdict, "packet_mismatch");
  assert.equal(mismatch.fetched_packet_sha256, "2".repeat(64));

  const unbuildable = await auditBook({entry, livePrefixes: live, r2, fetchPacket: async () => ({checkout: "/tmp/x", packetSha256: "1".repeat(64), cleanup: () => {}}), build: () => { throw new Error("missing approved asset: a"); }});
  assert.equal(unbuildable.verdict, "unbuildable");
  assert.match(unbuildable.build_error, /missing approved asset/);
  assert.deepEqual(reads, [], "storage is never read for a packet that cannot be trusted or built");
});

test("auditBook compares built objects against the live prefix and reports counts", async () => {
  const stored = {
    "infinity-notes/books/a/meta.json": Buffer.from('{"id":"a"}'),
    "infinity-notes/books/a/notes/Welcome.md": Buffer.from("hello"),
    "infinity-notes/books/a/_legacy.json": Buffer.from("{}"),
  };
  const r2 = {
    list: async (prefix) => Object.keys(stored).filter((k) => k.startsWith(prefix)).map((key) => ({key, size: stored[key].length})),
    get: async (key) => (stored[key] ? {bytes: stored[key], sha256: "x"} : null),
  };
  const entry = {id: "a", walgit_sha: "a".repeat(40), packet_sha256: "1".repeat(64)};
  const live = {a: {served_from: "base", release_id: null, prefix: "infinity-notes/books/a"}};
  const result = await auditBook({
    entry, livePrefixes: live, r2,
    fetchPacket: async () => ({checkout: "/tmp/x", packetSha256: "1".repeat(64), cleanup: () => {}}),
    build: () => [{path: "meta.json", bytes: Buffer.from('{"id":"a"}')}, {path: "notes/Welcome.md", bytes: Buffer.from("hello!")}],
  });
  assert.equal(result.verdict, "source_drift");
  assert.deepEqual(result.counts, {identical: 1, equivalent: 0, differs: 1, missing_live: 0, extra_live: 1});
  assert.equal(result.live.prefix, "infinity-notes/books/a");
});

test("an unresolved book is reported without any fetch or read", async () => {
  const result = await auditBook({entry: {id: "ghost", walgit_sha: "a".repeat(40), packet_sha256: "1".repeat(64)}, livePrefixes: {}, r2: {list: async () => { throw new Error("no"); }, get: async () => null}, fetchPacket: async () => { throw new Error("no"); }, build: () => []});
  assert.equal(result.verdict, "unresolved");
});

test("a differing JSON object names its changed, added, and removed top-level keys", () => {
  const rows = classifyObjects(
    [{path: "meta.json", bytes: Buffer.from(JSON.stringify({id: "a", title: "A", language: "en", noteCount: 3}))}],
    [{path: "meta.json", bytes: Buffer.from(JSON.stringify({id: "a", title: "B", noteCount: 3, coverImage: "x.png"}))}],
  );
  assert.equal(rows[0].class, "differs");
  assert.deepEqual(rows[0].json_delta, {changed: ["title"], only_built: ["language"], only_live: ["coverImage"]});
  const text = classifyObjects([{path: "notes/a.md", bytes: Buffer.from("x")}], [{path: "notes/a.md", bytes: Buffer.from("y")}]);
  assert.equal(text[0].json_delta, undefined);
});

import {packetFetcher} from "./parity-audit.mjs";
import {mkdirSync as mkdirSyncP, mkdtempSync as mkdtempSyncP, existsSync as existsSyncP, rmSync as rmSyncP, writeFileSync as writeFileSyncP, readFileSync as readFileSyncP} from "node:fs";
import {tmpdir as tmpdirP} from "node:os";
import {join as joinP} from "node:path";
import {createHash as createHashP} from "node:crypto";
import {canonicalJson as canonicalJsonP} from "./bookops-events.mjs";
import {packetInventory as packetInventoryP} from "./packet-inventory.mjs";

test("packetFetcher in preservation mode verifies the record, reports the tree digest, and synthesizes the image manifest", async () => {
  const sha256 = (v) => createHashP("sha256").update(v).digest("hex");
  const source = mkdtempSyncP(joinP(tmpdirP(), "preserved-src-"));
  mkdirSyncP(joinP(source, "notes"), {recursive: true});
  writeFileSyncP(joinP(source, "meta.json"), '{"id":"book-p","title":"P"}\n');
  writeFileSyncP(joinP(source, "notes", "Welcome.md"), "# W\n");
  const files = packetInventoryP(source).files.map(({bytes, path, sha256: d}) => ({bytes, path, sha256: d}));
  const body = {schema_version: 1, kind: "walgit/preservation-record", id: "book-p", source: {kind: "published-worker", worker_base_url: "x"}, tree: {files, tree_sha256: sha256(canonicalJsonP(files))}, live_snapshot: {recorded_sha256: "a".repeat(64), current_sha256: "a".repeat(64), reconciles: true}, absent_evidence: [], serving_disposition: "legacy-frozen-live", non_claim: "n"};
  writeFileSyncP(joinP(source, "PRESERVATION.json"), `${canonicalJsonP({...body, record_sha256: sha256(canonicalJsonP(body))})}\n`);
  try {
    const fetch = packetFetcher({walgit: "https://edge.test/preserved", tokenSource: () => "t", kind: "walgit-preservation", fetchImpl: async ({destination}) => { const {cpSync} = await import("node:fs"); cpSync(source, destination, {recursive: true}); }});
    const fetched = await fetch({slug: "book-p", sha: "1".repeat(40)});
    try {
      assert.equal(fetched.packetSha256, body.tree.tree_sha256);
      assert.equal(fetched.recordSha256, sha256(canonicalJsonP(body)));
      assert.equal(existsSyncP(joinP(fetched.checkout, "book-build", "image-manifest.json")), true);
    } finally {
      fetched.cleanup();
    }
  } finally {
    rmSyncP(source, {recursive: true, force: true});
  }
});

test("errorChain reports every cause under a failure so a bare fetch error is diagnosable", () => {
  const inner = new Error("ECONNRESET");
  const outer = new TypeError("fetch failed", {cause: inner});
  assert.equal(errorChain(outer), "fetch failed\n  caused by: ECONNRESET");
  assert.equal(errorChain(new Error("plain")), "plain");
  assert.equal(errorChain("text"), "text");
});

test("classifyObjects treats a meta.json that differs only by the builder-owned noteCount as equivalent", () => {
  const live = [{path: "meta.json", bytes: Buffer.from('{\n  "id": "a",\n  "title": "A"\n}')}];
  const rows = classifyObjects([{path: "meta.json", bytes: Buffer.from('{"id":"a","noteCount":3,"title":"A"}')}], live);
  assert.deepEqual(rows, [{path: "meta.json", kind: "source", class: "equivalent"}]);
  const drift = classifyObjects([{path: "meta.json", bytes: Buffer.from('{"id":"a","noteCount":3,"title":"A"}')}], [{path: "meta.json", bytes: Buffer.from('{"id":"a","language":"en","title":"A"}')}]);
  assert.equal(drift[0].class, "differs");
  assert.deepEqual(drift[0].json_delta, {changed: [], only_built: [], only_live: ["language"]});
});

test("reconciledEntry audits a reconciled packet at its after-identity and leaves other books untouched", () => {
  const entry = {id: "a", walgit_sha: "1".repeat(40), packet_sha256: "2".repeat(64), class: "already-staged"};
  const journal = {entries: [{slug: "a", walgit_sha_after: "3".repeat(40), packet_sha256_after: "4".repeat(64)}]};
  assert.deepEqual(reconciledEntry(entry, journal), {...entry, walgit_sha: "3".repeat(40), packet_sha256: "4".repeat(64)});
  assert.deepEqual(reconciledEntry({...entry, id: "b"}, journal), {...entry, id: "b"});
  assert.deepEqual(reconciledEntry(entry, null), entry);
});
