import {describe, expect, it} from "vitest";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import {runProductionVerification} from "../src/production-verify.ts";

describe("production verification", () => {
  it("blocks on live catalog drift before issuing a chat probe", async () => {
    const calls: string[] = [];
    const sha = "a".repeat(40);
    const repoRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
    const localCatalog = JSON.parse(readFileSync(resolve(repoRoot, "packages/frontend/src/data/curation/published-catalog.json"), "utf8")) as {catalog_ids: string[]};
    const fetcher = async (url: string) => {
      calls.push(url);
      if (url.endsWith("/api/books")) return new Response(JSON.stringify({books: [
        ...localCatalog.catalog_ids.map((id) => ({id})), {id: "total-freedom"},
      ]}), {status: 200});
      if (url.endsWith("/api/health")) return new Response(JSON.stringify({worker_build_sha: sha, worker_build_id: "worker-1"}), {status: 200});
      return new Response(`<meta name="infinity-notes-build-sha" content="${sha}"><meta name="infinity-notes-build-id" content="pages-1">`, {status: 200});
    };
    const result = await runProductionVerification({repo_root: repoRoot,
      worker_url: "https://worker.test", frontend_url: "https://pages.test", reviewed_commit_sha: sha,
      book_id: "why-we-sleep", shelf_label: "Shelf", representative_routes: ["/"],
      required_screenshot_routes: ["/"], asset_paths: [], search_terms: [], chat_prompt: "question",
      screenshot_evidence_path: "missing-is-not-read.json"}, {
      fetcher: fetcher as typeof fetch, runGit: (args) => args[0] === "rev-parse" ? sha : "",
    });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).toContain("total-freedom");
    expect(calls.some((url) => url.endsWith("/chat"))).toBe(false);
  });
});
