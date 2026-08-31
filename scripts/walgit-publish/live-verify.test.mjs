import assert from "node:assert/strict";
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {verifyLiveEvidenceFile, verifyLiveSurfaces} from "./live-verify.mjs";

test("verifyLiveSurfaces checks catalog, reading, search, and chat", async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push([String(url), init.method ?? "GET"]);
    const path = new URL(url).pathname;
    const value = path === "/api/books" ? {books: [{id: "book-x"}]}
      : path.includes("/previews") ? [{path: "Welcome", title: "Welcome"}]
        : path.includes("/chat") ? {ok: true}
          : {id: "book-x", content: "Welcome"};
    return new Response(JSON.stringify(value), {status: 200, headers: {"content-type": "application/json"}});
  };
  const result = await verifyLiveSurfaces({baseUrl: "https://example.test", fetchImpl, slug: "book-x"});
  assert.equal(result.status, "passed");
  assert.equal(calls.length, 4);
  assert.equal(calls.some(([url, method]) => url.includes("/chat") && method === "POST"), true);
});

test("verifyLiveSurfaces fails on absent catalog identity or any non-OK response", async () => {
  await assert.rejects(
    verifyLiveSurfaces({
      baseUrl: "https://example.test", slug: "book-x",
      fetchImpl: async () => new Response(JSON.stringify({books: []}), {status: 200}),
    }),
    /catalog/i,
  );
});

test("verifyLiveEvidenceFile binds owner browser/mobile evidence to the release identity", () => {
  const root = mkdtempSync(join(tmpdir(), "walgit-live-evidence-"));
  const path = join(root, "evidence.json");
  try {
    writeFileSync(path, JSON.stringify({
      browser: {status: "passed"},
      mobile: {status: "passed"},
      release_id: "release-x",
      schema_version: 1,
    }));
    const result = verifyLiveEvidenceFile({path, releaseId: "release-x"});
    assert.match(result.sha256, /^[a-f0-9]{64}$/u);
    assert.throws(() => verifyLiveEvidenceFile({path, releaseId: "other"}), /identity/i);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
