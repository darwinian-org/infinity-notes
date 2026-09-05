// ABOUTME: Drives the release runner against the real Worker app: uninterrupted runs, crash at every boundary with resume, incidents, rollbacks, and the verbs (I352 T7).
// ABOUTME: Nothing at the protocol boundary is mocked; only Pages and live verification are injected seams (T9/T10 wire the real ones).
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { describeError } from "../src/runner.ts";
import app from "../../worker/src/index.ts";
import { FakeR2Bucket } from "../../worker/src/test/fakes.ts";
import { listActiveWalgitBlockers } from "../../../scripts/walgit-publish/bookops-events.mjs";
import { packetInventory } from "../../../scripts/walgit-publish/packet-inventory.mjs";
import { reconstructClosure } from "../src/client.ts";
import { CrashInjected, abortRelease, rollbackRelease, runRelease, type Phase } from "../src/runner.ts";
import { WorkerRemote } from "../src/worker-remote.ts";
import { SHA, SLUG, makePacket, makePreservedTree, sha256 } from "./helpers/packet.ts";

const env = {
  R2_PREFIX: "books",
  ACTIVE_RELEASE_POINTER_KEY: "infinity-notes/active-release.json",
  RELEASES_ROOT: "infinity-notes/releases",
  RELEASE_PUBLISH_TOKEN: "pilot-token",
};
const RELEASE_ID = "i999-bayes-cccccccc-r1";
const FRONTEND = "a".repeat(40);
const VALIDATOR = "b".repeat(40);
const LOCK_KEY = `${env.RELEASES_ROOT}/_private/active-release.lock.json`;
const recordKey = (kind: string) => `${env.RELEASES_ROOT}/_private/releases/${RELEASE_ID}/${kind}.json`;

const harness = () => {
  const bucket = new FakeR2Bucket();
  bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: "books", layers: []}));
  bucket.put("books/_catalog.json", JSON.stringify({books: []}));
  const dir = mkdtempSync(join(tmpdir(), "runner-"));
  const tokenFile = join(dir, "token");
  writeFileSync(tokenFile, "pilot-token\n");
  chmodSync(tokenFile, 0o600);
  // The injected outage hits the first inventory read after an upload was
  // seen: a failure between first upload and activation.
  const faults = {failInventoryAfterUpload: false, sawUpload: false};
  const fetchImpl = (url: string, init?: RequestInit) => {
    if (url.includes("/api/releases/upload/")) faults.sawUpload = true;
    if (faults.failInventoryAfterUpload && faults.sawUpload && url.includes("/api/releases/inventory")) {
      faults.failInventoryAfterUpload = false;
      return Promise.resolve(new Response(JSON.stringify({error: {message: "injected inventory outage"}}), {status: 503}));
    }
    return app.request(url, init, {NOTES_BUCKET: bucket as unknown as R2Bucket, ...env});
  };
  const remote = new WorkerRemote({baseUrl: "https://worker.test", releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, tokenFile, fetchImpl});
  const packet = makePacket();
  const dossier = {milestone: "release-eligible", packet_sha256: packetInventory(packet).packetSha256, release_source: {kind: "walgit" as const, sha: SHA, slug: SLUG}};
  const runtimeRoot = join(dir, "bookops");
  const log: string[] = [];
  const input = (overrides: Partial<Parameters<typeof runRelease>[0]> = {}) => ({
    dossier,
    releaseId: RELEASE_ID,
    frontendCommit: FRONTEND,
    validatorCommit: VALIDATOR,
    deploymentUrl: "https://pages.example.com",
    remote,
    releasesRoot: env.RELEASES_ROOT,
    pointerKey: env.ACTIVE_RELEASE_POINTER_KEY,
    custody: {baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: async ({destination}: {destination: string}) => { const {cpSync} = await import("node:fs"); cpSync(packet, destination, {recursive: true}); return {}; }},
    verifyPages: async ({frontendCommit}: {deploymentUrl: string; frontendCommit: string}) => ({frontendCommitSha256: sha256(frontendCommit)}),
    verifyLive: async ({slug}: {slug: string; releaseId: string}) => ({liveMatrixSha256: "d".repeat(64), chatProbeBookId: slug, chatResponseSha256: "e".repeat(64)}),
    bookops: {runtimeRoot},
    resumeCommand: `release-runner resume --release ${RELEASE_ID} --dossier dossier.json`,
    now: () => "2026-09-03T00:00:00.000Z",
    log: (line: string) => { log.push(line); },
    ...overrides,
  });
  const records = () => ["plan", "target-verification", "activation", "pages-verification", "live-verification", "rollback-verification", "closure"].filter((k) => bucket.objects.has(recordKey(`release/${k}`)));
  const lock = () => JSON.parse(bucket.objects.get(LOCK_KEY) ?? "null");
  const pointer = () => JSON.parse(bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)!);
  return {bucket, remote, packet, dossier, input, records, lock, pointer, faults, runtimeRoot, log};
};

