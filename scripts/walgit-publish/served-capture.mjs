// ABOUTME: Captures the bytes production serves for a book straight from storage into a source-shaped tree, and builds the preservation record that binds that tree.
// ABOUTME: Only meta.json, notes, and assets are captured; every derived object is rebuilt by the release builder, so the tree reproduces the served book through the runner.
import {createHash} from "node:crypto";
import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

import {canonicalJson, recordServedCaptureRegistration} from "./bookops-events.mjs";
import {ensureWalgitRepository, pushTreeToWalgit} from "./git-client.mjs";
import {auditBook, errorChain, loadLiveContext} from "./parity-audit.mjs";
import {ABSENT_EVIDENCE, NON_CLAIM} from "./preservation.mjs";
import {preservationTreeDigest, preservationTreeFiles, synthesizeImageManifest, verifyPreservedTree} from "./preservation-release.mjs";
import {tokenSourceFromFile} from "./publish-from-walgit.mjs";
import {createReadOnlyR2} from "./r2-read.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const safeRelative = (path) => path.length > 0 && !path.startsWith("/") && !path.includes("\\") && !path.includes("\0")
  && path.split("/").every((part) => part && part !== "." && part !== "..");

/** Source objects are what the release builder reads; everything else it derives. */
export function isSourceObject(path) {
  return path === "meta.json" || (path.startsWith("notes/") && path.endsWith(".md")) || path.startsWith("assets/");
}

/**
 * Downloads every source object under `prefix` into `treeRoot`, byte for
 * byte. Returns the captured files with their digests and the derived
 * objects it skipped.
 */
export async function captureServedTree({storage, prefix, treeRoot, concurrency = 8}) {
  const root = resolve(treeRoot);
  const listed = await storage.list(`${prefix}/`);
  const relative = listed.map(({key}) => key.slice(prefix.length + 1));
  if (!relative.includes("meta.json")) throw new Error(`${prefix} serves no meta.json`);
  const sources = relative.filter(isSourceObject).sort();
  const skipped = relative.filter((path) => !isSourceObject(path)).sort();
  const files = [];
  for (let index = 0; index < sources.length; index += concurrency) {
    const batch = sources.slice(index, index + concurrency);
    const fetched = await Promise.all(batch.map(async (path) => {
      if (!safeRelative(path)) throw new Error(`served object has an unsafe path: ${path}`);
      const object = await storage.get(`${prefix}/${path}`);
      if (object === null) throw new Error(`served object vanished while capturing: ${prefix}/${path}`);
      const bytes = Buffer.from(object.bytes);
      const absolute = join(root, ...path.split("/"));
      mkdirSync(dirname(absolute), {recursive: true});
      writeFileSync(absolute, bytes, {mode: 0o600});
      return {path, sha256: sha256(bytes), bytes: bytes.length};
    }));
    files.push(...fetched);
  }
  return {files, skipped};
}

/**
 * The preservation record for a captured tree; its tree digest is the one the
 * release verifier recomputes. `servedParity` records how the rebuilt book
 * compared with the served one at capture time.
 */
export function servedCaptureRecord({treeRoot, id, source, servedParity = null}) {
  const root = resolve(treeRoot);
  const meta = JSON.parse(readFileSync(join(root, "meta.json"), "utf8"));
  if (meta.id !== id) throw new Error(`captured meta.json id ${String(meta.id)} is not ${id}`);
  if (typeof source?.prefix !== "string" || !/^[a-f0-9]{64}$/u.test(source?.pointer_sha256 ?? "")) {
    throw new Error("served capture record requires the served prefix and the pointer digest");
  }
  const files = preservationTreeFiles(root);
  const record = {
    schema_version: 1,
    kind: "walgit/preservation-record",
    id,
    source: {kind: "published-storage", prefix: source.prefix, pointer_sha256: source.pointer_sha256},
    tree: {files, tree_sha256: sha256(canonicalJson(files))},
    absent_evidence: [...ABSENT_EVIDENCE],
    serving_disposition: "legacy-frozen-live",
    non_claim: NON_CLAIM,
  };
  if (servedParity) {
    record.served_parity = {
      verdict: servedParity.verdict,
      counts: servedParity.counts,
      drift: servedParity.objects.filter((object) => object.class !== "identical" && object.class !== "equivalent").map(({path, kind, class: klass}) => ({path, kind, class: klass})),
    };
  }
  return {...record, record_sha256: sha256(canonicalJson(record))};
}

/**
 * Captures one served book under `workRoot/<id>`, rebuilds it from a copy of
 * the tree and classifies every object against what is served, then writes
 * and verifies a record that carries that parity. The tree under
 * `workRoot/<id>` stays free of synthesized manifests so it can be pushed as
 * the preservation commit.
 */
export async function captureBook({storage, id, live, pointerSha256, workRoot}) {
  const treeRoot = join(resolve(workRoot), id);
  const captured = await captureServedTree({storage, prefix: live.prefix, treeRoot});
  const treeSha256 = preservationTreeDigest(treeRoot);
  const buildRoot = join(resolve(workRoot), `${id}.build`);
  cpSync(treeRoot, buildRoot, {recursive: true});
  synthesizeImageManifest(buildRoot);
  const parity = await auditBook({
    entry: {id, walgit_sha: null, packet_sha256: treeSha256},
    livePrefixes: {[id]: live},
    r2: storage,
    fetchPacket: async () => ({checkout: buildRoot, packetSha256: treeSha256, cleanup: () => {}}),
  });
  const record = servedCaptureRecord({treeRoot, id, source: {prefix: live.prefix, pointer_sha256: pointerSha256}, servedParity: parity});
  writeFileSync(join(treeRoot, "PRESERVATION.json"), `${JSON.stringify(record, null, 2)}\n`, {mode: 0o600});
  const verified = verifyPreservedTree(treeRoot);
  return {treeRoot, captured, record, verified, parity};
}

