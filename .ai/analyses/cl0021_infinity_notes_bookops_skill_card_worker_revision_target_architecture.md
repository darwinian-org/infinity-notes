# Infinity Notes BookOps Skill/Card/Worker Revision Target Architecture

**Issue:** CL-21
**Date:** 2026-08-16
**Status:** Proposed follow-up, dependency-blocked on CL-21 repository migration
Gate 20
**Decision:** After the repository migration lands a stable BookOps CLI,
schema, and runbook contract, consolidate Infinity Notes skill, Card, and
Worker authoring into one monorepo-owned canonical source tree under
`packages/infinity-notes-skills/`; preserve the capability Card identity
`@darwinian-org/infinity-notes`; create a true Worker Blueprint
`@darwinian-org/infinity-notes-worker`; remove the five compatibility
workflows from supported distribution surfaces; and split projection ownership
so the package owns only `.agents/skills` while `drwn` owns `.claude/skills`,
`.codex/skills`, and Worker materialization.
**Primary references:**
`.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`,
`.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_task_plan.md`,
`/Users/pureicis/dev/darwinian-cards/cards/infinity-notes`,
`packages/infinity-notes-skills/`

---

## Executive summary

The repository migration plan intentionally excludes Infinity Notes skill, Card,
and Worker changes until BookOps exposes a stable operator contract. That
exclusion is correct, but it means the current agent tooling remains split
across three incompatible authority paths:

1. the active project Worker root is a capability Card
   `@darwinian-org/infinity-notes@0.1.2`;
2. its explicit mutable source lives outside this repository at
   `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes`; and
3. `packages/infinity-notes-skills/` claims to be the canonical source for
   Infinity Notes skills, but it also ships five legacy compatibility skills, a
   separate generated compatibility Card, and a projection script that writes
   into paths already owned by `drwn`.

The result is not execution-safe for a BookOps hard cut. There is no true
Blueprint source, project projections have dual owners, the package and Card
source disagree about authority, and several skill surfaces still describe
direct upload/rebuild or pre-BookOps operating assumptions.

The follow-up architecture therefore does four things:

1. moves all supported mutable authoring into the repository package;
2. keeps one supported modern capability surface, not modern-plus-legacy;
3. separates reusable capability Cards from project Worker intent by creating a
   real Blueprint; and
4. requires writing-skills style RED/GREEN/REFACTOR pressure testing before any
   revised skill or Card is published or materialized.

The explicit `darwinian-cards` source is not ignored. It is treated as the
migration input for the existing `@darwinian-org/infinity-notes` Card identity,
then retired from the authoritative workflow once the monorepo-owned source is
established and verified.

## 1. Why this follow-up exists

The CL-21 repository migration plan deliberately excludes:

- `packages/infinity-notes-skills/**`;
- `.agents/skills/`, `.claude/skills/`, and `.codex/skills/`;
- Card creation, revision, publication, and installation;
- project Worker intent such as `.agents/drwn/card.lock`; and
- downstream `drwn` materialization.

That boundary remains correct. BookOps must first stabilize the repository-side
contract it expects skills to use. This document starts where the repository
migration stops:

- once `pnpm bookops` exists and is accepted;
- once schema-v2 handoffs, release closure, and operator runbooks are stable;
- once direct publication bypasses are removed; and
- once the stable operating contract is evidence, not design speculation.

Until then, any skill/Card/Worker rewrite would either duplicate repository
design work or encode an unstable interface.

## 2. Evidence-backed starting point

### 2.1 Explicit Card source and active project state

The current project does have a real mutable source for the active Infinity
Notes Card:

- explicit source path:
  `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes`;
- `drwn card source show` reports it as the source for
  `@darwinian-org/infinity-notes`;
- `drwn card source doctor` reports that source healthy; and
- the current project lock installs `@darwinian-org/infinity-notes@0.1.2` as a
  `kind: "card"` Worker root with no Blueprint members.

That last point matters: the project is not currently driven by a true Worker
Blueprint. It uses a capability Card directly as the project root.

### 2.2 Package state

`packages/infinity-notes-skills/` currently contains:

- nine canonical skill directories under `skills/`;
- four modern skills:
  `setup-infinity-notes-project`,
  `author-infinity-notes-book`,
  `audit-infinity-notes-book`,
  `publish-infinity-notes-book`;
- five compatibility skills:
  `scaffold-platform`,
  `create-book`,
  `capture-epub`,
  `author-notes`,
  `deploy-book`;
- a generated compatibility Card source
  `@infinity-notes/notes-skills` under `cards/notes-skills`; and
- plugin and bundle manifests that still advertise the broader legacy-plus-new
  surface.

The package README says the monorepo package is the canonical source for
Infinity Notes skills. That statement is only partially true today because the
active modern capability Card source still lives in `darwinian-cards`.

