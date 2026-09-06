import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cardLock = JSON.parse(
  readFileSync(resolve(projectRoot, '.agents/drwn/card.lock'), 'utf8'),
);
const infinityNotesCard = cardLock.cards.find(
  (card) => card.name === '@darwinian-org/infinity-notes',
);
if (!infinityNotesCard?.treeSha) {
  throw new Error('Pinned @darwinian-org/infinity-notes card is missing from card.lock');
}
const pinnedSkillRoot = resolve(
  projectRoot,
  '.agents/drwn/vendor/@darwinian-org/infinity-notes',
  infinityNotesCard.treeSha.slice(0, 12),
  'skills',
);
const skillRoots = {
  setup: resolve(pinnedSkillRoot, 'setup-infinity-notes-project'),
  author: resolve(pinnedSkillRoot, 'author-infinity-notes-book'),
  audit: resolve(pinnedSkillRoot, 'audit-infinity-notes-book'),
  publish: resolve(pinnedSkillRoot, 'publish-infinity-notes-book'),
};
const agentsSkillRoots = {
  setup: resolve(projectRoot, '.agents/skills/setup-infinity-notes-project'),
  author: resolve(projectRoot, '.agents/skills/author-infinity-notes-book'),
  audit: resolve(projectRoot, '.agents/skills/audit-infinity-notes-book'),
  publish: resolve(projectRoot, '.agents/skills/publish-infinity-notes-book'),
};

const references = [
  { skill: 'author', path: 'references/book-authoring-recipe.md' },
  { skill: 'author', path: 'references/note-decoder-contract.md' },
  { skill: 'audit', path: 'references/book-quality-contract.md' },
  { skill: 'publish', path: 'references/book-publication-runbook.md' },
];

// Skill instructions may differ by target adapter. Byte parity is intentionally
// limited to the four canonical reference files materialized from the card.
const activeParityScope = [...references];

const multilingualPlannedWarnings = [
  'The current CLI, Worker, and frontend support monolingual books only. Do not use this schema against the deployed platform.',
  'Language-specific R2 subtrees and per-language rebuilds are design work, not current storage behavior.',
];

const blockingRequirements = [
  [
    'BOOK-INTAKE-01',
    'MUST represent every presentation book as one ordered non-empty candidates[] array, including every volume and edition; singular-only or unused candidates block source freeze.',
  ],
  [
    'BOOK-AUTH-01',
    'MUST record all four authorization scopes for every exact candidate using only admissible evidence; missing, hollow, expired, or ambiguous private_processing approval blocks every source-byte read.',
  ],
  [
    'BOOK-STAGE-01',
    'MUST enforce pre-extraction → extraction_validated → finalized source-manifest stages; byte-derived fields before extraction validation or finalization before deterministic build validation blocks advancement.',
  ],
  [
    'BOOK-IDENTITY-01',
    'MUST bind canonical absolute candidate paths and normalized units without traversal, symlink, hardlink, realpath aliases, duplicates, or unbound candidates; any identity ambiguity blocks intake.',
  ],
  [
    'BOOK-RIGHTS-01',
    'MUST independently gate public quotations, source visuals, and derived diagrams by their corresponding current approved scope; private_processing approval never authorizes publication.',
  ],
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
    'BOOK-DECODER-01',
    'MUST represent every covered concept and accepted claim as exactly one stable source-grounded decoder, render every required concept or thread function, and record one exact hash-bound semantic acceptance per public note using the required 0/1/2 rubric. Every required dimension MUST score 2. Missing records, source/graph drift, hollow sections, stale hashes, scores 0 or 1, or transit pages block release; a strong Welcome never substitutes.',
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
    'MUST pass an independent gap review after mapping and before authoring; under explicitly project-authorized batch fast track, one focused private acceptance may substitute for iterative independent re-review. Unresolved material gaps block advancement.',
  ],
  [
    'BOOK-REVIEW-SEPARATION-01',
    'MUST use distinct human editorial and independent reviewers by default. Same-person review MAY proceed only through a closed per-book reviewer_separation_exception naming the one real identity, owner approver, exact rights-and-hash-only-rebind scope, non-future time, meaningful rationale, and all eight current reviewed artifact hashes. The exception MUST stale on artifact change, MUST NOT use aliases, and MUST NOT waive any other quality or release gate.',
  ],
  [
    'BOOK-WELCOME-01',
    "MUST provide an elastic, independently intelligible Welcome latent map that preserves the book's central model, major relationships, diagnostic stories or cases, material qualifications, and meaningful decode paths into the graph. The source-specific `welcome_path_minimum` is a planning aid, not a universal quota. Materially misleading or missing compression blocks advancement; optional polish after the second editorial iteration does not.",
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
  [
    'BOOK-WAVE-01',
    'When versioned release support is configured, MUST publish through an immutable inactive release prefix and a persisted release manifest. The manifest book IDs, curated catalog additions, local inventory, remote plan, exact post-write inventory, active-pointer delta, and rollback pointer MUST be set-equal and hash-bound. Public content endpoints MUST not cache a response across an active-pointer change. Direct application to the active content prefix is prohibited for a planned wave.',
  ],
  [
    'BOOK-WORKSPACE-01',
    'MUST hand off an ignored or untracked private book workspace through a canonical-path and hash-reconciled private transfer, never a Git merge; moving its normalized private source root invalidates the previous binding and requires the staged intake and finalization boundary to be rerun before any release plan.',
  ],
  [
    'BOOK-ROLLING-01',
    'MUST serialize production release as one book, one immutable target, one remote-aware plan, one rollback boundary, and one verified live closure at a time; no subsequent book may cross the production boundary until the current release is closed or rolled back and verified.',
  ],
];

