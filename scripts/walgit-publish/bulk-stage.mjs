#!/usr/bin/env node

import {createHash, randomUUID} from "node:crypto";
import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  statfsSync,
  writeSync,
} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {canonicalJson} from "./bookops-events.mjs";
import {stageOperatorPacket} from "./stage-packet.mjs";

const SHA1 = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function checkedBatchSize(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 10) {
    throw new Error("bulk staging batch size must be at most 10 and at least 1");
  }
  return value;
}

function checkedWave(value, apply) {
  if (apply && (!Number.isSafeInteger(value) || value < 1)) {
    throw new Error("bulk staging apply requires an explicit wave number");
  }
  if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) {
    throw new Error("bulk staging wave must be a positive integer");
  }
  return value ?? 1;
}

function checkedInventory(inventory) {
  if (inventory?.schema_version !== 1 || !SHA256.test(inventory.inventory_sha256 ?? "") || !Array.isArray(inventory.entries)) {
    throw new Error("bulk staging requires an applied schema-v1 migration inventory");
  }
  const ids = new Set();
  for (const entry of inventory.entries) {
    if (!SLUG.test(entry?.id ?? "") || ids.has(entry.id)) throw new Error("migration inventory contains an invalid or duplicate id");
    ids.add(entry.id);
  }
  return inventory;
}

function exactJournalMatch(journalEntries, slug, packetSha256) {
  return [...journalEntries].reverse().find((entry) =>
    entry?.slug === slug
    && entry.packet_sha256 === packetSha256
    && entry.verification_status === "passed"
    && SHA1.test(entry.walgit_sha ?? ""));
}

function journalRow({entry, prepared, pushed, inventorySha256, now}) {
  if (!SHA1.test(pushed.sha ?? "") || pushed.verified !== true) {
    throw new Error(`remote verification failed for ${entry.id}`);
  }
  if (!SHA256.test(prepared.packetSha256 ?? "") || !SHA256.test(prepared.corpusSha256 ?? "")) {
    throw new Error(`prepared packet identity is invalid for ${entry.id}`);
  }
  const identity = {
    corpus_sha256: prepared.corpusSha256,
    inventory_sha256: inventorySha256,
    kind: "walgit/catalog-packet-staged",
    packet_sha256: prepared.packetSha256,
    slug: entry.id,
    walgit_sha: pushed.sha,
  };
  return {
    ...identity,
    event_id: sha256(canonicalJson(identity)),
    recorded_at: now().toISOString(),
    repo_verification: "main-sha-and-tree-matched",
    schema_version: 1,
    verification_status: "passed",
  };
}

export async function runBulkStage({
  inventory: rawInventory,
  journalEntries,
  apply = false,
  wave: rawWave,
  batchSize: rawBatchSize = 10,
  initialRepositoryIds = new Set(),
  now = () => new Date(),
}, effects) {
  const inventory = checkedInventory(rawInventory);
  const batchSize = checkedBatchSize(rawBatchSize);
  const wave = checkedWave(rawWave, apply);
  if (!Array.isArray(journalEntries) || !(initialRepositoryIds instanceof Set)) {
    throw new Error("bulk staging journal or repository census is invalid");
  }
  for (const name of ["prepare", "capacity", "ensureRepository", "materialize", "push", "appendJournal", "reconcile"]) {
    if (typeof effects?.[name] !== "function") throw new Error(`bulk staging effect is missing: ${name}`);
  }

  const candidates = inventory.entries
    .filter((entry) => entry.class === "canonical-ready")
    .sort((left, right) => left.id.localeCompare(right.id));
  const start = (wave - 1) * batchSize;
  const selected = candidates.slice(start, start + batchSize);
  const prepared = [];
  for (const entry of selected) {
    const value = await effects.prepare({apply, entry, inventory, wave});
    if (
      !Number.isSafeInteger(value?.bytes)
      || value.bytes < 0
      || !SHA256.test(value.packetSha256 ?? "")
      || !SHA256.test(value.corpusSha256 ?? "")
    ) throw new Error(`packet preparation returned invalid evidence for ${entry.id}`);
    prepared.push({entry, ...value});
  }
  const estimatedBytes = prepared.reduce((total, entry) => total + entry.bytes, 0);
  if (!apply) {
    return {
      estimatedBytes,
      inventorySha256: inventory.inventory_sha256,
      mode: "dry-run",
      proposals: prepared.map((entry) => ({
        bytes: entry.bytes,
        corpusSha256: entry.corpusSha256,
        packetSha256: entry.packetSha256,
        slug: entry.entry.id,
        workspacePath: entry.entry.workspace_path,
      })),
      wave,
    };
  }

  await effects.capacity({estimatedCount: prepared.length, totalBytes: estimatedBytes, wave});
  const expectedRepositoryIds = new Set(initialRepositoryIds);
  const completed = [];
  for (const item of prepared) {
    const existing = exactJournalMatch(journalEntries, item.entry.id, item.packetSha256);
    if (existing) {
      expectedRepositoryIds.add(item.entry.id);
      completed.push({sha: existing.walgit_sha, slug: item.entry.id, status: "journaled"});
      continue;
    }
    await effects.ensureRepository({entry: item.entry, prepared: item, wave});
    await effects.materialize({entry: item.entry, prepared: item, wave});
    const pushed = await effects.push({entry: item.entry, prepared: item, wave});
    const row = journalRow({
      entry: item.entry,
      inventorySha256: inventory.inventory_sha256,
      now,
      prepared: item,
      pushed,
    });
    await effects.appendJournal({row, wave});
    journalEntries.push(row);
    expectedRepositoryIds.add(item.entry.id);
    completed.push({sha: row.walgit_sha, slug: item.entry.id, status: pushed.status});
  }
  const reconciliation = await effects.reconcile({expectedRepositoryIds, wave});
  if (reconciliation?.status !== "passed" || reconciliation.count !== expectedRepositoryIds.size) {
    throw new Error("walgit repository count reconciliation failed");
  }
  return {
    completed,
    estimatedBytes,
    inventorySha256: inventory.inventory_sha256,
    mode: "apply",
    reconciliation,
    wave,
  };
}

