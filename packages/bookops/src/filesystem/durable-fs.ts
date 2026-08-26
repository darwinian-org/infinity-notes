// Durable filesystem primitives. Three distinct operations with distinct
// guarantees:
//   exclusiveCreateRecord  — no-clobber creation of immutable records
//   publishNoClobber       — hard-link publication of immutable bytes
//   atomicReplaceRecord    — same-directory staged replacement
// Every write flushes the file and its directory and reads back exactly what
// was written. Failure injection points let tests prove no trusted partial
// record can survive any interruption.
import { closeSync, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { contractViolation } from "../domain/errors.ts";
import { validateRecord, type RecordContract } from "../domain/contracts.ts";

export type FaultPoint =
  | "beforeWrite"
  | "duringWrite"
  | "beforePublish"
  | "afterPublish"
  | "duringDirFlush"
  | "duringReadBack";

export interface Faults {
  [point: string]?: (path: string) => void;
}

const TEMP_PREFIX = ".bookops-tmp-";

function fsyncDir(directory: string, faults: Faults): void {
  faults.duringDirFlush?.(directory);
  const fd = openSync(directory, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function readBackExact(path: string, expected: Buffer, mode: number, faults: Faults): void {
  faults.duringReadBack?.(path);
  const stats = lstatSync(path);
  if (stats.mode & 0o777 !== mode) {
    throw contractViolation(`read-back mode mismatch for ${path}`);
  }
  const actual = readFileSync(path);
  if (!actual.equals(expected)) {
    throw contractViolation(`read-back byte mismatch for ${path}`);
  }
}

export function ensureDirectory(path: string, faults: Faults = {}): void {
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true, mode: 0o700 });
    fsyncDir(dirname(path), faults);
  }
}