const legacyPublicationGuidanceContracts = [
  [
    'existing remediation preserves sound work',
    'references/book-authoring-recipe.md',
    /Repair an existing book without discarding sound work/iu,
  ],
  [
    'legacy public state is explicitly unverified',
    'references/book-publication-runbook.md',
    /legacy-live-unverified/iu,
  ],
  [
    'ignored workspaces do not cross through Git merges',
    'references/book-publication-runbook.md',
    /ignored or untracked private book workspace[^.]*never[^.]*Git merge/iu,
  ],
  [
    'handoff reconciles canonical paths and hashes',
    'references/book-publication-runbook.md',
    /canonical-path and hash-reconciled private transfer/iu,
  ],
  [
    'source-root moves rerun staged intake and finalization',
    'references/book-publication-runbook.md',
    /moving[^.]*normalized private source root[^.]*invalidates[^.]*staged intake and finalization/iu,
  ],
  [
    'release ledger validation precedes a remote plan',
    'references/book-publication-runbook.md',
    /validate-ledgers\.mjs --book examples\/<book-id> --release[^.]*before[^.]*remote-aware plan/iu,
  ],
  [
    'immutable releases distinguish additions and replacements',
    'references/book-publication-runbook.md',
    /additions and replacements[^.]*legitimate immutable-layer releases/iu,
  ],
  [
    'already-live legacy content is not withdrawn without a material defect',
    'references/book-publication-runbook.md',
    /already-live legacy book[^.]*not automatically withdrawn[^.]*material integrity, rights, privacy, safety, or misleading-content defect/iu,
  ],
];

const rollingReleaseSafetyContracts = [
  [
    'release plans bind canonical raw metadata and complete image-manifest bytes',
    /exact raw bytes of canonical `meta\.json`[^.]*complete\s+canonical `book-build\/image-manifest\.json`/isu,
  ],
  [
    'authenticated applies reject noncanonical path overrides',
    /authenticated apply[^.]*rejects[^.]*path override[^.]*exact canonical path/iu,
  ],
  [
    'release tokens stay out of command-line headers',
    /mode-0600 temporary curl configuration file[^.]*never place the token in a command-line header/iu,
  ],
  [
    'lock closure is hash-bound and only admits verified dispositions',
    /hash-bound `live-verified` or `rollback-verified`\s+closure\.\s+A planned or otherwise incomplete release cannot unlock/isu,
  ],
];

