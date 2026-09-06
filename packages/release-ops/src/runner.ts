// ABOUTME: The release runner: drives the record chain through the Worker from an approved packet dossier, resumable at every boundary.
// ABOUTME: Truth is the stored records plus re-observed remote state; a crash at any point resumes from the highest record present.
import { createHash } from "node:crypto";
import { recordReleaseIncident } from "../../../scripts/walgit-publish/bookops-events.mjs";
import {
  abandonAfterPartialApply,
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
  type AcquiredLock,
  type Activated,
  type LiveVerified,
  type PagesVerified,
  type PersistedPlan,
  type ReleaseOperationContext,
  type ReleaseRemote,
  type VerifiedTarget,
} from "./client.ts";
import type { ReleaseClosureReference, RollbackTopology } from "./contracts.ts";
import {
  deleteCheckout,
  materializeApprovedPacket,
  planFromCustody,
  type CustodyPlan,
  type Dossier,
  type MaterializedPacket,
  type RemoteEvidence,
} from "./custody.ts";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");

export type Phase = "plan" | "begin" | "apply" | "target-verify" | "activate" | "pages-verify" | "live-verify" | "close";
/** Crash injection points: every phase boundary, plus a crash mid-upload. */
export type CrashPoint = Phase | "apply-partial";

export class CrashInjected extends Error {
  constructor(readonly point: CrashPoint) {
    super(`crash injected after ${point}`);
    this.name = "CrashInjected";
  }
}

export class RunnerError extends Error {
  constructor(readonly code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "RunnerError";
  }
}

export interface RunnerRemote extends ReleaseRemote {
  activeCatalogIds(): Promise<string[]>;
  activeCatalogBooks(): Promise<Array<Record<string, unknown>>>;
}

export interface RunnerInput {
  dossier: Dossier;
  releaseId: string;
  frontendCommit: string;
  validatorCommit: string;
  deploymentUrl: string;
  remote: RunnerRemote;
  releasesRoot: string;
  pointerKey: string;
  custody: Omit<Parameters<typeof materializeApprovedPacket>[0], "dossier">;
  /** Proves the deployed frontend is the bound commit (T9 supplies the marker probe). */
  verifyPages: (input: {deploymentUrl: string; frontendCommit: string}) => Promise<{frontendCommitSha256: string}>;
  /** Proves the live surfaces serve the release (T10 supplies the digests). */
  verifyLive: (input: {slug: string; releaseId: string}) => Promise<{liveMatrixSha256: string; chatProbeBookId: string; chatResponseSha256: string}>;
  bookops: {runtimeRoot: string};
  resumeCommand: string;
  now?: () => string;
  log?: (line: string) => void;
  crashAfter?: CrashPoint;
}

export type RunnerOutcome =
  | {status: "live-verified"; releaseId: string; closure: ReleaseClosureReference; checkout: string}
  | {status: "rollback-verified"; releaseId: string; topology: RollbackTopology; closure: ReleaseClosureReference; checkout: string}
  | {status: "already-closed"; releaseId: string; closure: ReleaseClosureReference}
  | {status: "incident"; releaseId: string; phase: string; error: string; resumeCommand: string; blockerId: string};

type Kind = "plan" | "target" | "activation" | "pages" | "live" | "rollback" | "closure";
const RECORD_KINDS: Record<Kind, string> = {
  plan: "release/plan",
  target: "release/target-verification",
  activation: "release/activation",
  pages: "release/pages-verification",
  live: "release/live-verification",
  rollback: "release/rollback-verification",
  closure: "release/closure",
};
interface StoredRecord { text: string; sha256: string; json: Record<string, unknown> }
type Chain = Partial<Record<Kind, StoredRecord>>;

