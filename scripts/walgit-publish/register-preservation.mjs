// ABOUTME: Driver to register the source-absent published books as Walgit preservation records, reconcile-only or apply.
// ABOUTME: Captures each book from the deployed Worker, builds a preserved/<slug> tree and record, and on apply pushes it and records a BookOps event.
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {recordPreservationRegistration} from "./bookops-events.mjs";
import {ensureWalgitRepository, pushTreeToWalgit} from "./git-client.mjs";
import {capturePublishedContent, mapConcurrent} from "./migration-evidence.mjs";
import {buildPreservationRecord, buildPreservationTree} from "./preservation.mjs";

function driftCounts(drift) {
  const counts = (group) => Object.fromEntries(Object.entries(group).map(([key, list]) => [key, list.length]));
  return {assets: counts(drift.assets), notes: counts(drift.notes)};
}

export async function registerPreservation({
  ids,
  recordedById,
  catalogById,
  worker,
  apply,
  walgitBaseUrl = null,
  tokenSource = null,
  bookopsRoot = null,
  alreadyStaged = new Set(),
  fetchImpl = fetch,
  tempRoot = tmpdir(),
  now = () => new Date(),
  concurrency = 4,
  captureImpl = capturePublishedContent,
  ensureRepo = ensureWalgitRepository,
  pushTree = pushTreeToWalgit,
  appendRegistration = recordPreservationRegistration,
}) {
  if (!Array.isArray(ids) || ids.length === 0) throw new Error("no books to register");
  if (apply && (!walgitBaseUrl || !tokenSource || !bookopsRoot)) {
    throw new Error("apply requires walgitBaseUrl, tokenSource, and bookopsRoot");
  }
  const results = await mapConcurrent(ids, Math.max(1, concurrency), async (id) => {
    // A book that already has a packet is a caller error, not a per-book
    // transient, so it is not isolated.
    if (alreadyStaged.has(id)) {
      throw new Error(`${id} already has a books/ packet and is already managed; preservation refused`);
    }
    try {
      return await registerOne(id);
    } catch (error) {
      return {id, reconciles: false, status: "failed", error: error instanceof Error ? error.message : String(error)};
    }
  });
  return {
    mode: apply ? "apply" : "reconcile",
    worker,
    count: results.length,
    reconciled: results.filter((result) => result.status !== "failed" && result.reconciles).length,
    drifted: results.filter((result) => result.status !== "failed" && !result.reconciles).length,
    failed: results.filter((result) => result.status === "failed").length,
    results,
  };

  async function registerOne(id) {
    const recordedSnapshot = recordedById.get(id);
    const catalogRow = catalogById.get(id);
    if (!recordedSnapshot) throw new Error(`no recorded snapshot for ${id}`);
    if (!catalogRow) throw new Error(`no catalog row for ${id}`);
    const content = await captureImpl({baseUrl: worker, catalogRow, fetchImpl, id});
    const treeRoot = mkdtempSync(join(resolve(tempRoot), `preserve-${id}-`));
    try {
      buildPreservationTree(content, treeRoot);
      const record = buildPreservationRecord({treeRoot, content, recordedSnapshot, workerBaseUrl: worker});
      const summary = {
        id,
        reconciles: record.live_snapshot.reconciles,
        record_sha256: record.record_sha256,
        drift: record.drift ? driftCounts(record.drift) : null,
      };
      if (!apply) return {...summary, status: "reconciled"};
      writeFileSync(join(treeRoot, "PRESERVATION.json"), `${JSON.stringify(record, null, 2)}\n`, {mode: 0o600});
      await ensureRepo({baseUrl: walgitBaseUrl, slug: id, tokenSource});
      const pushed = await pushTree({
        baseUrl: walgitBaseUrl,
        slug: id,
        treeRoot,
        commitMessage: `Preserve published bytes ${record.record_sha256}`,
        tokenSource,
        now,
      });
      const event = appendRegistration({
        runtimeRoot: bookopsRoot,
        slug: id,
        walgitSha: pushed.sha,
        preservationRecordSha256: record.record_sha256,
        liveSnapshotSha256: record.live_snapshot.current_sha256,
        reconciles: record.live_snapshot.reconciles,
        now,
      });
      return {...summary, status: pushed.status, walgit_sha: pushed.sha, event_id: event.eventId};
    } finally {
      rmSync(treeRoot, {recursive: true, force: true});
    }
  }
}

function loadInputs({inventoryPath, evidencePath}) {
  const inventory = JSON.parse(readFileSync(resolve(inventoryPath), "utf8"));
  const evidence = JSON.parse(readFileSync(resolve(evidencePath), "utf8"));
  const ids = inventory.entries.filter((entry) => entry.class === "workspace-incomplete").map((entry) => entry.id).sort();
  const alreadyStaged = new Set(inventory.entries.filter((entry) => entry.class === "already-staged").map((entry) => entry.id));
  const recordedById = new Map(evidence.entries.map((entry) => [entry.id, entry.live_snapshot]));
  return {ids, alreadyStaged, recordedById};
}

function tokenSourceFromFile(path) {
  return async () => readFileSync(resolve(path), "utf8").trim();
}

function parseArgs(argv) {
  const flags = new Set(["--dry-run", "--apply"]);
  const values = new Map();
  const switches = new Set();
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flags.has(flag)) { switches.add(flag); continue; }
    if (!flag.startsWith("--")) throw new Error(`unexpected argument ${flag}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    values.set(flag, value);
    i += 1;
  }
  if (switches.has("--dry-run") === switches.has("--apply")) {
    throw new Error("exactly one of --dry-run or --apply is required");
  }
  return {values, apply: switches.has("--apply")};
}

export async function main(argv = process.argv.slice(2)) {
  const {values, apply} = parseArgs(argv);
  const worker = (values.get("--worker") ?? "").replace(/\/$/u, "");
  if (!/^https?:\/\//u.test(worker)) throw new Error("--worker must be an http(s) URL");
  const inventoryPath = values.get("--inventory") ?? ".infinity-notes/bookops/walgit-migration/inventory.json";
  const evidencePath = values.get("--evidence") ?? ".infinity-notes/bookops/walgit-migration/disposition-evidence.json";
  const {ids: allIds, alreadyStaged, recordedById} = loadInputs({inventoryPath, evidencePath});
  const only = values.get("--only");
  const ids = only ? allIds.filter((id) => id === only) : allIds;
  if (ids.length === 0) throw new Error(only ? `--only ${only} is not an unmanaged book` : "no unmanaged books found");

  const catalog = await (await fetch(`${worker}/api/books`)).json();
  const rows = Array.isArray(catalog) ? catalog : catalog.books;
  const catalogById = new Map(rows.map((row) => [row.id, row]));

  const out = await registerPreservation({
    ids,
    recordedById,
    catalogById,
    worker,
    apply,
    alreadyStaged,
    walgitBaseUrl: apply ? (values.get("--walgit") ?? "").replace(/\/$/u, "") : null,
    tokenSource: apply ? tokenSourceFromFile(values.get("--walgit-token-file")) : null,
    bookopsRoot: apply ? (values.get("--bookops-root") ?? ".infinity-notes/bookops") : null,
    concurrency: Number(values.get("--concurrency") ?? (apply ? 4 : 8)),
  });
  const report = values.get("--report");
  if (report) writeFileSync(resolve(report), `${JSON.stringify(out, null, 2)}\n`, {mode: 0o600});
  process.stdout.write(`${JSON.stringify({...out, results: out.results.length}, null, 2)}\n`);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
