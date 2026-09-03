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
  /** Keys under a prefix, so a mutation count is measured rather than asserted. */
  listKeys(prefix: string): Promise<string[]>;
  /** A pointer read that also yields its etag, for restored-pointer evidence. */
  getWithEtag(key: string): Promise<{body: string; etag: string} | null>;
  /** Per-object digests of actual stored bytes under a prefix (the Worker's own read). */
  inventory(prefix: string): Promise<Array<{key: string; bytes: number; sha256: string}>>;
  /** The apply phase: bytes are passed through unchanged with the plan they belong to. */
  upload(plan: {upload_plan: unknown; plan_sha256: string}, files: Array<{key: string; bytes: Uint8Array}>): Promise<{uploaded: number; remaining: number}>;
  /** Takes the Worker's lock for this exact plan; false when another plan holds it. */
  acquireLock(lock: WorkerLock): Promise<boolean>;
  /** Releases this run's lock with its closure disposition; false when not held by this plan. */
  releaseLock(lock: WorkerLock, closure: {disposition: string; plan_sha256: string}): Promise<boolean>;
  /** Activates a pointer under the held lock; yields the new pointer etag. */
  activate(pointer: unknown, lock: WorkerLock): Promise<{etag: string}>;
  /** Restores the pointer the lock was taken against; yields its etag. */
  restorePointer(previousPointer: string, lock: WorkerLock): Promise<{etag: string}>;
}

/** The exact lock the Worker parses; composed from the persisted plan record. */
export interface WorkerLock {
  schema_version: 1;
  release_id: string;
  target_prefix: string;
  manifest_sha256: string;
  pointer_before_sha256: string;
  pointer_before_etag: string;
  plan_sha256: string;
  source_provenance: unknown;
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
  // The Worker admits a plan record only under the lock for that exact plan,
  // so the lock is taken first from the local identity; the record persisted
  // next is the one the lock names. A persist failure leaves the lock held for
  // this plan; a rerun with the same plan re-acquires it idempotently.
  const lock = await acquireWorkerLock(context, lockFromIdentity(context, local.identity, local.planSha256));
  const plan = await persistPlan(context, local.entries, local.identity);
  if (plan.planSha256 !== local.planSha256) {
    fail("plan-drift", "persisted plan differs from reviewed local plan");
  }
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
  return acquireWorkerLock(context, await lockForPlan(context, plan));
}

async function acquireWorkerLock(context: ReleaseOperationContext, lock: WorkerLock): Promise<AcquiredLock> {
  const current = await context.remote.get(context.activeLockKey);
  const acquired = await context.remote.acquireLock(lock);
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
  return {lockPointer: serialize({...lock, state: "held"})};
}

/**
 * The Worker's lock is composed from what was persisted, never from local
 * state, so the lock always describes the plan record the chain binds.
 */
export async function lockForPlan(context: ReleaseOperationContext, plan: PersistedPlan): Promise<WorkerLock> {
  const record = await storedPlanRecord(context, plan);
  return lockFromIdentity(context, {
    target_prefix: String(record.target_prefix),
    manifest_sha256: String(record.manifest_sha256),
    pointer_before_sha256: String(record.pointer_before_sha256),
    pointer_before_etag: String(record.pointer_before_etag),
    source_provenance: record.source_provenance,
  }, plan.planSha256);
}

function lockFromIdentity(
  context: ReleaseOperationContext,
  identity: {target_prefix: string; manifest_sha256: string; pointer_before_sha256: string; pointer_before_etag: string; source_provenance: unknown},
  planSha256: string,
): WorkerLock {
  return {
    schema_version: 1,
    release_id: context.releaseId,
    target_prefix: identity.target_prefix,
    manifest_sha256: identity.manifest_sha256,
    pointer_before_sha256: identity.pointer_before_sha256,
    pointer_before_etag: identity.pointer_before_etag,
    plan_sha256: planSha256,
    source_provenance: identity.source_provenance,
  };
}