/** Reads every record for the release and verifies the partial chain's links. */
export async function loadChain(remote: ReleaseRemote, releasesRoot: string, releaseId: string): Promise<Chain> {
  const chain: Chain = {};
  for (const [kind, recordKind] of Object.entries(RECORD_KINDS) as Array<[Kind, string]>) {
    const text = await remote.get(`${releasesRoot}/_private/releases/${releaseId}/${recordKind}.json`);
    if (text === null) continue;
    const json = JSON.parse(text) as Record<string, unknown>;
    if (json.release_id !== releaseId || json.kind !== recordKind) {
      throw new RunnerError("chain-invalid", `${recordKind} record does not identify release ${releaseId}`);
    }
    chain[kind] = {text, sha256: sha256(text), json};
  }
  const predecessors = (kind: Kind): Kind[] => {
    switch (kind) {
      case "plan": return [];
      case "target": return ["plan"];
      case "activation": return ["target"];
      case "pages": case "live": return ["activation"];
      case "rollback": return chain.rollback?.json.topology === "post-activation" ? ["activation"] : ["plan"];
      case "closure": return chain.closure?.json.disposition === "rollback-verified" ? ["rollback"] : ["pages", "live"];
    }
  };
  for (const [kind, record] of Object.entries(chain) as Array<[Kind, StoredRecord]>) {
    const expected = predecessors(kind).map((p) => {
      const found = chain[p];
      if (!found) throw new RunnerError("chain-invalid", `${RECORD_KINDS[kind]} is present without its predecessor ${RECORD_KINDS[p]}`);
      return found.sha256;
    }).sort();
    const actual = [...(record.json.predecessor_sha256s as string[])].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new RunnerError("chain-invalid", `${RECORD_KINDS[kind]} does not bind the stored bytes of its predecessors`);
    }
  }
  return chain;
}

const evidenceFromRecord = (plan: StoredRecord): RemoteEvidence => {
  const uploadPlan = plan.json.upload_plan as {pointerBefore: unknown; activeCatalogIds: string[]; activeCatalogBooks?: unknown};
  return {
    activePointer: uploadPlan.pointerBefore,
    activePointerEtag: String(plan.json.pointer_before_etag),
    activeCatalogIds: uploadPlan.activeCatalogIds,
    // A plan recorded before the served-catalog artifact carries no catalog
    // bodies; recomputing it must fail rather than silently re-derive bytes.
    activeCatalogBooks: Array.isArray(uploadPlan.activeCatalogBooks)
      ? uploadPlan.activeCatalogBooks as Array<Record<string, unknown>>
      : null,
    targetInventory: [],
    bookopsEventIds: [],
  };
};

const observeRemote = async (remote: RunnerRemote, pointerKey: string, targetPrefix: string): Promise<RemoteEvidence> => {
  const pointer = await remote.getWithEtag(pointerKey);
  if (!pointer) throw new RunnerError("pointer-missing", "the active release pointer could not be observed");
  return {
    activePointer: JSON.parse(pointer.body),
    activePointerEtag: pointer.etag,
    activeCatalogIds: await remote.activeCatalogIds(),
    activeCatalogBooks: await remote.activeCatalogBooks(),
    targetInventory: await remote.inventory(targetPrefix),
    bookopsEventIds: [],
  };
};

/** Held by this plan → continue; free or released → take it again for the stored plan; held by another → refuse. */
async function ensureLockHeld(context: ReleaseOperationContext, plan: PersistedPlan): Promise<AcquiredLock> {
  const text = await context.remote.get(context.activeLockKey);
  if (text !== null) {
    const parsed = JSON.parse(text) as {state?: string; release_id?: string; plan_sha256?: string};
    if (parsed.state === "held") {
      if (parsed.release_id === context.releaseId && parsed.plan_sha256 === plan.planSha256) return {lockPointer: text};
      throw new RunnerError("lock-held", `the release lock is held by ${String(parsed.release_id)}`);
    }
  }
  return acquireLock(context, plan);
}

const planFromRecord = (record: StoredRecord): PersistedPlan => ({planSha256: String(record.json.plan_sha256), recordSha256: record.sha256});
const activationFromRecord = (record: StoredRecord): Activated => ({
  activationRecordSha256: record.sha256,
  resolvedRoutingSha256: String(record.json.resolved_routing_sha256),
  resolvedCatalogSha256: String(record.json.resolved_catalog_sha256),
});
/** The message and every cause beneath it, each with its code when it has one. */
export const describeError = (error: unknown): string => {
  const parts: string[] = [];
  for (let current: unknown = error, depth = 0; current !== undefined && current !== null && depth < 10; depth += 1) {
    const text = current instanceof Error ? current.message : String(current);
    const errorCode = current instanceof Error ? (current as Error & {code?: unknown}).code : undefined;
    const code = typeof errorCode === "string" ? ` [${errorCode}]` : "";
    parts.push(depth === 0 ? `${text}${code}` : `caused by: ${text}${code}`);
    current = current instanceof Error ? current.cause : undefined;
  }
  return parts.join("; ");
};
const message = describeError;

