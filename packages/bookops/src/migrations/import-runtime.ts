import {closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, writeSync} from "node:fs";
import {createHash} from "node:crypto";
import {isAbsolute, join, relative, resolve, sep} from "node:path";
import {canonicalJson} from "../evidence/fingerprint.ts";
import {contractViolation} from "../domain/errors.ts";

const DURABLE_ROOTS = new Set(["attempts", "blockers", "epochs", "events", "migrations", "observations", "recovery", "registry"]);
const EXCLUDED_ROOTS = new Set(["coordinator", "leases", "views"]);

export interface RuntimeImportEntry {path: string; sha256: string; bytes: number}
export interface RuntimeImportExcluded {path: string; reason: string}
export interface RuntimeImportConflict {path: string; source_sha256: string; target_sha256: string}
export interface RuntimeImportPlan {
  schema_version: 1;
  kind: "runtime/import-plan";
  source_fingerprint: string;
  copy: RuntimeImportEntry[];
  retain_identical: RuntimeImportEntry[];
  excluded: RuntimeImportExcluded[];
  conflicts: RuntimeImportConflict[];
}

const digest = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

function walk(root: string): Array<{path: string; bytes: Buffer}> {
  if (!existsSync(root) || !lstatSync(root).isDirectory()) throw contractViolation("runtime import source must be a directory");
  const files: Array<{path: string; bytes: Buffer}> = [];
  const visit = (directory: string, prefix: string) => {
    for (const entry of readdirSync(directory, {withFileTypes: true}).sort((left, right) => left.name.localeCompare(right.name))) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const local = join(directory, entry.name);
      const stats = lstatSync(local);
      if (stats.isSymbolicLink()) throw contractViolation(`runtime import refuses symlink: ${path}`);
      if (stats.isDirectory()) visit(local, path);
      else if (stats.isFile()) files.push({path, bytes: readFileSync(local)});
      else throw contractViolation(`runtime import refuses non-file entry: ${path}`);
    }
  };
  visit(root, "");
  return files;
}

function safeRoots(sourceRoot: string, targetRoot: string): {source: string; target: string} {
  const source = resolve(sourceRoot);
  const target = resolve(targetRoot);
  if (!isAbsolute(source) || !isAbsolute(target) || source === target) throw contractViolation("runtime import roots must be distinct absolute paths");
  if (!relative(source, target).startsWith("..") || !relative(target, source).startsWith("..")) {
    throw contractViolation("runtime import roots must not contain one another");
  }
  return {source, target};
}

export function planRuntimeImport({sourceRoot, targetRoot}: {sourceRoot: string; targetRoot: string}): RuntimeImportPlan {
  const {source, target} = safeRoots(sourceRoot, targetRoot);
  const sourceFiles = walk(source);
  const copy: RuntimeImportEntry[] = [];
  const retainIdentical: RuntimeImportEntry[] = [];
  const excluded: RuntimeImportExcluded[] = [];
  const conflicts: RuntimeImportConflict[] = [];
  const fingerprint = createHash("sha256");
  for (const file of sourceFiles) {
    const top = file.path.split("/")[0]!;
    const sourceSha = digest(file.bytes);
    fingerprint.update(file.path).update("\0").update(sourceSha).update("\0");
    if (EXCLUDED_ROOTS.has(top)) {
      excluded.push({path: file.path, reason: "ephemeral or disposable runtime state is never imported"});
      continue;
    }
    if (!DURABLE_ROOTS.has(top)) {
      excluded.push({path: file.path, reason: "unknown runtime root is excluded pending explicit migration support"});
      continue;
    }
    const entry = {path: file.path, sha256: sourceSha, bytes: file.bytes.length};
    const targetPath = join(target, ...file.path.split("/"));
    if (!existsSync(targetPath)) copy.push(entry);
    else {
      const targetStats = lstatSync(targetPath);
      if (!targetStats.isFile() || targetStats.isSymbolicLink()) throw contractViolation(`runtime import target is not a regular file: ${file.path}`);
      const targetSha = digest(readFileSync(targetPath));
      if (targetSha === sourceSha) retainIdentical.push(entry);
      else conflicts.push({path: file.path, source_sha256: sourceSha, target_sha256: targetSha});
    }
  }
  return {schema_version: 1, kind: "runtime/import-plan", source_fingerprint: fingerprint.digest("hex"),
    copy, retain_identical: retainIdentical, excluded, conflicts};
}

function exclusiveCopy(source: string, target: string): void {
  mkdirSync(resolve(target, ".."), {recursive: true, mode: 0o700});
  const bytes = readFileSync(source);
  const descriptor = openSync(target, "wx", 0o600);
  try {
    writeSync(descriptor, bytes);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

export function applyRuntimeImport({sourceRoot, targetRoot, reviewedPlan}: {
  sourceRoot: string;
  targetRoot: string;
  reviewedPlan: RuntimeImportPlan;
}): {copied: number} {
  const {source, target} = safeRoots(sourceRoot, targetRoot);
  const current = planRuntimeImport({sourceRoot: source, targetRoot: target});
  if (canonicalJson(current) !== canonicalJson(reviewedPlan)) throw contractViolation("runtime import plan drifted; regenerate and review it");
  if (current.conflicts.length > 0) throw contractViolation(`runtime import has ${current.conflicts.length} durable conflict(s)`);
  for (const entry of current.copy) exclusiveCopy(join(source, ...entry.path.split("/")), join(target, ...entry.path.split("/")));
  return {copied: current.copy.length};
}
