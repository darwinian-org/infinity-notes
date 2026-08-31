import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {readReleaseJournal, releaseInputSha256, runReleaseAdapter} from "./release-adapter.mjs";

const identity = (overrides = {}) => ({
  frontendCommit: "a".repeat(40),
  packetSha256: "b".repeat(64),
  releaseId: "i347-politics-replacement",
  releaseType: "replacement",
  sha: "c".repeat(40),
  slug: "politics-as-a-vocation",
  ...overrides,
});
const approval = (value = identity()) => ({approved: true, inputSha256: releaseInputSha256(value)});

function fixture() {
  return mkdtempSync(join(tmpdir(), "walgit-release-adapter-"));
}

function effects(calls, overrides = {}) {
  const effect = (name, value = {}) => async () => { calls.push(name); return value; };
  return {
    appendClosure: effect("append-closure", {eventId: "e".repeat(64)}),
    deployPages: effect("deploy-pages", {deploymentId: "pages-1"}),
    liveVerify: effect("live-verify", {liveEvidenceSha256: "f".repeat(64)}),
    lock: effect("lock", {lockIdentity: "lock-1", planSha256: "d".repeat(64)}),
    preflight: effect("preflight", {status: "eligible"}),
    targetVerify: effect("target-verify", {inventorySha256: "1".repeat(64)}),
    activate: effect("activate", {pointerSha256: "2".repeat(64)}),
    async upload({onChunk, uploadedKeys}) {
      calls.push(`upload:${uploadedKeys.join(",")}`);
      for (const key of ["a", "b"].filter((key) => !uploadedKeys.includes(key))) await onChunk(key);
      return {uploadedKeys: ["a", "b"]};
    },
    ...overrides,
  };
}

test("preflight stops before lock at exact production approval", async () => {
  const runtimeRoot = fixture();
  const calls = [];
  try {
    const result = await runReleaseAdapter({identity: identity(), runtimeRoot}, effects(calls));
    assert.equal(result.status, "awaiting-production-approval");
    assert.deepEqual(calls, ["preflight"]);
    assert.equal(readReleaseJournal({runtimeRoot, releaseId: identity().releaseId}).state, "awaiting-production-approval");
  } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
});

test("approved release runs every state and exact rerun is already live", async () => {
  const runtimeRoot = fixture();
  const calls = [];
  try {
    const first = await runReleaseAdapter({approval: approval(), identity: identity(), runtimeRoot}, effects(calls));
    assert.equal(first.status, "live-verified");
    assert.deepEqual(calls, [
      "preflight", "lock", "upload:", "target-verify", "activate",
      "deploy-pages", "live-verify", "append-closure",
    ]);
    const secondCalls = [];
    const second = await runReleaseAdapter({approval: approval(), identity: identity(), runtimeRoot}, effects(secondCalls));
    assert.equal(second.status, "already-live-verified");
    assert.deepEqual(secondCalls, []);
  } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
});

test("a crash after every persisted state resumes from that exact state", async () => {
  const states = [
    "preflighted", "awaiting-production-approval", "locked", "uploaded",
    "target-verified", "activated", "awaiting-pages", "awaiting-live-verification", "live-verified",
  ];
  for (const crashState of states) {
    const runtimeRoot = fixture();
    let crashed = false;
    try {
      await assert.rejects(
        runReleaseAdapter({
          approval: approval(),
          identity: identity(),
          onTransition(state) {
            if (!crashed && state === crashState) { crashed = true; throw new Error(`crash:${state}`); }
          },
          runtimeRoot,
        }, effects([])),
        new RegExp(`crash:${crashState}`),
      );
      assert.equal(readReleaseJournal({runtimeRoot, releaseId: identity().releaseId}).state, crashState);
      const resumed = await runReleaseAdapter({
        approval: approval(), identity: identity(), runtimeRoot,
      }, effects([]));
      assert.ok(["live-verified", "already-live-verified"].includes(resumed.status));
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  }
});

test("upload progress survives a crash without duplicating completed keys", async () => {
  const runtimeRoot = fixture();
  let first = true;
  const seen = [];
  try {
    const fx = effects([], {
      async upload({onChunk, uploadedKeys}) {
        seen.push([...uploadedKeys]);
        if (!uploadedKeys.includes("a")) await onChunk("a");
        if (first) { first = false; throw new Error("upload crash"); }
        if (!uploadedKeys.includes("b")) await onChunk("b");
        return {uploadedKeys: ["a", "b"]};
      },
    });
    await assert.rejects(runReleaseAdapter({
      approval: approval(), identity: identity(), runtimeRoot,
    }, fx), /upload crash/);
    assert.deepEqual(readReleaseJournal({runtimeRoot, releaseId: identity().releaseId}).evidence.uploadedKeys, ["a"]);
    await runReleaseAdapter({
      approval: approval(), identity: identity(), runtimeRoot,
    }, fx);
    assert.deepEqual(seen, [[], ["a"]]);
  } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
});

test("identity drift and another held lock fail without inventing a release", async () => {
  const runtimeRoot = fixture();
  try {
    await runReleaseAdapter({identity: identity(), runtimeRoot}, effects([]));
    await assert.rejects(
      runReleaseAdapter({identity: identity({sha: "9".repeat(40)}), runtimeRoot}, effects([])),
      /identity drift/i,
    );
  } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }

  const anotherRoot = fixture();
  try {
    const result = await runReleaseAdapter({
      approval: approval(), identity: identity(), runtimeRoot: anotherRoot,
    }, effects([], {lock: async () => { const error = new Error("another release holds lock"); error.code = "LOCK_HELD"; throw error; }}));
    assert.equal(result.status, "blocked");
    assert.match(result.reason, /another release/i);
  } finally { rmSync(anotherRoot, {recursive: true, force: true}); }
});

test("Pages and live failures retain the lock as a release incident", async () => {
  for (const [effectName, message] of [["deployPages", "pages failed"], ["liveVerify", "live failed"]]) {
    const runtimeRoot = fixture();
    try {
      const result = await runReleaseAdapter({
        approval: approval(), identity: identity(), runtimeRoot,
      }, effects([], {[effectName]: async () => { throw new Error(message); }}));
      assert.equal(result.status, "release-incident");
      assert.equal(result.lockRetained, true);
      assert.match(result.reason, new RegExp(message));
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  }
});

test("final BookOps append failure resumes without repeating live verification", async () => {
  const runtimeRoot = fixture();
  let fail = true;
  const calls = [];
  const fx = effects(calls, {
    async appendClosure() {
      calls.push("append-closure");
      if (fail) { fail = false; throw new Error("append failed"); }
      return {eventId: "e".repeat(64)};
    },
  });
  try {
    await assert.rejects(runReleaseAdapter({
      approval: approval(), identity: identity(), runtimeRoot,
    }, fx), /append failed/);
    assert.equal(readReleaseJournal({runtimeRoot, releaseId: identity().releaseId}).state, "live-verified");
    const before = calls.filter((call) => call === "live-verify").length;
    const resumed = await runReleaseAdapter({
      approval: approval(), identity: identity(), runtimeRoot,
    }, fx);
    assert.equal(resumed.status, "live-verified");
    assert.equal(calls.filter((call) => call === "live-verify").length, before);
  } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
});
