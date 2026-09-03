// ABOUTME: Tests for the runner's phase split and rollback topologies (I352 T2).
// ABOUTME: Covers plan/begin drift refusal, abort-before-apply, post-activation rollback, and closure reconstruction across all topologies.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as client from "../src/client.ts";
import {
  acquireLock,
  activate,
  applyInventory,
  persistPlan,
  reconstructClosure,
  recordTargetVerification,
  type ReleaseRemote,
} from "../src/client.ts";
import { inventoryEntry } from "../src/artifact-builder.ts";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const NOW = "2026-09-03T00:00:00.000Z";
const SHA = "a".repeat(64);
const COMMIT = "b".repeat(40);
const POINTER_KEY = "books/_releases/active-release.json";
const LOCK_KEY = "books/_releases/_private/active-release.lock.json";
const ROOT = "books/_releases";
const POINTER_AFTER = {sha256: "9".repeat(64), etag: "etag-after"};

// A remote that also lists keys and exposes etags, as the Worker-backed
// remote will. Etags are deterministic so restored-pointer evidence is exact.
class MemoryRemote implements ReleaseRemote {
  store = new Map<string, string>();
  binary = new Map<string, Uint8Array>();
  async putIfAbsent(key: string, value: string) {
    if (this.store.has(key)) return false;
    this.store.set(key, value);
    return true;
  }
  async compareAndSwapPointer(key: string, expected: string | null, next: string) {
    if ((this.store.get(key) ?? null) !== expected) return false;
    this.store.set(key, next);
    return true;
  }
  async get(key: string) {
    return this.store.get(key) ?? null;
  }
  async getWithEtag(key: string) {
    const body = this.store.get(key);
    return body === undefined ? null : {body, etag: `etag-${sha256(body).slice(0, 12)}`};
  }
  async put(key: string, value: string | Uint8Array) {
    if (typeof value === "string") this.store.set(key, value);
    else this.binary.set(key, value);
  }
  async listKeys(prefix: string) {
    return [...this.store.keys(), ...this.binary.keys()].filter((k) => k.startsWith(prefix)).sort();
  }

  // Worker-shaped operations (G1 §7.3): the lock record carries the full lock
  // and its state; activation and restore return the pointer's etag.
  calls: string[] = [];
  async inventory(prefix: string): Promise<Array<{key: string; bytes: number; sha256: string}>> {
    const clean = prefix.replace(/\/+$/, "") + "/";
    return [...this.binary.entries()].filter(([k]) => k.startsWith(clean))
      .map(([key, bytes]) => ({key, bytes: bytes.length, sha256: sha256(new TextDecoder().decode(bytes))}));
  }
  async acquireLock(lock: Record<string, unknown>): Promise<boolean> {
    this.calls.push(`acquire:${String(lock.release_id)}`);
    const current = this.store.get("books/_releases/_private/active-release.lock.json");
    if (current !== undefined) {
      const parsed = JSON.parse(current) as {state?: string; release_id?: string; plan_sha256?: string};
      if (parsed.state === "held") {
        return parsed.release_id === lock.release_id && parsed.plan_sha256 === lock.plan_sha256;
      }
    }
    this.store.set("books/_releases/_private/active-release.lock.json", JSON.stringify({...lock, state: "held"}));
    return true;
  }
  async releaseLock(lock: Record<string, unknown>, closure: {disposition: string; plan_sha256: string}): Promise<boolean> {
    this.calls.push(`release:${String(lock.release_id)}:${closure.disposition}`);
    const current = this.store.get("books/_releases/_private/active-release.lock.json");
    if (current === undefined) return false;
    const parsed = JSON.parse(current) as {state?: string; release_id?: string; plan_sha256?: string};
    if (parsed.state !== "held" || parsed.release_id !== lock.release_id || parsed.plan_sha256 !== lock.plan_sha256) return false;
    this.store.set("books/_releases/_private/active-release.lock.json", JSON.stringify({...lock, state: "released", closure}));
    return true;
  }
  async activate(pointer: unknown, lock: Record<string, unknown>): Promise<{etag: string}> {
    this.calls.push(`activate:${String(lock.release_id)}`);
    const body = JSON.stringify(pointer);
    this.store.set("books/_releases/active-release.json", body);
    return {etag: `etag-${body.length}`};
  }
  async restorePointer(previousPointer: string, lock: Record<string, unknown>): Promise<{etag: string}> {
    this.calls.push(`restore:${String(lock.release_id)}`);
    this.store.set("books/_releases/active-release.json", previousPointer);
    return {etag: `etag-${previousPointer.length}`};
  }
  async upload(plan: {upload_plan: unknown; plan_sha256: string}, files: Array<{key: string; bytes: Uint8Array}>): Promise<{uploaded: number; remaining: number}> {
    this.calls.push(`upload:${plan.plan_sha256.slice(0, 8)}:${files.length}`);
    for (const file of files) {
      this.binary.set(file.key, file.bytes);
    }
    return {uploaded: files.length, remaining: 0};
  }
}

