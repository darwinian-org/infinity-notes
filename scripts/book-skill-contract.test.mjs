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

const references = [
  'references/book-authoring-recipe.md',
  'references/book-quality-contract.md',
  'references/book-publication-runbook.md',
];

const canonicalRoutingStatement =
  'For book creation, authoring, auditing, repairing, remediating, or publishing, you MUST read all three references completely before acting:';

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
];

function read(path) {
  return readFileSync(path, 'utf8');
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

test('the routed skill bundle marks every canonical requirement as blocking', () => {
  const existingReferenceText = references
    .map((relativePath) => resolve(skillRoot, relativePath))
    .filter(existsSync)
    .map(read);
  const bundle = [read(skillPath), ...existingReferenceText].join('\n');
  const tableRows = bundle
    .split('\n')
    .filter((line) => /^\s*\|/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 3);
  const contractErrors = [];

  for (const [id, canonicalStatement] of blockingRequirements) {
    const rows = tableRows.filter(([rowId]) => rowId === id);

    if (rows.length !== 1) {
      contractErrors.push(`${id}: expected exactly one requirement row, found ${rows.length}`);
      continue;
    }

    const [, obligation, statement] = rows[0];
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
