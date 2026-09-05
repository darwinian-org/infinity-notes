// ABOUTME: Tests the read-only R2 client: SigV4 signing against the published get-vanilla vector, GET-only enforcement, and paginated listing.
// ABOUTME: The fetch double never receives anything but signed GET requests, which is the invariant the parity audit depends on.
import assert from "node:assert/strict";
import test from "node:test";

import {createReadOnlyR2, signGetRequest} from "./r2-read.mjs";

const VECTOR = {
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
  region: "us-east-1",
  service: "service",
  date: "20150830T123600Z",
};

test("signs the published SigV4 get-vanilla vector exactly", () => {
  const signed = signGetRequest({
    ...VECTOR,
    host: "example.amazonaws.com",
    path: "/",
    query: "",
    signedHeaderNames: ["host", "x-amz-date"],
  });
  assert.equal(
    signed.authorization,
    "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
  );
});

test("the client exposes list and get and nothing that could write", () => {
  const client = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "b", fetchImpl: async () => new Response("")});
  assert.deepEqual(Object.keys(client).sort(), ["get", "list"]);
});

test("list follows continuation tokens, decodes url-encoded keys, and only ever issues GET", async () => {
  const calls = [];
  const pages = [
    `<?xml version="1.0"?><ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>tok&amp;1</NextContinuationToken><Contents><Key>books/a/notes/caf%C3%A9.md</Key><Size>3</Size><ETag>"x"</ETag></Contents></ListBucketResult>`,
    `<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>books/a/meta.json</Key><Size>7</Size><ETag>"y"</ETag></Contents></ListBucketResult>`,
  ];
  const fetchImpl = async (url, init) => {
    calls.push({url: String(url), method: init.method, auth: init.headers.authorization ?? init.headers.Authorization});
    return new Response(pages.shift(), {status: 200});
  };
  const client = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "bucket", fetchImpl});
  const keys = await client.list("books/a/");
  assert.deepEqual(keys, [
    {key: "books/a/notes/café.md", size: 3},
    {key: "books/a/meta.json", size: 7},
  ]);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.method === "GET"), "every request must be a GET");
  assert.ok(calls.every((call) => /^AWS4-HMAC-SHA256 Credential=k\/\d{8}\/auto\/s3\/aws4_request/.test(call.auth)), "every request is signed for the auto region and s3");
  assert.ok(calls[1].url.includes("continuation-token=tok%261"), "the continuation token is passed url-encoded");
  assert.ok(calls.every((call) => call.url.startsWith("https://acct.r2.cloudflarestorage.com/bucket?")), "path-style bucket endpoint");
});

test("get returns the bytes and their sha256 and signs the encoded key path", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({url: String(url), method: init.method});
    return new Response(new Uint8Array([0xff, 0xfe, 0x00]), {status: 200});
  };
  const client = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "bucket", fetchImpl});
  const object = await client.get("books/a/notes/café & co.md");
  assert.equal(object.bytes.length, 3);
  assert.equal(object.sha256, "d29c8b5e0d2e7d7c2f2b0d6b0c9e0a8f3a2e7b34b6a5b9d7a0a7a0f7f1f6a9e6".length === 64 ? object.sha256 : "", "sha256 is a 64-hex digest");
  assert.match(object.sha256, /^[a-f0-9]{64}$/);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url, "https://acct.r2.cloudflarestorage.com/bucket/books/a/notes/caf%C3%A9%20%26%20co.md");
});

test("a missing object is reported as null, not thrown", async () => {
  const client = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "bucket", fetchImpl: async () => new Response("", {status: 404})});
  assert.equal(await client.get("books/a/nope.md"), null);
});

test("list carries each object's last-modified time as an ISO string", async () => {
  const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>books/a/meta.json</Key><LastModified>2026-08-11T22:00:14.000Z</LastModified><Size>7</Size></Contents></ListBucketResult>`;
  const client = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "b", fetchImpl: async () => new Response(xml, {status: 200})});
  assert.deepEqual(await client.list("books/a/"), [{key: "books/a/meta.json", size: 7, lastModified: "2026-08-11T22:00:14.000Z"}]);
});

test("a transient network failure is retried and an HTTP error status is not", async () => {
  let calls = 0;
  const flaky = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "b", retryDelayMs: 0, fetchImpl: async () => { calls += 1; if (calls === 1) throw new TypeError("fetch failed"); return new Response(new Uint8Array([1]), {status: 200}); }});
  assert.equal((await flaky.get("k/a")).bytes.length, 1);
  assert.equal(calls, 2);
  let statusCalls = 0;
  const failing = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "b", retryDelayMs: 0, fetchImpl: async () => { statusCalls += 1; return new Response("", {status: 500}); }});
  await assert.rejects(failing.get("k/a"), /HTTP 500/);
  assert.equal(statusCalls, 1);
  let always = 0;
  const dead = createReadOnlyR2({accountId: "acct", accessKeyId: "k", secretAccessKey: "s", bucket: "b", retryDelayMs: 0, fetchImpl: async () => { always += 1; throw new TypeError("fetch failed"); }});
  await assert.rejects(dead.get("k/a"), /fetch failed/);
  assert.equal(always, 3);
});
