// ABOUTME: Tests for the runner's live-verification seam over the shared live matrix (I352 T10).
// ABOUTME: The seam yields only digests plus the probed book id, and surfaces a failed matrix as an error.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyLiveRelease } from "../src/live.ts";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const CHAT = 'data: {"type":"finish"}\n\n';
const fetchFor = (catalogIds: string[]) => async (url: string) => {
  const path = new URL(url).pathname;
  if (path.includes("/chat")) return new Response(CHAT, {status: 200, headers: {"x-vercel-ai-ui-message-stream": "v1"}});
  const value = path === "/api/books" ? {books: catalogIds.map((id) => ({id}))}
    : path.includes("/previews") ? [{path: "Welcome", title: "Welcome"}]
      : {id: "book-x", content: "Welcome"};
  return new Response(JSON.stringify(value), {status: 200, headers: {"content-type": "application/json"}});
};

describe("verifyLiveRelease", () => {
  it("returns the matrix digest, the probed book id, and the chat response digest", async () => {
    const result = await verifyLiveRelease({baseUrl: "https://worker.test", slug: "book-x", releaseId: "r-1", fetchImpl: fetchFor(["book-x"])});
    expect(result.chatProbeBookId).toBe("book-x");
    expect(result.chatResponseSha256).toBe(sha256(CHAT));
    expect(result.liveMatrixSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(Object.keys(result).sort()).toEqual(["chatProbeBookId", "chatResponseSha256", "liveMatrixSha256"]);
  });
  it("fails when the live catalog does not serve the release's book", async () => {
    await expect(verifyLiveRelease({baseUrl: "https://worker.test", slug: "book-x", releaseId: "r-1", fetchImpl: fetchFor(["other"])})).rejects.toThrow(/catalog/);
  });
});