/** A captured tree may be registered when every source object reproduces; derived objects are the builder's to regenerate. */
export const registrable = (verdict) => verdict === "reproducible" || verdict === "derived_drift";

const readEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; load the read-only R2 key into the environment first`);
  return value;
};

export async function main(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      apply: {type: "boolean", default: false},
      "dry-run": {type: "boolean", default: false},
      inventory: {type: "string", default: ".infinity-notes/bookops/walgit-migration/inventory.json"},
      "bookops-root": {type: "string", default: ".infinity-notes/bookops"},
      "pointer-key": {type: "string", default: "infinity-notes/active-release.json"},
      "preserved-walgit": {type: "string", default: "https://walgit-edge-production.up.railway.app/preserved"},
      "walgit-token-file": {type: "string"},
      "work-root": {type: "string", default: ".infinity-notes/bookops/walgit-migration/served-captures"},
      only: {type: "string"},
      limit: {type: "string"},
      out: {type: "string"},
    },
  });
  if (values.apply === values["dry-run"]) throw new Error("pass exactly one of --apply or --dry-run");
  if (values.apply && !values["walgit-token-file"]) throw new Error("--walgit-token-file is required with --apply");
  const storage = createReadOnlyR2({accountId: readEnv("R2_ACCOUNT_ID"), accessKeyId: readEnv("R2_ACCESS_KEY_ID"), secretAccessKey: readEnv("R2_SECRET_ACCESS_KEY"), bucket: readEnv("R2_BUCKET_NAME")});
  const context = await loadLiveContext(storage, values["pointer-key"]);
  const pointerSha256 = context.pointerObject.sha256;
  const inventory = JSON.parse(readFileSync(resolve(values.inventory), "utf8"));
  let ids = inventory.entries.filter((entry) => entry.class === "workspace-incomplete").map((entry) => entry.id);
  if (values.only) ids = ids.filter((id) => values.only.split(",").includes(id));
  if (values.limit) ids = ids.slice(0, Number(values.limit));
  const workRoot = resolve(values["work-root"]);
  mkdirSync(workRoot, {recursive: true});
  const tokenSource = values["walgit-token-file"] ? tokenSourceFromFile(values["walgit-token-file"]) : null;
  const rows = [];
  for (const id of ids) {
    const live = context.livePrefixes[id];
    if (!live) {
      rows.push({id, status: "unresolved"});
      process.stderr.write(`${id}: unresolved (not served)\n`);
      continue;
    }
    const result = await captureBook({storage, id, live, pointerSha256, workRoot});
    const row = {
      id, status: values.apply ? "captured" : "measured", live, verdict: result.parity.verdict, counts: result.parity.counts,
      tree_sha256: result.record.tree.tree_sha256, record_sha256: result.record.record_sha256,
      drift: result.parity.objects.filter((object) => object.class !== "identical" && object.class !== "equivalent").map(({path, kind, class: klass, json_delta}) => ({path, kind, class: klass, ...(json_delta ? {json_delta} : {})})),
    };
    if (values.apply && registrable(result.parity.verdict)) {
      await ensureWalgitRepository({baseUrl: values["preserved-walgit"], slug: id, tokenSource});
      const pushed = await pushTreeToWalgit({baseUrl: values["preserved-walgit"], slug: id, treeRoot: result.treeRoot, commitMessage: `Capture served bytes ${result.record.record_sha256} (I369)`, tokenSource});
      const event = recordServedCaptureRegistration({runtimeRoot: resolve(values["bookops-root"]), slug: id, walgitSha: pushed.sha, preservationRecordSha256: result.record.record_sha256, prefix: live.prefix, pointerSha256});
      Object.assign(row, {status: "registered", walgit_sha: pushed.sha, push_status: pushed.status, event_id: event.eventId});
    } else if (values.apply) {
      row.status = "not-registered";
    }
    rows.push(row);
    process.stderr.write(`${id}: ${row.status} ${row.verdict} (${live.served_from}) ${JSON.stringify(row.counts)}${row.walgit_sha ? ` -> ${row.walgit_sha.slice(0, 8)}` : ""}\n`);
  }
  const report = {generated_at: new Date().toISOString(), pointer_sha256: pointerSha256, mode: values.apply ? "apply" : "dry-run", rows};
  if (values.out) {
    mkdirSync(dirname(resolve(values.out)), {recursive: true});
    writeFileSync(resolve(values.out), `${JSON.stringify(report, null, 2)}\n`);
  }
  const summary = {};
  for (const row of rows) summary[`${row.status}/${row.verdict ?? "-"}`] = (summary[`${row.status}/${row.verdict ?? "-"}`] ?? 0) + 1;
  process.stderr.write(`summary: ${JSON.stringify(summary)}\n`);
  return rows.every((row) => registrable(row.verdict)) ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => {
    process.stderr.write(`${errorChain(error)}\n`);
    process.exit(1);
  });
}
