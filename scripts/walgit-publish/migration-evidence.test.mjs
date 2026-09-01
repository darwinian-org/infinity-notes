import assert from "node:assert/strict";
import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

const evidence = await import("./migration-evidence.mjs").catch(() => ({}));

test("source candidate fingerprints are deterministic, path-free, and alias-safe", () => {
  assert.equal(typeof evidence.fingerprintSourceCandidate, "function");
  const root = mkdtempSync(join(tmpdir(), "walgit-source-evidence-"));
  mkdirSync(join(root, "chapters"));
  writeFileSync(join(root, "chapters", "a.md"), "alpha\n");
  writeFileSync(join(root, "chapters", "b.md"), "beta\n");
  try {
    const first = evidence.fingerprintSourceCandidate({
      id: "book-x",
      paths: ["chapters/b.md", "chapters/a.md"],
      root,
    });
    const second = evidence.fingerprintSourceCandidate({
      id: "book-x",
      paths: ["chapters/a.md", "chapters/b.md"],
      root,
    });
    assert.deepEqual(first, second);
    assert.equal(first.file_count, 2);
    assert.match(first.candidate_evidence_sha256, /^[a-f0-9]{64}$/u);
    assert.equal(JSON.stringify(first).includes(root), false);

    writeFileSync(join(root, "chapters", "b.md"), "changed\n");
    const changed = evidence.fingerprintSourceCandidate({
      id: "book-x",
      paths: ["chapters/a.md", "chapters/b.md"],
      root,
    });
    assert.notEqual(changed.candidate_evidence_sha256, first.candidate_evidence_sha256);
    assert.throws(() => evidence.fingerprintSourceCandidate({id: "book-x", paths: ["../escape"], root}));
    symlinkSync(join(root, "chapters", "a.md"), join(root, "chapters", "alias.md"));
    assert.throws(() => evidence.fingerprintSourceCandidate({id: "book-x", paths: ["chapters/alias.md"], root}), /regular|symlink|canonical/i);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("live snapshots bind catalog, previews, hydrated notes, and reader-visible assets", () => {
  assert.equal(typeof evidence.buildLiveSnapshot, "function");
  const input = {
    assetBodies: new Map([["cover.jpg", Buffer.from("cover")]]),
    catalogRow: {authors: ["Author"], coverImage: "assets/cover.jpg", id: "book-x", title: "Book X"},
    id: "book-x",
    noteBodies: new Map([
      ["concepts/A", {markdown: "# A\n", path: "concepts/A", title: "A"}],
    ]),
    previews: [{path: "concepts/A", snippet: "A", title: "A"}],
  };
  const first = evidence.buildLiveSnapshot(input);
  const second = evidence.buildLiveSnapshot(input);
  assert.deepEqual(first, second);
  assert.equal(first.note_count, 1);
  assert.equal(first.asset_count, 1);
  assert.match(first.live_snapshot_sha256, /^[a-f0-9]{64}$/u);
  assert.throws(() => evidence.buildLiveSnapshot({...input, noteBodies: new Map()}), /missing hydrated note/i);
});

test("captures the complete reader-visible API surface with an injected fetcher", async () => {
  assert.equal(typeof evidence.captureLiveSnapshot, "function");
  const calls = [];
  const responses = new Map([
    ["/api/books/book-x/previews", [{path: "concepts/A", snippet: "A", title: "A"}]],
    ["/api/books/book-x/note/concepts%2FA", {
      markdown: "# A\n\n![Figure](assets/figure.png)\n",
      path: "concepts/A",
      title: "A",
    }],
    ["/api/books/book-x/assets/cover.jpg", Buffer.from("cover")],
    ["/api/books/book-x/assets/figure.png", Buffer.from("figure")],
  ]);
  const fetchImpl = async (url) => {
    const path = new URL(url).pathname;
    calls.push(path);
    const body = responses.get(path);
    if (body === undefined) return new Response("missing", {status: 404});
    return body instanceof Uint8Array
      ? new Response(body, {status: 200})
      : Response.json(body);
  };
  const snapshot = await evidence.captureLiveSnapshot({
    baseUrl: "https://worker.example",
    catalogRow: {coverImage: "assets/cover.jpg", id: "book-x", title: "Book X"},
    fetchImpl,
    id: "book-x",
  });
  assert.equal(snapshot.asset_count, 2);
  assert.equal(snapshot.note_count, 1);
  assert.deepEqual(calls.sort(), [...responses.keys()].sort());
});

test("captures an advertised but missing live asset as exact HTTP absence", async () => {
  assert.equal(typeof evidence.captureLiveSnapshot, "function");
  const fetchImpl = async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/previews")) return Response.json([]);
    if (path.endsWith("/assets/missing.jpg")) return new Response("missing", {status: 404});
    return new Response("unexpected", {status: 500});
  };
  const snapshot = await evidence.captureLiveSnapshot({
    baseUrl: "https://worker.example",
    catalogRow: {coverImage: "assets/missing.jpg", id: "book-x", title: "Book X"},
    fetchImpl,
    id: "book-x",
  });
  assert.deepEqual(snapshot.assets, [{bytes: 0, path: "missing.jpg", sha256: null, status: 404}]);
});

test("retries transient live reads and reports the exact failing boundary", async () => {
  assert.equal(typeof evidence.captureLiveSnapshot, "function");
  let previewAttempts = 0;
  const fetchImpl = async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/previews")) {
      previewAttempts += 1;
      if (previewAttempts === 1) throw new Error("socket reset");
      return Response.json([]);
    }
    return new Response("unexpected", {status: 500});
  };
  const snapshot = await evidence.captureLiveSnapshot({
    baseUrl: "https://worker.example",
    catalogRow: {id: "book-x", title: "Book X"},
    fetchImpl,
    id: "book-x",
  });
  assert.equal(snapshot.note_count, 0);
  assert.equal(previewAttempts, 2);

  await assert.rejects(() => evidence.captureLiveSnapshot({
    baseUrl: "https://worker.example",
    catalogRow: {id: "book-x", title: "Book X"},
    fetchImpl: async () => { throw new Error("offline"); },
    id: "book-x",
  }), /book-x previews.*offline/iu);
});

