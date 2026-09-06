// ABOUTME: Tests the re-acceptance helper that returns re-rendered books to decoder-accepted.
// ABOUTME: Proves a book whose scored notes changed is never rubber-stamped with a stale evaluation.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { classifyBook, formatReacceptance, main, reacceptBooks } from "./reaccept.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const CONCEPT = "Alpha Concept";
const THREAD = "Beta Thread";

function dimensions(kind) {
  const names = kind === "concept"
    ? ["definition", "operation", "source_grounding", "boundaries", "book_role"]
    : ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"];
  return names.map((dimension) => ({ dimension, score: 2, rationale: `${dimension} meets the floor.` }));
}

/**
 * Writes the minimum a re-acceptance needs: the notes the rubric scored, the scores
 * themselves, and a validation report a re-render has just overwritten.
 */
function buildBook(examples, id, { scores = true, dispositions = "accepted", notePath, welcomeScored = false, welcomeDisposition = "accepted" } = {}) {
  const book = join(examples, id);
  const build = join(book, "book-build");
  mkdirSync(join(book, "notes", "concepts"), { recursive: true });
  mkdirSync(join(book, "notes", "threads"), { recursive: true });
  mkdirSync(join(build, "sections"), { recursive: true });
  const conceptBytes = `# ${CONCEPT}\n\nA concept the rubric scored.\n`;
  const threadBytes = `# ${THREAD}\n\nA thread the rubric scored.\n`;
  const welcomeBytes = `# Welcome\n\nThe overview the rubric also scored.\n`;
  writeFileSync(join(book, "notes", "Welcome.md"), welcomeBytes);
  writeFileSync(join(book, "notes", "concepts", `${CONCEPT}.md`), conceptBytes);
  writeFileSync(join(book, "notes", "threads", `${THREAD}.md`), threadBytes);
  writeFileSync(join(build, "sections", "01-section.json"), json({ id: "s1", quotes: [] }));
  writeFileSync(join(build, "validation-report.json"), json({ status: "passed", notes: 2 }));
  if (!scores) return book;
  const welcomeRecord = {
    kind: "thread",
    id: "welcome",
    name: "Welcome",
    path: "Welcome.md",
    note_sha256: sha256(welcomeBytes),
    disposition: welcomeDisposition,
    dimensions: dimensions("thread"),
  };
  writeFileSync(join(build, "decoder-rubric-scores.json"), json({
    book: id,
    evaluated_at: "2026-09-01T00:00:00.000Z",
    notes: [
      ...(welcomeScored ? [welcomeRecord] : []),
      {
        kind: "concept",
        id: "alpha-concept",
        name: CONCEPT,
        path: notePath ?? `concepts/${CONCEPT}.md`,
        note_sha256: sha256(conceptBytes),
        disposition: dispositions,
        dimensions: dimensions("concept"),
      },
      {
        kind: "thread",
        id: "beta-thread",
        name: THREAD,
        path: `threads/${THREAD}.md`,
        note_sha256: sha256(threadBytes),
        disposition: "accepted",
        dimensions: dimensions("thread"),
      },
    ],
    summary: { concepts: { total: 1, all_2: 1 }, threads: { total: 1, all_2: 1 }, failures: [] },
  }));
  return book;
}

function workspace() {
  const root = mkdtempSync(join(tmpdir(), "reaccept-"));
  const examples = join(root, "examples");
  mkdirSync(examples, { recursive: true });
  return { root, examples };
}

test("a book whose scored notes are untouched is re-acceptable", () => {
  const { root, examples } = workspace();
  buildBook(examples, "steady");
  const row = classifyBook({ examples, id: "steady" });
  assert.equal(row.action, "re-acceptable");
  assert.equal(row.reason, null);
  assert.equal(row.scored_notes, 2);
  rmSync(root, { recursive: true, force: true });
});

test("a book without rubric scores is reported as needing human review, not silently skipped", () => {
  const { root, examples } = workspace();
  buildBook(examples, "unscored", { scores: false });
  const result = reacceptBooks({ examples, ids: ["unscored"] });
  assert.equal(result.rows.length, 1, "the book must appear in the report");
  assert.equal(result.rows[0].action, "needs-human-review");
  assert.equal(result.rows[0].reason, "no-rubric-scores");
  assert.equal(result.status, "incomplete");
  assert.match(formatReacceptance(result), /unscored: needs human review \(no-rubric-scores\)/);
  rmSync(root, { recursive: true, force: true });
});

test("a scored note that changed since evaluation is never rubber-stamped", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "drifted");
  writeFileSync(join(book, "notes", "concepts", `${CONCEPT}.md`), `# ${CONCEPT}\n\nRewritten after scoring.\n`);
  const row = classifyBook({ examples, id: "drifted" });
  assert.equal(row.action, "needs-human-review");
  assert.equal(row.reason, "notes-changed-since-scoring");
  assert.deepEqual(row.notes, ["alpha-concept"], "the changed note must be named");
  rmSync(root, { recursive: true, force: true });
});

