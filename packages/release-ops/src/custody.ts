// ABOUTME: Custody — from an approved packet dossier to the exact bytes and identity a release binds.
// ABOUTME: Re-fetches the gated packet, proves its digest, plans it with the wave's planner, and composes the plan identity.
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {buildBookReleaseInventory, buildReleasePlan, mergedCatalogContent, type ReleaseUploadPlan} from "../../../scripts/book-rewrite/release-wave.mjs";
import { fetchAndMaterializePacket } from "../../../scripts/walgit-publish/git-client.mjs";
import { classifyObjects } from "../../../scripts/walgit-publish/parity-audit.mjs";
import { synthesizeImageManifest, verifyPreservedTree } from "../../../scripts/walgit-publish/preservation-release.mjs";
import { packetInventory, type PacketFile } from "../../../scripts/walgit-publish/packet-inventory.mjs";
import { inventoryEntry, planSha256For, type InventoryEntry } from "./artifact-builder.ts";
import { PLAN_EVIDENCE_KEYS, type PlanEvidenceKey, type ReleaseIdentityFields, type SourceProvenance, type UploadPlanPayload } from "./contracts.ts";

const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/;

export class CustodyError extends Error {
  constructor(readonly code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "CustodyError";
  }
}

/** The intake dossier emitted at awaiting-production-approval. */
/**
 * The only pages an editorial correction may change. Welcome and About carry no decoder
 * signature — the rubric scores concepts and threads — so correcting them changes nothing
 * a reviewer signed. Adding a path here would let an unreviewed change reach production
 * under a milestone the book never derived; the class exists precisely to make that
 * impossible, so this set is asserted by test.
 */
export const EDITORIAL_CORRECTION_PATHS: ReadonlySet<string> = new Set([
  "notes/About.md",
  "notes/Welcome.md",
]);

/**
 * A correction claims a proven diff instead of a milestone. It never raises the book's
 * publication claim: a book that could not derive release-eligible before the correction
 * still cannot after it.
 */
export interface EditorialCorrection {
  class: "editorial-correction";
  /** The served paths this release changes, proven against the pointer below. */
  changed: string[];
  proven_against_pointer_sha256: string;
}

export interface Dossier {
  milestone: string;
  /** The packet digest, or for a preservation release the recorded tree digest. */
  packet_sha256: string;
  release_source: {kind: "walgit" | "walgit-preservation"; sha: string; slug: string};
  /** Present only for an editorial-correction release; see EDITORIAL_CORRECTION_PATHS. */
  correction?: EditorialCorrection;
}

const RELEASE_SOURCE_KINDS = new Set(["walgit", "walgit-preservation"]);

export interface MaterializedPacket {
  checkout: string;
  jobRoot: string;
  packetSha256: string;
  files: PacketFile[];
  /** Present only for an editorial-correction release, so the chain records the class. */
  correction?: EditorialCorrection;
}

type FetchPacket = (input: {baseUrl: string; slug: string; sha: string; tokenSource: unknown; destination: string}) => Promise<unknown>;

export interface ReleaseObject {
  path: string;
  bytes: Buffer;
}

/**
 * Computes what a release would actually change against the bytes serving now, and returns
 * the correction only if every changed path is one this class may touch. The claim is never
 * the input: a release that would rewrite a concept page cannot describe itself as a
 * correction, however it fills in its dossier.
 */
export function proveEditorialCorrection({built, live, pointerSha256}: {
  built: ReleaseObject[];
  live: ReleaseObject[];
  pointerSha256: string;
}): EditorialCorrection {
  // Anything but byte-identical is a change: the layer stores bytes, so a file that only
  // parses to the same JSON still ships different bytes, and one added or dropped still
  // changes what a reader is served.
  const changed = classifyObjects(built, live)
    .filter((object) => object.class !== "identical")
    .map((object) => object.path)
    .sort();
  if (changed.length === 0) {
    throw new CustodyError("correction-empty", "a release that changes nothing is not an editorial correction");
  }
  const outside = changed.filter((path) => !EDITORIAL_CORRECTION_PATHS.has(path));
  if (outside.length > 0) {
    throw new CustodyError(
      "correction-out-of-scope",
      `this release changes ${outside.join(", ")}, which no editorial correction may touch`,
    );
  }
  const correction: EditorialCorrection = {
    class: "editorial-correction",
    changed,
    proven_against_pointer_sha256: pointerSha256,
  };
  validateCorrection(correction);
  return correction;
}