export async function runRelease(input: RunnerInput): Promise<RunnerOutcome> {
  const now = input.now ?? (() => new Date().toISOString());
  const log = input.log ?? (() => {});
  const {remote, releasesRoot, pointerKey, releaseId} = input;
  const slug = input.dossier.release_source.slug;
  const targetPrefix = `${releasesRoot}/${releaseId}/books`;
  const context: ReleaseOperationContext = {
    remote, releasesRoot, activeLockKey: `${releasesRoot}/_private/active-release.lock.json`, pointerKey, releaseId, bookId: slug, now,
  };
  const crash = (point: CrashPoint) => { if (input.crashAfter === point) throw new CrashInjected(point); };

  const chain = await loadChain(remote, releasesRoot, releaseId);
  if (chain.closure) {
    log("already closed");
    return {status: "already-closed", releaseId, closure: await reconstructClosure(remote, releasesRoot, releaseId)};
  }
  if (chain.rollback) {
    throw new RunnerError("rollback-incomplete", "a rollback record exists without its closure; finish it with the rollback or abort verb");
  }

  // Custody: the packet is fetched again and proven; the plan is recomputed and
  // must equal the stored plan record when one exists.
  const packet: MaterializedPacket = await materializeApprovedPacket({dossier: input.dossier, ...input.custody});
  let custodyPlan: CustodyPlan;
  try {
    const evidence = chain.plan ? evidenceFromRecord(chain.plan) : await observeRemote(remote, pointerKey, targetPrefix);
    custodyPlan = planFromCustody({
      checkout: packet.checkout, dossier: input.dossier, releaseId,
      frontendCommit: input.frontendCommit, validatorCommit: input.validatorCommit, remote: evidence, releasesRoot,
    });
    if (chain.plan) {
      if (custodyPlan.plan.planSha256 !== chain.plan.json.plan_sha256) {
        throw new RunnerError("plan-mismatch", "the recomputed plan differs from the stored plan record");
      }
      if (custodyPlan.identity.release_identity_sha256 !== chain.plan.json.release_identity_sha256) {
        throw new RunnerError("identity-mismatch", "the recomputed release identity differs from the stored plan record");
      }
    }
  } catch (error) {
    deleteCheckout(packet);
    throw error;
  }
  log(`plan ${custodyPlan.plan.planSha256}: ${custodyPlan.entries.length} object(s) under ${targetPrefix}`);
  crash("plan");

  // Begin: lock first, then the plan record the lock names.
  let plan: PersistedPlan;
  let lock: AcquiredLock;
  if (chain.plan) {
    plan = planFromRecord(chain.plan);
    lock = await ensureLockHeld(context, plan);
    log(`begin: plan record present (${plan.recordSha256}); lock held`);
  } else {
    const observed = await remote.getWithEtag(pointerKey);
    const local = await planRelease(context, custodyPlan.entries, custodyPlan.identity, {pointerKey, expectedPointer: observed?.body ?? null});
    ({plan, lock} = await beginRelease(context, local));
    log(`begin: plan record ${plan.recordSha256}; lock held`);
  }
  crash("begin");

  const incident = (phase: string, error: unknown): RunnerOutcome => {
    const detail = message(error);
    const {blockerId} = recordReleaseIncident({
      runtimeRoot: input.bookops.runtimeRoot, slug, releaseId, phase, error: detail,
      resumeCommand: input.resumeCommand, now: () => new Date(now()),
    });
    log(`incident after ${phase}: ${detail}`);
    log(`lock held; nothing further recorded. Resume with: ${input.resumeCommand}`);
    return {status: "incident", releaseId, phase, error: detail, resumeCommand: input.resumeCommand, blockerId};
  };

  // Apply: only what is missing is uploaded. A failure before the first upload
  // aborts cleanly; a failure after it is an explicit incident.
  let uploadStarted = false;
  try {
    const present = await remote.inventory(targetPrefix);
    const planned = new Map(custodyPlan.entries.map((entry) => [entry.key, entry.sha256]));
    for (const object of present) {
      if (planned.get(object.key) !== object.sha256) throw new RunnerError("target-tampered", `${object.key} under the target prefix is not a planned object`);
    }
    const presentKeys = new Set(present.map((object) => object.key));
    const missing = custodyPlan.entries.filter((entry) => !presentKeys.has(entry.key));
    if (missing.length === 0) {
      log("apply: every planned object is present");
    } else if (input.crashAfter === "apply-partial") {
      uploadStarted = true;
      const first = missing[0]!;
      const bytes = typeof first.content === "string" ? new TextEncoder().encode(first.content) : new Uint8Array(first.content);
      await remote.upload({upload_plan: custodyPlan.identity.upload_plan, plan_sha256: plan.planSha256}, [{key: first.key, bytes}]);
      throw new CrashInjected("apply-partial");
    } else {
      uploadStarted = true;
      await applyInventory(context, plan, missing);
      log(`apply: uploaded ${missing.length} missing object(s)`);
    }
  } catch (error) {
    if (error instanceof CrashInjected) throw error;
    if (!uploadStarted) {
      log(`failure before first upload: ${message(error)}; aborting`);
      const closure = await abortBeforeApply(context, {plan, lock});
      deleteCheckout(packet);
      return {status: "rollback-verified", releaseId, topology: "abort-before-apply", closure, checkout: packet.checkout};
    }
    return incident("apply", error);
  }
  crash("apply");

  // Target verification from the Worker's own read of the stored bytes.
  let target: VerifiedTarget;
  try {
    const inventory = await remote.inventory(targetPrefix);
    const expected = new Map(custodyPlan.plan.expectedInventory.map((entry) => [entry.key, entry.sha256]));
    const exact = inventory.length === expected.size && inventory.every((object) => expected.get(object.key) === object.sha256);
    if (!exact) throw new RunnerError("target-mismatch", "the stored objects do not equal the planned inventory");
    const digest = targetInventorySha256(inventory);
    if (chain.target) {
      if (chain.target.json.target_inventory_sha256 !== digest) throw new RunnerError("target-drift", "the target changed since it was verified");
      target = {targetInventorySha256: digest, recordSha256: chain.target.sha256};
      log("target-verify: record present; target unchanged");
    } else {
      target = await recordTargetVerification(context, {targetInventorySha256: digest}, plan);
      log(`target-verify: ${digest}`);
    }
  } catch (error) {
    if (error instanceof CrashInjected) throw error;
    return incident("target-verify", error);
  }
  crash("target-verify");

  // Activation: advance the pointer unless it already shows this layer, then record what is live.
  let activation: Activated;
  try {
    const layer = {release_id: releaseId, prefix: targetPrefix, manifest_sha256: custodyPlan.plan.manifestSha256};
    const showsLayer = async () => {
      const current = await remote.getWithEtag(pointerKey);
      if (!current) throw new RunnerError("pointer-missing", "the active release pointer could not be observed");
      const last = (JSON.parse(current.body) as {layers?: Array<Record<string, unknown>>}).layers?.at(-1);
      return {current, live: !!last && last.release_id === layer.release_id && last.prefix === layer.prefix && last.manifest_sha256 === layer.manifest_sha256};
    };
    if (chain.activation) {
      if (!(await showsLayer()).live) throw new RunnerError("pointer-drift", "activation is recorded but the pointer no longer shows this release");
      activation = activationFromRecord(chain.activation);
      log("activate: record present; pointer shows this release");
    } else {
      const observed = await showsLayer();
      if (!observed.live) {
        const pointerBefore = custodyPlan.plan.pointerBefore as {layers: unknown[]};
        // The plan holds the stable pointer (book_index projected out); the
        // live index is carried forward and this release's routing added,
        // so the Worker resolves every indexed book without a layer walk.
        const liveIndex = (JSON.parse(observed.current.body) as {book_index?: Record<string, string>}).book_index ?? {};
        await remote.activate(
          {...pointerBefore, layers: [...pointerBefore.layers, layer], book_index: {...liveIndex, [slug]: targetPrefix}},
          await lockForPlan(context, plan),
        );
        log("activate: pointer advanced");
      }
      const {current} = await showsLayer();
      const catalog = JSON.parse(String(custodyPlan.entries.find((entry) => entry.key === `${targetPrefix}/_catalog.json`)!.content)) as {books: unknown[]};
      activation = await activate(context, plan, target, {routing: {[slug]: targetPrefix}, catalog}, {sha256: sha256(current.body), etag: current.etag});
      log(`activate: recorded ${activation.activationRecordSha256}`);
    }
  } catch (error) {
    if (error instanceof CrashInjected) throw error;
    return incident("activate", error);
  }
  crash("activate");

  // After activation, a verification failure rolls the pointer back through the Worker.
  const previousPointer = JSON.stringify(custodyPlan.plan.pointerBefore);
  const rollback = async (reason: string): Promise<RunnerOutcome> => {
    log(`rolling back after activation: ${reason}`);
    const closure = await rollbackAfterActivation(context, {plan, activation, previousPointer});
    deleteCheckout(packet);
    return {status: "rollback-verified", releaseId, topology: "post-activation", closure, checkout: packet.checkout};
  };

  let pages: PagesVerified;
  if (chain.pages) {
    pages = {recordSha256: chain.pages.sha256};
    log("pages-verify: record present");
  } else {
    try {
      const evidence = await input.verifyPages({deploymentUrl: input.deploymentUrl, frontendCommit: input.frontendCommit});
      pages = await verifyPages(context, activation, {deploymentUrl: input.deploymentUrl, frontendCommitSha256: evidence.frontendCommitSha256});
      log(`pages-verify: ${pages.recordSha256}`);
    } catch (error) {
      if (error instanceof CrashInjected) throw error;
      return rollback(`pages verification failed: ${message(error)}`);
    }
  }
  crash("pages-verify");

  let live: LiveVerified;
  if (chain.live) {
    live = {recordSha256: chain.live.sha256};
    log("live-verify: record present");
  } else {
    try {
      const evidence = await input.verifyLive({slug, releaseId});
      live = await verifyLive(context, activation, evidence);
      log(`live-verify: ${live.recordSha256}`);
    } catch (error) {
      if (error instanceof CrashInjected) throw error;
      return rollback(`live verification failed: ${message(error)}`);
    }
  }
  crash("live-verify");

  const closure = await closeRelease(context, {plan, target, activation, pages, live});
  log(`close: live-verified (${closure.closureSha256}); lock released`);
  crash("close");
  deleteCheckout(packet);
  return {status: "live-verified", releaseId, closure, checkout: packet.checkout};
}