test("a rewritten Welcome does not block re-acceptance, because the acceptance block never carries it", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "corrected", { welcomeScored: true });
  writeFileSync(join(book, "notes", "Welcome.md"), "# Welcome\n\nRewritten by an editorial correction.\n");
  const row = classifyBook({ examples, id: "corrected" });
  assert.equal(row.action, "re-acceptable", "an editorial wave rewrites exactly these pages");

  // The tool still refuses the book outright when such a record is unresolved.
  const unresolved = buildBook(examples, "corrected-unresolved", { welcomeScored: true, welcomeDisposition: "needs_repair" });
  assert.equal(unresolved !== undefined, true);
  const blocked = classifyBook({ examples, id: "corrected-unresolved" });
  assert.equal(blocked.action, "needs-human-review");
  assert.equal(blocked.reason, "unresolved-dispositions");
  assert.deepEqual(blocked.notes, ["welcome"]);
  rmSync(root, { recursive: true, force: true });
});

test("an unresolved needs_repair record needs human review, and names the record", () => {
  const { root, examples } = workspace();
  buildBook(examples, "unrepaired", { dispositions: "needs_repair" });
  const row = classifyBook({ examples, id: "unrepaired" });
  assert.equal(row.action, "needs-human-review");
  assert.equal(row.reason, "unresolved-dispositions");
  assert.deepEqual(row.notes, ["alpha-concept"]);
  rmSync(root, { recursive: true, force: true });
});

test("a scored note that no longer exists is reported, and a path escaping the notes tree is refused", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "gone");
  rmSync(join(book, "notes", "concepts", `${CONCEPT}.md`));
  const missing = classifyBook({ examples, id: "gone" });
  assert.equal(missing.reason, "missing-notes");
  assert.deepEqual(missing.notes, ["alpha-concept"]);

  buildBook(examples, "escaping", { notePath: "../../../etc/passwd" });
  const unsafe = classifyBook({ examples, id: "escaping" });
  assert.equal(unsafe.action, "needs-human-review");
  assert.equal(unsafe.reason, "unsafe-note-path");
  rmSync(root, { recursive: true, force: true });
});

test("the default run writes nothing", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "steady");
  const before = readFileSync(join(book, "book-build", "validation-report.json"), "utf8");
  const result = reacceptBooks({ examples, ids: ["steady"] });
  assert.equal(result.status, "complete");
  assert.equal(result.rows[0].action, "re-acceptable");
  assert.equal(readFileSync(join(book, "book-build", "validation-report.json"), "utf8"), before);
  rmSync(root, { recursive: true, force: true });
});

test("--apply restores the decoder acceptance a re-render dropped, at the notes' current bytes", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "steady");
  const reportPath = join(book, "book-build", "validation-report.json");
  assert.equal(JSON.parse(readFileSync(reportPath, "utf8")).decoder_acceptance, undefined);

  const result = reacceptBooks({ examples, ids: ["steady"], apply: true });
  assert.equal(result.status, "complete");
  assert.equal(result.rows[0].action, "re-accepted");

  const acceptance = JSON.parse(readFileSync(reportPath, "utf8")).decoder_acceptance;
  assert.equal(acceptance.status, "passed");
  assert.equal(acceptance.rubric_version, 1);
  assert.equal(acceptance.notes.length, 2);
  for (const note of acceptance.notes) {
    const live = readFileSync(join(book, "notes", note.path));
    assert.equal(note.note_sha256, sha256(live), `${note.id} must be accepted at its current bytes`);
    assert.equal(note.disposition, "accepted");
  }
  rmSync(root, { recursive: true, force: true });
});

test("--apply leaves a book that needs human review untouched", () => {
  const { root, examples } = workspace();
  const book = buildBook(examples, "unrepaired", { dispositions: "needs_repair" });
  const reportPath = join(book, "book-build", "validation-report.json");
  const before = readFileSync(reportPath, "utf8");
  const result = reacceptBooks({ examples, ids: ["unrepaired"], apply: true });
  assert.equal(result.status, "incomplete");
  assert.equal(result.rows[0].action, "needs-human-review");
  assert.equal(readFileSync(reportPath, "utf8"), before);
  rmSync(root, { recursive: true, force: true });
});

test("the run fails when any requested book cannot be re-accepted", () => {
  const { root, examples } = workspace();
  buildBook(examples, "steady");
  buildBook(examples, "unscored", { scores: false });
  const printed = [];
  const restore = console.log;
  console.log = (line) => printed.push(line);
  try {
    assert.equal(
      main(["--examples", examples, "--book", "steady", "--book", "unscored"]),
      1,
      "a wave must not proceed while a book is below decoder-accepted",
    );
    assert.equal(main(["--examples", examples, "--book", "steady"]), 0);
  } finally {
    console.log = restore;
  }
  assert.match(printed[0], /unscored: needs human review/);
  rmSync(root, { recursive: true, force: true });
});

test("applying requires the conventional examples directory the acceptance tool resolves", () => {
  const { root } = workspace();
  const misnamed = join(root, "workspaces");
  mkdirSync(misnamed, { recursive: true });
  buildBook(misnamed, "steady");
  assert.throws(
    () => reacceptBooks({ examples: misnamed, ids: ["steady"], apply: true }),
    /must be named "examples"/,
  );
  assert.equal(existsSync(join(misnamed, "steady")), true);
  rmSync(root, { recursive: true, force: true });
});
