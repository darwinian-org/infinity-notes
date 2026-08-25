import {lstatSync, realpathSync} from "node:fs";
import {isAbsolute, join, relative, resolve} from "node:path";

export class EvidencePathError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function validateRelativeEvidencePath(path: string): string {
  if (!path || path.includes("\0") || isAbsolute(path) || path.includes("\\") ||
    path.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new EvidencePathError(400, `unsafe evidence path: ${path}`);
  }
  return path;
}

export function resolveEvidenceFile(bookRoot: string, declaredPath: string): string {
  const root = realpathSync(resolve(bookRoot));
  const safe = validateRelativeEvidencePath(declaredPath);
  const target = join(root, safe);
  let stats;
  try { stats = lstatSync(target); }
  catch { throw new EvidencePathError(404, `evidence file is missing: ${safe}`); }
  if (stats.isSymbolicLink()) throw new EvidencePathError(403, `symlinked evidence is forbidden: ${safe}`);
  if (!stats.isFile()) throw new EvidencePathError(403, `evidence target must be a file: ${safe}`);
  const real = realpathSync(target);
  const contained = relative(root, real);
  if (!contained || contained.startsWith("..") || isAbsolute(contained)) {
    throw new EvidencePathError(403, `evidence target escapes the book workspace: ${safe}`);
  }
  return real;
}
