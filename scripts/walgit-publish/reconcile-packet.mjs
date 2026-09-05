// ABOUTME: Reconciles a staged Walgit packet to the bytes production serves under the I369 rules: production wins for meta.json and the systematic notes, the newer side wins for content drift.
// ABOUTME: Plans the exact change set, applies it to a fresh checkout, pushes one fast-forward commit as the owner, and journals before and after identities; a dry run writes nothing.
import {createHash} from "node:crypto";
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, extname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

import {fetchAndMaterializePacket, pushTreeToWalgit} from "./git-client.mjs";
import {packetInventory} from "./packet-inventory.mjs";
import {kindOf, loadLiveContext} from "./parity-audit.mjs";
import {tokenSourceFromFile} from "./publish-from-walgit.mjs";
import {createReadOnlyR2} from "./r2-read.mjs";

const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
export const SYSTEMATIC = new Set(["meta.json", "notes/Welcome.md", "notes/About.md"]);
const MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml"};
const byPath = (left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0);

const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};
const sortedObject = (value) => {
  if (Array.isArray(value)) return value.map(sortedObject);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedObject(value[key])]));
  return value;
};
const metaWithoutCount = (bytes) => {
  const {noteCount: _count, ...rest} = JSON.parse(bytes.toString("utf8"));
  return rest;
};

/** The packet's meta.json is production's, minus the count the builder recomputes, in stable key order. */
export function reconcileMeta(liveMetaBytes) {
  return Buffer.from(`${JSON.stringify(sortedObject(metaWithoutCount(liveMetaBytes)), null, 2)}\n`, "utf8");
}

/**
 * Decides every change for one book. D-A: production's meta.json and the
 * systematic notes replace the packet's. D-B, only when the book has content
 * drift: the side with the newer timestamp wins every other source object.
 */
export function planReconciliation({slug, packet, live, packetTime, liveTime}) {
  const packetMap = new Map(packet.map((object) => [object.path, object.bytes]));
  const liveMap = new Map(live.map((object) => [object.path, object.bytes]));
  const changes = [];
  const assetAdditions = [];

  const liveMeta = liveMap.get("meta.json");
  const packetMeta = packetMap.get("meta.json");
  if (liveMeta !== undefined) {
    const same = packetMeta !== undefined && canonical(metaWithoutCount(packetMeta)) === canonical(metaWithoutCount(liveMeta));
    if (!same) changes.push({path: "meta.json", action: packetMeta === undefined ? "add" : "replace", from: "live", reason: "D-A"});
  }
  for (const path of ["notes/Welcome.md", "notes/About.md"]) {
    const liveBytes = liveMap.get(path);
    if (liveBytes === undefined) continue;
    const packetBytes = packetMap.get(path);
    if (packetBytes === undefined) changes.push({path, action: "add", from: "live", reason: "D-A"});
    else if (Buffer.compare(packetBytes, liveBytes) !== 0) changes.push({path, action: "replace", from: "live", reason: "D-A"});
  }

  // Content drift means the notes differ. Assets are published bytes:
  // production's stand under D-A unless the packet wins a content-drift book.
  const differs = (path) => {
    const packetBytes = packetMap.get(path);
    const liveBytes = liveMap.get(path);
    return packetBytes === undefined || liveBytes === undefined || Buffer.compare(packetBytes, liveBytes) !== 0;
  };
  const notePaths = [...new Set([...packetMap.keys(), ...liveMap.keys()])].filter((path) => path.startsWith("notes/") && !SYSTEMATIC.has(path));
  const driftedNotes = notePaths.filter(differs);
  const contentDrift = driftedNotes.length > 0;
  let winner = null;
  if (contentDrift) winner = Date.parse(liveTime) > Date.parse(packetTime) ? "live" : "packet";

  const assetFromLive = (path, liveBytes, reason) => {
    changes.push({path, action: packetMap.has(path) ? "replace" : "add", from: "live", reason});
    const assetPath = path.slice("assets/".length);
    assetAdditions.push({path: assetPath, sha256: sha256Hex(liveBytes), bytes: liveBytes.length, mime: MIME[extname(assetPath).toLowerCase()] ?? "application/octet-stream"});
  };
  for (const [path, liveBytes] of liveMap) {
    if (!path.startsWith("assets/") || !differs(path)) continue;
    // An asset the packet never carried is production's to keep whatever
    // the winner; an asset both sides carry follows the winner.
    if (!packetMap.has(path)) assetFromLive(path, liveBytes, "D-A");
    else if (winner !== "packet") assetFromLive(path, liveBytes, winner === "live" ? "D-B" : "D-A");
  }
  if (winner === "live") {
    for (const path of driftedNotes) {
      const liveBytes = liveMap.get(path);
      if (liveBytes === undefined) changes.push({path, action: "remove", from: "packet", reason: "D-B"});
      else changes.push({path, action: packetMap.has(path) ? "replace" : "add", from: "live", reason: "D-B"});
    }
  }
  return {slug, contentDrift, winner, changes: changes.sort(byPath), assetAdditions: assetAdditions.sort(byPath)};
}