/**
 * Holds a dossier's claim to the proof. A claim narrower than the proof would let a release
 * understate what it ships; one proven against a pointer that has since moved would be
 * proven against bytes no longer serving.
 */
export function assertCorrectionProven(claimed: EditorialCorrection, proven: EditorialCorrection): void {
  validateCorrection(claimed);
  if (claimed.proven_against_pointer_sha256 !== proven.proven_against_pointer_sha256) {
    throw new CustodyError(
      "correction-unproven",
      `the correction was proven against pointer ${claimed.proven_against_pointer_sha256}, but ${proven.proven_against_pointer_sha256} is live`,
    );
  }
  const claimedPaths = [...claimed.changed].sort();
  const provenPaths = [...proven.changed].sort();
  if (claimedPaths.join("\u0000") !== provenPaths.join("\u0000")) {
    const missing = provenPaths.filter((path) => !claimedPaths.includes(path));
    const extra = claimedPaths.filter((path) => !provenPaths.includes(path));
    throw new CustodyError(
      "correction-unproven",
      `the correction claims ${claimedPaths.join(", ") || "nothing"} but changes ${provenPaths.join(", ") || "nothing"}`
      + `${missing.length > 0 ? `; unclaimed: ${missing.join(", ")}` : ""}`
      + `${extra.length > 0 ? `; claimed but unchanged: ${extra.join(", ")}` : ""}`,
    );
  }
}

function validateCorrection(correction: EditorialCorrection): void {
  if (correction.class !== "editorial-correction") {
    throw new CustodyError("correction-invalid", `unknown correction class ${String(correction.class)}`);
  }
  if (!Array.isArray(correction.changed) || correction.changed.length === 0) {
    throw new CustodyError("correction-invalid", "an editorial correction must name the paths it changes");
  }
  const outside = correction.changed.filter((path) => !EDITORIAL_CORRECTION_PATHS.has(path));
  if (outside.length > 0) {
    throw new CustodyError(
      "correction-out-of-scope",
      `an editorial correction may only change ${[...EDITORIAL_CORRECTION_PATHS].sort().join(", ")}; found ${outside.sort().join(", ")}`,
    );
  }
  if (!SHA256.test(correction.proven_against_pointer_sha256 ?? "")) {
    throw new CustodyError("correction-invalid", "an editorial correction must name the live pointer its diff was proven against");
  }
}

function validateDossier(dossier: Dossier): void {
  if (dossier.correction !== undefined) {
    // A correction stands on its proven scope, not on a milestone it cannot claim.
    validateCorrection(dossier.correction);
  } else if (dossier.milestone !== "release-eligible") {
    throw new CustodyError("dossier-not-eligible", `dossier milestone must be release-eligible, found ${String(dossier.milestone)}`);
  }
  if (!SHA256.test(dossier.packet_sha256)) throw new CustodyError("dossier-invalid", "packet_sha256 must be a sha256");
  const source = dossier.release_source;
  if (!source || !RELEASE_SOURCE_KINDS.has(source.kind) || !SHA1.test(source.sha) || !SLUG.test(source.slug)) {
    throw new CustodyError("dossier-invalid", "release_source must be a walgit or walgit-preservation slug at a full commit sha");
  }
}

/**
 * Fetches the packet again at the dossier's sha and proves the checkout is
 * the gated packet: its recomputed digest must equal the dossier's.
 */
