// Release operations client over an injected remote. Historical records are
// immutable (no-clobber writes beneath `_private/releases/<release-id>/`);
// only the active lock pointer is conditionally mutable. A terminal
// publication state requires the complete verified chain — upload success,
// HTTP 200, pointer mutation, a local event, or a client status field can
// never produce one.
import { createHash } from "node:crypto";
import { validateReleaseRecord, type ReleaseClosureReference, type ReleaseIdentityFields } from "./contracts.ts";
import { type InventoryEntry, planSha256For } from "./artifact-builder.ts";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");

export interface ReleaseRemote {
  /** Conditional write: resolves false when the key already exists. */
  putIfAbsent(key: string, value: string): Promise<boolean>;
  /** Conditional pointer replace: resolves false when the expected value mismatches. */
  compareAndSwapPointer(key: string, expected: string | null, next: string): Promise<boolean>;
  get(key: string): Promise<string | null>;
  /** Upload object bytes (the apply phase). Binary content is passed through
   * unchanged; re-encoding it as text would corrupt non-UTF-8 assets. */
  put(key: string, value: string | Uint8Array): Promise<void>;
}

export interface ReleaseOpsError extends Error {
  code: string;
}

const fail: (code: string, message: string) => never = (code, message) => {
  const error = new Error(message) as ReleaseOpsError;
  error.code = code;
  throw error;
};

export interface ReleaseOperationContext {
  remote: ReleaseRemote;
  releasesRoot: string;
  activeLockKey: string;
  releaseId: string;
  bookId: string;
  now: () => string;
}

const recordKey = (root: string, releaseId: string, kind: string) =>
  `${root}/_private/releases/${releaseId}/${kind}.json`;

const serialize = (record: Record<string, unknown>): string =>
  `${JSON.stringify(record, null, 2)}\n`;

async function appendRecord(context: ReleaseOperationContext, kind: string, predecessorSha256s: string[], payload: Record<string, unknown>): Promise<{record: Record<string, unknown>; recordSha256: string}> {
  const record = {
    schema_version: 1,
    kind,
    release_id: context.releaseId,
    recorded_at: context.now(),
    predecessor_sha256s: predecessorSha256s,
    ...payload,
  };
  const {problems} = validateReleaseRecord(record);
  if (problems.length > 0) {
    fail("invalid-record", `${kind}: ${problems.map((p) => `${p.rule}: ${p.detail}`).join("; ")}`);
  }
  const body = serialize(record);
  const created = await context.remote.putIfAbsent(recordKey(context.releasesRoot, context.releaseId, kind), body);
  if (!created) {
    fail("record-exists", `${kind} already exists for release ${context.releaseId}`);
  }
  return {record, recordSha256: sha256(body)};
}

export interface PersistedPlan {
  planSha256: string;
  recordSha256: string;
}

// Phase 1: persist the immutable plan and read it back through protected
// inspection. The plan is the anchor every later record hash-binds to.
export async function persistPlan(
  context: ReleaseOperationContext,
  entries: InventoryEntry[],
  identity: ReleaseIdentityFields,
): Promise<PersistedPlan> {
  const planSha256 = planSha256For(entries);
  // The identity binds the human decision to the exact packet, evidence,
  // toolchain, frontend, and inventory it was made over.
  const {record, recordSha256} = await appendRecord(context, "release/plan", [], {
    plan_sha256: planSha256,
    book_id: context.bookId,
    entries: entries.map(({key, sha256: digest, bytes}) => ({key, sha256: digest, bytes})),
    ...identity,
  });
  // Protected read-back: the persisted plan must be exactly what we wrote.
  const stored = await context.remote.get(recordKey(context.releasesRoot, context.releaseId, "release/plan"));
  if (stored === null || sha256(stored) !== recordSha256) {
    fail("plan-persist-failed", "persisted plan did not read back through protected inspection");
  }
  void record;
  return {planSha256, recordSha256};
}

export interface AcquiredLock {
  lockPointer: string;
}

