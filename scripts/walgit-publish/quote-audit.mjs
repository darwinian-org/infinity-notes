import {spawnSync} from "node:child_process";
import {
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {notesInventoryHash} from "../booklib/validate-ledgers.mjs";

const AUDITOR = fileURLToPath(new URL("../book-rewrite/audit-quote-integrity.mjs", import.meta.url));
const REPOSITORY_ROOT = resolve(dirname(AUDITOR), "..", "..");
const WAIVER_FIELDS = new Set(["issue", "reason"]);

function canonicalDirectory(path, label) {
  const lexical = resolve(path);
  const stats = lstatSync(lexical, {throwIfNoEntry: false});
  if (!stats?.isDirectory()) throw new Error(`${label} must be a directory`);
  return realpathSync(lexical);
}

function readJson(path, label) {
  try {
    const document = JSON.parse(readFileSync(path, "utf8"));
    if (document === null || typeof document !== "object" || Array.isArray(document)) {
      throw new Error("root must be an object");
    }
    return document;
  } catch (error) {
    throw new Error(`${label} is not valid object JSON: ${error.message}`);
  }
}

function validateWaivers(waivers) {
  if (!Array.isArray(waivers)) throw new Error("owner quote-review must contain a waivers array");
  const seen = new Set();
  return waivers.map((waiver, index) => {
    if (waiver === null || typeof waiver !== "object" || Array.isArray(waiver)) {
      throw new Error(`owner waiver ${index} must be an object`);
    }
    const unknown = Object.keys(waiver).find((field) => !WAIVER_FIELDS.has(field));
    if (unknown !== undefined) throw new Error(`owner waiver ${index} has unknown field ${unknown}`);
    if (typeof waiver.issue !== "string" || !waiver.issue) {
      throw new Error(`owner waiver ${index} requires an issue identifier`);
    }
    if (typeof waiver.reason !== "string" || !waiver.reason.trim()) {
      throw new Error(`owner waiver ${index} requires a non-blank reason`);
    }
    if (seen.has(waiver.issue)) throw new Error(`duplicate owner waiver: ${waiver.issue}`);
    seen.add(waiver.issue);
    return {issue: waiver.issue, reason: waiver.reason};
  });
}

function ownerWaivers({mode, operatorWorkspace}) {
  if (mode === "contributor") {
    if (operatorWorkspace !== null) {
      throw new Error("contributor quote audit cannot receive an owner waiver source");
    }
    return [];
  }
  if (operatorWorkspace === null) return [];
  const ownerRoot = canonicalDirectory(operatorWorkspace, "operator workspace");
  const ledgerPath = join(ownerRoot, "book-build", "quote-review.json");
  if (!existsSync(ledgerPath)) return [];
  return validateWaivers(readJson(ledgerPath, "owner quote-review.json").waivers);
}

function defaultAuditRunner({command, args, cwd}) {
  return spawnSync(command, args, {cwd, encoding: "utf8"});
}

function persistedOutcome(packetRoot, waiverCount) {
  const ledgerPath = join(packetRoot, "book-build", "quote-review.json");
  if (!existsSync(ledgerPath)) throw new Error("quote auditor did not persist quote-review.json");
  const ledger = readJson(ledgerPath, "persisted quote-review.json");
  const allowed = new Set(["waivers", "audit"]);
  const unknown = Object.keys(ledger).find((field) => !allowed.has(field));
  if (unknown !== undefined) throw new Error(`persisted quote-review.json has unknown field ${unknown}`);
  const waivers = validateWaivers(ledger.waivers);
  if (waivers.length !== waiverCount) throw new Error("persisted quote-review.json changed the owner waiver count");
  const audit = ledger.audit;
  const expectedNotesHash = notesInventoryHash(packetRoot);
  if (
    audit === null
    || typeof audit !== "object"
    || audit.release !== true
    || !["passed", "failed"].includes(audit.status)
    || audit.notes_inventory_sha256 !== expectedNotesHash
  ) {
    throw new Error("persisted quote-review.json is not bound to the current release notes inventory");
  }
  return {audit, ledger, notesInventorySha256: expectedNotesHash, waivers};
}

export function runOwnerQuoteAudit({
  packetRoot,
  mode,
  operatorWorkspace = null,
  auditRunner = defaultAuditRunner,
}) {
  if (!new Set(["contributor", "operator"]).has(mode)) {
    throw new Error(`invalid quote-audit packet mode: ${String(mode)}`);
  }
  const packet = canonicalDirectory(packetRoot, "quote-audit packet root");
  const waivers = ownerWaivers({mode, operatorWorkspace});
  const ledgerPath = join(packet, "book-build", "quote-review.json");
  rmSync(ledgerPath, {force: true});
  writeFileSync(ledgerPath, `${JSON.stringify({waivers}, null, 2)}\n`, {mode: 0o600});

  const manifestPath = join(packet, "book-build", "source-manifest.json");
  const originalManifest = readFileSync(manifestPath);
  const manifest = readJson(manifestPath, "packet source-manifest.json");
  const sourceRoot = canonicalDirectory(join(packet, "book-build", "source-private"), "bound source-private");
  manifest.source_root = sourceRoot;
  let execution;
  try {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    execution = auditRunner({
      args: [AUDITOR, "--release", "--persist-audit", packet],
      command: process.execPath,
      cwd: REPOSITORY_ROOT,
    });
  } finally {
    writeFileSync(manifestPath, originalManifest);
  }

  const persisted = persistedOutcome(packet, waivers.length);
  if (execution?.error || execution?.status !== 0 || persisted.audit.status !== "passed") {
    throw new Error(
      `quote audit failed (${persisted.audit.hard_failures ?? "unknown"} hard failures, ${persisted.audit.unresolved_warnings ?? "unknown"} unresolved warnings)`,
    );
  }
  return {
    notesInventorySha256: persisted.notesInventorySha256,
    quoteCount: persisted.audit.quote_count,
    status: "passed",
    waiverCount: persisted.waivers.length,
  };
}
