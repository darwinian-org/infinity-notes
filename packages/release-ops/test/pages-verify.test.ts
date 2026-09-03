// ABOUTME: Tests for Pages verification: the deployed page must carry the build-commit marker the plan binds (I352 T9).
// ABOUTME: Covers marker extraction, equality, absence, and an unreachable deployment.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractBuildCommit, verifyPagesDeployment } from "../src/pages-verify.ts";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const COMMIT = "a".repeat(40);
const page = (commit: string) => `<!doctype html><html><head><meta charset="UTF-8" /><meta name="build-commit" content="${commit}" /><title>x</title></head><body></body></html>`;
const stub = (body: string, status = 200) => async () => new Response(body, {status, headers: {"content-type": "text/html"}});

describe("extractBuildCommit", () => {
  it("reads the marker regardless of attribute order and returns null when absent", () => {
    expect(extractBuildCommit(page(COMMIT))).toBe(COMMIT);
    expect(extractBuildCommit(`<meta content="${COMMIT}" name="build-commit">`)).toBe(COMMIT);
    expect(extractBuildCommit("<html><head></head></html>")).toBeNull();
    expect(extractBuildCommit(`<meta name="build-commit" content="%VITE_BUILD_COMMIT%">`)).toBeNull();
  });
});

describe("verifyPagesDeployment", () => {
  it("accepts a deployment whose marker equals the bound commit and digests the marker", async () => {
    const result = await verifyPagesDeployment({deploymentUrl: "https://pages.test", frontendCommit: COMMIT, fetchImpl: stub(page(COMMIT))});
    expect(result).toEqual({frontendCommitSha256: sha256(COMMIT)});
  });
  it("refuses a mismatched, missing, or unreachable marker", async () => {
    await expect(verifyPagesDeployment({deploymentUrl: "https://pages.test", frontendCommit: COMMIT, fetchImpl: stub(page("b".repeat(40)))})).rejects.toThrow(/pages-marker-mismatch/);
    await expect(verifyPagesDeployment({deploymentUrl: "https://pages.test", frontendCommit: COMMIT, fetchImpl: stub("<html></html>")})).rejects.toThrow(/pages-marker-missing/);
    await expect(verifyPagesDeployment({deploymentUrl: "https://pages.test", frontendCommit: COMMIT, fetchImpl: stub("", 503)})).rejects.toThrow(/pages-unreachable/);
  });
});
