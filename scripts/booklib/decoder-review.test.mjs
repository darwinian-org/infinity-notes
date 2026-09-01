// ABOUTME: Tests exact human decoder review requests and acceptance projection.
// ABOUTME: Prevents stale hashes, incomplete rubrics, or proxy identity from fabricating acceptance.

import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {
  applyDecoderReviewDecision,
  createDecoderReviewTemplate,
  prepareDecoderReviewRequest,
  validateDecoderReviewDecision,
} from "./decoder-review.mjs";

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "decoder-review-"));
  const build = join(root, "book-build");
  mkdirSync(join(build, "sections"), {recursive: true});
  mkdirSync(join(root, "notes", "concepts"), {recursive: true});
  mkdirSync(join(root, "notes", "threads"), {recursive: true});
  writeFileSync(join(root, "meta.json"), json({id: "book-one", title: "Book One"}));
  writeFileSync(join(build, "book-profile.json"), json({
    editorial_approval: {reviewer: {identity: "Lead Editor", role: "lead editor"}},
  }));
  writeFileSync(join(build, "sections", "concepts.json"), json({concepts: [{
    concept_id: "concept-one", name: "Concept One", decoder_role: "supporting",
  }]}));
  writeFileSync(join(build, "sections", "threads.json"), json({threads: [{
    claim_id: "claim-one", name: "Thread One", decoder_role: "root",
  }]}));
  writeFileSync(join(root, "notes", "concepts", "Concept One.md"), "# Concept One\n\nComplete concept decoder.\n");
  writeFileSync(join(root, "notes", "threads", "Thread One.md"), "# Thread One\n\nComplete thread decoder.\n");
  writeFileSync(join(build, "validation-report.json"), json({status: "passed", errors: [], warnings: []}));
  return root;
}

const reviewer = {
  identity: "JGB",
  role: "independent human decoder reviewer",
  github_login: "aalps-dev",
  github_user_id: 150200245,
  notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
};

