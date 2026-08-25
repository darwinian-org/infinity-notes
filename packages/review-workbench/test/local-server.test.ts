import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {assertLoopbackHost, createEvidenceHandler} from "../src/server/api";
import {startEvidenceServer} from "../src/server/index";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "review-workbench-server-"));
  mkdirSync(join(root, "book-build"));
  writeFileSync(join(root, "book-build", "source-unit-map.json"), "{\"units\":[]}\n");
  return root;
}

describe("local evidence server", () => {
  it("serves only a declared artifact with no-store and a restrictive CSP", async () => {
    const root = fixture();
    try {
      const handler = createEvidenceHandler({bookRoot: root,
        session: {presentation_id: "book-a", gate_id: "mapped"},
        artifactPaths: ["book-build/source-unit-map.json"], sourceUnitRoutes: {}});
      const response = await handler(new Request(
        "http://127.0.0.1/api/artifact?path=book-build%2Fsource-unit-map.json",
      ));
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("{\"units\":[]}\n");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it.each([
    ["write method", new Request("http://127.0.0.1/api/session", {method: "POST"}), 405],
    ["undeclared file", new Request("http://127.0.0.1/api/artifact?path=.env"), 404],
    ["traversal", new Request("http://127.0.0.1/api/artifact?path=..%2Fsecret"), 400],
  ])("rejects %s", async (_label, request, expected) => {
    const root = fixture();
    try {
      const handler = createEvidenceHandler({bookRoot: root, session: {},
        artifactPaths: ["book-build/source-unit-map.json"], sourceUnitRoutes: {}});
      expect((await handler(request)).status).toBe(expected);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects symlinked declared evidence", async () => {
    const root = fixture();
    try {
      writeFileSync(join(root, "outside.json"), "secret\n");
      symlinkSync(join(root, "outside.json"), join(root, "book-build", "alias.json"));
      const handler = createEvidenceHandler({bookRoot: root, session: {},
        artifactPaths: ["book-build/alias.json"], sourceUnitRoutes: {}});
      expect((await handler(new Request("http://127.0.0.1/api/artifact?path=book-build%2Falias.json"))).status)
        .toBe(403);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("accepts only the exact loopback host", () => {
    expect(() => assertLoopbackHost("127.0.0.1")).not.toThrow();
    expect(() => assertLoopbackHost("localhost")).toThrow(/127\.0\.0\.1/);
    expect(() => assertLoopbackHost("0.0.0.0")).toThrow(/127\.0\.0\.1/);
  });

  it("starts a real strict-loopback server and closes cleanly", async () => {
    const root = fixture();
    const server = await startEvidenceServer({bookRoot: root, session: {gate_id: "mapped"},
      artifactPaths: ["book-build/source-unit-map.json"], sourceUnitRoutes: {}, host: "127.0.0.1", port: 0});
    try {
      const response = await fetch(`${server.url}/api/session`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({gate_id: "mapped"});
    } finally {
      await server.close();
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("serves the built SPA without exposing a directory listing", async () => {
    const root = fixture();
    const staticRoot = mkdtempSync(join(tmpdir(), "review-workbench-static-"));
    writeFileSync(join(staticRoot, "index.html"), "<!doctype html><title>Review</title>\n");
    mkdirSync(join(staticRoot, "assets"));
    writeFileSync(join(staticRoot, "assets", "private-name.js"), "export {};\n");
    const server = await startEvidenceServer({bookRoot: root, session: {}, artifactPaths: [], sourceUnitRoutes: {},
      staticRoot, host: "127.0.0.1", port: 0});
    try {
      expect(await (await fetch(server.url)).text()).toContain("<title>Review</title>");
      const directory = await fetch(`${server.url}/assets/`);
      const directoryBody = await directory.text();
      expect(directory.status).toBe(400);
      expect(directoryBody).not.toContain("private-name.js");
    } finally {
      await server.close();
      rmSync(root, {recursive: true, force: true});
      rmSync(staticRoot, {recursive: true, force: true});
    }
  });
});
