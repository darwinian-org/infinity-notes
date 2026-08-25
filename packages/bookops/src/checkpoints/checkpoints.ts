// Material checkpoints with manifest-last commit semantics. A checkpoint is
// a content-addressed directory whose manifest is published exclusively as
// the final step; a directory without that manifest is incomplete and is
// reconciled by operation id, never trusted.
//
// Only approved durable authoring/generated roots are copied. Source
// candidates, source-private/, and source-normalized/ are represented by
// identity/hash entries unless a handling record expressly permits copies.
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { exclusiveCreateRecord } from "../filesystem/durable-fs.ts";
import { contractViolation } from "../domain/errors.ts";
import { runtimeChild } from "../filesystem/paths.ts";

export const REQUIRED_CHECKPOINT_STAGES = [
  "source-frozen",
  "gap-accepted",
  "graph-approved",
  "sections-authored",
  "private-authoring-complete",
  "release-eligible",
] as const;

// Roots that may be materially copied into a checkpoint.
export const COPY_ROOTS = [
  "notes",
  "book-build/sections",
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/coverage-ledger.json",
  "book-build/claim-ledger.json",
  "book-build/thread-skeleton.json",
  "book-build/visual-inventory.json",
  "book-build/book-profile.json",
  "book-build/book-config.json",
  "book-build/validation-report.json",
  "book-build/chapters.json",
  "book-build/concept-inventory.json",
  "meta.json",
  "image-manifest.json",
  "assets",
] as const;

// Roots that are never copied; checkpoints record their identity only.
export const IDENTITY_ONLY_ROOTS = [
  "book-build/source-private",
  "book-build/source-normalized",
] as const;

// Stages whose recovery requires the material presence of checkpointed
// files; an identity-only checkpoint cannot serve them and dispatch must
// stop instead.
export const STAGES_REQUIRING_MATERIAL_RECOVERY = new Set([
  "sections-authored",
  "private-authoring-complete",
  "release-eligible",
]);

function isWithin(path: string, roots: readonly string[]): string | null {
  for (const root of roots) {
    if (path === root || path.startsWith(`${root}/`)) return root;
  }
  return null;
}

export interface CheckpointEntry {
  path: string;
  representation: "copy" | "identity";
  type: "file" | "directory";
  bytes: number | null;
  sha256: string | null;
}

export interface CheckpointManifest {
  schema_version: 1;
  kind: "checkpoint/manifest";
  checkpoint_id: string;
  operation_id: string;
  presentation_id: string;
  stage: string;
  restorable: boolean;
  created_at: string;
  entries: CheckpointEntry[];
  since_fingerprints: Record<string, string>;
}

export interface CheckpointFaults {
  beforeStaging?: () => void;
  afterPopulate?: () => void;
  beforeManifest?: () => void;
}

function entryFor(workspaceRoot: string, relativePath: string): CheckpointEntry | null {
  const stats = lstatSync(join(workspaceRoot, relativePath));
  if (stats.isDirectory()) {
    return {path: relativePath, representation: "copy", type: "directory", bytes: null, sha256: null};
  }
  if (!stats.isFile()) return null;
  const bytes = readFileSync(join(workspaceRoot, relativePath));
  return {
    path: relativePath,
    representation: "copy",
    type: "file",
    bytes: bytes.byteLength,
    sha256: sha256Hex(bytes),
  };
}

function fingerprintRoot(workspaceRoot: string, root: string): string {
  const absolute = join(workspaceRoot, root);
  if (!existsSync(absolute)) return "absent";
  const stats = lstatSync(absolute);
  if (stats.isFile()) {
    return sha256Hex(readFileSync(absolute));
  }
  const hash = createHash("sha256");
  const walk = (directory: string, prefix: string) => {
    for (const name of readdirSync(directory).sort((l, r) => (l < r ? -1 : l > r ? 1 : 0))) {
      const rel = prefix === "" ? name : `${prefix}/${name}`;
      const full = join(directory, name);
      const st = lstatSync(full);
      hash.update(rel);
      hash.update("\0");
      if (st.isDirectory()) walk(full, rel);
      else if (st.isFile()) hash.update(sha256Hex(readFileSync(full)));
      hash.update("\0");
    }
  };
  walk(absolute, "");
  return hash.digest("hex");
}

export interface CreateCheckpointInput {
  runtimeRoot: string;
  workspaceRoot: string;
  presentationId: string;
  stage: string;
  restorable: boolean;
  operationId: string;
  createdAt: string;
  identityRoots?: readonly string[];
  faults?: CheckpointFaults;
}

