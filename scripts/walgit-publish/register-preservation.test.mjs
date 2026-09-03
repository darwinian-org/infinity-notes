import assert from "node:assert/strict";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import test from "node:test";

import {registerPreservation} from "./register-preservation.mjs";
import {buildLiveSnapshot} from "./migration-evidence.mjs";
import {listBookOpsEvents} from "./bookops-events.mjs";

const git = (args, cwd) => {
  const r = spawnSync("git", args, {cwd, encoding: "utf8"});
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

function contentFor(id) {
  return {
    id,
    catalogRow: {authors: [], description: "d", id, title: id},
    previews: [{path: "About"}, {path: "Welcome"}],
    noteBodies: new Map([
      ["About", {markdown: `# About ${id}\n`, path: "About"}],
      ["Welcome", {markdown: `# Welcome ${id}\n`, path: "Welcome"}],
    ]),
    assetBodies: new Map(),
  };
}

function harness(ids) {
  const root = mkdtempSync(join(tmpdir(), "register-pres-"));
  const preserved = join(root, "preserved");
  mkdirSync(preserved, {recursive: true});
  for (const id of ids) git(["init", "--bare", "--initial-branch=main", join(preserved, `${id}.git`)]);
  const recordedById = new Map(ids.map((id) => [id, buildLiveSnapshot(contentFor(id))]));
  const catalogById = new Map(ids.map((id) => [id, {authors: [], description: "d", id, title: id}]));
  const captureImpl = async ({id}) => contentFor(id);
  return {
    root,
    bookopsRoot: join(root, "bookops"),
    walgitBaseUrl: pathToFileURL(preserved).href,
    preserved,
    recordedById,
    catalogById,
    captureImpl,
    base: {
      ids, recordedById, catalogById, worker: "https://w.test",
      captureImpl, ensureRepo: async () => ({status: "existing"}), tokenSource: () => "token", concurrency: 2,
      now: () => new Date("2026-09-03T00:00:00Z"),
    },
  };
}

test("reconcile dry-run reports each book and writes nothing", async () => {
  const h = harness(["book-a", "book-b"]);
  let pushes = 0;
  const out = await registerPreservation({...h.base, apply: false, pushTree: async () => { pushes += 1; return {}; }});
  try {
    assert.equal(out.mode, "reconcile");
    assert.equal(out.count, 2);
    assert.equal(out.reconciled, 2);
    assert.equal(out.drifted, 0);
    assert.equal(pushes, 0);
    assert.equal(out.results.every((r) => r.status === "reconciled"), true);
  } finally {
    rmSync(h.root, {recursive: true, force: true});
  }
});

test("apply pushes each preservation repo, records an event, and is idempotent", async () => {
  const h = harness(["book-a", "book-b"]);
  try {
    const first = await registerPreservation({...h.base, apply: true, walgitBaseUrl: h.walgitBaseUrl, bookopsRoot: h.bookopsRoot});
    assert.equal(first.mode, "apply");
    assert.equal(first.results.every((r) => r.status === "pushed"), true);
    // The pushed repo carries PRESERVATION.json and the notes
    const work = mkdtempSync(join(tmpdir(), "clone-"));
    git(["clone", join(h.preserved, "book-a.git"), work]);
    assert.equal(git(["log", "-1", "--format=%s"], work).startsWith("Preserve published bytes "), true);
    const files = git(["ls-files"], work).split("\n").sort();
    assert.deepEqual(files, ["PRESERVATION.json", "meta.json", "notes/About.md", "notes/Welcome.md"]);
    rmSync(work, {recursive: true, force: true});
    // Event present
    const events = listBookOpsEvents(h.bookopsRoot, "book-a");
    assert.equal(events.some((e) => e.payload_type === "walgit-preservation-registered"), true);

    const second = await registerPreservation({...h.base, apply: true, walgitBaseUrl: h.walgitBaseUrl, bookopsRoot: h.bookopsRoot});
    assert.equal(second.results.every((r) => r.status === "existing"), true);
    assert.equal(listBookOpsEvents(h.bookopsRoot, "book-a").filter((e) => e.payload_type === "walgit-preservation-registered").length, 1);
  } finally {
    rmSync(h.root, {recursive: true, force: true});
  }
});

test("apply refuses a book that already has a books/ packet", async () => {
  const h = harness(["book-a"]);
  try {
    await assert.rejects(
      () => registerPreservation({...h.base, apply: true, walgitBaseUrl: h.walgitBaseUrl, bookopsRoot: h.bookopsRoot, alreadyStaged: new Set(["book-a"])}),
      /already.*managed|already.*packet|already-staged/i,
    );
  } finally {
    rmSync(h.root, {recursive: true, force: true});
  }
});

test("a per-book failure is isolated: the batch completes and reports the failure", async () => {
  const h = harness(["book-a", "book-b"]);
  const captureImpl = async ({id}) => {
    if (id === "book-b") throw new Error("The operation was aborted due to timeout");
    return contentFor(id);
  };
  try {
    const out = await registerPreservation({...h.base, captureImpl, apply: false});
    assert.equal(out.count, 2);
    assert.equal(out.reconciled, 1);
    assert.equal(out.failed, 1);
    const bad = out.results.find((r) => r.id === "book-b");
    assert.equal(bad.status, "failed");
    assert.match(bad.error, /timeout/i);
    assert.equal(out.results.find((r) => r.id === "book-a").status, "reconciled");
  } finally {
    rmSync(h.root, {recursive: true, force: true});
  }
});
