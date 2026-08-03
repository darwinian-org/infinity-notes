import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skillRoot = resolve(
  projectRoot,
  '.claude/skills/setup-infinity-notes-project',
);
const skillPath = resolve(skillRoot, 'SKILL.md');
const activeReferenceRoot =
  '/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/references';

const references = [
  'references/book-authoring-recipe.md',
  'references/book-quality-contract.md',
  'references/book-publication-runbook.md',
];

const canonicalRoutingStatement =
  'For book creation, authoring, auditing, repairing, remediating, or publishing, you MUST read all three references completely before acting:';

const multilingualPlannedWarnings = [
  'The current CLI, Worker, and frontend support monolingual books only. Do not use this schema against the deployed platform.',
  'Language-specific R2 subtrees and per-language rebuilds are design work, not current storage behavior.',
];

const blockingRequirements = [
  [
    'BOOK-SOURCE-01',
    'MUST freeze and fingerprint every source before mapping; missing source freeze evidence blocks advancement.',
  ],
  [
    'BOOK-MAP-01',
    'MUST complete two-pass mapping before authoring; missing pass-one structure mapping or pass-two deep extraction blocks advancement.',
  ],
  [
    'BOOK-LEDGER-01',
    'MUST maintain both coverage ledger and claim ledger; incomplete ledgers block advancement.',
  ],
  [
    'BOOK-DEPTH-01',
    'MUST apply adaptive depth without duplicate, weak, or filler claims; unsupported shallowness or padding blocks advancement.',
  ],
  [
    'BOOK-VISUAL-01',
    'MUST preserve argument-essential visual evidence with source traceability or a documented rights-aware substitute; unaccounted essential visuals block advancement.',
  ],
  [
    'BOOK-QUOTE-01',
    'MUST validate exact quotations for source substring, complete thought, speaker, attribution, and context; any failure blocks advancement.',
  ],
  [
    'BOOK-GAP-01',
    'MUST pass an independent gap review after mapping and before authoring; unresolved material gaps block advancement.',
  ],
  [
    'BOOK-WELCOME-01',
    'MUST provide at least seven substantive Welcome reading paths unless a written source-specific exception passes independent review; missing coverage blocks advancement.',
  ],
  [
    'BOOK-CURATION-01',
    'MUST complete editorial homepage curation before publication; a direct URL alone never advances the book.',
  ],
  [
    'BOOK-PARITY-01',
    'MUST prove exact local/public parity for every reviewed public artifact; missing or mismatched parity blocks release closure.',
  ],
  [
    'BOOK-PAGES-01',
    'MUST deploy the reviewed frontend through Cloudflare Pages after content publication; an undeployed catalog blocks completion.',
  ],
  [
    'BOOK-CHAT-01',
    'MUST verify live chat for the published book; failed or unverified live chat blocks completion.',
  ],
  [
    'BOOK-PLAN-01',
    'MUST persist and independently review a remote-aware publication plan before apply; a local-only dry run, bootstrap workaround, or unknown previews, stale keys, recovery marker, or metadata hash blocks mutation.',
  ],
];

const artifactContracts = [
  [
    'BOOK-ARTIFACT-SOURCE-MANIFEST',
    '`source-manifest.json`',
    'Immutable source paths, sizes, hashes, source-unit metadata, corpus hash, classifications, edition identity, and rights/handling constraints.',
  ],
  [
    'BOOK-ARTIFACT-SOURCE-UNIT-MAP',
    '`source-unit-map.json`',
    'Ordered source units, headings, textual roles, visual references, cross-unit relationships, and mapping status.',
  ],
  [
    'BOOK-ARTIFACT-COVERAGE-LEDGER',
    '`coverage-ledger.json`',
    'Per-unit concepts, claims, reasoning, qualifications, objections, examples, evidence, note coverage, exclusions, gaps, and review_status.',
  ],
  [
    'BOOK-ARTIFACT-CLAIM-LEDGER',
    '`claim-ledger.json`',
    'Stable claim_id, canonical claim, evidence, qualifications, parent relationship, distinction from neighbors, reasoning steps, concepts, disposition, independent_review_outcome, and status.',
  ],
  [
    'BOOK-ARTIFACT-VISUAL-INVENTORY',
    '`visual-inventory.json`',
    "Every candidate visual's source location, order, context, dimensions, MIME, hash, argumentative role, rights decision, target notes, and disposition.",
  ],
  [
    'BOOK-ARTIFACT-CHAPTER-MAP',
    '`chapter-map.md`',
    'Human-readable whole-book map and source-order audit linked to frozen source-unit identities.',
  ],
  [
    'BOOK-ARTIFACT-CONCEPT-INVENTORY',
    '`concept-inventory.json`',
    'Stable concept identity, definition, boundaries, source units, recurrence, neighboring concepts, merge/split questions, disposition, and review outcome.',
  ],
  [
    'BOOK-ARTIFACT-THREAD-SKELETON',
    '`thread-skeleton.json`',
    'Stable claim IDs in a one-root argument tree with source support, explicit parent-edge relationships, depth, and approval status.',
  ],
  [
    'BOOK-ARTIFACT-BOOK-PROFILE',
    '`book-profile.json`',
    'source_scale, adaptive_depth_rationale, thread_planning_band or thread_exception, welcome_path_minimum, visual_obligations, formal_content_obligations, primary_shelf_proposal, editorial_approval, and independent_approval.',
  ],
  [
    'BOOK-ARTIFACT-BOOK-CONFIG',
    '`book-config.json`',
    'Publication metadata, language, root thread, approved Welcome paths, About context, generator inputs, and book-profile reference.',
  ],
  [
    'BOOK-ARTIFACT-SECTIONS',
    '`sections/`',
    'Deterministic source-backed concept and thread authoring records with evidence locators and stable IDs.',
  ],
  [
    'BOOK-ARTIFACT-QUOTE-REVIEW',
    '`quote-review.json`',
    'Specific quote-integrity warning resolutions, reviewer, rationale, and disposition; no blanket waivers.',
  ],
  [
    'BOOK-ARTIFACT-IMAGE-MANIFEST',
    '`image-manifest.json`',
    'Publishable asset hashes, bytes, MIME, dimensions, provenance, rights, accessibility text, placement, and explicit publication decisions.',
  ],
  [
    'BOOK-ARTIFACT-VALIDATION-REPORT',
    '`validation-report.json`',
    'Deterministic validation results, artifact hashes, counts, warnings, reviews, state-transition evidence, and final disposition.',
  ],
];

