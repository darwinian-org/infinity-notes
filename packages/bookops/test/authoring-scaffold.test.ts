import {createHash} from "node:crypto";
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {scaffoldAuthoring} from "../src/authoring/scaffold.ts";
import {stageMapped} from "../../../scripts/booklib/validate-ledgers.mjs";

const sha = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

describe("source-safe authoring scaffold", () => {
  it("preserves frozen unit order while writing only closed pending records", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-scaffold-"));
    try {
      const book = join(root, "book");
      const build = join(book, "book-build");
      mkdirSync(build, {recursive: true});
      const manifest = {
        schema_version: 2, stage: "finalized", presentation_id: "book-a",
        corpus_sha256: "a".repeat(64), word_count: 100,
        candidates: [{id: "source-a", authorization_scopes: {private_processing: {status: "approved"}}}],
        files: [
          {source_unit_id: "unit-2", order: 2, path: "b.md", classification: "substantive", candidate_id: "source-a"},
          {source_unit_id: "unit-1", order: 1, path: "a.md", classification: "substantive", candidate_id: "source-a"},
        ],
      };
      const manifestBytes = `${JSON.stringify(manifest, null, 2)}\n`;
      writeFileSync(join(build, "source-manifest.json"), manifestBytes);

      const report = scaffoldAuthoring({bookRoot: book, generatedAt: "2026-08-23T00:00:00.000Z"});
      const map = JSON.parse(readFileSync(join(build, "source-unit-map.json"), "utf8"));
      const coverage = JSON.parse(readFileSync(join(build, "coverage-ledger.json"), "utf8"));

      expect(report.created).toEqual(["book-build/source-unit-map.json", "book-build/coverage-ledger.json"]);
      expect(map.source_manifest_sha256).toBe(sha(manifestBytes));
      expect(map.stage).toBe("candidate");
      expect(map.units.map((unit: {source_unit_id: string}) => unit.source_unit_id)).toEqual(["unit-1", "unit-2"]);
      expect(map.units.every((unit: {mapping_status: string}) => unit.mapping_status === "candidate")).toBe(true);
      expect(coverage.units.every((unit: {review_status: string}) => unit.review_status === "candidate")).toBe(true);
      expect(coverage.aggregate_review).toEqual({status: "pending", reviewer: null, reviewed_at: null, rationale: null});
      expect(JSON.stringify({map, coverage})).not.toContain("source prose that must never be copied");
      const errors: string[] = [];
      stageMapped({sourceManifest: manifest, sourceUnitMap: map}, errors);
      expect(errors).toContain("source-unit-map.json: stage must be mapped");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("refuses to overwrite editorial work", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-scaffold-"));
    try {
      const build = join(root, "book", "book-build");
      mkdirSync(build, {recursive: true});
      writeFileSync(join(build, "source-manifest.json"), `${JSON.stringify({schema_version: 2, stage: "finalized", presentation_id: "b", corpus_sha256: "b".repeat(64), candidates: [], files: []})}\n`);
      writeFileSync(join(build, "source-unit-map.json"), "owned\n");
      expect(() => scaffoldAuthoring({bookRoot: join(root, "book"), generatedAt: "2026-08-23T00:00:00.000Z"})).toThrow(/already exists/);
      expect(readFileSync(join(build, "source-unit-map.json"), "utf8")).toBe("owned\n");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
