# Infinity Notes BookOps Repository Migration Completion Evidence

**Issue:** CL-21 (repository migration)
**Started:** 2026-08-16
**Status:** In progress — Task 1 complete
**Plan:** `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_task_plan.md`
**Architecture:** `.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`

---

## Task 1: Pre-change evidence and path ownership (2026-08-16)

### Git state

- Branch `main` at `168bb7f4eafa52021116c6f309d2f28f86e2e8cf`.
- 212 commits ahead of cached `origin/main` (`90f65b3`), 0 behind.
- Porcelain status: **clean** (zero modified, staged, or untracked entries).
  The substantial dirty state described in plan §2.1 was resolved before
  Task 1 by the CL-20 completion housekeeping and nine logical commits
  (`5716716`..`168bb7f`), including the `--remote` publication fix. There are
  no pre-existing unattributed working-tree changes; the owned-path overlap
  check is vacuously satisfied at this checkpoint and must be re-run after
  any task that leaves the tree dirty.
- `git check-ignore -v .infinity-notes/bookops/probe`: no match (exit 1),
  as the plan expects. No `.infinity-notes/` runtime root exists.

### Tool versions

- pnpm 10.16.0; Node v24.18.0 (development; CI target is Node 20).
- herdr 0.8.0; codex-cli 0.147.0; drwn 1.3.0 (follow-up context only; unused
  by this plan).

### Test baseline (fresh, 2026-08-16)

| Suite | Result |
| --- | --- |
| `pnpm test:booklib` | 254 pass / 0 fail |
| `pnpm test:book-ledgers` | 66 pass / 0 fail |
| `pnpm test:book-skill` | 19 pass / 0 fail |
| `pnpm test:book-rewrite` | 187 pass / 0 fail |
| `pnpm test:release-files` | 1 pass / 0 fail |
| `pnpm --dir packages/infinity-notes-skills test` | 20 pass / 0 fail (context only) |
| `pnpm verify` | **green** (all package builds/tests + suites above) |

The §2.4 `publish-book.test.mjs` baseline failure was resolved before Task 1
in commit `5716716` (completing the `--remote` flag removal for current
wrangler). No BookOps path was involved; the failure never reached this task.

### Inventory counts (regenerated 2026-08-16, metadata-only)

- 95 direct directories beneath `examples/`.
- 88 paths with a direct `meta.json`: 87 regular files plus one symlink
  alias `examples/surfaces-and-essences-next/meta.json ->
  ../surfaces-and-essences/meta.json`.
- Nested multilingual metadata: `examples/age-of-thinking/{en,ko}/meta.json`
  (no direct `meta.json`).
- 74 direct directories with `book-build/source-manifest.json`:
  59 schema-v2 at `finalized` stage, 15 schema-v1, 0 other.
- 15 direct metadata directories without a source manifest.
- 58 `book-build/handoff.json`: 57 identify schema version 1; all 58 claim
  `private-authoring-complete`.
- Frontend `expectedPublishedCatalogIds`: 117 unique IDs.

### Identity findings requiring explicit classification at migration

1. `surfaces-and-essences-next` is a symlink-alias presentation whose
   `book-build/validation-report.json` is byte-identical
   (`86cd7110a842487a43b3be4ed9dd256ac6958a9398c6fd0fd007152b7566a9bc`) to
   `surfaces-and-essences` — an alias/duplicate-identity case for the
   reviewed seed manifest, not two independent presentations.
2. `age-of-thinking` requires two presentation IDs bound to the reviewed
   nested `en`/`ko` workspaces.
3. 15 schema-v1 manifest books with no staged-intake state.
4. All 58 handoffs claim `private-authoring-complete`; per plan §7.2 these
   are candidate observations only and cannot seed adopted milestones.

### Helper-generated evidence inventory

Exact path/bytes/SHA-256 inventory of helper-pattern records recorded in
`.ai/tasks/cl0021_repo_migration_helper_evidence_inventory.jsonl` (246
entries, sorted by path):

- `validation-report.json`: 68 (output surface of `build-acceptance.mjs`)
- `book-profile.json`: 59 (output surface of `promote-approvals.mjs`)
- `coverage-ledger.json`: 59 (output surface of `approve-reviews.mjs` /
  `promote-approvals.mjs`)
- `claim-ledger.json`: 59 (same helpers)
- `decoder-acceptance.json`: 1 (`examples/total-freedom`)

String-shape similarity is treated as a candidate pattern, not proof of
provenance; exact admission decisions happen at Task 14 with the
fingerprint-bound reviewed seed.

### Owned paths for this migration

- `packages/bookops/**` (new), `packages/release-ops/**` (new)
- `scripts/booklib/**`, `scripts/book-rewrite/**`
- `packages/worker/src/**`, `packages/worker/package.json`
- `packages/frontend/src/data/**`, `packages/frontend/src/pages/home.tsx`,
  `packages/frontend/src/pages/home.test.tsx`
- `packages/create-infinity-notes/template/upload.sh`,
  `packages/create-infinity-notes/src/integration.test.ts`
- `.gitignore`, `package.json`, `pnpm-lock.yaml`
- `.github/workflows/bookops.yml` (new), `docs/bookops.md` (new)
- `.infinity-notes/bookops/**` (runtime, ignored)
- `examples/*/book-build/handoff.json` (Task 17 reprojection only, gated)
- `.ai/tasks/cl0021_infinity_notes_bookops_repo_migration_completion.md`
  and the sidecar inventory above

Excluded (must not change): `packages/infinity-notes-skills/**`,
`.agents/skills/**`, `.claude/**`, `.codex/**`, `.agents/drwn/**`, all other
`examples/**` content, card/mirror/drwn state.

**Gate 1:** Evidence is reproducible from the commands above, no private
source bytes were read (metadata/manifest/handoff/catalog fields only), and
with a clean tree there are no unattributed changes overlapping the owned
paths.
