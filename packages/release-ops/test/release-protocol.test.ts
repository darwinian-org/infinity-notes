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

  /** Retains the exact written form so binary corruption is observable. */
  written = new Map<string, string | Uint8Array>();

  async put(key: string, value: string | Uint8Array): Promise<void> {
    this.written.set(key, value);
    this.store.set(key, typeof value === "string" ? value : new TextDecoder().decode(value));
  }

  async listKeys(prefix: string): Promise<string[]> {
    return [...this.store.keys()].filter((k) => k.startsWith(prefix)).sort();
  }

  async getWithEtag(key: string): Promise<{body: string; etag: string} | null> {
    const body = this.store.get(key);
    return body === undefined ? null : {body, etag: `etag-${body.length}`};
  }

  // Worker-shaped operations (G1 §7.3): the lock record carries the full lock
  // and its state; activation and restore return the pointer's etag.
  calls: string[] = [];
  async inventory(prefix: string): Promise<Array<{key: string; bytes: number; sha256: string}>> {
    const {createHash} = await import("node:crypto");
    return [...this.store.entries()].filter(([k]) => k.startsWith(prefix.replace(/\/+$/, "") + "/"))
      .map(([key, value]) => ({key, bytes: Buffer.byteLength(value), sha256: createHash("sha256").update(value).digest("hex")}));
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
      this.written.set(file.key, file.bytes);
      this.store.set(file.key, new TextDecoder().decode(file.bytes));
    }
    return {uploaded: files.length, remaining: 0};
  }
}

const NOW = "2026-08-18T00:00:00.000Z";

function context(remote: ReleaseRemote, releaseId = "release-1", bookId = "book-a") {
  return {
    remote,
    releasesRoot: "books/_releases",
    activeLockKey: "books/_releases/_private/active-release.lock.json",
    pointerKey: "books/_releases/active-release.json",
    releaseId,
    bookId,
    now: () => NOW,
  };
}

const POINTER_AFTER = {sha256: "9".repeat(64), etag: "etag-after"};

function identity(forEntries = entries(), releaseId = "release-1", bookId = "book-a") {
  const sha = "a".repeat(64);
  const commit = "b".repeat(40);
  const provenance = {kind: "walgit" as const, slug: bookId, sha: commit, packet_sha256: sha};
  return {
    upload_plan: {
      schema_version: 1 as const,
      releaseId,
      targetPrefix: `books/_releases/${releaseId}`,
      bookIds: [bookId],
      manifestSha256: sha,
      pointerBeforeSha256: sha,
      pointerBeforeEtag: "etag-before",
      sourceProvenance: provenance,
      expectedInventory: forEntries.map(({key, bytes, sha256: digest}) => ({key, bytes, sha256: digest})),
    },
    release_identity_sha256: sha,
    packet_sha256: sha,
    walgit_sha: commit,
    source_provenance: provenance,
    evidence_sha256s: {
      rights_grants: sha, source_manifest: sha, source_unit_map: sha, coverage_ledger: sha, handoff_record: sha,
    },
    validator_commit: commit,
    frontend_commit: commit,
    target_prefix: `books/_releases/${releaseId}`,
    pointer_before_sha256: sha,
    manifest_sha256: sha,
    pointer_before_etag: "etag-before",
  };
}

function entries() {
  return [
    inventoryEntry("books/book-a/notes/Welcome.md", "# Welcome\n"),
    inventoryEntry("books/book-a/meta.json", '{"id":"book-a"}\n'),
  ];
}

