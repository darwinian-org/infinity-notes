// Bounded authoring prompts. Prompts carry identity, scope, authority
// assertions, canonical commands, and prohibitions — never source content,
// reviewer identities, or credentials.
export interface PromptAssignment {
  presentationId: string;
  canonicalRoot: string;
  targetMilestone: string;
  attemptId: string;
  epoch: number;
  fencingTokenSha256: string;
}

const PROHIBITED_PATHS = [
  "packages/bookops/",
  "scripts/booklib/",
  "scripts/book-rewrite/",
  ".infinity-notes/",
  "packages/frontend/src/data/",
  "book-build/source-normalized/",
  "other books' example directories",
];

const HUMAN_GATED_TARGETS = new Set([
  "graph-approved",
  "private-authoring-complete",
  "release-eligible",
]);
const AGENT_VERIFICATION_TARGETS = new Set(["gap-accepted", "decoder-accepted"]);

function assignmentOutputs(targetMilestone: string): string[] {
  switch (targetMilestone) {
    case "mapped": return ["book-build/source-unit-map.json", "book-build/coverage-ledger.json"];
    case "gap-accepted": return ["book-build/coverage-verification.json"];
    case "sections-authored": return ["book-build/sections/"];
    case "rendered": return [
      "book-build/sections/",
      "book-build/book-config.json",
      "book-build/quote-review.json",
      "book-build/validation-report.json",
      "book-build/images/",
      "notes/",
      "images/",
      "meta.json",
    ];
    case "decoder-accepted": return ["book-build/decoder-verification.json"];
    default: return [
      "book-build/coverage-ledger.json",
      "book-build/claim-ledger.json",
      "book-build/thread-skeleton.json",
      "book-build/book-profile.json",
    ];
  }
}

function outputAllowed(path: string, outputs: readonly string[]): boolean {
  return outputs.some((output) => output.endsWith("/")
    ? path === output || path.startsWith(output)
    : path === output);
}

function verificationSchema(assignment: PromptAssignment): string[] {
  if (assignment.targetMilestone === "decoder-accepted") return [
    `Decoder proposal schema (write exactly book-build/decoder-verification.json):`,
    `  {"schema_version": 1, "kind": "agent/decoder-verification",`,
    `   "presentation_id": ${JSON.stringify(assignment.presentationId)},`,
    `   "attempt_id": ${JSON.stringify(assignment.attemptId)}, "epoch": ${assignment.epoch}, "verified_at": "<ISO-8601>",`,
    `   "section_records_sha256": "<sha256>", "rendered_notes_sha256": "<sha256>",`,
    `   "status": "passed", "blockers": [], "notes": [...]}`,
    `Each note has exactly kind, id, name, path, note_sha256, disposition="accepted", and dimensions.`,
    `Concept dimensions: definition, operation, source_grounding, boundaries, book_role.`,
    `Thread dimensions: claim, reasoning, source_grounding, qualification, consequence, connections.`,
    `Each dimension has exactly dimension, score, and a source-specific rationale of at least 20 characters.`,
    `Hash section records as sorted filename + NUL + raw bytes + NUL.`,
    `Hash rendered notes as sorted relative path + NUL + lowercase note SHA-256 hex + NUL.`,
    `Cover exactly the stable concepts and threads; Welcome and About are sample context, not decoder entries.`,
    `If any dimension is 0 or 1, report a blocker instead of manufacturing status="passed".`,
  ];
  if (assignment.targetMilestone === "gap-accepted") return [
    `Coverage proposal schema (write exactly book-build/coverage-verification.json):`,
    `  {"schema_version": 1, "kind": "agent/coverage-verification",`,
    `   "presentation_id": ${JSON.stringify(assignment.presentationId)},`,
    `   "attempt_id": ${JSON.stringify(assignment.attemptId)}, "epoch": ${assignment.epoch}, "verified_at": "<ISO-8601>",`,
    `   "source_manifest_sha256": "<sha256>", "source_unit_map_sha256": "<sha256>",`,
    `   "coverage_ledger_sha256": "<sha256>", "status": "passed", "blockers": [],`,
    `   "aggregate_rationale": "<specific rationale>", "units": [...]}`,
    `Cover each substantive source unit exactly once with source_unit_id, status="passed", and a specific rationale.`,
    `If any material gap remains, report a blocker instead of manufacturing status="passed".`,
  ];
  return [];
}

export function canonicalCommandsForAssignment(canonicalRoot: string, targetMilestone: string): string[] {
  const root = JSON.stringify(canonicalRoot);
  if (targetMilestone === "sections-authored") return [
    `node scripts/book-rewrite/validate-sections.mjs --manifest ${root}/book-build/source-manifest.json --dir ${root}/book-build/sections --image-manifest ${root}/book-build/image-manifest.json --language en`,
    `node scripts/booklib/validate-ledgers.mjs --book ${root} --through sections-authored`,
    `node scripts/booklib/derive-milestone.mjs ${root}`,
  ];
  if (targetMilestone === "rendered") return [
    `node scripts/booklib/render-notes.mjs ${root}`,
    `node scripts/booklib/validate-ledgers.mjs --book ${root} --through rendered`,
    `node scripts/booklib/derive-milestone.mjs ${root}`,
  ];
  return [
    `node scripts/booklib/validate-ledgers.mjs --book ${root} --through ${targetMilestone}`,
    `node scripts/booklib/derive-milestone.mjs ${root}`,
  ];
}