const readJsonFile = (path) => JSON.parse(readFileSync(path, "utf8"));

/** Writes the planned changes into the checkout; returns the relative paths it wrote or removed. */
export function applyChanges({checkout, plan, liveBytes}) {
  const written = [];
  for (const change of plan.changes) {
    const target = join(checkout, change.path);
    if (change.action === "remove") {
      if (existsSync(target)) unlinkSync(target);
      written.push(change.path);
      continue;
    }
    const bytes = liveBytes.get(change.path);
    if (bytes === undefined) throw new Error(`reconcile: live bytes missing for ${change.path}`);
    mkdirSync(dirname(target), {recursive: true});
    writeFileSync(target, change.path === "meta.json" ? reconcileMeta(bytes) : bytes);
    written.push(change.path);
  }
  if (plan.assetAdditions.length > 0) {
    for (const manifestPath of ["book-build/image-manifest.json", "image-manifest.json"]) {
      const full = join(checkout, manifestPath);
      if (!existsSync(full)) continue;
      const manifest = readJsonFile(full);
      if (!Array.isArray(manifest.files)) manifest.files = [];
      let changed = false;
      for (const addition of plan.assetAdditions) {
        const existing = manifest.files.find((file) => file.path === addition.path);
        if (existing) {
          if (existing.sha256 === addition.sha256 && existing.bytes === addition.bytes) continue;
          existing.sha256 = addition.sha256;
          existing.bytes = addition.bytes;
        } else {
          manifest.files.push({path: addition.path, sha256: addition.sha256, bytes: addition.bytes, mime: addition.mime, publishable: true});
        }
        changed = true;
      }
      if (changed) {
        writeFileSync(full, `${JSON.stringify(manifest, null, 2)}\n`);
        written.push(manifestPath);
      }
    }
  }
  return written;
}

const walkFiles = (root, relative = "") => {
  const dir = join(root, relative);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    return entry.isDirectory() ? walkFiles(root, path) : [path];
  });
};

/** The packet's source objects: meta.json, every note, every asset. */
export function packetSourceObjects(checkout) {
  const paths = [...(existsSync(join(checkout, "meta.json")) ? ["meta.json"] : []), ...walkFiles(checkout, "notes"), ...walkFiles(checkout, "assets")];
  return paths.filter((path) => kindOf(path) === "source").map((path) => ({path, bytes: readFileSync(join(checkout, path))})).sort(byPath);
}

/** Fetches the packet at its commit into a temporary checkout and reports its digest and commit time. */
export function packetFetcher({walgit, tokenSource, tempRoot = tmpdir()}) {
  return async ({slug, sha}) => {
    const jobRoot = mkdtempSync(join(tempRoot, "reconcile-"));
    const checkout = join(jobRoot, "packet");
    try {
      const fetched = await fetchAndMaterializePacket({baseUrl: walgit, slug, sha, tokenSource, destination: checkout});
      return {checkout, packetSha256: packetInventory(checkout).packetSha256, committedAt: fetched.committedAt, cleanup: () => rmSync(jobRoot, {recursive: true, force: true})};
    } catch (error) {
      rmSync(jobRoot, {recursive: true, force: true});
      throw error;
    }
  };
}

const readLiveSources = async (r2, prefix, concurrency = 8) => {
  const listed = (await r2.list(`${prefix}/`)).filter((object) => kindOf(object.key.slice(prefix.length + 1)) === "source");
  const objects = [];
  for (let index = 0; index < listed.length; index += concurrency) {
    const batch = listed.slice(index, index + concurrency);
    objects.push(...(await Promise.all(batch.map(async ({key, lastModified}) => {
      const object = await r2.get(key);
      if (object === null) throw new Error(`live object vanished while reading: ${key}`);
      return {path: key.slice(prefix.length + 1), bytes: object.bytes, lastModified: lastModified ?? null};
    }))));
  }
  return objects.sort(byPath);
};

/**
 * Reconciles one book. Storage is read only after the packet digest is
 * verified; a push happens only under `apply` and only when something changed.
 */
