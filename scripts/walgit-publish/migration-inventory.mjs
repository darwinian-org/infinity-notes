#!/usr/bin/env node

import {createHash, randomUUID} from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {dirname, join, relative, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {canonicalJson, listBookOpsEvents} from "./bookops-events.mjs";
import {
  formatUndispositionedEntry,
  readDispositionRegistry,
  undispositionedEntries,
} from "./migration-dispositions.mjs";
import {stageOperatorPacket} from "./stage-packet.mjs";

const SHA1 = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const CLASSES = [
  "already-staged",
  "canonical-ready",
  "packet-ready-source-missing",
  "workspace-incomplete",
  "live-only",
];
const UNRESOLVED = new Set([
  "packet-ready-source-missing",
  "workspace-incomplete",
  "live-only",
]);
const REMEDIATION_LANES = [
  "local-repair",
  "exact-corpus-recovery",
  "legacy-reintake",
  "full-reconstruction",
  "owner-decision-required",
];
const LOCAL_REPAIRS = new Map([
  ["why-we-sleep", {
    approvals: ["source-visual-publication", "profile-approval", "bookops-handoff"],
    ownerInput: "confirm or reject the exact cover-only publication authorization before restoring the verified root image manifest",
    publicImpact: "expected-none; abort if rights/hash rebind changes notes, sections, graph, or asset bytes",
  }],
  ["thinking-in-systems", {
    approvals: ["profile-approval", "bookops-handoff"],
    ownerInput: "approve the already reviewed root image manifest as the canonical zero-asset manifest before making root and build copies byte-identical",
    publicImpact: "expected-none; abort if manifest repair changes rendered notes or asset membership",
  }],
  ["total-freedom", {
    approvals: ["profile-approval", "bookops-handoff"],
    ownerInput: "approve the already reviewed root image manifest as the canonical zero-asset manifest before making root and build copies byte-identical",
    publicImpact: "expected-none; abort if manifest repair changes rendered notes or asset membership",
  }],
  ["the-infinity-machine", {
    approvals: ["decoder-acceptance", "profile-approval", "bookops-handoff"],
    ownerInput: "review the lossless conversion of legacy array sections into current object records and reconcile every accepted claim",
    publicImpact: "unknown-until-revalidated; preserve note meaning and abort on unexplained rendered drift",
  }],
]);
const STRUCTURAL_PACKET_FILES = [
  "meta.json",
  "notes/Welcome.md",
  "notes/About.md",
  "image-manifest.json",
  "book-build/image-manifest.json",
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/coverage-ledger.json",
];

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function sortedUnique(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (!SLUG.test(value ?? "")) throw new Error(`${label} contains an invalid id: ${String(value)}`);
    if (seen.has(value)) throw new Error(`duplicate ${label} id: ${value}`);
    seen.add(value);
  }
  return [...seen].sort();
}

