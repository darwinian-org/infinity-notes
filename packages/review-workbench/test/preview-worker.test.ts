import {beforeEach, describe, expect, it, vi} from "vitest";
import {handlePreviewRequest} from "../src/staging/preview-worker";

const env = {PREVIEW_EXPIRES_AT: "2026-08-28T00:00:00.000Z", SNAPSHOT_ID: "a".repeat(64),
  ASSETS: {fetch: vi.fn(async () => new Response("reader", {status: 200}))}};

describe("preview worker", () => {
  beforeEach(() => vi.clearAllMocks());
  it("serves public assets before expiry and returns immutable status", async () => {
    expect(await (await handlePreviewRequest(new Request("https://preview.example/books/book-a"), env,
      () => new Date("2026-08-27T00:00:00.000Z"))).text()).toBe("reader");
    const status = await handlePreviewRequest(new Request("https://preview.example/__review/status"), env,
      () => new Date("2026-08-27T00:00:00.000Z"));
    expect(await status.json()).toMatchObject({status: "active", snapshot_id: "a".repeat(64)});
  });

  it("returns 410 for every route at or after expiry", async () => {
    const response = await handlePreviewRequest(new Request("https://preview.example/books/book-a"), env,
      () => new Date("2026-08-28T00:00:00.000Z"));
    expect(response.status).toBe(410);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("serves the production-shaped reader API from the immutable snapshot", async () => {
    const encoded = (value: string) => Buffer.from(value).toString("base64");
    const snapshot = {book_id: "book-a", files: [
      {path: "prefix/books/_catalog.json", content_base64: encoded('{"books":[{"id":"book-a"}]}')},
      {path: "prefix/books/book-a/_previews.json", content_base64: encoded('[{"path":"Welcome","title":"Welcome","type":"thread"},{"path":"concepts/Class","title":"Class","type":"concept"}]')},
      {path: "prefix/books/book-a/_notes/Welcome.json", content_base64: encoded('{"path":"Welcome","title":"Welcome"}')},
      {path: "prefix/books/book-a/assets/figure.png", content_base64: Buffer.from([1, 2, 3]).toString("base64")},
      {path: "prefix/books/book-a/_asset-manifest.json", content_base64: encoded('{"files":[{"path":"figure.png","mime":"image/png"}]}')},
    ]};
    const apiEnv = {...env, ASSETS: {fetch: vi.fn(async (request: Request) =>
      new URL(request.url).pathname === "/__review/snapshot.json"
        ? Response.json(snapshot) : new Response("reader"))}};
    const now = () => new Date("2026-08-27T00:00:00.000Z");
    expect(await (await handlePreviewRequest(new Request("https://preview.example/api/books?catalog=2"), apiEnv, now)).json())
      .toEqual({books: [{id: "book-a"}]});
    expect(await (await handlePreviewRequest(new Request("https://preview.example/api/books/book-a/concepts"), apiEnv, now)).json())
      .toEqual([{path: "concepts/Class", title: "Class", type: "concept"}]);
    expect(await (await handlePreviewRequest(new Request("https://preview.example/api/books/book-a/note/Welcome"), apiEnv, now)).json())
      .toEqual({path: "Welcome", title: "Welcome"});
    const asset = await handlePreviewRequest(new Request("https://preview.example/api/books/book-a/assets/figure.png"), apiEnv, now);
    expect(asset.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await asset.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect((await handlePreviewRequest(new Request("https://preview.example/api/books/book-a/chat"), apiEnv, now)).status).toBe(503);
  });
});