export async function materializeApprovedPacket({
  dossier, baseUrl, tokenSource, fetchPacket = fetchAndMaterializePacket as FetchPacket, tempRoot = tmpdir(),
}: {
  dossier: Dossier;
  baseUrl: string;
  tokenSource: unknown;
  fetchPacket?: FetchPacket;
  tempRoot?: string;
}): Promise<MaterializedPacket> {
  validateDossier(dossier);
  const jobRoot = mkdtempSync(join(tempRoot, "release-custody-"));
  const checkout = join(jobRoot, "packet");
  try {
    await fetchPacket({baseUrl, slug: dossier.release_source.slug, sha: dossier.release_source.sha, tokenSource, destination: checkout});
    if (dossier.release_source.kind === "walgit-preservation") {
      // The tree must be the registered one before a manifest the builder
      // needs is derived from it; the derived manifest is outside the digest.
      const verified = verifyPreservedTree(checkout);
      if (verified.treeSha256 !== dossier.packet_sha256) {
        throw new CustodyError("preservation-drift", `fetched tree ${verified.treeSha256} is not the recorded tree ${dossier.packet_sha256}`);
      }
      synthesizeImageManifest(checkout);
      return {checkout, jobRoot, packetSha256: verified.treeSha256, files: packetInventory(checkout).files, ...(dossier.correction ? {correction: dossier.correction} : {})};
    }
    const {files, packetSha256} = packetInventory(checkout);
    if (packetSha256 !== dossier.packet_sha256) {
      throw new CustodyError("packet-drift", `fetched packet ${packetSha256} is not the gated packet ${dossier.packet_sha256}`);
    }
    return {checkout, jobRoot, packetSha256, files, ...(dossier.correction ? {correction: dossier.correction} : {})};
  } catch (error) {
    rmSync(jobRoot, {recursive: true, force: true});
    throw error;
  }
}

/** The checkout is deleted only after closure or rollback; resume re-fetches. */
export function deleteCheckout(packet: Pick<MaterializedPacket, "jobRoot">): void {
  rmSync(packet.jobRoot, {recursive: true, force: true});
}

const EVIDENCE_FILES: Record<PlanEvidenceKey, string> = {
  rights_grants: "rights/grants.json",
  source_manifest: "book-build/source-manifest.json",
  source_unit_map: "book-build/source-unit-map.json",
  coverage_ledger: "book-build/coverage-ledger.json",
  handoff_record: "book-build/handoff.json",
};

/** A preservation release binds one digest: the record's bytes. */
export function preservationEvidence(checkout: string): Record<string, string> {
  const path = join(checkout, "PRESERVATION.json");
  if (!existsSync(path)) throw new CustodyError("evidence-missing", "preservation_record (PRESERVATION.json)");
  return {preservation_record: createHash("sha256").update(readFileSync(path)).digest("hex")};
}

/** Digests of exactly the evidence files the plan binds, read from the checkout. */
export function packetEvidence(checkout: string): Record<PlanEvidenceKey, string> {
  const evidence = {} as Record<PlanEvidenceKey, string>;
  for (const key of PLAN_EVIDENCE_KEYS) {
    const path = join(checkout, EVIDENCE_FILES[key]);
    if (!existsSync(path)) throw new CustodyError("evidence-missing", `${key} (${EVIDENCE_FILES[key]})`);
    evidence[key] = createHash("sha256").update(readFileSync(path)).digest("hex");
  }
  return evidence;
}

const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

/** One digest over every input the human decision was made over; any change invalidates the plan. */
export function releaseIdentity(fields: {
  packet_sha256: string;
  walgit_sha: string;
  slug: string;
  evidence_sha256s: Record<string, string>;
  validator_commit: string;
  frontend_commit: string;
  inventory_sha256: string;
}): string {
  return createHash("sha256").update(canonical(fields), "utf8").digest("hex");
}

export interface RemoteEvidence {
  activePointer: unknown;
  activePointerEtag: string | null;
  activeCatalogIds: string[];
  /** Null when replaying a pre-artifact plan record; the planner rejects it first. */
  activeCatalogBooks: Array<Record<string, unknown>> | null;
  targetInventory: unknown[];
  bookopsEventIds?: string[];
}

export interface CustodyPlan {
  plan: ReleaseUploadPlan;
  entries: InventoryEntry[];
  identity: ReleaseIdentityFields;
}

