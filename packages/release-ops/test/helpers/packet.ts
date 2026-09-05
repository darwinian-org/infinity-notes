// ABOUTME: A minimal approved-packet fixture for custody and runner tests.
// ABOUTME: Builds the files the packet contract guarantees, with an optional publishable binary asset.
import { createHash } from "node:crypto";
import { canonicalJson } from "../../../../scripts/walgit-publish/bookops-events.mjs";
import { packetInventory } from "../../../../scripts/walgit-publish/packet-inventory.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const SLUG = "bayesians-versus-frequentists";
export const SHA = "c".repeat(40);
export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x80, 0xfe]);
export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

export const makePacket = (withAsset = true) => {
  const dir = mkdtempSync(join(tmpdir(), "custody-packet-"));
  mkdirSync(join(dir, "notes", "concepts"), {recursive: true});
  mkdirSync(join(dir, "book-build"), {recursive: true});
  mkdirSync(join(dir, "rights"), {recursive: true});
  writeFileSync(join(dir, "meta.json"), JSON.stringify({id: SLUG, title: "Bayesians Versus Frequentists", authors: [], description: "A pilot"}));
  writeFileSync(join(dir, "notes", "About.md"), "# About\n");
  writeFileSync(join(dir, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(dir, "notes", "concepts", "Prior.md"), "# Prior\n");
  const files = withAsset ? [{path: "cover.jpg", publishable: true, sha256: sha256(JPEG), mime: "image/jpeg"}] : [];
  if (withAsset) { mkdirSync(join(dir, "assets")); writeFileSync(join(dir, "assets", "cover.jpg"), JPEG); }
  writeFileSync(join(dir, "book-build", "image-manifest.json"), JSON.stringify({schema_version: 1, files}));
  writeFileSync(join(dir, "image-manifest.json"), JSON.stringify({schema_version: 1, files: []}));
  writeFileSync(join(dir, "book-build", "source-manifest.json"), JSON.stringify({presentation_id: SLUG}));
  writeFileSync(join(dir, "book-build", "source-unit-map.json"), JSON.stringify({units: []}));
  writeFileSync(join(dir, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 1}));
  writeFileSync(join(dir, "book-build", "handoff.json"), JSON.stringify({kind: "handoff", milestone: "release-eligible"}));
  writeFileSync(join(dir, "rights", "grants.json"), JSON.stringify({schema_version: 1, grants: []}));
  return dir;
};

// A registered preservation tree: the public bytes of a source-absent book
// plus the PRESERVATION.json that binds them (I369 preservation releases).
export const makePreservedTree = () => {
  const root = mkdtempSync(join(tmpdir(), "preserved-"));
  mkdirSync(join(root, "notes", "concepts"), {recursive: true});
  mkdirSync(join(root, "assets"), {recursive: true});
  writeFileSync(join(root, "meta.json"), `{"authors":["Author"],"coverImage":"assets/cover.jpg","description":"Preserved.","id":"${SLUG}","title":"Preserved Book"}\n`);
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n\nPreserved welcome.\n");
  writeFileSync(join(root, "notes", "About.md"), "# About\n\nPreserved about.\n");
  writeFileSync(join(root, "notes", "concepts", "One.md"), "# One\n\nA preserved concept.\n");
  writeFileSync(join(root, "assets", "cover.jpg"), JPEG);
  const treeFiles = packetInventory(root).files.map(({bytes, path, sha256: digest}) => ({bytes, path, sha256: digest}));
  const body = {
    schema_version: 1,
    kind: "walgit/preservation-record",
    id: SLUG,
    source: {kind: "published-worker", worker_base_url: "https://worker.test"},
    tree: {files: treeFiles, tree_sha256: sha256(canonicalJson(treeFiles))},
    live_snapshot: {recorded_sha256: "a".repeat(64), current_sha256: "a".repeat(64), reconciles: true},
    absent_evidence: ["coverage_ledger", "handoff_record", "rights_grants", "source_manifest", "source_unit_map"],
    serving_disposition: "legacy-frozen-live",
    non_claim: "These are published outputs, not source. This record asserts no source, rights, or coverage position.",
  };
  const record = {...body, record_sha256: sha256(canonicalJson(body))};
  writeFileSync(join(root, "PRESERVATION.json"), `${canonicalJson(record)}\n`);
  return {root, record, treeSha256: record.tree.tree_sha256};
};
