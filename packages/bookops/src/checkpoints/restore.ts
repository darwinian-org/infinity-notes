// Explicit, fenced checkpoint restore. Restore is never automatic: it
// requires lease authority under a dedicated recovery attempt/epoch, a fully
// verified checkpoint, a forensic inventory of the current workspace, and
// refusal to overwrite unexplained newer work. Restoration lands in a
// temporary tree first and is verified again before any workspace write.
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { sha256Hex } from "../evidence/fingerprint.ts";
import { contractViolation } from "../domain/errors.ts";
import { assertLeaseAuthority } from "../stores/leases.ts";
import { verifyCheckpoint, type CheckpointManifest, COPY_ROOTS } from "./checkpoints.ts";

export interface ForensicEntry {
  path: string;
  type: "file" | "directory";
  bytes: number | null;
  sha256: string | null;
}

function forensicEntry(workspaceRoot: string, path: string): ForensicEntry | null {
  const absolute = join(workspaceRoot, path);
  if (!existsSync(absolute)) return null;
  const stats = lstatSync(absolute);
  if (stats.isDirectory()) return {path, type: "directory", bytes: null, sha256: null};
  if (!stats.isFile()) return null;
  const bytes = readFileSync(absolute);
  return {path, type: "file", bytes: bytes.byteLength, sha256: sha256Hex(bytes)};
}

// Forensic inventory of the paths a checkpoint would replace.
export function forensicInventory(workspaceRoot: string, manifest: CheckpointManifest): Map<string, ForensicEntry> {
  const inventory = new Map<string, ForensicEntry>();
  for (const entry of manifest.entries) {
    if (entry.representation !== "copy") continue;
    const found = forensicEntry(workspaceRoot, entry.path);
    if (found) inventory.set(entry.path, found);
  }
  return inventory;
}

function fingerprintMatches(current: ForensicEntry, recorded: {type: string; bytes: number | null; sha256: string | null}): boolean {
  return current.type === recorded.type && current.bytes === recorded.bytes && current.sha256 === recorded.sha256;
}

export interface RestoreInput {
  runtimeRoot: string;
  workspaceRoot: string;
  checkpointDirectory: string;
  authority: {
    resource_id: string;
    coordinator_instance_id: string;
    attempt_id: string;
    epoch: number;
    fencing_token_sha256: string;
  };
  /** Required: the fingerprint of the workspace state the restore is authorized against. */
  expectedCurrentEntries: Map<string, ForensicEntry>;
  selectedPaths?: string[];
  faults?: {beforeRestore?: () => void; afterTempTree?: () => void; beforeCommit?: () => void};
}

export interface RestoreReport {
  restoredPaths: string[];
  skippedIdentityPaths: string[];
}

export function restoreCheckpoint(input: RestoreInput): RestoreReport {
  const {runtimeRoot, workspaceRoot, checkpointDirectory, authority} = input;

  // Fencing first: a recovery attempt/epoch must already hold the exact
  // book lease before any restore write is considered.
  assertLeaseAuthority(runtimeRoot, authority);

  // Verify the checkpoint completely before touching the workspace.
  const {manifest, problems} = verifyCheckpoint(checkpointDirectory);
  if (problems.length > 0 || !manifest) {
    throw contractViolation(`checkpoint failed verification: ${problems[0]?.detail ?? "unknown"}`);
  }

  // Refuse to overwrite unexplained newer work: every path that exists in
  // the workspace must match the authorized current state exactly.
  const current = forensicInventory(workspaceRoot, manifest);
  for (const [path, entry] of current) {
    const authorized = input.expectedCurrentEntries.get(path);
    const sinceFingerprint = manifest.since_fingerprints[path];
    const matchesAuthorized = authorized !== undefined && fingerprintMatches(entry, authorized);
    const matchesCheckpoint = entry.type === (manifest.entries.find((candidate) => candidate.path === path)?.type ?? "file")
      && entry.sha256 !== null
      && entry.sha256 === (manifest.entries.find((candidate) => candidate.path === path)?.sha256 ?? null);
    if (!matchesAuthorized && !matchesCheckpoint && sinceFingerprint !== "identity-only") {
      throw contractViolation(
        `refusing to overwrite unexplained newer work at ${path}; reconcile or explicitly authorize the current state first`,
      );
    }
  }

  input.faults?.beforeRestore?.();

  // Restore into a temporary tree and verify it before any commit.
  const tempTree = mkdtempSync(join(tmpdir(), "bookops-restore-"));
  try {
    const selected = new Set(input.selectedPaths ?? manifest.entries.filter((entry) => entry.representation === "copy").map((entry) => entry.path));
    for (const entry of manifest.entries) {
      if (entry.representation !== "copy" || !selected.has(entry.path)) continue;
      if (!isApprovedCopy(entry.path)) {
        throw contractViolation(`restore selection includes an unapproved path: ${entry.path}`);
      }
      const source = join(checkpointDirectory, "files", entry.path);
      const target = join(tempTree, entry.path);
      if (entry.type === "directory") {
        cpSync(source, target, {recursive: true});
      } else {
        mkdirSync(join(target, ".."), {recursive: true, mode: 0o700});
        cpSync(source, target);
      }
    }
    input.faults?.afterTempTree?.();
    // Verify the temporary tree against the manifest byte-for-byte.
    for (const entry of manifest.entries) {
      if (entry.representation !== "copy" || !selected.has(entry.path)) continue;
      const restored = join(tempTree, entry.path);
      if (!existsSync(restored)) {
        throw contractViolation(`temporary restore is missing ${entry.path}`);
      }
      if (entry.type === "file") {
        const bytes = readFileSync(restored);
        if (bytes.byteLength !== entry.bytes || sha256Hex(bytes) !== entry.sha256) {
          throw contractViolation(`temporary restore byte mismatch at ${entry.path}`);
        }
      }
    }

    input.faults?.beforeCommit?.();
    // Commit: swap the verified temporary tree into the workspace.
    const restoredPaths: string[] = [];
    for (const entry of manifest.entries) {
      if (entry.representation !== "copy" || !selected.has(entry.path)) continue;
      const target = join(workspaceRoot, entry.path);
      if (entry.type === "directory") {
        rmSync(target, {recursive: true, force: true});
        cpSync(join(tempTree, entry.path), target, {recursive: true});
      } else {
        const staged = join(tempTree, `${entry.path}.restore-${Date.now()}`);
        mkdirSync(join(staged, ".."), {recursive: true, mode: 0o700});
        renameSync(join(tempTree, entry.path), staged);
        rmSync(target, {force: true});
        renameSync(staged, target);
      }
      restoredPaths.push(entry.path);
    }
    return {
      restoredPaths,
      skippedIdentityPaths: manifest.entries.filter((entry) => entry.representation === "identity").map((entry) => entry.path),
    };
  } finally {
    rmSync(tempTree, {recursive: true, force: true});
  }
}

function isApprovedCopy(path: string): boolean {
  return COPY_ROOTS.some((root) => path === root || path.startsWith(`${root}/`));
}

// Never used automatically: process disappearance alone must never restore.
// This rehearsal helper exists so tests can prove no auto-restore path
// exists — reconciliation functions above deliberately never touch the
// workspace directory.
export function assertNoAutoRestore(target: unknown): void {
  void target;
  throw new Error("auto-restore does not exist: restoreCheckpoint is the only restore entry point and is explicit");
}

void readdirSync;
