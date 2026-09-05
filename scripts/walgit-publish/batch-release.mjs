// ABOUTME: Drives the I369 rail batch: for each staged book, composes a grandfathered dossier from the reconcile journal, runs the release runner, audits parity, and journals the result.
// ABOUTME: Serialized and fail-closed: the batch stops at the first release that does not close live-verified or the first book that does not audit reproducible; a rerun resumes past finished books, and a book already on a real chain from the same commit is skipped.
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

import {auditBook, errorChain, loadLiveContext, packetFetcher as auditFetcher} from "./parity-audit.mjs";
import {preservedIdentity, registeredPreservation} from "./preservation-release.mjs";
import {tokenSourceFromFile} from "./publish-from-walgit.mjs";
import {createReadOnlyR2} from "./r2-read.mjs";

const ISSUE = "i369";

export function releaseIdFor({slug, walgitSha, revision = 1}) {
  return `${ISSUE}-${slug}-${walgitSha.slice(0, 8)}-r${revision}`;
}

/** The dossier the runner consumes, plus the basis on which this issue grandfathers it as release-eligible. */
export {preservedIdentity, registeredPreservation};

export function composeDossier({entry, journal, kind = "walgit"}) {
  if (kind === "walgit-preservation") {
    return {
      dossier: {milestone: "release-eligible", packet_sha256: entry.packet_sha256, release_source: {kind: "walgit-preservation", sha: entry.walgit_sha, slug: entry.id}},
      basis: {rule: "I369 preservation release: registered tree", record_sha256: entry.record_sha256, changes: 0, winner: null, reconciled_at: null},
    };
  }
  if (journal) {
    return {
      dossier: {milestone: "release-eligible", packet_sha256: journal.packet_sha256_after, release_source: {kind: "walgit", sha: journal.walgit_sha_after, slug: entry.id}},
      basis: {rule: "I369 grandfather: reconciled packet", changes: journal.changes.length, winner: journal.winner ?? null, reconciled_at: journal.reconciled_at ?? null},
    };
  }
  return {
    dossier: {milestone: "release-eligible", packet_sha256: entry.packet_sha256, release_source: {kind: "walgit", sha: entry.walgit_sha, slug: entry.id}},
    basis: {rule: "I369 grandfather: packet already reproducible", changes: 0, winner: null, reconciled_at: null},
  };
}

/**
 * Runs the batch. `release`, `audit`, and `reconstruct` are injectable so the
 * contract is testable without a network; the CLI wires the real runner.
 */
export async function runBatch({books, journals, batchJournal, release, audit, reconstruct, releasedSource = async () => null, kind = "walgit", now = () => new Date().toISOString(), writeJournal = () => {}, log = () => {}}) {
  for (const {entry, live} of books) {
    if (batchJournal.entries.some((row) => row.slug === entry.id && row.status === "live-verified")) {
      log(`${entry.id}: already live-verified in the batch journal; skipping`);
      continue;
    }
    const {dossier, basis} = composeDossier({entry, journal: journals[entry.id], kind});
    if (live?.served_from === "layer" && live.release_id) {
      const chain = await reconstruct(live.release_id);
      if (chain?.disposition === "live-verified" && (await releasedSource(live.release_id))?.sha === dossier.release_source.sha) {
        batchJournal.entries.push({slug: entry.id, release_id: live.release_id, status: "skipped-already-on-rail", parity: null, at: now()});
        writeJournal();
        log(`${entry.id}: current layer ${live.release_id} already reconstructs live-verified from ${dossier.release_source.sha.slice(0, 8)}; skipping`);
        continue;
      }
    }
    const releaseId = releaseIdFor({slug: entry.id, walgitSha: dossier.release_source.sha});
    log(`${entry.id}: releasing ${releaseId} (${basis.rule}, ${basis.changes} change(s))`);
    const outcome = await release({slug: entry.id, releaseId, dossier, basis});
    const alreadyClosed = outcome.status === "already-closed";
    if (outcome.status !== "live-verified" && !alreadyClosed) {
      batchJournal.entries.push({slug: entry.id, release_id: releaseId, status: outcome.status, phase: outcome.phase ?? null, error: outcome.error ?? null, parity: null, at: now()});
      writeJournal();
      log(`${entry.id}: STOP — release ended ${outcome.status}${outcome.phase ? ` at ${outcome.phase}` : ""}${outcome.error ? `: ${outcome.error}` : ""}`);
      return {status: "stopped", stoppedAt: entry.id, reason: outcome.status};
    }
    const parity = await audit(entry.id, dossier);
    if (parity.verdict !== "reproducible") {
      batchJournal.entries.push({slug: entry.id, release_id: releaseId, status: "parity-failed", parity: parity.verdict, at: now()});
      writeJournal();
      log(`${entry.id}: STOP — released but parity is ${parity.verdict}`);
      return {status: "stopped", stoppedAt: entry.id, reason: "parity-failed"};
    }
    batchJournal.entries.push({
      slug: entry.id, release_id: releaseId, status: "live-verified", parity: "reproducible",
      walgit_sha: dossier.release_source.sha, packet_sha256: dossier.packet_sha256, closure_sha256: outcome.closureSha256 ?? null, already_closed: alreadyClosed, basis, at: now(),
    });
    writeJournal();
    log(`${entry.id}: live-verified, parity reproducible`);
  }
  return {status: "completed"};
}

const readEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; load the read-only R2 key into the environment first`);
  return value;
};

const fetchMarker = async (deploymentUrl) => {
  const html = await (await fetch(deploymentUrl)).text();
  const marker = html.match(/<meta\b[^>]*name="build-commit"[^>]*content="([a-f0-9]{40})"/i)?.[1];
  if (!marker) throw new Error(`${deploymentUrl} carries no build-commit marker`);
  return marker;
};

const runnerCli = resolve(dirname(fileURLToPath(import.meta.url)), "../../packages/release-ops/dist/cli.js");

export async function main(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      inventory: {type: "string", default: ".infinity-notes/bookops/walgit-migration/inventory.json"},
      "reconcile-journal": {type: "string", default: ".infinity-notes/bookops/walgit-migration/reconcile-journal.json"},
      "batch-journal": {type: "string", default: ".infinity-notes/bookops/walgit-migration/batch-release-journal.json"},
      "releases-dir": {type: "string", default: ".infinity-notes/bookops/walgit-releases"},
      worker: {type: "string", default: "https://infinity-notes-api.dev-726.workers.dev"},
      "token-file": {type: "string"},
      walgit: {type: "string", default: "https://walgit-edge-production.up.railway.app/books"},
      "walgit-token-file": {type: "string"},
      "deployment-url": {type: "string", default: "https://ohmybeliefs.com"},
      "frontend-commit": {type: "string"},
      "validator-commit": {type: "string"},
      "pointer-key": {type: "string", default: "infinity-notes/active-release.json"},
      "releases-root": {type: "string", default: "infinity-notes/releases"},
      runner: {type: "string"},
      only: {type: "string", multiple: true, default: []},
      limit: {type: "string"},
      apply: {type: "boolean", default: false},
      "dry-run": {type: "boolean", default: false},
      preserved: {type: "boolean", default: false},
      "preserved-walgit": {type: "string", default: "https://walgit-edge-production.up.railway.app/preserved"},
      "bookops-root": {type: "string", default: ".infinity-notes/bookops"},
    },
  });
  if (values.apply === values["dry-run"]) throw new Error("exactly one of --dry-run or --apply is required");
  for (const flag of ["token-file", "walgit-token-file"]) if (!values[flag]) throw new Error(`--${flag} is required`);
  const r2 = createReadOnlyR2({accountId: readEnv("R2_ACCOUNT_ID"), accessKeyId: readEnv("R2_ACCESS_KEY_ID"), secretAccessKey: readEnv("R2_SECRET_ACCESS_KEY"), bucket: readEnv("R2_BUCKET_NAME")});
  const inventory = JSON.parse(readFileSync(resolve(values.inventory), "utf8"));
  const reconcilePath = resolve(values["reconcile-journal"]);
  const journals = {};
  if (existsSync(reconcilePath)) for (const row of JSON.parse(readFileSync(reconcilePath, "utf8")).entries) journals[row.slug] = row;
  const batchPath = resolve(values["batch-journal"]);
  const batchJournal = existsSync(batchPath) ? JSON.parse(readFileSync(batchPath, "utf8")) : {schema_version: 1, kind: "walgit/batch-release-journal", issue: "I369", entries: []};
  const writeJournal = () => { mkdirSync(dirname(batchPath), {recursive: true}); writeFileSync(batchPath, `${JSON.stringify(batchJournal, null, 2)}\n`); };
  const {livePrefixes} = await loadLiveContext(r2, values["pointer-key"]);

  const kind = values.preserved ? "walgit-preservation" : "walgit";
  const walgit = (values.preserved ? values["preserved-walgit"] : values.walgit).replace(/\/$/, "");
  const tokenSource = tokenSourceFromFile(values["walgit-token-file"]);
  const fetcher = auditFetcher({walgit, tokenSource, kind});
  let entries;
  if (values.preserved) {
    entries = [];
    for (const entry of inventory.entries.filter((candidate) => candidate.class === "workspace-incomplete").sort((left, right) => (left.id < right.id ? -1 : 1))) {
      if (values.only.length > 0 && !values.only.includes(entry.id)) continue;
      const registered = registeredPreservation(resolve(values["bookops-root"]), entry.id);
      if (!registered) throw new Error(`no preservation registration event for ${entry.id}`);
      entries.push(await preservedIdentity({slug: entry.id, registered, fetchPreserved: fetcher}));
    }
  } else {
    entries = inventory.entries.filter((entry) => entry.class === "already-staged").sort((left, right) => (left.id < right.id ? -1 : 1));
    if (values.only.length > 0) entries = entries.filter((entry) => values.only.includes(entry.id));
  }
  if (values.limit) entries = entries.slice(0, Number(values.limit));
  const books = entries.map((entry) => ({entry, live: livePrefixes[entry.id]}));
  const frontendCommit = values["frontend-commit"] ?? (await fetchMarker(values["deployment-url"]));
  const commonArgs = ["--worker", values.worker, "--token-file", values["token-file"], "--pointer-key", values["pointer-key"], "--releases-root", values["releases-root"]];
  const runner = values.runner ? resolve(values.runner) : runnerCli;
  const log = (line) => process.stderr.write(`${line}\n`);

  const runnerJson = (args, logPath) => {
    const result = spawnSync(process.execPath, [runner, ...args], {encoding: "utf8", maxBuffer: 64 * 1024 * 1024});
    if (logPath) { mkdirSync(dirname(logPath), {recursive: true}); writeFileSync(logPath, result.stderr ?? ""); }
    try { return {code: result.status, json: JSON.parse(result.stdout)}; } catch { return {code: result.status, json: null, stderr: (result.stderr ?? "").slice(-2000)}; }
  };

  const releasedSource = async (releaseId) => {
    const plan = await r2.get(`${values["releases-root"]}/_private/releases/${releaseId}/release/plan.json`);
    return plan === null ? null : JSON.parse(plan.bytes.toString("utf8")).source_provenance ?? null;
  };
  const reconstruct = async (releaseId) => {
    const {json} = runnerJson(["reconstruct", "--release", releaseId, ...commonArgs]);
    return json ?? {disposition: "none"};
  };
  const release = async ({releaseId, dossier, basis}) => {
    const dir = resolve(values["releases-dir"], releaseId);
    mkdirSync(dir, {recursive: true});
    const dossierPath = join(dir, "dossier.json");
    writeFileSync(dossierPath, `${JSON.stringify(dossier, null, 2)}\n`);
    writeFileSync(join(dir, "grandfather-basis.json"), `${JSON.stringify({issue: "I369", ...basis}, null, 2)}\n`);
    if (!values.apply) return {status: "dry-run"};
    const {code, json, stderr} = runnerJson([
      "run", "--dossier", dossierPath, "--release", releaseId, ...commonArgs,
      "--walgit", walgit, "--walgit-token-file", values["walgit-token-file"],
      "--frontend-commit", frontendCommit, "--deployment-url", values["deployment-url"],
      ...(values["validator-commit"] ? ["--validator-commit", values["validator-commit"]] : []),
    ], join(dir, "runner.log"));
    if (!json) return {status: "runner-error", error: `exit ${code}: ${stderr ?? ""}`.slice(0, 500)};
    return {status: json.status, closureSha256: json.closure?.closureSha256 ?? null, phase: json.phase ?? null, error: json.error ?? null};
  };
  const audit = async (slug, dossier) => {
    const fresh = await loadLiveContext(r2, values["pointer-key"]);
    return auditBook({
      entry: {id: slug, walgit_sha: dossier.release_source.sha, packet_sha256: dossier.packet_sha256},
      livePrefixes: fresh.livePrefixes, r2,
      fetchPacket: fetcher,
      catalogRows: fresh.catalogRows,
    });
  };

  if (!values.apply) {
    log(`dry-run: ${books.length} book(s); frontend marker ${frontendCommit}`);
    for (const {entry, live} of books) {
      const {dossier, basis} = composeDossier({entry, journal: journals[entry.id], kind});
      log(`${entry.id}: would release ${releaseIdFor({slug: entry.id, walgitSha: dossier.release_source.sha})} from ${live?.served_from ?? "unresolved"}${live?.release_id ? ` (${live.release_id})` : ""} — ${basis.rule}, ${basis.changes} change(s)`);
    }
    process.stdout.write(`${JSON.stringify({mode: "dry-run", books: books.length, frontend_commit: frontendCommit})}\n`);
    return 0;
  }
  const outcome = await runBatch({books, journals, batchJournal, release, audit, reconstruct, releasedSource, kind, writeJournal, log});
  const counts = {};
  for (const row of batchJournal.entries) counts[row.status] = (counts[row.status] ?? 0) + 1;
  process.stdout.write(`${JSON.stringify({mode: "apply", ...outcome, counts, journal: batchPath})}\n`);
  return outcome.status === "completed" ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => {
    process.stderr.write(`${errorChain(error)}\n`);
    process.exit(1);
  });
}
