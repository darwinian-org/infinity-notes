// Read-only BookOps CLI shell. Mutating verbs are plan-only by default and
// require an explicit --apply; they additionally refuse to run before the
// private runtime boundary is verified.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  assertPrivateRuntimeBoundary,
  resolveBookOpsRoot,
  type GitInspector,
} from "../filesystem/paths.ts";

const VERSION = "0.1.0";

function gitInspectorFor(repositoryRoot: string): GitInspector {
  const git = (...args: string[]) =>
    spawnSync("git", ["-C", repositoryRoot, ...args], { encoding: "utf8" });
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

function implementationFingerprint(): string {
  try {
    const selfPath = new URL(import.meta.url).pathname;
    return createHash("sha256").update(readFileSync(selfPath)).digest("hex");
  } catch {
    return "unknown";
  }
}

function findRepositoryRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(joinDir(current, ".git"))) return current;
    const parent = resolve(current, "..");
    if (parent === current) {
      throw new Error(`bookops: no repository root above ${start}`);
    }
    current = parent;
  }
}

function joinDir(directory: string, name: string): string {
  return `${directory}/${name}`;
}

function usage(): string {
  return [
    "usage: bookops <command> [options]",
    "",
    "read-only commands:",
    "  doctor                          report runtime-root readiness without writing",
    "  status [--json]                 report runtime state without writing",
    "  version                         print the CLI version",
    "",
    "mutating commands are plan-only by default and require --apply after",
    "the private runtime boundary is verified.",
  ].join("\n");
}

export function main(argv: string[] = process.argv.slice(2)): number {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case "version": {
        process.stdout.write(`${VERSION}\n`);
        return 0;
      }
      case "doctor": {
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({ repositoryRoot });
        const boundary = (() => {
          try {
            assertPrivateRuntimeBoundary({
              repositoryRoot,
              runtimeRoot,
              gitInspector: gitInspectorFor(repositoryRoot),
            });
            return { ready: true, reason: null as string | null };
          } catch (error) {
            return { ready: false, reason: (error as Error).message };
          }
        })();
        const report = {
          command: "doctor",
          repository_root: repositoryRoot,
          runtime_root: runtimeRoot,
          runtime_root_exists: existsSync(runtimeRoot),
          ready_to_initialize: boundary.ready,
          blocking_reason: boundary.reason,
          implementation_fingerprint: implementationFingerprint(),
        };
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        return 0;
      }
      case "status": {
        const json = rest.includes("--json");
        const repositoryRoot = findRepositoryRoot(process.cwd());
        const runtimeRoot = resolveBookOpsRoot({ repositoryRoot });
        const exists = existsSync(runtimeRoot);
        const report = {
          command: "status",
          mode: "read-only",
          runtime_root: runtimeRoot,
          initialized: exists,
          implementation_fingerprint: implementationFingerprint(),
        };
        if (json) {
          process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        } else {
          process.stdout.write(
            `bookops ${VERSION}: runtime ${exists ? "initialized" : "not initialized"} at ${runtimeRoot}\n`,
          );
        }
        return 0;
      }
      default: {
        process.stderr.write(`bookops: unknown or missing command\n${usage()}\n`);
        return 2;
      }
    }
  } catch (error) {
    process.stderr.write(`bookops: ${(error as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.exitCode = main();
}