function sameValues(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function checkedWorkspace(workspace) {
  if (!workspace || typeof workspace !== "object" || typeof workspace.exists !== "boolean") {
    throw new Error("workspace evidence is required for every live catalog id");
  }
  if (!Array.isArray(workspace.evidencePaths) || !Array.isArray(workspace.missingPaths)) {
    throw new Error("workspace evidence paths are incomplete");
  }
  if (!Array.isArray(workspace.invalidEvidence ?? [])) {
    throw new Error("workspace invalid-evidence list is malformed");
  }
  return workspace;
}

export function classifyMigrationEntry({id, workspace: rawWorkspace, staged = null}) {
  if (!SLUG.test(id ?? "")) throw new Error(`invalid migration id: ${String(id)}`);
  const workspace = checkedWorkspace(rawWorkspace);
  let classification;
  if (staged !== null) {
    if (
      !SHA1.test(staged.walgitSha ?? "")
      || !SHA256.test(staged.packetSha256 ?? "")
      || !SHA256.test(staged.eventId ?? "")
    ) throw new Error(`already-staged evidence is incomplete for ${id}`);
    classification = "already-staged";
  } else if (!workspace.exists) {
    classification = "live-only";
  } else if (!workspace.packetReady) {
    if (workspace.missingPaths.length === 0 && (workspace.invalidEvidence ?? []).length === 0) {
      throw new Error(`workspace-incomplete classification has no missing evidence paths for ${id}`);
    }
    classification = "workspace-incomplete";
  } else if (workspace.sourceStatus === "missing") {
    classification = "packet-ready-source-missing";
  } else if (workspace.sourceStatus === "verified") {
    classification = "canonical-ready";
  } else if ((workspace.invalidEvidence ?? []).length > 0) {
    classification = "workspace-incomplete";
  } else {
    throw new Error(`workspace evidence has no explicit classification for ${id}`);
  }

  if (!CLASSES.includes(classification)) throw new Error(`unknown migration class: ${classification}`);
  return {
    class: classification,
    corpus_sha256: staged?.corpusSha256 ?? workspace.corpusSha256 ?? null,
    evidence_paths: [...workspace.evidencePaths].sort(),
    id,
    invalid_evidence: [...(workspace.invalidEvidence ?? [])]
      .sort((left, right) => left.path.localeCompare(right.path)),
    live_catalog: true,
    missing_paths: [...workspace.missingPaths].sort(),
    packet_sha256: staged?.packetSha256 ?? workspace.packetSha256 ?? null,
    source_status: workspace.sourceStatus,
    staged_event_id: staged?.eventId ?? null,
    walgit_sha: staged?.walgitSha ?? null,
    workspace_path: workspace.workspacePath,
  };
}

export function buildMigrationInventory({catalogIds, liveIds, inspectWorkspace, stagedById}) {
  const catalog = sortedUnique(catalogIds, "committed catalog");
  const live = sortedUnique(liveIds, "live catalog");
  if (!sameValues(catalog, live)) {
    const committedOnly = catalog.filter((id) => !live.includes(id));
    const liveOnly = live.filter((id) => !catalog.includes(id));
    throw new Error(`catalog set drift: committed-only=${committedOnly.join(",") || "none"}; live-only=${liveOnly.join(",") || "none"}`);
  }
  if (typeof inspectWorkspace !== "function" || !(stagedById instanceof Map)) {
    throw new Error("migration inventory dependencies are invalid");
  }
  const entries = live.map((id) => classifyMigrationEntry({
    id,
    staged: stagedById.get(id) ?? null,
    workspace: inspectWorkspace(id),
  }));
  const counts = Object.fromEntries(CLASSES.map((name) => [name, 0]));
  for (const entry of entries) counts[entry.class] += 1;
  const core = {
    catalog_count: catalog.length,
    catalog_ids: catalog,
    counts,
    entries,
    schema_version: 1,
  };
  return {...core, inventory_sha256: sha256(canonicalJson(core))};
}

export function unresolvedEntries(inventory) {
  if (!Array.isArray(inventory?.entries)) throw new Error("migration inventory entries are invalid");
  return inventory.entries.filter((entry) => UNRESOLVED.has(entry.class));
}

export function formatUnresolvedEntry(entry) {
  const missing = Array.isArray(entry?.missing_paths) ? entry.missing_paths : [];
  const invalid = Array.isArray(entry?.invalid_evidence) ? entry.invalid_evidence.map((evidence) =>
    `${evidence.path} (${String(evidence.reason).replaceAll(/\s+/gu, " ")})`) : [];
  const details = [...missing, ...invalid];
  if (!SLUG.test(entry?.id ?? "") || !UNRESOLVED.has(entry?.class) || details.length === 0) {
    throw new Error("unresolved inventory entry has no exact evidence path");
  }
  return `${entry.id}\t${entry.class}\t${details.join(",")}`;
}

function hasEvidencePath(entry, suffix) {
  return entry.evidence_paths.some((path) => path.endsWith(suffix));
}

function hasMissingPath(entry, suffix) {
  return entry.missing_paths.some((path) => path.endsWith(suffix));
}

function hasInvalidPath(entry, suffix) {
  return entry.invalid_evidence.some((evidence) => evidence.path.endsWith(suffix));
}

export function classifyRemediationEntry(entry) {
  if (
    !SLUG.test(entry?.id ?? "")
    || !UNRESOLVED.has(entry?.class)
    || !Array.isArray(entry.evidence_paths)
    || !Array.isArray(entry.missing_paths)
    || !Array.isArray(entry.invalid_evidence)
  ) throw new Error("remediation entry requires one valid unresolved inventory row");

  const sourceSuffix = "book-build/source-private";
  const manifestSuffix = "book-build/source-manifest.json";
  const sourceMissing = hasMissingPath(entry, sourceSuffix);
  const manifestMissing = hasMissingPath(entry, manifestSuffix);
  const manifestSeen = hasEvidencePath(entry, manifestSuffix) || hasInvalidPath(entry, manifestSuffix);
  const manifestInvalid = hasInvalidPath(entry, manifestSuffix);
  const localRepair = LOCAL_REPAIRS.get(entry.id);
  let approvals;
  let lane;
  let ownerInput;
  let publicImpact;

  if (!sourceMissing && ["present", "invalid", "verified"].includes(entry.source_status) && localRepair) {
    lane = "local-repair";
    approvals = localRepair.approvals;
    ownerInput = localRepair.ownerInput;
    publicImpact = localRepair.publicImpact;
  } else if (sourceMissing && manifestSeen && !manifestInvalid && SHA256.test(entry.corpus_sha256 ?? "")) {
    lane = "exact-corpus-recovery";
    approvals = ["source-authorization", "profile-approval", "bookops-handoff"];
    ownerInput = `supply the exact private source candidate whose normalized corpus is ${entry.corpus_sha256}`;
    publicImpact = "expected-none only after exact corpus match; a mismatch requires a new intake and owner decision";
  } else if (sourceMissing && manifestSeen && manifestInvalid) {
    lane = "legacy-reintake";
    approvals = ["source-authorization", "coverage-approval", "decoder-acceptance", "profile-approval", "bookops-handoff"];
    ownerInput = "identify the exact source edition and approve a new pre-extraction schema-v2 intake plus processing/publication scope";
    publicImpact = "unknown; preserve existing notes only as candidate editorial work until reverse-mapping and current review pass";
  } else if (sourceMissing && manifestMissing) {
    lane = "full-reconstruction";
    approvals = ["source-authorization", "coverage-approval", "decoder-acceptance", "welcome-approval", "profile-approval", "bookops-handoff"];
    ownerInput = "supply the exact private source and decide whether existing public notes are retained as candidate work or reconstructed";
    publicImpact = "unknown; full provenance reconstruction may change public bytes and requires explicit review";
  } else {
    lane = "owner-decision-required";
    approvals = ["owner-disposition"];
    ownerInput = "classify the contradictory source/manifest evidence before any recovery command is authorized";
    publicImpact = "unknown; no default recovery or publication claim is permitted";
  }

  return {
    corpus_sha256: SHA256.test(entry.corpus_sha256 ?? "") ? entry.corpus_sha256 : null,
    current_class: entry.class,
    evidence_paths: [...entry.evidence_paths].sort(),
    id: entry.id,
    invalid_evidence: [...entry.invalid_evidence]
      .sort((left, right) => left.path.localeCompare(right.path)),
    invalidated_approvals: [...approvals],
    local_source_present: !sourceMissing,
    missing_paths: [...entry.missing_paths].sort(),
    next_command: `pnpm bookops scan examples/${entry.id} --presentation ${entry.id}`,
    proposed_class: "canonical-ready",
    public_byte_impact: publicImpact,
    remediation_lane: lane,
    required_owner_input: ownerInput,
    source_manifest_status: manifestMissing ? "missing" : manifestInvalid ? "legacy-invalid" : manifestSeen ? "finalized" : "unknown",
  };
}

export function buildRemediationPlan({inventory, recoveryCheckpointExists}) {
  if (!SHA256.test(inventory?.inventory_sha256 ?? "") || typeof recoveryCheckpointExists !== "function") {
    throw new Error("remediation plan requires a verified inventory and checkpoint inspector");
  }
  const entries = unresolvedEntries(inventory)
    .map((entry) => ({
      ...classifyRemediationEntry(entry),
      recovery_checkpoint_present: Boolean(recoveryCheckpointExists(entry.id)),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  const counts = Object.fromEntries(REMEDIATION_LANES.map((lane) => [lane, 0]));
  for (const entry of entries) counts[entry.remediation_lane] += 1;
  const core = {
    counts,
    entries,
    inventory_sha256: inventory.inventory_sha256,
    schema_version: 1,
    unresolved_count: entries.length,
  };
  return {...core, remediation_sha256: sha256(canonicalJson(core))};
}

export function writeMigrationInventory({inventory, path}) {
  const target = resolve(path);
  const bytes = Buffer.from(`${JSON.stringify(inventory, null, 2)}\n`);
  const existing = lstatSync(target, {throwIfNoEntry: false});
  if (existing?.isSymbolicLink() || (existing && !existing.isFile())) {
    throw new Error("migration inventory target must be a canonical regular file");
  }
  if (existing && readFileSync(target).equals(bytes)) {
    chmodSync(target, 0o600);
    return {mode: lstatSync(target).mode & 0o777, path: target, status: "unchanged"};
  }
  mkdirSync(dirname(target), {recursive: true, mode: 0o700});
  const temporary = join(dirname(target), `.inventory-${randomUUID()}`);
  writeFileSync(temporary, bytes, {flag: "wx", mode: 0o600});
  renameSync(temporary, target);
  chmodSync(target, 0o600);
  if (!readFileSync(target).equals(bytes)) throw new Error("migration inventory read-back mismatch");
  return {mode: lstatSync(target).mode & 0o777, path: target, status: "written"};
}

function relativeEvidence(projectRoot, absolute) {
  return relative(projectRoot, absolute).replaceAll("\\", "/");
}

function noteEvidence(workspacePath) {
  const notesRoot = join(workspacePath, "notes");
  if (!lstatSync(notesRoot, {throwIfNoEntry: false})?.isDirectory()) return false;
  for (const category of ["concepts", "threads"]) {
    const directory = join(notesRoot, category);
    const stats = lstatSync(directory, {throwIfNoEntry: false});
    if (stats?.isDirectory() && readdirSync(directory, {withFileTypes: true})
      .some((entry) => entry.isFile() && entry.name.endsWith(".md"))) return true;
  }
  return false;
}

function readObjectJson(path, invalidEvidence) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("root is not an object");
    return value;
  } catch (error) {
    invalidEvidence.push({path, reason: `invalid JSON: ${error.message}`});
    return null;
  }
}

export function currentFinalizedManifestError(manifest, id) {
  if (
    manifest?.schema_version !== 2
    || manifest.stage !== "finalized"
    || manifest.presentation_id !== id
    || !SHA256.test(manifest.corpus_sha256 ?? "")
    || !Number.isSafeInteger(manifest.file_count)
    || manifest.file_count < 1
    || !Array.isArray(manifest.candidates)
    || manifest.candidates.length === 0
    || !Array.isArray(manifest.files)
    || manifest.files.length !== manifest.file_count
  ) return "source manifest is not finalized schema v2 with matching identity, corpus, candidates, and file count";

  const candidates = new Map();
  for (const candidate of manifest.candidates) {
    if (
      !candidate || typeof candidate !== "object" || Array.isArray(candidate)
      || typeof candidate.id !== "string" || !candidate.id.trim()
      || !Number.isSafeInteger(candidate.order) || candidate.order < 1
      || typeof candidate.volume !== "string" || !candidate.volume.trim()
      || typeof candidate.path !== "string" || !candidate.path.trim()
      || !Number.isSafeInteger(candidate.bytes) || candidate.bytes < 0
      || !SHA256.test(candidate.sha256 ?? "")
      || !candidate.authorization_scopes || typeof candidate.authorization_scopes !== "object"
    ) return "source manifest candidates lack current identity, byte fingerprint, or authorization evidence";
    if (candidates.has(candidate.id)) return `source manifest has duplicate candidate ${candidate.id}`;
    candidates.set(candidate.id, candidate);
  }

  const normalized = manifest.extraction?.normalized_source;
  if (
    manifest.extraction?.status !== "validated"
    || !normalized || typeof normalized !== "object" || Array.isArray(normalized)
    || !SHA256.test(normalized.corpus_sha256 ?? "")
    || normalized.file_count !== manifest.file_count
    || !Array.isArray(normalized.candidates)
    || normalized.candidates.length !== manifest.candidates.length
    || !Array.isArray(normalized.units)
    || normalized.units.length !== manifest.file_count
  ) return "source manifest lacks current validated extraction and normalized-source bindings";

  for (const [index, binding] of normalized.candidates.entries()) {
    const candidate = manifest.candidates[index];
    if (!binding || ["id", "order", "volume", "path", "bytes", "sha256"]
      .some((field) => binding[field] !== candidate[field])) {
      return "source manifest normalized candidate fingerprints do not match the ordered candidates";
    }
  }

  const units = new Map();
  const unitPaths = new Set();
  for (const [index, unit] of normalized.units.entries()) {
    if (
      !unit || typeof unit !== "object" || Array.isArray(unit)
      || typeof unit.source_unit_id !== "string" || !unit.source_unit_id.trim()
      || unit.order !== index + 1
      || typeof unit.path !== "string" || !unit.path.trim()
      || !Number.isSafeInteger(unit.bytes) || unit.bytes < 0
      || !SHA256.test(unit.sha256 ?? "")
      || !candidates.has(unit.candidate_id)
      || typeof unit.volume !== "string" || !unit.volume.trim()
      || typeof unit.classification !== "string" || !unit.classification.trim()
    ) return "source manifest normalized units lack current path, byte, order, or candidate bindings";
    if (units.has(unit.source_unit_id) || unitPaths.has(unit.path)) {
      return "source manifest normalized units contain duplicate identity or path";
    }
    units.set(unit.source_unit_id, unit);
    unitPaths.add(unit.path);
  }

  const fileUnits = new Set();
  for (const file of manifest.files) {
    const unit = units.get(file?.source_unit_id);
    if (
      !file || typeof file !== "object" || Array.isArray(file)
      || typeof file.path !== "string" || !file.path.trim()
      || !Number.isSafeInteger(file.bytes) || file.bytes < 0
      || !Number.isSafeInteger(file.words) || file.words < 0
      || !SHA256.test(file.sha256 ?? "")
      || !unit || fileUnits.has(file.source_unit_id)
      || file.candidate_id !== unit.candidate_id || file.volume !== unit.volume
      || file.classification !== unit.classification
    ) return "source manifest finalized files lack exact current normalized-unit fingerprints";
    fileUnits.add(file.source_unit_id);
  }
  return null;
}

export function inspectCanonicalWorkspace({projectRoot, workspacesRoot, id}) {
  const absoluteWorkspace = join(workspacesRoot, id);
  const workspacePath = relativeEvidence(projectRoot, absoluteWorkspace);
  const stats = lstatSync(absoluteWorkspace, {throwIfNoEntry: false});
  if (!stats) {
    return {
      corpusSha256: null,
      evidencePaths: [],
      exists: false,
      invalidEvidence: [],
      missingPaths: [workspacePath],
      packetReady: false,
      packetSha256: null,
      sourceStatus: "absent",
      workspacePath: null,
    };
  }
  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    return {
      corpusSha256: null,
      evidencePaths: [],
      exists: true,
      invalidEvidence: [{path: workspacePath, reason: "workspace is not a canonical directory"}],
      missingPaths: [],
      packetReady: false,
      packetSha256: null,
      sourceStatus: "invalid",
      workspacePath,
    };
  }

  const evidencePaths = [];
  const missingPaths = [];
  const invalidEvidence = [];
  for (const file of STRUCTURAL_PACKET_FILES) {
    const absolute = join(absoluteWorkspace, file);
    const evidence = relativeEvidence(projectRoot, absolute);
    const fileStats = lstatSync(absolute, {throwIfNoEntry: false});
    if (fileStats?.isFile() && !fileStats.isSymbolicLink()) evidencePaths.push(evidence);
    else missingPaths.push(evidence);
  }
  if (!noteEvidence(absoluteWorkspace)) {
    missingPaths.push(`${workspacePath}/notes/{concepts|threads}/*.md`);
  }

  const metaPath = join(absoluteWorkspace, "meta.json");
  const manifestPath = join(absoluteWorkspace, "book-build", "source-manifest.json");
  const meta = existsSync(metaPath) ? readObjectJson(metaPath, invalidEvidence) : null;
  const manifest = existsSync(manifestPath) ? readObjectJson(manifestPath, invalidEvidence) : null;
  if (meta && meta.id !== id) {
    invalidEvidence.push({path: relativeEvidence(projectRoot, metaPath), reason: `meta.id is ${String(meta.id)}, expected ${id}`});
  }
  const corpusSha256 = SHA256.test(manifest?.corpus_sha256 ?? "") ? manifest.corpus_sha256 : null;
  const manifestError = manifest ? currentFinalizedManifestError(manifest, id) : null;
  if (manifestError) {
    invalidEvidence.push({
      path: relativeEvidence(projectRoot, manifestPath),
      reason: manifestError,
    });
  }

  const structuralReady = missingPaths.length === 0 && invalidEvidence.length === 0;
  const sourceRoot = join(absoluteWorkspace, "book-build", "source-private");
  const sourceEvidence = relativeEvidence(projectRoot, sourceRoot);
  const sourceStats = lstatSync(sourceRoot, {throwIfNoEntry: false});
  let packetReady = structuralReady;
  let packetSha256 = null;
  let sourceStatus = sourceStats?.isDirectory() && !sourceStats.isSymbolicLink() ? "present" : "missing";
  if (sourceStatus === "present" && structuralReady) {
    try {
      const staged = stageOperatorPacket({
        apply: false,
        book: realpathSync(absoluteWorkspace),
        out: join(projectRoot, ".infinity-notes", "bookops", "walgit-migration", "preview", id),
        slug: id,
      });
      packetSha256 = staged.packetSha256;
      sourceStatus = "verified";
      evidencePaths.push(sourceEvidence);
    } catch (error) {
      packetReady = false;
      sourceStatus = "invalid";
      invalidEvidence.push({path: sourceEvidence, reason: `operator staging preview failed: ${error.message}`});
    }
  } else if (sourceStatus === "missing") {
    missingPaths.push(sourceEvidence);
  }

  return {
    corpusSha256,
    evidencePaths,
    exists: true,
    invalidEvidence,
    missingPaths,
    packetReady,
    packetSha256,
    sourceStatus,
    workspacePath,
  };
}

function readMigrationJournal(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error(`migration journal line ${index + 1} is invalid JSON: ${error.message}`);
    }
  });
}

