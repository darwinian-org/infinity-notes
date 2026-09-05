// ABOUTME: Helpers that let a preserved/<slug> tree be released: verify the fetched tree against its PRESERVATION.json, and synthesize the image manifest the release builder requires.
// ABOUTME: Verification recomputes the tree digest over every file except the record and the record's own digest; any mismatch refuses before a byte is planned.
import {createHash} from "node:crypto";
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {extname, join} from "node:path";

import {canonicalJson} from "./bookops-events.mjs";
import {packetInventory} from "./packet-inventory.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const RECORD = "PRESERVATION.json";
const MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml"};

/** The tree files a record binds: every file except the record itself and the manifests synthesized at release time. */
export function preservationTreeFiles(treeRoot) {
  return packetInventory(treeRoot).files
    .filter(({path}) => path !== RECORD && !path.startsWith("book-build/") && path !== "image-manifest.json")
    .map(({bytes, path, sha256: digest}) => ({bytes, path, sha256: digest}));
}

/** Digest of the tree files the record binds, as the registration computed it. */
export function preservationTreeDigest(treeRoot) {
  return sha256(canonicalJson(preservationTreeFiles(treeRoot)));
}

/**
 * Proves a fetched preserved tree is the registered one: the record parses,
 * its own digest recomputes, and the tree digest equals what it binds.
 */
export function verifyPreservedTree(treeRoot) {
  const recordPath = join(treeRoot, RECORD);
  if (!existsSync(recordPath)) throw new Error("preservation-record: PRESERVATION.json is missing");
  const recordBytes = readFileSync(recordPath);
  let record;
  try {
    record = JSON.parse(recordBytes.toString("utf8"));
  } catch {
    throw new Error("preservation-record: PRESERVATION.json is not valid JSON");
  }
  if (record?.kind !== "walgit/preservation-record" || typeof record.id !== "string" || typeof record.record_sha256 !== "string") {
    throw new Error("preservation-record: not a preservation record");
  }
  const {record_sha256: claimed, ...body} = record;
  if (sha256(canonicalJson(body)) !== claimed) throw new Error("preservation-record: record digest does not recompute");
  const treeSha256 = preservationTreeDigest(treeRoot);
  if (record.tree?.tree_sha256 !== treeSha256) {
    throw new Error(`preservation-drift: tree digest ${treeSha256} is not the recorded ${String(record.tree?.tree_sha256)}`);
  }
  return {id: record.id, treeSha256, recordSha256: claimed, recordBytesSha256: sha256(recordBytes), nonClaim: record.non_claim};
}

const walk = (root, relative = "") => {
  const dir = join(root, relative);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    return entry.isDirectory() ? walk(root, path) : [path];
  });
};

/**
 * The release builder requires book-build/image-manifest.json. A preserved
 * tree never carried one, so it is derived from the assets present, with
 * their real digests, and written to both manifest locations.
 */
export function synthesizeImageManifest(treeRoot) {
  const files = walk(join(treeRoot, "assets")).sort().map((path) => {
    const bytes = readFileSync(join(treeRoot, "assets", path));
    return {path, sha256: sha256(bytes), bytes: bytes.length, mime: MIME[extname(path).toLowerCase()] ?? "application/octet-stream", publishable: true};
  });
  const manifest = {schema_version: 1, files};
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  mkdirSync(join(treeRoot, "book-build"), {recursive: true});
  writeFileSync(join(treeRoot, "book-build", "image-manifest.json"), text);
  writeFileSync(join(treeRoot, "image-manifest.json"), text);
  return manifest;
}

/** The registration event for a slug: the commit and record digest the preservation tier recorded. */
export function registeredPreservation(runtimeRoot, slug) {
  const dir = join(runtimeRoot, "events", "presentations", slug);
  if (!existsSync(dir)) return null;
  const events = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")))
    .filter((event) => event.payload_type === "walgit-preservation-registered")
    .sort((left, right) => String(left.recorded_at ?? "").localeCompare(String(right.recorded_at ?? "")));
  if (events.length === 0) return null;
  const {walgit_sha, preservation_record_sha256} = events.at(-1).payload;
  return {walgit_sha, preservation_record_sha256};
}

/**
 * Resolves the release identity of a preserved book from its registration:
 * fetch the registered commit, require the fetched record to be the
 * registered record, and report the tree digest the dossier binds.
 */
export async function preservedIdentity({slug, registered, fetchPreserved}) {
  const fetched = await fetchPreserved({slug, sha: registered.walgit_sha});
  try {
    if (fetched.recordSha256 !== registered.preservation_record_sha256) {
      throw new Error(`preservation-record: fetched record digest ${fetched.recordSha256} is not the registered record digest ${registered.preservation_record_sha256}`);
    }
    return {id: slug, walgit_sha: registered.walgit_sha, packet_sha256: fetched.treeSha256, record_sha256: fetched.recordSha256};
  } finally {
    fetched.cleanup();
  }
}
