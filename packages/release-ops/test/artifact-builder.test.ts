import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildInventoryFromInputs,
  planSha256For,
  type DerivedAsset,
  type DerivedNote,
} from "../src/artifact-builder.ts";
import { buildBookIndex, buildSearchIndex, parseNote } from "@infinity-notes/note-processor";

// The golden fixture exercises the one shared deterministic assembler. Legacy
// filesystem publishers are wrappers and no longer own a second inventory.
function goldenBook(): string {
  const root = mkdtempSync(join(tmpdir(), "release-ops-golden-"));
  const book = join(root, "book");
  mkdirSync(join(book, "notes", "concepts"), {recursive: true});
  mkdirSync(join(book, "assets", "figures"), {recursive: true});
  mkdirSync(join(book, "book-build"), {recursive: true});
  writeFileSync(join(book, "meta.json"), `${JSON.stringify({
    id: "golden-book", title: "Golden Book", authors: ["Author"],
    description: "A golden fixture.", language: "en",
  }, null, 2)}\n`);
  writeFileSync(join(book, "notes", "Welcome.md"), "# Welcome\n\nWelcome to the golden fixture.\n");
  writeFileSync(join(book, "notes", "concepts", "Golden Idea.md"),
    "# Golden Idea\n\nThe idea that makes the fixture round.\n\n[[Welcome]] introduces the frame.\n");
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489" +
    "0000000d4944415478da63fcffff3f0300050201f34d3f1f0000000049454e44ae426082",
    "hex",
  );
  writeFileSync(join(book, "assets", "figures", "diagram.png"), png);
  writeFileSync(join(book, "book-build", "image-manifest.json"), `${JSON.stringify({
    schema_version: 1,
    asset_root: join(book, "assets"),
    files: [{
      path: "figures/diagram.png", publishable: true, sha256: require_sha256(png),
      bytes: png.length, mime: "image/png", width: 1, height: 1,
      provenance: "golden", rights: "golden",
    }],
  }, null, 2)}\n`);
  return book;
}

import { createHash } from "node:crypto";
function require_sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("deterministic artifact assembly", () => {
  it("assembles the complete golden inventory through the sole canonical builder", () => {
    const book = goldenBook();
    try {
      // Derive through the canonical indexers, then assemble through the one
      // shared builder used by planning and Worker target construction.
      const rawNotes: {path: string; content: string}[] = [];
      const walk = (directory: string, prefix: string) => {
        for (const name of nodeFs.readdirSync(directory).sort()) {
          const relative = prefix === "" ? name : `${prefix}/${name}`;
          const full = join(directory, name);
          if (nodeFs.statSync(full).isDirectory()) {
            walk(full, relative);
          } else if (name.endsWith(".md")) {
            rawNotes.push({path: relative.replace(/\.md$/, ""), content: nodeFs.readFileSync(full, "utf8")});
          }
        }
      };
      walk(join(book, "notes"), "");
      const index = buildBookIndex(rawNotes.map((note) => parseNote(note.path, note.content)));
      const searchDocument = buildSearchIndex(Object.values(index.notes));
      const notes: DerivedNote[] = rawNotes.map((note) => ({
        relativePath: `${note.path}.md`,
        content: note.content,
        preview: index.previews,
        searchDocument,
        noteRecord: index.notes[note.path],
        noteRecordPath: note.path,
      }));
      const png = nodeFs.readFileSync(join(book, "assets", "figures", "diagram.png"));
      const assets: DerivedAsset[] = [{
        path: "figures/diagram.png",
        sha256: require_sha256(png),
        mime: "image/png",
        bytes: png,
      }];
      const meta = JSON.parse(nodeFs.readFileSync(join(book, "meta.json"), "utf8"));
      const shared = buildInventoryFromInputs({
        targetPrefix: "books/golden-book", bookId: "golden-book",
        meta, notes, publishableAssets: assets,
      });
      const sharedEntries = shared.entries.map(({key, sha256, bytes}) => ({key, sha256, bytes}));
      expect(sharedEntries.map((entry) => entry.key)).toEqual([
        "books/golden-book/golden-book/notes/Welcome.md",
        "books/golden-book/golden-book/notes/concepts/Golden Idea.md",
        "books/golden-book/golden-book/meta.json",
        "books/golden-book/golden-book/_previews.json",
        "books/golden-book/golden-book/_search_index.json",
        "books/golden-book/golden-book/_notes/Welcome.json",
        "books/golden-book/golden-book/_notes/concepts/Golden Idea.json",
        "books/golden-book/golden-book/assets/figures/diagram.png",
        "books/golden-book/golden-book/_asset-manifest.json",
        "books/golden-book/golden-book/_upload-pending-prune.json",
      ]);
      expect(sharedEntries.every((entry) => /^[a-f0-9]{64}$/.test(entry.sha256) && entry.bytes > 0)).toBe(true);
      expect(planSha256For(shared.entries)).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      rmSync(book, {recursive: true, force: true});
    }
  });

  it("is deterministic across repeated assembly", () => {
    const book = goldenBook();
    try {
      const meta = JSON.parse((await_imports().readFileSync)(join(book, "meta.json"), "utf8"));
      const notes: DerivedNote[] = [{
        relativePath: "Welcome.md",
        content: "# Welcome\n\nBody.\n",
        preview: "Welcome",
        searchDocument: "welcome body",
        noteRecord: {path: "Welcome", heading: "Welcome"},
        noteRecordPath: "Welcome",
      }];
      const first = buildInventoryFromInputs({targetPrefix: "t", bookId: "b", meta, notes, publishableAssets: []});
      const second = buildInventoryFromInputs({targetPrefix: "t", bookId: "b", meta, notes, publishableAssets: []});
      expect(second.inventorySha256).toBe(first.inventorySha256);
    } finally {
      rmSync(book, {recursive: true, force: true});
    }
  });
});

function await_imports() {
  return nodeFs;
}

import * as nodeFs from "node:fs";