export function loadStagedEvidence({bookopsRoot, ids, migrationJournalPath}) {
  const staged = new Map();
  for (const row of readMigrationJournal(migrationJournalPath)) {
    if (
      SLUG.test(row?.slug ?? "")
      && SHA1.test(row.walgit_sha ?? "")
      && SHA256.test(row.packet_sha256 ?? "")
      && SHA256.test(row.event_id ?? "")
      && row.verification_status === "passed"
    ) {
      staged.set(row.slug, {
        corpusSha256: SHA256.test(row.corpus_sha256 ?? "") ? row.corpus_sha256 : null,
        eventId: row.event_id,
        packetSha256: row.packet_sha256,
        walgitSha: row.walgit_sha,
      });
    }
  }
  for (const id of ids) {
    if (staged.has(id)) continue;
    const events = listBookOpsEvents(bookopsRoot, id);
    const closure = [...events].reverse().find((event) =>
      event.payload_type === "walgit-release-live-verified"
      && SHA1.test(event.payload?.walgit_sha ?? "")
      && SHA256.test(event.payload?.packet_sha256 ?? ""));
    if (!closure) continue;
    const staging = [...events].reverse().find((event) =>
      event.payload_type === "walgit-operator-packet-staged"
      && event.payload?.packet_sha256 === closure.payload.packet_sha256);
    staged.set(id, {
      corpusSha256: SHA256.test(staging?.payload?.source_corpus_sha256 ?? "")
        ? staging.payload.source_corpus_sha256 : null,
      eventId: closure.event_id,
      packetSha256: closure.payload.packet_sha256,
      walgitSha: closure.payload.walgit_sha,
    });
  }
  return staged;
}

