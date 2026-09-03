// ABOUTME: Tests for the pre-chain backfill against the real Worker app (I352 T8, decision D3).
// ABOUTME: One truthful record per existing layer; the released lock's layer carries the lock digest; reruns write nothing; a chained id refuses the run.
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import app from "../../worker/src/index.ts";
import { FakeR2Bucket } from "../../worker/src/test/fakes.ts";
import { parseArgs } from "../src/cli.ts";
import { reconstructClosure } from "../src/client.ts";
import { applyPreChainBackfill, planPreChainBackfill } from "../src/pre-chain.ts";
import { WorkerRemote } from "../src/worker-remote.ts";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const env = {R2_PREFIX: "books", ACTIVE_RELEASE_POINTER_KEY: "infinity-notes/active-release.json", RELEASES_ROOT: "infinity-notes/releases", RELEASE_PUBLISH_TOKEN: "pilot-token"};
const LOCK_KEY = `${env.RELEASES_ROOT}/_private/active-release.lock.json`;
const layer = (id: string) => ({release_id: id, prefix: `infinity-notes/releases/${id}/books`, manifest_sha256: sha256(id)});
const LAYERS = [layer("2026-08-05-bayes-pilot-r6"), layer("i347-why-sleep-5dd3091d-r1"), layer("i348-little-prince-241543fd-r1")];

const harness = () => {
  const bucket = new FakeR2Bucket();
  bucket.put(env.ACTIVE_RELEASE_POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: "books", layers: LAYERS}));
  const last = LAYERS[2]!;
  bucket.put(LOCK_KEY, JSON.stringify({
    schema_version: 1, release_id: last.release_id, target_prefix: last.prefix, manifest_sha256: last.manifest_sha256,
    pointer_before_sha256: "1".repeat(64), pointer_before_etag: "etag-x", plan_sha256: "2".repeat(64),
    source_provenance: {kind: "walgit", slug: "the-little-prince", sha: "c".repeat(40), packet_sha256: "3".repeat(64)},
    state: "released", closure: {disposition: "live-verified", plan_sha256: "2".repeat(64)},
  }));
  const dir = mkdtempSync(join(tmpdir(), "pre-chain-"));
  const tokenFile = join(dir, "token");
  writeFileSync(tokenFile, "pilot-token\n");
  chmodSync(tokenFile, 0o600);
  const remote = new WorkerRemote({baseUrl: "https://worker.test", releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, tokenFile,
    fetchImpl: (url, init) => app.request(url, init, {NOTES_BUCKET: bucket as unknown as R2Bucket, ...env})});
  const input = {remote, releasesRoot: env.RELEASES_ROOT, pointerKey: env.ACTIVE_RELEASE_POINTER_KEY, now: () => "2026-09-03T00:00:00.000Z"};
  return {bucket, remote, input};
};

describe("pre-chain backfill", () => {
  it("plans one truthful record per layer; only the released lock's layer carries the lock digest", async () => {
    const h = harness();
    const plan = await planPreChainBackfill(h.input);
    expect(plan.layers).toBe(3);
    expect(plan.records.map((r) => r.status)).toEqual(["new", "new", "new"]);
    const [first, , last] = plan.records;
    expect(first!.record).toMatchObject({kind: "release/pre-chain", release_id: LAYERS[0]!.release_id, layer_prefix: LAYERS[0]!.prefix, manifest_sha256: LAYERS[0]!.manifest_sha256, evidence_scope: "pointer-layer", recorded_from_pointer_sha256: plan.pointerSha256});
    expect(first!.record).not.toHaveProperty("released_lock_sha256");
    expect(last!.record).toMatchObject({evidence_scope: "pointer-layer+released-lock", released_lock_sha256: sha256((await h.remote.get(LOCK_KEY))!)});
    expect(h.bucket.objects.has(`${env.RELEASES_ROOT}/_private/releases/${LAYERS[0]!.release_id}/release/pre-chain.json`)).toBe(false);
  });

  it("applies through the Worker's backfill path, reconstructs as pre-chain, and a rerun writes nothing", async () => {
    const h = harness();
    const applied = await applyPreChainBackfill(await planPreChainBackfill(h.input), h.input);
    expect(applied).toEqual({written: 3, existing: 0});
    for (const l of LAYERS) {
      expect(h.bucket.objects.has(`${env.RELEASES_ROOT}/_private/releases/${l.release_id}/release/pre-chain.json`)).toBe(true);
      expect((await reconstructClosure(h.remote, env.RELEASES_ROOT, l.release_id)).disposition).toBe("pre-chain");
    }
    const again = await planPreChainBackfill({...h.input, now: () => "2026-09-03T01:00:00.000Z"});
    expect(again.records.map((r) => r.status)).toEqual(["existing", "existing", "existing"]);
    expect(await applyPreChainBackfill(again, h.input)).toEqual({written: 0, existing: 3});
  });

  it("refuses the whole run when a layer's release id already has a chain", async () => {
    const h = harness();
    h.bucket.put(`${env.RELEASES_ROOT}/_private/releases/${LAYERS[1]!.release_id}/release/plan.json`, "{}");
    const plan = await planPreChainBackfill(h.input);
    expect(plan.records[1]!.status).toBe("chained");
    await expect(applyPreChainBackfill(plan, h.input)).rejects.toThrow(/chain/);
    expect(h.bucket.objects.has(`${env.RELEASES_ROOT}/_private/releases/${LAYERS[0]!.release_id}/release/pre-chain.json`)).toBe(false);
  });
});

describe("the backfill verb", () => {
  it("parses dry-run and apply without a release id, and refuses both or neither", () => {
    expect(parseArgs(["backfill-pre-chain", "--dry-run", "--worker", "https://w.test", "--token-file", "/t"])).toMatchObject({verb: "backfill-pre-chain", dryRun: true, apply: false});
    expect(parseArgs(["backfill-pre-chain", "--apply", "--worker", "https://w.test", "--token-file", "/t"])).toMatchObject({dryRun: false, apply: true});
    expect(() => parseArgs(["backfill-pre-chain", "--worker", "https://w.test", "--token-file", "/t"])).toThrow(/--dry-run or --apply/);
    expect(() => parseArgs(["backfill-pre-chain", "--dry-run", "--apply", "--worker", "https://w.test", "--token-file", "/t"])).toThrow(/--dry-run or --apply/);
  });
});
