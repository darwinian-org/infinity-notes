import {createHash} from "node:crypto";
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";

const sha256 = (value: Buffer | string): string => createHash("sha256").update(value).digest("hex");

describe("agent verification planning", () => {
  it("plans an explicit decoder record without exposing a direct agent apply command", async () => {
    const subject = await import("../src/verifications/agent.ts").catch(() => ({}));
    expect(subject).toHaveProperty("planAgentVerification");
    expect(subject).toHaveProperty("applyAgentVerificationProjection");
    expect(subject).toHaveProperty("restoreAgentVerificationProjection");
    if (!("planAgentVerification" in subject)
      || !("applyAgentVerificationProjection" in subject)
      || !("restoreAgentVerificationProjection" in subject)) return;

    const root = mkdtempSync(join(tmpdir(), "bookops-agent-verification-"));
    const book = join(root, "book"), build = join(book, "book-build");
    try {
      mkdirSync(join(build, "sections"), {recursive: true});
      mkdirSync(join(book, "notes", "concepts"), {recursive: true});
      writeFileSync(join(book, "meta.json"), '{"id":"book-a"}\n');
      const sectionName = "unit-1.json";
      const sectionBytes = Buffer.from(`${JSON.stringify({concepts: [{
        concept_id: "class-struggle", name: "Class Struggle", decoder_role: "central",
      }], threads: []})}\n`);
      writeFileSync(join(build, "sections", sectionName), sectionBytes);
      const notePath = "concepts/Class Struggle.md";
      const noteBytes = Buffer.from("# Class Struggle\n\nA coherent source-specific decoder.\n");
      writeFileSync(join(book, "notes", notePath), noteBytes);
      writeFileSync(join(build, "validation-report.json"), '{"status":"passed"}\n');
      const sectionHash = createHash("sha256").update(sectionName).update("\0")
        .update(sectionBytes).update("\0").digest("hex");
      const notesHash = createHash("sha256").update(notePath).update("\0")
        .update(sha256(noteBytes)).update("\0").digest("hex");
      const input = {schema_version: 1, kind: "agent/decoder-verification", presentation_id: "book-a",
        attempt_id: "attempt-decoder-book-a-1", epoch: 2, verified_at: "2026-08-25T14:00:00.000Z",
        section_records_sha256: sectionHash, rendered_notes_sha256: notesHash,
        status: "passed", blockers: [], notes: [{kind: "concept", id: "class-struggle",
          name: "Class Struggle", path: notePath, note_sha256: sha256(noteBytes), disposition: "accepted",
          dimensions: ["definition", "operation", "source_grounding", "boundaries", "book_role"]
            .map((dimension) => ({dimension, score: 2,
              rationale: `The ${dimension} is source-specific, coherent, and sufficient for this decoder role.`}))}]};
      const inputPath = join(build, "decoder-verification.json");
      writeFileSync(inputPath, `${JSON.stringify(input, null, 2)}\n`);
      const before = readFileSync(join(build, "validation-report.json"));

      const plan = subject.planAgentVerification({mode: "decoder", bookRoot: book, inputPath,
        authority: {attemptId: input.attempt_id, epoch: input.epoch}, now: new Date("2026-08-25T14:05:00.000Z")});
      expect(plan).toMatchObject({status: "planned", mode: "decoder",
        targetPath: "book-build/validation-report.json", beforeSha256: sha256(before)});
      expect(readFileSync(join(build, "validation-report.json"))).toEqual(before);
      const projection = subject.applyAgentVerificationProjection({bookRoot: book, plan});
      expect(sha256(readFileSync(join(build, "validation-report.json")))).toBe(plan.afterSha256);
      subject.restoreAgentVerificationProjection({bookRoot: book, projection});
      expect(readFileSync(join(build, "validation-report.json"))).toEqual(before);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("plans complete coverage verification as non-operative supporting input", async () => {
    const subject = await import("../src/verifications/agent.ts");
    const root = mkdtempSync(join(tmpdir(), "bookops-agent-verification-"));
    const book = join(root, "book"), build = join(book, "book-build");
    try {
      mkdirSync(build, {recursive: true});
      writeFileSync(join(book, "meta.json"), '{"id":"book-a"}\n');
      const manifestPath = join(build, "source-manifest.json");
      const mapPath = join(build, "source-unit-map.json");
      const ledgerPath = join(build, "coverage-ledger.json");
      writeFileSync(manifestPath, '{"schema_version":2,"stage":"finalized","files":[{"source_unit_id":"unit-1"}]}\n');
      writeFileSync(mapPath, '{"schema_version":2,"units":[{"source_unit_id":"unit-1","classification":"substantive"}]}\n');
      writeFileSync(ledgerPath, `${JSON.stringify({schema_version: 2, units: [{source_unit_id: "unit-1",
        reasoning: ["The unit advances the central claim."], gaps: [], review_status: "mapped"}],
        aggregate_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}, null, 2)}\n`);
      const input = {schema_version: 1, kind: "agent/coverage-verification", presentation_id: "book-a",
        attempt_id: "attempt-coverage-book-a-1", epoch: 3, verified_at: "2026-08-25T14:00:00.000Z",
        source_manifest_sha256: sha256(readFileSync(manifestPath)),
        source_unit_map_sha256: sha256(readFileSync(mapPath)),
        coverage_ledger_sha256: sha256(readFileSync(ledgerPath)), status: "passed", blockers: [],
        aggregate_rationale: "Every substantive unit is represented with its claims, reasoning, qualifications, evidence, exclusions, and remaining gaps explicitly reconciled.",
        units: [{source_unit_id: "unit-1", status: "passed",
          rationale: "The substantive unit has explicit reasoning and no unresolved material coverage gap."}]};
      const inputPath = join(build, "coverage-verification.json");
      writeFileSync(inputPath, `${JSON.stringify(input, null, 2)}\n`);
      const before = readFileSync(ledgerPath);
      const plan = subject.planAgentVerification({mode: "coverage", bookRoot: book, inputPath,
        authority: {attemptId: input.attempt_id, epoch: input.epoch}, now: new Date("2026-08-25T14:05:00.000Z")});
      expect(plan).toMatchObject({status: "planned", mode: "coverage",
        targetPath: "book-build/coverage-ledger.json", beforeSha256: sha256(before),
        nextValue: {units: [{review_status: "agent_verified"}], aggregate_review: {
          method: "independent_agent_coverage_verification",
          verifier: {attempt_id: input.attempt_id, epoch: input.epoch}}}});
      expect(readFileSync(ledgerPath)).toEqual(before);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
