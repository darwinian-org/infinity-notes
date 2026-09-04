<!-- ABOUTME: I358 G1 — one version-and-identity invariant for the skills package, enforced by a card-map-driven identity check. -->
<!-- ABOUTME: Small carved-out fix from the I357 docs audit; design + enforcement, not a large architecture. -->

# I358 target architecture: skills-package version governance

**Status**: G1 for I358 (carved out of I357 per docs decision Q3, 2026-09-02). Owner reviews as both.

## Problem

The skills package had no single version truth. `cards/infinity-notes/card.json` read `0.1.7` while `VERSION`, `package.json`, `package-lock.json`, `bundle.json`, and both plugin manifests read `0.1.0`, and `scripts/check-identity.mjs` never checked the card version — so the drift was invisible. The checker also asserted a hardcoded, stale card name (`@infinity-notes/notes-skills`) that no longer matched `scripts/card-map.mjs` (`@darwinian-org/infinity-notes`), and `MAINTAINERS.md` referenced nonexistent `cards/notes-skills/` paths.

## Invariant

One version across every distribution surface: `VERSION` = `package.json` = `package-lock.json` (root + `packages['']`) = `bundle.json` = `.claude-plugin/plugin.json` = `.codex-plugin/plugin.json` = `.claude-plugin/marketplace.json` (metadata + plugins) = **each card in `card-map.mjs`** (`cards/<slug>/card.json`). The worker card (`workers/infinity-notes-worker/card.json`) is versioned independently and is not part of the invariant (it is not in `card-map.mjs`).

## Design

- **Bind the check to `card-map.mjs`.** `check-identity.mjs` derives the card name and slug from `cardMaps` — the one declaration — and for each card asserts its `name`, its `version` against `package.json`, and that the README documents that name. The stale hardcoded card string is gone, so the check can never again enforce a name the map does not declare.
- **Make it testable and enforced.** The checker is refactored into `collectIdentityErrors(root)`; `scripts/check-identity.test.mjs` runs it over a copy of the real package (a genuine drift is caught, not a synthetic fixture), proves a skewed card version or a drifted card name is reported, and — being under `scripts/*.test.mjs` — runs inside `pnpm verify`. The invariant is now enforced continuously, not by a manual script.
- **Align, don't invent.** Every surface is set to `0.1.7`, the furthest-published value, so no prior release is misrepresented. `README.md` and `MAINTAINERS.md` are corrected to the real card name and `cards/infinity-notes/` paths.

## Scope boundary

The external distribution mirror `remyjkim/infinity-notes-skills` is a separate checkout re-synced at publish time (`sync:mirror --target …`), not from this repo; realigning it is a release action, out of scope here. In-repo `sync:cards --check` and `sync:projections --check` are clean, so no re-vendor is needed.

## Success criteria

`check:identity` passes and fails on any reintroduced version skew or stale card name; the invariant test is green under `pnpm verify`; a repo grep finds no `cards/notes-skills` or `@infinity-notes/notes-skills` outside deliberate test fixtures.