describe("release protocol", () => {
  it("runs the complete chain and reconstructs the exact closure from immutable records", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(ctx, plan, target, {
      routing: {"book-a": "books/_releases/release-1"},
      catalog: {books: [{id: "book-a"}]},
    }, POINTER_AFTER);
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
    expect(pointer.state).toBe("released");
  });

  it("a second book cannot begin before the prior release's immutable closure", async () => {
    const remote = new MemoryRemote();
    const first = context(remote, "release-1", "book-a");
    const plan = await persistPlan(first, entries(), identity());
    await acquireLock(first, plan);
    // The lock is held without closure: a second release must refuse.
    const second = context(remote, "release-2", "book-b");
    const plan2 = await persistPlan(second, entries(), identity(entries(), "release-2", "book-b"));
    await expect(acquireLock(second, plan2)).rejects.toThrow(/without an immutable closure/);
    // After a full closure, the pointer frees and the second may acquire.
    const target = await recordTargetVerification(first, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(first, plan, target, {routing: {}, catalog: {books: []}}, POINTER_AFTER);
    const pages = await verifyPages(first, activation, {deploymentUrl: "https://x", frontendCommitSha256: "f".repeat(64)});
    const live = await verifyLive(first, activation, {liveMatrixSha256: "d".repeat(64), chatProbeBookId: "book-a", chatResponseSha256: "e".repeat(64)});
    await closeRelease(first, {plan, target, activation, pages, live});
    await expect(acquireLock(second, plan2)).resolves.toBeTruthy();
  });

  it("historical records are immutable: duplicate appends refuse; apply requires the exact held lock", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await expect(persistPlan(ctx, entries(), identity())).rejects.toThrow(/already exists/);
    // Apply without the lock (never acquired) refuses.
    await expect(applyInventory(ctx, plan, entries())).rejects.toThrow(/exact held lock/);
    await acquireLock(ctx, plan);
    await expect(applyInventory(ctx, plan, entries())).resolves.toBeUndefined();
  });

  it("an incomplete chain cannot be reconstructed: upload success alone is never terminal", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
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
    const plan = await persistPlan(ctx, entries(), identity());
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
});

// Builds a complete, valid six-record chain and returns the remote holding it.
async function completeChain(releaseId = "release-1") {
  const remote = new MemoryRemote();
  const ctx = context(remote, releaseId);
  const plan = await persistPlan(ctx, entries(), identity(entries(), releaseId));
  await acquireLock(ctx, plan);
  await applyInventory(ctx, plan, entries());
  const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
  const activation = await activate(ctx, plan, target, {
    routing: {"book-a": `books/_releases/${releaseId}`},
    catalog: {books: [{id: "book-a"}]},
  }, POINTER_AFTER);
  const pages = await verifyPages(ctx, activation, {
    deploymentUrl: "https://pages.example.com",
    frontendCommitSha256: "c".repeat(64),
  });
  const live = await verifyLive(ctx, activation, {
    liveMatrixSha256: "d".repeat(64),
    chatProbeBookId: "book-a",
    chatResponseSha256: "e".repeat(64),
  });
  await closeRelease(ctx, {plan, target, activation, pages, live});
  return {remote, ctx};
}

const chainKey = (releaseId: string, kind: string) =>
  `books/_releases/_private/releases/${releaseId}/${kind}.json`;

describe("reconstructClosure rejects tampered chains", () => {
  it("reconstructs a genuine chain", async () => {
    const {remote} = await completeChain();
    const result = await reconstructClosure(remote, "books/_releases", "release-1");
    expect(result.disposition).toBe("live-verified");
  });

  // A record whose recorded predecessor hash does not match the bytes of the
  // record it claims to follow is a forged link, not a chain.
  it("refuses a forged predecessor hash", async () => {
    const {remote} = await completeChain();
    const key = chainKey("release-1", "release/target-verification");
    const record = JSON.parse(remote.store.get(key)!);
    record.predecessor_sha256s = ["f".repeat(64)];
    remote.store.set(key, `${JSON.stringify(record, null, 2)}\n`);
    await expect(reconstructClosure(remote, "books/_releases", "release-1")).rejects.toThrow();
  });

  // Records from another release must not be accepted into this chain even
  // when every record is individually well formed.
  it("refuses a record belonging to a different release", async () => {
    const {remote} = await completeChain();
    const other = await completeChain("release-2");
    const foreign = other.remote.store.get(chainKey("release-2", "release/live-verification"))!;
    remote.store.set(chainKey("release-1", "release/live-verification"), foreign);
    await expect(reconstructClosure(remote, "books/_releases", "release-1")).rejects.toThrow();
  });

  // The closure names the digests it closes over; if those do not match the
  // records actually present, the closure is not describing this chain.
  it("refuses a closure whose plan reference does not match the stored plan", async () => {
    const {remote} = await completeChain();
    const key = chainKey("release-1", "release/closure");
    const record = JSON.parse(remote.store.get(key)!);
    record.plan_sha256 = "b".repeat(64);
    remote.store.set(key, `${JSON.stringify(record, null, 2)}\n`);
    await expect(reconstructClosure(remote, "books/_releases", "release-1")).rejects.toThrow();
  });
});

