// Release operations client over an injected remote. Historical records are
// immutable (no-clobber writes beneath `_private/releases/<release-id>/`);
// only the active lock pointer is conditionally mutable. A terminal
// publication state requires the complete verified chain — upload success,
// HTTP 200, pointer mutation, a local event, or a client status field can
// never produce one.
import { createHash } from "node:crypto";
import { validateReleaseRecord, type ReleaseClosureReference, type ReleaseIdentityFields, type UploadPlanPayload } from "./contracts.ts";
import { type InventoryEntry } from "./artifact-builder.ts";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");

/** The Worker's plan digest: JSON.stringify of the upload plan, key order as sent. */
export const workerPlanSha256 = (uploadPlan: UploadPlanPayload): string => sha256(JSON.stringify(uploadPlan));

export interface ReleaseRemote {
  /** Conditional write: resolves false when the key already exists. */
  putIfAbsent(key: string, value: string): Promise<boolean>;
  /** Conditional pointer replace: resolves false when the expected value mismatches. */
  compareAndSwapPointer(key: string, expected: string | null, next: string): Promise<boolean>;
  get(key: string): Promise<string | null>;
  /** Upload object bytes (the apply phase). Binary content is passed through
   * unchanged; re-encoding it as text would corrupt non-UTF-8 assets. */
  put(key: string, value: string | Uint8Array): Promise<void>;
  /** Keys under a prefix, so a mutation count is measured rather than asserted. */
  listKeys(prefix: string): Promise<string[]>;
  /** A pointer read that also yields its etag, for restored-pointer evidence. */
  getWithEtag(key: string): Promise<{body: string; etag: string} | null>;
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
  pointerKey: string;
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
  const options = kind === "release/plan" && payload.upload_plan
    ? {uploadPlanDigest: workerPlanSha256(payload.upload_plan as UploadPlanPayload)}
    : {};
  const {problems} = validateReleaseRecord(record, options);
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

export interface LocalReleasePlan {
  status: "planned";
  planSha256: string;
  entries: InventoryEntry[];
  identity: ReleaseIdentityFields;
  pointerKey: string;
  expectedPointer: string | null;
}

// Phase 0: plan locally and purely. Nothing is written; the observation of
// the pointer is carried forward so begin can refuse on drift.
export async function planRelease(
  _context: ReleaseOperationContext,
  entries: InventoryEntry[],
  identity: ReleaseIdentityFields,
  observation: {pointerKey: string; expectedPointer: string | null},
): Promise<LocalReleasePlan> {
  return {
    status: "planned",
    planSha256: workerPlanSha256(identity.upload_plan),
    entries: [...entries],
    identity,
    pointerKey: observation.pointerKey,
    expectedPointer: observation.expectedPointer,
  };
}

// Begin: re-observe the pointer, refuse if it moved since planning, then
// persist the plan and take the lock. A refusal leaves no record behind.
export async function beginRelease(
  context: ReleaseOperationContext,
  local: LocalReleasePlan,
): Promise<{local: LocalReleasePlan; plan: PersistedPlan; lock: AcquiredLock}> {
  const current = await context.remote.get(local.pointerKey);
  if (current !== local.expectedPointer) {
    fail("remote-drift", "release begin refused: active pointer drifted after planning");
  }
  const plan = await persistPlan(context, local.entries, local.identity);
  if (plan.planSha256 !== local.planSha256) {
    fail("plan-drift", "persisted plan differs from reviewed local plan");
  }
  const lock = await acquireLock(context, plan);
  return {local, plan, lock};
}

// Phase 1: persist the immutable plan and read it back through protected
// inspection. The plan is the anchor every later record hash-binds to.
export async function persistPlan(
  context: ReleaseOperationContext,
  entries: InventoryEntry[],
  identity: ReleaseIdentityFields,
): Promise<PersistedPlan> {
  // plan_sha256 is the Worker's digest of the upload plan, so the lock, the
  // upload route, and this record bind one digest; the entries-only digest
  // lives inside the release identity as inventory_sha256.
  const planSha256 = workerPlanSha256(identity.upload_plan);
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

// Only this run's own lock may be freed; the swap compares against the
// verified held value so a lock another run has since taken survives.
async function releaseOwnLock(context: ReleaseOperationContext, planSha256: string): Promise<void> {
  const heldLock = await context.remote.get(context.activeLockKey);
  if (heldLock === null || !lockHeldBy(heldLock, context.releaseId, planSha256)) {
    fail("lock-not-held", "this release does not hold the active lock");
  }
  const released = await context.remote.compareAndSwapPointer(
    context.activeLockKey,
    heldLock,
    serialize({state: "free", last_closed_release: context.releaseId}),
  );
  if (!released) fail("lock-release-failed", "could not release the active lock pointer");
}

async function storedPlanRecord(context: ReleaseOperationContext, plan: PersistedPlan): Promise<Record<string, unknown>> {
  const body = await context.remote.get(recordKey(context.releasesRoot, context.releaseId, "release/plan"));
  if (body === null || sha256(body) !== plan.recordSha256) {
    fail("plan-missing", "the persisted plan record is missing or does not match");
  }
  const {record} = validateReleaseRecord(JSON.parse(body));
  if (record === null) fail("plan-invalid", "the persisted plan record is invalid");
  return record;
}

const rollbackClosure = (
  context: ReleaseOperationContext,
  planSha256: string,
  rollbackRecordSha256: string,
  closureRecordSha256: string,
  topology: "abort-before-apply" | "post-activation",
): ClosedRelease => ({
  releaseId: context.releaseId,
  planSha256,
  targetVerificationSha256: "",
  activationSha256: "",
  resolvedRoutingSha256: "",
  resolvedCatalogSha256: "",
  pagesVerificationSha256: "",
  liveOrRollbackVerificationSha256: rollbackRecordSha256,
  closureSha256: closureRecordSha256,
  disposition: "rollback-verified",
  topology,
});

// Rollback topology 1: nothing was applied. The mutation count is measured
// against the plan's target prefix on the remote; a non-zero count means this
// topology does not describe what happened and the abort is refused.
export async function abortBeforeApply(
  context: ReleaseOperationContext,
  begun: {plan: PersistedPlan; lock: AcquiredLock},
): Promise<ClosedRelease> {
  const planRecord = await storedPlanRecord(context, begun.plan);
  const targetPrefix = String(planRecord.target_prefix);
  const mutated = await context.remote.listKeys(`${targetPrefix}/`);
  if (mutated.length !== 0) {
    fail("abort-after-mutation", `abort-before-apply requires zero target mutation; found ${mutated.length} object(s)`);
  }
  const pointer = await context.remote.get(context.pointerKey);
  if (pointer === null) fail("pointer-missing", "cannot abort without observing the active pointer");
  const rollback = await appendRecord(context, "release/rollback-verification", [begun.plan.recordSha256], {
    topology: "abort-before-apply",
    plan_sha256: begun.plan.planSha256,
    restored_pointer_sha256: sha256(pointer),
    target_mutation_count: 0,
  });
  const closure = await appendRecord(context, "release/closure", [rollback.recordSha256], {
    plan_sha256: begun.plan.planSha256,
    rollback_verification_sha256: rollback.recordSha256,
    disposition: "rollback-verified",
    topology: "abort-before-apply",
  });
  await releaseOwnLock(context, begun.plan.planSha256);
  return rollbackClosure(context, begun.plan.planSha256, rollback.recordSha256, closure.recordSha256, "abort-before-apply");
}

// Rollback topology 2: the layer was activated. Ownership is checked before
// the pointer is touched; the previous pointer is restored by conditional
// swap; uploaded objects are retained. The restored pointer's digest and etag
// are recorded so a resume can verify exactly what routing is live.
export async function rollbackAfterActivation(
  context: ReleaseOperationContext,
  state: {plan: PersistedPlan; activation: Activated; previousPointer: string},
): Promise<ClosedRelease> {
  const heldLock = await context.remote.get(context.activeLockKey);
  if (heldLock === null || !lockHeldBy(heldLock, context.releaseId, state.plan.planSha256)) {
    fail("lock-not-held", "rollback requires this release to hold the active lock");
  }
  const current = await context.remote.getWithEtag(context.pointerKey);
  if (current === null) fail("pointer-missing", "cannot roll back without observing the active pointer");
  if (current.body !== state.previousPointer) {
    const restored = await context.remote.compareAndSwapPointer(context.pointerKey, current.body, state.previousPointer);
    if (!restored) fail("pointer-drift", "active pointer changed while rolling back");
  }
  const after = await context.remote.getWithEtag(context.pointerKey);
  if (after === null || after.body !== state.previousPointer) {
    fail("rollback-unverified", "the restored pointer could not be read back");
  }
  const rollback = await appendRecord(context, "release/rollback-verification", [state.activation.activationRecordSha256], {
    topology: "post-activation",
    plan_sha256: state.plan.planSha256,
    activation_sha256: state.activation.activationRecordSha256,
    restored_pointer_sha256: sha256(state.previousPointer),
    restored_pointer_etag: after.etag,
  });
  const closure = await appendRecord(context, "release/closure", [rollback.recordSha256], {
    plan_sha256: state.plan.planSha256,
    rollback_verification_sha256: rollback.recordSha256,
    disposition: "rollback-verified",
    topology: "post-activation",
  });
  await releaseOwnLock(context, state.plan.planSha256);
  return rollbackClosure(context, state.plan.planSha256, rollback.recordSha256, closure.recordSha256, "post-activation");
}

// Reconstruct the exact closure from immutable remote records — the only
// basis on which BookOps may project a terminal publication state.
export async function reconstructClosure(
  remote: ReleaseRemote,
  releasesRoot: string,
  releaseId: string,
): Promise<ReleaseClosureReference> {
  type Loaded = {record: Record<string, unknown>; sha256: string};
  const load = async (kind: string, required: boolean): Promise<Loaded | null> => {
    const body = await remote.get(recordKey(releasesRoot, releaseId, kind));
    if (body === null) {
      if (required) fail("chain-incomplete", `release ${releaseId} is missing ${kind}`);
      return null;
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
    return {record, sha256: sha256(body)};
  };

  // The terminal record decides which chain shape is required.
  const closure = await load("release/closure", false);
  if (closure === null) {
    const preChain = await load("release/pre-chain", false);
    if (preChain === null) {
      // No terminal record: name the first missing link of the live chain so
      // an operator sees exactly where the release stopped.
      for (const kind of ["release/plan", "release/target-verification", "release/activation", "release/pages-verification", "release/live-verification"]) {
        if (await remote.get(recordKey(releasesRoot, releaseId, kind)) === null) {
          fail("chain-incomplete", `release ${releaseId} is missing ${kind}`);
        }
      }
      fail("chain-incomplete", `release ${releaseId} is missing release/closure`);
    }
    if (preChain.record.predecessor_sha256s && (preChain.record.predecessor_sha256s as unknown[]).length !== 0) {
      fail("chain-predecessor", `release ${releaseId} pre-chain record must not claim predecessors`);
    }
    // Grandfathered: recognized history, never a verified closure.
    return {
      releaseId, planSha256: "", targetVerificationSha256: "", activationSha256: "",
      resolvedRoutingSha256: "", resolvedCatalogSha256: "", pagesVerificationSha256: "",
      liveOrRollbackVerificationSha256: "", closureSha256: preChain.sha256, disposition: "pre-chain",
    };
  }

  const disposition = closure.record.disposition;
  const topology = closure.record.topology as "abort-before-apply" | "post-activation" | undefined;
  const kinds: string[] = disposition === "live-verified"
    ? ["release/plan", "release/target-verification", "release/activation", "release/pages-verification", "release/live-verification"]
    : topology === "abort-before-apply"
      ? ["release/plan", "release/rollback-verification"]
      : ["release/plan", "release/target-verification", "release/activation", "release/rollback-verification"];
  const loaded: Record<string, Loaded> = {"release/closure": closure};
  for (const kind of kinds) loaded[kind] = (await load(kind, true))!;
  const digest = (kind: string) => loaded[kind]!.sha256;
  const record = (kind: string) => loaded[kind]!.record;

  // Recompute the hash graph for this topology rather than trusting the links.
  const expectedPredecessors: Record<string, string[]> = disposition === "live-verified"
    ? {
        "release/plan": [],
        "release/target-verification": [digest("release/plan")],
        "release/activation": [digest("release/target-verification")],
        "release/pages-verification": [digest("release/activation")],
        "release/live-verification": [digest("release/activation")],
        "release/closure": [digest("release/pages-verification"), digest("release/live-verification")],
      }
    : topology === "abort-before-apply"
      ? {
          "release/plan": [],
          "release/rollback-verification": [digest("release/plan")],
          "release/closure": [digest("release/rollback-verification")],
        }
      : {
          "release/plan": [],
          "release/target-verification": [digest("release/plan")],
          "release/activation": [digest("release/target-verification")],
          "release/rollback-verification": [digest("release/activation")],
          "release/closure": [digest("release/rollback-verification")],
        };
  for (const kind of Object.keys(expectedPredecessors)) {
    if (JSON.stringify(record(kind).predecessor_sha256s) !== JSON.stringify(expectedPredecessors[kind])) {
      fail("chain-predecessor", `release ${releaseId} ${kind} does not follow the records it claims`);
    }
  }

  // The closure names the digests it closes over; each must match the record
  // actually present in this chain.
  const bindings: [string, unknown, string][] = [["plan_sha256", closure.record.plan_sha256, String(record("release/plan").plan_sha256)]];
  if (disposition === "live-verified") {
    bindings.push(
      ["target_verification_sha256", closure.record.target_verification_sha256, digest("release/target-verification")],
      ["activation_sha256", closure.record.activation_sha256, digest("release/activation")],
      ["pages_verification_sha256", closure.record.pages_verification_sha256, digest("release/pages-verification")],
      ["live_verification_sha256", closure.record.live_verification_sha256, digest("release/live-verification")],
    );
  } else {
    const rollback = record("release/rollback-verification");
    bindings.push(
      ["rollback_verification_sha256", closure.record.rollback_verification_sha256, digest("release/rollback-verification")],
      ["rollback.plan_sha256", rollback.plan_sha256, String(record("release/plan").plan_sha256)],
    );
    if (rollback.topology !== topology) {
      fail("chain-topology", `release ${releaseId} closure topology does not match its rollback record`);
    }
    if (topology === "post-activation") {
      bindings.push(["rollback.activation_sha256", rollback.activation_sha256, digest("release/activation")]);
    }
  }
  for (const [field, recorded, expected] of bindings) {
    if (String(recorded) !== expected) {
      fail("chain-closure-binding", `release ${releaseId} closure ${field} does not match the stored record`);
    }
  }

  const c = closure.record;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const reference: ReleaseClosureReference = {
    releaseId,
    planSha256: str(c.plan_sha256),
    targetVerificationSha256: str(c.target_verification_sha256),
    activationSha256: str(c.activation_sha256),
    resolvedRoutingSha256: str(c.resolved_routing_sha256),
    resolvedCatalogSha256: str(c.resolved_catalog_sha256),
    pagesVerificationSha256: str(c.pages_verification_sha256),
    liveOrRollbackVerificationSha256: disposition === "live-verified" ? str(c.live_verification_sha256) : str(c.rollback_verification_sha256),
    closureSha256: closure.sha256,
    disposition: disposition as "live-verified" | "rollback-verified",
  };
  // The topology is only present on a rollback closure; an optional property
  // must be absent rather than explicitly undefined.
  if (disposition === "rollback-verified" && topology !== undefined) reference.topology = topology;
  return reference;
}
