#!/usr/bin/env node

import {lstatSync, readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {
  buildDispositionRegistryFromEvidence,
  validateDispositionRegistry,
  writeDispositionRegistry,
} from "./migration-dispositions.mjs";

function parseArgs(argv) {
  const options = {};
  const names = new Set([
    "--decided-at", "--evidence", "--inventory", "--output",
    "--owner", "--owner-role", "--repair-now",
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!names.has(argument)) throw new Error(`unknown argument: ${argument}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
    options[argument.slice(2).replaceAll("-", "_")] = value;
    index += 1;
  }
  for (const required of ["decided_at", "evidence", "inventory", "output", "owner", "owner_role"]) {
    if (!options[required]) throw new Error(`missing --${required.replaceAll("_", "-")}`);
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

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const inventory = privateJson(options.inventory, "migration inventory");
  const evidenceReport = privateJson(options.evidence, "migration evidence report");
  const recoveryDispositions = new Map(String(options.repair_now ?? "")
    .split(",").map((id) => id.trim()).filter(Boolean).map((id) => [id, "repair-now"]));
  const registry = buildDispositionRegistryFromEvidence({
    decidedAt: options.decided_at,
    evidenceReport,
    inventory,
    owner: {identity: options.owner, role: options.owner_role},
    recoveryDispositions,
  });
  validateDispositionRegistry({inventory, registry});
  const result = writeDispositionRegistry({path: options.output, registry});
  process.stdout.write(`${JSON.stringify({
    ...result,
    disposition_sha256: registry.disposition_sha256,
    inventory_sha256: registry.inventory_sha256,
    row_count: registry.entries.length,
  }, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.exitCode = main();
  } catch (error) {
    process.stderr.write(`apply-migration-dispositions: ${error.message}\n`);
    process.exitCode = 1;
  }
}
