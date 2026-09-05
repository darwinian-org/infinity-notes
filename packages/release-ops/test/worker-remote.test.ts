// ABOUTME: Unit tests for the Worker-backed ReleaseRemote adapter (I352 T5).
// ABOUTME: Covers record-key parsing, byte-fidelity verification, token-file hygiene, and route mapping with a stub fetch.
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WorkerRemote, parseRecordKey } from "../src/worker-remote.ts";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const tokenFile = (mode: number) => {
  const dir = mkdtempSync(join(tmpdir(), "worker-remote-"));
  const path = join(dir, "token");
  writeFileSync(path, "secret-token\n");
  chmodSync(path, mode);
  return path;
};
type Call = {url: string; init: RequestInit};
const stub = (handler: (call: Call) => Response) => {
  const calls: Call[] = [];
  const fetchImpl = async (url: string, init: RequestInit = {}) => { calls.push({url, init}); return handler({url, init}); };
  return {calls, fetchImpl};
};
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json", ...headers}});

describe("record keys", () => {
  it("parses a release-record key into its release id and kind, and rejects anything else", () => {
    expect(parseRecordKey("infinity-notes/releases", "infinity-notes/releases/_private/releases/r-1/release/plan.json"))
      .toEqual({releaseId: "r-1", kind: "release/plan"});
    expect(parseRecordKey("infinity-notes/releases", "infinity-notes/releases/_private/releases/../x/release/plan.json")).toBeNull();
    expect(parseRecordKey("infinity-notes/releases", "elsewhere/_private/releases/r-1/release/plan.json")).toBeNull();
  });
});

describe("WorkerRemote", () => {
  const root = "infinity-notes/releases";
  const make = (fetchImpl: (url: string, init?: RequestInit) => Promise<Response>, mode = 0o600) =>
    new WorkerRemote({baseUrl: "https://worker.test", releasesRoot: root, pointerKey: "infinity-notes/active-release.json", tokenFile: tokenFile(mode), fetchImpl});

  it("names the token file when it is missing instead of leaking a raw filesystem error", () => {
    expect(() => new WorkerRemote({baseUrl: "https://worker.test", releasesRoot: root, pointerKey: "k", tokenFile: "/definitely/missing/token", fetchImpl: async () => json({})}))
      .toThrow(/release token file.*\/definitely\/missing\/token/);
  });

  it("refuses a token file that other users can read", () => {
    expect(() => make(async () => json({}), 0o644)).toThrow(/mode/);
  });

  it("posts a record and proves byte fidelity by checking the returned digest", async () => {
    const body = `${JSON.stringify({schema_version: 1, kind: "release/plan", release_id: "r-1"}, null, 2)}\n`;
    const ok = stub(() => json({created: true, record_sha256: sha256(body)}));
    const remote = make(ok.fetchImpl);
    expect(await remote.putIfAbsent(`${root}/_private/releases/r-1/release/plan.json`, body)).toBe(true);
    expect(ok.calls[0]!.url).toBe("https://worker.test/api/releases/record");
    expect((ok.calls[0]!.init.headers as Record<string, string>)["x-infinity-notes-release-token"]).toBe("secret-token");
    expect(JSON.parse(String(ok.calls[0]!.init.body))).toEqual({record: JSON.parse(body)});

    const lying = stub(() => json({created: true, record_sha256: "f".repeat(64)}));
    await expect(make(lying.fetchImpl).putIfAbsent(`${root}/_private/releases/r-1/release/plan.json`, body)).rejects.toThrow(/digest/);
  });

  it("treats a 409 as 'exists' only when the record is really there; otherwise it surfaces the refusal", async () => {
    const body = `${JSON.stringify({kind: "release/plan", release_id: "r-1"}, null, 2)}\n`;
    const key = `${root}/_private/releases/r-1/release/plan.json`;
    const existing = stub(({init}) => init.method === "POST"
      ? json({error: {message: "conflict"}}, 409)
      : new Response(body, {status: 200, headers: {"x-record-sha256": sha256(body)}}));
    expect(await make(existing.fetchImpl).putIfAbsent(key, body)).toBe(false);
    const refused = stub(({init}) => init.method === "POST" ? json({error: {message: "lock not held"}}, 409) : json({error: {message: "not found"}}, 404));
    await expect(make(refused.fetchImpl).putIfAbsent(key, body)).rejects.toThrow(/refused.*409.*lock not held/);
  });

  it("sends pre-chain records with the backfill flag", async () => {
    const body = `${JSON.stringify({kind: "release/pre-chain", release_id: "old-1"}, null, 2)}\n`;
    const s = stub(() => json({created: true, record_sha256: sha256(body)}));
    await make(s.fetchImpl).putIfAbsent(`${root}/_private/releases/old-1/release/pre-chain.json`, body);
    expect(s.calls[0]!.url).toBe("https://worker.test/api/releases/record?backfill=1");
  });

  it("reads records verbatim and verifies the digest header; 404 is null", async () => {
    const stored = `${JSON.stringify({kind: "release/plan"}, null, 2)}\n`;
    const s = stub(({url}) => url.endsWith("/r-1/release/plan")
      ? new Response(stored, {status: 200, headers: {"x-record-sha256": sha256(stored)}})
      : json({error: {message: "not found"}}, 404));
    const remote = make(s.fetchImpl);
    expect(await remote.get(`${root}/_private/releases/r-1/release/plan.json`)).toBe(stored);
    expect(await remote.get(`${root}/_private/releases/r-2/release/plan.json`)).toBeNull();
    const tampered = stub(() => new Response(stored, {status: 200, headers: {"x-record-sha256": "f".repeat(64)}}));
    await expect(make(tampered.fetchImpl).get(`${root}/_private/releases/r-1/release/plan.json`)).rejects.toThrow(/digest/);
  });

  it("maps the pointer key to the active route with its etag, and the lock key to the lock route", async () => {
    const pointer = {schema_version: 1, base_prefix: "books", layers: []};
    const s = stub(({url}) => url.endsWith("/api/releases/active")
      ? json(pointer, 200, {"x-infinity-notes-release-pointer-etag": "etag-7"})
      : json({held: true, lock: {release_id: "r-1", plan_sha256: "a".repeat(64), state: "held"}}));
    const remote = make(s.fetchImpl);
    expect(await remote.getWithEtag("infinity-notes/active-release.json")).toEqual({body: JSON.stringify(pointer), etag: "etag-7"});
    expect(JSON.parse((await remote.get(`${root}/_private/active-release.lock.json`))!)).toMatchObject({state: "held", release_id: "r-1"});
  });

  it("lists keys through the inventory route without a trailing slash", async () => {
    const s = stub(() => json({prefix: "infinity-notes/releases/r-1/books", entries: [{key: "k/a", bytes: 1, sha256: "a".repeat(64)}]}));
    expect(await make(s.fetchImpl).listKeys("infinity-notes/releases/r-1/books/")).toEqual(["k/a"]);
    expect(s.calls[0]!.url).toBe("https://worker.test/api/releases/inventory?prefix=infinity-notes%2Freleases%2Fr-1%2Fbooks");
  });

  it("reads the active catalog ids from the public books route", async () => {
    const s = stub(() => json({books: [{id: "power-law", title: "Power Law"}, {id: "book-a"}]}));
    expect(await make(s.fetchImpl).activeCatalogIds()).toEqual(["power-law", "book-a"]);
    expect(s.calls[0]!.url).toBe("https://worker.test/api/books");
  });

  it("maps lock, activate, restore, and upload to their routes", async () => {
    const s = stub(({url}) => url.includes("/lock/acquire") || url.includes("/lock/release")
      ? json({success: true})
      : url.includes("/rollback") ? json({restored: true, etag: "etag-r"})
      : url.includes("/activate") ? json({success: true, layers: 1})
      : url.includes("/active") ? json({}, 200, {"x-infinity-notes-release-pointer-etag": "etag-a"})
      : json({success: true, uploaded: 1, remaining: 0}));
    const remote = make(s.fetchImpl);
    const lock = {release_id: "r-1", plan_sha256: "a".repeat(64)};
    expect(await remote.acquireLock(lock)).toBe(true);
    expect(await remote.releaseLock(lock, {disposition: "live-verified", plan_sha256: "a".repeat(64)})).toBe(true);
    expect((await remote.activate({schema_version: 1}, lock)).etag).toBe("etag-a");
    expect((await remote.restorePointer(JSON.stringify({schema_version: 1}), lock)).etag).toBe("etag-r");
    const up = await remote.upload({upload_plan: {bookIds: ["book-a"]}, plan_sha256: "a".repeat(64)}, [{key: "k/a", bytes: new TextEncoder().encode("x")}]);
    expect(up).toEqual({uploaded: 1, remaining: 0});
    const uploadCall = s.calls.find((c) => c.url.includes("/upload/"))!;
    expect(uploadCall.url).toBe("https://worker.test/api/releases/upload/book-a");
    const sent = JSON.parse(String(uploadCall.init.body)) as {plan: {status: string; planSha256: string}; files: Array<{key: string; content_base64: string}>};
    expect(sent.plan).toMatchObject({status: "planned", planSha256: "a".repeat(64), bookIds: ["book-a"]});
    expect(sent.files).toEqual([{key: "k/a", content_base64: "eA=="}]);
  });
});

