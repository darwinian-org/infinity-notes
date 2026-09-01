// ABOUTME: Tests private independent-review requests, decisions, and exact approval projection.
// ABOUTME: Prevents Git or owner activity from masquerading as source-grounded human acceptance.

import assert from "node:assert/strict";
import {existsSync, mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import test from "node:test";

import {
  applyGapReviewDecision,
  createGapReviewDecisionTemplate,
  prepareGapReviewRequest,
  validateGapReviewDecision,
} from "./independent-review.mjs";

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "independent-review-"));
  const build = join(root, "book-build");
  mkdirSync(build, {recursive: true});
  writeJson(join(root, "meta.json"), {id: "book-one", title: "Book One"});
  writeJson(join(root, "image-manifest.json"), {schema_version: 1, assets: []});
  writeJson(join(build, "source-manifest.json"), {
    schema_version: 2,
    stage: "finalized",
    presentation_id: "book-one",
    source_fingerprint: "f".repeat(64),
    files: [
      {source_unit_id: "unit-001", path: "001.md", classification: "substantive"},
      {source_unit_id: "unit-002", path: "002.md", classification: "non-substantive"},
    ],
  });
  writeJson(join(build, "source-unit-map.json"), {
    schema_version: 1,
    units: [
      {source_unit_id: "unit-001", mapping_status: "mapped"},
      {source_unit_id: "unit-002", mapping_status: "mapped"},
    ],
  });
  writeJson(join(build, "coverage-ledger.json"), {
    schema_version: 1,
    aggregate_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null},
    units: [
      {source_unit_id: "unit-001", review_status: "mapped"},
      {source_unit_id: "unit-002", review_status: "mapped"},
    ],
  });
  writeJson(join(build, "claim-ledger.json"), {
    schema_version: 1,
    semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null},
    claims: [
      {claim_id: "claim-1", disposition: "accepted", independent_review_outcome: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}},
      {claim_id: "claim-2", disposition: "rejected", independent_review_outcome: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}},
    ],
  });
  writeJson(join(build, "concept-inventory.json"), {
    schema_version: 1,
    concepts: [{concept_id: "concept-1", name: "Concept One"}],
  });
  writeJson(join(build, "thread-skeleton.json"), {
    schema_version: 1,
    threads: [{thread_id: "thread-1", claim_id: "claim-1", thread_name: "Thread One", approval_status: "pending"}],
  });
  writeJson(join(build, "visual-inventory.json"), {
    schema_version: 1,
    candidates: [{visual_id: "visual-1", source_unit_id: "unit-001", essential: true, disposition: "textual-substitute"}],
  });
  writeJson(join(build, "book-profile.json"), {
    schema_version: 1,
    generated_at: "2026-08-30T00:00:00.000Z",
    profile_fingerprint: "a".repeat(64),
    editorial_approval: {reviewer: {identity: "Lead Editor", role: "lead source-mapping editor"}},
    independent_approval: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, reviewed_artifact_hashes: {}},
    thread_exception: {
      rationale: "A source-specific short-book exception.",
      source_scale_rationale: "The source is short.",
      independent_approval: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, reviewed_artifact_hashes: {}},
    },
  });
  writeFileSync(join(build, "chapter-map.md"), "# Private map\n");
  writeFileSync(join(build, "pass1-reading-notes.md"), "Private source-grounded notes.\n");
  return root;
}

function acceptedItems(ids, key) {
  return ids.map((id) => ({
    [key]: id,
    status: "accepted",
    rationale: `${id} is source-grounded, distinct, complete, and ready for the approved graph.`,
  }));
}

