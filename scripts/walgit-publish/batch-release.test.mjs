// ABOUTME: Tests the I369 batch driver: dossier composition from the reconcile journal, release ids, the skip rule for books already on a real chain, and the stop-on-first-failure contract.
// ABOUTME: Drives runBatch with injected release, audit, and reconstruction doubles so no network or storage is touched.
import assert from "node:assert/strict";
import test from "node:test";

import {composeDossier, releaseIdFor, runBatch} from "./batch-release.mjs";

const SHA = "c".repeat(40);
const PACKET = "1".repeat(64);

test("releaseIdFor binds the issue, slug, and the first eight hex of the Walgit commit", () => {
  assert.equal(releaseIdFor({slug: "why-we-sleep", walgitSha: "5dd3091d3453c2ea99fd6b46a0fc99c899467926"}), "i369-why-we-sleep-5dd3091d-r1");
  assert.equal(releaseIdFor({slug: "why-we-sleep", walgitSha: "5dd3091d3453c2ea99fd6b46a0fc99c899467926", revision: 2}), "i369-why-we-sleep-5dd3091d-r2");
});

test("composeDossier prefers the reconcile journal's after-identity and records the grandfather basis", () => {
  const fromJournal = composeDossier({
    entry: {id: "a", walgit_sha: "a".repeat(40), packet_sha256: "0".repeat(64)},
    journal: {slug: "a", walgit_sha_after: SHA, packet_sha256_after: PACKET, changes: [{path: "meta.json", action: "replace", from: "live", reason: "D-A"}], winner: null},
  });
  assert.deepEqual(fromJournal.dossier, {milestone: "release-eligible", packet_sha256: PACKET, release_source: {kind: "walgit", sha: SHA, slug: "a"}});
  assert.equal(fromJournal.basis.rule, "I369 grandfather: reconciled packet");
  assert.equal(fromJournal.basis.changes, 1);
  const fromInventory = composeDossier({entry: {id: "b", walgit_sha: SHA, packet_sha256: PACKET}, journal: undefined});
  assert.deepEqual(fromInventory.dossier.release_source, {kind: "walgit", sha: SHA, slug: "b"});
  assert.equal(fromInventory.basis.rule, "I369 grandfather: packet already reproducible");
});

const book = (id, live = {served_from: "base", release_id: null}) => ({entry: {id, walgit_sha: SHA, packet_sha256: PACKET}, live});

const driver = (overrides = {}) => {
  const calls = [];
  return {
    calls,
    release: async ({releaseId}) => { calls.push(`release:${releaseId}`); return {status: "live-verified", closureSha256: "d".repeat(64)}; },
    audit: async (slug) => { calls.push(`audit:${slug}`); return {verdict: "reproducible"}; },
    reconstruct: async (releaseId) => { calls.push(`reconstruct:${releaseId}`); return {disposition: "pre-chain"}; },
    now: () => "2026-09-05T07:00:00.000Z",
    ...overrides,
  };
};

test("runBatch releases each book in order, audits it, and journals live-verified", async () => {
  const d = driver();
  const journal = {entries: []};
  const outcome = await runBatch({books: [book("a"), book("b")], journals: {}, batchJournal: journal, ...d});
  assert.equal(outcome.status, "completed");
  assert.deepEqual(d.calls, ["release:i369-a-cccccccc-r1", "audit:a", "release:i369-b-cccccccc-r1", "audit:b"]);
  assert.deepEqual(journal.entries.map((row) => [row.slug, row.release_id, row.status, row.parity]), [["a", "i369-a-cccccccc-r1", "live-verified", "reproducible"], ["b", "i369-b-cccccccc-r1", "live-verified", "reproducible"]]);
});

test("runBatch skips a book whose current layer already reconstructs as a real chain from the same commit", async () => {
  const d = driver();
  d.reconstruct = async (releaseId) => { d.calls.push(`reconstruct:${releaseId}`); return {disposition: "live-verified"}; };
  d.releasedSource = async (releaseId) => { d.calls.push(`source:${releaseId}`); return {sha: SHA}; };
  const journal = {entries: []};
  const outcome = await runBatch({books: [book("a", {served_from: "layer", release_id: "i352-a-cccccccc-r1"})], journals: {}, batchJournal: journal, ...d});
  assert.equal(outcome.status, "completed");
  assert.deepEqual(d.calls, ["reconstruct:i352-a-cccccccc-r1", "source:i352-a-cccccccc-r1"]);
  assert.deepEqual(journal.entries.map((row) => row.status), ["skipped-already-on-rail"]);
});

test("runBatch releases a book whose current layer is a real chain from an older commit", async () => {
  const d = driver();
  d.reconstruct = async (releaseId) => { d.calls.push(`reconstruct:${releaseId}`); return {disposition: "live-verified"}; };
  d.releasedSource = async () => ({sha: "b".repeat(40)});
  const journal = {entries: []};
  const outcome = await runBatch({books: [book("a", {served_from: "layer", release_id: "i369-a-bbbbbbbb-r1"})], journals: {}, batchJournal: journal, ...d});
  assert.equal(outcome.status, "completed");
  assert.deepEqual(d.calls, ["reconstruct:i369-a-bbbbbbbb-r1", "release:i369-a-cccccccc-r1", "audit:a"]);
  assert.deepEqual(journal.entries.map((row) => [row.status, row.release_id]), [["live-verified", "i369-a-cccccccc-r1"]]);
});

