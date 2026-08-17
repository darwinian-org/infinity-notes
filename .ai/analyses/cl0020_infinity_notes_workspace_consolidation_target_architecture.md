# Infinity Notes Workspace Consolidation Target Architecture

**Issue:** CL-20
**Date:** 2026-08-11
**Status:** Approved
**Decision:** The primary `infinity-notes` repository is the sole editable source of truth. The public `infinity-notes-skills` repository remains a read-only distribution mirror.

---

## Executive summary

Consolidate the Infinity Notes development surface into
`/Users/pureicis/dev/infinity-notes` without losing historical book snapshots,
unmerged branch work, plugin consumers, or the independent public release URL.
The primary repository will own a canonical skills package at
`packages/infinity-notes-skills/`. Agent-specific skill trees, Darwinian card
copies, and the external GitHub repository will be deterministic projections of
that package rather than editable peers.

The three sibling backup directories are recovery archives, not Git clones and
not candidate live book trees. They will be normalized into checksummed,
compressed archives under the primary worktree's locally ignored
`.book-rewrite-backups/consolidated/` directory. Generated caches will be
excluded. Source directories will be removed only after byte-level archive
verification and will first be moved to the macOS Trash for recoverability.

Existing Git worktrees are a separate concern from the sibling directories.
Clean worktrees whose branches are already contained in `main` can be removed.
Clean worktrees with unique commits can also be removed while retaining their
branches and commits in the primary repository. Untracked worktree files must be
archived or deliberately imported before worktree removal.

## Goals

1. Maintain one editable Infinity Notes code and skill workspace.
2. Keep `github.com/remyjkim/infinity-notes-skills` installable and releasable.
3. Make mirror direction unambiguous: primary repository to distribution repo.
4. Preserve every non-generated historical backup byte with provenance and
   checksums.
5. Preserve every unique Git commit and untracked worktree artifact.
6. Remove obsolete sibling directories and registered worktrees only after
   verification.
7. Leave book content, production R2 state, and Cloudflare deployments
   unchanged.

## Non-goals

- Rewriting or publishing any book.
- Deploying the Worker or frontend.
- Merging feature branches such as `codex/mobile-card-stack` into `main`.
- Rewriting the public skills repository's existing Git history.
- Committing or pushing without separate authorization under the repository's
  Git rules.
- Treating historical snapshots as newer versions of live book content.

## Current-state inventory

| Path | Classification | Relevant state |
| --- | --- | --- |
| `/Users/pureicis/dev/infinity-notes` | Primary Git repository | Dirty `main`; 202 commits ahead of the locally cached `origin/main` |
| `/Users/pureicis/dev/infinity-notes-book-backups` | Non-Git recovery store | 324 MiB; 322 MiB is generated cache; 245 non-generated files |
| `/Users/pureicis/dev/infinity-notes-book-rewrite-backups` | Non-Git recovery store | 4.2 MiB; dated pre-rewrite snapshots and forensic artifacts |
| `/Users/pureicis/dev/infinity-notes-rewrite-backups` | Non-Git recovery store | 76 KiB; Fabric of Reality archive and logs |
| `/Users/pureicis/dev/infinity-notes-skills` | Independent Git repository | Tracks its public remote; one untracked `.ai` task document |
| `codex/book-batch-completion` worktree | Primary-repo worktree | Clean; branch has four commits not in `main` |
| `codex/mobile-card-stack` worktree | Primary-repo worktree | Clean; branch has ten commits not in `main` |
| `codex/book-rewrites` worktree | Primary-repo worktree | Clean; branch fully contained by `main` |
| `codex/release-integration` worktree | Primary-repo worktree | Branch contained by `main`; two untracked plan documents |
| `/private/tmp/infinity-notes-pages-843` | Stale worktree registration | Directory is absent; dry-run pruning identifies it as removable |

## Target repository layout

```text
infinity-notes/
├── packages/
│   └── infinity-notes-skills/       # sole editable skill/package source
│       ├── skills/                   # canonical skill directories
│       ├── cards/                    # generated card bundles
│       ├── scripts/                  # validation, projection, mirror sync
│       ├── .claude-plugin/           # distribution metadata
│       ├── .codex-plugin/            # distribution metadata
│       ├── .github/workflows/        # active after projection to mirror root
│       ├── bundle.json
│       ├── package.json
│       ├── README.md                 # includes generated-mirror notice
│       └── VERSION
├── .agents/skills/                   # generated local projection
├── .claude/skills/                   # generated local projection, ignored
├── .codex/skills/                    # generated local projection, ignored
├── .github/workflows/
│   └── sync-infinity-notes-skills.yml
└── .book-rewrite-backups/            # local-only, ignored through .git/info
    └── consolidated/
        └── 2026-08-11/
            ├── inventory.json
            ├── SHA256SUMS
            └── *.tar.gz
```

## Canonical skills model

The canonical `packages/infinity-notes-skills/skills/` directory contains both
the existing public plugin skills and the newer project skills. Existing public
names remain available for compatibility:

