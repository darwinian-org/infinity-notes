# Distribution Mirror Policy

## Source of truth

The only editable source for Infinity Notes skills is
`packages/infinity-notes-skills/` in
[`darwinian-org/infinity-notes`](https://github.com/darwinian-org/infinity-notes/tree/main/packages/infinity-notes-skills).

[`remyjkim/infinity-notes-skills`](https://github.com/remyjkim/infinity-notes-skills)
remains a separate Git repository because plugin managers, release tags, and
existing installation URLs depend on it. Its `main` worktree is generated from
the canonical package and is not an independent development surface.

## Direction and ownership

Synchronization is one way:

```text
darwinian-org/infinity-notes/packages/infinity-notes-skills
  -> remyjkim/infinity-notes-skills
```

Direct commits, pull requests, and manual file edits in the distribution mirror
are unsupported. Submit changes to the canonical package instead. A later mirror
run will overwrite distribution-only drift.

## Safety contract

The mirror synchronizer:

- refuses a dirty target checkout before apply, while read-only check mode can
  validate the expected post-apply diff;
- verifies the exact target origin;
- supports non-writing `--check` and explicit `--apply` modes;
- preserves `.git/` and ignored local caches;
- excludes canonical caches, private legacy handoffs, and the primary-only
  mirror-workflow contract test;
- copies files, empty directories, binary assets, Unicode paths, and symbolic
  links without text conversion;
- replaces target content through staging and rollback directories;
- makes no commit, tag, push, release, or force-push.

The GitHub workflow owns the optional commit and normal push after validation.
The mirror's protected `main` branch must reject direct human pushes and history
rewrites.

## Local commands

Check a clean target checkout without changing it:

```bash
pnpm --dir packages/infinity-notes-skills run sync:mirror -- \
  --target /absolute/path/to/infinity-notes-skills \
  --check
```

Apply the projection to a clean target checkout without committing it:

```bash
pnpm --dir packages/infinity-notes-skills run sync:mirror -- \
  --target /absolute/path/to/infinity-notes-skills \
  --apply
```

Inspect and validate the resulting target diff before any commit or push.
