// ABOUTME: A minimal approved-packet fixture for custody and runner tests.
// ABOUTME: Builds the files the packet contract guarantees, with an optional publishable binary asset.
import { createHash } from "node:crypto";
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
