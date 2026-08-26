import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const LIB = new URL("./", import.meta.url);

test("approval helpers no longer exist on the supported surface", () => {
  assert.equal(existsSync(new URL("./approve-reviews.mjs", LIB)), false,
    "approve-reviews.mjs mechanically fabricated reviewer identities and approvals");
  assert.equal(existsSync(new URL("./promote-approvals.mjs", LIB)), false,
    "promote-approvals.mjs mechanically promoted pending approvals to approved");
});

test("build-acceptance cannot fabricate passing all-score-2 semantic evidence", () => {
  const root = mkdtempSync(join(tmpdir(), "fabrication-"));
  try {
    const book = join(root, "book");
    const build = join(book, "book-build");
    const sections = join(build, "sections");
    mkdirSync(sections, { recursive: true });
    writeFileSync(join(sections, "01-records.json"), JSON.stringify({
      concepts: [{ concept_id: "concept-x", decoder_role: "central", name: "X", key_examples: [] }],
      threads: [],
    }));
    const reportPath = join(build, "validation-report.json");
    writeFileSync(reportPath, `${JSON.stringify({ schema_version: 1, status: "passed" })}\n`);
    const before = readFileSync(reportPath, "utf8");

    const result = spawnSync(process.execPath, [new URL("./build-acceptance.mjs", LIB).pathname, book], {
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0, "the scaffold must refuse to run");
    assert.match(result.stderr, /human|fabricat|removed/i);
    assert.equal(readFileSync(reportPath, "utf8"), before,
      "the scaffold must not modify validation-report.json");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("legacy schema migration cannot fabricate accountable or independent approvals", () => {
  const root = mkdtempSync(join(tmpdir(), "legacy-migration-"));
  try {
    const result = spawnSync(process.execPath, [new URL("./migrate-legacy-schema.mjs", LIB).pathname, root], {encoding: "utf8"});
    assert.notEqual(result.status, 0);
    assert.match(`${result.stdout}\n${result.stderr}`,
      /removed as an evidence-fabrication path|must be authored through human review/i);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("make-workflow no longer generates executable workflow output", () => {
  const root = mkdtempSync(join(tmpdir(), "fabrication-"));
  try {
    const book = join(root, "book");
    const build = join(book, "book-build");
    mkdirSync(build, { recursive: true });
    writeFileSync(join(book, "meta.json"), `${JSON.stringify({ id: "x", title: "X" })}\n`);
    writeFileSync(join(build, "source-manifest.json"), `${JSON.stringify({
      schema_version: 2,
      stage: "finalized",
      corpus_sha256: "a".repeat(64),
      candidates: [],
      files: [],
    })}\n`);
    for (const kind of ["mapping", "concepts", "threads"]) {
      const out = join(root, `workflow-${kind}.mjs`);
      const result = spawnSync(process.execPath, [
        new URL("./make-workflow.mjs", LIB).pathname, book, kind, out,
      ], { encoding: "utf8" });
      assert.notEqual(result.status, 0, `${kind} workflow generation must refuse`);
      assert.match(result.stderr, /retired|retire|no longer/i, `${kind} refusal explains retirement`);
      assert.equal(existsSync(out), false, `${kind} workflow must not be generated`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
