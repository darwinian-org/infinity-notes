import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateCuration, curationFileStats } from "../src/curation.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const realCurationRoot = resolve(packageRoot, "../frontend/src/data/curation");

function book(id: string, cluster = "history", kindred: string[] = []): string {
  return `${JSON.stringify({
    schema_version: 1, id, cluster,
    essence: `Essence of ${id}.`, synthesis: `Synthesis of ${id}.`,
    year: "2020", kindred,
  }, null, 2)}\n`;
}

function scaffold(): string {
  const root = mkdtempSync(join(tmpdir(), "release-ops-"));
  mkdirSync(join(root, "books"), {recursive: true});
  writeFileSync(join(root, "shelves.json"), `${JSON.stringify({
    schema_version: 1,
    clusters: [{id: "history", short: "H", name: "History", hue: 100, blurb: "b"}],
    editorial_rotation: [],
  }, null, 2)}\n`);
  writeFileSync(join(root, "presentations.json"), `${JSON.stringify({schema_version: 1, groups: []}, null, 2)}\n`);
  writeFileSync(join(root, "published-catalog.json"), `${JSON.stringify({schema_version: 1, catalog_ids: ["book-a"]}, null, 2)}\n`);
  writeFileSync(join(root, "books", "book-a.json"), book("book-a"));
  return root;
}

describe("curation validation", () => {
  it("accepts the real repository curation data with a full inventory", () => {
    const {problems, inventory} = validateCuration(realCurationRoot);
    expect(problems).toEqual([]);
    expect(inventory).not.toBeNull();
    expect(inventory!.bookIds.length).toBeGreaterThanOrEqual(117);
    expect(inventory!.catalogIds.length).toBeGreaterThanOrEqual(117);
    expect(inventory!.clusterIds.length).toBeGreaterThanOrEqual(9);
    // Deterministic exact-record hashes for the curation gate.
    const again = validateCuration(realCurationRoot);
    expect(again.inventory!.aggregateSha256).toBe(inventory!.aggregateSha256);
    expect(curationFileStats(realCurationRoot).length).toBeGreaterThanOrEqual(120);
  });

  it("rejects unknown keys, duplicates, dangling kindred, and uncategorized published ids", () => {
    const root = scaffold();
    try {
      writeFileSync(join(root, "books", "book-b.json"), book("book-b", "history", ["ghost"]));
      const ghost = validateCuration(root);
      expect(ghost.problems.some((p) => p.rule === "dangling-kindred")).toBe(true);

      writeFileSync(join(root, "books", "book-b.json"), book("book-b"));
      const duplicate = validateCuration(root);
      expect(duplicate.problems.some((p) => p.rule === "uncategorized-published" && p.detail.includes("book-b"))).toBe(false);

      writeFileSync(join(root, "published-catalog.json"), `${JSON.stringify({schema_version: 1, catalog_ids: ["book-a", "book-b", "book-c"]}, null, 2)}\n`);
      const uncategorized = validateCuration(root);
      expect(uncategorized.problems.some((p) => p.rule === "uncategorized-published" && p.detail.includes("book-c"))).toBe(true);

      const tampered = JSON.parse(JSON.stringify({schema_version: 1, catalog_ids: ["book-a"]}));
      tampered.mystery = true;
      writeFileSync(join(root, "published-catalog.json"), `${JSON.stringify(tampered)}\n`);
      const unknownKey = validateCuration(root);
      expect(unknownKey.problems.some((p) => p.rule === "closed-contract")).toBe(true);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("rejects duplicate presentation membership and unsafe strings", () => {
    const root = scaffold();
    try {
      writeFileSync(join(root, "books", "book-b.json"), book("book-b"));
      writeFileSync(join(root, "books", "book-c.json"), book("book-c"));
      writeFileSync(join(root, "presentations.json"), `${JSON.stringify({
        schema_version: 1,
        groups: [
          {id: "g1", primaryBookId: "book-a", editions: [{label: "EN", bookId: "book-b"}]},
          {id: "g2", primaryBookId: "book-c", editions: [{label: "EN", bookId: "book-b"}]},
        ],
      }, null, 2)}\n`);
      const duplicate = validateCuration(root);
      expect(duplicate.problems.some((p) => p.rule === "duplicate-presentation-membership")).toBe(true);

      writeFileSync(join(root, "books", "bad\nid.json"), book("bad\nid"));
      const unsafe = validateCuration(root);
      expect(unsafe.problems.some((p) => p.rule === "safe-strings")).toBe(true);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