/** The runner's target-verification digest over the Worker's per-object digests. */
export function targetInventorySha256(entries: Array<{key: string; sha256: string}>): string {
  const hash = createHash("sha256");
  for (const entry of [...entries].sort((a, b) => a.key.localeCompare(b.key))) {
    hash.update(entry.key, "utf8"); hash.update("\0");
    hash.update(entry.sha256, "utf8"); hash.update("\0");
  }
  return hash.digest("hex");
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
  const record = await storedPlanRecord(context, plan);
  // Buffers are passed through as bytes; converting them to a string would
  // re-encode every byte above 0x7F and corrupt the asset.
  const files = entries.map((entry) => ({
    key: entry.key,
    bytes: typeof entry.content === "string" ? new TextEncoder().encode(entry.content) : new Uint8Array(entry.content),
  }));
  const result = await context.remote.upload({upload_plan: record.upload_plan, plan_sha256: plan.planSha256}, files);
  if (result.remaining !== 0) {
    fail("apply-incomplete", `${result.remaining} planned object(s) are still missing after upload`);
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
  const resolvedRouting = {schema_version: 1, book_to_prefix: resolved.routing};
  const resolvedCatalog = {schema_version: 1, books: resolved.catalog.books};
  const routingBody = serialize(resolvedRouting);
  const catalogBody = serialize(resolvedCatalog);
  const {recordSha256: activationRecordSha256} = await appendRecord(context, "release/activation", [target.recordSha256], {
    pointer_after_sha256: pointerAfter.sha256,
    pointer_after_etag: pointerAfter.etag,
    plan_sha256: plan.planSha256,
    target_verification_sha256: target.recordSha256,
    resolved_routing: resolvedRouting,
    resolved_routing_sha256: sha256(routingBody),
    resolved_catalog: resolvedCatalog,
    resolved_catalog_sha256: sha256(catalogBody),
  });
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
  await releaseOwnLock(context, chain.plan, "live-verified");
  return closureReference;
}

// Only this run's own lock may be freed; the swap compares against the
// verified held value so a lock another run has since taken survives.
async function releaseOwnLock(
  context: ReleaseOperationContext,
  plan: PersistedPlan,
  disposition: "live-verified" | "rollback-verified",
): Promise<void> {
  const heldLock = await context.remote.get(context.activeLockKey);
  if (heldLock === null || !lockHeldBy(heldLock, context.releaseId, plan.planSha256)) {
    fail("lock-not-held", "this release does not hold the active lock");
  }
  const lock = await lockForPlan(context, plan);
  const released = await context.remote.releaseLock(lock, {disposition, plan_sha256: plan.planSha256});
  if (!released) fail("lock-release-failed", "could not release the active lock");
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
  topology: "abort-before-apply" | "post-activation" | "abandon-after-partial-apply",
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
  await releaseOwnLock(context, begun.plan, "rollback-verified");
  return rollbackClosure(context, begun.plan.planSha256, rollback.recordSha256, closure.recordSha256, "abort-before-apply");
}

// Rollback topology 3: uploads started, the release never went live, and the
// operator stops. The count is measured, never asserted; the objects stay
// because release layers are never deleted.
export async function abandonAfterPartialApply(
  context: ReleaseOperationContext,
  begun: {plan: PersistedPlan; lock: AcquiredLock},
): Promise<ClosedRelease> {
  const planRecord = await storedPlanRecord(context, begun.plan);
  const targetPrefix = String(planRecord.target_prefix);
  const held = await context.remote.get(context.activeLockKey);
  if (held === null || !lockHeldBy(held, context.releaseId, begun.plan.planSha256)) {
    fail("lock-not-held", "abandonment requires this release to hold the active lock");
  }
  const mutated = await context.remote.listKeys(`${targetPrefix}/`);
  if (mutated.length === 0) {
    fail("abandon-nothing-applied", "no object exists under the target prefix; this is an abort-before-apply");
  }
  const pointer = await context.remote.get(context.pointerKey);
  if (pointer === null) fail("pointer-missing", "cannot abandon without observing the active pointer");
  const rollback = await appendRecord(context, "release/rollback-verification", [begun.plan.recordSha256], {
    topology: "abandon-after-partial-apply",
    plan_sha256: begun.plan.planSha256,
    restored_pointer_sha256: sha256(pointer),
    target_mutation_count: mutated.length,
    objects_retained: true,
  });
  const closure = await appendRecord(context, "release/closure", [rollback.recordSha256], {
    plan_sha256: begun.plan.planSha256,
    rollback_verification_sha256: rollback.recordSha256,
    disposition: "rollback-verified",
    topology: "abandon-after-partial-apply",
  });
  await releaseOwnLock(context, begun.plan, "rollback-verified");
  return rollbackClosure(context, begun.plan.planSha256, rollback.recordSha256, closure.recordSha256, "abandon-after-partial-apply");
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
  const lock = await lockForPlan(context, state.plan);
  await context.remote.restorePointer(state.previousPointer, lock);
  // Read it back: the record binds what is actually live, not what was asked for.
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
  await releaseOwnLock(context, state.plan, "rollback-verified");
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
  const topology = closure.record.topology as "abort-before-apply" | "post-activation" | "abandon-after-partial-apply" | undefined;
  // Abandonment shares the abort graph: plan → rollback → closure, nothing activated.
  const abortShaped = topology === "abort-before-apply" || topology === "abandon-after-partial-apply";
  const kinds: string[] = disposition === "live-verified"
    ? ["release/plan", "release/target-verification", "release/activation", "release/pages-verification", "release/live-verification"]
    : abortShaped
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
    : abortShaped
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