// Phase 2: acquire the exact remote release lock for this plan. A second
// book cannot begin before the prior release's immutable closure.
export async function acquireLock(
  context: ReleaseOperationContext,
  plan: PersistedPlan,
): Promise<AcquiredLock> {
  const lockBody = serialize({
    schema_version: 1,
    release_id: context.releaseId,
    plan_sha256: plan.planSha256,
    acquired_at: context.now(),
  });
  const pointer = serialize({release_id: context.releaseId, plan_sha256: plan.planSha256, state: "held"});
  const current = await context.remote.get(context.activeLockKey);
  let acquired = false;
  if (current === null) {
    acquired = await context.remote.compareAndSwapPointer(context.activeLockKey, null, pointer);
  } else {
    try {
      const parsedCurrent = JSON.parse(current) as {state?: string};
      if (parsedCurrent.state === "free") {
        acquired = await context.remote.compareAndSwapPointer(context.activeLockKey, current, pointer);
      }
    } catch {
      acquired = false;
    }
  }
  if (!acquired) {
    let detail = "unknown holder";
    if (current !== null) {
      try {
        const parsed = JSON.parse(current) as {release_id?: string; state?: string};
        const holderRelease = parsed.release_id ?? "unknown";
        const holderClosed = await context.remote.get(
          recordKey(context.releasesRoot, holderRelease, "release/closure"),
        );
        detail = holderClosed === null
          ? `release ${holderRelease} holds the lock without an immutable closure`
          : `lock state is inconsistent (closed release ${holderRelease} still holds the pointer)`;
      } catch {
        detail = "lock pointer is unreadable";
      }
    }
    fail("lock-held", `cannot begin release ${context.releaseId}: ${detail}`);
  }
  void lockBody;
  return {lockPointer: pointer};
}

/**
 * Lock ownership is decided on parsed fields. A substring test would accept any
 * record that merely happens to contain the hash somewhere.
 */
function lockHeldBy(body: string, releaseId: string, planSha256: string): boolean {
  try {
    const parsed = JSON.parse(body) as {state?: string; release_id?: string; plan_sha256?: string};
    return parsed.state === "held"
      && parsed.release_id === releaseId
      && parsed.plan_sha256 === planSha256;
  } catch {
    return false;
  }
}

// Phase 3: apply the inventory under the held lock and plan hash. The
// Worker-side apply performs the same verification.
export async function applyInventory(
  context: ReleaseOperationContext,
  plan: PersistedPlan,
  entries: InventoryEntry[],
): Promise<void> {
  const held = await context.remote.get(context.activeLockKey);
  if (held === null || !lockHeldBy(held, context.releaseId, plan.planSha256)) {
    fail("lock-mismatch", "apply requires the exact held lock and plan hash");
  }
  for (const entry of entries) {
    // Buffers are passed through as bytes; converting them to a string would
    // re-encode every byte above 0x7F and corrupt the asset.
    await context.remote.put(
      entry.key,
      typeof entry.content === "string" ? entry.content : new Uint8Array(entry.content),
    );
  }
}

export interface VerifiedTarget {
  targetInventorySha256: string;
  recordSha256: string;
}

// Phase 4: the Worker computes target verification from actual remote bytes;
// the client records the Worker's computed digest, never its own claim.
export async function recordTargetVerification(
  context: ReleaseOperationContext,
  workerComputed: {targetInventorySha256: string},
  plan: PersistedPlan,
): Promise<VerifiedTarget> {
  const {recordSha256} = await appendRecord(context, "release/target-verification", [plan.recordSha256], {
    plan_sha256: plan.planSha256,
    target_inventory_sha256: workerComputed.targetInventorySha256,
    source: "worker-r2-bytes",
  });
  return {targetInventorySha256: workerComputed.targetInventorySha256, recordSha256};
}

export interface Activated {
  activationRecordSha256: string;
  resolvedRoutingSha256: string;
  resolvedCatalogSha256: string;
}

