// ABOUTME: Drives the real Worker app through the Worker-backed remote for the full live chain and both rollback topologies (I352 T5).
// ABOUTME: The adapter and the routes are tested together, over the in-memory R2 fake, so nothing is mocked at the protocol boundary.
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import app from "../../worker/src/index.ts";
import { FakeR2Bucket } from "../../worker/src/test/fakes.ts";
import { inventoryEntry } from "../src/artifact-builder.ts";
import {
  abortBeforeApply,
  acquireLock,
  activate,
  applyInventory,
  beginRelease,
  closeRelease,
  lockForPlan,
  planRelease,
  reconstructClosure,
  recordTargetVerification,
  rollbackAfterActivation,
  targetInventorySha256,
  verifyLive,
  verifyPages,
} from "../src/client.ts";
import { stablePointerSha256 } from "../src/pointer.ts";
import { WorkerRemote } from "../src/worker-remote.ts";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const SHA = "a".repeat(64);
const COMMIT = "b".repeat(40);
const env = {
  R2_PREFIX: "books",
  ACTIVE_RELEASE_POINTER_KEY: "infinity-notes/active-release.json",
  RELEASES_ROOT: "infinity-notes/releases",
  RELEASE_PUBLISH_TOKEN: "pilot-token",
};

const harness = (releaseId: string) => {
  const bucket = new FakeR2Bucket();
  const dir = mkdtempSync(join(tmpdir(), "worker-integration-"));
  const tokenFile = join(dir, "token");
  writeFileSync(tokenFile, "pilot-token\n");
  chmodSync(tokenFile, 0o600);
  const remote = new WorkerRemote({
    baseUrl: "https://worker.test",
    releasesRoot: env.RELEASES_ROOT,
    pointerKey: env.ACTIVE_RELEASE_POINTER_KEY,
    tokenFile,
    fetchImpl: (url, init) => app.request(url, init, {NOTES_BUCKET: bucket as unknown as R2Bucket, ...env}),
  });
  const targetPrefix = `infinity-notes/releases/${releaseId}/books`;
  const entries = [
    inventoryEntry(`${targetPrefix}/book-a/meta.json`, '{"id":"book-a","title":"Book A"}\n'),
    inventoryEntry(`${targetPrefix}/book-a/notes/Welcome.md`, "# Welcome\n"),
  ];
  const context = {
    remote,
    releasesRoot: env.RELEASES_ROOT,
    activeLockKey: `${env.RELEASES_ROOT}/_private/active-release.lock.json`,
    pointerKey: env.ACTIVE_RELEASE_POINTER_KEY,
    releaseId,
    bookId: "book-a",
    now: () => "2026-09-03T00:00:00.000Z",
  };
  return {bucket, remote, context, entries, targetPrefix};
};

const seedPointer = async (bucket: FakeR2Bucket) =>
  bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: "books", layers: []}));

// The plan identity, derived from what the runner observes; T6 replaces the
// placeholder evidence digests with the packet's real ones.
const identityFor = async (h: ReturnType<typeof harness>) => {
  const observed = (await h.remote.getWithEtag(h.context.pointerKey))!;
  const provenance = {kind: "walgit" as const, slug: "book-a", sha: COMMIT, packet_sha256: SHA};
  return {
    observed,
    identity: {
      release_identity_sha256: SHA,
      packet_sha256: SHA,
      walgit_sha: COMMIT,
      source_provenance: provenance,
      evidence_sha256s: {rights_grants: SHA, source_manifest: SHA, source_unit_map: SHA, coverage_ledger: SHA, handoff_record: SHA},
      validator_commit: COMMIT,
      frontend_commit: COMMIT,
      target_prefix: h.targetPrefix,
      pointer_before_sha256: stablePointerSha256(JSON.parse(observed.body)),
      manifest_sha256: SHA,
      pointer_before_etag: observed.etag,
      upload_plan: {
        schema_version: 1 as const,
        releaseId: h.context.releaseId,
        targetPrefix: h.targetPrefix,
        bookIds: ["book-a"],
        manifestSha256: SHA,
        pointerBeforeSha256: stablePointerSha256(JSON.parse(observed.body)),
        pointerBeforeEtag: observed.etag,
        sourceProvenance: provenance,
        expectedInventory: h.entries.map(({key, bytes, sha256: digest}) => ({key, bytes, sha256: digest})),
      },
    },
  };
};

