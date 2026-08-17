# Infinity Notes BookOps Skill/Card/Worker Revision Implementation Plan

> Execute via the plan-execution skill after CL-21 repository migration Gate 20
> is accepted. This follow-up does not authorize any remote publish, catalog
> publication, or cross-repository cleanup by itself.

**Status:** Planning, dependency-blocked on CL-21 repository migration Gate 20
**Created:** 2026-08-16
**Updated:** 2026-08-16
**Goal:** Replace the current split Infinity Notes skill/Card/Worker topology
with one BookOps-aligned canonical source in `packages/infinity-notes-skills/`,
publish a package-owned capability Card and true Worker Blueprint, remove the
five compatibility workflows from supported surfaces, and cut the project over
to `drwn`-managed Worker intent without dual projection ownership.
**Architecture:** Use the stable CL-21 BookOps repository contract as fixed
input. Promote the monorepo package to the sole supported mutable skill/Card
authoring tree, import the current external Card source into that package,
retain the capability identity `@darwinian-org/infinity-notes`, create the
Blueprint `@darwinian-org/infinity-notes-worker`, hard-cut supported manifests
to the four modern skills, and verify every skill revision with
writing-skills-style RED/GREEN/REFACTOR pressure scenarios before any local
publish or project materialization.
**Tech Stack:** Markdown skill sources and references, Node.js ESM validation
scripts, `node --test` package tests, `markdownlint-cli2`, `drwn 1.3.0` Card
and Worker source workflows, local immutable Card store publication, and
project-scoped `drwn apply` / `drwn write`.
**Primary references:**
`.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`,
`.ai/analyses/cl0021_infinity_notes_bookops_skill_card_worker_revision_target_architecture.md`,
`.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_task_plan.md`,
`/Users/pureicis/dev/darwinian-cards/cards/infinity-notes`

---

## 1. Scope boundary

This plan covers only the post-Gate-20 skill/Card/Worker follow-up. It
includes:

- consolidating mutable Infinity Notes skill/Card authoring into
  `packages/infinity-notes-skills/`;
- importing the existing explicit source
  `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes` into a package-owned
  capability Card source;
- revising the four modern skills and their references to the accepted BookOps
  contract;
- removing the five compatibility workflows from supported bundle, plugin, and
  Card surfaces;
- rewriting projection ownership so the package owns only `.agents/skills`;
- creating and locally publishing a true Worker Blueprint;
- dry-running project apply and downstream `drwn` writes; and
- documenting the exact approval boundaries for local publish, project cutover,
  mirror sync, remote push, and catalog publication.

It explicitly excludes:

- repository-side BookOps feature work still covered by the CL-21 migration
  plan;
- direct edits to `.agents/drwn/card.lock`, `.claude/skills`, `.codex/skills`,
  or `.agents/drwn/generated/**`;
- remote Card push, remote catalog publish, or plugin release unless separately
  authorized;
- cleanup edits inside `/Users/pureicis/dev/darwinian-cards` unless separately
  authorized in that repository; and
- any backward-compatibility overlay preserving the five compatibility skills as
  supported install surfaces.

## 2. Execution prerequisites

Do not start implementation until all of the following are true:

1. CL-21 repository migration Gate 20 is accepted and its CLI/schema/runbook
   contract is treated as fixed evidence.
2. The executor has the current dirty-worktree attribution for
   `packages/infinity-notes-skills/**`, `.ai/**`, and any touched repository
   files.
3. The external source path
   `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes` is available
   read-only for comparison/import.
4. The executor has explicit approval before every state-changing `drwn`
   command:
   local publish, project apply, and downstream write are separate approvals.

## Testing strategy (TDD contract)

### Behaviors & invariants

1. Only the four modern skills are supported after cutover.
2. `packages/infinity-notes-skills/skills/**` is the only supported mutable
   skill source.
3. `packages/infinity-notes-skills/cards/infinity-notes/` is the mutable source
   for `@darwinian-org/infinity-notes`.
