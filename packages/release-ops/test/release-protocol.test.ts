import { describe, expect, it } from "vitest";
import {
  acquireLock,
  activate,
  applyInventory,
  closeRelease,
  persistPlan,
  reconstructClosure,
  recordTargetVerification,
  verifyLive,
  verifyPages,
  planRelease,
  beginRelease,
  abortBeforeApply,
  type ReleaseRemote,
} from "../src/client.ts";
import { inventoryEntry } from "../src/artifact-builder.ts";

class MemoryRemote implements ReleaseRemote {
  store = new Map<string, string>();

  async putIfAbsent(key: string, value: string): Promise<boolean> {
    if (this.store.has(key)) return false;
    this.store.set(key, value);
    return true;
  }

  async compareAndSwapPointer(key: string, expected: string | null, next: string): Promise<boolean> {
    const current = this.store.get(key) ?? null;
    if (current !== expected) return false;
    this.store.set(key, next);
    return true;
  }

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
}

const NOW = "2026-08-18T00:00:00.000Z";

function context(remote: ReleaseRemote, releaseId = "release-1", bookId = "book-a") {
  return {
    remote,
    releasesRoot: "books/_releases",
    activeLockKey: "books/_releases/_private/active-release.lock.json",
    releaseId,
    bookId,
    now: () => NOW,
  };
}

function entries() {
  return [
    inventoryEntry("books/book-a/notes/Welcome.md", "# Welcome\n"),
    inventoryEntry("books/book-a/meta.json", '{"id":"book-a"}\n'),
  ];
}