describe("the runner drives the real Worker end to end", () => {
  it("completes the live chain: plan → begin → apply → verify → activate → pages → live → close, then reconstructs it from the Worker alone", async () => {
    const h = harness("r-live");
    await seedPointer(h.bucket);
    const {observed, identity} = await identityFor(h);
    const local = await planRelease(h.context, h.entries, identity, {pointerKey: h.context.pointerKey, expectedPointer: observed.body});
    const {plan} = await beginRelease(h.context, local);
    expect(JSON.parse(h.bucket.objects.get(h.context.activeLockKey)!)).toMatchObject({state: "held", release_id: "r-live", plan_sha256: plan.planSha256});

    await applyInventory(h.context, plan, h.entries);
    for (const entry of h.entries) expect(h.bucket.objects.get(entry.key)).toBe(String(entry.content));

    // Target verification from the Worker's own read of R2 bytes.
    const inventory = await h.remote.inventory(h.targetPrefix);
    expect(inventory.map((e) => e.key).sort()).toEqual(h.entries.map((e) => e.key).sort());
    const target = await recordTargetVerification(h.context, {targetInventorySha256: targetInventorySha256(inventory)}, plan);

    const pointerAfter = {schema_version: 1, base_prefix: "books", layers: [{release_id: "r-live", prefix: h.targetPrefix, manifest_sha256: SHA}]};
    const lock = await lockForPlan(h.context, plan);
    const {etag} = await h.remote.activate(pointerAfter, lock);
    const activation = await activate(h.context, plan, target, {routing: {"book-a": h.targetPrefix}, catalog: {books: [{id: "book-a"}]}}, {sha256: sha256(JSON.stringify(pointerAfter)), etag});
    expect(JSON.parse(h.bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)!)).toEqual(pointerAfter);

    const pages = await verifyPages(h.context, activation, {deploymentUrl: "https://pages.example.com", frontendCommitSha256: "c".repeat(64)});
    const live = await verifyLive(h.context, activation, {liveMatrixSha256: "d".repeat(64), chatProbeBookId: "book-a", chatResponseSha256: "e".repeat(64)});
    const closed = await closeRelease(h.context, {plan, target, activation, pages, live});
    expect(closed.disposition).toBe("live-verified");
    expect(JSON.parse(h.bucket.objects.get(h.context.activeLockKey)!)).toMatchObject({state: "released", closure: {disposition: "live-verified"}});

    const rebuilt = await reconstructClosure(h.remote, env.RELEASES_ROOT, "r-live");
    expect(rebuilt).toMatchObject({disposition: "live-verified", planSha256: plan.planSha256});
  });

  it("aborts before apply through the Worker: zero mutation measured, lock released with the rollback disposition", async () => {
    const h = harness("r-abort");
    await seedPointer(h.bucket);
    const {observed, identity} = await identityFor(h);
    const local = await planRelease(h.context, h.entries, identity, {pointerKey: h.context.pointerKey, expectedPointer: observed.body});
    const {plan, lock} = await beginRelease(h.context, local);
    const result = await abortBeforeApply(h.context, {plan, lock});
    expect(result).toMatchObject({disposition: "rollback-verified", topology: "abort-before-apply"});
    expect(JSON.parse(h.bucket.objects.get(h.context.activeLockKey)!)).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
    expect((await reconstructClosure(h.remote, env.RELEASES_ROOT, "r-abort")).topology).toBe("abort-before-apply");
  });

  it("rolls back after activation through the Worker's rollback route, restoring the pre-release pointer and keeping uploaded objects", async () => {
    const h = harness("r-back");
    await seedPointer(h.bucket);
    const {observed, identity} = await identityFor(h);
    const local = await planRelease(h.context, h.entries, identity, {pointerKey: h.context.pointerKey, expectedPointer: observed.body});
    const {plan} = await beginRelease(h.context, local);
    await applyInventory(h.context, plan, h.entries);
    const target = await recordTargetVerification(h.context, {targetInventorySha256: targetInventorySha256(await h.remote.inventory(h.targetPrefix))}, plan);
    const pointerAfter = {schema_version: 1, base_prefix: "books", layers: [{release_id: "r-back", prefix: h.targetPrefix, manifest_sha256: SHA}]};
    const lock = await lockForPlan(h.context, plan);
    const {etag} = await h.remote.activate(pointerAfter, lock);
    const activation = await activate(h.context, plan, target, {routing: {}, catalog: {books: []}}, {sha256: sha256(JSON.stringify(pointerAfter)), etag});

    const result = await rollbackAfterActivation(h.context, {plan, activation, previousPointer: observed.body});
    expect(result).toMatchObject({disposition: "rollback-verified", topology: "post-activation"});
    expect(h.bucket.objects.get(env.ACTIVE_RELEASE_POINTER_KEY)).toBe(observed.body);
    for (const entry of h.entries) expect(h.bucket.objects.has(entry.key)).toBe(true);
    expect(JSON.parse(h.bucket.objects.get(h.context.activeLockKey)!)).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
    expect((await reconstructClosure(h.remote, env.RELEASES_ROOT, "r-back")).topology).toBe("post-activation");
  });
});