function parseArgs(argv) {
  const options = {apply: null, command: null};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--show-unresolved") {
      if (options.command) throw new Error("choose one inventory command");
      options.command = "show-unresolved";
      continue;
    }
    if (argument === "--show-remediation") {
      if (options.command) throw new Error("choose one inventory command");
      options.command = "show-remediation";
      continue;
    }
    if (argument === "--show-undispositioned") {
      if (options.command) throw new Error("choose one inventory command");
      options.command = "show-undispositioned";
      continue;
    }
    if (argument === "--refresh") {
      if (options.command) throw new Error("choose one inventory command");
      options.command = "refresh";
      continue;
    }
    if (argument === "--dry-run" || argument === "--apply") {
      if (options.apply !== null) throw new Error("choose exactly one of --dry-run or --apply");
      options.apply = argument === "--apply";
      continue;
    }
    if (["--api-url", "--dispositions", "--output"].includes(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
      options[argument.slice(2).replace("-", "_")] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.command || (options.command === "refresh" && options.apply === null)) {
    throw new Error("usage: migration-inventory.mjs --refresh (--dry-run|--apply) [--api-url <url>] [--output <path>] | --show-unresolved [--output <path>] | --show-remediation [--output <path>] | --show-undispositioned [--output <path>] [--dispositions <path>]");
  }
  if (["show-unresolved", "show-remediation", "show-undispositioned"].includes(options.command) && options.apply !== null) {
    throw new Error(`--${options.command} does not accept an apply mode`);
  }
  return options;
}