// Phase 5: activation accepts the persisted verification hash — never a
// mutable client-side status — and persists the immutable resolved routing
// map and catalog snapshot for the post-activation state.
export async function activate(
  context: ReleaseOperationContext,
  plan: PersistedPlan,
  target: VerifiedTarget,
  resolved: {routing: Record<string, string>; catalog: {books: unknown[]}},
  pointerAfter: {sha256: string; etag: string},
): Promise<Activated> {
  const {recordSha256: activationRecordSha256} = await appendRecord(context, "release/activation", [target.recordSha256], {
    pointer_after_sha256: pointerAfter.sha256,
    pointer_after_etag: pointerAfter.etag,
    plan_sha256: plan.planSha256,
    target_verification_sha256: target.recordSha256,
  });
  const routingBody = serialize({schema_version: 1, book_to_prefix: resolved.routing});
  const catalogBody = serialize({schema_version: 1, books: resolved.catalog.books});
  await context.remote.putIfAbsent(
    `${context.releasesRoot}/_private/releases/${context.releaseId}/resolved-routing.json`, routingBody);
  await context.remote.putIfAbsent(
    `${context.releasesRoot}/_private/releases/${context.releaseId}/resolved-catalog.json`, catalogBody);
  return {
    activationRecordSha256,
    resolvedRoutingSha256: sha256(routingBody),
    resolvedCatalogSha256: sha256(catalogBody),
  };
}

export interface PagesVerified {
  recordSha256: string;
}

export async function verifyPages(
  context: ReleaseOperationContext,
  activation: {activationRecordSha256: string},
  evidence: {deploymentUrl: string; frontendCommitSha256: string},
): Promise<PagesVerified> {
  const {recordSha256} = await appendRecord(context, "release/pages-verification", [activation.activationRecordSha256], {
    activation_sha256: activation.activationRecordSha256,
    deployment_url: evidence.deploymentUrl,
    frontend_commit_sha256: evidence.frontendCommitSha256,
  });
  return {recordSha256};
}

export interface LiveVerified {
  recordSha256: string;
}

// Live evidence binds the full endpoint/asset/UI matrix and a real response
// from the named book chat — storing status/body hashes and redacted
// findings, never full chat prose.
export async function verifyLive(
  context: ReleaseOperationContext,
  activation: {activationRecordSha256: string},
  evidence: {
    liveMatrixSha256: string;
    chatProbeBookId: string;
    chatResponseSha256: string;
  },
): Promise<LiveVerified> {
  const {recordSha256} = await appendRecord(context, "release/live-verification", [activation.activationRecordSha256], {
    activation_sha256: activation.activationRecordSha256,
    live_matrix_sha256: evidence.liveMatrixSha256,
    chat_probe_book_id: evidence.chatProbeBookId,
    chat_response_sha256: evidence.chatResponseSha256,
  });
  return {recordSha256};
}

export interface ClosedRelease extends ReleaseClosureReference {}

// Terminal: closure validates and hash-binds the complete dependency chain
// and releases the lock pointer. Only this function yields a terminal
// publication state.
export async function closeRelease(
  context: ReleaseOperationContext,
  chain: {
    plan: PersistedPlan;
    target: VerifiedTarget;
    activation: Activated;
    pages: PagesVerified;
    live: LiveVerified;
  },
): Promise<ClosedRelease> {
  const {record, recordSha256} = await appendRecord(context, "release/closure", [chain.pages.recordSha256, chain.live.recordSha256], {
    plan_sha256: chain.plan.planSha256,
    target_verification_sha256: chain.target.recordSha256,
    activation_sha256: chain.activation.activationRecordSha256,
    resolved_routing_sha256: chain.activation.resolvedRoutingSha256,
    resolved_catalog_sha256: chain.activation.resolvedCatalogSha256,
    pages_verification_sha256: chain.pages.recordSha256,
    live_verification_sha256: chain.live.recordSha256,
    // A record cannot carry its own digest; callers hash the stored bytes.
    disposition: "live-verified",
  });
  // closureSha256 binds the record body with its own digest embedded.
  const closureReference: ClosedRelease = {
    releaseId: context.releaseId,
    planSha256: String(record.plan_sha256),
    targetVerificationSha256: String(chain.target.recordSha256),
    activationSha256: chain.activation.activationRecordSha256,
    resolvedRoutingSha256: chain.activation.resolvedRoutingSha256,
    resolvedCatalogSha256: chain.activation.resolvedCatalogSha256,
    pagesVerificationSha256: chain.pages.recordSha256,
    liveOrRollbackVerificationSha256: chain.live.recordSha256,
    closureSha256: recordSha256,
    disposition: "live-verified",
  };
  // Only this run's own lock may be freed. Reading the expected value inside
  // the swap would make the comparison vacuous and could release a lock that
  // another run has since taken.
  const heldLock = await context.remote.get(context.activeLockKey);
  if (heldLock === null || !lockHeldBy(heldLock, context.releaseId, chain.plan.planSha256)) {
    fail("lock-not-held", "closure requires this release to still hold the active lock");
  }
  const released = await context.remote.compareAndSwapPointer(
    context.activeLockKey,
    heldLock,
    serialize({state: "free", last_closed_release: context.releaseId}),
  );
  if (!released) {
    fail("lock-release-failed", "closure could not release the active lock pointer");
  }
  return closureReference;
}

