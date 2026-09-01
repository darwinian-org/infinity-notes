// ABOUTME: Prepares, validates, and applies private human decoder reviews.
// ABOUTME: Binds every rubric score to exact section and rendered-note hashes.

import {createHash} from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import {basename, dirname, join, relative, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const DIMENSIONS = {
  concept: ["definition", "operation", "source_grounding", "boundaries", "book_role"],
  thread: ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"],
};

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function sha256File(path) {
  return sha256(readFileSync(path));
}

function sha256Object(value) {
  return sha256(JSON.stringify(canonical(value)));
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function same(left, right) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

function meaningful(value) {
  return typeof value === "string" && value.trim().length >= 16;
}

function validateReviewer(reviewer, leadIdentity) {
  const fields = ["identity", "role", "github_login", "github_user_id", "notion_user_id"];
  const unknown = Object.keys(reviewer ?? {}).filter((key) => !fields.includes(key));
  if (unknown.length > 0) throw new Error(`reviewer has unknown field ${unknown[0]}`);
  if (typeof reviewer?.identity !== "string" || reviewer.identity.trim().length === 0
    || typeof reviewer?.role !== "string" || reviewer.role.trim().length < 16
    || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/u.test(reviewer?.github_login ?? "")
    || !Number.isSafeInteger(reviewer?.github_user_id) || reviewer.github_user_id <= 0
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(reviewer?.notion_user_id ?? "")) {
    throw new Error("reviewer identity, role, GitHub account, and Notion user must be complete");
  }
  if (reviewer.identity === leadIdentity) throw new Error("decoder reviewer must be a different real human from the lead editor");
}

export function prepareDecoderReviewRequest({bookRoot, reviewer}) {
  const root = resolve(bookRoot);
  const build = join(root, "book-build");
  const sections = join(build, "sections");
  const meta = readJson(join(root, "meta.json"));
  const profile = readJson(join(build, "book-profile.json"));
  const leadEditor = profile.editorial_approval?.reviewer ?? null;
  validateReviewer(reviewer, leadEditor?.identity);

  const sectionFiles = readdirSync(sections)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => left.localeCompare(right, "en"));
  const sectionHash = createHash("sha256");
  const notes = [];
  let newestMtime = statSync(join(build, "validation-report.json")).mtimeMs;
  for (const name of sectionFiles) {
    const path = join(sections, name);
    const bytes = readFileSync(path);
    sectionHash.update(name).update("\0").update(bytes).update("\0");
    newestMtime = Math.max(newestMtime, statSync(path).mtimeMs);
    const section = JSON.parse(bytes.toString("utf8"));
    for (const concept of section.concepts ?? []) {
      const relativePath = `concepts/${concept.name}.md`;
      const notePath = join(root, "notes", relativePath);
      newestMtime = Math.max(newestMtime, statSync(notePath).mtimeMs);
      notes.push({
        kind: "concept",
        id: concept.concept_id,
        name: concept.name,
        path: relativePath,
        note_sha256: sha256File(notePath),
        dimensions: DIMENSIONS.concept,
      });
    }
    for (const thread of section.threads ?? []) {
      const relativePath = `threads/${thread.name}.md`;
      const notePath = join(root, "notes", relativePath);
      newestMtime = Math.max(newestMtime, statSync(notePath).mtimeMs);
      notes.push({
        kind: "thread",
        id: thread.claim_id,
        name: thread.name,
        path: relativePath,
        note_sha256: sha256File(notePath),
        dimensions: DIMENSIONS.thread,
      });
    }
  }
  notes.sort((left, right) => {
    const kind = left.kind.localeCompare(right.kind, "en");
    return kind || left.id.localeCompare(right.id, "en");
  });
  const identities = notes.map((note) => `${note.kind}:${note.id}`);
  if (new Set(identities).size !== identities.length) throw new Error("decoder request contains duplicate note identities");
  const request = {
    schema_version: 1,
    kind: "infinity-notes-independent-review-request",
    stage: "decoder",
    book_id: meta.id,
    lead_editor: leadEditor,
    reviewer: canonical(reviewer),
    review_not_before: new Date(newestMtime).toISOString(),
    section_records_sha256: sectionHash.digest("hex"),
    validation_report_sha256: sha256File(join(build, "validation-report.json")),
    review_scope: {notes},
  };
  return {...request, request_sha256: sha256Object(request)};
}

export function createDecoderReviewTemplate(request) {
  return {
    schema_version: 1,
    kind: "infinity-notes-independent-review-decision",
    stage: "decoder",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: structuredClone(request.reviewer),
    reviewed_at: null,
    decision: null,
    rationale: null,
    attestation: {
      read_every_note_in_full: false,
      checked_source_grounding: false,
      checked_paraphrase_and_visual_substitutes: false,
      judgment_not_delegated: false,
    },
    notes: request.review_scope.notes.map((note) => ({
      kind: note.kind,
      id: note.id,
      name: note.name,
      path: note.path,
      note_sha256: note.note_sha256,
      disposition: null,
      dimensions: note.dimensions.map((dimension) => ({dimension, score: null, rationale: null})),
    })),
    findings: [],
  };
}

function validateRecording(recording, reviewer, errors) {
  if (recording === undefined) return;
  const fields = ["entry_method", "recorded_by", "authorization_evidence", "attestation"];
  for (const key of Object.keys(recording ?? {})) if (!fields.includes(key)) errors.push(`unknown recording field ${key}`);
  if (recording?.entry_method !== "authorized_proxy_transcription") {
    errors.push("recording entry_method must be authorized_proxy_transcription");
  }
  const recorder = recording?.recorded_by;
  const recorderFields = ["identity", "role", "notion_user_id"];
  for (const key of Object.keys(recorder ?? {})) if (!recorderFields.includes(key)) errors.push(`unknown recorded_by field ${key}`);
  if (typeof recorder?.identity !== "string" || recorder.identity.trim().length === 0
    || !meaningful(recorder?.role)
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(recorder?.notion_user_id ?? "")) {
    errors.push("recording recorded_by identity, role, and Notion user are required");
  }
  if (recorder?.identity === reviewer?.identity) errors.push("authorized recorder must be distinct from decoder reviewer");
  if (!meaningful(recording?.authorization_evidence)) errors.push("recording authorization_evidence is required");
  if (!meaningful(recording?.attestation)) errors.push("recording attestation is required");
}

export function validateDecoderReviewDecision({bookRoot, request, decision, now = new Date()}) {
  const errors = [];
  const requestBody = Object.fromEntries(Object.entries(request ?? {}).filter(([key]) => key !== "request_sha256"));
  if (request?.request_sha256 !== sha256Object(requestBody)) errors.push("request_sha256 does not bind decoder request");
  const current = prepareDecoderReviewRequest({bookRoot, reviewer: request?.reviewer});
  if (!same(current, request)) errors.push("review request is stale relative to current rendered notes");
  const allowed = [
    "schema_version", "kind", "stage", "book_id", "request_sha256", "reviewer",
    "reviewed_at", "decision", "rationale", "attestation", "notes", "findings", "recording",
  ];
  for (const key of Object.keys(decision ?? {})) if (!allowed.includes(key)) errors.push(`unknown decoder decision field ${key}`);
  if (decision?.schema_version !== 1 || decision?.kind !== "infinity-notes-independent-review-decision"
    || decision?.stage !== "decoder" || decision?.book_id !== request?.book_id) {
    errors.push("decoder decision schema, stage, and book must match request");
  }
  if (decision?.request_sha256 !== request?.request_sha256) errors.push("decoder decision request_sha256 mismatch");
  if (!same(decision?.reviewer, request?.reviewer)) errors.push("decoder decision reviewer mismatch");
  if (decision?.reviewer?.identity === request?.lead_editor?.identity) errors.push("decoder reviewer must differ from lead editor");
  const reviewedAt = Date.parse(decision?.reviewed_at);
  if (!Number.isFinite(reviewedAt) || reviewedAt > now.getTime()) errors.push("reviewed_at must be valid and non-future");
  else if (reviewedAt < Date.parse(request?.review_not_before)) errors.push("reviewed_at is stale relative to rendered notes");
  if (!["approved", "changes_requested"].includes(decision?.decision)) errors.push("decoder decision must be approved or changes_requested");
  if (!meaningful(decision?.rationale)) errors.push("decoder decision requires a meaningful rationale");
  const attestationFields = [
    "read_every_note_in_full", "checked_source_grounding",
    "checked_paraphrase_and_visual_substitutes", "judgment_not_delegated",
  ];
  for (const key of Object.keys(decision?.attestation ?? {})) if (!attestationFields.includes(key)) errors.push(`unknown decoder attestation field ${key}`);
  for (const key of attestationFields) if (decision?.attestation?.[key] !== true) errors.push(`decoder attestation ${key} must be true`);
  validateRecording(decision?.recording, decision?.reviewer, errors);

  const expectedNotes = request?.review_scope?.notes ?? [];
  const actualNotes = Array.isArray(decision?.notes) ? decision.notes : [];
  if (!Array.isArray(decision?.notes) || actualNotes.length !== expectedNotes.length) {
    errors.push("decoder decision must review every exact note once");
  }
  const expectedByIdentity = new Map(expectedNotes.map((note) => [`${note.kind}:${note.id}`, note]));
  const seen = new Set();
  let accepted = 0;
  let needsRepair = 0;
  for (const note of actualNotes) {
    const identity = `${note?.kind}:${note?.id}`;
    const expected = expectedByIdentity.get(identity);
    if (!expected || seen.has(identity)) {
      errors.push(`decoder decision contains unknown or duplicate note ${identity}`);
      continue;
    }
    seen.add(identity);
    for (const key of Object.keys(note ?? {})) {
      if (!["kind", "id", "name", "path", "note_sha256", "disposition", "dimensions"].includes(key)) {
        errors.push(`${identity} has unknown field ${key}`);
      }
    }
    if (note.name !== expected.name || note.path !== expected.path || note.note_sha256 !== expected.note_sha256) {
      errors.push(`${identity} identity or note hash mismatch`);
    }
    const dimensions = Array.isArray(note.dimensions) ? note.dimensions : [];
    const names = dimensions.map((item) => item?.dimension);
    if (!same(names, expected.dimensions)) errors.push(`${identity} dimensions must match exact rubric order`);
    let allTwo = true;
    for (const dimension of dimensions) {
      if (![0, 1, 2].includes(dimension?.score)) errors.push(`${identity} ${dimension?.dimension} score must be 0, 1, or 2`);
      if (dimension?.score !== 2) allTwo = false;
      if (!meaningful(dimension?.rationale)) errors.push(`${identity} ${dimension?.dimension} requires a meaningful rationale`);
      for (const key of Object.keys(dimension ?? {})) {
        if (!["dimension", "score", "rationale"].includes(key)) errors.push(`${identity} ${dimension?.dimension} has unknown field ${key}`);
      }
    }
    if (allTwo && note.disposition !== "accepted") errors.push(`${identity} all-score-2 note must be accepted`);
    if (!allTwo && note.disposition !== "needs_repair") errors.push(`${identity} sub-2 note must need repair`);
    if (note.disposition === "accepted") accepted += 1;
    if (note.disposition === "needs_repair") needsRepair += 1;
  }
  if (seen.size !== expectedNotes.length) errors.push("decoder decision omits current note identities");
  if (decision?.decision === "approved" && (needsRepair > 0 || accepted !== expectedNotes.length)) {
    errors.push("approved decoder decision requires every dimension score 2");
  }

  if (!Array.isArray(decision?.findings)) errors.push("decoder findings must be an array");
  const findings = Array.isArray(decision?.findings) ? decision.findings : [];
  const materialOpen = findings.filter((finding) => finding?.severity === "material" && finding?.status === "open").length;
  const advisoryOpen = findings.filter((finding) => finding?.severity === "advisory" && finding?.status === "open").length;
  if (decision?.decision === "approved" && materialOpen > 0) errors.push("approved decoder decision cannot contain open material finding");
  if (decision?.decision === "changes_requested" && needsRepair === 0 && materialOpen === 0) {
    errors.push("changes_requested decoder decision must identify a repair");
  }
  if (errors.length > 0) throw new Error(`decoder review decision invalid:\n- ${errors.join("\n- ")}`);
  const result = {
    status: decision.decision,
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    reviewer: request.reviewer,
    notes: {total: expectedNotes.length, accepted, needs_repair: needsRepair},
    findings: {material_open: materialOpen, advisory_open: advisoryOpen},
  };
  if (decision.recording) result.recording = decision.recording;
  return result;
}

export function applyDecoderReviewDecision({bookRoot, request, decision, receiptPath, now = new Date()}) {
  const root = resolve(bookRoot);
  const build = join(root, "book-build");
  const reportPath = join(build, "validation-report.json");
  const resolvedReceipt = resolve(receiptPath);
  const decisionSha256 = sha256Object(decision);
  if (existsSync(resolvedReceipt)) {
    const receipt = readJson(resolvedReceipt);
    if (receipt.request_sha256 !== request?.request_sha256 || receipt.decision_sha256 !== decisionSha256) {
      throw new Error("existing decoder application receipt belongs to different evidence");
    }
    if (sha256File(reportPath) !== receipt.after_validation_report_sha256) {
      throw new Error("existing decoder acceptance drifted after application");
    }
    return {...receipt, status: "existing"};
  }

  const validation = validateDecoderReviewDecision({bookRoot: root, request, decision, now});
  if (validation.status !== "approved") {
    throw new Error("decoder review decision is changes_requested; validation report was not modified");
  }
  const beforeBytes = readFileSync(reportPath, "utf8");
  const report = JSON.parse(beforeBytes);
  report.decoder_acceptance = {
    rubric_version: 1,
    status: "passed",
    section_records_sha256: request.section_records_sha256,
    notes: decision.notes.map((note) => ({
      kind: note.kind,
      id: note.id,
      name: note.name,
      path: note.path,
      note_sha256: note.note_sha256,
      disposition: note.disposition,
      dimensions: note.dimensions,
    })),
    review: {
      method: "human_decoder_review",
      reviewer: {identity: request.reviewer.identity, role: request.reviewer.role},
      reviewed_at: decision.reviewed_at,
      rationale: decision.rationale,
    },
  };
  const nextBytes = `${JSON.stringify(report, null, 2)}\n`;
  const checkpoint = join(build, "reviews", "checkpoints", request.request_sha256);
  mkdirSync(checkpoint, {recursive: true, mode: 0o700});
  const savedReport = join(checkpoint, "validation-report.json");
  if (!existsSync(savedReport)) {
    copyFileSync(reportPath, savedReport);
    chmodSync(savedReport, 0o600);
  }
  const reportTemp = `${reportPath}.decoder-${request.request_sha256}.tmp`;
  try {
    writeFileSync(reportTemp, nextBytes, {flag: "wx", mode: statSync(reportPath).mode & 0o777});
    renameSync(reportTemp, reportPath);
  } catch (error) {
    if (existsSync(reportTemp)) unlinkSync(reportTemp);
    copyFileSync(savedReport, reportPath);
    throw new Error(`decoder acceptance application failed and prior report was restored: ${error.message}`);
  }
  const receipt = {
    schema_version: 1,
    kind: "infinity-notes-decoder-review-application",
    status: "applied",
    stage: "decoder",
    book_id: request.book_id,
    request_sha256: request.request_sha256,
    decision_sha256: decisionSha256,
    reviewer: request.reviewer,
    recording: decision.recording ?? {entry_method: "reviewer_direct"},
    applied_at: now.toISOString(),
    checkpoint: relative(build, checkpoint),
    before_validation_report_sha256: sha256(beforeBytes),
    after_validation_report_sha256: sha256File(reportPath),
  };
  const receiptTemp = join(dirname(resolvedReceipt), `.${basename(resolvedReceipt)}.${request.request_sha256}.tmp`);
  try {
    mkdirSync(dirname(resolvedReceipt), {recursive: true, mode: 0o700});
    writeFileSync(receiptTemp, `${JSON.stringify(receipt, null, 2)}\n`, {flag: "wx", mode: 0o600});
    chmodSync(receiptTemp, 0o600);
    renameSync(receiptTemp, resolvedReceipt);
    chmodSync(resolvedReceipt, 0o600);
  } catch (error) {
    copyFileSync(savedReport, reportPath);
    if (existsSync(receiptTemp)) unlinkSync(receiptTemp);
    throw new Error(`decoder acceptance receipt failed and prior report was restored: ${error.message}`);
  }
  return receipt;
}

function parseCli(argv) {
  const [command, ...rest] = argv;
  if (!["prepare", "validate", "apply"].includes(command)) {
    throw new Error("usage: decoder-review.mjs <prepare|validate|apply> [options]");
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
  const bytes = `${JSON.stringify(value, null, 2)}\n`;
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
    for (const key of [
      "book", "reviewer_name", "reviewer_role", "reviewer_account", "reviewer_github_id",
      "reviewer_notion_id", "output", "decision_output",
    ]) {
      if (!options[key]) throw new Error(`prepare requires --${key.replaceAll("_", "-")}`);
    }
    const request = prepareDecoderReviewRequest({
      bookRoot: options.book,
      reviewer: {
        identity: options.reviewer_name,
        role: options.reviewer_role,
        github_login: options.reviewer_account,
        github_user_id: Number(options.reviewer_github_id),
        notion_user_id: options.reviewer_notion_id,
      },
    });
    const decision = createDecoderReviewTemplate(request);
    const requestStatus = writePrivateImmutable(options.output, request, "decoder review request");
    const decisionStatus = writePrivateImmutable(options.decision_output, decision, "decoder review decision");
    process.stdout.write(`${JSON.stringify({status: "prepared", request_sha256: request.request_sha256, request: requestStatus, decision: decisionStatus})}\n`);
    return;
  }
  for (const key of ["book", "request", "decision"]) {
    if (!options[key]) throw new Error(`${command} requires --${key}`);
  }
  const request = readJson(resolve(options.request));
  const decision = readJson(resolve(options.decision));
  if (command === "validate") {
    process.stdout.write(`${JSON.stringify(validateDecoderReviewDecision({bookRoot: options.book, request, decision}))}\n`);
    return;
  }
  if (!options.receipt) throw new Error("apply requires --receipt");
  const result = applyDecoderReviewDecision({bookRoot: options.book, request, decision, receiptPath: options.receipt});
  process.stdout.write(`${JSON.stringify({status: result.status, request_sha256: result.request_sha256, decision_sha256: result.decision_sha256})}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
