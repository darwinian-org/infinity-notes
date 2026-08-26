import {describe, expect, it} from "vitest";
import {releaseHttpClient} from "../src/http-client.ts";

describe("release HTTP client", () => {
  it("binds protected requests to the Worker token and plan bytes", async () => {
    const calls: Array<{url: string; init?: RequestInit}> = [];
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push({url, init});
      return new Response(JSON.stringify({held: false, lock: null}), {status: 200, headers: {"content-type": "application/json"}});
    };
    const client = releaseHttpClient({workerUrl: "https://worker.test", token: "secret-token", fetcher});
    await client.lockStatus();
    await client.upload("book-a", {plan_sha256: "a".repeat(64)}, [{key: "k", content_base64: "eA=="}]);
    expect(calls[0]?.url).toBe("https://worker.test/api/releases/lock");
    expect(new Headers(calls[0]?.init?.headers).get("x-infinity-notes-release-token")).toBe("secret-token");
    expect(calls[1]?.url).toBe("https://worker.test/api/releases/upload/book-a");
    expect(String(calls[1]?.init?.body)).toContain("plan_sha256");
    expect(JSON.stringify(calls)).not.toContain("?token=");
  });

  it("fails with status and redacted response detail", async () => {
    const client = releaseHttpClient({workerUrl: "https://worker.test", token: "secret-token",
      fetcher: async () => new Response("upstream exploded", {status: 409})});
    await expect(client.lockStatus()).rejects.toThrow(/409.*upstream exploded/i);
    await expect(client.lockStatus()).rejects.not.toThrow(/secret-token/);
  });
});
