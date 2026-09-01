#!/usr/bin/env node

import {createHash, randomUUID} from "node:crypto";
import {
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {dirname, isAbsolute, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {notesInventoryHash} from "./validate-ledgers.mjs";

const RECORD_NAMES = [
  "source-unit-map",
  "coverage-ledger",
  "claim-ledger",
  "thread-skeleton",
  "visual-inventory",
  "book-profile",
];
const REVIEW_HASH_NAMES = {
  "source-unit-map": "source_unit_map",
  "coverage-ledger": "coverage_ledger",
  "claim-ledger": "claim_ledger",
  "thread-skeleton": "thread_skeleton",
  "visual-inventory": "visual_inventory",
};

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const jsonBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

function record(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function canonicalText(value) {
  return JSON.stringify(canonical(value));
}

function planningCore(profile) {
  const core = Object.fromEntries(Object.entries(profile).filter(([key]) =>
    ![
      "profile_fingerprint",
      "editorial_approval",
      "independent_approval",
      "reviewer_separation_exception",
    ].includes(key)));
  if (record(core.thread_exception)) {
    core.thread_exception = Object.fromEntries(
      Object.entries(core.thread_exception).filter(([key]) => key !== "independent_approval"),
    );
  }
  return core;
}

function checkedJson(path, label) {
  const stats = lstatSync(path, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink()) throw new Error(`${label} must be a canonical regular file`);
  try {
    return {bytes: readFileSync(path), value: JSON.parse(readFileSync(path, "utf8"))};
  } catch (error) {
    throw new Error(`${label} is invalid JSON: ${error.message}`);
  }
}

function sourceWithoutVisualAuthorization(value) {
  const copy = structuredClone(value);
  for (const candidate of copy.candidates ?? []) {
    if (record(candidate.authorization_scopes)) delete candidate.authorization_scopes.source_visual_publication;
  }
  if (record(copy.intended_publication?.source_visuals)) {
    delete copy.intended_publication.source_visuals.status;
  }
  return copy;
}

function imageWithoutPublicationBinding(value) {
  const copy = structuredClone(value);
  for (const file of copy.files ?? []) {
    delete file.publication_kind;
    delete file.authorization_scope;
    delete file.source_candidate_id;
  }
  return copy;
}

function sectionRecordsHash(buildDirectory) {
  const directory = join(buildDirectory, "sections");
  const files = readdirSync(directory, {withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((left, right) => left.name.localeCompare(right.name, "en"));
  const hash = createHash("sha256");
  for (const file of files) {
    const bytes = readFileSync(join(directory, file.name));
    hash.update(file.name);
    hash.update("\0");
    hash.update(bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function safeAssetPath(path) {
  return typeof path === "string"
    && path.length > 0
    && !isAbsolute(path)
    && !path.split("/").some((part) => part === "" || part === "." || part === "..");
}

function validateAssets(bookDirectory, imageManifest) {
  for (const file of imageManifest.files ?? []) {
    if (!safeAssetPath(file.path)) throw new Error(`unsafe image path: ${String(file.path)}`);
    const path = join(bookDirectory, "assets", file.path);
    const stats = lstatSync(path, {throwIfNoEntry: false});
    if (!stats?.isFile() || stats.isSymbolicLink()) throw new Error(`approved asset is missing or unsafe: ${file.path}`);
    const bytes = readFileSync(path);
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
      throw new Error(`approved asset bytes drifted: ${file.path}`);
    }
  }
}

function pendingApproval(hashes) {
  return {
    status: "pending",
    reviewer: null,
    reviewed_at: null,
    rationale: null,
    reviewed_artifact_hashes: hashes,
  };
}

function atomicWriteJson(path, value) {
  const temporary = join(dirname(path), `.${randomUUID()}.json`);
  writeFileSync(temporary, jsonBytes(value), {flag: "wx", mode: lstatSync(path).mode & 0o777});
  renameSync(temporary, path);
}

export function rebindPublicationHashes({apply = false, baselineManifest, book}) {
  const requestedBook = resolve(book);
  const bookStats = lstatSync(requestedBook, {throwIfNoEntry: false});
  if (!bookStats?.isDirectory() || bookStats.isSymbolicLink()) throw new Error("book must be a canonical directory");
  const bookDirectory = realpathSync(requestedBook);
  const buildDirectory = join(bookDirectory, "book-build");
  const baseline = checkedJson(resolve(baselineManifest), "baseline manifest").value;
  if (baseline.kind !== "publication-authority-rebind-baseline") {
    throw new Error("baseline manifest has the wrong kind");
  }
  const checkpointFiles = join(dirname(resolve(baselineManifest)), "files");
  const baselineSource = checkedJson(
    join(checkpointFiles, "book-build__source-manifest.json"),
    "baseline source manifest",
  );
  const baselineImage = checkedJson(join(checkpointFiles, "image-manifest.json"), "baseline image manifest");
  const source = checkedJson(join(buildDirectory, "source-manifest.json"), "source manifest");
  const rootImage = checkedJson(join(bookDirectory, "image-manifest.json"), "root image manifest");
  const buildImage = checkedJson(join(buildDirectory, "image-manifest.json"), "build image manifest");
  if (!rootImage.bytes.equals(buildImage.bytes)) throw new Error("root and build image manifests must be byte-identical");
  if (canonicalText(sourceWithoutVisualAuthorization(source.value))
    !== canonicalText(sourceWithoutVisualAuthorization(baselineSource.value))) {
    throw new Error("source manifest changed outside source_visual_publication authorization");
  }
  if (canonicalText(imageWithoutPublicationBinding(rootImage.value))
    !== canonicalText(imageWithoutPublicationBinding(baselineImage.value))) {
    throw new Error("image manifest changed outside the publication binding");
  }
  const sourceCandidateIds = new Set((source.value.candidates ?? []).map((candidate) => candidate.id));
  for (const file of rootImage.value.files ?? []) {
    if (file.publishable !== true) continue;
    if (
      file.publication_kind !== "source_visual"
      || file.authorization_scope !== "source_visual_publication"
      || !sourceCandidateIds.has(file.source_candidate_id)
    ) throw new Error(`publishable asset lacks a valid source-visual binding: ${String(file.path)}`);
    const candidate = source.value.candidates.find((value) => value.id === file.source_candidate_id);
    if (candidate?.authorization_scopes?.source_visual_publication?.status !== "approved") {
      throw new Error(`publishable asset source_visual_publication is not approved: ${file.path}`);
    }
  }
  validateAssets(bookDirectory, rootImage.value);
  const currentNotesHash = notesInventoryHash(bookDirectory);
  const currentSectionsHash = sectionRecordsHash(buildDirectory);
  if (currentNotesHash !== baseline.notes_inventory_sha256) throw new Error("public notes changed during the rights rebind");
  if (currentSectionsHash !== baseline.section_records_sha256) throw new Error("section records changed during the rights rebind");

  const records = Object.fromEntries(RECORD_NAMES.map((name) => [
    name,
    checkedJson(join(buildDirectory, `${name}.json`), `${name}.json`).value,
  ]));
  const profile = records["book-profile"];
  if (source.value.corpus_sha256 !== profile.source_fingerprint) throw new Error("frozen corpus fingerprint changed");
  const oldSourceHash = profile.source_manifest_sha256;
  const oldImageHash = profile.image_manifest_sha256;
  const newSourceHash = sha256(source.bytes);
  const newImageHash = sha256(rootImage.bytes);
  for (const name of RECORD_NAMES) {
    const value = records[name];
    if (value.source_manifest_sha256 === oldSourceHash) value.source_manifest_sha256 = newSourceHash;
    else if (value.source_manifest_sha256 !== newSourceHash) throw new Error(`${name}.json has an unexpected source binding`);
  }
  const visual = records["visual-inventory"];
  if (visual.image_manifest_sha256 === oldImageHash) visual.image_manifest_sha256 = newImageHash;
  else if (visual.image_manifest_sha256 !== newImageHash) throw new Error("visual-inventory.json has an unexpected image binding");
  if (profile.image_manifest_sha256 === oldImageHash) profile.image_manifest_sha256 = newImageHash;
  else if (profile.image_manifest_sha256 !== newImageHash) throw new Error("book-profile.json has an unexpected image binding");
  profile.profile_fingerprint = sha256(canonicalText(planningCore(profile)));

  const hashes = {
    source_manifest: newSourceHash,
    image_manifest: newImageHash,
    profile_fingerprint: profile.profile_fingerprint,
  };
  for (const [name, hashName] of Object.entries(REVIEW_HASH_NAMES)) {
    hashes[hashName] = sha256(jsonBytes(records[name]));
  }
  profile.editorial_approval = pendingApproval(hashes);
  profile.independent_approval = pendingApproval(hashes);
  if (record(profile.thread_exception?.independent_approval)) {
    profile.thread_exception.independent_approval = pendingApproval(hashes);
  }

  const changedBindings = [];
  if (oldSourceHash !== newSourceHash) changedBindings.push("source_manifest");
  if (oldImageHash !== newImageHash) changedBindings.push("image_manifest");
  const alreadyPending = [profile.editorial_approval, profile.independent_approval]
    .every((approval) => approval.status === "pending");
  if (apply) {
    for (const name of RECORD_NAMES) atomicWriteJson(join(buildDirectory, `${name}.json`), records[name]);
  }
  return {
    changed_bindings: changedBindings,
    new_image_manifest_sha256: newImageHash,
    new_source_manifest_sha256: newSourceHash,
    notes_inventory_sha256: currentNotesHash,
    notes_unchanged: true,
    profile_approvals: "pending",
    profile_fingerprint: profile.profile_fingerprint,
    section_records_sha256: currentSectionsHash,
    sections_unchanged: true,
    status: apply ? "written" : "dry-run",
  };
}

function parseArgs(argv) {
  const options = {apply: false};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--apply") {
      options.apply = true;
      continue;
    }
    if (["--book", "--baseline-manifest"].includes(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${argument} requires a path`);
      options[argument === "--book" ? "book" : "baselineManifest"] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.book || !options.baselineManifest) {
    throw new Error("usage: rebind-publication-hashes.mjs --book <path> --baseline-manifest <path> [--apply]");
  }
  return options;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.stdout.write(`${JSON.stringify(rebindPublicationHashes(parseArgs(process.argv.slice(2))), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`rebind-publication-hashes: ${error.message}\n`);
    process.exitCode = 1;
  }
}
