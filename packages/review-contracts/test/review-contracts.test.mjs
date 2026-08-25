import assert from "node:assert/strict";
import test from "node:test";

async function subject() {
  try {
    return await import("../src/index.mjs");
  } catch (error) {
    assert.fail(`shared review-contract implementation is missing: ${error.message}`);
  }
}

const policy = {
  schema_version: 2,
  kind: "review/policy",
  mode: "single_accountable_human_v2",
  presentation_id: "book-a",
  reviewer: {identity: "Human Reviewer", role: "accountable editor"},
  scope: ["graph-approved", "private-authoring-complete"],
  effective_at: "2026-08-25T00:00:00.000Z",
  authorization: {basis: "Owner-approved BookOps governance", reference: "conversation://review-policy"},
};

const legacyPolicy = {
  ...policy,
  schema_version: 1,
  mode: "single_accountable_human_v1",
  scope: ["gap-accepted", "graph-approved", "decoder-accepted", "private-authoring-complete", "release-eligible"],
};

test("canonical policy validation and hashing are deterministic", async () => {
  const {ACCOUNTABLE_HUMAN_GATES, ACCOUNTABLE_REVIEW_MODE, validateReviewPolicy, reviewPolicySha256} = await subject();
  assert.equal(ACCOUNTABLE_REVIEW_MODE, "single_accountable_human_v2");
  assert.deepEqual(ACCOUNTABLE_HUMAN_GATES, ["graph-approved", "private-authoring-complete"]);
  assert.deepEqual(validateReviewPolicy(policy), policy);
  assert.deepEqual(validateReviewPolicy(legacyPolicy), legacyPolicy);
  assert.match(reviewPolicySha256(policy), /^[a-f0-9]{64}$/u);
  assert.notEqual(reviewPolicySha256(policy), reviewPolicySha256(legacyPolicy));
  assert.equal(reviewPolicySha256(policy), reviewPolicySha256({
    reviewer: policy.reviewer,
    mode: policy.mode,
    schema_version: policy.schema_version,
    kind: policy.kind,
    scope: policy.scope,
    effective_at: policy.effective_at,
    presentation_id: policy.presentation_id,
    authorization: policy.authorization,
  }));
});

test("policy validation rejects synthetic identity, unsafe scope, and unknown fields", async () => {
  const {validateReviewPolicy} = await subject();
  for (const [label, value] of [
    ["synthetic identity", {...policy, reviewer: {identity: "Codex", role: "AI reviewer"}}],
    ["unknown gate", {...policy, scope: [...policy.scope, "rendered"]}],
    ["unsafe presentation", {...policy, presentation_id: "examples/book-a"}],
    ["duplicate scope", {...policy, scope: [...policy.scope, "gap-accepted"]}],
    ["unknown field", {...policy, extra: true}],
  ]) assert.throws(() => validateReviewPolicy(value), undefined, label);
});

const artifacts = {
  "book-build/coverage-ledger.json": {
    schema_version: 2,
    source_manifest_sha256: "a".repeat(64),
    source_fingerprint: "b".repeat(64),
    units: [{source_unit_id: "u1", reasoning: ["reason"], review_status: "mapped"}],
    aggregate_review: {status: "pending", reviewer: null},
  },
  "book-build/claim-ledger.json": {
    schema_version: 2,
    source_manifest_sha256: "a".repeat(64),
    source_fingerprint: "b".repeat(64),
    claims: [{claim_id: "C1", canonical_claim: "A claim", accountable_review_outcome: {status: "pending"}}],
    semantic_distinctness_review: {status: "pending"},
  },
  "book-build/thread-skeleton.json": {
    schema_version: 2,
    source_manifest_sha256: "a".repeat(64),
    source_fingerprint: "b".repeat(64),
    threads: [{thread_id: "T1", thread_name: "Root", approval_status: "candidate"}],
  },
  "book-build/book-profile.json": {
    schema_version: 2,
    source_manifest_sha256: "a".repeat(64),
    source_fingerprint: "b".repeat(64),
    adaptive_depth_rationale: "Source-responsive depth.",
    review_policy_sha256: "c".repeat(64),
    profile_fingerprint: "d".repeat(64),
    accountable_approval: {status: "pending"},
    thread_exception: {rationale: "Short source.", accountable_approval: {status: "pending"}},
  },
};

test("reviewable core ignores only declared review metadata", async () => {
  const {reviewableCoreSha256} = await subject();
  for (const [path, value] of Object.entries(artifacts)) {
    const baseline = reviewableCoreSha256(path, value);
    const reviewOnly = structuredClone(value);
    if (path.endsWith("coverage-ledger.json")) {
      reviewOnly.units[0].review_status = "accountably_reviewed";
      reviewOnly.aggregate_review = {status: "approved", reviewer: {identity: "Human Reviewer"}};
    } else if (path.endsWith("claim-ledger.json")) {
      reviewOnly.claims[0].accountable_review_outcome = {status: "approved"};
      reviewOnly.semantic_distinctness_review = {status: "approved"};
    } else if (path.endsWith("thread-skeleton.json")) {
      reviewOnly.threads[0].approval_status = "approved";
    } else {
      reviewOnly.review_policy_sha256 = "e".repeat(64);
      reviewOnly.profile_fingerprint = "f".repeat(64);
      reviewOnly.accountable_approval = {status: "approved"};
      reviewOnly.thread_exception.accountable_approval = {status: "approved"};
    }
    assert.equal(reviewableCoreSha256(path, reviewOnly), baseline, `${path} review metadata`);

    const semantic = structuredClone(value);
    if (path.endsWith("coverage-ledger.json")) semantic.units[0].reasoning = ["changed"];
    else if (path.endsWith("claim-ledger.json")) semantic.claims[0].canonical_claim = "Changed claim";
    else if (path.endsWith("thread-skeleton.json")) semantic.threads[0].thread_name = "Changed root";
    else semantic.adaptive_depth_rationale = "Changed rationale.";
    assert.notEqual(reviewableCoreSha256(path, semantic), baseline, `${path} semantic content`);
  }
});

test("reviewable core fails closed on unknown artifacts and record shapes", async () => {
  const {reviewableCoreSha256} = await subject();
  assert.throws(() => reviewableCoreSha256("book-build/unknown.json", {}), /unsupported reviewable artifact/i);
  assert.throws(() => reviewableCoreSha256("book-build/claim-ledger.json", []), /record/i);
});