const entries = () => [
  inventoryEntry("books/_releases/release-1/books/book-a/notes/Welcome.md", "# Welcome\n"),
  inventoryEntry("books/_releases/release-1/books/book-a/meta.json", '{"id":"book-a"}\n'),
];

const PROVENANCE = {kind: "walgit" as const, slug: "book-a", sha: COMMIT, packet_sha256: SHA};
const identity = (forEntries = entries()) => ({
  upload_plan: {
    schema_version: 1 as const,
    releaseId: "release-1",
    targetPrefix: "books/_releases/release-1/books",
    bookIds: ["book-a"],
    manifestSha256: SHA,
    pointerBeforeSha256: SHA,
    pointerBeforeEtag: "etag-before",
    sourceProvenance: PROVENANCE,
    expectedInventory: forEntries.map(({key, bytes, sha256: digest}) => ({key, bytes, sha256: digest})),
  },
  release_identity_sha256: SHA,
  packet_sha256: SHA,
  walgit_sha: COMMIT,
  source_provenance: PROVENANCE,
  evidence_sha256s: {rights_grants: SHA, source_manifest: SHA, source_unit_map: SHA, coverage_ledger: SHA, handoff_record: SHA},
  validator_commit: COMMIT,
  frontend_commit: COMMIT,
  target_prefix: "books/_releases/release-1/books",
  pointer_before_sha256: SHA,
  manifest_sha256: SHA,
  pointer_before_etag: "etag-before",
});



const context = (remote: MemoryRemote, releaseId = "release-1") => ({
  remote,
  releasesRoot: ROOT,
  activeLockKey: LOCK_KEY,
  pointerKey: POINTER_KEY,
  releaseId,
  bookId: "book-a",
  now: () => NOW,
});

const previousPointer = JSON.stringify({schema_version: 1, base_prefix: "books", layers: []});
const key = (releaseId: string, kind: string) => `${ROOT}/_private/releases/${releaseId}/${kind}.json`;
const tamper = (remote: MemoryRemote, k: string, mutate: (r: Record<string, unknown>) => void) => {
  const record = JSON.parse(remote.store.get(k)!);
  mutate(record);
  remote.store.set(k, `${JSON.stringify(record, null, 2)}\n`);
};

type Phases = {
  planRelease: (...a: unknown[]) => Promise<unknown>;
  beginRelease: (...a: unknown[]) => Promise<unknown>;
  abortBeforeApply: (...a: unknown[]) => Promise<unknown>;
  rollbackAfterActivation: (...a: unknown[]) => Promise<unknown>;
};
const phases = client as unknown as Phases;

describe("plan and begin (ported phase split)", () => {
  it("planRelease is pure: it writes nothing to the remote", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const local = await phases.planRelease(context(remote), entries(), identity(), {
      pointerKey: POINTER_KEY, expectedPointer: previousPointer,
    });
    expect(local).toMatchObject({status: "planned"});
    expect([...remote.store.keys()]).toEqual([POINTER_KEY]);
  });

  it("beginRelease refuses on pointer drift and leaves no record behind", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const local = await phases.planRelease(ctx, entries(), identity(), {pointerKey: POINTER_KEY, expectedPointer: previousPointer});
    remote.store.set(POINTER_KEY, JSON.stringify({schema_version: 1, base_prefix: "books", layers: [{release_id: "other"}]}));
    await expect(phases.beginRelease(ctx, local)).rejects.toMatchObject({code: "remote-drift"});
    expect(remote.store.has(key("release-1", "release/plan"))).toBe(false);
    expect(remote.store.has(LOCK_KEY)).toBe(false);
  });

  it("beginRelease persists the plan and acquires the lock when nothing drifted", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const local = await phases.planRelease(ctx, entries(), identity(), {pointerKey: POINTER_KEY, expectedPointer: previousPointer});
    const begun = await phases.beginRelease(ctx, local) as {plan: {planSha256: string}};
    expect(remote.store.has(key("release-1", "release/plan"))).toBe(true);
    expect(JSON.parse(remote.store.get(LOCK_KEY)!)).toMatchObject({state: "held", release_id: "release-1", plan_sha256: begun.plan.planSha256});
  });
});