/**
 * Derives the wave's manifest from the dossier (no local path in it), plans
 * with the wave's planner, materializes every planned object's bytes from the
 * checkout, and composes the plan record identity. The record's upload plan
 * is the exact object the Worker digests.
 */
export function planFromCustody({
  checkout, dossier, releaseId, frontendCommit, validatorCommit, remote, releasesRoot = "infinity-notes/releases",
}: {
  checkout: string;
  dossier: Dossier;
  releaseId: string;
  frontendCommit: string;
  validatorCommit: string;
  remote: RemoteEvidence;
  /** The Worker's RELEASES_ROOT; staging lives under infinity-notes/releases/staging. */
  releasesRoot?: string;
}): CustodyPlan {
  validateDossier(dossier);
  const {slug, sha, kind} = dossier.release_source;
  const targetPrefix = `${releasesRoot}/${releaseId}/books`;
  const preserved = kind === "walgit-preservation";
  const provenance: SourceProvenance = preserved
    ? {kind: "walgit-preservation", slug, sha, record_sha256: verifyPreservedTree(checkout).recordSha256}
    : {kind: "walgit", slug, sha, packet_sha256: dossier.packet_sha256};
  const manifest = {
    schema_version: 1,
    release_id: releaseId,
    target_prefix: targetPrefix,
    frontend_commit: frontendCommit,
    release_type: remote.activeCatalogIds.includes(slug) ? "replacement" : "addition",
    source_provenance: provenance,
    books: [{id: slug}],
    curated_catalog_ids: [slug],
  };
  const plan = buildReleasePlan(manifest, remote, {resolveDirectory: () => checkout});
  if (plan.pointerBeforeEtag === null) throw new CustodyError("pointer-etag-missing", "the active pointer must be observed with its etag");

  // The bytes of every planned object, from the same checkout the plan was built from.
  const built = buildBookReleaseInventory({id: slug, directory: checkout, targetPrefix});
  const entries = [
    ...built.payloads.map((payload) => inventoryEntry(payload.key, payload.content)),
    inventoryEntry(`${targetPrefix}/_catalog.json`, JSON.stringify({books: [built.meta]})),
    // Same derivation the planner used, so the served-catalog artifact the
    // Worker reads on its fast path lands byte-identical in both inventories.
    inventoryEntry(`${targetPrefix}/_merged_catalog.json`, mergedCatalogContent(remote.activeCatalogBooks ?? [], [built.meta])),
  ].sort((left, right) => left.key.localeCompare(right.key));
  const bySha = new Map(entries.map((entry) => [entry.key, entry.sha256]));
  for (const expected of plan.expectedInventory) {
    if (bySha.get(expected.key) !== expected.sha256) {
      throw new CustodyError("inventory-drift", `planned object ${expected.key} has no matching bytes`);
    }
  }
  if (entries.length !== plan.expectedInventory.length) {
    throw new CustodyError("inventory-drift", "materialized objects do not match the planned inventory");
  }

  const {status: _status, planSha256: _planSha256, ...immutable} = plan;
  const evidence = preserved ? preservationEvidence(checkout) : packetEvidence(checkout);
  const identity: ReleaseIdentityFields = {
    release_identity_sha256: releaseIdentity({
      packet_sha256: dossier.packet_sha256,
      walgit_sha: sha,
      slug,
      evidence_sha256s: evidence,
      validator_commit: validatorCommit,
      frontend_commit: frontendCommit,
      inventory_sha256: planSha256For(entries),
    }),
    packet_sha256: dossier.packet_sha256,
    walgit_sha: sha,
    source_provenance: provenance,
    evidence_sha256s: evidence,
    validator_commit: validatorCommit,
    frontend_commit: frontendCommit,
    target_prefix: targetPrefix,
    pointer_before_sha256: plan.pointerBeforeSha256,
    manifest_sha256: plan.manifestSha256,
    pointer_before_etag: plan.pointerBeforeEtag,
    upload_plan: immutable as unknown as UploadPlanPayload,
    ...(dossier.correction ? {correction: dossier.correction} : {}),
  };
  return {plan, entries, identity};
}
