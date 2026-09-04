<!-- ABOUTME: I358 G2 — RED/GREEN task to restore and enforce the skills-package version-and-identity invariant. -->
<!-- ABOUTME: Single-task fix with an execution record; design in analyses/cl0358_..._target_architecture.md. -->

# I358 task plan: skills version governance

**Status**: G1–G3 done 2026-09-04, owner-reviewed as both. Design: `cl0358_skills_version_governance_target_architecture.md`.

## Task — enforce one version invariant, card-map-driven

- Files: `packages/infinity-notes-skills/scripts/check-identity.mjs` + `check-identity.test.mjs` (new), the eight version surfaces, `README.md`, `MAINTAINERS.md`.
- **RED**: run the invariant test over a copy of the real package — it fails, because `cards/infinity-notes/card.json` is `0.1.7` while the package is `0.1.0` and the README does not document the real card name.
- **GREEN**: refactor the checker into `collectIdentityErrors(root)`; add card-version and card-name checks derived from `card-map.mjs`; align every surface to `0.1.7`; correct the README card name/path and the `MAINTAINERS.md` `cards/notes-skills/` paths.
- **Verify**: `pnpm --filter @infinity-notes/skills test` (23/23), `node scripts/check-identity.mjs` passes, `sync:cards --check` and `sync:projections --check` clean, `pnpm verify` green.

## Execution record

| Step | Commit | Note |
| --- | --- | --- |
| RED→GREEN | 9d7daf8 | checker bound to `card-map.mjs` and made testable; invariant enforced under `pnpm verify`; every surface at `0.1.7`; docs corrected. Skills suite 23/23, book-skill contract 21/21. |

Follow-up (not this issue): the external mirror `remyjkim/infinity-notes-skills` needs a `sync:mirror --apply --target <checkout>` at next publish to carry `0.1.7`.
