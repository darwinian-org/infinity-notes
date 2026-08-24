import {describe, expect, it} from "vitest";
import {observeDeploymentIdentity, verifyDeploymentIdentity} from "../src/deployment-identity.ts";

const sha = "a".repeat(40);

describe("deployment identity", () => {
  it("requires a clean reviewed commit to match Worker and Pages", () => {
    expect(verifyDeploymentIdentity({reviewedCommitSha: sha, localCommitSha: sha, worktreeClean: true,
      workerCommitSha: sha, workerBuildId: "worker-123", pagesCommitSha: sha, pagesBuildId: "pages-456"}))
      .toEqual({ok: true, problems: []});
  });

  it("names dirty source and each deployed mismatch", () => {
    const result = verifyDeploymentIdentity({reviewedCommitSha: sha, localCommitSha: "b".repeat(40), worktreeClean: false,
      workerCommitSha: null, workerBuildId: null, pagesCommitSha: "c".repeat(40), pagesBuildId: "pages-456"});
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => problem.rule)).toEqual([
      "dirty-worktree", "local-reviewed-mismatch", "worker-identity-missing", "pages-reviewed-mismatch",
    ]);
  });

  it("observes Worker JSON and Pages build metadata", async () => {
    const observed = await observeDeploymentIdentity({repoRoot: "/repo", reviewedCommitSha: sha,
      workerUrl: "https://worker.test", pagesUrl: "https://pages.test",
      runGit: (args) => args[0] === "rev-parse" ? sha : "",
      fetcher: async (url) => url.includes("worker")
        ? new Response(JSON.stringify({worker_build_sha: sha, worker_build_id: "worker-1"}), {status: 200})
        : new Response(`<meta name="infinity-notes-build-sha" content="${sha}"><meta name="infinity-notes-build-id" content="pages-1">`, {status: 200})});
    expect(observed).toMatchObject({localCommitSha: sha, worktreeClean: true, workerCommitSha: sha,
      workerBuildId: "worker-1", pagesCommitSha: sha, pagesBuildId: "pages-1"});
  });
});
