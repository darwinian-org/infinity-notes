# Infinity Notes Workspace Consolidation Implementation Plan

> Execute via the plan-execution skill (executing-plans or subagent-driven-development).

**Goal:** Consolidate Infinity Notes skills, recovery archives, and Git worktree state into the primary repository while preserving the public skills repository as a one-way distribution mirror.

**Architecture:** `packages/infinity-notes-skills/` becomes the only editable skill source. Deterministic scripts project canonical skills into agent/card layouts and into a temporary checkout of the external mirror. Historical sibling directories become verified local archives, while worktree directories are removed only after all commits and untracked files are preserved in the primary repository or its recovery archive.

**Tech Stack:** Node.js ESM, Node test runner, pnpm workspace, Git/Git worktrees, POSIX tar, SHA-256, GitHub Actions.

---

## Constraints

- Preserve all pre-existing primary-worktree changes.
- Do not deploy books, the frontend, or the Worker.
- Do not merge unique feature branches into `main` as part of consolidation.
- Do not rewrite or force-push the external mirror's history.
- Do not commit, push, or stage unrelated paths without explicit authorization.
- Do not permanently delete source directories; use Trash after verification.
- Use the primary repository's `pnpm` commands rather than defaulting to
  `npm test`.

## Testing strategy (TDD contract)

### Behaviors & invariants

- Canonical skill bytes flow one way into every declared projection.
- Check mode performs no writes and detects missing, changed, and unexpected
  files.
- Mirror sync refuses dirty or wrongly identified target repositories.
- Mirror sync never copies caches, Git internals, or primary-only configuration.
- Archive verification compares path, type, size, and SHA-256 manifests.
- Archive generation excludes only the explicitly approved cache directories.
- Worktree removal never makes a unique commit unreachable.
- Existing primary-worktree changes outside consolidation paths do not change.

### Layer ownership (unit / integration / smoke / E2E)

- Unit: manifest normalization, projection map validation, exclusion matching,
  remote-identity parsing, and diff classification.
- Integration: synchronize canonical fixture directories into temporary agent,
  card, and mirror destinations; verify refusal paths and idempotence.
- Smoke: run all package checks in a temporary mirror checkout and list the
  resulting plugin skills.
- E2E/manual: archive the three real sibling backup roots, compare manifests,
  locally project into the real skills checkout, and reconcile registered
  worktrees.

### TDD sequence (ordered red → green increments)

1. Detect stale projection content without writing.
2. Synchronize one projection and make the check pass.
3. Detect unexpected projection files and remove them only in apply mode.
4. Reject dirty and wrongly identified mirror targets.
5. Produce an idempotent mirror projection in a temporary Git repository.
6. Generate an archive manifest with explicit exclusions.
7. Verify a good archive and reject a tampered archive.
8. Exercise the complete canonical-package validation command.

### Case catalog

- Empty canonical directory.
- Missing source skill named by the projection map.
- Missing destination.
- Changed destination file.
- Extra destination skill and extra nested file.
- Binary fixture copied byte-for-byte.
- Symlink preserved with its relative target.
- Dirty mirror target with tracked or untracked changes.
- Mirror target with absent, SSH, and HTTPS origin forms.
- Generated cache at root and nested beneath a snapshot.
- Filenames containing spaces and Unicode.
- Zero-byte file.
- Archive content tampering after generation.
- Repeated apply with no output changes.

### Harness, fixtures & test data

- Use `mkdtemp` beneath the operating-system temporary directory.
- Build tiny canonical, projection, mirror, and archive trees inside each test.
- Initialize temporary Git repositories locally; tests must not use network
  access or real remotes.
- Include text, binary, symlink, Unicode, space-containing, and zero-byte
  fixtures.
- Clean temporary fixtures in `afterEach`/`after` hooks.

### Commands & environment

- `pnpm --dir packages/infinity-notes-skills test`
- `pnpm --dir packages/infinity-notes-skills run lint:md`
- `pnpm --dir packages/infinity-notes-skills run check:identity`
- `pnpm --dir packages/infinity-notes-skills run validate:skills`
- `pnpm --dir packages/infinity-notes-skills run sync:cards -- --check`
- `pnpm --dir packages/infinity-notes-skills run sync:projections -- --check`
- `pnpm test:book-skill`
- `pnpm verify`

Tests use the repository's configured Node version and must not require
Cloudflare credentials or GitHub tokens.

### Required CI jobs / definition of green

- Canonical package validation passes.
- Projection drift check passes.
- Existing root verification passes.
- Mirror workflow dry-run job passes without credentials on pull requests.
- Credentialed mirror publication is restricted to protected `main` or manual
  dispatch and succeeds without a force push.

### Non-goals, manual checks & residual risk

- Tests do not prove GitHub branch protection is configured.
- Tests do not merge or validate the product behavior of retained feature
  branches.