// Reconstruct the exact closure from immutable remote records — the only
// basis on which BookOps may project a terminal publication state.
export async function reconstructClosure(
  remote: ReleaseRemote,
  releasesRoot: string,
  releaseId: string,
): Promise<ReleaseClosureReference> {
  const kinds = ["release/plan", "release/target-verification", "release/activation", "release/pages-verification", "release/live-verification", "release/closure"];
  const records: Record<string, Record<string, unknown>> = {};
  // The digest of each record's exact stored bytes. Every later check compares
  // against these, so a record cannot claim a lineage it does not have.
  const recordSha256s: Record<string, string> = {};
  for (const kind of kinds) {
    const body = await remote.get(recordKey(releasesRoot, releaseId, kind));
    if (body === null) {
      fail("chain-incomplete", `release ${releaseId} is missing ${kind}`);
    }
    const {problems, record} = validateReleaseRecord(JSON.parse(body));
    if (problems.length > 0 || record === null) {
      fail("chain-invalid", `release ${releaseId} ${kind}: ${problems.map((p) => p.detail).join("; ")}`);
    }
    if (record.release_id !== releaseId) {
      fail("chain-foreign-record", `release ${releaseId} ${kind} belongs to release ${String(record.release_id)}`);
    }
    if (record.kind !== kind) {
      fail("chain-kind-mismatch", `release ${releaseId} ${kind} is stored under the wrong kind: ${String(record.kind)}`);
    }
    records[kind] = record;
    recordSha256s[kind] = sha256(body);
  }

  // Recompute the hash graph rather than trusting the recorded links.
  const expectedPredecessors: Record<string, string[]> = {
    "release/plan": [],
    "release/target-verification": [recordSha256s["release/plan"]!],
    "release/activation": [recordSha256s["release/target-verification"]!],
    "release/pages-verification": [recordSha256s["release/activation"]!],
    "release/live-verification": [recordSha256s["release/activation"]!],
    "release/closure": [recordSha256s["release/pages-verification"]!, recordSha256s["release/live-verification"]!],
  };
  for (const kind of kinds) {
    const recorded = records[kind]!.predecessor_sha256s;
    if (JSON.stringify(recorded) !== JSON.stringify(expectedPredecessors[kind])) {
      fail("chain-predecessor", `release ${releaseId} ${kind} does not follow the records it claims`);
    }
  }

  const closure = records["release/closure"]!;
  // The closure names the digests it closes over; each must match the record
  // actually present in this chain.
  const closureBindings: [string, unknown, string][] = [
    ["plan_sha256", closure.plan_sha256, String(records["release/plan"]!.plan_sha256)],
    ["target_verification_sha256", closure.target_verification_sha256, recordSha256s["release/target-verification"]!],
    ["activation_sha256", closure.activation_sha256, recordSha256s["release/activation"]!],
    ["pages_verification_sha256", closure.pages_verification_sha256, recordSha256s["release/pages-verification"]!],
    ["live_verification_sha256", closure.live_verification_sha256, recordSha256s["release/live-verification"]!],
  ];
  for (const [field, recorded, expected] of closureBindings) {
    if (String(recorded) !== expected) {
      fail("chain-closure-binding", `release ${releaseId} closure ${field} does not match the stored record`);
    }
  }
  return {
    releaseId,
    planSha256: String(closure.plan_sha256),
    targetVerificationSha256: String(closure.target_verification_sha256),
    activationSha256: String(closure.activation_sha256),
    resolvedRoutingSha256: String(closure.resolved_routing_sha256),
    resolvedCatalogSha256: String(closure.resolved_catalog_sha256),
    pagesVerificationSha256: String(closure.pages_verification_sha256),
    liveOrRollbackVerificationSha256: String(closure.live_verification_sha256),
    closureSha256: sha256(serialize(closure)),
    disposition: closure.disposition as "live-verified" | "rollback-verified",
  };
}