export function readBulkJournal(path) {
  if (!existsSync(path)) return [];
  const stats = lstatSync(path);
  if (!stats.isFile() || stats.isSymbolicLink()) throw new Error("bulk staging journal must be a canonical regular file");
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line, index) => {
    let row;
    try { row = JSON.parse(line); } catch (error) {
      throw new Error(`bulk staging journal line ${index + 1} is invalid JSON: ${error.message}`);
    }
    const identity = {
      corpus_sha256: row.corpus_sha256,
      inventory_sha256: row.inventory_sha256,
      kind: row.kind,
      packet_sha256: row.packet_sha256,
      slug: row.slug,
      walgit_sha: row.walgit_sha,
    };
    if (
      row.schema_version !== 1
      || row.event_id !== sha256(canonicalJson(identity))
      || !SLUG.test(row.slug ?? "")
      || !SHA1.test(row.walgit_sha ?? "")
      || !SHA256.test(row.packet_sha256 ?? "")
      || !SHA256.test(row.corpus_sha256 ?? "")
      || row.verification_status !== "passed"
    ) throw new Error(`bulk staging journal line ${index + 1} has invalid evidence`);
    return row;
  });
}

export function appendBulkJournal({path, row}) {
  const target = resolve(path);
  const current = readBulkJournal(target);
  const duplicate = current.find((entry) => entry.event_id === row.event_id);
  if (duplicate) {
    if (canonicalJson(duplicate) !== canonicalJson(row)) throw new Error(`bulk journal event conflicts: ${row.event_id}`);
    return {status: "existing"};
  }
  mkdirSync(dirname(target), {recursive: true, mode: 0o700});
  const existing = lstatSync(target, {throwIfNoEntry: false});
  if (existing?.isSymbolicLink() || (existing && !existing.isFile())) {
    throw new Error("bulk staging journal target is unsafe");
  }
  const descriptor = openSync(target, "a", 0o600);
  try {
    writeSync(descriptor, `${canonicalJson(row)}\n`);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
  chmodSync(target, 0o600);
  readBulkJournal(target);
  return {status: "appended"};
}

function capacityEffect({root, maxWaveBytes, minimumFreeBytes}) {
  return async ({totalBytes}) => {
    const stats = statfsSync(root);
    const available = Number(stats.bavail) * Number(stats.bsize);
    if (totalBytes > maxWaveBytes) throw new Error(`wave packet bytes ${totalBytes} exceed budget ${maxWaveBytes}`);
    if (available - totalBytes < minimumFreeBytes) {
      throw new Error(`storage budget exceeded: ${available} available, ${minimumFreeBytes} required after staging`);
    }
    return {availableBytes: available, status: "ok"};
  };
}

async function listRepositories({baseUrl, token}) {
  const root = new URL(baseUrl);
  const response = await fetch(new URL("/api/v1/owners/books/repos", root), {
    headers: {authorization: `Bearer ${token}`},
  });
  if (!response.ok) throw new Error(`walgit repository census failed: HTTP ${response.status}`);
  const value = await response.json();
  if (!Array.isArray(value) || !value.every((id) => SLUG.test(id))) {
    throw new Error("walgit repository census is malformed");
  }
  return new Set(value);
}

async function ensureRepository({baseUrl, slug, token}) {
  const remote = new URL(`${slug}.git`, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  const response = await fetch(remote, {
    headers: {authorization: `Bearer ${token}`},
    method: "PUT",
  });
  if (![200, 201, 409].includes(response.status)) {
    throw new Error(`walgit repository creation failed for ${slug}: HTTP ${response.status}`);
  }
  return {status: response.status === 409 ? "existing" : "created"};
}

function parseArgs(argv) {
  const options = {apply: false, batchSize: 10, wave: undefined};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--dry-run") { options.apply = false; continue; }
    if (argument === "--apply") { options.apply = true; continue; }
    if (["--wave", "--batch-size"].includes(argument)) {
      const value = Number(argv[index + 1]);
      if (!Number.isSafeInteger(value)) throw new Error(`${argument} requires an integer`);
      options[argument === "--wave" ? "wave" : "batchSize"] = value;
      index += 1;
      continue;
    }
    if (["--base-url", "--inventory", "--journal", "--token-env"].includes(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
      options[argument.slice(2).replaceAll("-", "_")] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  checkedBatchSize(options.batchSize);
  checkedWave(options.wave, options.apply);
  return options;
}

function readAppliedInventory(path) {
  const stats = lstatSync(path, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink()) throw new Error("applied migration inventory is missing or unsafe");
  return checkedInventory(JSON.parse(readFileSync(path, "utf8")));
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const inventoryPath = resolve(options.inventory ?? join(root, ".infinity-notes", "bookops", "walgit-migration", "inventory.json"));
  const journalPath = resolve(options.journal ?? join(root, ".infinity-notes", "bookops", "walgit-migration", "journal.jsonl"));
  const inventory = readAppliedInventory(inventoryPath);
  const journalEntries = readBulkJournal(journalPath);
  const tokenEnv = options.token_env ?? "WALGIT_TOKEN_ME";
  let token = "";
  let initialRepositoryIds = new Set();
  if (options.apply) {
    if (!options.base_url) throw new Error("--apply requires --base-url");
    token = process.env[tokenEnv] ?? "";
    if (!token) throw new Error(`--apply requires protected token environment ${tokenEnv}`);
    initialRepositoryIds = await listRepositories({baseUrl: options.base_url, token});
  }
  const effects = {
    appendJournal({row}) { return appendBulkJournal({path: journalPath, row}); },
    capacity: capacityEffect({
      maxWaveBytes: Number(process.env.WALGIT_MIGRATION_MAX_WAVE_BYTES ?? 500 * 1024 * 1024),
      minimumFreeBytes: Number(process.env.WALGIT_MIGRATION_MIN_FREE_BYTES ?? 2 * 1024 * 1024 * 1024),
      root,
    }),
    ensureRepository({entry}) {
      return ensureRepository({baseUrl: options.base_url, slug: entry.id, token});
    },
    prepare({entry}) {
      const book = join(root, entry.workspace_path);
      const preview = stageOperatorPacket({
        apply: false,
        book,
        out: join(root, ".infinity-notes", "bookops", "walgit-migration", "packets", entry.id, "preview"),
        slug: entry.id,
      });
      return {
        bytes: preview.inventory.reduce((total, file) => total + file.bytes, 0),
        corpusSha256: preview.sourceCorpusSha256,
        packetPath: join(root, ".infinity-notes", "bookops", "walgit-migration", "packets", entry.id, preview.packetSha256),
        packetSha256: preview.packetSha256,
      };
    },
    materialize({entry, prepared}) {
      const applied = stageOperatorPacket({
        apply: true,
        book: join(root, entry.workspace_path),
        out: prepared.packetPath,
        slug: entry.id,
      });
      if (applied.packetSha256 !== prepared.packetSha256 || applied.sourceCorpusSha256 !== prepared.corpusSha256) {
        throw new Error(`packet identity changed while materializing ${entry.id}`);
      }
      return applied;
    },
    async push({entry, prepared}) {
      const {pushPacketToWalgit} = await import("./git-client.mjs");
      return pushPacketToWalgit({
        baseUrl: options.base_url,
        packetRoot: prepared.packetPath,
        packetSha256: prepared.packetSha256,
        slug: entry.id,
        tokenSource: () => token,
      });
    },
    async reconcile({expectedRepositoryIds}) {
      const actual = await listRepositories({baseUrl: options.base_url, token});
      const expected = [...expectedRepositoryIds].sort();
      const observed = [...actual].sort();
      if (canonicalJson(expected) !== canonicalJson(observed)) {
        throw new Error(`walgit repository census drift: expected ${expected.length}, observed ${observed.length}`);
      }
      return {count: actual.size, status: "passed"};
    },
  };
  try {
    const result = await runBulkStage({
      apply: options.apply,
      batchSize: options.batchSize,
      initialRepositoryIds,
      inventory,
      journalEntries,
      wave: options.wave,
    }, effects);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } finally {
    token = "";
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`bulk-stage: ${error.message}\n`);
    process.exitCode = 1;
  });
}