// No-clobber creation of an immutable record: bytes are staged in a
// same-directory temporary file (created exclusively), flushed, then linked
// to the absent final path. An interruption can never leave a partial or
// unverified record at the final path.
export function exclusiveCreateRecord(
  path: string,
  value: unknown,
  {mode = 0o600, faults = {}}: {mode?: number; faults?: Faults} = {},
): void {
  faults.beforeWrite?.(path);
  if (existsSync(path)) {
    throw contractViolation(`refusing to create over an existing path: ${path}`);
  }
  const bytes = Buffer.from(`${canonicalJson(value)}\n`, "utf8");
  const directory = dirname(path);
  ensureDirectory(directory, faults);
  const temp = join(directory, `${TEMP_PREFIX}create-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const fd = openSync(temp, "wx", mode);
  try {
    const written = writeSync(fd, bytes);
    if (written !== bytes.byteLength) {
      throw contractViolation(`short write for ${path}`);
    }
    fsyncSync(fd);
  } catch (error) {
    closeSync(fd);
    rmSync(temp, {force: true});
    throw error;
  }
  closeSync(fd);
  faults.duringWrite?.(path);
  faults.beforePublish?.(path);
  try {
    linkSync(temp, path);
  } catch (error) {
    rmSync(temp, {force: true});
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw contractViolation(`creation target already exists: ${path}`);
    }
    throw contractViolation(`link publication unavailable for ${path}: ${(error as Error).message}`);
  }
  faults.afterPublish?.(path);
  try {
    unlinkSync(temp);
  } catch {
    // Crash-window alias: reconciliation owns this.
  }
  fsyncDir(directory, faults);
  readBackExact(path, bytes, mode, faults);
  const finalStats = lstatSync(path);
  if (finalStats.nlink !== 1) {
    throw contractViolation(`created record has unexpected link count ${finalStats.nlink}`);
  }
}

// Hard-link publication of immutable bytes: a private temporary file is
// flushed, linked to the absent final path, unlinked again, and read back.
// Fails closed when link semantics are unavailable.
export function publishNoClobber(
  path: string,
  value: unknown,
  {mode = 0o600, faults = {}, linkImpl = linkSync}: {
    mode?: number;
    faults?: Faults;
    linkImpl?: (src: string, dest: string) => void;
  } = {},
): void {
  if (existsSync(path)) {
    throw contractViolation(`publication target already exists: ${path}`);
  }
  const directory = dirname(path);
  const bytes = Buffer.from(`${canonicalJson(value)}\n`, "utf8");
  const temp = join(directory, `${TEMP_PREFIX}${sha256Hex(bytes).slice(0, 16)}`);
  ensureDirectory(directory, faults);
  faults.beforeWrite?.(path);
  writeFileSync(temp, bytes, {mode});
  const tempFd = openSync(temp, "r");
  try {
    fsyncSync(tempFd);
  } finally {
    closeSync(tempFd);
  }
  faults.duringWrite?.(path);
  faults.beforePublish?.(path);
  try {
    linkImpl(temp, path);
  } catch (error) {
    // Fail closed: remove the staged alias and leave no final path.
    rmSync(temp, {force: true});
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw contractViolation(`publication target already exists: ${path}`);
    }
    throw contractViolation(`link publication unavailable for ${path}: ${(error as Error).message}`);
  }
  faults.afterPublish?.(path);
  try {
    unlinkSync(temp);
  } catch {
    // Crash-window alias: reconciliation owns this.
  }
  fsyncDir(directory, faults);
  readBackExact(path, bytes, mode, faults);
  const finalStats = lstatSync(path);
  if (finalStats.nlink !== 1) {
    throw contractViolation(`published record has unexpected link count ${finalStats.nlink}`);
  }
}

// Same-directory staged replacement for replaceable records.
export function atomicReplaceRecord(
  path: string,
  value: unknown,
  {mode = 0o600, faults = {}}: {mode?: number; faults?: Faults} = {},
): void {
  faults.beforeWrite?.(path);
  const bytes = Buffer.from(`${canonicalJson(value)}\n`, "utf8");
  const directory = dirname(path);
  const temp = join(directory, `${TEMP_PREFIX}replace-${process.pid}-${Date.now()}`);
  writeFileSync(temp, bytes, {mode});
  const fd = openSync(temp, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  faults.duringWrite?.(path);
  faults.beforePublish?.(path);
  renameSync(temp, path);
  faults.afterPublish?.(path);
  fsyncDir(directory, faults);
  readBackExact(path, bytes, mode, faults);
}

// Read and validate a durable record against its exact contract.
export function readValidatedRecord<T = unknown>(path: string, contract: RecordContract): T {
  const value = JSON.parse(readFileSync(path, "utf8"));
  validateRecord(value, contract);
  return value as T;
}

// Reconcile orphan temporary aliases left by a crash between link
// publication and temporary unlink. A recognized alias (link count 2 shared
// with an existing final path and identical bytes) is removed; the final
// record must then have link count one.
export interface ReconciliationReport {
  removedAliases: string[];
  suspiciousTemps: string[];
}

export function reconcileOrphanTemps(directory: string): ReconciliationReport {
  const report: ReconciliationReport = {removedAliases: [], suspiciousTemps: []};
  if (!existsSync(directory)) return report;
  for (const entry of readdirSync(directory)) {
    if (!entry.startsWith(TEMP_PREFIX)) continue;
    const temp = join(directory, entry);
    const stats = lstatSync(temp);
    if (!stats.isFile() || stats.nlink !== 2) {
      report.suspiciousTemps.push(temp);
      continue;
    }
    // Locate the sibling final record sharing this inode.
    const shared = readdirSync(directory)
      .filter((name) => !name.startsWith(TEMP_PREFIX))
      .map((name) => join(directory, name))
      .find((candidate) => {
        const candidateStats = lstatSync(candidate);
        return candidateStats.ino === stats.ino && candidateStats.dev === stats.dev;
      });
    if (!shared) {
      report.suspiciousTemps.push(temp);
      continue;
    }
    unlinkSync(temp);
    const finalStats = lstatSync(shared);
    if (finalStats.nlink !== 1) {
      throw contractViolation(`reconciliation left ${shared} with link count ${finalStats.nlink}`);
    }
    report.removedAliases.push(temp);
  }
  return report;
}