describe("release protocol guards its own lock and bytes", () => {
  // Closing a release must never free a lock that another run now holds.
  it("refuses to release a lock held by a different release", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(ctx, plan, target, {
      routing: {"book-a": "books/_releases/release-1"},
      catalog: {books: [{id: "book-a"}]},
    }, POINTER_AFTER);
    const pages = await verifyPages(ctx, activation, {
      deploymentUrl: "https://pages.example.com",
      frontendCommitSha256: "c".repeat(64),
    });
    const live = await verifyLive(ctx, activation, {
      liveMatrixSha256: "d".repeat(64),
      chatProbeBookId: "book-a",
      chatResponseSha256: "e".repeat(64),
    });

    // Another run takes the lock before this one closes.
    remote.store.set(
      ctx.activeLockKey,
      `${JSON.stringify({release_id: "release-9", plan_sha256: "9".repeat(64), state: "held"}, null, 2)}\n`,
    );

    await expect(closeRelease(ctx, {plan, target, activation, pages, live})).rejects.toThrow();
    // The other run's lock must survive untouched.
    expect(remote.store.get(ctx.activeLockKey)).toContain("release-9");
  });

  // Lock ownership is a parsed field, never a substring of the raw record.
  it("refuses to apply against a foreign lock that merely mentions the plan hash", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    remote.store.set(
      ctx.activeLockKey,
      `${JSON.stringify({
        schema_version: 1,
        state: "held",
        release_id: "release-9",
        plan_sha256: "9".repeat(64),
        note: plan.planSha256,
      }, null, 2)}\n`,
    );
    await expect(applyInventory(ctx, plan, entries())).rejects.toThrow();
  });

  // Cover images and other binary assets must reach the remote unchanged.
  it("uploads binary content without re-encoding it", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]);
    const binaryEntry = {
      key: "books/book-a/assets/cover.png",
      content: bytes,
      sha256: "0".repeat(64),
      bytes: bytes.length,
    };
    const plan = await persistPlan(ctx, [binaryEntry], identity([binaryEntry]));
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, [binaryEntry]);
    const written = remote.written.get("books/book-a/assets/cover.png");
    expect(written).toBeInstanceOf(Uint8Array);
    expect(Array.from(written as Uint8Array)).toEqual(Array.from(bytes));
  });
});

describe("release protocol speaks the Worker's lock and upload contract", () => {
  it("acquires with the full Worker lock composed from the stored plan, and releases with a closure disposition", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await acquireLock(ctx, plan);
    const held = JSON.parse(remote.store.get(ctx.activeLockKey)!);
    expect(held).toMatchObject({
      state: "held",
      schema_version: 1,
      release_id: "release-1",
      target_prefix: "books/_releases/release-1",
      manifest_sha256: "a".repeat(64),
      pointer_before_sha256: "a".repeat(64),
      pointer_before_etag: "etag-before",
      plan_sha256: plan.planSha256,
      source_provenance: {kind: "walgit", slug: "book-a"},
    });
    await applyInventory(ctx, plan, entries());
    const target = await recordTargetVerification(ctx, {targetInventorySha256: "a".repeat(64)}, plan);
    const activation = await activate(ctx, plan, target, {routing: {"book-a": "books/_releases/release-1"}, catalog: {books: [{id: "book-a"}]}}, POINTER_AFTER);
    const pages = await verifyPages(ctx, activation, {deploymentUrl: "https://pages.example.com", frontendCommitSha256: "c".repeat(64)});
    const live = await verifyLive(ctx, activation, {liveMatrixSha256: "d".repeat(64), chatProbeBookId: "book-a", chatResponseSha256: "e".repeat(64)});
    await closeRelease(ctx, {plan, target, activation, pages, live});
    expect(JSON.parse(remote.store.get(ctx.activeLockKey)!)).toMatchObject({
      state: "released",
      release_id: "release-1",
      closure: {disposition: "live-verified", plan_sha256: plan.planSha256},
    });
    expect(remote.calls).toContain("release:release-1:live-verified");
  });

  it("uploads through the Worker upload contract, carrying the plan the lock was taken for", async () => {
    const remote = new MemoryRemote();
    const ctx = context(remote);
    const plan = await persistPlan(ctx, entries(), identity());
    await acquireLock(ctx, plan);
    await applyInventory(ctx, plan, entries());
    expect(remote.calls).toContain(`upload:${plan.planSha256.slice(0, 8)}:2`);
  });
});
