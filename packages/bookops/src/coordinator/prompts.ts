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

export function buildAuthorPrompt(
  assignment: PromptAssignment,
  canonicalCommands: string[],
): string {
  const sourceReadAllowed = ["mapped", "gap-accepted", "graph-approved"].includes(assignment.targetMilestone);
  const allowedWrites = assignment.targetMilestone === "mapped"
    ? ["book-build/source-unit-map.json", "book-build/coverage-ledger.json"]
    : ["book-build/coverage-ledger.json", "book-build/claim-ledger.json", "book-build/thread-skeleton.json", "book-build/book-profile.json"];
  const lines = [
    `You are authoring Infinity Notes book "${assignment.presentationId}".`,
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
    ...(sourceReadAllowed ? [
      `Allowed read-only path: ${assignment.canonicalRoot}/book-build/source-private/`,
      `Never modify the private source root.`,
      `Allowed write paths: ${allowedWrites.join(", ")}.`,
      `Never copy source excerpts into prompts, reports, runtime records, or public notes.`,
    ] : []),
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
  const outputs = assignment.targetMilestone === "mapped"
    ? new Set(["book-build/source-unit-map.json", "book-build/coverage-ledger.json"])
    : new Set(["book-build/source-unit-map.json", "book-build/coverage-ledger.json", "book-build/claim-ledger.json", "book-build/thread-skeleton.json", "book-build/book-profile.json"]);
  if (!Array.isArray(value.files_changed)) throw new Error("authoring report files_changed must be an array");
  for (const path of value.files_changed) {
    if (typeof path !== "string" || path.startsWith("/") || path.includes("..")) throw new Error("authoring report path is outside the canonical root");
    if (path.startsWith("book-build/source-private/")) throw new Error("private source modification is forbidden");
    if (!outputs.has(path)) throw new Error(`authoring report path is not an approved output: ${path}`);
  }
}