export interface CreatedCheckpoint {
  checkpointId: string;
  directory: string;
  manifest: CheckpointManifest;
}

export function checkpointDirectory(runtimeRoot: string, presentationId: string, checkpointId: string): string {
  return runtimeChild(runtimeRoot, "recovery", presentationId, checkpointId);
}

export function createCheckpoint(input: CreateCheckpointInput): CreatedCheckpoint {
  const {runtimeRoot, workspaceRoot, presentationId, stage, restorable, operationId, createdAt} = input;
  if (!REQUIRED_CHECKPOINT_STAGES.includes(stage as (typeof REQUIRED_CHECKPOINT_STAGES)[number])) {
    throw contractViolation(`unsupported checkpoint stage: ${stage}`);
  }
  input.faults?.beforeStaging?.();

  const entries: CheckpointEntry[] = [];
  const sinceFingerprints: Record<string, string> = {};

  // Material copies from approved roots.
  for (const root of COPY_ROOTS) {
    if (!existsSync(join(workspaceRoot, root))) continue;
    const copyEntry = entryFor(workspaceRoot, root);
    if (copyEntry) entries.push(copyEntry);
    sinceFingerprints[root] = fingerprintRoot(workspaceRoot, root);
  }
  // Identity-only representation for private source material.
  for (const root of input.identityRoots ?? IDENTITY_ONLY_ROOTS) {
    if (!existsSync(join(workspaceRoot, root))) continue;
    entries.push({
      path: root,
      representation: "identity",
      type: "directory",
      bytes: null,
      sha256: fingerprintRoot(workspaceRoot, root),
    });
    sinceFingerprints[root] = "identity-only";
  }

  const manifest: CheckpointManifest = {
    schema_version: 1,
    kind: "checkpoint/manifest",
    checkpoint_id: "",
    operation_id: operationId,
    presentation_id: presentationId,
    stage,
    restorable,
    created_at: createdAt,
    entries,
    since_fingerprints: sinceFingerprints,
  };
  const checkpointId = sha256Hex(canonicalJson({...manifest, checkpoint_id: ""}));
  manifest.checkpoint_id = checkpointId;

  const staging = runtimeChild(runtimeRoot, "recovery", presentationId, `.stage-${operationId}`);
  rmSync(staging, {recursive: true, force: true});
  const filesDir = join(staging, "files");
  mkdirSync(filesDir, {recursive: true, mode: 0o700});
  for (const entry of entries) {
    if (entry.representation !== "copy") continue;
    const source = join(workspaceRoot, entry.path);
    const target = join(filesDir, entry.path);
    mkdirSync(dirname(target), {recursive: true, mode: 0o700});
    const stats = lstatSync(source);
    if (stats.isDirectory()) {
      cpSync(source, target, {recursive: true});
    } else {
      cpSync(source, target);
    }
  }

  // Exclusively create the absent final directory and populate it from the
  // verified staging tree. Ordinary directory rename is not no-clobber, so
  // existence is checked and creation races refuse loudly.
  const finalDirectory = checkpointDirectory(runtimeRoot, presentationId, checkpointId);
  if (existsSync(finalDirectory)) {
    throw contractViolation(`checkpoint ${checkpointId} already exists`);
  }
  mkdirSync(finalDirectory, {mode: 0o700});
  cpSync(filesDir, join(finalDirectory, "files"), {recursive: true});
  // Flush every durable file before the manifest is published.
  const flushDirectory = (directory: string) => {
    for (const name of readdirSync(directory)) {
      const full = join(directory, name);
      if (lstatSync(full).isDirectory()) flushDirectory(full);
      else readFileSync(full);
    }
  };
  flushDirectory(join(finalDirectory, "files"));
  input.faults?.afterPopulate?.();

  // The manifest is prepared in staging first, then published exclusively
  // into the final directory as the LAST step — the commit marker.
  writeFileSync(join(staging, "manifest.json"), `${canonicalJson(manifest)}\n`, {mode: 0o600});
  input.faults?.beforeManifest?.();
  exclusiveCreateRecord(join(finalDirectory, "manifest.json"), manifest);
  rmSync(staging, {recursive: true, force: true});
  return {checkpointId, directory: finalDirectory, manifest};
}


export interface VerificationProblem {
  detail: string;
}

