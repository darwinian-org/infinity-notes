// ABOUTME: Tests for the release-runner CLI: argument parsing, verb gating, and the built bundle (I352 T7).
// ABOUTME: The bundle is executed for real so the externalized scripts imports are proven to resolve from dist/.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assertVerbEnabled, parseArgs } from "../src/cli.ts";

const PACKAGE_DIR = fileURLToPath(new URL("..", import.meta.url));
const RUN_ARGS = ["run", "--dossier", "d.json", "--release", "r-1", "--worker", "https://w.test", "--token-file", "/t",
  "--walgit", "https://g.test", "--walgit-token-file", "/g", "--frontend-commit", "a".repeat(40), "--deployment-url", "https://p.test"];

describe("parseArgs", () => {
  it("parses each verb with its required flags and applies the defaults", () => {
    expect(parseArgs(["abort", "--release", "r-1", "--worker", "https://w.test", "--token-file", "/t"]))
      .toMatchObject({verb: "abort", release: "r-1", worker: "https://w.test", tokenFile: "/t", releasesRoot: "infinity-notes/releases", pointerKey: "infinity-notes/active-release.json"});
    expect(parseArgs(["reconstruct", "--release", "r-1", "--worker", "https://w.test/", "--token-file", "/t"])).toMatchObject({verb: "reconstruct", worker: "https://w.test"});
    expect(parseArgs(RUN_ARGS)).toMatchObject({verb: "run", dossier: "d.json", walgit: "https://g.test", walgitTokenFile: "/g", deploymentUrl: "https://p.test", bookopsRoot: ".infinity-notes/bookops"});
    expect(parseArgs(["resume", ...RUN_ARGS.slice(1)]).verb).toBe("resume");
  });

  it("refuses unknown verbs, unknown flags, missing required flags, and a malformed commit", () => {
    expect(() => parseArgs([])).toThrow(/verb/);
    expect(() => parseArgs(["dance"])).toThrow(/verb/);
    expect(() => parseArgs(["abort", "--release", "r-1", "--worker", "https://w.test"])).toThrow(/--token-file/);
    expect(() => parseArgs(["abort", "--release", "r-1", "--worker", "https://w.test", "--token-file", "/t", "--bogus", "1"])).toThrow(/--bogus/);
    expect(() => parseArgs(RUN_ARGS.map((arg) => (arg === "a".repeat(40) ? "abc" : arg)))).toThrow(/--frontend-commit/);
    expect(() => parseArgs(["run", "--dossier", "d.json", "--release", "bad_id", "--worker", "https://w.test", "--token-file", "/t"])).toThrow(/--release/);
  });
});

describe("verb gating", () => {
  it("refuses run and resume until Pages (T9) and live (T10) verification are wired; the other verbs are enabled", () => {
    expect(() => assertVerbEnabled("run")).toThrow(/T9.*T10|T10.*T9/);
    expect(() => assertVerbEnabled("resume")).toThrow(/T9.*T10|T10.*T9/);
    for (const verb of ["abort", "rollback", "reconstruct"] as const) expect(() => assertVerbEnabled(verb)).not.toThrow();
  });
});

describe("dist/cli.js", () => {
  const run = (args: string[]) => {
    try {
      return {status: 0, stderr: "", stdout: execFileSync("node", ["dist/cli.js", ...args], {cwd: PACKAGE_DIR, stdio: "pipe"}).toString()};
    } catch (error) {
      const failed = error as {status: number; stderr: Buffer; stdout: Buffer};
      return {status: failed.status, stderr: failed.stderr.toString(), stdout: failed.stdout.toString()};
    }
  };
  it("loads its externalized scripts imports and prints usage with exit 2 when given no verb", () => {
    const result = run([]);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/usage: release-runner/i);
  });
  it("refuses run before touching any remote", () => {
    const result = run(RUN_ARGS);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/T9/);
  });
});
