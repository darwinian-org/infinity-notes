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
  "book-build/source-private/",
  "book-build/source-normalized/",
  "other books' example directories",
];

export function buildAuthorPrompt(
  assignment: PromptAssignment,
  canonicalCommands: string[],
): string {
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