4. `packages/infinity-notes-skills/workers/infinity-notes-worker/` is a valid
   Blueprint source that composes the exact capability Card ref.
5. The package owns only `.agents/skills/**`; `drwn` owns `.claude/skills`,
   `.codex/skills`, and Worker materialization.
6. No supported skill body instructs the operator to use direct production
   upload/rebuild paths that CL-21 removed.
7. No supported skill invents new repository commands or Worker API endpoints.
8. Every revised skill has RED baseline evidence showing how the old wording
   failed under BookOps pressure.

### Layer ownership (unit / integration / smoke / E2E)

- **Manual RED/GREEN pressure tests:** skill revision behavior and operator
  rationalization capture.
- **Unit/structural tests:** `node --test` package scripts validating card-map,
  projection-map, bundle content, and generator behavior.
- **Package validation:** `validate:skills`, `sync:cards -- --check`,
  `sync:projections -- --check`, and `lint:md`.
- **Source integrity smoke:** `drwn card source doctor` and
  `drwn card source show` for the package-owned capability Card source.
- **Local immutable publish smoke:** `drwn card publish`, `drwn worker publish`,
  `drwn card validate`, and `drwn card show`.
- **Project cutover dry-run:** `drwn apply --dry-run` and
  `drwn write --dry-run --json`.

### TDD sequence (ordered red -> green increments)

1. Record baseline source/project/projection state and current drift.
2. Run RED pressure scenarios against the existing four modern skills and record
   exact rationalizations in the completion doc.
3. Add failing structural tests for the desired source/card/projection topology.
4. Implement the minimal topology change to satisfy those tests.
5. Re-run package tests and validation.
6. For each modern skill, revise one skill at a time:
   baseline RED scenario, minimal doc/reference changes, GREEN rerun, loophole
   closure, then regression checks.
7. Only after green structural and behavioral evidence, run local publish smoke.
8. Only after publish smoke, run project apply/write dry-runs.

### Case catalog

1. Active project root is a raw capability Card instead of a Blueprint.
2. Package bundle still exposes legacy compatibility skills.
3. Package projection map still targets `.claude` or `.codex`.
4. Capability Card source drifts from canonical `skills/`.
5. `setup` still suggests direct production upload/rebuild.
6. `author` still treats handoff or self-report as authoritative.
7. `audit` still collapses observation and acceptance.
8. `publish` still allows bypassing the release dossier.
9. Local publish fails source validation or version-diff checks.
10. `drwn apply --dry-run` proposes unexpected root or lock changes.
11. `drwn write --dry-run --json` proposes unmanaged writes or collisions.

### Harness, fixtures & test data

