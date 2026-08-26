import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertPrivateRuntimeBoundary,
  assertSafeId,
  resolveBookOpsRoot,
  runtimeChild,
  type GitInspector,
} from "../src/filesystem/paths.ts";

function makeRepo(withRule: boolean): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-root-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  if (withRule) {
    writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
  }
  writeFileSync(join(root, "tracked.txt"), "tracked\n");
  execFileSync("git", ["-C", root, "add", "tracked.txt"]);
  execFileSync("git", ["-C", root, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  return root;
}

function inspector(root: string, overrides: Partial<GitInspector> = {}): GitInspector {
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], { stdio: ["ignore", "pipe", "ignore"] }).toString();
  return {
    ignoreSource: (path) => {
      try {
        const out = execFileSync("git", ["-C", root, "check-ignore", "-v", "--no-index", path], {
          stdio: ["ignore", "pipe", "ignore"],
        }).toString().trim();
        if (!out) return null;
        const [source, line] = out.split(":");
        return `${source}:${line}`;
      } catch {
        return null;
      }
    },
    isTracked: (path) => {
      try {
        git("ls-files", "--error-unmatch", path);
        return true;
      } catch {
        return false;
      }
    },
    isStaged: () => false,
    ...overrides,
  };
}

function cleanup(root: string) {
  rmSync(root, { recursive: true, force: true });
}

describe("private runtime boundary", () => {
  it("accepts an ignored, untracked, absent runtime root", () => {
    const root = makeRepo(true);
    try {
      const runtime = resolveBookOpsRoot({ repositoryRoot: root });
      expect(() =>
        assertPrivateRuntimeBoundary({ repositoryRoot: root, runtimeRoot: runtime, gitInspector: inspector(root) }),
      ).not.toThrow();
    } finally {
      cleanup(root);
    }
  });

  it("refuses a runtime root outside the repository", () => {
    const root = makeRepo(true);
    const outside = mkdtempSync(join(tmpdir(), "bookops-outside-"));
    try {
      expect(() =>
        assertPrivateRuntimeBoundary({
          repositoryRoot: root,
          runtimeRoot: join(outside, "runtime"),
          gitInspector: inspector(root),
        }),
      ).toThrow(/inside the repository/);
    } finally {
      cleanup(root);
      cleanup(outside);
    }
  });

  it("refuses a runtime root without a repository-owned ignore rule", () => {
    const root = makeRepo(false);
    try {
      const runtime = resolveBookOpsRoot({ repositoryRoot: root });
      expect(() =>
        assertPrivateRuntimeBoundary({ repositoryRoot: root, runtimeRoot: runtime, gitInspector: inspector(root) }),
      ).toThrow(/not ignored/);
    } finally {
      cleanup(root);
    }
  });

  it("refuses a global-exclude-only ignore match", () => {
    const root = makeRepo(true);
    try {
      const runtime = resolveBookOpsRoot({ repositoryRoot: root });
      expect(() =>
        assertPrivateRuntimeBoundary({
          repositoryRoot: root,
          runtimeRoot: runtime,
          gitInspector: inspector(root, { ignoreSource: () => "/Users/global/.gitignore:3:bookops" }),
        }),
      ).toThrow(/repository-owned/);
    } finally {
      cleanup(root);
    }
  });

  it("refuses tracked and staged runtime roots", () => {
    const root = makeRepo(true);
    try {
      const runtime = resolveBookOpsRoot({ repositoryRoot: root });
      expect(() =>
        assertPrivateRuntimeBoundary({
          repositoryRoot: root,
          runtimeRoot: runtime,
          gitInspector: inspector(root, { isTracked: () => true }),
        }),
      ).toThrow(/tracked/);
      expect(() =>
        assertPrivateRuntimeBoundary({
          repositoryRoot: root,
          runtimeRoot: runtime,
          gitInspector: inspector(root, { isStaged: () => true }),
        }),
      ).toThrow(/staged/);
    } finally {
      cleanup(root);
    }
  });

  it("refuses symlinked runtime paths, over-permissive modes, and file roots", () => {
    const root = makeRepo(true);
    try {
      const runtime = resolveBookOpsRoot({ repositoryRoot: root });
      mkdirSync(join(root, ".infinity-notes"), { recursive: true });
      symlinkSync(runtime, join(root, ".infinity-notes", "bookops"));
      expect(() =>
        assertPrivateRuntimeBoundary({ repositoryRoot: root, runtimeRoot: runtime, gitInspector: inspector(root) }),
      ).toThrow(/symlink/);
      rmSync(join(root, ".infinity-notes", "bookops"));

      const permissive = runtime;
      mkdirSync(permissive, { recursive: true, mode: 0o700 });
      chmodSync(permissive, 0o755);
      expect(() =>
        assertPrivateRuntimeBoundary({ repositoryRoot: root, runtimeRoot: runtime, gitInspector: inspector(root) }),
      ).toThrow(/owner-only/);

      rmSync(permissive, { recursive: true, force: true });
      writeFileSync(runtime, "not a directory\n");
      expect(() =>
        assertPrivateRuntimeBoundary({ repositoryRoot: root, runtimeRoot: runtime, gitInspector: inspector(root) }),
      ).toThrow(/directory/);
    } finally {
      cleanup(root);
    }
  });
});

describe("safe runtime ids and children", () => {
  it("rejects unsafe ids", () => {
    expect(() => assertSafeId("../escape", "id")).toThrow(/unsafe/);
    expect(() => assertSafeId("", "id")).toThrow();
    expect(() => assertSafeId("a/b", "id")).toThrow(/unsafe/);
    expect(assertSafeId("book-my-book.v2", "id")).toBe("book-my-book.v2");
  });

  it("rejects runtime children that escape the root", () => {
    const root = "/repo/.infinity-notes/bookops";
    expect(runtimeChild(root, "registry", "books", "id.json")).toBe(
      "/repo/.infinity-notes/bookops/registry/books/id.json",
    );
    expect(() => runtimeChild(root, "..", "escape")).toThrow();
  });
});
