import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {buildReviewViewData, buildSourceUnitRoutes, projectBrowserSession} from "../src/server/launcher";

describe("review workbench launcher", () => {
  it("projects a private BookOps session without exposing filesystem roots", () => {
    const projection = projectBrowserSession({schema_version: 1, kind: "review/session",
      presentation_id: "book-a", gate_id: "gap-accepted", prerequisite_gate: "mapped",
      packet_id: "a".repeat(64), status: "ready", blockers: [], changed_artifacts: [],
      material_questions: ["Is coverage complete?"], public_preview_eligible: false,
      human_decision_required: false, agent_verification_required: true}, "Book A", {},
    {schema_version: 2, review_policy_sha256: "b".repeat(64),
      expected_reviewer: {identity: "Human Reviewer", role: "accountable editor"}});
    expect(projection).toMatchObject({presentation_id: "book-a", title: "Book A", gate_id: "gap-accepted",
      human_decision_required: false, agent_verification_required: true,
      review_policy_state: "anchored", review_policy_sha256: "b".repeat(64),
      expected_reviewer: {identity: "Human Reviewer", role: "accountable editor"}});
    expect(JSON.stringify(projection)).not.toContain("book_root");
  });

  it("binds source-unit routes only to canonical source-private files", () => {
    const root = mkdtempSync(join(tmpdir(), "review-launcher-"));
    try {
      mkdirSync(join(root, "book-build", "source-private"), {recursive: true});
      writeFileSync(join(root, "book-build", "source-private", "one.md"), "private\n");
      writeFileSync(join(root, "book-build", "source-manifest.json"), JSON.stringify({files: [
        {source_unit_id: "unit-1", path: "one.md"},
      ]}));
      expect(buildSourceUnitRoutes(root)).toEqual({"unit-1": "book-build/source-private/one.md"});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("projects mapped and coverage ledgers into review-ready unit evidence", () => {
    const root = mkdtempSync(join(tmpdir(), "review-launcher-"));
    try {
      mkdirSync(join(root, "book-build"));
      writeFileSync(join(root, "book-build", "source-unit-map.json"), JSON.stringify({units: [{
        source_unit_id: "unit-1", heading: "Manifesto", synopsis: "Primary argument", role: "Primary text",
        classification: "substantive",
      }]}));
      writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({units: [{
        source_unit_id: "unit-1", concepts: ["Class"], claim_ids: ["C1"], gaps: ["Review qualification"],
        exclusions: [{reason: "No ornament", disposition: "excluded"}],
      }]}));
      const data = buildReviewViewData(root, "gap-accepted") as {sourceUnits: Array<Record<string, unknown>>};
      expect(data.sourceUnits[0]).toMatchObject({sourceUnitId: "unit-1", voice: "Primary text",
        concepts: ["Class"], claimIds: ["C1"], gaps: ["Review qualification"], exclusions: ["No ornament"]});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("marks every fresh decoder dimension as pending agent verification", () => {
    const root = mkdtempSync(join(tmpdir(), "review-launcher-"));
    try {
      mkdirSync(join(root, "book-build", "sections"), {recursive: true});
      mkdirSync(join(root, "notes", "concepts"), {recursive: true});
      writeFileSync(join(root, "book-build", "sections", "unit-1.json"), JSON.stringify({concepts: [{
        concept_id: "class-struggle", name: "Class Struggle", decoder_role: "central",
        source_chapters: ["unit-1"],
      }], threads: []}));
      writeFileSync(join(root, "notes", "concepts", "Class Struggle.md"), "# Class Struggle\n");

      const data = buildReviewViewData(root, "decoder-accepted") as {decoders: Array<{
        dimensions: Array<{name: string; score: number; rationale: string}>;
      }>};
      expect(data.decoders[0]?.dimensions).toEqual([
        {name: "definition", score: 0, rationale: ""},
        {name: "operation", score: 0, rationale: ""},
        {name: "source_grounding", score: 0, rationale: ""},
        {name: "boundaries", score: 0, rationale: ""},
        {name: "book_role", score: 0, rationale: ""},
      ]);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("counts unique concepts in the whole-book architecture summary", () => {
    const root = mkdtempSync(join(tmpdir(), "review-launcher-"));
    try {
      mkdirSync(join(root, "book-build"), {recursive: true});
      writeFileSync(join(root, "book-build", "source-unit-map.json"), JSON.stringify({units: [
        {source_unit_id: "u1"}, {source_unit_id: "u2"},
      ]}));
      writeFileSync(join(root, "book-build", "coverage-ledger.json"), JSON.stringify({units: [
        {source_unit_id: "u1", concepts: ["Class", "Capital"]},
        {source_unit_id: "u2", concepts: ["Class"]},
      ]}));
      writeFileSync(join(root, "book-build", "thread-skeleton.json"), JSON.stringify({threads: []}));
      writeFileSync(join(root, "book-build", "book-config.json"), JSON.stringify({root_thread: "Root",
        welcome: {reading_paths: []}}));
      writeFileSync(join(root, "book-build", "book-profile.json"), JSON.stringify({primary_shelf_proposal: {shelf_id: "history"}}));
      const data = buildReviewViewData(root, "private-authoring-complete") as {wholeBook: {concepts: number}};
      expect(data.wholeBook.concepts).toBe(2);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