describe("abort-before-apply (D4, topology 1)", () => {
  const begin = async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    const lock = await acquireLock(ctx, plan);
    return {remote, ctx, plan, lock};
  };

  it("measures zero mutation, records rollback then closure, and frees its own lock", async () => {
    const {remote, ctx, plan, lock} = await begin();
    const result = await phases.abortBeforeApply(ctx, {plan, lock}) as {disposition: string; topology: string};
    expect(result).toMatchObject({disposition: "rollback-verified", topology: "abort-before-apply"});
    const rollback = JSON.parse(remote.store.get(key("release-1", "release/rollback-verification"))!);
    expect(rollback).toMatchObject({topology: "abort-before-apply", target_mutation_count: 0, plan_sha256: plan.planSha256});
    expect(rollback.predecessor_sha256s).toEqual([plan.recordSha256]);
    const closure = JSON.parse(remote.store.get(key("release-1", "release/closure"))!);
    expect(closure).toMatchObject({disposition: "rollback-verified", topology: "abort-before-apply"});
    expect(JSON.parse(remote.store.get(LOCK_KEY)!)).toMatchObject({state: "released"});
  });

  it("refuses when the target prefix already holds objects: the count is measured, not asserted", async () => {
    const {remote, ctx, plan, lock} = await begin();
    await applyInventory(ctx, plan, entries());
    await expect(phases.abortBeforeApply(ctx, {plan, lock})).rejects.toMatchObject({code: "abort-after-mutation"});
    expect(remote.store.has(key("release-1", "release/rollback-verification"))).toBe(false);
  });

  it("reconstructs the abort chain from remote records", async () => {
    const {remote, ctx, plan, lock} = await begin();
    await phases.abortBeforeApply(ctx, {plan, lock});
    const rebuilt = await reconstructClosure(remote, ROOT, "release-1");
    expect(rebuilt).toMatchObject({disposition: "rollback-verified", topology: "abort-before-apply", planSha256: plan.planSha256});
  });

  it("refuses a forged predecessor on the rollback record", async () => {
    const {remote, ctx, plan, lock} = await begin();
    await phases.abortBeforeApply(ctx, {plan, lock});
    tamper(remote, key("release-1", "release/rollback-verification"), (r) => { r.predecessor_sha256s = ["f".repeat(64)]; });
    await expect(reconstructClosure(remote, ROOT, "release-1")).rejects.toMatchObject({code: "chain-predecessor"});
  });
});

describe("post-activation rollback (D4, topology 2)", () => {
  const activated = async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    const lock = await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: SHA}, plan);
    const nextPointer = JSON.stringify({schema_version: 1, base_prefix: "books", layers: [{release_id: "release-1", prefix: "books/_releases/release-1/books"}]});
    expect(await remote.compareAndSwapPointer(POINTER_KEY, previousPointer, nextPointer)).toBe(true);
    const activation = await activate(ctx, plan, target, {routing: {"book-a": "books/_releases/release-1/books"}, catalog: {books: [{id: "book-a"}]}}, POINTER_AFTER);
    return {remote, ctx, plan, lock, target, activation, nextPointer};
  };

  it("restores the previous pointer, records the reversed activation and the restored etag, closes, and frees only its own lock", async () => {
    const {remote, ctx, plan, activation} = await activated();
    const result = await phases.rollbackAfterActivation(ctx, {plan, activation, previousPointer}) as {disposition: string; topology: string};
    expect(result).toMatchObject({disposition: "rollback-verified", topology: "post-activation"});
    expect(remote.store.get(POINTER_KEY)).toBe(previousPointer);
    const rollback = JSON.parse(remote.store.get(key("release-1", "release/rollback-verification"))!);
    expect(rollback).toMatchObject({
      topology: "post-activation",
      activation_sha256: activation.activationRecordSha256,
      restored_pointer_sha256: sha256(previousPointer),
    });
    expect(typeof rollback.restored_pointer_etag).toBe("string");
    expect(rollback.restored_pointer_etag.length).toBeGreaterThan(0);
    expect(rollback.predecessor_sha256s).toEqual([activation.activationRecordSha256]);
    expect(JSON.parse(remote.store.get(LOCK_KEY)!)).toMatchObject({state: "released"});
    // Uploaded layer objects are retained: rollback never deletes.
    expect(await remote.listKeys("books/_releases/release-1/books/")).toHaveLength(2);
  });

  it("reconstructs the post-activation chain and refuses a topology mismatch between rollback and closure", async () => {
    const {remote, ctx, plan, activation} = await activated();
    await phases.rollbackAfterActivation(ctx, {plan, activation, previousPointer});
    const rebuilt = await reconstructClosure(remote, ROOT, "release-1");
    expect(rebuilt).toMatchObject({disposition: "rollback-verified", topology: "post-activation"});
    tamper(remote, key("release-1", "release/closure"), (r) => { r.topology = "abort-before-apply"; });
    await expect(reconstructClosure(remote, ROOT, "release-1")).rejects.toThrow();
  });

  it("refuses to rollback when another release holds the lock", async () => {
    const {remote, ctx, plan, activation} = await activated();
    remote.store.set(LOCK_KEY, JSON.stringify({release_id: "release-9", plan_sha256: "9".repeat(64), state: "held"}));
    await expect(phases.rollbackAfterActivation(ctx, {plan, activation, previousPointer})).rejects.toMatchObject({code: "lock-not-held"});
    expect(remote.store.get(LOCK_KEY)).toContain("release-9");
  });
});

