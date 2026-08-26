import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {buildReviewViewData} from "../src/server/launcher";

describe("review projection performance", () => {
  it("projects a 500-unit mapping dossier in under 250ms", () => {
    const root = mkdtempSync(join(tmpdir(), "review-performance-"));
    mkdirSync(join(root, "book-build"));
    const units = Array.from({length: 500}, (_, index) => ({source_unit_id: `unit-${index}`,
      heading: `Chapter ${index}`, synopsis: `Synopsis ${index}`, role: "Primary argument", classification: "substantive"}));
    writeFileSync(join(root, "book-build", "source-unit-map.json"), JSON.stringify({units}));
    writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({units: units.map((unit) => ({
      source_unit_id: unit.source_unit_id, concepts: [], claim_ids: [], gaps: [], exclusions: [],
    }))}));
    try {
      const started = performance.now();
      const result = buildReviewViewData(root, "gap-accepted") as {sourceUnits: unknown[]};
      const duration = performance.now() - started;
      expect(result.sourceUnits).toHaveLength(500);
      expect(duration).toBeLessThan(250);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
