import {describe, expect, it} from "vitest";
import {collectLiveVerification} from "../src/live-verification.ts";

const response = (body: unknown, status = 200, contentType = "application/json") =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {status, headers: {"content-type": contentType}});

describe("live verification", () => {
  it("records a parameterized endpoint/UI/chat matrix without retaining prose", async () => {
    const fetcher = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/books")) return response({books: [{id: "book-a", title: "Book A"}]});
      if (url.endsWith("/previews")) return response([{path: "Welcome", title: "Welcome"}]);
      if (url.endsWith("/concepts")) return response([{path: "concepts/Idea"}]);
      if (url.includes("/assets/cover.png")) return response("png-bytes", 200, "image/png");
      if (url.endsWith("/chat") && init?.method === "POST") return response({answer: "PRIVATE CHAT PROSE"});
      if (url.endsWith("/books/book-a")) return response("<html>Book A</html>", 200, "text/html");
      return response("<html>How Do We Understand? needle</html>", 200, "text/html");
    };
    const evidence = await collectLiveVerification({
      workerUrl: "https://worker.test", frontendUrl: "https://pages.test", bookId: "book-a",
      shelfLabel: "How Do We Understand?", representativeRoutes: ["/", "/books/book-a"],
      requiredScreenshotRoutes: ["/", "/books/book-a"],
      screenshotSha256s: {"/": "a".repeat(64), "/books/book-a": "b".repeat(64)},
      uiAssertions: {shelfLabelSha256: "d1cbab4090b950f5f5168870996f30a7fb241091f9d0cf2627056891ce01dabd",
        searchTermSha256s: ["09881f6ed93360a2f6ad81f435a8ca51ca4575d0f954f197ff8f7d16c6565562"]},
      assetPaths: ["cover.png"], searchTerms: ["needle"], chatPrompt: "SECRET CHAT PROMPT",
      now: () => "2026-08-23T00:00:00.000Z", fetcher,
    });
    expect(evidence.liveMatrixSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(evidence.chatResponseSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(evidence.observations.every((observation) => observation.status === 200)).toBe(true);
    const serialized = JSON.stringify(evidence);
    expect(serialized).not.toContain("PRIVATE CHAT PROSE");
    expect(serialized).not.toContain("SECRET CHAT PROMPT");
    expect(serialized).not.toContain("needle");
  });

  it("fails closed when required visual evidence is absent", async () => {
    await expect(collectLiveVerification({workerUrl: "https://worker.test", frontendUrl: "https://pages.test",
      bookId: "book-a", shelfLabel: "Shelf", representativeRoutes: ["/"], requiredScreenshotRoutes: ["/"],
      screenshotSha256s: {}, uiAssertions: {shelfLabelSha256: "", searchTermSha256s: []},
      assetPaths: [], searchTerms: [], chatPrompt: "question", fetcher: async () => response("ok")}))
      .rejects.toThrow(/screenshot/i);
  });
});
