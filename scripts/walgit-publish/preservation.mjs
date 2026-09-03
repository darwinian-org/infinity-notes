// ABOUTME: Builds a preservation repository tree and its PRESERVATION.json record from captured published content.
// ABOUTME: The tier lives outside the packet contract; a preservation tree has no book-build/ or rights/ and cannot reach a release.
import {createHash} from "node:crypto";
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";

import {canonicalJson} from "./bookops-events.mjs";
import {buildLiveSnapshot} from "./migration-evidence.mjs";
import {packetInventory} from "./packet-inventory.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const ABSENT_EVIDENCE = ["coverage_ledger", "handoff_record", "rights_grants", "source_manifest", "source_unit_map"];

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function logicalPath(value) {
  return typeof value === "string" && value.length > 0 && !value.startsWith("/")
    && !value.includes("\\") && !value.includes("\0")
    && value.split("/").every((part) => part && part !== "." && part !== "..");
}

export function buildPreservationTree(content, treeRoot) {
  if (!content || !SLUG.test(content.id ?? "") || content.catalogRow?.id !== content.id
    || !(content.noteBodies instanceof Map) || !(content.assetBodies instanceof Map)) {
    throw new Error("preservation content is invalid");
  }
  const root = resolve(treeRoot ?? "");
  mkdirSync(root, {recursive: true});
  writeFileSync(join(root, "meta.json"), `${canonicalJson(content.catalogRow)}\n`, {mode: 0o600});
  for (const [path, note] of content.noteBodies) {
    if (!logicalPath(path)) throw new Error(`preservation note path is invalid: ${String(path)}`);
    if (typeof note?.markdown !== "string") throw new Error(`preservation note ${path} has no markdown`);
    const absolute = join(root, "notes", `${path}.md`);
    mkdirSync(dirname(absolute), {recursive: true});
    writeFileSync(absolute, note.markdown, {mode: 0o600});
  }
  for (const [path, observed] of content.assetBodies) {
    if (!(observed instanceof Uint8Array)) continue;
    if (!logicalPath(path)) throw new Error(`preservation asset path is invalid: ${String(path)}`);
    const absolute = join(root, "assets", path);
    mkdirSync(dirname(absolute), {recursive: true});
    writeFileSync(absolute, observed, {mode: 0o600});
  }
  return root;
}

function diffSnapshots(recorded, current) {
  const notesOf = (snapshot) => new Map((snapshot.notes ?? []).map((note) => [note.path, note.sha256]));
  const assetsOf = (snapshot) => new Map((snapshot.assets ?? []).map((asset) => [asset.path, asset]));
  const rNotes = notesOf(recorded);
  const cNotes = notesOf(current);
  const rAssets = assetsOf(recorded);
  const cAssets = assetsOf(current);
  const sorted = (values) => [...values].sort((left, right) => left.localeCompare(right, "en"));
  return {
    notes: {
      added: sorted([...cNotes.keys()].filter((path) => !rNotes.has(path))),
      removed: sorted([...rNotes.keys()].filter((path) => !cNotes.has(path))),
      changed: sorted([...cNotes.keys()].filter((path) => rNotes.has(path) && rNotes.get(path) !== cNotes.get(path))),
    },
    assets: {
      added: sorted([...cAssets.keys()].filter((path) => !rAssets.has(path))),
      removed: sorted([...rAssets.keys()].filter((path) => !cAssets.has(path))),
      changed: sorted([...cAssets.keys()].filter((path) => rAssets.has(path)
        && rAssets.get(path).status === 200 && cAssets.get(path).status === 200
        && rAssets.get(path).sha256 !== cAssets.get(path).sha256)),
      status_changed: sorted([...cAssets.keys()].filter((path) => rAssets.has(path)
        && rAssets.get(path).status !== cAssets.get(path).status)),
    },
  };
}

export function buildPreservationRecord({treeRoot, content, recordedSnapshot, workerBaseUrl, now = () => new Date()}) {
  if (!recordedSnapshot || !/^[a-f0-9]{64}$/u.test(recordedSnapshot.live_snapshot_sha256 ?? "")) {
    throw new Error("preservation record requires the recorded live snapshot");
  }
  const current = buildLiveSnapshot(content);
  const reconciles = recordedSnapshot.live_snapshot_sha256 === current.live_snapshot_sha256;
  const treeFiles = packetInventory(resolve(treeRoot ?? "")).files.map(({bytes, path, sha256: digest}) => ({bytes, path, sha256: digest}));
  const record = {
    schema_version: 1,
    kind: "walgit/preservation-record",
    id: content.id,
    captured_at: now().toISOString(),
    source: {kind: "published-worker", worker_base_url: workerBaseUrl},
    tree: {files: treeFiles, tree_sha256: sha256(canonicalJson(treeFiles))},
    live_snapshot: {
      recorded_sha256: recordedSnapshot.live_snapshot_sha256,
      current_sha256: current.live_snapshot_sha256,
      reconciles,
    },
    absent_evidence: [...ABSENT_EVIDENCE],
    serving_disposition: "legacy-frozen-live",
    non_claim: "These are published outputs, not source. This record asserts no source, rights, or coverage position, is not release evidence, and a preservation repository cannot pass the packet contract.",
  };
  if (!reconciles) record.drift = diffSnapshots(recordedSnapshot, current);
  return {...record, record_sha256: sha256(canonicalJson(record))};
}
