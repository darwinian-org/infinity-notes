# Migrate Workspace to pnpm Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace Yarn Classic workspace usage with pnpm as the canonical package manager for the Infinity Notes monorepo.

**Architecture:** The repo remains a small package workspace rooted at `packages/*`. pnpm owns dependency installation and lockfile generation through `pnpm-workspace.yaml`, while each package keeps its existing scripts. Local package dependencies use the `workspace:*` protocol so pnpm always links local workspace packages instead of trying to resolve them from the registry.

**Tech Stack:** pnpm 10.x, Node.js 18+, TypeScript, Vitest, tsup, Vite, Hono, Wrangler, Cloudflare Workers, Cloudflare Pages.

---

## Context

The current repo uses a root `package.json` with a Yarn-compatible `workspaces` field and a generated `yarn.lock`. Running `pnpm --version` in this repo currently warns:

```text
The "workspaces" field in package.json is not supported by pnpm. Create a "pnpm-workspace.yaml" file instead.
```

The active workspace packages are:

- `packages/note-processor` (`@infinity-notes/note-processor`)
- `packages/worker` (`@infinity-notes/worker`)
- `packages/frontend` (`@infinity-notes/frontend`)
- `packages/create-infinity-notes` (`create-infinity-notes`)

The old Next example projects under `examples/demo-01` and `examples/surfaces-and-essences-next` contain their own `package-lock.json` files. They should stay outside the pnpm workspace unless this task is explicitly expanded to migrate legacy examples too.

## Target State

The target state is:

1. `pnpm install` works at the repository root without workspace warnings.
2. `pnpm-lock.yaml` is the only root package-manager lockfile.
3. `yarn.lock` is removed.
4. Local workspace dependencies use `workspace:*`.
5. Package commands work through `pnpm --filter ...`.
6. Recursive package checks work through `pnpm -r`.
7. All package tests and builds pass under pnpm.
8. Documentation and task commands no longer instruct maintainers to use Yarn for this repo.
9. Legacy example apps are either explicitly left npm-managed or migrated in a separate task.

## Strategy Options Considered

### Option A: Minimal pnpm Workspace Migration

Add `pnpm-workspace.yaml` with `packages/*`, set `packageManager`, switch local dependencies to `workspace:*`, regenerate the lockfile, and update commands. Leave legacy example apps outside the workspace.

**Pros:**
- Lowest risk.
- Matches the active monorepo shape.
- Avoids mixing old Next/npm examples into the current Vite/Hono package graph.
- Keeps the migration focused and easy to verify.

**Cons:**
- Example apps with `package-lock.json` remain npm-managed.
- Future contributors need a clear note that `examples/*-next` are legacy standalone projects.

### Option B: Full Repo pnpm Migration Including Examples

Add `packages/*` and `examples/*` to `pnpm-workspace.yaml`, convert example lockfiles, and update example docs.

**Pros:**
- One package manager for all Node code in the repo.
- Root-level recursive scripts can cover examples.

**Cons:**
- Higher risk because the old Next examples may depend on npm-specific installation behavior.
- More churn in lockfiles and dependency layout.
- Pulls legacy apps into the active workspace even though the new architecture uses content-only examples.

## Chosen Strategy

Use **Option A**. The active framework migration only needs pnpm for the root package workspace under `packages/*`. Legacy Next example apps remain standalone npm projects until there is a separate reason to maintain or delete them.

## Success Criteria

The migration is complete only when all of these are true:

1. `pnpm install` exits 0 and does not warn about unsupported workspace configuration.
2. `pnpm-lock.yaml` exists.
3. `yarn.lock` is absent.
4. `packages/worker/package.json` depends on `@infinity-notes/note-processor` via `workspace:*`.
5. `packages/frontend/package.json` depends on `@infinity-notes/note-processor` via `workspace:*`.
6. `pnpm --filter @infinity-notes/note-processor build` exits 0.
7. `pnpm --filter @infinity-notes/note-processor test` exits 0.
8. `pnpm --filter @infinity-notes/worker test` exits 0.
9. `pnpm --filter @infinity-notes/worker build` exits 0.
10. `pnpm --filter @infinity-notes/frontend test` exits 0.
11. `VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build` exits 0.
12. `pnpm --filter create-infinity-notes test` exits 0.
13. `pnpm --filter create-infinity-notes build` exits 0.
14. A docs search for Yarn workspace command syntax returns no live instructions.
15. A docs search for root install instructions points to pnpm.

## Commands Reference

Use these commands after the migration:

```bash
pnpm install
pnpm --filter @infinity-notes/note-processor build
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
pnpm --filter @infinity-notes/frontend test
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter create-infinity-notes test
pnpm --filter create-infinity-notes build
```

Use these deploy commands after the migration:

```bash
pnpm --filter @infinity-notes/worker exec wrangler deploy
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec wrangler pages deploy dist --project-name infinity-notes --branch production --commit-dirty=true
```

## Task 1: Add pnpm Workspace Configuration

**Files:**
- Create: `pnpm-workspace.yaml`
- Modify: `package.json`

