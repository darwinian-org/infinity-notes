import {createHash} from "node:crypto";
import {lstatSync, readFileSync, realpathSync} from "node:fs";
import {isAbsolute, join, resolve} from "node:path";

import {canonicalJson} from "./bookops-events.mjs";

const SHA256 = /^[a-f0-9]{64}$/u;
const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const ISSUE = /^I[1-9][0-9]*$/u;
const UNRESOLVED_CLASSES = new Set([
  "packet-ready-source-missing",
  "workspace-incomplete",
  "live-only",
]);

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function logicalPath(value) {
  return typeof value === "string" && value.length > 0 && !isAbsolute(value)
    && !value.includes("\\") && !value.includes("\0")
    && value.split("/").every((part) => part && part !== "." && part !== "..");
}

export function fingerprintSourceCandidate({id, paths, root}) {
  if (!SLUG.test(id ?? "") || !Array.isArray(paths) || paths.length === 0) {
    throw new Error("source candidate requires a valid id and non-empty file list");
  }
  const requestedRoot = resolve(root);
  const rootStats = lstatSync(requestedRoot, {throwIfNoEntry: false});
  if (!rootStats?.isDirectory() || rootStats.isSymbolicLink()) {
    throw new Error("source candidate root must be a canonical directory");
  }
  const lexicalRoot = realpathSync(requestedRoot);
  const ordered = [...paths].sort((left, right) => left.localeCompare(right, "en"));
  if (new Set(ordered).size !== ordered.length || ordered.some((path) => !logicalPath(path))) {
    throw new Error("source candidate paths must be unique safe logical paths");
  }
  const identities = new Set();
  let totalBytes = 0;
  const files = ordered.map((path) => {
    const absolute = join(lexicalRoot, path);
    const stats = lstatSync(absolute, {throwIfNoEntry: false});
    if (!stats?.isFile() || stats.isSymbolicLink() || realpathSync(absolute) !== absolute || stats.nlink !== 1) {
      throw new Error(`source candidate path is not one canonical regular file: ${path}`);
    }
    const identity = `${stats.dev}:${stats.ino}`;
    if (identities.has(identity)) throw new Error(`source candidate contains an inode alias: ${path}`);
    identities.add(identity);
    const bytes = readFileSync(absolute);
    totalBytes += bytes.byteLength;
    return {bytes: bytes.byteLength, path, sha256: sha256(bytes)};
  });
  const core = {file_count: files.length, files, id, total_bytes: totalBytes};
  return {...core, candidate_evidence_sha256: sha256(canonicalJson(core))};
}

export function buildLiveSnapshot({assetBodies, catalogRow, id, noteBodies, previews}) {
  if (
    !SLUG.test(id ?? "") || catalogRow?.id !== id || !Array.isArray(previews)
    || !(noteBodies instanceof Map) || !(assetBodies instanceof Map)
  ) throw new Error("live snapshot inputs are invalid");
  const previewPaths = previews.map((preview) => preview?.path);
  if (previewPaths.some((path) => !logicalPath(path)) || new Set(previewPaths).size !== previewPaths.length) {
    throw new Error("live snapshot previews contain unsafe or duplicate paths");
  }
  const notes = [...previewPaths].sort((left, right) => left.localeCompare(right, "en")).map((path) => {
    const note = noteBodies.get(path);
    if (!note || typeof note !== "object" || note.path !== path) {
      throw new Error(`missing hydrated note for ${path}`);
    }
    return {path, sha256: sha256(canonicalJson(note))};
  });
  const assets = [...assetBodies.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "en"))
    .map(([path, observed]) => {
      if (!logicalPath(path)) {
        throw new Error(`live snapshot asset is invalid: ${String(path)}`);
      }
      if (observed instanceof Uint8Array) {
        return {bytes: observed.byteLength, path, sha256: sha256(observed), status: 200};
      }
      if (observed?.status === 404 || observed?.status === 410) {
        return {bytes: 0, path, sha256: null, status: observed.status};
      }
      throw new Error(`live snapshot asset observation is invalid: ${path}`);
    });
  const core = {
    asset_count: assets.length,
    assets,
    catalog_sha256: sha256(canonicalJson(catalogRow)),
    id,
    note_count: notes.length,
    notes,
    previews_sha256: sha256(canonicalJson(previews)),
    schema_version: 1,
  };
  const liveSnapshotSha256 = sha256(canonicalJson(core));
  if (!SHA256.test(liveSnapshotSha256)) throw new Error("live snapshot digest failed");
  return {...core, live_snapshot_sha256: liveSnapshotSha256};
}