### 2.3 Source drift and projection conflict

The active external Card source and the package are not independent products,
but they are also not a single authority:

- the package contains five additional legacy skills absent from the active
  Card source;
- the modern `setup` and `publish` skill copies already differ between the two
  trees, even if the current diffs are editorial rather than semantic; and
- the package projection script writes modern skills into `.agents/skills`,
  `.claude/skills`, and `.codex/skills`, while the current `drwn` write record
  already claims `.claude/skills` and `.codex/skills`.

This is the core topology bug: the package and `drwn` both believe they own
some of the same generated targets.

### 2.4 Current distribution and identity constraints

The repo-local package metadata and docs imply several constraints the follow-up
must respect:

- the plugin namespace `infinity-notes` is already public and should not be
  renamed casually;
- the package expects generated card skill copies, not hand-edited bundled
  skill directories;
- the package is already positioned as the canonical authoring checkout for the
  public mirror; and
- the active Card identity `@darwinian-org/infinity-notes` already exists in
  the local immutable store and the project lock.

The follow-up should therefore consolidate authority without inventing a new
project capability identity or creating a second long-lived modern Card name.

## 3. Goals

1. Establish one supported mutable source of truth for modern Infinity Notes
   skills, capability Card content, and Worker Blueprint composition.
2. Encode the accepted BookOps hard-cut operating contract into the four modern
   skills without preserving direct pre-BookOps publication paths.
3. Preserve the existing capability Card identity
   `@darwinian-org/infinity-notes` while moving its mutable source into the
   monorepo.
4. Introduce a true Blueprint identity
   `@darwinian-org/infinity-notes-worker` so project Worker intent is separate
   from reusable capability content.
5. Remove dual ownership of generated projections and downstream files.
6. Remove the five compatibility workflows from supported bundle, plugin, Card,
   and installation surfaces.
7. Require explicit RED/GREEN/REFACTOR pressure testing for every revised skill
   before local publish, project apply, or downstream materialization.
8. Keep approval boundaries separate:
   local source edits, local immutable publish, project apply/pin, downstream
   write, mirror push, and catalog publication are distinct decisions.

## 4. Non-goals

This follow-up does not:

- redesign BookOps repository contracts already accepted by CL-21;
- preserve backward compatibility for the five compatibility skill workflows;
- create a permanent overlay Card that mixes old and new operating models;
- require or assume remote Card push, catalog publication, or plugin release in
  the same session as local source revision;
- mutate `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes` as part of
  the monorepo execution plan without separate approval in that repository;
- hand-edit generated bundled skill copies, generated worker files, or
  downstream `.claude`/`.codex` skill projections;
- replace `drwn` with custom projection logic for Worker installation; or
- add a fifth operator skill solely for BookOps orchestration in this issue.
  BookOps operation remains a repository CLI and runbook responsibility unless a
  future issue proves an operator skill is needed.

## 5. Design questions and answers

### SCQA A — Which tree becomes authoritative?

- **Situation:** The active capability Card source already exists explicitly in
  `darwinian-cards`, while the monorepo package already claims canonical skill
  authorship and owns the public mirror workflow.
- **Complication:** Keeping both editable makes every future revision a
  three-way sync problem across package skills, external Card source, and
  generated projections.
- **Questions:** Where should maintainers edit modern skills? Where should the
  capability Card source live? How do we stop drift from reappearing?
- **Answers:** The monorepo package becomes the only supported mutable authoring
  tree. The external `darwinian-cards` source is used once as migration input
  for the `@darwinian-org/infinity-notes` identity, then removed from the
  authoritative workflow. All future edits happen in
  `packages/infinity-notes-skills/`.

### SCQA B — Why split capability Card and project Worker now?

- **Situation:** The current project root uses a capability Card directly.
- **Complication:** A capability Card describes reusable skills; a project root
  describes selected Worker intent. Keeping them identical hides the boundary
  between reusable content revision and project installation state.
- **Questions:** How does a project pin the accepted capability set? How do we
  roll Worker intent independently from raw skill content? How does `drwn`
  express provenance cleanly?
- **Answers:** Preserve `@darwinian-org/infinity-notes` as the capability Card.
  Create `@darwinian-org/infinity-notes-worker` as a true Blueprint whose
  `composedFrom` list includes the exact accepted capability Card ref. Projects
  apply the Blueprint, not the capability Card directly.

### SCQA C — Why hard-cut the five compatibility skills?

- **Situation:** The package still ships both legacy and modern workflows.
- **Complication:** The compatibility skills encode the very direct upload,
  rebuild, and pre-BookOps assumptions the repository migration is eliminating.
  Keeping them as supported surfaces encourages wrong operator behavior and
  doubles every future revision/testing obligation.
- **Questions:** Can we keep them “just in case”? Would a compatibility bundle
  reduce migration risk? Do plugin consumers need them preserved?
