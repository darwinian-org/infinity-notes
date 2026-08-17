# Maintainers Guide

> This file is distributed from the canonical package in
> `darwinian-org/infinity-notes`. Do not edit the standalone mirror directly.

## Release Process

Releases are SemVer and keyed off the root `VERSION` file.

### Cutting A Release

1. Update `VERSION`.
2. Update version fields in `.claude-plugin/plugin.json`,
   `.claude-plugin/marketplace.json`, `.codex-plugin/plugin.json`,
   `bundle.json`, `cards/notes-skills/card.json`,
   `cards/notes-skills/package.json`, and `package.json`.
3. Run `npm install --package-lock-only --ignore-scripts`.
4. Confirm `bundle.json` `bundleName`, `version`, and skill entries match the
   package.
5. Run `npm run sync:cards` so the card-bundled skill copies stay aligned.
6. Open a release PR.
7. On merge to `main`, a commit message containing `[release]` triggers
   `create-tag.yml`, which tags `v<version>`.
8. `publish-release.yml` creates a GitHub Release.

### Manual Checks Before Release

- `npm run check:identity`
- `npm run lint:md`
- `npm run validate:skills`
- `npm run sync:cards -- --check`
- Smoke-test at least one skill in Claude Code or Codex
- Reconfirm that referenced `create-infinity-notes` subcommands and worker API
  endpoints still exist in the current framework

## Reviewing Skill Changes

1. Frontmatter uses only `name` and `description`.
2. The `name` field matches the skill directory name (lowercase-kebab).
3. Every mutating procedure (scaffolding, upload, deploy) previews or
   explicitly describes the mutation before it runs.
4. Commands and API endpoints referenced in the skill body still exist in the
   Infinity Notes framework.
5. Any new skill is added to `bundle.json` and the README table.

## Adding A Skill

1. Create `skills/<new-name>/SKILL.md` with `name` and `description`
   frontmatter.
2. Add the entry to `bundle.json` under `skills`.
3. To bundle it into the card, add the name to `cards/notes-skills/card.json`
   `skills.include` and to `scripts/card-map.mjs`, then run
   `npm run sync:cards`.
4. Add a row to the README "What's In This Repo" table.
5. Run `npm run validate:skills`, `npm run sync:cards -- --check`, and
   `npm run lint:md`.

## Adding Distribution Channels

1. Determine whether the new channel reads `skills/<name>/SKILL.md` directly or
   needs an extra manifest.
2. Add the manifest under a channel-specific directory if required.
3. Update install docs.
4. Bump `VERSION` minor.

## Coordinating With Infinity Notes

These skills wrap the `create-infinity-notes` CLI and the worker API. When the
framework changes:

- Additive changes: update the relevant skills opportunistically.
- Breaking changes: update the affected skill bodies and release a new version.
- Do not silently paper over framework gaps here; fix them in the framework.

## Owners

- Primary: Remy Kim
- Backup: TBD
