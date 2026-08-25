import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {materializePreviewBundle} from "../src/staging/materialize";

const snapshot = {schema_version: 1, kind: "review/public-preview-snapshot", snapshot_id: "a".repeat(64),
  book_id: "book-a", packet_id: "b".repeat(64), gate_id: "rendered",
  created_at: "2026-08-25T00:00:00.000Z", expires_at: "2026-08-28T00:00:00.000Z",
  manifest_sha256: "c".repeat(64), bundle_sha256: "d".repeat(64), files: []} as const;

describe("preview bundle materialization", () => {
  it("copies the exact frontend build and installs one snapshot record", () => {
    const root = mkdtempSync(join(tmpdir(), "review-materialize-"));
    const frontend = join(root, "frontend"), output = join(root, "output");
    mkdirSync(join(frontend, "assets"), {recursive: true});
    writeFileSync(join(frontend, "index.html"), "<!doctype html>\n");
    writeFileSync(join(frontend, "assets", "app.js"), "export {};\n");
    try {
      const result = materializePreviewBundle({snapshot, frontendDist: frontend, outputRoot: output});
      expect(result.file_count).toBe(3);
      expect(readFileSync(join(output, "index.html"), "utf8")).toBe("<!doctype html>\n");
      expect(JSON.parse(readFileSync(join(output, "__review", "snapshot.json"), "utf8"))).toEqual(snapshot);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects a symlink in the frontend build and leaves no output", () => {
    const root = mkdtempSync(join(tmpdir(), "review-materialize-"));
    const frontend = join(root, "frontend"), output = join(root, "output");
    mkdirSync(frontend); writeFileSync(join(root, "outside"), "secret\n");
    symlinkSync(join(root, "outside"), join(frontend, "alias"));
    try {
      expect(() => materializePreviewBundle({snapshot, frontendDist: frontend, outputRoot: output})).toThrow(/symlink/i);
      expect(existsSync(output)).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
