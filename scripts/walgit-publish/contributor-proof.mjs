#!/usr/bin/env node

import {createHash, randomUUID} from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {lintPacketForPrincipal} from "./publish-from-walgit.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const PRIVATE_PATH = /(?:file:\/\/|\/(?:Users|home|private|tmp)\/|[A-Za-z]:\\)/u;
const SECRET = /(?:Authorization\s*:\s*Bearer\s+\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:WALGIT|CLOUDFLARE|R2|RAILWAY)_[A-Z0-9_]*(?:TOKEN|SECRET|KEY)\s*[=:]\s*\S+)/iu;
const SHA256 = /^[a-f0-9]{64}$/u;

function parseArgs(argv) {
  const options = {};
  const names = new Set(["--catalog", "--inventory", "--packet", "--slug"]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!names.has(argument)) throw new Error(`unknown argument: ${argument}`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
    options[argument.slice(2)] = value;
    index += 1;
  }
  if (!options.catalog || !options.inventory || !options.packet || !options.slug) {
    throw new Error("usage: contributor-proof.mjs --packet <path> --slug <id> --catalog <path> --inventory <path>");
  }
  return options;
}

function readJson(path, label) {
  const value = JSON.parse(readFileSync(resolve(path), "utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be object JSON`);
  return value;
}

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, {mode: 0o600});
}

function sanitizePacketJson(value) {
  if (Array.isArray(value)) return value.map(sanitizePacketJson);
  if (value === null || typeof value !== "object") return value;
  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    if (
      ["source_root", "candidate_path", "root"].includes(key)
      || (key === "path" && typeof entry === "string" && entry.startsWith("/"))
    ) continue;
    result[key] = sanitizePacketJson(entry);
  }
  return result;
}

function packetSourceManifest(manifest, slug) {
  if (
    manifest?.schema_version !== 2 || manifest.stage !== "finalized"
    || manifest.presentation_id !== slug || !SHA256.test(manifest.corpus_sha256 ?? "")
    || !Array.isArray(manifest.candidates) || manifest.candidates.length === 0
    || !Array.isArray(manifest.files) || manifest.files.length === 0
  ) throw new Error("contributor proof requires one finalized current source manifest");
  const fields = [
    "schema_version", "stage", "presentation_id", "generated_at",
    "corpus_sha256", "file_count", "word_count", "candidates", "files",
  ];
  return sanitizePacketJson(Object.fromEntries(fields
    .filter((field) => Object.hasOwn(manifest, field))
    .map((field) => [field, manifest[field]])));
}

export function createContributorPacket({apply = false, out, slug, workspace}) {
  if (!SLUG.test(slug ?? "") || slug === "onboard-dry-run") {
    throw new Error("contributor packet slug is invalid or reserved");
  }
  const requestedWorkspace = resolve(workspace);
  const workspaceStats = lstatSync(requestedWorkspace, {throwIfNoEntry: false});
  if (!workspaceStats?.isDirectory() || workspaceStats.isSymbolicLink()) {
    throw new Error("contributor packet workspace must be one canonical directory");
  }
  const canonicalWorkspace = realpathSync(requestedWorkspace);
  const meta = readJson(join(canonicalWorkspace, "meta.json"), "workspace meta");
  if (meta.id !== slug) throw new Error("contributor packet workspace identity mismatch");
  const sourceManifest = packetSourceManifest(readJson(
    join(canonicalWorkspace, "book-build", "source-manifest.json"),
    "workspace source manifest",
  ), slug);
  const destination = resolve(out);
  if (lstatSync(destination, {throwIfNoEntry: false})) {
    throw new Error("contributor packet output already exists; refuse overwrite");
  }
  const stage = join(dirname(destination), `.contributor-packet-${randomUUID()}`);
  mkdirSync(stage, {recursive: true, mode: 0o700});
  try {
    writeJson(join(stage, "meta.json"), {
      authors: meta.authors,
      description: meta.description,
      id: meta.id,
      title: meta.title,
    });
    mkdirSync(join(stage, "notes", "concepts"), {recursive: true, mode: 0o700});
    writeFileSync(join(stage, "notes", "Welcome.md"), [
      `# ${meta.title}`,
      "",
      "This first contributor packet proposes a source-bound reading map for owner review.",
      "It intentionally carries no owner approval or publication authority.",
      "",
      "- [[Contributor Proposal]]",
      "",
    ].join("\n"), {mode: 0o600});
    writeFileSync(join(stage, "notes", "About.md"), [
      `# About ${meta.title}`,
      "",
      "This is an assetless contributor proof packet for a finalized private source intake.",
      "Source mapping, decoder realization, rights review, and publication remain owner-side gates.",
      "",
      "See [[Contributor Proposal]].",
      "",
    ].join("\n"), {mode: 0o600});
    writeFileSync(join(stage, "notes", "concepts", "Contributor Proposal.md"), [
      "# Contributor Proposal",
      "",
      "A contributor proposal is an unapproved packet offered for owner inspection.",
      "It proves scoped Git intake while leaving source, editorial, and release authority private.",
      "",
      `Return to [[${meta.title}]].`,
      "",
    ].join("\n"), {mode: 0o600});
    writeJson(join(stage, "book-build", "source-manifest.json"), sourceManifest);
    writeJson(join(stage, "book-build", "source-unit-map.json"), {
      schema_version: 1,
      source_fingerprint: sourceManifest.corpus_sha256,
      stage: "proposed",
      units: sourceManifest.files.map((file, index) => ({
        mapping_status: "pending",
        order: index + 1,
        path: file.path,
        source_unit_id: file.source_unit_id,
      })),
    });
    writeJson(join(stage, "book-build", "coverage-ledger.json"), {
      aggregate_review: {status: "pending"},
      schema_version: 1,
      source_fingerprint: sourceManifest.corpus_sha256,
      units: sourceManifest.files.map((file) => ({
        claim_ids: [],
        concepts: [],
        evidence: [],
        exclusions: [],
        gaps: ["Owner mapping and review are pending."],
        note_coverage: [],
        review_status: "pending",
        source_unit_id: file.source_unit_id,
      })),
    });
    writeJson(join(stage, "rights", "grants.json"), {
      book_id: slug,
      grants: sourceManifest.candidates.map((candidate) => ({
        basis: null,
        grant_id: `${slug}-${candidate.id}-private-processing-pending`,
        granted_at: null,
        scope: "private_processing",
        source_candidate_id: candidate.id,
        status: "pending",
      })),
      kind: "rights/grants",
      schema_version: 1,
    });
    const proof = inspectContributorProof({
      catalog: {catalog_ids: []},
      inventory: {entries: []},
      packet: stage,
      slug,
    });
    if (!apply) return {...proof, status: "dry-run"};
    renameSync(stage, destination);
    return {...proof, status: "written"};
  } finally {
    if (lstatSync(stage, {throwIfNoEntry: false})) rmSync(stage, {recursive: true, force: true});
  }
}