describe("release protocol", () => {
  it("keeps planning read-only and begins only after rechecking remote drift", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    await remote.put("active-pointer", "pointer-v1");
    const before = new Map(remote.store);
    const local = await planRelease(ctx, entries(), {pointerKey: "active-pointer", expectedPointer: "pointer-v1"});
    expect(remote.store).toEqual(before);
    expect(local.status).toBe("planned");
    const begun = await beginRelease(ctx, local);
    expect(begun.plan.planSha256).toBe(local.planSha256);
    expect(await remote.get(ctx.activeLockKey)).toContain(local.planSha256);

    const drifted = context(new MemoryRemote(), "release-2");
    await drifted.remote.put("active-pointer", "pointer-v2");
    const stale = await planRelease(drifted, entries(), {pointerKey: "active-pointer", expectedPointer: "pointer-v1"});
    await expect(beginRelease(drifted, stale)).rejects.toThrow(/drift/i);
    expect(await drifted.remote.get(`${drifted.releasesRoot}/_private/releases/release-2/release/plan.json`)).toBeNull();
  });

  it("aborts before apply only after proving no target mutation and writes rollback closure", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    await remote.put("active-pointer", "pointer-v1");
    const local = await planRelease(ctx, entries(), {pointerKey: "active-pointer", expectedPointer: "pointer-v1"});
    const begun = await beginRelease(ctx, local);
    const closed = await abortBeforeApply(ctx, begun, {targetMutationCount: 0, restoredPointerSha256: "f".repeat(64)});
    expect(closed.disposition).toBe("rollback-verified");
    expect(JSON.parse((await remote.get(ctx.activeLockKey))!).state).toBe("free");
    await expect(abortBeforeApply(ctx, begun, {targetMutationCount: 1, restoredPointerSha256: "f".repeat(64)}))
      .rejects.toThrow(/mutation/i);
  });

  it("runs the complete chain and reconstructs the exact closure from immutable records", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(ctx, plan, target, {
      routing: {"book-a": "books/_releases/release-1"},
      catalog: {books: [{id: "book-a"}]},
    });
    const pages = await verifyPages(ctx, activation, {
      deploymentUrl: "https://pages.example.com",
      frontendCommitSha256: "c".repeat(64),
    });
    const live = await verifyLive(ctx, activation, {
      liveMatrixSha256: "d".repeat(64),
      chatProbeBookId: "book-a",
      chatResponseSha256: "e".repeat(64),
    });
    const closed = await closeRelease(ctx, {plan, target, activation, pages, live});
    expect(closed.disposition).toBe("live-verified");
    expect(closed.planSha256).toBe(plan.planSha256);

    // Reconstruction from remote records alone.
    const reconstructed = await reconstructClosure(remote, ctx.releasesRoot, "release-1");
    expect(reconstructed.planSha256).toBe(closed.planSha256);
    expect(reconstructed.closureSha256).toBeTruthy();
    expect(reconstructed.disposition).toBe("live-verified");
    // Lock released.
    const pointer = JSON.parse((await remote.get(ctx.activeLockKey))!);
    expect(pointer.state).toBe("free");
  });

  it("a second book cannot begin before the prior release's immutable closure", async () => {
    const remote = new MemoryRemote();
    const first = context(remote, "release-1", "book-a");
    const plan = await persistPlan(first, entries());
    await acquireLock(first, plan);
    // The lock is held without closure: a second release must refuse.
    const second = context(remote, "release-2", "book-b");
    const plan2 = await persistPlan(second, entries());
    await expect(acquireLock(second, plan2)).rejects.toThrow(/without an immutable closure/);
    // After a full closure, the pointer frees and the second may acquire.
    const target = await recordTargetVerification(first, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(first, plan, target, {routing: {}, catalog: {books: []}});
    const pages = await verifyPages(first, activation, {deploymentUrl: "https://x", frontendCommitSha256: "f".repeat(64)});
    const live = await verifyLive(first, activation, {liveMatrixSha256: "d".repeat(64), chatProbeBookId: "book-a", chatResponseSha256: "e".repeat(64)});
    await closeRelease(first, {plan, target, activation, pages, live});
    await expect(acquireLock(second, plan2)).resolves.toBeTruthy();
  });

  it("historical records are immutable: duplicate appends refuse; apply requires the exact held lock", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries());
    await expect(persistPlan(ctx, entries())).rejects.toThrow(/already exists/);
    // Apply without the lock (never acquired) refuses.
    await expect(applyInventory(ctx, plan, entries())).rejects.toThrow(/exact held lock/);
    await acquireLock(ctx, plan);
    await expect(applyInventory(ctx, plan, entries())).resolves.toBeUndefined();
  });

  it("an incomplete chain cannot be reconstructed: upload success alone is never terminal", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    // Objects uploaded, pointer mutated, but no verification chain exists.
    await remote.put(ctx.activeLockKey, JSON.stringify({release_id: "release-1", state: "held"}));
    await expect(reconstructClosure(remote, ctx.releasesRoot, "release-1"))
      .rejects.toThrow(/missing release\/target-verification/);
  });

  it("target verification must be Worker-computed from actual bytes", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries());
    // A client-claimed verification with the wrong source refuses validation.
    const record = {
      schema_version: 1, kind: "release/target-verification",
      release_id: "release-1", recorded_at: NOW,
      plan_sha256: plan.planSha256,
      target_inventory_sha256: "a".repeat(64),
      source: "client-claim",
      predecessor_sha256s: [],
    };
    const {validateReleaseRecord} = await import("../src/contracts.ts");
    expect(validateReleaseRecord(record).problems.some((p) => p.rule === "source")).toBe(true);
    await expect(recordTargetVerification(ctx, {targetInventorySha256: ""}, plan)).rejects.toThrow();
  });

  it("reconstruction rejects a shape-valid record whose predecessor hash was altered", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries());
    await acquireLock(ctx, plan);
    const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(ctx, plan, target, {routing: {}, catalog: {books: []}});
    const pages = await verifyPages(ctx, activation, {deploymentUrl: "https://x", frontendCommitSha256: "f".repeat(64)});
    const live = await verifyLive(ctx, activation, {liveMatrixSha256: "d".repeat(64), chatProbeBookId: "book-a", chatResponseSha256: "e".repeat(64)});
    await closeRelease(ctx, {plan, target, activation, pages, live});
    const key = `${ctx.releasesRoot}/_private/releases/release-1/release/closure.json`;
    const closure = JSON.parse(remote.store.get(key)!);
    closure.predecessor_sha256s = ["0".repeat(64), closure.predecessor_sha256s[1]];
    remote.store.set(key, `${JSON.stringify(closure, null, 2)}\n`);
    await expect(reconstructClosure(remote, ctx.releasesRoot, "release-1")).rejects.toThrow(/predecessor/i);
  });
});