export function buildAuthorPrompt(
  assignment: PromptAssignment,
  canonicalCommands: string[],
): string {
  if (HUMAN_GATED_TARGETS.has(assignment.targetMilestone)) {
    throw new Error(`human-gated target cannot be dispatched to an author: ${assignment.targetMilestone}`);
  }
  const verifier = AGENT_VERIFICATION_TARGETS.has(assignment.targetMilestone);
  const sourceReadAllowed = ["mapped", "gap-accepted", "sections-authored"].includes(assignment.targetMilestone);
  const allowedWrites = assignmentOutputs(assignment.targetMilestone);
  const lines = [
    verifier
      ? `You are independently verifying Infinity Notes book "${assignment.presentationId}".`
      : `You are authoring Infinity Notes book "${assignment.presentationId}".`,
    `Your canonical book root is exactly: ${assignment.canonicalRoot}.`,
    `Write nothing outside that root.`,
    ``,
    `Target milestone: ${assignment.targetMilestone}.`,
    `This assignment is bound to attempt ${assignment.attemptId}, epoch ${assignment.epoch}.`,
    `State this fencing token verbatim in your completion report: ${assignment.fencingTokenSha256}.`,
    ``,
    `Canonical commands (run from the repository root):`,
    ...canonicalCommands.map((command) => `  ${command}`),
    ``,
    `Authorization boundary: you evaluate evidence you are given; you never grant source-processing or publication rights.`,
    `Public use: do not publish, deploy, or upload anything; publication is an external authority.`,
    ...(verifier ? [
      `Your verification record is supporting, non-operative input; it cannot approve or apply canonical state.`,
      `Only BookOps settlement may project it under the exact held lease, re-scan canonical evidence, and roll back.`,
    ] : []),
    ...(sourceReadAllowed ? [
      `Allowed read-only path: ${assignment.canonicalRoot}/book-build/source-private/`,
      `Never modify the private source root.`,
      `Never copy source excerpts into prompts, reports, runtime records, or public notes.`,
    ] : []),
    ...(assignment.targetMilestone === "decoder-accepted" ? [
      `Allowed read-only paths: ${assignment.canonicalRoot}/book-build/sections/, ${assignment.canonicalRoot}/book-build/validation-report.json, ${assignment.canonicalRoot}/notes/.`,
    ] : []),
    `Allowed write paths: ${allowedWrites.join(", ")}.`,
    ...verificationSchema(assignment),
    ``,
    `Prohibited paths (never read or write):`,
    ...PROHIBITED_PATHS.map((path) => `  - ${path}`),
    ``,
    `Completion report (emit exactly this JSON shape as your final output):`,
    `  {"attempt_id": "...", "epoch": <number>, "fencing_token_sha256": "...",`,
    `   "milestone_claimed": "...", "commands_run": [...], "files_changed": [...],`,
    `   "blockers": [...]}`,
  ];
  return lines.join("\n");
}

// Prompt hygiene: no private source bytes, reviewer identities, or
// credentials may appear in any dispatched prompt.
const FORBIDDEN_PATTERNS = [
  /source-private\/[\w.-]+\.md/,
  /source-normalized\/[\w.-]+\.md/,
  /(?:reviewer_identity|api[_-]?key|password|secret|token)\s*[:=]\s*['"][^'"]{4,}/i,
];

export function assertPromptHygiene(prompt: string): void {
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(prompt)) {
      throw new Error(`prompt violates hygiene boundaries: ${pattern.source}`);
    }
  }
}

export function assertAuthoringReport(report: unknown, assignment: PromptAssignment): void {
  if (typeof report !== "object" || report === null || Array.isArray(report)) throw new Error("authoring report must be an object");
  const value = report as Record<string, unknown>;
  const allowedKeys = new Set(["attempt_id", "epoch", "fencing_token_sha256", "milestone_claimed", "commands_run", "files_changed", "blockers"]);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) throw new Error(key.includes("excerpt") ? "source excerpts are forbidden in reports" : `unknown authoring report field ${key}`);
  }
  if (value.attempt_id !== assignment.attemptId || value.epoch !== assignment.epoch || value.fencing_token_sha256 !== assignment.fencingTokenSha256) {
    throw new Error("authoring report authority binding mismatch");
  }
  const boundedFailure = Array.isArray(value.blockers) && value.blockers.length > 0;
  if (value.milestone_claimed !== assignment.targetMilestone && !boundedFailure) {
    throw new Error("authoring report milestone claim must match the assigned target milestone");
  }
  const outputs = assignmentOutputs(assignment.targetMilestone);
  if (!Array.isArray(value.files_changed)) throw new Error("authoring report files_changed must be an array");
  for (const path of value.files_changed) {
    if (typeof path !== "string" || path.startsWith("/") || path.includes("..")) throw new Error("authoring report path is outside the canonical root");
    if (path.startsWith("book-build/source-private/")) throw new Error("private source modification is forbidden");
    if (!outputAllowed(path, outputs)) throw new Error(`authoring report path is not an approved output: ${path}`);
  }
}