- Tests do not publish a book or release.
- A human must inspect the first external mirror commit before push.
- Local backup archives remain vulnerable to loss with the workstation; this
  consolidation does not create an off-machine backup policy.

## Task 1: Capture immutable pre-change evidence

**Files:**

- Create: `.ai/tasks/cl0020_infinity_notes_workspace_consolidation_completion.md`
- Read: `/Users/pureicis/dev/infinity-notes`
- Read: `/Users/pureicis/dev/infinity-notes-skills`
- Read: `/Users/pureicis/dev/infinity-notes-*-backups`

1. Record primary and skills repository HEADs, branches, remotes, porcelain
   status, and worktree porcelain output in the completion artifact.
2. Record every sibling root's size, timestamps, file counts, cache counts, and
   top-level entries.
3. Record unique-commit counts for every local branch relative to `main`.
4. Run the evidence commands twice and confirm they are read-only and stable.
5. Do not commit the evidence artifact until explicitly authorized.

## Task 2: Import the standalone skills repository into the primary workspace

**Files:**

- Create: `packages/infinity-notes-skills/**`
- Preserve: `/Users/pureicis/dev/infinity-notes-skills/.ai/tasks/migrate-enrichment-to-meta-json.md`
- Modify: `pnpm-lock.yaml` only through `pnpm install`

1. Fetch the standalone repository's `main` into a named remote-tracking ref in
   the primary repository so its historical commits remain reachable.
2. Export tracked `main` bytes into `packages/infinity-notes-skills/` without
   copying `.git/` or `node_modules/`.
3. Copy the untracked `.ai` handoff into a clearly marked legacy/archive path
   inside the imported package.
4. Compare the imported tracked-file manifest and hashes to standalone `HEAD`.
5. Run `pnpm install` from the primary workspace and inspect lockfile changes.
6. Run the imported package's existing validation commands.
7. Do not stage or commit until explicitly authorized.

## Task 3: Establish the complete canonical skills set

**Files:**

- Create: `packages/infinity-notes-skills/skills/setup-infinity-notes-project/**`
- Create: `packages/infinity-notes-skills/skills/author-infinity-notes-book/**`
- Create: `packages/infinity-notes-skills/skills/audit-infinity-notes-book/**`
- Create: `packages/infinity-notes-skills/skills/publish-infinity-notes-book/**`
- Modify: `packages/infinity-notes-skills/bundle.json`
- Modify: `packages/infinity-notes-skills/README.md`

1. Copy the identical `.codex`/`.claude` modern skill set into the canonical
   package.
2. Verify every copied file hash against both existing projections.
3. Extend `bundle.json` with the four modern skills while retaining all five
   compatibility skill names.
4. Add documentation distinguishing compatibility and modern workflows.
5. Run skill validation and correct only consolidation-caused failures.

## Task 4: Build deterministic project and card projections with TDD

**Files:**

- Create: `packages/infinity-notes-skills/scripts/projection-map.mjs`
- Create: `packages/infinity-notes-skills/scripts/sync-projections.mjs`
- Create: `packages/infinity-notes-skills/scripts/sync-projections.test.mjs`
- Modify: `packages/infinity-notes-skills/scripts/card-map.mjs`
- Modify: `packages/infinity-notes-skills/package.json`
- Regenerate: `.agents/skills/**`
- Regenerate locally: `.claude/skills/**`
- Regenerate locally: `.codex/skills/**`
- Regenerate: `packages/infinity-notes-skills/cards/notes-skills/skills/**`

1. Write a failing test for changed, missing, and unexpected destination files
   in `--check` mode.
2. Run the focused Node test and verify the expected failure.
3. Implement recursive byte comparison and projection-map validation.
4. Run the test and verify it passes.
5. Write a failing test proving check mode performs no writes.
6. Implement apply mode with an atomic temporary destination and rename.
7. Add binary, symlink, Unicode, space-containing, and zero-byte cases.
8. Declare the four modern skills as project-agent projections and preserve the
   five compatibility skills in the existing card bundle.
9. Run apply mode against the real project roots, then run `--check`.
10. Run `pnpm test:book-skill` to detect project routing regressions.

## Task 5: Build the one-way distribution-mirror synchronizer with TDD

**Files:**

- Create: `packages/infinity-notes-skills/scripts/sync-distribution-mirror.mjs`
- Create: `packages/infinity-notes-skills/scripts/sync-distribution-mirror.test.mjs`
- Create: `packages/infinity-notes-skills/MIRROR_POLICY.md`
- Modify: `packages/infinity-notes-skills/package.json`
- Modify: `packages/infinity-notes-skills/README.md`
- Modify: `packages/infinity-notes-skills/MAINTAINERS.md`

1. Write failing tests for dirty-target and wrong-origin refusal.
2. Implement target preflight with accepted SSH and HTTPS origin forms.
3. Write failing tests for exact projection, stale-file removal, exclusions,
   binary preservation, and idempotence.
