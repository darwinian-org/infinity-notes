import {createHash, randomUUID} from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {dirname, resolve} from "node:path";

import {canonicalJson} from "./bookops-events.mjs";

const SHA256 = /^[a-f0-9]{64}$/u;
const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const ISSUE = /^I[1-9][0-9]*$/u;
const PHYSICAL_CLASSES = new Set([
  "packet-ready-source-missing",
  "workspace-incomplete",
  "live-only",
]);
const RECOVERY_DISPOSITIONS = new Set([
  "repair-now",
  "reintake-ready",
  "source-recovery-required",
]);
const ROOT_FIELDS = new Set([
  "decided_at",
  "disposition_sha256",
  "entries",
  "inventory_sha256",
  "kind",
  "owner",
  "schema_version",
]);
const OWNER_FIELDS = new Set(["identity", "role"]);
const ENTRY_FIELDS = new Set([
  "evidence_sha256",
  "future_writes",
  "id",
  "live_snapshot_sha256",
  "physical_class",
  "recovery_disposition",
  "serving_disposition",
  "source_candidate_evidence_sha256",
  "successor_issue_id",
]);
const PRIVATE_PATH = /(?:file:\/\/|\/(?:Users|home|private|tmp)\/|[A-Za-z]:\\)/u;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function closed(value, fields, label) {
  if (!object(value)) throw new Error(`${label} must be an object`);
  const unknown = Object.keys(value).find((field) => !fields.has(field));
  if (unknown !== undefined) throw new Error(`${label} has unknown field ${unknown}`);
}

function meaningful(value) {
  return typeof value === "string" && value.trim().length >= 2 && !/^(?:tbd|todo|unknown|placeholder)$/iu.test(value.trim());
}

function assertNoPrivatePaths(value, label = "disposition") {
  if (typeof value === "string") {
    if (PRIVATE_PATH.test(value)) throw new Error(`${label} contains a private path`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertNoPrivatePaths(entry, `${label}[${index}]`));
    return;
  }
  if (object(value)) {
    for (const [field, entry] of Object.entries(value)) {
      assertNoPrivatePaths(entry, `${label}.${field}`);
    }
  }
}

export function dispositionCore(registry) {
  const {
    disposition_sha256: ignored,
    ...core
  } = registry;
  void ignored;
  return core;
}

export function buildDispositionRegistry({
  decidedAt,
  evidence,
  inventory,
  liveSnapshots,
  owner,
  recoveryDispositions = new Map(),
  sourceCandidates,
  successorIssueId,
}) {
  if (
    !(evidence instanceof Map) || !(liveSnapshots instanceof Map)
    || !(recoveryDispositions instanceof Map) || !(sourceCandidates instanceof Map)
  ) {
    throw new Error("disposition builder requires evidence, live-snapshot, and source-candidate maps");
  }
  if (!object(inventory) || !SHA256.test(inventory.inventory_sha256 ?? "") || !Array.isArray(inventory.entries)) {
    throw new Error("disposition builder requires a verified migration inventory");
  }
  const entries = inventory.entries
    .filter((entry) => PHYSICAL_CLASSES.has(entry.class))
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((entry) => {
      const candidate = sourceCandidates.get(entry.id) ?? null;
      const evidenceSha256 = evidence.get(entry.id);
      const liveSnapshotSha256 = liveSnapshots.get(entry.id);
      if (!SHA256.test(evidenceSha256 ?? "") || !SHA256.test(liveSnapshotSha256 ?? "")) {
        throw new Error(`disposition evidence is incomplete for ${entry.id}`);
      }
      if (candidate !== null && !SHA256.test(candidate)) {
        throw new Error(`source candidate evidence is invalid for ${entry.id}`);
      }
      const recoveryDisposition = recoveryDispositions.get(entry.id)
        ?? (candidate === null ? "source-recovery-required" : "reintake-ready");
      if (!RECOVERY_DISPOSITIONS.has(recoveryDisposition)) {
        throw new Error(`recovery disposition is invalid for ${entry.id}`);
      }
      return {
        evidence_sha256: evidenceSha256,
        future_writes: recoveryDisposition === "repair-now"
          ? "deny_until_canonical-ready" : "deny_until_reintake",
        id: entry.id,
        live_snapshot_sha256: liveSnapshotSha256,
        physical_class: entry.class,
        recovery_disposition: recoveryDisposition,
        serving_disposition: "legacy-frozen-live",
        source_candidate_evidence_sha256: candidate,
        successor_issue_id: successorIssueId,
      };
    });
  const core = {
    decided_at: decidedAt,
    entries,
    inventory_sha256: inventory.inventory_sha256,
    kind: "walgit/catalog-dispositions",
    owner,
    schema_version: 1,
  };
  const registry = {...core, disposition_sha256: sha256(canonicalJson(core))};
  validateDispositionRegistry({inventory, registry});
  return registry;
}

