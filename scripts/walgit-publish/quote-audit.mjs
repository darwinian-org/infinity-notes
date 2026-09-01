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
import {isDeepStrictEqual} from "node:util";
import {fileURLToPath} from "node:url";

import {notesInventoryHash} from "../booklib/validate-ledgers.mjs";

const AUDITOR = fileURLToPath(new URL("../book-rewrite/audit-quote-integrity.mjs", import.meta.url));
const REPOSITORY_ROOT = resolve(dirname(AUDITOR), "..", "..");
const WAIVER_FIELDS = new Set(["issue", "reason"]);
const PUBLIC_QUOTE_POLICY_FIELDS = new Set([
  "schema_version",
  "mode",
  "status",
  "reviewer",
  "reviewed_at",
  "rationale",
  "notes_inventory_sha256",
  "quote_count",
  "inline_quoted_spans",
  "unmarked_verbatim_runs",
  "recording",
]);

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

function validatePublicQuotePolicy(policy) {
  if (policy === undefined) return undefined;
  if (policy === null || typeof policy !== "object" || Array.isArray(policy)) {
    throw new Error("owner public_quote_policy must be an object");
  }
  const unknown = Object.keys(policy).find((field) => !PUBLIC_QUOTE_POLICY_FIELDS.has(field));
  if (unknown !== undefined) throw new Error(`owner public_quote_policy has unknown field ${unknown}`);
  if (
    policy.schema_version !== 1
    || policy.mode !== "paraphrase_only_no_source_quotations"
    || policy.status !== "approved"
    || policy.reviewer === null
    || typeof policy.reviewer !== "object"
    || Array.isArray(policy.reviewer)
    || typeof policy.reviewer.identity !== "string"
    || !policy.reviewer.identity.trim()
    || typeof policy.reviewer.role !== "string"
    || !policy.reviewer.role.trim()
    || typeof policy.reviewed_at !== "string"
    || !Number.isFinite(Date.parse(policy.reviewed_at))
    || typeof policy.rationale !== "string"
    || !policy.rationale.trim()
    || typeof policy.notes_inventory_sha256 !== "string"
    || !/^[a-f0-9]{64}$/u.test(policy.notes_inventory_sha256)
    || policy.quote_count !== 0
    || policy.inline_quoted_spans !== 0
    || policy.unmarked_verbatim_runs !== 0
  ) {
    throw new Error("owner public_quote_policy is not a complete approved zero-quotation decision");
  }
  return policy;
}

function ownerReviewEvidence({mode, operatorWorkspace}) {
  if (mode === "contributor") {
    if (operatorWorkspace !== null) {
      throw new Error("contributor quote audit cannot receive an owner waiver source");
    }
    return {publicQuotePolicy: undefined, waivers: []};
  }
  if (operatorWorkspace === null) return {publicQuotePolicy: undefined, waivers: []};
  const ownerRoot = canonicalDirectory(operatorWorkspace, "operator workspace");
  const ledgerPath = join(ownerRoot, "book-build", "quote-review.json");
  if (!existsSync(ledgerPath)) return {publicQuotePolicy: undefined, waivers: []};
  const ledger = readJson(ledgerPath, "owner quote-review.json");
  return {
    publicQuotePolicy: validatePublicQuotePolicy(ledger.public_quote_policy),
    waivers: validateWaivers(ledger.waivers),
  };
}

function defaultAuditRunner({command, args, cwd}) {
  return spawnSync(command, args, {cwd, encoding: "utf8"});
}

function persistedOutcome(packetRoot, waiverCount, expectedPublicQuotePolicy) {
  const ledgerPath = join(packetRoot, "book-build", "quote-review.json");
  if (!existsSync(ledgerPath)) throw new Error("quote auditor did not persist quote-review.json");
  const ledger = readJson(ledgerPath, "persisted quote-review.json");
  const allowed = new Set(["waivers", "audit", "public_quote_policy"]);
  const unknown = Object.keys(ledger).find((field) => !allowed.has(field));
  if (unknown !== undefined) throw new Error(`persisted quote-review.json has unknown field ${unknown}`);
  const waivers = validateWaivers(ledger.waivers);
  if (waivers.length !== waiverCount) throw new Error("persisted quote-review.json changed the owner waiver count");
  if (!isDeepStrictEqual(ledger.public_quote_policy, expectedPublicQuotePolicy)) {
    throw new Error("persisted quote-review.json changed the owner public quote policy");
  }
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
  if (
    expectedPublicQuotePolicy !== undefined
    && expectedPublicQuotePolicy.notes_inventory_sha256 !== expectedNotesHash
  ) {
    throw new Error("owner public_quote_policy is not bound to the packet notes inventory");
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
  const {publicQuotePolicy, waivers} = ownerReviewEvidence({mode, operatorWorkspace});
  const ledgerPath = join(packet, "book-build", "quote-review.json");
  rmSync(ledgerPath, {force: true});
  const ownerLedger = publicQuotePolicy === undefined
    ? {waivers}
    : {waivers, public_quote_policy: publicQuotePolicy};
  writeFileSync(ledgerPath, `${JSON.stringify(ownerLedger, null, 2)}\n`, {mode: 0o600});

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

  const persisted = persistedOutcome(packet, waivers.length, publicQuotePolicy);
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