describe("WorkerRemote network retries", () => {
  const root = "infinity-notes/releases";
  const make = (fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) =>
    new WorkerRemote({baseUrl: "https://worker.test", releasesRoot: root, pointerKey: "infinity-notes/active-release.json", tokenFile: tokenFile(0o600), fetchImpl, retryDelayMs: 0});

  it("retries a thrown network error and succeeds on the next attempt", async () => {
    let calls = 0;
    const remote = make(async () => { calls += 1; if (calls === 1) throw new TypeError("fetch failed"); return json({lock: null}); });
    expect(await remote.get(`${root}/_private/active-release.lock.json`)).toBeNull();
    expect(calls).toBe(2);
  });

  it("never retries an HTTP status", async () => {
    let calls = 0;
    const remote = make(async () => { calls += 1; return json({error: {message: "boom"}}, 500); });
    await expect(remote.get(`${root}/_private/active-release.lock.json`)).rejects.toThrow(/500/);
    expect(calls).toBe(1);
  });

  it("gives up after five thrown network errors and surfaces the last one", async () => {
    let calls = 0;
    const remote = make(async () => { calls += 1; throw new TypeError("fetch failed"); });
    await expect(remote.get(`${root}/_private/active-release.lock.json`)).rejects.toThrow(/fetch failed/);
    expect(calls).toBe(5);
  });

  it("rides out an outage that spans several attempts", async () => {
    let calls = 0;
    const remote = make(async () => { calls += 1; if (calls < 4) throw new TypeError("fetch failed"); return json({lock: null}); });
    expect(await remote.get(`${root}/_private/active-release.lock.json`)).toBeNull();
    expect(calls).toBe(4);
  });
});