export function buildDispositionRegistryFromEvidence({
  decidedAt,
  evidenceReport,
  inventory,
  owner,
  recoveryDispositions = new Map(),
}) {
  const {
    evidence_report_sha256: evidenceReportSha256,
    ...evidenceCore
  } = evidenceReport ?? {};
  if (
    evidenceReport?.schema_version !== 1
    || evidenceReport.kind !== "walgit/catalog-disposition-evidence"
    || evidenceReport.inventory_sha256 !== inventory?.inventory_sha256
    || !ISSUE.test(evidenceReport.successor_issue_id ?? "")
    || !Array.isArray(evidenceReport.entries)
  ) throw new Error("catalog disposition evidence report is invalid or stale");
  if (
    !SHA256.test(evidenceReportSha256 ?? "")
    || evidenceReportSha256 !== sha256(canonicalJson(evidenceCore))
  ) throw new Error("catalog disposition evidence report digest mismatch");
  const evidence = new Map();
  const liveSnapshots = new Map();
  const sourceCandidates = new Map();
  for (const entry of evidenceReport.entries) {
    if (
      !SLUG.test(entry?.id ?? "") || !SHA256.test(entry.evidence_sha256 ?? "")
      || !SHA256.test(entry.live_snapshot_sha256 ?? "")
      || entry.successor_issue_id !== evidenceReport.successor_issue_id
    ) throw new Error("catalog disposition evidence row is invalid");
    if (!object(entry.live_snapshot) || entry.live_snapshot.live_snapshot_sha256 !== entry.live_snapshot_sha256) {
      throw new Error(`catalog disposition live snapshot mismatch for ${entry.id}`);
    }
    if (evidence.has(entry.id)) throw new Error(`duplicate catalog disposition evidence for ${entry.id}`);
    evidence.set(entry.id, entry.evidence_sha256);
    liveSnapshots.set(entry.id, entry.live_snapshot_sha256);
    if (entry.source_candidate_evidence_sha256 !== null) {
      if (!SHA256.test(entry.source_candidate_evidence_sha256 ?? "")) {
        throw new Error(`source candidate evidence is invalid for ${entry.id}`);
      }
      sourceCandidates.set(entry.id, entry.source_candidate_evidence_sha256);
    }
  }
  return buildDispositionRegistry({
    decidedAt,
    evidence,
    inventory,
    liveSnapshots,
    owner,
    recoveryDispositions,
    sourceCandidates,
    successorIssueId: evidenceReport.successor_issue_id,
  });
}