describe("pre-chain reconstruction (D3)", () => {
  it("reconstructs a grandfathered release with the pre-chain disposition and never as verified", async () => {
    const remote = new MemoryRemote();
    const record = {
      schema_version: 1, kind: "release/pre-chain", release_id: "old-1", recorded_at: NOW, predecessor_sha256s: [],
      layer_prefix: "infinity-notes/releases/old-1/books", manifest_sha256: SHA,
      evidence_scope: "pointer-layer", recorded_from_pointer_sha256: SHA,
    };
    remote.store.set(key("old-1", "release/pre-chain"), `${JSON.stringify(record, null, 2)}\n`);
    const rebuilt = await reconstructClosure(remote, ROOT, "old-1");
    expect(rebuilt.disposition).toBe("pre-chain");
    expect(rebuilt.disposition).not.toBe("live-verified");
  });

  it("refuses a pre-chain record whose release id does not match its path", async () => {
    const remote = new MemoryRemote();
    const record = {
      schema_version: 1, kind: "release/pre-chain", release_id: "old-2", recorded_at: NOW, predecessor_sha256s: [],
      layer_prefix: "infinity-notes/releases/old-1/books", manifest_sha256: SHA,
      evidence_scope: "pointer-layer", recorded_from_pointer_sha256: SHA,
    };
    remote.store.set(key("old-1", "release/pre-chain"), `${JSON.stringify(record, null, 2)}\n`);
    await expect(reconstructClosure(remote, ROOT, "old-1")).rejects.toMatchObject({code: "chain-foreign-record"});
  });
});

describe("rollbacks speak the Worker's lock and restore contract", () => {
  it("post-activation rollback restores through restorePointer and releases with the rollback disposition", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: SHA}, plan);
    const nextPointer = JSON.stringify({schema_version: 1, base_prefix: "books", layers: [{release_id: "release-1", prefix: "books/_releases/release-1/books"}]});
    remote.store.set(POINTER_KEY, nextPointer);
    const activation = await activate(ctx, plan, target, {routing: {}, catalog: {books: []}}, POINTER_AFTER);
    await phases.rollbackAfterActivation(ctx, {plan, activation, previousPointer});
    expect(remote.calls).toContain("restore:release-1");
    expect(remote.calls).toContain("release:release-1:rollback-verified");
    expect(JSON.parse(remote.store.get(LOCK_KEY)!)).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
  });
});

describe("abandon after partial apply (third topology)", () => {
  it("records the measured count with objects retained, closes, releases the lock, and reconstructs", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    const lock = await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const closed = await phases.abandonAfterPartialApply(ctx, {plan, lock});
    expect(closed).toMatchObject({disposition: "rollback-verified", topology: "abandon-after-partial-apply"});
    const rollback = JSON.parse(remote.store.get(`${ctx.releasesRoot}/_private/releases/${ctx.releaseId}/release/rollback-verification.json`)!);
    expect(rollback).toMatchObject({topology: "abandon-after-partial-apply", target_mutation_count: 2, objects_retained: true, restored_pointer_sha256: sha256(previousPointer)});
    expect(remote.store.get(POINTER_KEY)).toBe(previousPointer);
    expect(JSON.parse(remote.store.get(LOCK_KEY)!)).toMatchObject({state: "released", closure: {disposition: "rollback-verified"}});
    expect((await phases.reconstructClosure(remote, ctx.releasesRoot, ctx.releaseId)).topology).toBe("abandon-after-partial-apply");
  });

  it("refuses when nothing was uploaded: that is an abort-before-apply", async () => {
    const remote = new MemoryRemote();
    remote.store.set(POINTER_KEY, previousPointer);
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    const lock = await acquireLock(ctx, plan);
    await expect(phases.abandonAfterPartialApply(ctx, {plan, lock})).rejects.toThrow(/abort-before-apply/);
  });
});