test("bounds concurrent hydrated-note reads", async () => {
  assert.equal(typeof evidence.captureLiveSnapshot, "function");
  const previews = Array.from({length: 20}, (_, index) => ({
    path: `concepts/N${index}`,
    snippet: `N${index}`,
    title: `N${index}`,
  }));
  let active = 0;
  let maximum = 0;
  const fetchImpl = async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/previews")) return Response.json(previews);
    active += 1;
    maximum = Math.max(maximum, active);
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1));
    active -= 1;
    const notePath = decodeURIComponent(path.split("/note/")[1]);
    return Response.json({markdown: `# ${notePath}\n`, path: notePath, title: notePath});
  };
  const snapshot = await evidence.captureLiveSnapshot({
    baseUrl: "https://worker.example",
    catalogRow: {id: "book-x", title: "Book X"},
    fetchImpl,
    id: "book-x",
  });
  assert.equal(snapshot.note_count, 20);
  assert.ok(maximum <= 8, `maximum concurrency was ${maximum}`);
});

test("builds path-free evidence rows for every physically unresolved id", () => {
  assert.equal(typeof evidence.buildMigrationEvidenceReport, "function");
  const inventory = {
    entries: [
      {class: "workspace-incomplete", id: "book-b"},
      {class: "already-staged", id: "ready"},
      {class: "workspace-incomplete", id: "book-a"},
    ],
    inventory_sha256: "a".repeat(64),
  };
  const report = evidence.buildMigrationEvidenceReport({
    inventory,
    liveSnapshots: new Map([
      ["book-a", {live_snapshot_sha256: "b".repeat(64)}],
      ["book-b", {live_snapshot_sha256: "c".repeat(64)}],
    ]),
    sourceCandidates: new Map([["book-a", {candidate_evidence_sha256: "d".repeat(64)}]]),
    successorIssueId: "I351",
  });
  assert.deepEqual(report.entries.map(({id}) => id), ["book-a", "book-b"]);
  assert.equal(report.entries[0].source_candidate_evidence_sha256, "d".repeat(64));
  assert.equal(report.entries[1].source_candidate_evidence_sha256, null);
  assert.deepEqual(report.entries[0].live_snapshot, {live_snapshot_sha256: "b".repeat(64)});
  assert.match(report.evidence_report_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(JSON.stringify(report).includes("/Users/"), false);
});