**Step 1: Create `pnpm-workspace.yaml`**

Create this file exactly:

```yaml
packages:
  - "packages/*"
```

**Step 2: Update the root package manager metadata**

Modify `package.json` to include the package manager version. Use the locally installed pnpm version unless there is a team-standard version already documented elsewhere.

Expected root `package.json` shape:

```json
{
  "name": "infinity-notes",
  "private": true,
  "packageManager": "pnpm@10.16.0",
  "workspaces": [
    "packages/*"
  ]
}
```

Keep `workspaces` for npm/Yarn metadata compatibility. pnpm will use `pnpm-workspace.yaml`.

**Step 3: Verify pnpm recognizes the workspace**

Run:

```bash
pnpm list --depth -1
```

Expected:

- Exit code 0.
- No warning about unsupported `workspaces`.
- Output includes the root workspace and package workspace context.

## Task 2: Convert Local Workspace Dependencies

**Files:**
- Modify: `packages/worker/package.json`
- Modify: `packages/frontend/package.json`

**Step 1: Update Worker local dependency**

Change:

```json
"@infinity-notes/note-processor": "0.0.1"
```

to:

```json
"@infinity-notes/note-processor": "workspace:*"
```

**Step 2: Update Frontend local dependency**

Change:

```json
"@infinity-notes/note-processor": "0.0.1"
```

to:

```json
"@infinity-notes/note-processor": "workspace:*"
```

**Step 3: Verify no internal dependency still uses a registry version**

Run:

```bash
rg '"@infinity-notes/[^"]+": "0\\.0\\.1"' packages -n
```

Expected:

- No output.
- Exit code 1 from `rg` is acceptable because no matches were found.

## Task 3: Generate pnpm Lockfile and Remove Yarn Lockfile

**Files:**
- Create: `pnpm-lock.yaml`
- Delete: `yarn.lock`

**Step 1: Install with pnpm**

Run:

```bash
pnpm install
```

Expected:

- Exit code 0.
- `pnpm-lock.yaml` is created.
- `node_modules` is updated for pnpm's layout.
- No warning about missing `pnpm-workspace.yaml`.

**Step 2: Remove `yarn.lock`**

Run:

```bash
rm yarn.lock
```

**Step 3: Check lockfile state**

Run:

```bash
test -f pnpm-lock.yaml && test ! -f yarn.lock
```

Expected:

- Exit code 0.

## Task 4: Add Root Convenience Scripts

**Files:**
- Modify: `package.json`

**Step 1: Add root scripts**

Add a minimal script block to make common pnpm verification easier:

```json
{
  "scripts": {
    "build": "pnpm -r --filter './packages/*' build",
    "test": "pnpm -r --filter './packages/*' test",
    "verify": "pnpm --filter @infinity-notes/note-processor build && pnpm -r --filter './packages/*' test && pnpm --filter @infinity-notes/worker build && pnpm --filter @infinity-notes/frontend build && pnpm --filter create-infinity-notes build"
  }
}
```

Keep this conservative. Do not introduce linting or formatting scripts unless those tools already exist.

**Step 2: Verify recursive script discovery**

Run:

```bash
pnpm -r --filter './packages/*' --if-present test
```

Expected:

- All package test scripts that exist run through pnpm.
- Exit code 0.

## Task 5: Update Repository Documentation and Task References

**Files:**
- Modify: `README.md`
- Modify: `.ai/tasks/02_migrate-to-vite-hono-r2.md`
- Modify: `.ai/tasks/02_cli_create-infinity-notes-redesign.md`
- Modify if relevant: `.ai/analyses/01_book-to-infinity-notes-recipe.md`

**Step 1: Find Yarn and root npm instructions**

Run:

```bash
rg "yarn|npm install|npm run|npx|pnpm" README.md .ai packages examples package.json -n
```

**Step 2: Update active repo instructions to pnpm**

Use these replacements for active workspace commands:

| Previous command shape | New command |
|---|---|
| package-scoped Worker test command | `pnpm --filter @infinity-notes/worker test` |
| package-scoped Worker build command | `pnpm --filter @infinity-notes/worker build` |
| package-scoped Worker deploy command | `pnpm --filter @infinity-notes/worker exec wrangler deploy` |
| package-scoped frontend build command | `pnpm --filter @infinity-notes/frontend build` |
| package-scoped create package test command | `pnpm --filter create-infinity-notes test` |
| package-scoped create package build command | `pnpm --filter create-infinity-notes build` |
| `npm install` at repo root | `pnpm install` |
| `npm run dev` for `packages/frontend` | `pnpm --filter @infinity-notes/frontend dev` |

Do not blindly replace `npx create-infinity-notes` in package usage docs. `npx` remains a valid consumer-facing way to run a published create package. Prefer documenting pnpm alternatives where useful:

```bash
pnpm dlx create-infinity-notes
```

**Step 3: Preserve legacy example instructions unless intentionally migrated**

For `examples/demo-01` and `examples/surfaces-and-essences-next`, either:

