// ABOUTME: Prepares, validates, and applies private hash-bound independent book reviews.
// ABOUTME: Keeps human judgment separate from deterministic approval projection.

import {createHash} from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import {basename, dirname, join, relative, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const REVIEW_HASH_PATHS = {
  source_manifest: "source-manifest.json",
  source_unit_map: "source-unit-map.json",
  coverage_ledger: "coverage-ledger.json",
  claim_ledger: "claim-ledger.json",
  thread_skeleton: "thread-skeleton.json",
  visual_inventory: "visual-inventory.json",
};

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function sha256Bytes(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function sha256File(path) {
  return sha256Bytes(readFileSync(path));
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

function sha256Object(value) {
  return sha256Bytes(JSON.stringify(canonical(value)));
}

function jsonBytes(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sortedUnique(values) {
  return [...new Set(values)].sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
}

function meaningful(value) {
  return typeof value === "string" && value.trim().length >= 16;
}

function nonblank(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function same(left, right) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

function validateReviewItems({items, expectedIds, idKey, label, approved, errors}) {
  if (!Array.isArray(items)) {
    errors.push(`${label} must be an array`);
    return;
  }
  const ids = items.map((item) => item?.[idKey]);
  if (!same(sortedUnique(ids), sortedUnique(expectedIds)) || ids.length !== expectedIds.length) {
    errors.push(`${label} must review every exact current identity once`);
  }
  for (const item of items) {
    for (const key of Object.keys(item ?? {})) {
      if (![idKey, "status", "rationale"].includes(key)) errors.push(`${label} ${item?.[idKey]} has unknown field ${key}`);
    }
    if (!expectedIds.includes(item?.[idKey])) errors.push(`${label} contains unknown ${idKey} ${item?.[idKey]}`);
    if (!["accepted", "changes_requested"].includes(item?.status)) {
      errors.push(`${label} ${item?.[idKey]} has invalid status`);
    }
    if (approved && item?.status !== "accepted") errors.push(`${label} ${item?.[idKey]} is not accepted`);
    if (!meaningful(item?.rationale)) errors.push(`${label} ${item?.[idKey]} requires a meaningful rationale`);
  }
}

export function prepareGapReviewRequest({bookRoot, reviewer}) {
  const root = resolve(bookRoot);
  const build = join(root, "book-build");
  const meta = readJson(join(root, "meta.json"));
  const sourceManifest = readJson(join(build, "source-manifest.json"));
  const coverageLedger = readJson(join(build, "coverage-ledger.json"));
  const claimLedger = readJson(join(build, "claim-ledger.json"));
  const conceptInventory = readJson(join(build, "concept-inventory.json"));
  const threadSkeleton = readJson(join(build, "thread-skeleton.json"));
  const visualInventory = readJson(join(build, "visual-inventory.json"));
  const bookProfile = readJson(join(build, "book-profile.json"));
  const reviewerFields = ["identity", "role", "github_login", "github_user_id", "notion_user_id"];
  const unknownReviewerFields = Object.keys(reviewer ?? {}).filter((key) => !reviewerFields.includes(key));
  if (unknownReviewerFields.length > 0) throw new Error(`reviewer has unknown field ${unknownReviewerFields[0]}`);
  if (!nonblank(reviewer?.identity) || !meaningful(reviewer?.role)
    || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/u.test(reviewer?.github_login ?? "")
    || !Number.isSafeInteger(reviewer?.github_user_id) || reviewer.github_user_id <= 0
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(reviewer?.notion_user_id ?? "")) {
    throw new Error("reviewer identity, role, GitHub account, and Notion user must be complete");
  }
  if (reviewer.identity === bookProfile.editorial_approval?.reviewer?.identity) {
    throw new Error("reviewer must be a different real human from the lead editor");
  }

  const reviewedArtifactHashes = Object.fromEntries(
    Object.entries(REVIEW_HASH_PATHS).map(([name, relative]) => [name, sha256File(join(build, relative))]),
  );
  reviewedArtifactHashes.image_manifest = sha256File(join(root, "image-manifest.json"));
  reviewedArtifactHashes.profile_fingerprint = bookProfile.profile_fingerprint;

  const request = {
    schema_version: 1,
    kind: "infinity-notes-independent-review-request",
    stage: "gap",
    book_id: meta.id,
    source_manifest_sha256: sha256File(join(build, "source-manifest.json")),
    source_fingerprint: sourceManifest.source_fingerprint ?? sourceManifest.corpus_sha256
      ?? sourceManifest.normalized_source?.corpus_sha256 ?? null,
    review_not_before: bookProfile.generated_at,
    lead_editor: bookProfile.editorial_approval?.reviewer ?? null,
    reviewer: canonical(reviewer),
    reviewed_artifact_hashes: canonical(reviewedArtifactHashes),
    dossier_hashes: {
      book_profile: sha256File(join(build, "book-profile.json")),
      chapter_map: sha256File(join(build, "chapter-map.md")),
      concept_inventory: sha256File(join(build, "concept-inventory.json")),
      pass1_reading_notes: sha256File(join(build, "pass1-reading-notes.md")),
    },
    review_scope: {
      source_units: sortedUnique((coverageLedger.units ?? []).map((unit) => unit.source_unit_id)),
      claims: sortedUnique((claimLedger.claims ?? []).map((claim) => claim.claim_id)),
      concepts: sortedUnique((conceptInventory.concepts ?? conceptInventory.records ?? []).map((concept) => concept.concept_id)),
      threads: sortedUnique((threadSkeleton.threads ?? []).map((thread) => thread.thread_id)),
      visuals: sortedUnique((visualInventory.candidates ?? []).map((visual) => visual.visual_id)),
    },
    required_checks: [
      "BOOK-MAP-01",
      "BOOK-LEDGER-01",
      "BOOK-DEPTH-01",
      "BOOK-VISUAL-01",
      "BOOK-GAP-01",
      "BOOK-REVIEW-SEPARATION-01",
    ],
  };
  return {...request, request_sha256: sha256Object(request)};
}

export function validateGapReviewDecision({bookRoot, request, decision, now = new Date()}) {
  const errors = [];
  const allowedDecisionFields = [
    "schema_version", "kind", "stage", "book_id", "request_sha256", "reviewer",
    "reviewed_at", "decision", "rationale", "reviewed_artifact_hashes", "attestation",
    "checks", "unit_reviews", "claim_reviews", "concept_reviews", "thread_reviews",
    "visual_reviews", "findings", "recording",
  ];
  for (const key of Object.keys(decision ?? {})) {
    if (!allowedDecisionFields.includes(key)) errors.push(`unknown decision field ${key}`);
  }
  const requestBody = Object.fromEntries(Object.entries(request ?? {}).filter(([key]) => key !== "request_sha256"));
  if (request?.request_sha256 !== sha256Object(requestBody)) errors.push("request_sha256 does not bind the request");
  const current = prepareGapReviewRequest({bookRoot, reviewer: request?.reviewer});
  if (!same(request, current)) errors.push("review request is stale relative to the current dossier");
  if (decision?.schema_version !== 1 || decision?.kind !== "infinity-notes-independent-review-decision") {
    errors.push("decision schema and kind must match the independent-review contract");
  }
  if (decision?.stage !== "gap" || decision?.book_id !== request?.book_id) {
    errors.push("decision stage and book must match the request");
  }
  if (decision?.request_sha256 !== request?.request_sha256) errors.push("decision request_sha256 mismatch");
  if (!same(decision?.reviewer, request?.reviewer)) errors.push("decision reviewer identity mismatch");
  if (decision?.reviewer?.identity === request?.lead_editor?.identity) {
    errors.push("independent reviewer must differ from the lead editor");
  }
  const reviewedAt = Date.parse(decision?.reviewed_at);
  if (!Number.isFinite(reviewedAt) || reviewedAt > now.getTime()) {
    errors.push("reviewed_at must be a valid non-future timestamp");
  } else if (!Number.isFinite(Date.parse(request?.review_not_before))
    || reviewedAt < Date.parse(request.review_not_before)) {
    errors.push("reviewed_at is stale relative to the reviewed dossier");
  }
  if (!["approved", "changes_requested"].includes(decision?.decision)) errors.push("decision must be approved or changes_requested");
  if (!meaningful(decision?.rationale)) errors.push("decision requires a meaningful rationale");
  if (!same(decision?.reviewed_artifact_hashes, request?.reviewed_artifact_hashes)) {
    errors.push("decision reviewed_artifact_hashes mismatch");
  }
  if (decision?.recording !== undefined) {
    const allowedRecordingFields = ["entry_method", "recorded_by", "authorization_evidence", "attestation"];
    for (const key of Object.keys(decision.recording ?? {})) {
      if (!allowedRecordingFields.includes(key)) errors.push(`unknown recording field ${key}`);
    }
    if (decision.recording?.entry_method !== "authorized_proxy_transcription") {
      errors.push("recording entry_method must be authorized_proxy_transcription");
    }
    const recorder = decision.recording?.recorded_by;
    const allowedRecorderFields = ["identity", "role", "notion_user_id"];
    for (const key of Object.keys(recorder ?? {})) {
      if (!allowedRecorderFields.includes(key)) errors.push(`unknown recorded_by field ${key}`);
    }
    if (!nonblank(recorder?.identity) || !meaningful(recorder?.role)
      || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(recorder?.notion_user_id ?? "")) {
      errors.push("recording recorded_by identity, role, and Notion user are required");
    }
    if (recorder?.identity === decision?.reviewer?.identity) {
      errors.push("authorized recorder must be distinct from the reviewer");
    }
    if (!meaningful(decision.recording?.authorization_evidence)) {
      errors.push("recording authorization_evidence is required");
    }
    if (!meaningful(decision.recording?.attestation)) {
      errors.push("recording attestation is required");
    }
  }
  const allowedAttestationFields = [
    "personally_reviewed_private_source",
    "personally_reviewed_complete_dossier",
    "judgment_not_delegated",
  ];
  for (const key of Object.keys(decision?.attestation ?? {})) {
    if (!allowedAttestationFields.includes(key)) errors.push(`unknown attestation field ${key}`);
  }
  for (const field of ["personally_reviewed_private_source", "personally_reviewed_complete_dossier", "judgment_not_delegated"]) {
    if (decision?.attestation?.[field] !== true) errors.push(`decision attestation ${field} must be true`);
  }

  const checks = Array.isArray(decision?.checks) ? decision.checks : [];
  const checkIds = checks.map((check) => check?.contract_id);
  if (!same(sortedUnique(checkIds), sortedUnique(request?.required_checks ?? [])) || checkIds.length !== request?.required_checks?.length) {
    errors.push("decision checks must cover every exact required contract once");
  }
  for (const check of checks) {
    if (!["passed", "failed"].includes(check?.status)) errors.push(`check ${check?.contract_id} has invalid status`);
    if (decision?.decision === "approved" && check?.status !== "passed") errors.push(`check ${check?.contract_id} did not pass`);
    if (!meaningful(check?.rationale)) errors.push(`check ${check?.contract_id} requires a meaningful rationale`);
  }

  const approved = decision?.decision === "approved";
  validateReviewItems({items: decision?.unit_reviews, expectedIds: request?.review_scope?.source_units ?? [], idKey: "source_unit_id", label: "unit_reviews", approved, errors});
  validateReviewItems({items: decision?.claim_reviews, expectedIds: request?.review_scope?.claims ?? [], idKey: "claim_id", label: "claim_reviews", approved, errors});
  validateReviewItems({items: decision?.concept_reviews, expectedIds: request?.review_scope?.concepts ?? [], idKey: "concept_id", label: "concept_reviews", approved, errors});
  validateReviewItems({items: decision?.thread_reviews, expectedIds: request?.review_scope?.threads ?? [], idKey: "thread_id", label: "thread_reviews", approved, errors});
  validateReviewItems({items: decision?.visual_reviews, expectedIds: request?.review_scope?.visuals ?? [], idKey: "visual_id", label: "visual_reviews", approved, errors});

  if (!Array.isArray(decision?.findings)) errors.push("findings must be an array");
  const findings = Array.isArray(decision?.findings) ? decision.findings : [];
  const findingIds = new Set();
  const allowedFindingFields = [
    "finding_id", "contract_id", "severity", "affected_artifacts", "description",
    "consequence", "required_action", "status",
  ];
  const knownArtifacts = [...Object.keys(request?.reviewed_artifact_hashes ?? {}), ...Object.keys(request?.dossier_hashes ?? {})];
  for (const finding of findings) {
    const label = finding?.finding_id ?? "unnamed finding";
    for (const key of Object.keys(finding ?? {})) {
      if (!allowedFindingFields.includes(key)) errors.push(`${label} has unknown field ${key}`);
    }
    if (!meaningful(finding?.finding_id)) errors.push(`${label} requires a meaningful finding_id`);
    if (findingIds.has(finding?.finding_id)) errors.push(`${label} is duplicated`);
    findingIds.add(finding?.finding_id);
    if (!(request?.required_checks ?? []).includes(finding?.contract_id)) errors.push(`${label} has unrecognized contract_id`);
    if (!["material", "advisory"].includes(finding?.severity)) errors.push(`${label} has invalid severity`);
    if (!["open", "resolved"].includes(finding?.status)) errors.push(`${label} has invalid status`);
    if (!Array.isArray(finding?.affected_artifacts) || finding.affected_artifacts.length === 0
      || finding.affected_artifacts.some((artifact) => !knownArtifacts.includes(artifact))) {
      errors.push(`${label} must name known affected_artifacts`);
    }
    for (const field of ["description", "consequence", "required_action"]) {
      if (!meaningful(finding?.[field])) errors.push(`${label} requires a meaningful ${field}`);
    }
  }
  const materialOpen = findings.filter((finding) => finding?.severity === "material" && finding?.status === "open").length;
  const advisoryOpen = findings.filter((finding) => finding?.severity === "advisory" && finding?.status === "open").length;
  if (approved && materialOpen > 0) errors.push("approved decision cannot contain an open material finding");
  const requestedChange = checks.some((check) => check?.status === "failed")
    || [decision?.unit_reviews, decision?.claim_reviews, decision?.concept_reviews, decision?.thread_reviews, decision?.visual_reviews]
      .some((items) => Array.isArray(items) && items.some((item) => item?.status === "changes_requested"))
    || materialOpen > 0;
  if (decision?.decision === "changes_requested" && !requestedChange) {
    errors.push("changes_requested must identify at least one requested change");
  }

  if (errors.length > 0) throw new Error(`independent review decision invalid:\n- ${errors.join("\n- ")}`);
  const result = {
    status: decision.decision,
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: request.reviewer,
    findings: {material_open: materialOpen, advisory_open: advisoryOpen},
  };
  if (decision.recording) result.recording = decision.recording;
  return result;
}

export function applyGapReviewDecision({bookRoot, request, decision, receiptPath, now = new Date()}) {
  const root = resolve(bookRoot);
  const build = join(root, "book-build");
  const resolvedReceipt = resolve(receiptPath);
  const decisionSha256 = sha256Object(decision);
  if (existsSync(resolvedReceipt)) {
    const receipt = readJson(resolvedReceipt);
    if (receipt.request_sha256 !== request?.request_sha256 || receipt.decision_sha256 !== decisionSha256) {
      throw new Error("existing review application receipt belongs to different evidence");
    }
    for (const [name, expected] of Object.entries(receipt.after_file_sha256 ?? {})) {
      const path = join(build, name);
      if (!existsSync(path) || sha256File(path) !== expected) {
        throw new Error(`existing review application drifted at ${name}`);
      }
    }
    return {...receipt, status: "existing"};
  }

  const validation = validateGapReviewDecision({bookRoot: root, request, decision, now});
  if (validation.status !== "approved") {
    throw new Error("independent review decision is changes_requested; canonical artifacts were not modified");
  }

  const fileNames = ["coverage-ledger.json", "claim-ledger.json", "thread-skeleton.json", "book-profile.json"];
  const paths = Object.fromEntries(fileNames.map((name) => [name, join(build, name)]));
  const beforeBytes = Object.fromEntries(fileNames.map((name) => [name, readFileSync(paths[name], "utf8")]));
  const coverage = JSON.parse(beforeBytes["coverage-ledger.json"]);
  const claims = JSON.parse(beforeBytes["claim-ledger.json"]);
  const threads = JSON.parse(beforeBytes["thread-skeleton.json"]);
  const profile = JSON.parse(beforeBytes["book-profile.json"]);
  const approvalReviewer = {identity: request.reviewer.identity, role: request.reviewer.role};

  for (const unit of coverage.units) unit.review_status = "independently_reviewed";
  coverage.aggregate_review = {
    status: "approved",
    method: "human_editorial_review",
    reviewer: approvalReviewer,
    reviewed_at: decision.reviewed_at,
    rationale: decision.rationale,
  };

  const claimReviews = new Map(decision.claim_reviews.map((item) => [item.claim_id, item]));
  for (const claim of claims.claims) {
    claim.independent_review_outcome = {
      status: "approved",
      reviewer: approvalReviewer,
      reviewed_at: decision.reviewed_at,
      rationale: claimReviews.get(claim.claim_id).rationale,
    };
  }
  const distinctnessCheck = decision.checks.find((check) => check.contract_id === "BOOK-DEPTH-01");
  claims.semantic_distinctness_review = {
    status: "approved",
    method: "human_editorial_review",
    reviewer: approvalReviewer,
    reviewed_at: decision.reviewed_at,
    rationale: distinctnessCheck.rationale,
  };

  for (const thread of threads.threads) thread.approval_status = "approved";

  const nextBytes = {
    "coverage-ledger.json": jsonBytes(coverage),
    "claim-ledger.json": jsonBytes(claims),
    "thread-skeleton.json": jsonBytes(threads),
  };
  const reviewedArtifactHashes = {
    source_manifest: sha256File(join(build, "source-manifest.json")),
    source_unit_map: sha256File(join(build, "source-unit-map.json")),
    coverage_ledger: sha256Bytes(nextBytes["coverage-ledger.json"]),
    claim_ledger: sha256Bytes(nextBytes["claim-ledger.json"]),
    thread_skeleton: sha256Bytes(nextBytes["thread-skeleton.json"]),
    visual_inventory: sha256File(join(build, "visual-inventory.json")),
    image_manifest: sha256File(join(root, "image-manifest.json")),
    profile_fingerprint: profile.profile_fingerprint,
  };
  if (profile.editorial_approval?.status === "approved") {
    profile.editorial_approval.reviewed_artifact_hashes = structuredClone(reviewedArtifactHashes);
  }
  profile.independent_approval = {
    status: "approved",
    reviewer: approvalReviewer,
    reviewed_at: decision.reviewed_at,
    rationale: decision.rationale,
    reviewed_artifact_hashes: structuredClone(reviewedArtifactHashes),
  };
  if (profile.thread_exception) {
    profile.thread_exception.independent_approval = {
      status: "approved",
      reviewer: approvalReviewer,
      reviewed_at: decision.reviewed_at,
      rationale: distinctnessCheck.rationale,
      reviewed_artifact_hashes: structuredClone(reviewedArtifactHashes),
    };
  }
  nextBytes["book-profile.json"] = jsonBytes(profile);

  const checkpoint = join(build, "reviews", "checkpoints", request.request_sha256);
  mkdirSync(checkpoint, {recursive: true, mode: 0o700});
  for (const name of fileNames) {
    const saved = join(checkpoint, name);
    if (!existsSync(saved)) {
      copyFileSync(paths[name], saved);
      chmodSync(saved, 0o600);
    }
  }

  const tempPaths = {};
  try {
    for (const name of fileNames) {
      const path = paths[name];
      const temp = `${path}.review-${request.request_sha256}.tmp`;
      tempPaths[name] = temp;
      writeFileSync(temp, nextBytes[name], {mode: statSync(path).mode & 0o777});
    }
    for (const name of fileNames) renameSync(tempPaths[name], paths[name]);
  } catch (error) {
    for (const name of fileNames) {
      const saved = join(checkpoint, name);
      if (existsSync(saved)) copyFileSync(saved, paths[name]);
      if (tempPaths[name] && existsSync(tempPaths[name])) unlinkSync(tempPaths[name]);
    }
    throw new Error(`independent review application failed and prior bytes were restored: ${error.message}`);
  }

  const receipt = {
    schema_version: 1,
    kind: "infinity-notes-independent-review-application",
    status: "applied",
    stage: "gap",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    decision_sha256: decisionSha256,
    reviewer: request.reviewer,
    recording: decision.recording ?? {entry_method: "reviewer_direct"},
    applied_at: now.toISOString(),
    checkpoint: relative(build, checkpoint),
    before_file_sha256: Object.fromEntries(fileNames.map((name) => [name, sha256Bytes(beforeBytes[name])])),
    after_file_sha256: Object.fromEntries(fileNames.map((name) => [name, sha256File(paths[name])])),
    changed_fields: [
      "coverage-ledger.json: units[*].review_status",
      "coverage-ledger.json: aggregate_review",
      "claim-ledger.json: claims[*].independent_review_outcome",
      "claim-ledger.json: semantic_distinctness_review",
      "thread-skeleton.json: threads[*].approval_status",
      "book-profile.json: editorial_approval.reviewed_artifact_hashes",
      "book-profile.json: independent_approval",
      "book-profile.json: thread_exception.independent_approval",
    ],
  };
  const receiptTemp = join(dirname(resolvedReceipt), `.${basename(resolvedReceipt)}.${request.request_sha256}.tmp`);
  try {
    mkdirSync(dirname(resolvedReceipt), {recursive: true, mode: 0o700});
    writeFileSync(receiptTemp, jsonBytes(receipt), {mode: 0o600});
    chmodSync(receiptTemp, 0o600);
    renameSync(receiptTemp, resolvedReceipt);
    chmodSync(resolvedReceipt, 0o600);
  } catch (error) {
    for (const name of fileNames) copyFileSync(join(checkpoint, name), paths[name]);
    if (existsSync(receiptTemp)) unlinkSync(receiptTemp);
    throw new Error(`independent review receipt failed and prior bytes were restored: ${error.message}`);
  }
  return receipt;
}

export function createGapReviewDecisionTemplate(request) {
  const pendingItems = (ids, key) => ids.map((id) => ({[key]: id, status: "pending", rationale: null}));
  return {
    schema_version: 1,
    kind: "infinity-notes-independent-review-decision",
    stage: "gap",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: structuredClone(request.reviewer),
    reviewed_at: null,
    decision: null,
    rationale: null,
    reviewed_artifact_hashes: structuredClone(request.reviewed_artifact_hashes),
    attestation: {
      personally_reviewed_private_source: false,
      personally_reviewed_complete_dossier: false,
      judgment_not_delegated: false,
    },
    checks: request.required_checks.map((contract_id) => ({contract_id, status: "pending", rationale: null})),
    unit_reviews: pendingItems(request.review_scope.source_units, "source_unit_id"),
    claim_reviews: pendingItems(request.review_scope.claims, "claim_id"),
    concept_reviews: pendingItems(request.review_scope.concepts, "concept_id"),
    thread_reviews: pendingItems(request.review_scope.threads, "thread_id"),
    visual_reviews: pendingItems(request.review_scope.visuals, "visual_id"),
    findings: [],
  };
}

function parseCli(argv) {
  const [command, ...rest] = argv;
  if (!["prepare", "validate", "apply"].includes(command)) {
    throw new Error("usage: independent-review.mjs <prepare|validate|apply> [options]");
  }
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index];
    const value = rest[index + 1];
    if (!flag?.startsWith("--") || value === undefined) throw new Error(`missing value for ${flag ?? "option"}`);
    const key = flag.slice(2).replaceAll("-", "_");
    if (Object.hasOwn(options, key)) throw new Error(`duplicate option ${flag}`);
    options[key] = value;
  }
  return {command, options};
}

function writePrivateImmutable(path, value, label) {
  const resolved = resolve(path);
  const bytes = jsonBytes(value);
  if (existsSync(resolved)) {
    if (readFileSync(resolved, "utf8") !== bytes) throw new Error(`refuse overwrite existing ${label}`);
    chmodSync(resolved, 0o600);
    return "unchanged";
  }
  mkdirSync(dirname(resolved), {recursive: true, mode: 0o700});
  const temp = join(dirname(resolved), `.${basename(resolved)}.${process.pid}.tmp`);
  try {
    writeFileSync(temp, bytes, {flag: "wx", mode: 0o600});
    chmodSync(temp, 0o600);
    renameSync(temp, resolved);
    chmodSync(resolved, 0o600);
  } catch (error) {
    if (existsSync(temp)) unlinkSync(temp);
    throw error;
  }
  return "created";
}

async function main(argv) {
  const {command, options} = parseCli(argv);
  if (command === "prepare") {
    if (options.stage !== "gap") throw new Error("prepare currently supports only --stage gap");
    for (const key of [
      "book", "reviewer_name", "reviewer_role", "reviewer_account", "reviewer_github_id",
      "reviewer_notion_id", "output", "decision_output",
    ]) {
      if (!options[key]) throw new Error(`prepare requires --${key.replaceAll("_", "-")}`);
    }
    const request = prepareGapReviewRequest({
      bookRoot: options.book,
      reviewer: {
        identity: options.reviewer_name,
        role: options.reviewer_role,
        github_login: options.reviewer_account,
        github_user_id: Number(options.reviewer_github_id),
        notion_user_id: options.reviewer_notion_id,
      },
    });
    const decision = createGapReviewDecisionTemplate(request);
    const requestStatus = writePrivateImmutable(options.output, request, "review request");
    const decisionStatus = writePrivateImmutable(options.decision_output, decision, "review decision");
    process.stdout.write(`${JSON.stringify({status: "prepared", request_sha256: request.request_sha256, request: requestStatus, decision: decisionStatus})}\n`);
    return;
  }

  for (const key of ["book", "request", "decision"]) {
    if (!options[key]) throw new Error(`${command} requires --${key}`);
  }
  const request = readJson(resolve(options.request));
  const decision = readJson(resolve(options.decision));
  if (command === "validate") {
    const result = validateGapReviewDecision({bookRoot: options.book, request, decision});
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  if (!options.receipt) throw new Error("apply requires --receipt");
  const result = applyGapReviewDecision({
    bookRoot: options.book,
    request,
    decision,
    receiptPath: options.receipt,
  });
  process.stdout.write(`${JSON.stringify({status: result.status, request_sha256: result.request_sha256, decision_sha256: result.decision_sha256})}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