const PHASES: Phase[] = ["plan", "begin", "apply", "target-verify", "activate", "pages-verify", "live-verify", "close"];

describe("runRelease against the real Worker", () => {
  it("releases a preserved tree end to end as a preservation release", async () => {
    const h = harness();
    const tree = makePreservedTree();
    const dossier = {milestone: "release-eligible", packet_sha256: tree.treeSha256, release_source: {kind: "walgit-preservation" as const, sha: SHA, slug: SLUG}};
    const outcome = await runRelease(h.input({
      dossier,
      releaseId: "i369-preserved-cccccccc-r1",
      custody: {baseUrl: "https://walgit.test/preserved", tokenSource: () => "t", fetchPacket: async ({destination}: {destination: string}) => { const {cpSync} = await import("node:fs"); cpSync(tree.root, destination, {recursive: true}); return {}; }},
      resumeCommand: "release-runner resume --release i369-preserved-cccccccc-r1 --dossier dossier.json",
    }));
    expect(outcome.status).toBe("live-verified");
    const plan = JSON.parse(h.bucket.objects.get(`${env.RELEASES_ROOT}/_private/releases/i369-preserved-cccccccc-r1/release/plan.json`)!);
    expect(plan.source_provenance).toEqual({kind: "walgit-preservation", slug: SLUG, sha: SHA, record_sha256: tree.record.record_sha256});
    expect(Object.keys(plan.evidence_sha256s)).toEqual(["preservation_record"]);
    expect(h.pointer().layers.at(-1).release_id).toBe("i369-preserved-cccccccc-r1");
  });

  it("carries the live book index forward and adds this release's routing at activation", async () => {
    const h = harness();
    h.bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: "books", layers: [], book_index: {"other-book": "books"}}));
    const outcome = await runRelease(h.input());
    expect(outcome.status).toBe("live-verified");
    expect(h.pointer().book_index).toEqual({"other-book": "books", [SLUG]: `infinity-notes/releases/${RELEASE_ID}/books`});
  });

  it("runs the whole chain to live-verified, releases the lock, deletes the checkout, and a rerun is a no-op", async () => {
    const h = harness();
    const outcome = await runRelease(h.input());
    expect(outcome.status).toBe("live-verified");
    expect(h.records()).toEqual(["plan", "target-verification", "activation", "pages-verification", "live-verification", "closure"]);
    expect(h.lock()).toMatchObject({state: "released", release_id: RELEASE_ID, closure: {disposition: "live-verified"}});
    expect(h.pointer().layers.at(-1)).toMatchObject({release_id: RELEASE_ID, prefix: `infinity-notes/releases/${RELEASE_ID}/books`});
    expect(existsSync(outcome.checkout!)).toBe(false);
    const before = h.bucket.objects.size;
    const again = await runRelease(h.input());
    expect(again.status).toBe("already-closed");
    expect(h.bucket.objects.size).toBe(before);
  });

  for (const phase of PHASES) {
    it(`survives a crash after ${phase}: resume completes to the same terminal state`, async () => {
      const h = harness();
      await expect(runRelease(h.input({crashAfter: phase}))).rejects.toBeInstanceOf(CrashInjected);
      if (phase === "plan") expect(h.records()).toEqual([]);
      const resumed = await runRelease(h.input());
      expect(resumed.status).toBe(phase === "close" ? "already-closed" : "live-verified");
      expect(h.records()).toEqual(["plan", "target-verification", "activation", "pages-verification", "live-verification", "closure"]);
      expect(h.lock()).toMatchObject({state: "released", closure: {disposition: "live-verified"}});
      expect(h.pointer().layers).toHaveLength(1);
      expect((await reconstructClosure(h.remote, env.RELEASES_ROOT, RELEASE_ID)).disposition).toBe("live-verified");
    });
  }

  it("resumes a partially applied release by uploading only what is missing", async () => {
    const h = harness();
    await expect(runRelease(h.input({crashAfter: "apply-partial"}))).rejects.toBeInstanceOf(CrashInjected);
    const present = await h.remote.inventory(`infinity-notes/releases/${RELEASE_ID}/books`);
    expect(present).toHaveLength(1);
    const resumed = await runRelease(h.input());
    expect(resumed.status).toBe("live-verified");
    expect(h.log.some((line) => /uploaded \d+ missing/.test(line))).toBe(true);
  });

  it("turns a failure between first upload and activation into an explicit incident, then resumes", async () => {
    const h = harness();
    h.faults.failInventoryAfterUpload = true;
    const outcome = await runRelease(h.input());
    expect(outcome.status).toBe("incident");
    expect(h.lock()).toMatchObject({state: "held", release_id: RELEASE_ID});
    expect(h.records()).toEqual(["plan"]);
    const blockers = listActiveWalgitBlockers(h.runtimeRoot, SLUG);
    expect(blockers).toHaveLength(1);
    expect(blockers[0]!.resource_id).toBe(`release:${RELEASE_ID}`);
    expect(h.log.some((line) => line.includes(h.input().resumeCommand))).toBe(true);
    const resumed = await runRelease(h.input());
    expect(resumed.status).toBe("live-verified");
  });

  it("rolls back after activation when Pages verification fails: pointer restored, objects retained, lock released", async () => {
    const h = harness();
    const outcome = await runRelease(h.input({verifyPages: async () => { throw new Error("marker missing"); }}));
    expect(outcome).toMatchObject({status: "rollback-verified", topology: "post-activation"});
    expect(h.pointer().layers).toEqual([]);
    expect((await h.remote.inventory(`infinity-notes/releases/${RELEASE_ID}/books`)).length).toBeGreaterThan(0);
    expect(h.lock()).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
    expect(h.records()).toEqual(["plan", "target-verification", "activation", "rollback-verification", "closure"]);
  });

  it("refuses to resume when the packet drifted or the plan no longer matches the record", async () => {
    const h = harness();
    await expect(runRelease(h.input({crashAfter: "begin"}))).rejects.toBeInstanceOf(CrashInjected);
    await expect(runRelease(h.input({frontendCommit: "f".repeat(40)}))).rejects.toThrow(/plan-mismatch/);
    writeFileSync(join(h.packet, "notes", "Welcome.md"), "# Welcome (edited)\n");
    await expect(runRelease(h.input())).rejects.toThrow(/packet-drift/);
    expect(h.records()).toEqual(["plan"]);
    expect(h.lock()).toMatchObject({state: "held"});
  });
});

