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

function read(path) {
  return readFileSync(path, 'utf8');
}

test('book work routes to all three required references', () => {
  const skill = read(skillPath);
  const routes = [
    {
      label: 'book creation/authoring',
      pattern:
        /^(?=.*(?:book creation|new book|book authoring))(?=.*references\/book-authoring-recipe\.md).*$/im,
    },
    {
      label: 'book remediation',
      pattern:
        /^(?=.*(?:book remediation|remediating|repairing a book))(?=.*references\/book-quality-contract\.md).*$/im,
    },
    {
      label: 'book publication',
      pattern:
        /^(?=.*(?:book publication|publishing a book|publish a book))(?=.*references\/book-publication-runbook\.md).*$/im,
    },
  ];

  const missingRoutes = routes
    .filter(({ pattern }) => !pattern.test(skill))
    .map(({ label }) => label);

  assert.deepEqual(
    missingRoutes,
    [],
    `SKILL.md is missing explicit reference routing for: ${missingRoutes.join(', ')}`,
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

test('the routed skill bundle states every book quality and release contract', () => {
  const existingReferenceText = references
    .map((relativePath) => resolve(skillRoot, relativePath))
    .filter(existsSync)
    .map(read);
  const bundle = [read(skillPath), ...existingReferenceText].join('\n');
  const contracts = [
    ['source freezing', /source (?:freeze|freezing|frozen)/i],
    ['two-pass mapping', /two[- ]pass (?:source )?(?:mapping|map|extraction)/i],
    ['coverage ledger', /coverage ledger/i],
    ['claim ledger', /claim ledger/i],
    ['adaptive depth', /adaptive depth/i],
    ['visual evidence', /visual evidence/i],
    ['exact quotations', /exact (?:quotation|quotations|quote|quotes)/i],
    ['independent gap review', /independent (?:coverage )?gap (?:audit|review)/i],
    ['Welcome paths', /Welcome(?:\.md)? (?:reading )?paths/i],
    ['homepage curation', /(?:editorial )?homepage curation/i],
    [
      'exact local/public parity',
      /(?:exact|byte[- ]for[- ]byte) local(?:\/|[- ]and[- ])public parity/i,
    ],
    [
      'Cloudflare Pages deployment',
      /Cloudflare Pages[^\n]{0,100}(?:deploy|deployed|deployment|built and deployed)/i,
    ],
    ['live chat verification', /live chat (?:check|verification|verify|works|working)/i],
  ];

  const missingContracts = contracts
    .filter(([, pattern]) => !pattern.test(bundle))
    .map(([label]) => label);

  assert.deepEqual(
    missingContracts,
    [],
    `Book-authoring skill bundle is missing contract markers for: ${missingContracts.join(', ')}`,
  );
});