function readInventory(path) {
  const stats = lstatSync(path, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink()) throw new Error("applied migration inventory is missing or unsafe");
  const value = JSON.parse(readFileSync(path, "utf8"));
  if (value?.schema_version !== 1 || !SHA256.test(value.inventory_sha256 ?? "")) {
    throw new Error("applied migration inventory is invalid");
  }
  return value;
}

async function liveCatalogIds(apiUrl) {
  const response = await fetch(`${apiUrl.replace(/\/$/u, "")}/api/books`);
  if (!response.ok) throw new Error(`live catalog request failed: HTTP ${response.status}`);
  const value = await response.json();
  const books = Array.isArray(value) ? value : value.books;
  if (!Array.isArray(books)) throw new Error("live catalog response has no books array");
  return books.map((book) => book?.id);
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const output = resolve(options.output ?? join(
    projectRoot, ".infinity-notes", "bookops", "walgit-migration", "inventory.json",
  ));
  if (options.command === "show-unresolved") {
    const unresolved = unresolvedEntries(readInventory(output));
    for (const entry of unresolved) {
      process.stdout.write(`${formatUnresolvedEntry(entry)}\n`);
    }
    return unresolved.length === 0 ? 0 : 2;
  }
  if (options.command === "show-remediation") {
    const inventory = readInventory(output);
    const plan = buildRemediationPlan({
      inventory,
      recoveryCheckpointExists: (id) => lstatSync(
        join(projectRoot, ".infinity-notes", "bookops", "recovery", id),
        {throwIfNoEntry: false},
      )?.isDirectory() === true,
    });
    process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
    return 0;
  }
  if (options.command === "show-undispositioned") {
    const inventory = readInventory(output);
    const dispositions = readDispositionRegistry(resolve(options.dispositions ?? join(
      projectRoot, ".infinity-notes", "bookops", "walgit-migration", "dispositions.json",
    )));
    const entries = undispositionedEntries({inventory, registry: dispositions});
    for (const entry of entries) process.stdout.write(`${formatUndispositionedEntry(entry)}\n`);
    return entries.length === 0 ? 0 : 2;
  }

  const catalogPath = join(projectRoot, "packages", "frontend", "src", "data", "curation", "published-catalog.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  const liveIds = await liveCatalogIds(options.api_url ?? "https://infinity-notes-api.dev-726.workers.dev");
  const stagedById = loadStagedEvidence({
    bookopsRoot: join(projectRoot, ".infinity-notes", "bookops"),
    ids: catalog.catalog_ids,
    migrationJournalPath: join(projectRoot, ".infinity-notes", "bookops", "walgit-migration", "journal.jsonl"),
  });
  const inventory = buildMigrationInventory({
    catalogIds: catalog.catalog_ids,
    inspectWorkspace: (id) => inspectCanonicalWorkspace({
      id,
      projectRoot,
      workspacesRoot: join(projectRoot, "examples"),
    }),
    liveIds,
    stagedById,
  });
  const result = options.apply ? writeMigrationInventory({inventory, path: output}) : {status: "dry-run"};
  process.stdout.write(`${JSON.stringify({...result, inventory}, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`migration-inventory: ${error.message}\n`);
    process.exitCode = 1;
  });
}
