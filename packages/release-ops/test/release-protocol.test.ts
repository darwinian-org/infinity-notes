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
    expect(pointer.state).toBe("free");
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