test("runBatch stops on the first release that does not close live-verified and on the first failed parity", async () => {
  const bad = driver({release: async ({releaseId}) => ({status: releaseId.startsWith("i369-b-") ? "incident" : "live-verified", phase: "apply", error: "boom"})});
  const journal = {entries: []};
  const outcome = await runBatch({books: [book("a"), book("b"), book("c")], journals: {}, batchJournal: journal, ...bad});
  assert.equal(outcome.status, "stopped");
  assert.equal(outcome.stoppedAt, "b");
  assert.deepEqual(journal.entries.map((row) => [row.slug, row.status]), [["a", "live-verified"], ["b", "incident"]]);

  const drift = driver({audit: async (slug) => ({verdict: slug === "a" ? "source_drift" : "reproducible"})});
  const journal2 = {entries: []};
  const outcome2 = await runBatch({books: [book("a"), book("b")], journals: {}, batchJournal: journal2, ...drift});
  assert.equal(outcome2.status, "stopped");
  assert.deepEqual(journal2.entries.map((row) => [row.slug, row.status, row.parity]), [["a", "parity-failed", "source_drift"]]);
});

test("runBatch resumes past books the batch journal already shows live-verified", async () => {
  const d = driver();
  const journal = {entries: [{slug: "a", release_id: "i369-a-cccccccc-r1", status: "live-verified", parity: "reproducible"}]};
  await runBatch({books: [book("a"), book("b")], journals: {}, batchJournal: journal, ...d});
  assert.deepEqual(d.calls, ["release:i369-b-cccccccc-r1", "audit:b"]);
});

import {composeDossier as composeDossier2, preservedIdentity, registeredPreservation} from "./batch-release.mjs";
import {mkdirSync as mkdirSync2, mkdtempSync as mkdtempSync2, rmSync as rmSync2, writeFileSync as writeFileSync2} from "node:fs";
import {tmpdir as tmpdir2} from "node:os";
import {join as join2} from "node:path";

test("registeredPreservation reads the registration event's commit and record digest for a slug", () => {
  const root = mkdtempSync2(join2(tmpdir2(), "bookops-"));
  try {
    const dir = join2(root, "events", "presentations", "book-p");
    mkdirSync2(dir, {recursive: true});
    writeFileSync2(join2(dir, "aaaa--bbbb.json"), JSON.stringify({payload_type: "walgit-preservation-registered", payload: {kind: "walgit/preservation-registered", id: "book-p", walgit_sha: "1".repeat(40), preservation_record_sha256: "2".repeat(64)}}));
    writeFileSync2(join2(dir, "cccc--dddd.json"), JSON.stringify({payload_type: "baseline-adopted", payload: {kind: "baseline-adopted", id: "book-p"}}));
    assert.deepEqual(registeredPreservation(root, "book-p"), {walgit_sha: "1".repeat(40), preservation_record_sha256: "2".repeat(64)});
    assert.equal(registeredPreservation(root, "book-none"), null);
  } finally {
    rmSync2(root, {recursive: true, force: true});
  }
});

test("preservedIdentity fetches the registered commit, requires the record digest to match, and reports the tree digest", async () => {
  const fetches = [];
  const fetchPreserved = async ({slug, sha}) => { fetches.push(`${slug}@${sha}`); return {checkout: "/tmp/x", treeSha256: "3".repeat(64), recordSha256: "2".repeat(64), cleanup: () => {}}; };
  const identity = await preservedIdentity({slug: "book-p", registered: {walgit_sha: "1".repeat(40), preservation_record_sha256: "2".repeat(64)}, fetchPreserved});
  assert.deepEqual(identity, {id: "book-p", walgit_sha: "1".repeat(40), packet_sha256: "3".repeat(64), record_sha256: "2".repeat(64)});
  assert.deepEqual(fetches, ["book-p@" + "1".repeat(40)]);
  await assert.rejects(preservedIdentity({slug: "book-p", registered: {walgit_sha: "1".repeat(40), preservation_record_sha256: "9".repeat(64)}, fetchPreserved}), /record digest/);
});

test("composeDossier for a preserved book carries the preservation kind and the registered-tree basis", () => {
  const out = composeDossier2({entry: {id: "book-p", walgit_sha: "1".repeat(40), packet_sha256: "3".repeat(64), record_sha256: "2".repeat(64)}, journal: undefined, kind: "walgit-preservation"});
  assert.deepEqual(out.dossier, {milestone: "release-eligible", packet_sha256: "3".repeat(64), release_source: {kind: "walgit-preservation", sha: "1".repeat(40), slug: "book-p"}});
  assert.equal(out.basis.rule, "I369 preservation release: registered tree");
  assert.equal(out.basis.record_sha256, "2".repeat(64));
});

test("runBatch treats a runner already-closed as success so a rerun after a crash cannot stop on a finished book", async () => {
  const d = driver({release: async () => ({status: "already-closed", closureSha256: "d".repeat(64)})});
  const journal = {entries: []};
  const outcome = await runBatch({books: [book("a")], journals: {}, batchJournal: journal, ...d});
  assert.equal(outcome.status, "completed");
  assert.deepEqual(journal.entries.map((row) => [row.slug, row.status, row.parity, row.already_closed]), [["a", "live-verified", "reproducible", true]]);
});