function read(path) {
  return readFileSync(path, 'utf8');
}

function bundleText() {
  const existingReferenceText = references
    .map((relativePath) => resolve(skillRoot, relativePath))
    .filter(existsSync)
    .map(read);
  return [read(skillPath), ...existingReferenceText].join('\n');
}

function tableRows(text) {
  return text
    .split('\n')
    .filter((line) => /^\s*\|/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 3);
}

test('all book work routes through all three references before action', () => {
  const skill = read(skillPath);
  const missingRoutingParts = [];

  if (!skill.includes(canonicalRoutingStatement)) {
    missingRoutingParts.push('canonical all-work routing statement');
  }

  for (const relativePath of references) {
    if (!skill.includes(relativePath)) {
      missingRoutingParts.push(relativePath);
    }
  }

  assert.deepEqual(
    missingRoutingParts,
    [],
    `SKILL.md is missing required book-work routing parts: ${missingRoutingParts.join(', ')}`,
  );
});

test('all routed book-authoring references exist', () => {
  const missingReferences = references.filter(
    (relativePath) => !existsSync(resolve(skillRoot, relativePath)),
  );

  assert.deepEqual(
    missingReferences,
    [],
    `Missing required book-authoring references: ${missingReferences.join(', ')}`,
  );
});

test('tracked multilingual metadata and storage examples are clearly planned-only', () => {
  const skill = read(skillPath).replace(/^>\s?/gm, '').replace(/\s+/g, ' ');
  const missingWarnings = multilingualPlannedWarnings.filter(
    (warning) => !skill.includes(warning),
  );

  assert.deepEqual(
    missingWarnings,
    [],
    `SKILL.md is missing planned-only multilingual warnings: ${missingWarnings.join(' | ')}`,
  );
});

test('the routed skill bundle marks every canonical requirement as blocking', () => {
  const rows = tableRows(bundleText());
  const contractErrors = [];

  for (const [id, canonicalStatement] of blockingRequirements) {
    const matchingRows = rows.filter(([rowId]) => rowId === id);

    if (matchingRows.length !== 1) {
      contractErrors.push(`${id}: expected exactly one requirement row, found ${matchingRows.length}`);
      continue;
    }

    const [, obligation, statement] = matchingRows[0];
    if (obligation !== 'BLOCKING') {
      contractErrors.push(`${id}: obligation must be BLOCKING, found ${obligation || '<empty>'}`);
    }
    if (statement !== canonicalStatement) {
      contractErrors.push(`${id}: canonical normative statement mismatch`);
    }
  }

  assert.deepEqual(
    contractErrors,
    [],
    `Book-authoring skill bundle has invalid blocking requirements:\n${contractErrors.join('\n')}`,
  );
});

test('the book-build artifact contract is complete and reusable', () => {
  const rows = tableRows(bundleText());
  const contractErrors = [];

  for (const [id, expectedPath, expectedSchema] of artifactContracts) {
    const matchingRows = rows.filter(([rowId]) => rowId === id);
    if (matchingRows.length !== 1) {
      contractErrors.push(`${id}: expected exactly one artifact row, found ${matchingRows.length}`);
      continue;
    }

    const [, path, obligation, schema] = matchingRows[0];
    if (path !== expectedPath) {
      contractErrors.push(`${id}: artifact path mismatch`);
    }
    if (obligation !== 'REQUIRED') {
      contractErrors.push(`${id}: obligation must be REQUIRED, found ${obligation || '<empty>'}`);
    }
    if (schema !== expectedSchema) {
      contractErrors.push(`${id}: canonical schema contract mismatch`);
    }
  }

  assert.deepEqual(
    contractErrors,
    [],
    `Book-authoring skill bundle has invalid artifact contracts:\n${contractErrors.join('\n')}`,
  );
});

test(
  'active Codex book-authoring references match tracked references when installed',
  {skip: !existsSync(activeReferenceRoot)},
  () => {
    const mismatches = references
      .map((relativePath) => relativePath.replace(/^references\//, ''))
      .filter((name) => {
        const tracked = readFileSync(resolve(skillRoot, 'references', name));
        const active = readFileSync(resolve(activeReferenceRoot, name));
        return !tracked.equals(active);
      });

    assert.deepEqual(
      mismatches,
      [],
      `Active Codex references differ from tracked references: ${mismatches.join(', ')}`,
    );
  },
);
