#!/usr/bin/env node

import {randomUUID} from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {
  buildMigrationEvidenceReport,
  captureLiveSnapshot,
  mapConcurrent,
} from "./migration-evidence.mjs";

const SHA256 = /^[a-f0-9]{64}$/u;

function parseArgs(argv) {
  const options = {};
  const names = new Set(["--api-url", "--inventory", "--issue", "--output"]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!names.has(argument)) throw new Error(`unknown argument: ${argument}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
    options[argument.slice(2).replaceAll("-", "_")] = value;
    index += 1;
  }
  if (!options.api_url || !options.inventory || !options.issue || !options.output) {
    throw new Error("usage: capture-migration-evidence.mjs --inventory <path> --output <path> --api-url <url> --issue <I-number>");
  }
  return options;
}

function privateJson(path, label) {
  const target = resolve(path);
  const stats = lstatSync(target, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink() || (stats.mode & 0o077) !== 0) {
    throw new Error(`${label} is missing, unsafe, or not mode-0600`);
  }
  return JSON.parse(readFileSync(target, "utf8"));
}

function writePrivateJson(path, value) {
  const target = resolve(path);
  const bytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
  const existing = lstatSync(target, {throwIfNoEntry: false});
  if (existing?.isSymbolicLink() || (existing && !existing.isFile())) {
    throw new Error("migration evidence output is unsafe");
  }
  if (existing && readFileSync(target).equals(bytes)) {
    chmodSync(target, 0o600);
    return {mode: lstatSync(target).mode & 0o777, status: "unchanged"};
  }
  mkdirSync(dirname(target), {recursive: true, mode: 0o700});
  const temporary = `${target}.${randomUUID()}.tmp`;
  writeFileSync(temporary, bytes, {flag: "wx", mode: 0o600});
  renameSync(temporary, target);
  chmodSync(target, 0o600);
  return {mode: lstatSync(target).mode & 0o777, status: "written"};
}

async function catalog(baseUrl) {
  const response = await fetch(`${baseUrl.replace(/\/$/u, "")}/api/books`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`live catalog failed: HTTP ${response.status}`);
  const value = await response.json();
  const books = Array.isArray(value) ? value : value.books;
  if (!Array.isArray(books)) throw new Error("live catalog has no books array");
  return new Map(books.map((book) => [book.id, book]));
}

export async function captureMigrationEvidence({apiUrl, inventory, issue, onProgress = () => {}}) {
  if (!SHA256.test(inventory?.inventory_sha256 ?? "") || !Array.isArray(inventory?.entries)) {
    throw new Error("capture requires a verified migration inventory");
  }
  const books = await catalog(apiUrl);
  const unresolved = inventory.entries.filter((entry) => new Set([
    "packet-ready-source-missing", "workspace-incomplete", "live-only",
  ]).has(entry.class));
  const liveSnapshots = new Map();
  let completed = 0;
  const captured = await mapConcurrent(unresolved, 8, async (entry) => {
    const catalogRow = books.get(entry.id);
    if (!catalogRow) throw new Error(`live catalog is missing ${entry.id}`);
    const snapshot = await captureLiveSnapshot({
      baseUrl: apiUrl,
      catalogRow,
      id: entry.id,
    });
    completed += 1;
    onProgress({completed, id: entry.id, total: unresolved.length});
    return [entry.id, snapshot];
  });
  for (const [id, snapshot] of captured) {
    liveSnapshots.set(id, snapshot);
  }
  return buildMigrationEvidenceReport({
    inventory,
    liveSnapshots,
    sourceCandidates: new Map(),
    successorIssueId: issue,
  });
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const inventory = privateJson(options.inventory, "migration inventory");
  const report = await captureMigrationEvidence({
    apiUrl: options.api_url,
    inventory,
    issue: options.issue,
    onProgress: ({completed, id, total}) => {
      process.stderr.write(`captured ${completed}/${total}: ${id}\n`);
    },
  });
  const result = writePrivateJson(options.output, report);
  process.stdout.write(`${JSON.stringify({
    ...result,
    evidence_report_sha256: report.evidence_report_sha256,
    inventory_sha256: report.inventory_sha256,
    row_count: report.entries.length,
  }, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`capture-migration-evidence: ${error.message}\n`);
    process.exitCode = 1;
  });
}
