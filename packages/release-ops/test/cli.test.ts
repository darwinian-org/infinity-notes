import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

const root = join(fileURLToPath(new URL("..", import.meta.url)));
const cli = join(root, "dist", "cli.js");

describe("release-ops CLI", () => {
  it("exposes the one supported immutable protocol grammar", () => {
    const result = spawnSync(process.execPath, [cli, "--help"], {encoding: "utf8"});
    expect(result.status).toBe(0);
    for (const command of ["plan", "begin", "apply", "verify-target", "activate", "verify-pages", "verify-live", "close", "rollback", "abort-before-apply", "status", "curation"]) {
      expect(result.stdout).toMatch(new RegExp(`\\b${command}\\b`));
    }
  });

  it("never accepts a release token on the command line", () => {
    const result = spawnSync(process.execPath, [cli, "status", "--worker", "https://worker.test", "--token", "secret"], {encoding: "utf8"});
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/environment|token/i);
    expect(result.stderr).not.toContain("secret");
  });
});