function approvedDecision(request) {
  return {
    schema_version: 1,
    kind: "infinity-notes-independent-review-decision",
    stage: "gap",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: structuredClone(request.reviewer),
    reviewed_at: "2026-09-01T12:00:00.000Z",
    decision: "approved",
    rationale: "I personally reviewed the complete frozen mapping dossier and found no unresolved material gap.",
    reviewed_artifact_hashes: structuredClone(request.reviewed_artifact_hashes),
    attestation: {
      personally_reviewed_private_source: true,
      personally_reviewed_complete_dossier: true,
      judgment_not_delegated: true,
    },
    checks: request.required_checks.map((contract_id) => ({
      contract_id,
      status: "passed",
      rationale: `${contract_id} was evaluated against the private source and current dossier without a material failure.`,
    })),
    unit_reviews: acceptedItems(request.review_scope.source_units, "source_unit_id"),
    claim_reviews: acceptedItems(request.review_scope.claims, "claim_id"),
    concept_reviews: acceptedItems(request.review_scope.concepts, "concept_id"),
    thread_reviews: acceptedItems(request.review_scope.threads, "thread_id"),
    visual_reviews: acceptedItems(request.review_scope.visuals, "visual_id"),
    findings: [],
  };
}

test("prepareGapReviewRequest binds every review identity without leaking private content", () => {
  const bookRoot = fixture();

  const first = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });
  const second = prepareGapReviewRequest({
    bookRoot,
    reviewer: first.reviewer,
  });

  assert.deepEqual(first, second);
  assert.equal(first.book_id, "book-one");
  assert.equal(first.stage, "gap");
  assert.equal(first.lead_editor.identity, "Lead Editor");
  assert.deepEqual(first.review_scope.source_units, ["unit-001", "unit-002"]);
  assert.deepEqual(first.review_scope.claims, ["claim-1", "claim-2"]);
  assert.deepEqual(first.review_scope.concepts, ["concept-1"]);
  assert.deepEqual(first.review_scope.threads, ["thread-1"]);
  assert.deepEqual(first.review_scope.visuals, ["visual-1"]);
  assert.match(first.request_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(Object.keys(first.reviewed_artifact_hashes).length, 8);
  assert.equal(first.reviewer.github_user_id, 150200245);
  const serialized = JSON.stringify(first);
  assert.doesNotMatch(serialized, /Private source-grounded notes|Private map/u);
  assert.doesNotMatch(serialized, /source-private|\.epub|https?:\/\//u);
  assert.equal(first.decision, undefined);
  assert.equal(first.approval, undefined);
});

test("prepareGapReviewRequest rejects a reviewer who is not separate from the lead", () => {
  const bookRoot = fixture();
  assert.throws(
    () => prepareGapReviewRequest({
      bookRoot,
      reviewer: {
        identity: "Lead Editor",
        role: "independent human editorial reviewer",
        github_login: "lead-editor",
        github_user_id: 42,
        notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
      },
    }),
    /reviewer must be a different real human from the lead editor/u,
  );
});

test("validateGapReviewDecision accepts only a complete current JGB decision", () => {
  const bookRoot = fixture();
  const request = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });

  const result = validateGapReviewDecision({
    bookRoot,
    request,
    decision: approvedDecision(request),
    now: new Date("2026-09-01T13:00:00.000Z"),
  });

  assert.deepEqual(result, {
    status: "approved",
    book_id: "book-one",
    request_sha256: request.request_sha256,
    reviewer: request.reviewer,
    findings: {material_open: 0, advisory_open: 0},
  });
});

test("validateGapReviewDecision preserves JGB as reviewer when Remy is an authorized recorder", () => {
  const bookRoot = fixture();
  const request = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });
  const decision = approvedDecision(request);
  decision.recording = {
    entry_method: "authorized_proxy_transcription",
    recorded_by: {
      identity: "Remy K",
      role: "project owner and authorized recorder",
      notion_user_id: "d0486a86-ca9e-4763-9564-2fdef08c8abf",
    },
    authorization_evidence: "conversation://2026-09-01/i348-jgb-proxy-transcription-authorization",
    attestation: "JGB personally reviewed the exact request and authorized Remy to transcribe the decision without changing JGB's judgment.",
  };

  const result = validateGapReviewDecision({
    bookRoot,
    request,
    decision,
    now: new Date("2026-09-01T13:00:00.000Z"),
  });
  assert.equal(result.reviewer.identity, "JGB");
  assert.equal(result.recording.recorded_by.identity, "Remy K");
  assert.equal(result.recording.entry_method, "authorized_proxy_transcription");
});