4. Implement mirror projection through a temporary sibling directory and atomic
   replacement of allowlisted target content.
5. Keep `.git/` untouched and exclude `node_modules/` and other caches.
6. Add `--check` and `--apply`; neither mode commits or pushes.
7. Add a generated-mirror notice linking to the canonical primary path and
   repository URL.
8. Run the full package test and validation suite.

## Task 6: Add the credentialed GitHub mirror workflow

**Files:**

- Create: `.github/workflows/sync-infinity-notes-skills.yml`
- Create: `packages/infinity-notes-skills/docs/mirror-operations.md`

1. Add a pull-request dry-run job that never requires secrets.
2. Add a protected-`main`/manual job that checks out the mirror with a narrowly
   scoped credential.
3. Run the synchronizer, package checks, and `git diff --check` in the temporary
   mirror.
4. Commit only a non-empty diff with a message containing the primary source
   SHA.
5. Push normally; omit all force-push behavior.
6. Document required secret, branch protection, recovery, and first-run manual
   inspection.
7. Validate workflow YAML locally using available repository tooling.

## Task 7: Perform a local mirror rehearsal

**Files:**

- Read/temporarily update: `/Users/pureicis/dev/infinity-notes-skills`

1. Confirm the standalone checkout is clean except for its known untracked
   `.ai` directory.
2. Preserve the untracked handoff through Task 2 and verify its hash.
3. Run mirror `--check` and save the expected diff summary in the completion
   artifact.
4. Run mirror `--apply` locally only after confirming the target remote.
5. Run all mirror validations from the projected checkout.
6. Do not commit or push the mirror without explicit authorization.

## Task 8: Create and verify centralized backup archives

**Files:**

- Create locally: `.book-rewrite-backups/consolidated/2026-08-11/*.tar.gz`
- Create locally: `.book-rewrite-backups/consolidated/2026-08-11/inventory.json`
- Create locally: `.book-rewrite-backups/consolidated/2026-08-11/SHA256SUMS`

1. Generate source manifests for all three backup sibling roots.
2. Record excluded `node_modules`, `.next`, and `.wrangler` files and bytes.
3. Create one gzip-compressed tar archive per sibling root with deterministic
   path ordering and without generated caches.
4. Generate archive entry manifests and SHA-256 sums.
5. Compare expected and archived path, type, size, and file-hash sets.
6. Run `shasum -a 256 -c SHA256SUMS` from the archive directory.
7. Record results in the completion artifact.
8. Leave source sibling roots in place until finalization.

## Task 9: Preserve and remove registered worktrees

**Files:**

- Create locally: `.book-rewrite-backups/consolidated/2026-08-11/worktrees/**`
- Preserve branches: `codex/book-batch-completion`, `codex/mobile-card-stack`,
  `codex/book-rewrites`, `codex/release-integration`

1. Recompute main/branch divergence and `git cherry` status.
2. Verify unique branch tips are reachable through their named refs.
3. Archive and hash the two untracked release-integration plan documents.
4. Remove each clean worktree with `git worktree remove <exact-path>`; do not
   delete its branch.
5. Prune the stale temporary registration.
6. Verify branch refs and unique commits remain reachable.
7. Verify `git worktree list --porcelain` contains only intended worktrees.

## Task 10: Finalize sibling-directory consolidation

**Files:**

- Move to Trash after verification:
  `/Users/pureicis/dev/infinity-notes-book-backups`
- Move to Trash after verification:
  `/Users/pureicis/dev/infinity-notes-book-rewrite-backups`
- Move to Trash after verification:
  `/Users/pureicis/dev/infinity-notes-rewrite-backups`
- Move to Trash after mirror verification:
  `/Users/pureicis/dev/infinity-notes-skills`

1. Re-run every archive and mirror verification gate immediately before moving.
2. Resolve each exact source path and refuse symlinks or unexpected mount
   points.
3. Move each source root to a uniquely named entry in `/Users/pureicis/.Trash`.
4. Verify the primary canonical package, local archives, and retained branch
   refs after the moves.
5. Verify `~/dev` contains only the primary `infinity-notes` directory matching
   the naming pattern.
6. Report Trash paths and recovery instructions.

## Task 11: Full verification and completion evidence

**Files:**

- Complete: `.ai/tasks/cl0020_infinity_notes_workspace_consolidation_completion.md`

1. Run every command in the testing-contract command list.
2. Run `git diff --check` and inspect all changed paths.
3. Compare final primary status with the pre-change evidence and explain every
   consolidation-owned delta.
4. Verify no book, deployment, or production configuration changed.
5. Verify external mirror rehearsal is clean and publication remains unpushed
   unless separately authorized.
6. Record archive checksums, retained branch tips, removed worktrees, Trash
   paths, test results, and residual operational steps.
7. Stage or commit only if explicitly authorized, using exact paths and the
   repository's area-based commit convention.
