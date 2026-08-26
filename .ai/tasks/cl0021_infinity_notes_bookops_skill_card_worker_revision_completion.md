# Infinity Notes BookOps Skill/Card/Worker Revision Completion Evidence

**Issue:** CL-21 follow-up (skill/Card/Worker revision)
**Started:** 2026-08-18
**Status:** In progress — Tasks 1–10 complete
**Plan:** `.ai/tasks/cl0021_infinity_notes_bookops_skill_card_worker_revision_task_plan.md`
**Architecture:** `.ai/analyses/cl0021_infinity_notes_bookops_skill_card_worker_revision_target_architecture.md`
**Dependency:** CL-21 repository migration Gate 20 — accepted.

---

## Task 1: Baseline evidence

- Baseline topology: nine canonical skills (four modern + five
  compatibility), `cards/notes-skills` as the only card source, package
  projections into `.agents`, `.claude`, and `.codex`, `drwn status`
  reporting `@darwinian-org/infinity-notes@0.1.2` as the active worker
  root.
- Package baseline: 20/20 tests, identity/Markdown/inventory checks
  green; `sync:projections --check` green.
- RED pressure scenarios were captured as the structural test file
  `packages/bookops/test/followup-topology.test.ts` (four-skill-only
  bundle, `cards/infinity-notes` slug, `.agents`-only projection map,
  legacy absence, blueprint shape) — RED before the cutover, green after.

## Task 2: Failing structural tests

- `followup-topology.test.ts` written RED-first: bundle enumerates exactly
  the four modern skills; capability card slug is `cards/infinity-notes`
  with `@darwinian-org/infinity-notes`; `projectProjections` targets only
  `agents`; every compatibility skill absent; Gate-20 runtime contract
  (stable CLI verbs and milestone oracle) pinned.
- Runtime-contract checks (stable CLI, oracle importability) passed from
  the start — the migration contract held.

## Task 3: Package-owned capability Card source

- Imported reviewed metadata from
  `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/card.json`
  into `cards/infinity-notes/card.json` (name, description, license,
  stability, harness, lastValidatedWith) with the four modern includes.
- `card-map.mjs` rewritten: single capability source
  `@darwinian-org/infinity-notes` at slug `infinity-notes`;
  `sync:cards` regenerated bundled copies; `drwn card source doctor`
  reports zero issues.

## Task 4: Dual projection ownership removed

- `projection-map.mjs` cut to the single `agents` projection; `.claude`
  and `.codex` trees removed from the repository; `sync:projections`
  green. The book-skill contract test was rewritten from
  claude/codex parity to agents parity with drwn-ownership semantics
  (19/19, zero skips).

## Task 5: Hard-cut supported manifests

- `bundle.json`, both plugin manifests, and the marketplace listing cut
  to the four modern skills; `cards/notes-skills` and the five
  compatibility skill directories deleted. `validate:skills` reports
  four valid skills; identity and Markdown checks green.

## Tasks 6–9: Skill revisions (RED/GREEN per skill)

- **setup**: added the post-migration operating contract — canonical
  milestone oracle (`derive-milestone.mjs`), release-mode closure gates,
  read-only BookOps verbs, and the explicit removal of direct production
  upload/rebuild as a normal path.
- **author**: assignment boundaries (one canonical book root, no
  shared-path edits), canonical stop conditions, handoffs as
  coordinator-generated state that agents never author or advance, and
  the fixed repository contract.
- **audit**: observation versus acceptance separation, advisory versus
  blocking classification, remediation defined against evidence
  fabrication.
- **publish**: the immutable release chain as the only terminal
  definition; upload/pointer/HTTP success explicitly non-terminal;
  release-incident handling; no second book before closure.
- All projections and card bundles re-synced; package 20/20; contract
  19/19; lint clean.

## Task 10: Worker Blueprint source

- `drwn worker new @darwinian-org/infinity-notes-worker --into
  packages/infinity-notes-skills/workers --no-git` created the
  `kind: "blueprint"` shell; `card source show` reports a valid empty
  blueprint with zero issues. Composition with the exact published
  capability ref intentionally waits for Task 11's reviewed local
  publish.

## Task 11: Local immutable publish smoke

- Capability Card: content changed (modern-includes import, version
  review), so the patch bump `0.1.2 → 0.1.3` was reviewed and published
  locally; `drwn card validate @darwinian-org/infinity-notes@0.1.3` → ok,
  skills diff shows 4→4 with content refresh.
- Blueprint composed with exactly one reviewed immutable ref
  (`composedFrom: ["@darwinian-org/infinity-notes@0.1.3"]`) and published
  locally as `@darwinian-org/infinity-notes-worker@1.0.0`; validation ok;
  `card show` confirms kind `blueprint` with the composed ref.

## Task 12: Dry-run project cutover and approval boundaries

- `drwn apply @darwinian-org/infinity-notes-worker@1.0.0 --dry-run`:
  the project intent would replace the raw capability Card root with the
  Blueprint; content summary lists exactly the four modern skills, no
  extra roots.
- `drwn write --dry-run --json`: `.claude/skills` and `.codex/skills`
  appear only as drwn-managed materialization from the card; managed
  paths are `.agents/drwn/generated/**`. No package-owned projection
  path remains in scope.
- Stop points recorded: actual `drwn apply`, `drwn write`, mirror sync,
  remote push/catalog publication, and any cleanup under
  `/Users/pureicis/dev/darwinian-cards` each require separate explicit
  approval before execution.

## Definition of done status

1. Completion doc holds baseline, RED, publish, and dry-run evidence — yes.
2. Package exposes only the four modern skills — yes.
3. Capability Card source package-owned and healthy — yes (doctor zero issues).
4. Blueprint valid and composed of the exact reviewed ref — yes.
5. Package tests and validations green — yes (20/20 + contract 19/19).
6. Local immutable publish smoke succeeded on approved refs — yes.
7. Project cutover dry-runs clean and understandable — yes.

**Remaining approvals before execution:** `drwn apply`, `drwn write`,
mirror sync, remote publication, darwinian-cards cleanup.
