import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it, vi} from "vitest";
import {closeLocalReview, launchLocalReview, localReviewStatus, reviewPortFor} from "../src/reviews/workbench-client.ts";

describe("local review process client", () => {
  it("derives a stable nonprivileged port from the session identity", () => {
    expect(reviewPortFor("a".repeat(64))).toBe(reviewPortFor("a".repeat(64)));
    expect(reviewPortFor("a".repeat(64))).toBeGreaterThanOrEqual(44000);
    expect(reviewPortFor("a".repeat(64))).toBeLessThan(45000);
  });

  it("launches the exact bundled server and observes its status file", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-workbench-client-"));
    const bindingPath = join(runtimeRoot, "binding.json");
    writeFileSync(bindingPath, "{}\n");
    mkdirSync(join(runtimeRoot, "packages", "review-workbench", "dist-server"), {recursive: true});
    mkdirSync(join(runtimeRoot, "packages", "review-workbench", "dist"), {recursive: true});
    writeFileSync(join(runtimeRoot, "packages", "review-workbench", "dist-server", "server-cli.js"), "\n");
    try {
      const spawn = vi.fn((args: string[], statusPath: string) => {
        mkdirSync(join(runtimeRoot, "review-processes"), {recursive: true});
        writeFileSync(statusPath, JSON.stringify({status: "active", pid: 12345, url: "http://127.0.0.1:44444",
          session_id: "a".repeat(64), packet_id: "b".repeat(64)}));
        expect(args.join(" ")).not.toMatch(/token|authorization/i);
        return 12345;
      });
      const result = await launchLocalReview({repositoryRoot: runtimeRoot, runtimeRoot, presentationId: "book-a",
        sessionId: "a".repeat(64), packetId: "b".repeat(64), bindingPath, spawn, timeoutMs: 100});
      expect(result.url).toBe("http://127.0.0.1:44444");
      expect(localReviewStatus(runtimeRoot, "book-a")).toMatchObject({status: "active", pid: 12345});
      expect(spawn).toHaveBeenCalledOnce();
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("closes an exact active local process idempotently", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-workbench-client-"));
    mkdirSync(join(runtimeRoot, "review-processes"));
    const statusPath = join(runtimeRoot, "review-processes", "book-a.json");
    writeFileSync(statusPath, JSON.stringify({status: "active", pid: 12345, url: "http://127.0.0.1:44444",
      server_cli: "/repo/server-cli.js", binding_path: "/runtime/binding.json"}));
    const kill = vi.fn();
    const inspect = vi.fn(() => ({command: "node /repo/server-cli.js --binding /runtime/binding.json"}));
    try {
      expect(closeLocalReview(runtimeRoot, "book-a", kill, inspect)).toMatchObject({status: "closed", already_absent: false});
      expect(kill).toHaveBeenCalledWith(12345, "SIGTERM");
      expect(JSON.parse(readFileSync(statusPath, "utf8"))).toMatchObject({status: "closed"});
      expect(closeLocalReview(runtimeRoot, "book-a", kill, inspect)).toMatchObject({status: "closed", already_absent: true});
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("refuses to signal a reused pid whose command does not match the exact server and binding", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-workbench-client-"));
    mkdirSync(join(runtimeRoot, "review-processes"));
    writeFileSync(join(runtimeRoot, "review-processes", "book-a.json"), JSON.stringify({status: "active", pid: 12345,
      url: "http://127.0.0.1:44444", server_cli: "/repo/server-cli.js", binding_path: "/runtime/binding.json"}));
    const kill = vi.fn();
    try {
      expect(() => closeLocalReview(runtimeRoot, "book-a", kill, () => ({command: "unrelated process"}))).toThrow(/identity/i);
      expect(kill).not.toHaveBeenCalled();
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("removes only a terminal status record immediately before a warm relaunch", async () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-workbench-client-"));
    const bindingPath = join(runtimeRoot, "binding.json"); writeFileSync(bindingPath, "{}\n");
    mkdirSync(join(runtimeRoot, "review-processes"));
    const statusPath = join(runtimeRoot, "review-processes", "book-a.json");
    writeFileSync(statusPath, JSON.stringify({status: "closed", pid: 1, url: "http://127.0.0.1:44000"}));
    mkdirSync(join(runtimeRoot, "packages", "review-workbench", "dist-server"), {recursive: true});
    mkdirSync(join(runtimeRoot, "packages", "review-workbench", "dist"), {recursive: true});
    writeFileSync(join(runtimeRoot, "packages", "review-workbench", "dist-server", "server-cli.js"), "\n");
    try {
      await launchLocalReview({repositoryRoot: runtimeRoot, runtimeRoot, presentationId: "book-a",
        sessionId: "a".repeat(64), packetId: "b".repeat(64), bindingPath, timeoutMs: 100,
        spawn: (_args, target) => {
          expect(existsSync(target)).toBe(false);
          writeFileSync(target, JSON.stringify({status: "active", pid: 2, url: "http://127.0.0.1:44001",
            session_id: "a".repeat(64), packet_id: "b".repeat(64)}), {flag: "wx"});
          return 2;
        }});
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });
});