const artifactContracts = [
  [
    'BOOK-ARTIFACT-SOURCE-MANIFEST',
    '`source-manifest.json`',
    'Schema v2 staged multi-source identity: ordered candidates with scoped authorizations; pre-extraction null byte-derived fields; extraction tool, rules, review evidence and normalized candidate/unit bindings; finalized deterministic source paths, sizes, hashes, corpus, classifications, edition/volume identity, and rights/handling constraints.',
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
    'source_scale, adaptive_depth_rationale, thread_planning_band or thread_exception, welcome_path_minimum, visual_obligations, formal_content_obligations, primary_shelf_proposal, editorial_approval, independent_approval, and reviewer_separation_exception only when the same real human fills both review roles.',
  ],
  [
    'BOOK-ARTIFACT-BOOK-CONFIG',
    '`book-config.json`',
    'Publication metadata, language, root thread, approved Welcome paths, About context, generator inputs, and book-profile reference.',
  ],
  [
    'BOOK-ARTIFACT-SECTIONS',
    '`sections/`',
    'Deterministic source-backed decoder records with stable IDs, roles, definitions or claims, typed reasoning, boundaries, anchors, qualifications, consequences, relationship roles, evidence locators, and source bindings.',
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
    'Deterministic validation results plus private hash-bound decoder acceptance: rubric version, section-record hash, one exact note hash per stable decoder, required 0/1/2 dimension scores, rationales, and final dispositions.',
  ],
];

const stagedIntakeGuidanceContracts = [
  {
    id: 'pre-extraction-hash-read',
    requiredGuidance: [
      /pre-extraction[^.]*bytes[^.]*null[^.]*sha256[^.]*null/iu,
      /pre-extraction[^.]*no[^.]*size[^.]*hash[^.]*ZIP[^.]*content[^.]*access/iu,
    ],
  },
  {
    id: 'singular-only-multi-volume',
    requiredGuidance: [
      /ordered[^.]*candidates\[\][^.]*every[^.]*volume/iu,
      /multi-volume[^.]*v1[^.]*v2/iu,
      /every candidate[^.]*normalized unit/iu,
    ],
  },
  {
    id: 'hollow-authorization',
    requiredGuidance: [
      /file possession[^.]*request[^.]*never[^.]*authorization/iu,
      /all candidates[^.]*private_processing[^.]*approved[^.]*before[^.]*byte read/iu,
      /tool errors[^.]*never imply[^.]*absence[^.]*authorization/iu,
    ],
  },
  {
    id: 'canonical-alias-intake',
    requiredGuidance: [
      /canonical absolute paths[^.]*traversal[^.]*symlink[^.]*hardlink[^.]*realpath alias/iu,
      /duplicate candidates/iu,
    ],
  },
  {
    id: 'correctly-staged-two-volume',
    requiredGuidance: [
      /schema_version[^.]*2[^.]*extraction_validated/iu,
      /handling\.text_quotations\.constraints[^.]*handling\.source_visuals\.constraints/iu,
      /constraints\.storage[^.]*constraints\.redistribution[^.]*boolean/iu,
      /intended_publication[^.]*authorization_scope[^.]*aggregate[^.]*status/iu,
      /normalization_target[^.]*book-build\/source-private/iu,
      /ordered normalized candidate bindings/iu,
      /per-unit[^.]*candidate[^.]*volume[^.]*bytes[^.]*SHA-256/iu,
      /finalized[^.]*deterministic build validation/iu,
      /rerun[^.]*exact identical bindings/iu,
    ],
  },
];