export interface VerbInput {
  remote: RunnerRemote;
  releasesRoot: string;
  pointerKey: string;
  releaseId: string;
  now?: () => string;
  log?: (line: string) => void;
  /** abort only: record an explicit abandonment when objects already exist under the target prefix. */
  abandonPartial?: boolean;
}

const verbContext = (input: VerbInput, plan: StoredRecord): ReleaseOperationContext => ({
  remote: input.remote,
  releasesRoot: input.releasesRoot,
  activeLockKey: `${input.releasesRoot}/_private/active-release.lock.json`,
  pointerKey: input.pointerKey,
  releaseId: input.releaseId,
  bookId: String(plan.json.book_id),
  now: input.now ?? (() => new Date().toISOString()),
});

/** Abort a release that has a plan and lock but nothing live; refused once objects exist under the target prefix. */
export async function abortRelease(input: VerbInput): Promise<ReleaseClosureReference> {
  const chain = await loadChain(input.remote, input.releasesRoot, input.releaseId);
  if (chain.closure) throw new RunnerError("already-closed", `release ${input.releaseId} is closed`);
  if (!chain.plan) throw new RunnerError("no-plan", `release ${input.releaseId} has no plan record`);
  if (chain.activation) throw new RunnerError("activated", "this release is activated; use rollback");
  const context = verbContext(input, chain.plan);
  const plan = planFromRecord(chain.plan);
  const lock = await ensureLockHeld(context, plan);
  const targetPrefix = String(chain.plan.json.target_prefix);
  const present = await input.remote.inventory(targetPrefix);
  if (present.length > 0) {
    if (input.abandonPartial) return abandonAfterPartialApply(context, {plan, lock});
    throw new RunnerError("abort-refused",
      `${present.length} object(s) already uploaded under ${targetPrefix}; abort-before-apply requires zero. ` +
      "Complete the release with resume, or record an explicit abandonment with --abandon-partial (the layer is immutable and retained)");
  }
  return abortBeforeApply(context, {plan, lock});
}

/** Roll back an activated release to the pointer its plan was made against. */
export async function rollbackRelease(input: VerbInput): Promise<ReleaseClosureReference> {
  const chain = await loadChain(input.remote, input.releasesRoot, input.releaseId);
  if (chain.closure) throw new RunnerError("already-closed", `release ${input.releaseId} is closed`);
  if (!chain.plan || !chain.activation) throw new RunnerError("not-activated", "rollback requires an activation record; use abort");
  const context = verbContext(input, chain.plan);
  const previousPointer = JSON.stringify((chain.plan.json.upload_plan as {pointerBefore: unknown}).pointerBefore);
  return rollbackAfterActivation(context, {plan: planFromRecord(chain.plan), activation: activationFromRecord(chain.activation), previousPointer});
}

export async function reconstructRelease(input: VerbInput): Promise<ReleaseClosureReference> {
  return reconstructClosure(input.remote, input.releasesRoot, input.releaseId);
}
