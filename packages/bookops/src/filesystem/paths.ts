// Canonical repository and private-runtime root resolution plus the
// private-root boundary guard. Mutating BookOps commands must pass
// assertPrivateRuntimeBoundary before touching the runtime root.
import { lstatSync, existsSync, statSync, Mode } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathUnsafe, runtimeBoundary } from "../domain/errors.ts";

export interface GitInspector {
  /** Returns the ignore-rule source (e.g. ".gitignore:12:/.infinity-notes/bookops/") or null. */
  ignoreSource(path: string): string | null;
  /** True when the path is tracked in the index. */
  isTracked(path: string): boolean;
  /** True when the path has staged changes. */
  isStaged(path: string): boolean;
}

export const RUNTIME_IGNORE_RULE = "/.infinity-notes/bookops/";

export function resolveBookOpsRoot({ repositoryRoot }: { repositoryRoot: string }): string {
  const resolved = resolve(repositoryRoot);
  if (!isAbsolute(resolved)) throw pathUnsafe("repository root must be absolute");
  return join(resolved, ".infinity-notes", "bookops");
}

function containsNoSymlinkComponents(ancestorRoot: string, target: string): boolean {
  // Walk from the repository root down to the target; any symlink in the
  // chain makes the runtime path unacceptable.
  const relativePath = relative(ancestorRoot, target);
  if (relativePath.startsWith("..") || isAbsolute(relativePath)) return false;
  let current = ancestorRoot;
  for (const segment of relativePath.split(sep)) {
    if (segment === "") continue;
    current = join(current, segment);
    // lstat (not existsSync) so dangling symlinks are still detected.
    try {
      const stats = lstatSync(current);
      if (stats.isSymbolicLink()) return false;
    } catch {
      // Absent segment: nothing to inspect yet.
    }
  }
  return true;
}

function modeAllowsOwnerOnly(mode: Mode, expectDirectory: boolean): boolean {
  const permissionBits = mode & 0o777;
  if ((permissionBits & 0o077) !== 0) return false;
  return expectDirectory ? (permissionBits & 0o700) === 0o700 : (permissionBits & 0o600) === 0o600;
}

export interface RuntimeBoundaryInput {
  repositoryRoot: string;
  runtimeRoot: string;
  gitInspector: GitInspector;
}

export function assertPrivateRuntimeBoundary({
  repositoryRoot,
  runtimeRoot,
  gitInspector,
}: RuntimeBoundaryInput): void {
  const repository = resolve(repositoryRoot);
  const runtime = resolve(runtimeRoot);
  const inside = relative(repository, runtime);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) {
    throw runtimeBoundary(`runtime root must be inside the repository (${runtime})`);
  }
  if (!containsNoSymlinkComponents(repository, runtime)) {
    throw runtimeBoundary("runtime root must not contain symlink components");
  }
  // Directory-only ignore patterns do not match a nonexistent bare path, so
  // the ignore check probes a sentinel child of the runtime root.
  const ignoreProbe = `${runtime}${runtime.endsWith(sep) ? "" : sep}.probe`;
  const ignoreSource = gitInspector.ignoreSource(ignoreProbe);
  if (ignoreSource === null) {
    throw runtimeBoundary(
      `runtime root is not ignored; add the narrow rule ${RUNTIME_IGNORE_RULE} to the repository .gitignore before creating runtime state`,
    );
  }
  if (!ignoreSource.startsWith(".gitignore:")) {
    throw runtimeBoundary(
      `runtime root must be ignored by a repository-owned .gitignore rule, not a global exclude (${ignoreSource})`,
    );
  }
  if (gitInspector.isTracked(runtime)) {
    throw runtimeBoundary("runtime root must not be tracked by Git");
  }
  if (gitInspector.isStaged(runtime)) {
    throw runtimeBoundary("runtime root must not be staged");
  }
  if (existsSync(runtime)) {
    const stats = statSync(runtime);
    if (!stats.isDirectory()) {
      throw runtimeBoundary("runtime root must be a directory when it exists");
    }
    if (!modeAllowsOwnerOnly(stats.mode, true)) {
      throw runtimeBoundary("runtime root must be owner-only (0700)");
    }
  }
}

const UNSAFE_ID = /[^\w.-]/;

export function assertSafeId(id: string, label: string): string {
  if (typeof id !== "string" || id.length === 0 || id.length > 200) {
    throw pathUnsafe(`${label} must be a non-empty bounded string`);
  }
  if (id === "." || id === ".." || UNSAFE_ID.test(id)) {
    throw pathUnsafe(`${label} contains unsafe characters: ${id}`);
  }
  return id;
}

export function runtimeChild(runtimeRoot: string, ...segments: string[]): string {
  const child = join(runtimeRoot, ...segments.map((segment) => assertSafeId(segment, "runtime segment")));
  const inside = relative(resolve(runtimeRoot), child);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) {
    throw pathUnsafe(`runtime child escapes the runtime root: ${child}`);
  }
  return child;
}