export async function reconcileBook({entry, livePrefixes, r2, fetchPacket, push, digest = (checkout) => packetInventory(checkout).packetSha256, now = () => new Date().toISOString(), apply}) {
  const base = {slug: entry.id, walgit_sha_before: entry.walgit_sha, packet_sha256_before: entry.packet_sha256};
  const live = livePrefixes[entry.id];
  if (!live) return {...base, status: "unresolved", changes: []};
  const fetched = await fetchPacket({slug: entry.id, sha: entry.walgit_sha});
  try {
    if (fetched.packetSha256 !== entry.packet_sha256) {
      return {...base, status: "packet_mismatch", fetched_packet_sha256: fetched.packetSha256, changes: []};
    }
    const liveObjects = await readLiveSources(r2, live.prefix);
    const liveTime = liveObjects.reduce((latest, object) => (object.lastModified && object.lastModified > latest ? object.lastModified : latest), "");
    const plan = planReconciliation({slug: entry.id, packet: packetSourceObjects(fetched.checkout), live: liveObjects, packetTime: fetched.committedAt, liveTime});
    const summary = {...base, live_prefix: live.prefix, packet_time: fetched.committedAt, live_time: liveTime || null, content_drift: plan.contentDrift, winner: plan.winner, changes: plan.changes, asset_additions: plan.assetAdditions};
    if (plan.changes.length === 0) return {...summary, status: "unchanged"};
    if (!apply) return {...summary, status: "planned", plan};

    applyChanges({checkout: fetched.checkout, plan, liveBytes: new Map(liveObjects.map((object) => [object.path, object.bytes]))});
    const packetSha256After = digest(fetched.checkout);
    const pushed = await push({slug: entry.id, treeRoot: fetched.checkout, commitMessage: `Reconcile packet to production bytes (I369): ${plan.changes.length} change(s)`});
    const journal = {
      slug: entry.id,
      walgit_sha_before: entry.walgit_sha,
      walgit_sha_after: pushed.sha,
      packet_sha256_before: entry.packet_sha256,
      packet_sha256_after: packetSha256After,
      live_prefix: live.prefix,
      packet_time: fetched.committedAt,
      live_time: liveTime || null,
      content_drift: plan.contentDrift,
      winner: plan.winner,
      changes: plan.changes,
      reconciled_at: now(),
    };
    return {...summary, status: "pushed", journal};
  } finally {
    fetched.cleanup();
  }
}

const readEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; load the read-only R2 key into the environment first`);
  return value;
};

export async function main(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      inventory: {type: "string", default: ".infinity-notes/bookops/walgit-migration/inventory.json"},
      walgit: {type: "string", default: "https://walgit-edge-production.up.railway.app/books"},
      "walgit-token-file": {type: "string"},
      journal: {type: "string", default: ".infinity-notes/bookops/walgit-migration/reconcile-journal.json"},
      only: {type: "string", multiple: true, default: []},
      limit: {type: "string"},
      apply: {type: "boolean", default: false},
      "dry-run": {type: "boolean", default: false},
      report: {type: "string"},
    },
  });
  if (values.apply === values["dry-run"]) throw new Error("exactly one of --dry-run or --apply is required");
  if (!values["walgit-token-file"]) throw new Error("--walgit-token-file is required");
  const r2 = createReadOnlyR2({accountId: readEnv("R2_ACCOUNT_ID"), accessKeyId: readEnv("R2_ACCESS_KEY_ID"), secretAccessKey: readEnv("R2_SECRET_ACCESS_KEY"), bucket: readEnv("R2_BUCKET_NAME")});
  const inventory = JSON.parse(readFileSync(resolve(values.inventory), "utf8"));
  const {livePrefixes} = await loadLiveContext(r2);
  const tokenSource = tokenSourceFromFile(values["walgit-token-file"]);
  const walgit = values.walgit.replace(/\/$/, "");
  const fetchPacket = packetFetcher({walgit, tokenSource});
  const push = ({slug, treeRoot, commitMessage}) => pushTreeToWalgit({baseUrl: walgit, slug, treeRoot, commitMessage, tokenSource});

  let entries = inventory.entries.filter((entry) => entry.class === "already-staged");
  if (values.only.length > 0) entries = entries.filter((entry) => values.only.includes(entry.id));
  if (values.limit) entries = entries.slice(0, Number(values.limit));

  const journalPath = resolve(values.journal);
  const journal = existsSync(journalPath) ? JSON.parse(readFileSync(journalPath, "utf8")) : {schema_version: 1, kind: "walgit/reconcile-journal", entries: []};
  const results = [];
  for (const entry of entries) {
    const result = await reconcileBook({entry, livePrefixes, r2, fetchPacket, push, apply: values.apply});
    results.push(result);
    const summary = `${result.slug}: ${result.status}${result.winner ? ` (${result.winner} wins)` : ""} ${result.changes.map((change) => `${change.action}:${change.path}`).join(", ") || "-"}`;
    process.stderr.write(`${summary}\n`);
    if (result.status === "pushed") {
      journal.entries = journal.entries.filter((row) => row.slug !== result.slug);
      journal.entries.push(result.journal);
      mkdirSync(dirname(journalPath), {recursive: true});
      writeFileSync(journalPath, `${JSON.stringify(journal, null, 2)}\n`);
    }
  }
  const counts = {};
  for (const result of results) counts[result.status] = (counts[result.status] ?? 0) + 1;
  if (values.report) {
    const reportPath = resolve(values.report);
    mkdirSync(dirname(reportPath), {recursive: true});
    writeFileSync(reportPath, `${JSON.stringify({schema_version: 1, kind: "walgit/reconcile-report", mode: values.apply ? "apply" : "dry-run", generated_at: new Date().toISOString(), counts, books: results.map(({plan: _plan, ...rest}) => rest)}, null, 2)}\n`);
  }
  process.stdout.write(`${JSON.stringify({mode: values.apply ? "apply" : "dry-run", books: results.length, counts, journal: values.apply ? journalPath : null, report: values.report ?? null})}\n`);
  return results.some((result) => ["packet_mismatch", "unresolved"].includes(result.status)) ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