test("validateGapReviewDecision rejects unknown decision fields", () => {
  const bookRoot = fixture();
  const request = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });
  const decision = approvedDecision(request);
  decision.owner_override = true;

  assert.throws(
    () => validateGapReviewDecision({bookRoot, request, decision, now: new Date("2026-09-01T13:00:00.000Z")}),
    /unknown decision field owner_override/u,
  );
});

test("validateGapReviewDecision rejects malformed or unrecognized findings", () => {
  const bookRoot = fixture();
  const request = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });
  const decision = approvedDecision(request);
  decision.findings = [{
    finding_id: "finding-1",
    contract_id: "BOOK-INVENTED-01",
    severity: "cosmetic",
    affected_artifacts: ["coverage_ledger"],
    description: "This finding deliberately uses an unrecognized contract and severity.",
    consequence: "The decision would admit evidence that the contract cannot interpret.",
    required_action: "Reject the malformed finding rather than silently treating it as advisory.",
    status: "waived",
  }];

  assert.throws(
    () => validateGapReviewDecision({bookRoot, request, decision, now: new Date("2026-09-01T13:00:00.000Z")}),
    /finding-1.*contract|finding-1.*severity|finding-1.*status/u,
  );
});

test("validateGapReviewDecision fails closed on identity, coverage, time, and stale evidence", async (t) => {
  const cases = [
    ["missing unit review", (decision) => decision.unit_reviews.pop(), /review every exact current identity once/u],
    ["reviewer account drift", (decision) => { decision.reviewer.github_user_id += 1; }, /reviewer identity mismatch/u],
    ["future review", (decision) => { decision.reviewed_at = "2026-09-02T00:00:00.000Z"; }, /non-future/u],
    ["stale review", (decision) => { decision.reviewed_at = "2026-08-29T23:59:59.000Z"; }, /stale relative to the reviewed dossier/u],
    ["artifact drift", (decision) => { decision.reviewed_artifact_hashes.claim_ledger = "0".repeat(64); }, /artifact_hashes mismatch/u],
    ["unknown check", (decision) => { decision.checks[0].contract_id = "BOOK-INVENTED-01"; }, /cover every exact required contract once/u],
    ["empty rationale", (decision) => { decision.rationale = "approved"; }, /meaningful rationale/u],
    ["extra attestation field", (decision) => { decision.attestation.owner_override = true; }, /unknown attestation field owner_override/u],
    ["extra review field", (decision) => { decision.unit_reviews[0].owner_override = true; }, /unit_reviews.*unknown field owner_override/u],
    ["empty changes request", (decision) => { decision.decision = "changes_requested"; }, /changes_requested must identify at least one requested change/u],
    ["open material finding", (decision) => {
      decision.findings.push({
        finding_id: "material-gap-1",
        contract_id: "BOOK-GAP-01",
        severity: "material",
        affected_artifacts: ["coverage_ledger"],
        description: "One substantive source unit is not yet represented by the proposed graph.",
        consequence: "The public notes would omit a material qualification from the source.",
        required_action: "Repair the mapped claim and its direct graph dependencies before resubmission.",
        status: "open",
      });
    }, /approved decision cannot contain an open material finding/u],
  ];

  for (const [name, mutate, expected] of cases) {
    await t.test(name, () => {
      const bookRoot = fixture();
      const request = prepareGapReviewRequest({
        bookRoot,
        reviewer: {
          identity: "JGB",
          role: "independent human editorial reviewer",
          github_login: "aalps-dev",
          github_user_id: 150200245,
          notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
        },
      });
      const decision = approvedDecision(request);
      mutate(decision);
      assert.throws(
        () => validateGapReviewDecision({bookRoot, request, decision, now: new Date("2026-09-01T13:00:00.000Z")}),
        expected,
      );
    });
  }

  await t.test("current dossier drift", () => {
    const bookRoot = fixture();
    const request = prepareGapReviewRequest({
      bookRoot,
      reviewer: {
        identity: "JGB",
        role: "independent human editorial reviewer",
        github_login: "aalps-dev",
        github_user_id: 150200245,
        notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
      },
    });
    const coverage = join(bookRoot, "book-build", "coverage-ledger.json");
    const changed = JSON.parse(readFileSync(coverage, "utf8"));
    changed.units[0].review_status = "changed-after-request";
    writeJson(coverage, changed);
    assert.throws(
      () => validateGapReviewDecision({bookRoot, request, decision: approvedDecision(request), now: new Date("2026-09-01T13:00:00.000Z")}),
      /request is stale relative to the current dossier/u,
    );
  });
});