function urlPath(path) {
  return path.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function referencedAssets(markdown) {
  const paths = new Set();
  for (const match of String(markdown ?? "").matchAll(/assets\/([^\s)"'<>?#]+)/gu)) {
    try {
      paths.add(decodeURIComponent(match[1]));
    } catch {
      throw new Error(`live note contains an invalid encoded asset path: ${match[1]}`);
    }
  }
  return paths;
}

async function responseJson(response, label) {
  if (!response.ok) throw new Error(`${label} failed: HTTP ${response.status}`);
  return response.json();
}

export async function mapConcurrent(values, limit, operation) {
  if (!Array.isArray(values) || !Number.isSafeInteger(limit) || limit < 1 || typeof operation !== "function") {
    throw new Error("bounded map inputs are invalid");
  }
  const results = new Array(values.length);
  let cursor = 0;
  const workers = Array.from({length: Math.min(limit, values.length)}, async () => {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await operation(values[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function requestWithRetries(fetchImpl, url, label) {
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetchImpl(url, {signal: AbortSignal.timeout(15_000)});
      if (response.status !== 429 && response.status < 500) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`${label} failed after 3 attempts: ${lastError?.message ?? "unknown network failure"}`);
}

export async function capturePublishedContent({
  baseUrl,
  catalogRow,
  fetchImpl = fetch,
  id,
}) {
  if (!SLUG.test(id ?? "") || catalogRow?.id !== id || typeof fetchImpl !== "function") {
    throw new Error("live snapshot capture inputs are invalid");
  }
  const base = String(baseUrl ?? "").replace(/\/$/u, "");
  if (!/^https?:\/\//u.test(base)) throw new Error("live snapshot base URL is invalid");
  const previews = await responseJson(
    await requestWithRetries(fetchImpl, `${base}/api/books/${id}/previews`, `${id} previews`),
    `${id} previews`,
  );
  if (!Array.isArray(previews)) throw new Error(`${id} previews are not an array`);
  const noteBodies = new Map(await mapConcurrent(previews, 8, async (preview) => {
    if (!logicalPath(preview?.path)) throw new Error(`${id} preview path is invalid`);
    const note = await responseJson(
      await requestWithRetries(
        fetchImpl,
        `${base}/api/books/${id}/note/${encodeURIComponent(preview.path)}`,
        `${id} note ${preview.path}`,
      ),
      `${id} note ${preview.path}`,
    );
    return [preview.path, note];
  }));
  const assets = new Set();
  if (typeof catalogRow.coverImage === "string" && catalogRow.coverImage.startsWith("assets/")) {
    assets.add(catalogRow.coverImage.slice("assets/".length));
  }
  for (const note of noteBodies.values()) {
    for (const path of referencedAssets(note.markdown)) assets.add(path);
  }
  const assetBodies = new Map(await mapConcurrent([...assets]
    .sort((left, right) => left.localeCompare(right, "en")), 8, async (path) => {
      if (!logicalPath(path)) throw new Error(`${id} asset path is invalid: ${path}`);
      const response = await requestWithRetries(
        fetchImpl,
        `${base}/api/books/${id}/assets/${urlPath(path)}`,
        `${id} asset ${path}`,
      );
      if (response.status === 404 || response.status === 410) return [path, {status: response.status}];
      if (!response.ok) throw new Error(`${id} asset ${path} failed: HTTP ${response.status}`);
      return [path, Buffer.from(await response.arrayBuffer())];
    }));
  return {assetBodies, catalogRow, id, noteBodies, previews};
}

export async function captureLiveSnapshot(input) {
  return buildLiveSnapshot(await capturePublishedContent(input));
}

export function buildMigrationEvidenceReport({
  inventory,
  liveSnapshots,
  sourceCandidates,
  successorIssueId,
}) {
  if (
    !SHA256.test(inventory?.inventory_sha256 ?? "") || !Array.isArray(inventory?.entries)
    || !(liveSnapshots instanceof Map) || !(sourceCandidates instanceof Map)
    || !ISSUE.test(successorIssueId ?? "")
  ) throw new Error("migration evidence report inputs are invalid");
  const entries = inventory.entries
    .filter((entry) => UNRESOLVED_CLASSES.has(entry.class))
    .sort((left, right) => left.id.localeCompare(right.id, "en"))
    .map((entry) => {
      const liveSnapshot = liveSnapshots.get(entry.id);
      const live = liveSnapshot?.live_snapshot_sha256;
      const candidate = sourceCandidates.get(entry.id)?.candidate_evidence_sha256 ?? null;
      if (!SHA256.test(live ?? "") || (candidate !== null && !SHA256.test(candidate))) {
        throw new Error(`migration evidence is incomplete for ${entry.id}`);
      }
      const core = {
        id: entry.id,
        live_snapshot: liveSnapshot,
        live_snapshot_sha256: live,
        physical_class: entry.class,
        source_candidate_evidence_sha256: candidate,
        successor_issue_id: successorIssueId,
      };
      return {...core, evidence_sha256: sha256(canonicalJson(core))};
    });
  const core = {
    entries,
    inventory_sha256: inventory.inventory_sha256,
    kind: "walgit/catalog-disposition-evidence",
    schema_version: 1,
    successor_issue_id: successorIssueId,
  };
  return {...core, evidence_report_sha256: sha256(canonicalJson(core))};
}