- Use the current package test runner under `packages/infinity-notes-skills`.
- Record manual RED/GREEN evidence in
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`.
- Use the explicit external source at
  `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes` as import and diff
  input only.
- Use temporary directories for script tests that simulate projection and card
  sync behavior; do not use the real downstream targets as fixtures.

### Commands & environment

- `pnpm --dir packages/infinity-notes-skills run check:identity`
- `pnpm --dir packages/infinity-notes-skills run lint:md`
- `pnpm --dir packages/infinity-notes-skills run validate:skills`
- `pnpm --dir packages/infinity-notes-skills test`
- `pnpm --dir packages/infinity-notes-skills run sync:cards -- --check`
- `pnpm --dir packages/infinity-notes-skills run sync:projections -- --check`
- `drwn status --json --explain`
- `drwn card source show <path> --json`
- `drwn card source doctor <path> --json`
- `drwn card publish --from <path> --json`
- `drwn worker publish --from <path>`
- `drwn apply <ref> --dry-run`
- `drwn write --dry-run --json`

### Required CI jobs / definition of green

Green for this follow-up requires:

- all package-local tests under `pnpm --dir packages/infinity-notes-skills test`
  passing;
- `check:identity`, `lint:md`, `validate:skills`,
  `sync:cards -- --check`, and `sync:projections -- --check` passing;
- `drwn card source doctor` passing for the package-owned capability Card
  source;
- documented GREEN pressure-scenario evidence for each modern skill; and
- clean, expected output from the local publish and dry-run cutover commands.

### Non-goals, manual checks & residual risk

- No remote publish is required for green.
- No cross-repository deletion in `darwinian-cards` is required for green.
- Manual review is required for any version bump chosen for the capability Card
  and Blueprint.
- Skill pressure tests remain partly manual; the completion doc must capture the
  evidence clearly enough for a second operator to audit.

## 3. Task sequence

### Task 1: Lock baseline evidence and create the completion log

**Files:**

- Create:
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Create the completion doc shell**

Create sections for:

- baseline project/Worker state;
- baseline package state;
- RED/GREEN pressure scenarios per skill;
- local publish evidence;
- project apply/write dry-run evidence; and
- approval outcomes.

**Step 2: Record the exact starting state**

Run:

```bash
drwn status --json --explain
drwn card status --json --explain
drwn card source show /Users/pureicis/dev/darwinian-cards/cards/infinity-notes --json
drwn card source doctor /Users/pureicis/dev/darwinian-cards/cards/infinity-notes --json
pnpm --dir packages/infinity-notes-skills run check:identity
pnpm --dir packages/infinity-notes-skills test
pnpm --dir packages/infinity-notes-skills run sync:cards -- --check
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
```

Expected:

- active Worker root is `@darwinian-org/infinity-notes@0.1.2`;
- the explicit external Card source is healthy;
- `sync:projections -- --check` fails until projection ownership is fixed; and
- the completion doc captures exact failure text instead of paraphrasing it.

### Task 2: Add failing structural tests for the desired topology

**Files:**

- Create:
  `packages/infinity-notes-skills/scripts/card-map.test.mjs`
- Modify:
  `packages/infinity-notes-skills/scripts/sync-projections.test.mjs`
  `packages/infinity-notes-skills/scripts/mirror-workflow.test.mjs`

**Step 1: Write the failing tests**

Add tests that assert:

- the only supported bundled skill set is the four modern skills;
- the supported capability Card source slug is `cards/infinity-notes`;
- the package projection map targets only `.agents/skills`; and
- the mirror/bundle surface no longer contains the five compatibility skills.

Representative assertions:

```js
assert.deepEqual(cardMaps, [
  {
    name: "@darwinian-org/infinity-notes",
    slug: "infinity-notes",
    skills: [
      "setup-infinity-notes-project",
      "author-infinity-notes-book",
      "audit-infinity-notes-book",
      "publish-infinity-notes-book",
    ],
  },
]);
```

**Step 2: Run the package tests and verify RED**

Run:

```bash
pnpm --dir packages/infinity-notes-skills test
```

Expected:

- new tests fail because the package still maps `cards/notes-skills`, ships
  compatibility skills, and projects into `.claude` / `.codex`.

### Task 3: Create the package-owned capability Card source

**Files:**

- Create:
  `packages/infinity-notes-skills/cards/infinity-notes/card.json`
- Modify:
  `packages/infinity-notes-skills/scripts/card-map.mjs`
  `packages/infinity-notes-skills/scripts/sync-card-skills.mjs`
  `packages/infinity-notes-skills/README.md`
  `packages/infinity-notes-skills/MAINTAINERS.md`
  `packages/infinity-notes-skills/CLAUDE.md`

**Step 1: Import the existing explicit source metadata**

Use the external source only as input. The new package-owned manifest should
preserve:

- `name: "@darwinian-org/infinity-notes"`;
- the reviewed description/license/stability fields; and
- the four modern skill includes only.

**Step 2: Update card-map to the new supported source**

Replace the old compatibility map with the new capability Card source:

```js
export const MODERN_SKILLS = [
  "setup-infinity-notes-project",
  "author-infinity-notes-book",
  "audit-infinity-notes-book",
  "publish-infinity-notes-book",
];
```

```js
export const cardMaps = [
  {
    name: "@darwinian-org/infinity-notes",
    slug: "infinity-notes",
    cardDir: join(rootDir, "cards", "infinity-notes"),
    targetDir: join(rootDir, "cards", "infinity-notes", "skills"),
    skills: MODERN_SKILLS,
  },
];
```

**Step 3: Run card sync and doctor the new source**

Run:

```bash
pnpm --dir packages/infinity-notes-skills run sync:cards
drwn card source doctor packages/infinity-notes-skills/cards/infinity-notes --json
```

Expected:

- bundled skill copies are generated from the canonical `skills/` tree; and
- the new package-owned capability Card source is structurally valid.

**Step 4: Re-run the package tests**

Run:

```bash
pnpm --dir packages/infinity-notes-skills test
pnpm --dir packages/infinity-notes-skills run sync:cards -- --check
```

Expected:

- the new card-map tests move to green;
- remaining failures, if any, are now about projections or legacy manifests.

### Task 4: Remove dual projection ownership

**Files:**

- Modify:
  `packages/infinity-notes-skills/scripts/projection-map.mjs`
  `packages/infinity-notes-skills/scripts/sync-projections.test.mjs`
  `packages/infinity-notes-skills/README.md`
  `packages/infinity-notes-skills/MAINTAINERS.md`

**Step 1: Write the `.agents`-only target expectation**

Ensure the tests explicitly reject `.claude` and `.codex` package projections.

**Step 2: Implement the minimal projection-map change**

Final supported projection map:

```js
export const projectProjections = [
  {
    name: "agents",
    sourceRoot: resolve(packageRoot, "skills"),
    targetRoot: resolve(repositoryRoot, ".agents", "skills"),
    skills: MODERN_PROJECT_SKILLS,
  },
];
```

**Step 3: Verify GREEN**

Run:

```bash
pnpm --dir packages/infinity-notes-skills test
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
```

Expected:

- structural tests pass; and
- projection drift now reflects only `.agents/skills`, not `drwn`-owned paths.

### Task 5: Hard-cut supported manifests and install surfaces

**Files:**

- Modify:
  `packages/infinity-notes-skills/bundle.json`
  `packages/infinity-notes-skills/.codex-plugin/plugin.json`
  `packages/infinity-notes-skills/.claude-plugin/plugin.json`
  `packages/infinity-notes-skills/.claude-plugin/marketplace.json`
  `packages/infinity-notes-skills/package.json`
  `packages/infinity-notes-skills/README.md`
  `packages/infinity-notes-skills/MAINTAINERS.md`
  `packages/infinity-notes-skills/MIRROR_POLICY.md`
  `packages/infinity-notes-skills/CLAUDE.md`
- Delete:
  `packages/infinity-notes-skills/cards/notes-skills/`
  `packages/infinity-notes-skills/skills/scaffold-platform/`
  `packages/infinity-notes-skills/skills/create-book/`
  `packages/infinity-notes-skills/skills/capture-epub/`
  `packages/infinity-notes-skills/skills/author-notes/`
  `packages/infinity-notes-skills/skills/deploy-book/`

**Step 1: Remove legacy skills from supported manifests**

Update every supported manifest so only the four modern skills remain.

**Step 2: Update docs to match the hard cut**

README and maintainer docs must:

- describe the package-owned capability Card and Blueprint source layout;
- stop advertising `@infinity-notes/notes-skills`;
- stop instructing consumers to expect the five compatibility skills; and
- document that `drwn` owns `.claude` / `.codex` materialization.

**Step 3: Verify GREEN**

Run:

```bash
pnpm --dir packages/infinity-notes-skills run check:identity
pnpm --dir packages/infinity-notes-skills run validate:skills
pnpm --dir packages/infinity-notes-skills test
```

Expected:

- all supported manifests and tests reflect the four-skill surface only.

### Task 6: RED/GREEN/REFACTOR the `setup` skill

**Files:**

- Modify:
  `packages/infinity-notes-skills/skills/setup-infinity-notes-project/SKILL.md`
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Record the RED baseline**

Run a pressure scenario against the current `setup` skill that asks for a
production-facing Infinity Notes operation after BookOps Gate 20. Capture the
exact rationalization if it still recommends direct `upload.sh`, raw Worker
rebuild, or planned-but-unimplemented commands.

**Step 2: Write the minimal revision**

Revise the skill so it:

- describes only the current accepted framework and BookOps-adjacent setup
  surface;
- removes instructions that make direct production mutation sound normal;
- does not invent unpublished CLI or Worker API capabilities; and
- clearly distinguishes local scaffold/dev flows from release flows.

**Step 3: Verify GREEN**

Re-run the same scenario and record the response in the completion doc.

**Step 4: Run package validation**

Run:

```bash
pnpm --dir packages/infinity-notes-skills run lint:md
pnpm --dir packages/infinity-notes-skills run validate:skills
```

### Task 7: RED/GREEN/REFACTOR the `author` skill

**Files:**

- Modify:
  `packages/infinity-notes-skills/skills/author-infinity-notes-book/SKILL.md`
  `packages/infinity-notes-skills/skills/author-infinity-notes-book/references/book-authoring-recipe.md`
  `packages/infinity-notes-skills/skills/author-infinity-notes-book/references/note-decoder-contract.md`
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Record the RED baseline**

Use a scenario where an agent is asked to continue authoring after a stale
assignment, infer completion from its own edits, or touch shared paths. Record
the failure mode verbatim.

**Step 2: Implement the minimal BookOps-aligned revision**

Make the skill explicit about:

- assigned book root and stop conditions;
- no shared-path edits;
- no self-authored handoff authority;
- no advancement when the token is stale; and
- dependence on the accepted repository-side contract.

**Step 3: Verify GREEN and regressions**

Re-run the same scenario and one adjacent scenario about handoff/projection
authority. Record the results.

### Task 8: RED/GREEN/REFACTOR the `audit` skill

**Files:**

- Modify:
  `packages/infinity-notes-skills/skills/audit-infinity-notes-book/SKILL.md`
  `packages/infinity-notes-skills/skills/audit-infinity-notes-book/references/book-quality-contract.md`
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Record the RED baseline**

Use a scenario where a validator result, handoff, or human/semantic record is
present but advancement still requires distinct acceptance. Capture the wrong
response if the current wording collapses those concepts.

**Step 2: Implement the minimal revision**

Revise the skill so it distinguishes:

- observation versus advancement acceptance;
- advisory versus blocking outcomes; and
- legitimate remediation versus evidence fabrication.

**Step 3: Verify GREEN**

Re-run the scenario and record the corrected behavior.

### Task 9: RED/GREEN/REFACTOR the `publish` skill

**Files:**

- Modify:
  `packages/infinity-notes-skills/skills/publish-infinity-notes-book/SKILL.md`
  `packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md`
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Record the RED baseline**

Use a scenario that pressures the current publish skill to call a book
"published" after upload/rebuild but before immutable parity, activation,
Pages, live/chat, and closure evidence exist.

**Step 2: Implement the minimal revision**

Make the publish surface require the accepted CL-21 release dossier and reject
direct raw-object upload/rebuild as the supported production path.

**Step 3: Verify GREEN**

Re-run the scenario and record the corrected stop condition and evidence
requirements.

**Step 4: Run full package validation**

Run:

```bash
pnpm --dir packages/infinity-notes-skills run lint:md
pnpm --dir packages/infinity-notes-skills run validate:skills
pnpm --dir packages/infinity-notes-skills test
pnpm --dir packages/infinity-notes-skills run sync:cards -- --check
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
```

### Task 10: Create and validate the Worker Blueprint source

**Files:**

- Create:
  `packages/infinity-notes-skills/workers/infinity-notes-worker/card.json`
- Modify:
  `packages/infinity-notes-skills/README.md`
  `packages/infinity-notes-skills/MAINTAINERS.md`
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Create the Blueprint source**

Run:

```bash
drwn worker new @darwinian-org/infinity-notes-worker --into packages/infinity-notes-skills/workers --no-git
```

Expected:

- a `kind: "blueprint"` source exists at
  `packages/infinity-notes-skills/workers/infinity-notes-worker`.

**Step 2: Compose the exact capability Card ref**

Do not compose the Blueprint yet. Composition happens in Task 11 after the
reviewed local capability Card publish produces the exact immutable ref.

**Step 3: Verify the empty source**

Run:

```bash
drwn card source show packages/infinity-notes-skills/workers/infinity-notes-worker --json
```

Expected:

- the source is a valid `kind: "blueprint"` shell awaiting the exact capability
  Card ref.

### Task 11: Local immutable publish smoke

**Files:**

- Modify:
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Publish the capability Card locally**

Run only with explicit approval:

```bash
drwn card publish --from packages/infinity-notes-skills/cards/infinity-notes --json
drwn card validate @darwinian-org/infinity-notes@<new-version> --json
drwn card show @darwinian-org/infinity-notes@<new-version> --json
```

Here `<new-version>` is the reviewed version string published in this step.

**Step 2: Compose the Blueprint with that exact published ref**

Run:

```bash
drwn worker compose packages/infinity-notes-skills/workers/infinity-notes-worker --add @darwinian-org/infinity-notes@<new-version>
drwn card source show packages/infinity-notes-skills/workers/infinity-notes-worker --json
```

Expected:

- `composedFrom` contains exactly one reviewed immutable capability Card ref.

**Step 3: Publish the Blueprint locally**

Run only with explicit approval:

```bash
drwn worker publish --from packages/infinity-notes-skills/workers/infinity-notes-worker
drwn card validate @darwinian-org/infinity-notes-worker@<new-version> --json
drwn card show @darwinian-org/infinity-notes-worker@<new-version> --json
```

**Step 4: Record consent-impact and version evidence**

The completion doc must record:

- exact published refs;
- structural diff/consent-impact summary;
- whether the chosen bump matches the reviewed change scope; and
- any follow-up blocker before project cutover.

### Task 12: Dry-run project cutover and document approval boundaries

**Files:**

- Modify:
  `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_completion.md`

**Step 1: Preview project root replacement**

Run:

```bash
drwn apply @darwinian-org/infinity-notes-worker@<new-version> --dry-run
```

Expected:

- project intent would replace the raw capability Card root with the Blueprint;
- no unexpected extra roots appear.

**Step 2: Preview downstream writes**

Run:

```bash
drwn write --dry-run --json
```

Expected:

- `.claude/skills`, `.codex/skills`, and `.agents/drwn/generated/**` are shown
  as `drwn`-managed materialization;
- no package-owned `.claude` or `.codex` projection path remains in scope.

**Step 3: Record the stop points**

Document that actual execution requires separate explicit approval for:

- `drwn apply`;
- `drwn write`;
- mirror sync into a standalone checkout;
- any remote push/catalog publication; and
- any cleanup in `/Users/pureicis/dev/darwinian-cards`.

## 4. Definition of done

This plan is executed successfully only when:

1. the completion doc contains exact baseline, RED/GREEN, local publish, and
   cutover evidence;
2. the package exposes only the four modern skills;
3. the capability Card source is package-owned and healthy;
4. the Blueprint source is valid and composes the exact reviewed capability
   Card ref;
5. package tests and validations are green;
6. the local immutable publish smoke succeeds on approved refs; and
7. the project cutover dry-runs are clean and understandable enough for a
   separate approval decision.

## 5. Execution handoff

This follow-up is intentionally split from CL-21 repository migration. When the
dependency gate is satisfied, execute it in a dedicated implementation session.
Recommended order:

1. run Tasks 1 through 5 to fix topology and supported surfaces;
2. run Tasks 6 through 9 one skill at a time with RED/GREEN evidence;
3. stop for approval before Task 11 local publish; and
4. stop again before any actual `drwn apply`, `drwn write`, mirror sync, or
   remote publication.