test("applyGapReviewDecision projects only an approved review and is idempotent", () => {
  const bookRoot = fixture();
  const reviewer = {
    identity: "JGB",
    role: "independent human editorial reviewer",
    github_login: "aalps-dev",
    github_user_id: 150200245,
    notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
  };
  const request = prepareGapReviewRequest({bookRoot, reviewer});
  const decision = approvedDecision(request);
  const receiptPath = join(bookRoot, "book-build", "reviews", "gap-review-application.json");
  const protectedPaths = ["coverage-ledger.json", "claim-ledger.json", "thread-skeleton.json", "book-profile.json"]
    .map((name) => join(bookRoot, "book-build", name));
  const before = Object.fromEntries(protectedPaths.map((path) => [path, readFileSync(path, "utf8")]));

  const refused = structuredClone(decision);
  refused.decision = "changes_requested";
  refused.unit_reviews[0].status = "changes_requested";
  refused.unit_reviews[0].rationale = "The first source unit needs a material coverage repair before the graph can advance.";
  assert.throws(
    () => applyGapReviewDecision({bookRoot, request, decision: refused, receiptPath, now: new Date("2026-09-01T13:00:00.000Z")}),
    /changes_requested; canonical artifacts were not modified/u,
  );
  assert.equal(existsSync(receiptPath), false);
  for (const path of protectedPaths) assert.equal(readFileSync(path, "utf8"), before[path]);

  const first = applyGapReviewDecision({
    bookRoot,
    request,
    decision,
    receiptPath,
    now: new Date("2026-09-01T13:00:00.000Z"),
  });
  assert.equal(first.status, "applied");
  assert.equal(statSync(receiptPath).mode & 0o777, 0o600);
  const coverage = JSON.parse(readFileSync(protectedPaths[0], "utf8"));
  assert.deepEqual(coverage.units.map((unit) => unit.review_status), ["independently_reviewed", "independently_reviewed"]);
  assert.equal(coverage.aggregate_review.reviewer.identity, "JGB");
  assert.equal(coverage.aggregate_review.method, "human_editorial_review");
  const claims = JSON.parse(readFileSync(protectedPaths[1], "utf8"));
  assert.deepEqual(claims.claims.map((claim) => claim.independent_review_outcome.status), ["approved", "approved"]);
  assert.equal(claims.semantic_distinctness_review.reviewer.identity, "JGB");
  const profile = JSON.parse(readFileSync(protectedPaths[3], "utf8"));
  assert.equal(profile.independent_approval.reviewer.identity, "JGB");
  assert.equal(profile.thread_exception.independent_approval.reviewer.identity, "JGB");
  const afterFirst = Object.fromEntries(protectedPaths.map((path) => [path, readFileSync(path, "utf8")]));

  const second = applyGapReviewDecision({
    bookRoot,
    request,
    decision,
    receiptPath,
    now: new Date("2026-09-01T14:00:00.000Z"),
  });
  assert.equal(second.status, "existing");
  for (const path of protectedPaths) assert.equal(readFileSync(path, "utf8"), afterFirst[path]);
});