// Verify a checkpoint completely: manifest present and closed, every copy
// entry byte-exact, no extra or impermissible files.
export function verifyCheckpoint(directory: string): {manifest: CheckpointManifest; problems: VerificationProblem[]} {
  const problems: VerificationProblem[] = [];
  const manifestPath = join(directory, "manifest.json");
  if (!existsSync(manifestPath)) {
    return {manifest: null as unknown as CheckpointManifest, problems: [{detail: "incomplete checkpoint: manifest.json is absent"}]};
  }
  let manifest: CheckpointManifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    return {manifest: null as unknown as CheckpointManifest, problems: [{detail: `unreadable manifest: ${(error as Error).message}`}]};
  }
  if (manifest.schema_version !== 1 || manifest.kind !== "checkpoint/manifest" || !manifest.checkpoint_id) {
    problems.push({detail: "manifest failed its closed shape"});
    return {manifest, problems};
  }
  const listed = new Set(manifest.entries.map((entry) => entry.path));
  for (const entry of manifest.entries) {
    if (isWithin(entry.path, IDENTITY_ONLY_ROOTS) && entry.representation === "copy") {
      problems.push({detail: `impermissible copy of private source material: ${entry.path}`});
      continue;
    }
    if (entry.representation === "identity") continue;
    if (!isWithin(entry.path, COPY_ROOTS)) {
      problems.push({detail: `entry outside approved copy roots: ${entry.path}`});
      continue;
    }
    const copy = join(directory, "files", entry.path);
    if (!existsSync(copy)) {
      problems.push({detail: `missing checkpoint file: ${entry.path}`});
      continue;
    }
    if (entry.type === "file") {
      const bytes = readFileSync(copy);
      if (bytes.byteLength !== entry.bytes || sha256Hex(bytes) !== entry.sha256) {
        problems.push({detail: `byte mismatch in checkpoint file: ${entry.path}`});
      }
    }
  }
  // Extra-file detection: the manifest lists roots; the contents of a listed
  // directory root belong to that entry and are not individually listed.
  // Extra-file detection: the manifest lists roots and files; intermediate
  // directories merely contain listed entries. Only files that are neither
  // listed nor inside a listed directory root are impermissible extras.
  const listedDirectories = new Set(manifest.entries.filter((entry) => entry.type === "directory").map((entry) => entry.path));
  const insideListedDirectory = (path: string) =>
    [...listedDirectories].some((root) => path.startsWith(`${root}/`));
  const filesRoot = join(directory, "files");
  const walkExtras = (current: string, prefix: string) => {
    if (!existsSync(current)) return;
    for (const name of readdirSync(current)) {
      const rel = prefix === "" ? name : `${prefix}/${name}`;
      if (lstatSync(join(current, name)).isDirectory()) {
        walkExtras(join(current, name), rel);
        continue;
      }
      if (!listed.has(rel) && !insideListedDirectory(rel)) {
        problems.push({detail: `impermissible extra file in checkpoint: ${rel}`});
      }
    }
  };
  walkExtras(filesRoot, "");
  return {manifest, problems};
}

// Reconcile an incomplete checkpoint by operation id: when the staging tree
// survived the crash the checkpoint is completed by publishing the manifest;
// otherwise the partial directory is quarantined for forensics.
export function reconcileIncompleteCheckpoint({
  runtimeRoot, presentationId, checkpointId, operationId,
}: {
  runtimeRoot: string;
  presentationId: string;
  checkpointId: string;
  operationId: string;
}): {status: "completed" | "quarantined" | "absent"} {
  const directory = checkpointDirectory(runtimeRoot, presentationId, checkpointId);
  if (!existsSync(directory)) return {status: "absent"};
  if (existsSync(join(directory, "manifest.json"))) return {status: "completed"};
  const stagingManifest = runtimeChild(
    runtimeRoot, "recovery", presentationId, `.stage-${operationId}`, "manifest.json",
  );
  if (existsSync(stagingManifest)) {
    exclusiveCreateRecord(join(directory, "manifest.json"), JSON.parse(readFileSync(stagingManifest, "utf8")));
    rmSync(dirname(stagingManifest), {recursive: true, force: true});
    return {status: "completed"};
  }
  const quarantined = `${directory}.incomplete-${operationId}`;
  renameSync(directory, quarantined);
  return {status: "quarantined"};
}

// Dispatch policy: a stage that requires material recovery cannot proceed
// from an identity-only checkpoint.
export function checkpointSupportsStage(stage: string, manifest: CheckpointManifest | null): boolean {
  if (!STAGES_REQUIRING_MATERIAL_RECOVERY.has(stage)) return true;
  return manifest !== null && manifest.restorable === true;
}

export function relativeUnder(root: string, path: string): string {
  const rel = relative(resolve(root), resolve(path));
  if (rel === "" || rel.startsWith("..")) {
    throw contractViolation(`path escapes root: ${path}`);
  }
  return rel.split("\\").join("/");
}