describe("the verbs", () => {
  it("abort before apply closes with the abort topology; abort after partial apply is refused explicitly", async () => {
    const h = harness();
    await expect(runRelease(h.input({crashAfter: "begin"}))).rejects.toBeInstanceOf(CrashInjected);
    const aborted = await abortRelease({remote: h.remote, releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, releaseId: RELEASE_ID, now: () => "2026-09-03T00:00:00.000Z"});
    expect(aborted).toMatchObject({disposition: "rollback-verified", topology: "abort-before-apply"});
    expect(h.lock()).toMatchObject({state: "released"});

    const p = harness();
    await expect(runRelease(p.input({crashAfter: "apply-partial"}))).rejects.toBeInstanceOf(CrashInjected);
    const verb = {remote: p.remote, releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, releaseId: RELEASE_ID, now: () => "2026-09-03T00:00:00.000Z"};
    await expect(abortRelease(verb)).rejects.toThrow(/1 object.*--abandon-partial/);
    expect(p.lock()).toMatchObject({state: "held"});
    // The decided third topology: an explicit abandonment records the measured count and retains the objects.
    const abandoned = await abortRelease({...verb, abandonPartial: true});
    expect(abandoned).toMatchObject({disposition: "rollback-verified", topology: "abandon-after-partial-apply"});
    expect(p.lock()).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
    expect(await p.remote.inventory(`infinity-notes/releases/${RELEASE_ID}/books`)).toHaveLength(1);
    expect(p.pointer().layers).toEqual([]);
    expect((await reconstructClosure(p.remote, env.RELEASES_ROOT, RELEASE_ID)).topology).toBe("abandon-after-partial-apply");
  });

  it("rollback after activation restores the pointer through the Worker", async () => {
    const h = harness();
    await expect(runRelease(h.input({crashAfter: "activate"}))).rejects.toBeInstanceOf(CrashInjected);
    expect(h.pointer().layers).toHaveLength(1);
    const rolled = await rollbackRelease({remote: h.remote, releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, releaseId: RELEASE_ID, now: () => "2026-09-03T00:00:00.000Z"});
    expect(rolled).toMatchObject({disposition: "rollback-verified", topology: "post-activation"});
    expect(h.pointer().layers).toEqual([]);
    expect(h.lock()).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
  });
});

describe("describeError", () => {
  it("reports the message and every cause beneath it so a network failure names its code", () => {
    const inner = Object.assign(new Error("connect ECONNRESET"), {code: "ECONNRESET"});
    const outer = new TypeError("fetch failed", {cause: inner});
    expect(describeError(outer)).toBe("fetch failed; caused by: connect ECONNRESET [ECONNRESET]");
    expect(describeError(new Error("plain"))).toBe("plain");
    expect(describeError("text")).toBe("text");
  });
});
