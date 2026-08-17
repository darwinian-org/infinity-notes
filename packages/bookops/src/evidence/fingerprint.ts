// Stable canonical JSON and content-addressed fingerprints. Ordering uses
// code-point comparison (never the ambient locale) so every digest is
// reproducible across machines.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, Stats } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathUnsafe } from "../domain/errors.ts";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort((left, right) =>
    left < right ? -1 : left > right ? 1 : 0);
  const entries = keys
    .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`)
    .join(",");
  return `{${entries}}`;
}

export function sha256Hex(input: Buffer | string): string {
  return createHash("sha256").update(input).digest("hex");
}

export interface FileFingerprint {
  path: string;
  type: "file" | "directory" | "symlink" | "other";
  bytes: number | null;
  sha256: string | null;
}

function typeOf(stats: Stats): FileFingerprint["type"] {
  if (stats.isFile()) return "file";
  if (stats.isDirectory()) return "directory";
  if (stats.isSymbolicLink()) return "symlink";
  return "other";
}

// Fingerprints exactly one declared path, refusing aliases and files that
// change while being hashed.
export function fileFingerprint(workspaceRoot: string, declaredPath: string): FileFingerprint {
  if (!isAbsolute(workspaceRoot)) throw pathUnsafe("workspace root must be absolute");
  if (typeof declaredPath !== "string" || declaredPath === "" || declaredPath.includes("\0")) {
    throw pathUnsafe(`declared path must be a non-empty string: ${String(declaredPath)}`);
  }
  if (isAbsolute(declaredPath) || declaredPath.split("/").some((segment) => segment === ".." || segment === "")) {
    throw pathUnsafe(`declared path must be relative without traversal: ${declaredPath}`);
  }
  const absolute = join(resolve(workspaceRoot), declaredPath);
  const contained = relative(resolve(workspaceRoot), absolute);
  if (contained === "" || contained.startsWith("..") || isAbsolute(contained)) {
    throw pathUnsafe(`declared path escapes the workspace: ${declaredPath}`);
  }
  // Reject symlink aliases at the target itself and hardlink aliases by
  // inode bookkeeping in artifactFingerprint.
  const before = lstatSync(absolute);
  if (before.isSymbolicLink()) throw pathUnsafe(`declared path is a symlink: ${declaredPath}`);
  const type = typeOf(before);
  if (type !== "file") return { path: declaredPath, type, bytes: null, sha256: null };
  const bytes = readFileSync(absolute);
  const after = lstatSync(absolute);
  if (
    before.mtimeMs !== after.mtimeMs ||
    before.size !== after.size ||
    before.ino !== after.ino ||
    before.dev !== after.dev
  ) {
    throw pathUnsafe(`declared path changed while being hashed: ${declaredPath}`);
  }
  if (bytes.byteLength !== after.size) {
    throw pathUnsafe(`declared path byte length disagrees with stat: ${declaredPath}`);
  }
  return { path: declaredPath, type, bytes: bytes.byteLength, sha256: sha256Hex(bytes) };
}

export interface ArtifactFingerprint {
  files: FileFingerprint[];
  digest: string;
}

// Fingerprints an exact declared path set in code-point order, rejecting
// duplicate members, Unicode/case-folded aliases, and hardlink aliases.
export function artifactFingerprint({ workspace, paths }: { workspace: string; paths: string[] }): ArtifactFingerprint {
  const declared = [...paths];
  if (declared.some((path) => typeof path !== "string")) {
    throw pathUnsafe("every declared path must be a string");
  }
  const sorted = [...declared].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  const seen = new Set<string>();
  const seenFolded = new Set<string>();
  const identities = new Map<string, string>();
  const files: FileFingerprint[] = [];
  for (const path of sorted) {
    if (seen.has(path)) throw pathUnsafe(`duplicate declared path: ${path}`);
    seen.add(path);
    // Unicode + case-fold alias detection (portable comparison form).
    const folded = path.normalize("NFC").toLocaleLowerCase("und");
    if (seenFolded.has(folded)) throw pathUnsafe(`portable path alias collides with an existing member: ${path}`);
    seenFolded.add(folded);
    const fingerprint = fileFingerprint(workspace, path);
    if (fingerprint.type === "file") {
      const stats = lstatSync(join(resolve(workspace), path));
      const identity = `${stats.dev}:${stats.ino}`;
      const previous = identities.get(identity);
      if (previous) throw pathUnsafe(`hardlink alias between ${previous} and ${path}`);
      identities.set(identity, path);
    }
    files.push(fingerprint);
  }
  const digest = sha256Hex(canonicalJson(files));
  return { files, digest };
}