- `scaffold-platform`
- `create-book`
- `capture-epub`
- `author-notes`
- `deploy-book`

The modern workflow remains available under its current names:

- `setup-infinity-notes-project`
- `author-infinity-notes-book`
- `audit-infinity-notes-book`
- `publish-infinity-notes-book`

A checked-in projection map declares which skills are copied to each consumer.
The projection script supports two modes:

- default: update generated destinations from canonical sources;
- `--check`: make no writes and fail if a destination is missing, stale, or has
  unexpected files.

The current combined `.agents/skills/setup-infinity-notes-project` copy is
retired in favor of the same four modern skills projected to every supported
agent root. Generated paths carry a notice and are never edited directly.

## Distribution mirror

The external repository remains a separate Git repository, release surface,
and installation URL. It is no longer a development source of truth.

The primary repository owns a one-way synchronization workflow with these
properties:

1. Trigger only when canonical package files change or by manual dispatch.
2. Check out the external mirror into a temporary directory.
3. Refuse to operate if the checkout is dirty or its remote identity is not the
   expected `remyjkim/infinity-notes-skills` repository.
4. Replace the mirror worktree with an allowlisted projection of
   `packages/infinity-notes-skills/`.
5. Run the package's identity, Markdown, skill, card-sync, and mirror-integrity
   checks in the projected tree.
6. Commit only when the projection differs, recording the primary source SHA.
7. Push normally to the mirror's protected `main`; never force-push or rewrite
   its existing history.

The external repository README and maintainer documentation state that direct
changes are unsupported and link contributors to the canonical directory in
the primary repository. Branch protection and credentials are operational
prerequisites, not assumptions embedded in the sync script.

## Backup normalization

Each sibling backup root becomes one compressed archive. The archive includes
all ordinary files and symlinks except paths beneath these generated cache
directories:

- `node_modules/`
- `.next/`
- `.wrangler/`

The inventory records:

- original absolute path;
- directory creation and modification timestamps;
- source file and byte counts before exclusions;
- excluded file and byte counts grouped by cache type;
- archived file and byte counts;
- archive path and SHA-256;
- SHA-256 for every archived file;
- verification timestamp and result.

Verification reconstructs the expected non-generated file manifest from the
source and compares it with the archive manifest. A successful `tar` exit or a
matching archive checksum alone is insufficient. The original sibling is moved
to Trash only when path, type, size, and SHA-256 sets match exactly.

Historical snapshots are never copied into live `examples/<book>` trees. Their
documented purpose is pre-rewrite or forensic recovery, and direct comparisons
show that their contents materially differ from current books.

## Git worktree reconciliation

Worktree directories do not own commits; the primary repository's object store
and named branches do. Therefore:

- Retain `codex/book-batch-completion` and `codex/mobile-card-stack` branch refs
  before removing their clean worktree directories.
- Remove the clean `codex/book-rewrites` worktree after verifying its branch has
  no commits absent from `main`.
- Archive the two untracked `codex/release-integration` documents, verify their
  hashes, then remove the worktree while retaining its branch.
- Prune the stale `/private/tmp/infinity-notes-pages-843` registration.
- Do not delete any branch as part of this consolidation.

This makes all remaining work addressable from the primary repository without
making an unrelated decision about whether feature branches should merge.

## Safety and failure handling

- Every operation has a read-only planning or check mode.
- Source repositories and backup roots remain untouched until destination
  verification succeeds.
- Archive finalization uses Trash rather than permanent deletion.
- Mirror synchronization refuses unexpected remotes, dirty targets, untracked
  target files, and non-fast-forward pushes.
- Existing primary-worktree changes are never staged implicitly.
- Git staging uses explicit paths; commits and pushes require separate user
  authorization.
- Any mismatch stops the phase and leaves both source and destination intact.

## Verification gates

The consolidation is complete only when:

1. Canonical-package validation and all projection `--check` commands pass.
2. A temporary mirror fixture exactly matches the canonical projection.
3. The real sibling skills checkout produces no unexplained diff after local
   projection.
4. All archive manifests match their corresponding source trees exactly after
   documented cache exclusions.
5. Unique feature-branch commits remain reachable by named refs.
6. Untracked worktree documents are present in a verified archive.
7. `git worktree list --porcelain` contains only intentionally retained
   worktrees and no prunable registration.
8. `find /Users/pureicis/dev -maxdepth 1 -type d -name 'infinity-notes*'`
   returns only the primary repository after the local mirror checkout and
   backup siblings are moved to Trash.
9. The primary repository's pre-existing tracked and untracked changes are
   unchanged outside explicit consolidation paths.

## Residual operational step

The repository can implement and locally verify mirror generation, but making
the public mirror truly read-only also requires repository-host configuration:
installing a narrowly scoped credential and protecting the mirror's `main`
branch from direct human pushes. Until that is configured, the workflow remains
ready but cannot safely claim automated publication.