- **Answers:** No supported surface keeps them. The hard cut removes them from
  bundle/plugin/Card/install docs after BookOps Gate 20. Historical copies may
  remain in repo history or `docs/legacy/`, but they are not distributed,
  materialized, or described as current.

### SCQA D — Why split projection ownership?

- **Situation:** The package can copy skills into local agent directories, and
  `drwn` can also materialize skills into those directories.
- **Complication:** Dual ownership means drift is ambiguous and safe writes are
  undefined.
- **Questions:** Which tool owns which generated surface? How does a developer
  tell drift from expected state? How do we test it?
- **Answers:** The package owns only the portable repository-local
  `.agents/skills` projection. `drwn write` owns `.claude/skills`,
  `.codex/skills`, `.agents/drwn/generated/**`, and future Worker
  materialization. The projection map and tests are rewritten so these
  responsibilities cannot overlap silently.

## 6. Selected architecture

### 6.1 Canonical topology

The final supported mutable layout is:

```text
packages/infinity-notes-skills/
├── skills/
│   ├── setup-infinity-notes-project/
│   ├── author-infinity-notes-book/
│   ├── audit-infinity-notes-book/
│   └── publish-infinity-notes-book/
├── cards/
│   └── infinity-notes/
│       ├── card.json
│       └── skills/                  # generated from ../skills
├── workers/
│   └── infinity-notes-worker/
│       └── card.json                # kind:"blueprint"
├── bundle.json
├── .claude-plugin/
├── .codex-plugin/
└── scripts/
```

There is one human-edited modern skill tree, one generated capability Card
bundle, and one Blueprint source. The old `cards/notes-skills/` compatibility
source leaves the supported tree.

### 6.2 Identity and versioning

- Capability Card identity remains `@darwinian-org/infinity-notes`.
- Worker Blueprint identity becomes `@darwinian-org/infinity-notes-worker`.
- The first BookOps-aligned capability Card release is a breaking release from
  the current `0.1.2` line. Execution must choose a non-patch SemVer bump based
  on the current published state and maintainer policy.
- The Blueprint has its own version lifecycle and composes an exact capability
  Card ref, not a floating description.

### 6.3 Source migration rule

The external source
`/Users/pureicis/dev/darwinian-cards/cards/infinity-notes` is the migration
input for metadata, identity, and current bundled skill shape. It is not the
ongoing authoring home after consolidation.

The follow-up execution imports its relevant content into
`packages/infinity-notes-skills/cards/infinity-notes/`, verifies structural
equivalence with `drwn card source doctor`, and leaves the external repository
unchanged unless a separate cross-repository cleanup is explicitly authorized.

### 6.4 Projection ownership

Projection ownership becomes:

| Surface | Owner | Source |
| --- | --- | --- |
| `packages/infinity-notes-skills/skills/**` | human-edited canonical source | monorepo |
| `packages/infinity-notes-skills/cards/infinity-notes/skills/**` | package generator | `sync:cards` |
| `.agents/skills/**` | package generator | `sync:projections` |
| `.claude/skills/**` | `drwn write` | applied Blueprint |
| `.codex/skills/**` | `drwn write` | applied Blueprint |
| `.agents/drwn/generated/**` | `drwn write` | applied Blueprint |
| `.agents/drwn/card.lock` and project config | `drwn apply` / `drwn pin` | project Worker intent |

No supported process hand-edits any generated directory above.

### 6.5 Supported skill surface

Only the four modern skills remain supported:

- `setup-infinity-notes-project`
- `author-infinity-notes-book`
- `audit-infinity-notes-book`
- `publish-infinity-notes-book`

The public plugin namespace remains `infinity-notes`, but its install surface
now exposes only those four skills. The namespace does not require legacy skill
names to survive.

### 6.6 Skill contract revisions

#### `setup-infinity-notes-project`

This skill becomes the BookOps-aware platform/project setup and local
development entrypoint. It must:

- describe the actual scaffolded surface, not planned-but-unshipped commands;
- remove any instruction that implies direct production publication is the
  normal path;
- describe BookOps/operator prerequisites where relevant; and
- stop telling operators to treat `upload.sh` or unauthenticated rebuild
  endpoints as the supported production flow once CL-21 removes those bypasses.

#### `author-infinity-notes-book`

This skill becomes explicitly coordinator-scoped. It must:

- assume an assigned book root, attempt, and fence token;
- forbid shared-path edits and hand-authored completion claims;
- treat handoff state as a generated projection, not as self-asserted truth;
- stop when the assigned token is stale; and
- point to the accepted BookOps repository contract rather than inventing a
  parallel workflow.

#### `audit-infinity-notes-book`

This skill becomes the read-only verification and remediation contract. It
must:

- distinguish observing a gate from accepting it for advancement;
- forbid fabrication or promotion of human/semantic evidence;
- explain when verification is advisory versus blocking; and
- align its remediation language with the accepted repository gates and
  recovery rules.

#### `publish-infinity-notes-book`

This skill becomes the release-ops and closure-dossier contract. It must:

- remove direct raw-object upload/rebuild as a supported production path;
- require the immutable release plan, parity, activation, Pages, live/chat, and
  rollback/closure evidence expected by CL-21;
- make external approval boundaries explicit; and
- avoid claiming a book is published/live/finished until the closure dossier is
  complete.

### 6.7 Capability Card source design

`packages/infinity-notes-skills/cards/infinity-notes/card.json` becomes the
canonical mutable source for `@darwinian-org/infinity-notes`. It includes only
the four modern skills. Its bundled `skills/` directory remains generated from
the canonical `skills/` tree and is validated before local publish.

The old compatibility Card `@infinity-notes/notes-skills` is removed from the
supported source tree. If maintainers want an archival snapshot, it belongs in
history or `docs/legacy/`, not in active manifests.

### 6.8 Worker Blueprint design

`packages/infinity-notes-skills/workers/infinity-notes-worker/card.json`
becomes a `kind: "blueprint"` source with a `composedFrom` list containing the
exact accepted immutable ref for `@darwinian-org/infinity-notes`.

The Blueprint is published locally with `drwn worker publish`, then projects
into the repository via `drwn apply` and `drwn write`. Project intent no longer
uses the raw capability Card as the root.

### 6.9 Distribution surfaces

The following surfaces are all generated from the one canonical topology above:

- `bundle.json`
- `.claude-plugin/plugin.json`
- `.claude-plugin/marketplace.json`
- `.codex-plugin/plugin.json`
- package README/maintainer docs
- generated mirror output
- local immutable Card store publication
- local immutable Blueprint publication

Any manifest still mentioning compatibility skills after the hard cut is a bug.

### 6.10 Approval boundaries

The execution order must preserve these separate decisions:

1. source edits inside `packages/infinity-notes-skills/`;
2. local immutable capability Card publish;
3. local immutable Blueprint publish;
4. project `drwn apply` / `drwn pin`;
5. downstream `drwn write`;
6. mirror sync to a standalone checkout;
7. remote Card push or fetch;
8. catalog publication; and
9. any cleanup in `/Users/pureicis/dev/darwinian-cards`.

None of steps 2 through 9 are implied merely because step 1 succeeded.

## 7. Migration and cutover sequence

This follow-up starts only after CL-21 repository migration Gate 20 confirms
stable CLI/schema/runbook evidence. Then it proceeds in this order:

1. capture RED baseline pressure scenarios against current modern skills and
   current projection/install topology;
2. create the package-owned capability Card source from the explicit external
   source;
3. rewrite manifest and projection ownership tests so the desired topology
   fails before implementation;
4. remove compatibility skills from supported manifests and docs;
5. revise the four modern skills and references to the stable BookOps contract,
   one skill at a time, with RED/GREEN/REFACTOR evidence each time;
6. validate and locally publish the capability Card;
7. create, validate, and locally publish the Worker Blueprint;
8. dry-run project apply and `drwn write`;
9. perform actual apply/write only with explicit approval; and
10. separately decide whether to publish to mirror/catalog or clean up the old
    external source repository.

## 8. Acceptance criteria

The follow-up is complete only when all of the following are true:

1. `packages/infinity-notes-skills/skills/` is the only supported mutable skill
   source.
2. `packages/infinity-notes-skills/cards/infinity-notes/` is the supported
   mutable source for `@darwinian-org/infinity-notes`.
3. `packages/infinity-notes-skills/workers/infinity-notes-worker/` is a valid
   Blueprint source that composes the exact capability Card ref.
4. Supported manifests and install docs reference only the four modern skills.
5. No supported distribution surface references `scaffold-platform`,
   `create-book`, `capture-epub`, `author-notes`, or `deploy-book`.
6. `.agents/skills` is the only package-owned projection target.
7. `.claude/skills`, `.codex/skills`, and `.agents/drwn/generated/**` are
   exclusively `drwn`-owned in both docs and practice.
8. Each revised skill has documented RED baseline rationalizations and GREEN
   verification evidence against BookOps-aligned scenarios.
9. `drwn card source doctor` passes for the package-owned capability Card
   source, and `drwn worker publish` / `drwn card publish` succeed locally on
   reviewed versions.
10. A dry-run `drwn apply @darwinian-org/infinity-notes-worker@<version>` and a
    dry-run `drwn write --dry-run --json` show only the expected project
    intent/projection changes.
11. The project no longer relies on a raw capability Card as its Worker root
    after the approved cutover.
12. The follow-up completion evidence distinguishes local source revision,
    local immutable publication, project cutover, and remote distribution as
    separate approval outcomes.