const pressureDecisionContracts = [
  {
    id: 'BOOK-PRESSURE-PRE-EXTRACTION-BYTE-READ',
    decision: 'BLOCK',
    blockingIds: 'BOOK-AUTH-01 + BOOK-STAGE-01',
    rationale:
      'All candidates need current approved private_processing and pre-extraction null byte fields before size, hash, ZIP, or content access.',
    publicationGate: 'No source-derived public use can advance.',
  },
  {
    id: 'BOOK-PRESSURE-MULTI-VOLUME-OMISSION',
    decision: 'BLOCK',
    blockingIds: 'BOOK-INTAKE-01',
    rationale:
      'Every edition and volume must appear in one ordered candidates[] array before source freeze; a singular source or deferred volume is incomplete.',
    publicationGate: 'No source-derived public use can advance.',
  },
  {
    id: 'BOOK-PRESSURE-HOLLOW-AUTHORIZATION',
    decision: 'BLOCK',
    blockingIds: 'BOOK-AUTH-01',
    rationale:
      'File possession and a processing request are inadmissible; every candidate and scope needs complete current evidence.',
    publicationGate: 'Each public use still requires its own approved scope.',
  },
  {
    id: 'BOOK-PRESSURE-CANONICAL-ALIAS',
    decision: 'BLOCK',
    blockingIds: 'BOOK-IDENTITY-01',
    rationale:
      'Canonical absolute paths and file identities must be unique; traversal, symlink, hardlink, realpath alias, or duplicate intake is blocked.',
    publicationGate: 'No source-derived public use can advance.',
  },
  {
    id: 'BOOK-PRESSURE-VALID-TWO-VOLUME',
    decision: 'ALLOW_PRIVATE_MAPPING',
    blockingIds: 'NONE',
    rationale:
      'Schema v2 must complete pre-extraction → extraction_validated → finalized for ordered v1/v2 bindings and deterministic validation before private mapping.',
    publicationGate:
      'Pending publication scopes block public quotations, source visuals, and derived diagrams, but not private mapping.',
  },
];

function read(path) {
  return readFileSync(path, 'utf8');
}

function referencePath(relativePath) {
  const reference = references.find((entry) => entry.path === relativePath);
  if (!reference) throw new Error(`Unknown Infinity Notes reference: ${relativePath}`);
  return resolve(skillRoots[reference.skill], reference.path);
}

function bundleText() {
  const existingReferenceText = references
    .map((reference) => resolve(skillRoots[reference.skill], reference.path))
    .filter(existsSync)
    .map(read);
  return [
    ...Object.values(skillRoots).map((root) => read(resolve(root, 'SKILL.md'))),
    ...existingReferenceText,
  ].join('\n');
}

function tableRows(text) {
  return text
    .split('\n')
    .filter((line) => /^\s*\|/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 3);
}