test("applyGapReviewDecision restores every canonical file when receipt persistence fails", () => {
  const bookRoot = fixture();
  const reviewer = {
    identity: "JGB",
    role: "independent human editorial reviewer",
    github_login: "aalps-dev",
    github_user_id: 150200245,
    notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
  };
  const request = prepareGapReviewRequest({bookRoot, reviewer});
  const decision = approvedDecision(request);
  const protectedPaths = ["coverage-ledger.json", "claim-ledger.json", "thread-skeleton.json", "book-profile.json"]
    .map((name) => join(bookRoot, "book-build", name));
  const before = Object.fromEntries(protectedPaths.map((path) => [path, readFileSync(path, "utf8")]));
  const blockedParent = join(bookRoot, "book-build", "blocked-receipt-parent");
  writeFileSync(blockedParent, "not a directory\n");

  assert.throws(
    () => applyGapReviewDecision({
      bookRoot,
      request,
      decision,
      receiptPath: join(blockedParent, "receipt.json"),
      now: new Date("2026-09-01T13:00:00.000Z"),
    }),
    /receipt|ENOTDIR|not a directory/iu,
  );
  for (const path of protectedPaths) assert.equal(readFileSync(path, "utf8"), before[path]);
});

test("createGapReviewDecisionTemplate is complete, pending, and non-authoritative", () => {
  const bookRoot = fixture();
  const request = prepareGapReviewRequest({
    bookRoot,
    reviewer: {
      identity: "JGB",
      role: "independent human editorial reviewer",
      github_login: "aalps-dev",
      github_user_id: 150200245,
      notion_user_id: "346d872b-594c-8111-ae52-0002e9152e4a",
    },
  });

  const template = createGapReviewDecisionTemplate(request);
  assert.equal(template.decision, null);
  assert.equal(template.reviewed_at, null);
  assert.equal(template.rationale, null);
  assert.deepEqual(template.unit_reviews.map((item) => item.source_unit_id), request.review_scope.source_units);
  assert.deepEqual(template.claim_reviews.map((item) => item.claim_id), request.review_scope.claims);
  assert.deepEqual(template.checks.map((item) => item.contract_id), request.required_checks);
  assert.ok(template.checks.every((item) => item.status === "pending" && item.rationale === null));
  assert.ok(template.unit_reviews.every((item) => item.status === "pending" && item.rationale === null));
  assert.deepEqual(template.findings, []);
  assert.deepEqual(template.attestation, {
    personally_reviewed_private_source: false,
    personally_reviewed_complete_dossier: false,
    judgment_not_delegated: false,
  });
});

test("CLI prepare writes mode-0600 immutable request and decision template", () => {
  const bookRoot = fixture();
  const reviewRoot = join(bookRoot, "book-build", "reviews");
  const requestPath = join(reviewRoot, "jgb-gap-review-request.json");
  const decisionPath = join(reviewRoot, "jgb-gap-review-decision.json");
  const args = [
    "scripts/booklib/independent-review.mjs", "prepare",
    "--book", bookRoot,
    "--stage", "gap",
    "--reviewer-name", "JGB",
    "--reviewer-role", "independent human editorial reviewer",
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
  const requestBytes = readFileSync(requestPath, "utf8");
  const decisionBytes = readFileSync(decisionPath, "utf8");
  const second = spawnSync(process.execPath, args, {cwd: process.cwd(), encoding: "utf8"});
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(requestPath, "utf8"), requestBytes);
  assert.equal(readFileSync(decisionPath, "utf8"), decisionBytes);

  writeFileSync(decisionPath, `${decisionBytes.trim()} changed by reviewer\n`);
  const refused = spawnSync(process.execPath, args, {cwd: process.cwd(), encoding: "utf8"});
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /refuse overwrite.*decision/iu);
});