function catalogIds(value) {
  if (Array.isArray(value.catalog_ids)) return value.catalog_ids;
  const books = Array.isArray(value.books) ? value.books : [];
  return books.map((book) => book?.id);
}

function inspectFiles(root, directory = root) {
  const files = [];
  for (const entry of readdirSync(directory, {withFileTypes: true})
    .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
    if (directory === root && entry.name === ".git") continue;
    const absolute = join(directory, entry.name);
    const relative = absolute.slice(root.length + 1).replaceAll("\\", "/");
    if (entry.isSymbolicLink()) throw new Error(`contributor proof refuses symlink: ${relative}`);
    if (entry.isDirectory()) files.push(...inspectFiles(root, absolute));
    else if (entry.isFile()) {
      const bytes = readFileSync(absolute);
      const text = bytes.toString("utf8");
      if (PRIVATE_PATH.test(text)) throw new Error(`contributor packet contains a private path: ${relative}`);
      if (SECRET.test(text)) throw new Error(`contributor packet contains credential material: ${relative}`);
      files.push({bytes, path: relative});
    } else throw new Error(`contributor proof refuses non-regular entry: ${relative}`);
  }
  return files;
}

export function inspectContributorProof({catalog, inventory, packet, slug}) {
  if (!SLUG.test(slug ?? "") || slug === "onboard-dry-run") {
    throw new Error("contributor proof slug is invalid or reserved");
  }
  const live = new Set(catalogIds(catalog));
  const staged = new Set((Array.isArray(inventory?.entries) ? inventory.entries : [])
    .filter((entry) => entry?.class === "already-staged")
    .map((entry) => entry.id));
  if (live.has(slug) || staged.has(slug)) {
    throw new Error(`contributor proof slug is in the live catalog or already staged: ${slug}`);
  }
  const packetPath = resolve(packet);
  const stats = lstatSync(packetPath, {throwIfNoEntry: false});
  if (!stats?.isDirectory() || stats.isSymbolicLink() || realpathSync(packetPath) !== packetPath) {
    throw new Error("contributor packet must be a canonical directory");
  }
  lintPacketForPrincipal({packetMode: "contributor", packetRoot: packetPath, slug});
  const files = inspectFiles(packetPath);
  const hash = createHash("sha256");
  let totalBytes = 0;
  for (const file of files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
    totalBytes += file.bytes.byteLength;
  }
  return {
    file_count: files.length,
    packet_sha256: hash.digest("hex"),
    slug,
    status: "ready-for-owner-approved-push",
    total_bytes: totalBytes,
  };
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const result = inspectContributorProof({
    catalog: readJson(options.catalog, "catalog"),
    inventory: readJson(options.inventory, "inventory"),
    packet: options.packet,
    slug: options.slug,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.exitCode = main();
  } catch (error) {
    process.stderr.write(`contributor-proof: ${error.message}\n`);
    process.exitCode = 1;
  }
}