- leave npm instructions as-is because they are standalone legacy apps with `package-lock.json`, or
- add a note that they are legacy npm-managed examples outside the pnpm workspace.

Do not convert their lockfiles in this task.

**Step 4: Verify docs no longer imply Yarn for the active workspace**

Run:

```bash
rg "Yarn workspace command|Yarn run command|Yarn install command" README.md .ai packages -n
```

Expected:

- No output for active workspace docs.

## Task 6: Verify Package Graph Under pnpm

**Files:**
- No source files expected.
- Investigate and fix package manifests only if pnpm exposes missing dependencies.

**Step 1: Build note-processor first**

Run:

```bash
pnpm --filter @infinity-notes/note-processor build
```

Expected:

- Exit code 0.
- `packages/note-processor/dist` exists and has fresh declaration output.

**Step 2: Test note-processor**

Run:

```bash
pnpm --filter @infinity-notes/note-processor test
```

Expected:

- Exit code 0.
- 12 tests pass.

**Step 3: Test Worker**

Run:

```bash
pnpm --filter @infinity-notes/worker test
```

Expected:

- Exit code 0.
- 7 tests pass.

**Step 4: Build Worker**

Run:

```bash
pnpm --filter @infinity-notes/worker build
```

Expected:

- Exit code 0.

**Step 5: Test Frontend**

Run:

```bash
pnpm --filter @infinity-notes/frontend test
```

Expected:

- Exit code 0.
- 6 tests pass.

**Step 6: Build Frontend with production API URL**

Run:

```bash
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
```

Expected:

- Exit code 0.
- Vite produces `packages/frontend/dist`.

**Step 7: Test create-infinity-notes**

Run:

```bash
pnpm --filter create-infinity-notes test
```

Expected:

- Exit code 0.
- 18 tests pass.

**Step 8: Build create-infinity-notes**

Run:

```bash
pnpm --filter create-infinity-notes build
```

Expected:

- Exit code 0.

## Task 7: Verify Deployment Commands Still Work

**Files:**
- No source files expected.

**Step 1: Dry-check Worker command shape**

Run:

```bash
pnpm --filter @infinity-notes/worker exec wrangler --version
```

Expected:

- Exit code 0.
- Wrangler version prints.

**Step 2: Dry-check Pages deploy command shape**

Run:

```bash
pnpm --filter @infinity-notes/frontend exec wrangler --version
```

Expected:

- Exit code 0.
- Wrangler version prints.

**Step 3: Deploy only when explicitly requested**

Do not deploy as part of the package manager migration unless the user explicitly asks for deployment. The migration can be fully verified locally with tests and builds.

If deployment is requested, use:

```bash
pnpm --filter @infinity-notes/worker exec wrangler deploy
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec wrangler pages deploy dist --project-name infinity-notes --branch production --commit-dirty=true
```

## Task 8: Final Audit

**Files:**
- No source files expected unless audit finds missed docs.

**Step 1: Inspect package manager files**

Run:

```bash
rg --files -g 'package.json' -g 'yarn.lock' -g 'package-lock.json' -g 'pnpm-lock.yaml' -g 'pnpm-workspace.yaml' -g '.npmrc' -g '.yarnrc*'
```

Expected:

- Root contains `pnpm-workspace.yaml`.
- Root contains `pnpm-lock.yaml`.
- Root does not contain `yarn.lock`.
- Legacy example `package-lock.json` files may remain if examples were left standalone.

**Step 2: Inspect git diff**

Run:

```bash
git diff -- package.json pnpm-workspace.yaml pnpm-lock.yaml yarn.lock packages/worker/package.json packages/frontend/package.json README.md .ai/tasks/02_migrate-to-vite-hono-r2.md .ai/tasks/02_cli_create-infinity-notes-redesign.md .ai/analyses/01_book-to-infinity-notes-recipe.md
```

Expected:

- Diff is limited to package manager configuration, lockfile replacement, local workspace dependency protocol, and docs command updates.
- No unrelated source refactors.

**Step 3: Run final verification command**

Run:

```bash
pnpm --filter @infinity-notes/note-processor build
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
pnpm --filter @infinity-notes/frontend test
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter create-infinity-notes test
pnpm --filter create-infinity-notes build
```

Expected:

- Every command exits 0.

## Rollback Plan

If pnpm exposes dependency issues that cannot be resolved quickly:

1. Do not remove `yarn.lock`.
2. Keep `pnpm-workspace.yaml` and package manifest edits unstaged until fixed.
3. Restore package manifests to the previous dependency protocol only if necessary.
4. Document the blocker in this task file or a follow-up `.ai/analyses` note before attempting a broader dependency cleanup.

## Notes

- Do not commit changes unless explicitly instructed.
- Do not migrate legacy example lockfiles in this task.
- Do not deploy unless explicitly requested.
- Use `workspace:*` for local workspace packages. This is the main pnpm-specific correctness requirement.
- pnpm's strict dependency layout may uncover missing dependencies. If that happens, add the missing dependency to the package that imports it and rerun the failing command.
