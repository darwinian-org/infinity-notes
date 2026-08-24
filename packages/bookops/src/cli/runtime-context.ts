import {existsSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {resolve} from "node:path";
import {
  assertPrivateRuntimeBoundary,
  resolveBookOpsRoot,
  type GitInspector,
} from "../filesystem/paths.ts";

export interface RuntimeContext {
  repositoryRoot: string;
  runtimeRoot: string;
  gitInspector: GitInspector;
}

function gitInspectorFor(repositoryRoot: string): GitInspector {
  const git = (...args: string[]) =>
    spawnSync("git", ["-C", repositoryRoot, ...args], {encoding: "utf8"});
  return {
    ignoreSource(path: string) {
      const result = git("check-ignore", "-v", "--no-index", path);
      if (result.status !== 0 || !result.stdout.trim()) return null;
      const [source, line] = result.stdout.trim().split(":");
      return `${source}:${line ?? "?"}`;
    },
    isTracked(path: string) {
      return git("ls-files", "--error-unmatch", path).status === 0;
    },
    isStaged(path: string) {
      const result = git("diff", "--cached", "--name-only", "--", path);
      return result.status === 0 && result.stdout.trim().length > 0;
    },
  };
}

function findRepositoryRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(`${current}/.git`)) return current;
    const parent = resolve(current, "..");
    if (parent === current) {
      throw new Error(`bookops: no repository root above ${start}`);
    }
    current = parent;
  }
}

export function resolveRuntimeContext(start = process.cwd()): RuntimeContext {
  const repositoryRoot = findRepositoryRoot(start);
  return {
    repositoryRoot,
    runtimeRoot: resolveBookOpsRoot({repositoryRoot}),
    gitInspector: gitInspectorFor(repositoryRoot),
  };
}

export function assertMutationRuntime(context: RuntimeContext): void {
  assertPrivateRuntimeBoundary(context);
}