test("prepareDecoderReviewRequest binds every current note and exact rubric", () => {
  const bookRoot = fixture();
  const first = prepareDecoderReviewRequest({bookRoot, reviewer});
  const second = prepareDecoderReviewRequest({bookRoot, reviewer});

  assert.deepEqual(first, second);
  assert.equal(first.book_id, "book-one");
  assert.equal(first.stage, "decoder");
  assert.match(first.request_sha256, /^[a-f0-9]{64}$/u);
  assert.match(first.section_records_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(first.review_scope.notes.length, 2);
  assert.deepEqual(first.review_scope.notes.map((note) => [note.kind, note.id, note.path]), [
    ["concept", "concept-one", "concepts/Concept One.md"],
    ["thread", "claim-one", "threads/Thread One.md"],
  ]);
  assert.deepEqual(first.review_scope.notes[0].dimensions, [
    "definition", "operation", "source_grounding", "boundaries", "book_role",
  ]);
  assert.deepEqual(first.review_scope.notes[1].dimensions, [
    "claim", "reasoning", "source_grounding", "qualification", "consequence", "connections",
  ]);
  assert.match(first.review_scope.notes[0].note_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(first.reviewer.github_user_id, 150200245);
});

function approvedDecision(request) {
  return {
    schema_version: 1,
    kind: "infinity-notes-independent-review-decision",
    stage: "decoder",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: structuredClone(request.reviewer),
    reviewed_at: new Date(Date.parse(request.review_not_before) + 1_000).toISOString(),
    decision: "approved",
    rationale: "I personally read every exact rendered decoder and found every required function source-specific, coherent, and sufficient.",
    attestation: {
      read_every_note_in_full: true,
      checked_source_grounding: true,
      checked_paraphrase_and_visual_substitutes: true,
      judgment_not_delegated: true,
    },
    notes: request.review_scope.notes.map((note) => ({
      kind: note.kind,
      id: note.id,
      name: note.name,
      path: note.path,
      note_sha256: note.note_sha256,
      disposition: "accepted",
      dimensions: note.dimensions.map((dimension) => ({
        dimension,
        score: 2,
        rationale: `${note.name} fulfills ${dimension} with exact rendered, source-specific explanatory content.`,
      })),
    })),
    findings: [],
  };
}

test("create and validate decoder review requires every exact all-score-2 note", () => {
  const bookRoot = fixture();
  const request = prepareDecoderReviewRequest({bookRoot, reviewer});
  const template = createDecoderReviewTemplate(request);
  assert.equal(template.decision, null);
  assert.equal(template.notes.length, 2);
  assert.ok(template.notes.every((note) => note.disposition === null));
  assert.ok(template.notes.flatMap((note) => note.dimensions).every((dimension) => dimension.score === null));

  const decision = approvedDecision(request);
  const result = validateDecoderReviewDecision({
    bookRoot,
    request,
    decision,
    now: new Date(Date.parse(decision.reviewed_at) + 1_000),
  });
  assert.deepEqual(result, {
    status: "approved",
    book_id: "book-one",
    request_sha256: request.request_sha256,
    reviewer: request.reviewer,
    notes: {total: 2, accepted: 2, needs_repair: 0},
    findings: {material_open: 0, advisory_open: 0},
  });

  decision.notes[0].dimensions[0].score = 1;
  decision.notes[0].disposition = "needs_repair";
  assert.throws(
    () => validateDecoderReviewDecision({bookRoot, request, decision, now: new Date(Date.parse(decision.reviewed_at) + 1_000)}),
    /approved decoder decision requires every dimension score 2/u,
  );
});

test("validateDecoderReviewDecision rejects stale rendered note bytes", () => {
  const bookRoot = fixture();
  const request = prepareDecoderReviewRequest({bookRoot, reviewer});
  const decision = approvedDecision(request);
  writeFileSync(join(bookRoot, "notes", "concepts", "Concept One.md"), "# Changed after request\n");
  assert.throws(
    () => validateDecoderReviewDecision({bookRoot, request, decision, now: new Date(Date.parse(decision.reviewed_at) + 1_000)}),
    /review request is stale relative to current rendered notes/u,
  );
});

test("applyDecoderReviewDecision writes exact JGB acceptance and is idempotent", () => {
  const bookRoot = fixture();
  const request = prepareDecoderReviewRequest({bookRoot, reviewer});
  const decision = approvedDecision(request);
  const receiptPath = join(bookRoot, "book-build", "reviews", "decoder-application.json");
  const reportPath = join(bookRoot, "book-build", "validation-report.json");
  const before = readFileSync(reportPath, "utf8");

  const refused = structuredClone(decision);
  refused.decision = "changes_requested";
  refused.notes[0].dimensions[0].score = 1;
  refused.notes[0].disposition = "needs_repair";
  assert.throws(
    () => applyDecoderReviewDecision({bookRoot, request, decision: refused, receiptPath, now: new Date(Date.parse(decision.reviewed_at) + 1_000)}),
    /changes_requested; validation report was not modified/u,
  );
  assert.equal(readFileSync(reportPath, "utf8"), before);
  assert.equal(existsSync(receiptPath), false);

  const first = applyDecoderReviewDecision({
    bookRoot,
    request,
    decision,
    receiptPath,
    now: new Date(Date.parse(decision.reviewed_at) + 1_000),
  });
  assert.equal(first.status, "applied");
  assert.equal(statSync(receiptPath).mode & 0o777, 0o600);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(report.decoder_acceptance.status, "passed");
  assert.equal(report.decoder_acceptance.review.method, "human_decoder_review");
  assert.equal(report.decoder_acceptance.review.reviewer.identity, "JGB");
  assert.equal(report.decoder_acceptance.section_records_sha256, request.section_records_sha256);
  assert.equal(report.decoder_acceptance.notes.length, 2);

  const after = readFileSync(reportPath, "utf8");
  const second = applyDecoderReviewDecision({
    bookRoot,
    request,
    decision,
    receiptPath,
    now: new Date(Date.parse(decision.reviewed_at) + 2_000),
  });
  assert.equal(second.status, "existing");
  assert.equal(readFileSync(reportPath, "utf8"), after);
});

test("CLI prepare writes immutable mode-0600 decoder request and rubric", () => {
  const bookRoot = fixture();
  const requestPath = join(bookRoot, "book-build", "reviews", "decoder-request.json");
  const decisionPath = join(bookRoot, "book-build", "decoder-rubric-scores.json");
  const args = [
    "scripts/booklib/decoder-review.mjs", "prepare",
    "--book", bookRoot,
    "--reviewer-name", "JGB",
    "--reviewer-role", "independent human decoder reviewer",
    "--reviewer-account", "aalps-dev",
    "--reviewer-github-id", "150200245",
    "--reviewer-notion-id", "346d872b-594c-8111-ae52-0002e9152e4a",
    "--output", requestPath,
    "--decision-output", decisionPath,
  ];
  const first = spawnSync(process.execPath, args, {cwd: process.cwd(), encoding: "utf8"});
  assert.equal(first.status, 0, first.stderr);
  assert.equal(statSync(requestPath).mode & 0o777, 0o600);
  assert.equal(statSync(decisionPath).mode & 0o777, 0o600);
  const firstRequest = readFileSync(requestPath, "utf8");
  const firstDecision = readFileSync(decisionPath, "utf8");
  const second = spawnSync(process.execPath, args, {cwd: process.cwd(), encoding: "utf8"});
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(requestPath, "utf8"), firstRequest);
  assert.equal(readFileSync(decisionPath, "utf8"), firstDecision);
});

test("validateDecoderReviewDecision fails closed on incomplete or drifted review evidence", async (t) => {
  const cases = [
    ["missing note", (decision) => decision.notes.pop(), /review every exact note once|omits current note/u],
    ["reviewer drift", (decision) => { decision.reviewer.github_user_id += 1; }, /reviewer mismatch/u],
    ["stale timestamp", (decision, request) => { decision.reviewed_at = new Date(Date.parse(request.review_not_before) - 1).toISOString(); }, /stale relative to rendered notes/u],
    ["wrong dimension set", (decision) => decision.notes[0].dimensions.pop(), /dimensions must match exact rubric order/u],
    ["false attestation", (decision) => { decision.attestation.read_every_note_in_full = false; }, /read_every_note_in_full must be true/u],
    ["note hash drift", (decision) => { decision.notes[0].note_sha256 = "0".repeat(64); }, /identity or note hash mismatch/u],
    ["unknown field", (decision) => { decision.owner_override = true; }, /unknown decoder decision field owner_override/u],
  ];
  for (const [name, mutate, expected] of cases) {
    await t.test(name, () => {
      const bookRoot = fixture();
      const request = prepareDecoderReviewRequest({bookRoot, reviewer});
      const decision = approvedDecision(request);
      mutate(decision, request);
      assert.throws(
        () => validateDecoderReviewDecision({bookRoot, request, decision, now: new Date(Date.parse(request.review_not_before) + 10_000)}),
        expected,
      );
    });
  }
});

test("validateDecoderReviewDecision records authorized proxy transcription without changing JGB reviewer", () => {
  const bookRoot = fixture();
  const request = prepareDecoderReviewRequest({bookRoot, reviewer});
  const decision = approvedDecision(request);
  decision.recording = {
    entry_method: "authorized_proxy_transcription",
    recorded_by: {
      identity: "Remy K",
      role: "project owner and authorized recorder",
      notion_user_id: "d0486a86-ca9e-4763-9564-2fdef08c8abf",
    },
    authorization_evidence: "conversation://2026-09-01/i348-jgb-decoder-transcription-authorization",
    attestation: "JGB personally reviewed every exact rendered note and authorized Remy to transcribe the decoder decision without changing JGB's judgment.",
  };
  const result = validateDecoderReviewDecision({
    bookRoot,
    request,
    decision,
    now: new Date(Date.parse(decision.reviewed_at) + 1_000),
  });
  assert.equal(result.reviewer.identity, "JGB");
  assert.equal(result.recording.recorded_by.identity, "Remy K");
});
