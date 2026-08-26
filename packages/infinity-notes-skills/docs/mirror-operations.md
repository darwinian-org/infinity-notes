# Infinity Notes Skills Mirror Operations

## Purpose

The primary repository owns the editable skills package. The public
`remyjkim/infinity-notes-skills` repository remains a separate installation and
release surface, but its worktree is generated from the primary source.

The workflow at `.github/workflows/sync-infinity-notes-skills.yml` rehearses the
projection on pull requests and can publish a validated, normal commit after a
protected-primary-branch update or a manual dispatch.

## Required repository configuration

Create an `INFINITY_NOTES_SKILLS_MIRROR_TOKEN` Actions secret in the primary
repository. Scope it to the `remyjkim/infinity-notes-skills` repository with only
the contents permission required to create a normal commit on `main`.

Protect the mirror's `main` branch:

- reject force pushes and branch deletion;
- require the mirror's own CI checks;
- restrict direct human pushes;
- allow only the synchronization identity to update `main`;
- retain release-tag and GitHub Release workflows.

Do not put this credential in pull-request jobs. The dry-run job uses an
unauthenticated read-only checkout of the public mirror.

## First-run procedure

1. Run all canonical package checks locally.
2. Preserve any untracked files in the existing local mirror checkout.
3. Run mirror `--check` and inspect every reported changed, missing, and
   unexpected path.
4. Run mirror `--apply` locally. It must not commit or push.
5. Run the mirror's npm validation suite from the projected checkout.
6. Inspect `git status`, `git diff --stat`, `git diff`, and `git diff --check`.
7. Confirm binary assets, zero-byte files, Unicode paths, symbolic links, and
   executable modes have not been lost or text-normalized.
8. Commit and push only after explicit authorization.
9. Configure the secret and branch protection.
10. Use `workflow_dispatch` and inspect the first generated commit before
    relying on push-triggered synchronization.

## Normal operation

Pull requests affecting the canonical package run a no-secret rehearsal. The
job creates a temporary mirror checkout, applies the exact projection, and runs
identity, Markdown, skill, card, package-test, and Git-diff checks.

After a protected `main` update, the publish job repeats the projection and
checks. It exits without a commit when no diff exists. Otherwise it creates one
commit containing the primary source SHA and pushes normally to `main`.

The workflow never creates release tags. Existing mirror release automation
continues to control tagging and GitHub Releases.

## Recovery

If projection or validation fails, no commit is created. Inspect the workflow
artifact and rerun locally against a fresh mirror clone.

If a generated commit is incorrect:

1. Disable the mirror workflow or remove its credential.
2. Revert the generated commit normally in the mirror; do not reset or
   force-push.
3. Correct the canonical source or synchronization logic in the primary
   repository using a failing regression test.
4. Rehearse the corrected projection locally and in a pull request.
5. Re-enable the workflow and publish the corrective generated commit.

Historical mirror commits and tags remain part of the public distribution
record. Never rewrite them as part of recovery.

## Local verification commands

```bash
pnpm --dir packages/infinity-notes-skills test
pnpm --dir packages/infinity-notes-skills run check:identity
pnpm --dir packages/infinity-notes-skills run lint:md
pnpm --dir packages/infinity-notes-skills run validate:skills
pnpm --dir packages/infinity-notes-skills run sync:cards -- --check
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
```

Then rehearse against an absolute clean-checkout path:

```bash
pnpm --dir packages/infinity-notes-skills run sync:mirror -- \
  --target /absolute/path/to/infinity-notes-skills \
  --apply
```