export function validateDispositionRegistry({inventory, registry, now = () => new Date()}) {
  if (!object(inventory) || !SHA256.test(inventory.inventory_sha256 ?? "") || !Array.isArray(inventory.entries)) {
    throw new Error("disposition validation requires a verified migration inventory");
  }
  closed(registry, ROOT_FIELDS, "disposition registry");
  if (
    registry.schema_version !== 1
    || registry.kind !== "walgit/catalog-dispositions"
    || registry.inventory_sha256 !== inventory.inventory_sha256
    || !SHA256.test(registry.disposition_sha256 ?? "")
    || !Array.isArray(registry.entries)
  ) throw new Error("disposition registry identity or inventory binding is invalid");
  const decided = Date.parse(registry.decided_at);
  if (!Number.isFinite(decided) || decided > now().getTime()) {
    throw new Error("disposition registry decided_at must be a valid non-future timestamp");
  }
  closed(registry.owner, OWNER_FIELDS, "disposition owner");
  if (!meaningful(registry.owner.identity) || !meaningful(registry.owner.role)) {
    throw new Error("disposition owner requires a real identity and role");
  }
  if (registry.disposition_sha256 !== sha256(canonicalJson(dispositionCore(registry)))) {
    throw new Error("disposition registry digest mismatch");
  }
  assertNoPrivatePaths(registry);

  const unresolved = new Map(inventory.entries
    .filter((entry) => PHYSICAL_CLASSES.has(entry.class))
    .map((entry) => [entry.id, entry]));
  const seen = new Set();
  let previous = null;
  for (const entry of registry.entries) {
    closed(entry, ENTRY_FIELDS, "disposition entry");
    if (!SLUG.test(entry.id ?? "") || seen.has(entry.id) || (previous !== null && entry.id.localeCompare(previous) <= 0)) {
      throw new Error("disposition entries require unique sorted valid ids");
    }
    previous = entry.id;
    seen.add(entry.id);
    const physical = unresolved.get(entry.id);
    if (!physical || entry.physical_class !== physical.class) {
      throw new Error(`disposition physical inventory mismatch for ${entry.id}`);
    }
    if (
      !RECOVERY_DISPOSITIONS.has(entry.recovery_disposition)
      || entry.serving_disposition !== "legacy-frozen-live"
      || entry.future_writes !== (entry.recovery_disposition === "repair-now"
        ? "deny_until_canonical-ready"
        : "deny_until_reintake")
      || !SHA256.test(entry.evidence_sha256 ?? "")
      || !SHA256.test(entry.live_snapshot_sha256 ?? "")
      || !ISSUE.test(entry.successor_issue_id ?? "")
    ) throw new Error(`disposition contract is invalid for ${entry.id}`);
    const candidate = entry.source_candidate_evidence_sha256;
    if (
      (entry.recovery_disposition === "reintake-ready" && !SHA256.test(candidate ?? ""))
      || (entry.recovery_disposition === "source-recovery-required" && candidate !== null)
      || (entry.recovery_disposition === "repair-now" && candidate !== null && !SHA256.test(candidate))
    ) throw new Error(`source-candidate disposition mismatch for ${entry.id}`);
  }
  return {dispositionCount: seen.size, unresolvedCount: unresolved.size};
}

export function undispositionedEntries({inventory, registry, now}) {
  validateDispositionRegistry({inventory, registry, ...(now ? {now} : {})});
  const dispositionIds = new Set(registry.entries.map((entry) => entry.id));
  return inventory.entries.filter((entry) =>
    PHYSICAL_CLASSES.has(entry.class) && !dispositionIds.has(entry.id));
}

export function formatUndispositionedEntry(entry) {
  if (!SLUG.test(entry?.id ?? "") || !PHYSICAL_CLASSES.has(entry?.class)) {
    throw new Error("undispositioned entry is invalid");
  }
  return `${entry.id}\t${entry.class}\towner disposition is missing`;
}

export function readDispositionRegistry(path) {
  const target = resolve(path);
  const stats = lstatSync(target, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink() || (stats.mode & 0o077) !== 0) {
    throw new Error("private disposition registry is missing, unsafe, or not mode-0600");
  }
  return JSON.parse(readFileSync(target, "utf8"));
}

export function writeDispositionRegistry({path, registry}) {
  const target = resolve(path);
  const bytes = Buffer.from(`${JSON.stringify(registry, null, 2)}\n`);
  const existing = lstatSync(target, {throwIfNoEntry: false});
  if (existing?.isSymbolicLink() || (existing && !existing.isFile())) {
    throw new Error("disposition target must be a canonical regular file");
  }
  if (existing && readFileSync(target).equals(bytes)) {
    chmodSync(target, 0o600);
    return {mode: lstatSync(target).mode & 0o777, path: target, status: "unchanged"};
  }
  mkdirSync(dirname(target), {recursive: true, mode: 0o700});
  const temporary = `${target}.${randomUUID()}.tmp`;
  writeFileSync(temporary, bytes, {flag: "wx", mode: 0o600});
  renameSync(temporary, target);
  chmodSync(target, 0o600);
  if (!readFileSync(target).equals(bytes)) throw new Error("disposition registry read-back mismatch");
  return {mode: lstatSync(target).mode & 0o777, path: target, status: "written"};
}