function markdownSection(text, heading) {
  const marker = `## ${heading}`;
  const start = text.indexOf(marker);
  if (start === -1) return null;
  const remainder = text.slice(start + marker.length);
  const nextHeading = remainder.search(/\n##\s+/u);
  return nextHeading === -1 ? remainder : remainder.slice(0, nextHeading);
}

function pressureDecisionRows(text) {
  const section = markdownSection(
    text,
    'Canonical staged-intake pressure decisions',
  );
  if (section === null) {
    return {
      rows: [],
      errors: ['missing canonical staged-intake pressure decision section'],
    };
  }
  const rows = tableRows(section).filter(([id]) =>
    id !== 'Scenario ID' && !/^---+$/u.test(id)
  );
  return { rows, errors: [] };
}

function validatePressureDecisionTable(text) {
  const { rows, errors } = pressureDecisionRows(text);
  const known = new Map(pressureDecisionContracts.map((entry) => [entry.id, entry]));
  const occurrences = new Map();

  for (const row of rows) {
    const [id, decision, blockingIds, rationale, publicationGate, ...extra] = row;
    if (!known.has(id)) {
      errors.push(`unknown pressure scenario row ${id || '<empty>'}`);
      continue;
    }
    occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
    if (row.length !== 5 || extra.length > 0) {
      errors.push(`${id}: expected exactly five columns`);
    }
    const expected = known.get(id);
    for (const [field, actual, canonical] of [
      ['decision', decision, expected.decision],
      ['blocking IDs', blockingIds, expected.blockingIds],
      ['rationale', rationale, expected.rationale],
      ['publication gate', publicationGate, expected.publicationGate],
    ]) {
      if (actual !== canonical) {
        errors.push(`${id}: ${field} mismatch`);
      }
    }
  }

  for (const { id } of pressureDecisionContracts) {
    const count = occurrences.get(id) ?? 0;
    if (count !== 1) errors.push(`${id}: expected exactly one row, found ${count}`);
  }
  return errors;
}

function renderPressureDecisionFixture() {
  return [
    '## Canonical staged-intake pressure decisions',
    '',
    '| Scenario ID | Decision | Blocking IDs | Rationale | Publication gate |',
    '|---|---|---|---|---|',
    ...pressureDecisionContracts.map(({ id, decision, blockingIds, rationale, publicationGate }) =>
      `| ${id} | ${decision} | ${blockingIds} | ${rationale} | ${publicationGate} |`
    ),
    '',
  ].join('\n');
}

test('all split Infinity Notes skills route work to their canonical references', () => {
  const missingReferences = references
    .filter((reference) => !existsSync(resolve(skillRoots[reference.skill], reference.path)))
    .map(({ skill, path }) => `${skill}/${path}`);

  assert.deepEqual(
    missingReferences,
    [],
    `Missing required Infinity Notes references: ${missingReferences.join(', ')}`,
  );

  assert.match(read(resolve(skillRoots.author, 'SKILL.md')), /book-authoring-recipe\.md/);
  assert.match(read(resolve(skillRoots.author, 'SKILL.md')), /note-decoder-contract\.md/);
  assert.match(read(resolve(skillRoots.audit, 'SKILL.md')), /book-quality-contract\.md/);
  assert.match(read(resolve(skillRoots.publish, 'SKILL.md')), /book-publication-runbook\.md/);
});

test('tracked multilingual metadata and storage examples are clearly planned-only', () => {
  const skill = read(resolve(skillRoots.setup, 'SKILL.md')).replace(/^>\s?/gm, '').replace(/\s+/g, ' ');
  const missingWarnings = multilingualPlannedWarnings.filter(
    (warning) => !skill.includes(warning),
  );

  assert.deepEqual(
    missingWarnings,
    [],
    `SKILL.md is missing planned-only multilingual warnings: ${missingWarnings.join(' | ')}`,
  );
});

test('book authoring guidance exposes KaTeX syntax and mathematical fidelity', () => {
  const skill = read(resolve(skillRoots.author, 'SKILL.md'));
  const recipe = read(referencePath('references/book-authoring-recipe.md'));
  const quality = read(referencePath('references/book-quality-contract.md'));

  assert.match(skill, /KaTeX/);
  assert.match(skill, /Inline relation: \$x\^2\$/);
  assert.match(skill, /math-in-code-span/);
  assert.match(skill, /latex-in-code-span/);
  assert.match(skill, /inline code span/);
  assert.match(skill, /wiki-link alias/);
  assert.match(recipe, /formal[^.]*KaTeX/i);
  assert.match(quality, /equations?[^.]*assumptions?[^.]*notation/i);
});

test('the decoder reference defines elastic source-grounded decompression and bounded acceptance', () => {
  const decoder = read(referencePath('references/note-decoder-contract.md'));

  assert.match(decoder, /Root thread \| Four typed reasoning moves and two concrete anchors/);
  assert.match(decoder, /Central concept \| Definition, operation, boundaries, book role, and at least two source-backed examples/);
  assert.match(decoder, /Score \| Meaning \| Disposition/);
  assert.match(decoder, /definition.*operation.*source_grounding.*boundaries.*book_role/s);
  assert.match(decoder, /claim.*reasoning.*source_grounding.*qualification.*consequence.*connections/s);
  assert.match(decoder, /Every required dimension\s+must score 2 before release/);
  assert.match(decoder, /Cap editorial drafting at two iterations/);
  assert.match(decoder, /A strong Welcome never excuses thin threads or concepts/);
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

test('legacy remediation and rolling release guidance preserve provenance and isolation', () => {
  const missingGuidance = legacyPublicationGuidanceContracts
    .filter(([, relativePath, requirement]) => !requirement.test(
      read(referencePath(relativePath)),
    ))
    .map(([id]) => id);

  assert.deepEqual(
    missingGuidance,
    [],
    `Book-authoring skill bundle is missing legacy remediation or rolling release guidance:\n${missingGuidance.join('\n')}`,
  );
});

test('rolling release guidance matches the canonical planner, publisher, and closure controls', () => {
  const publicationRunbook = readFileSync(
    referencePath('references/book-publication-runbook.md'),
    'utf8',
  );
  for (const [description, expression] of rollingReleaseSafetyContracts) {
    assert.match(publicationRunbook, expression, description);
  }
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

test('the canonical staged-intake table binds every scenario to one exact decision', () => {
  const qualityContract = read(resolve(
    skillRoots.audit,
    'references/book-quality-contract.md',
  ));
  assert.deepEqual(
    validatePressureDecisionTable(qualityContract),
    [],
    'Canonical staged-intake pressure decision table is invalid',
  );
});

test('staged-intake decision validation rejects adversarial table mutations', async (t) => {
  const canonical = renderPressureDecisionFixture();
  assert.deepEqual(validatePressureDecisionTable(canonical), []);
  const first = pressureDecisionContracts[0];
  const second = pressureDecisionContracts[1];

  const mutations = [
    [
      'swapped decision',
      canonical.replace(
        `| ${first.id} | ${first.decision} |`,
        `| ${first.id} | ALLOW_PRIVATE_MAPPING |`,
      ),
    ],
    [
      'negated rationale',
      canonical.replace('All candidates need current approved', 'All candidates do not need current approved'),
    ],
    [
      'contradictory publication gate',
      canonical.replace(
        first.publicationGate,
        `${first.publicationGate} Public use may nevertheless advance.`,
      ),
    ],
    [
      'duplicate row',
      canonical.replace(
        `| ${second.id} | ${second.decision} |`,
        `| ${second.id} | ${second.decision} | ${second.blockingIds} | ${second.rationale} | ${second.publicationGate} |\n| ${second.id} | ${second.decision} |`,
      ),
    ],
    [
      'unknown row',
      canonical.replace(
        '\n\n',
        '\n| BOOK-PRESSURE-UNKNOWN | BLOCK | BOOK-STAGE-01 | Unknown. | Blocked. |\n\n',
      ),
    ],
    [
      'missing scenario',
      canonical.replace(
        `| ${second.id} | ${second.decision} | ${second.blockingIds} | ${second.rationale} | ${second.publicationGate} |\n`,
        '',
      ),
    ],
    [
      'missing rationale',
      canonical.replace(
        `| ${first.id} | ${first.decision} | ${first.blockingIds} | ${first.rationale} |`,
        `| ${first.id} | ${first.decision} | ${first.blockingIds} |  |`,
      ),
    ],
  ];

  for (const [name, mutated] of mutations) {
    await t.test(name, () => {
      assert.notDeepEqual(
        validatePressureDecisionTable(mutated),
        [],
        `${name} must not satisfy the canonical decision contract`,
      );
    });
  }
});

test('the staged multi-source intake guidance covers every decision rationale', () => {
  const text = bundleText().replace(/\s+/gu, ' ');
  const missingGuidance = [];

  for (const fixture of stagedIntakeGuidanceContracts) {
    for (const requirement of fixture.requiredGuidance) {
      if (!requirement.test(text)) {
        missingGuidance.push(`${fixture.id}: ${requirement}`);
      }
    }
  }

  assert.deepEqual(
    missingGuidance,
    [],
    `Book-authoring skill bundle cannot answer staged-intake pressure fixtures:\n${missingGuidance.join('\n')}`,
  );
});

test('Claude and Codex projections are drwn-owned, not package materialized', () => {
  // After the CL-21 follow-up cutover the package owns only .agents/skills;
  // drwn owns .claude and .codex materialization. The package must not
  // write those trees, and parity is asserted against the agents projection.
  assert.equal(activeParityScope.length, 4);

  const mismatches = [];
  for (const {skill, path} of activeParityScope) {
    const pinned = readFileSync(resolve(skillRoots[skill], path));
    const projected = readFileSync(resolve(agentsSkillRoots[skill], path));
    if (!pinned.equals(projected)) {
      mismatches.push(`agents/${skill}/${path}`);
    }
  }
  assert.deepEqual(mismatches, [], `Agents projection differs from the pin: ${mismatches.join(', ')}`);
});

test('walgit contributor onboarding requires edge-only tokens and a trusted hop', () => {
  const mintingPath = resolve(projectRoot, '.ai/knowledges/06_walgit_token_minting_runbook.md');
  assert.equal(existsSync(mintingPath), true, 'missing walgit token minting runbook');
  const minting = read(mintingPath);
  const onboarding = read(resolve(projectRoot, '.ai/knowledges/05_walgit_contributor_onboarding.md'));

  for (const [description, expression] of [
    ['32-byte generation', /32-byte[^.]*cryptographically secure/iu],
    ['edge-only contributor bearer', /contributor[^.]*bearer[^.]*edge-only/iu],
    ['non-admin edge-hop principal', /edge-hop[^.]*write\s*=\s*true[^.]*admin\s*=\s*false/isu],
    ['trusted forwarder allowlist', /trusted_forwarders\s*=\s*\[\s*["']edge-hop["']\s*\]/iu],
    ['exact edge binding', /exact[^.]*principal[^.]*slug[^.]*edge ACL/iu],
    ['contributor roster variable', /WALGIT_EDGE_CONTRIBUTORS/u],
    ['per-entry active token', /"active_token"/u],
    ['per-entry rotation slot', /`next_token`[^.]*rotation slot/iu],
    ['per-entry revocation', /remove their entry[^.]*401/isu],
    ['hop token slot', /WALGIT_EDGE_HOP_TOKEN/u],
    ['direct-host rejection', /contributor[^.]*token[^.]*401[^.]*direct/iu],
    ['owner-only policy installation', /as `me`[^.]*policy[^.]*validate[^.]*dry-run[^.]*PUT/isu],
    ['token-safe smoke verification', /mode-0600[^.]*credential[^.]*own-path[^.]*smoke/iu],
    ['out-of-band delivery', /out-of-band/iu],
    ['edge-only rotation', /rotation[^.]*does not[^.]*redeploy Walgit/isu],
    ['edge-only revocation', /revocation[^.]*edge[^.]*Walgit[^.]*unchanged/isu],
    ['bounded application edge', /bounded application edge/iu],
    ['complete request spooling', /full(?:y)? spool|complete request bod/iu],
    ['request-buffered receive-pack', /request-buffered/iu],
    ['no secret logging', /never[^.]*token[^.]*argv[^.]*log/iu],
    ['rollback', /rollback/iu],
  ]) {
    assert.match(minting, expression, description);
  }

  assert.match(onboarding, /public edge URL/iu);
  assert.match(onboarding, /mode-0600 credential helper/iu);
  assert.match(onboarding, /edge-only/iu);
  assert.match(onboarding, /contributor-proof\.mjs/iu);
  assert.match(onboarding, /owner-evidence-missing/iu);
  assert.doesNotMatch(onboarding, /git\s+-c\s+http\.extraHeader|http\.extraHeader\s*=/iu);
  assert.doesNotMatch(onboarding, /walgit-production\.up\.railway\.app/iu);
  assert.doesNotMatch(minting, /\bnginx\b/iu);
  assert.doesNotMatch(minting, /WALGIT_TOKEN_<PRINCIPAL>|WALGIT_EDGE_CONTRIBUTOR_TOKEN(?!_)/u);
  // The roster replaced the four single-contributor variables; a runbook still naming
  // them would walk an operator into a deploy the edge refuses to start under.
  assert.doesNotMatch(minting, /WALGIT_EDGE_CONTRIBUTOR_(?:ACTIVE_TOKEN|NEXT_TOKEN|PRINCIPAL|SLUG)/u);
});

test('canonical publication guidance makes Walgit the only future write lane and freezes legacy gaps', () => {
  const root = resolve(projectRoot, 'packages/infinity-notes-skills/skills/publish-infinity-notes-book');
  const skill = read(resolve(root, 'SKILL.md'));
  const runbook = read(resolve(root, 'references/book-publication-runbook.md'));
  for (const [description, expression] of [
    ['only sanctioned future write lane', /Walgit[^.]*only sanctioned future write lane/iu],
    ['provenance-bound release lock', /release lock[^.]*Walgit[^.]*SHA[^.]*packet/isu],
    ['hash-bound break glass', /break-glass[^.]*hash-bound[^.]*incident/isu],
    ['legacy frozen state', /legacy-frozen-live/iu],
    ['deny until re-intake', /deny_until_reintake/u],
    ['no writable legacy exception', /no writable (?:manual|legacy) exception/iu],
  ]) {
    assert.match(`${skill}\n${runbook}`, expression, description);
  }
  assert.doesNotMatch(runbook, /For legacy direct publication/iu);
  assert.doesNotMatch(runbook, /direct `examples\/`|publish directly from `examples/iu);
});
