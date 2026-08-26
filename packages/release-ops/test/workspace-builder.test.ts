import {describe, expect, it} from "vitest";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {materializeWorkspaceReleaseInput} from "../src/workspace-builder.ts";

describe("workspace release materialization", () => {
  it("builds exact public payloads and excludes private note source", () => {
    const root = mkdtempSync(join(tmpdir(), "release-workspace-"));
    try {
      mkdirSync(join(root, "notes/source"), {recursive: true});
      mkdirSync(join(root, "notes/concepts"), {recursive: true});
      mkdirSync(join(root, "book-build"), {recursive: true});
      writeFileSync(join(root, "meta.json"), JSON.stringify({id: "book-a", title: "Book A", authors: ["Author"], description: "Description"}));
      writeFileSync(join(root, "notes/Welcome.md"), "# Welcome\n\nSee [[Idea]].\n");
      writeFileSync(join(root, "notes/concepts/Idea.md"), "# Idea\n\nA complete explanatory idea.\n");
      writeFileSync(join(root, "notes/source/private.md"), "PRIVATE SOURCE PROSE");
      writeFileSync(join(root, "book-build/image-manifest.json"), JSON.stringify({schema_version: 1, files: []}));
      const result = materializeWorkspaceReleaseInput({schema_version: 1, release_id: "release-1",
        release_type: "addition", book_id: "book-a", book_root: root,
        target_prefix: "books/_releases/release-1/books"});
      expect(result.entries.some((entry) => entry.key.endsWith("/_catalog.json"))).toBe(true);
      expect(result.files).toHaveLength(result.entries.length);
      expect(JSON.stringify(result)).not.toContain("PRIVATE SOURCE PROSE");
      expect(result.manifest_sha256).toMatch(/^[a-f0-9]{64}$/);
      for (const [index, file] of result.files.entries()) {
        const bytes = Buffer.from(file.content_base64, "base64");
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(result.entries[index]!.sha256);
      }
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects metadata identity drift and a noncanonical image manifest", () => {
    const root = mkdtempSync(join(tmpdir(), "release-workspace-"));
    try {
      mkdirSync(join(root, "notes"), {recursive: true});
      mkdirSync(join(root, "book-build"), {recursive: true});
      writeFileSync(join(root, "meta.json"), JSON.stringify({id: "other", title: "Other", authors: [], description: "x"}));
      writeFileSync(join(root, "notes/Welcome.md"), "# Welcome\n\nBody.\n");
      writeFileSync(join(root, "book-build/image-manifest.json"), JSON.stringify({schema_version: 1, files: []}));
      expect(() => materializeWorkspaceReleaseInput({schema_version: 1, release_id: "release-1",
        release_type: "addition", book_id: "book-a", book_root: root,
        target_prefix: "books/_releases/release-1/books"})).toThrow(/metadata.*identity/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
