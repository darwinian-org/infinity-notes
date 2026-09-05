# Working In infinity-notes-skills

This repo distributes agent skills for Infinity Notes. Most content is
Markdown, plus a small validation script and distribution manifests.

## What You Can Change Safely

- `skills/<name>/SKILL.md`
- `README.md`, `MAINTAINERS.md`
- `.markdownlint.yaml`, `.editorconfig`, `.gitignore`
- `.github/workflows/*.yml`

## What Requires Extra Care

- `.claude-plugin/plugin.json`
- `.claude-plugin/marketplace.json`
- `.codex-plugin/plugin.json`
- `bundle.json`
- `cards/infinity-notes/card.json`
- `VERSION`

Renaming the `infinity-notes` plugin namespace breaks user-facing invocation
paths such as `/infinity-notes:scaffold-platform`.

## What Not To Do

- Do not add MCP servers, hooks, or slash commands at the plugin level. This
  repo is intentionally skills-first.
- Do not invent `create-infinity-notes` subcommands or worker API endpoints
  that the framework does not implement.
- Do not hand-edit `cards/infinity-notes/skills/`. It is generated from the
  canonical `skills/` tree by `npm run sync:cards`.

## Authoritative Infinity Notes Surface

The companion framework is Infinity Notes. When available locally, use the
sibling checkout at `/Users/pureicis/dev/infinity-notes`. Otherwise use the
published `create-infinity-notes` CLI docs as the authority.

## Common Edits

- Adjust a skill procedure, then run `npm run lint:md` and
  `npm run validate:skills`. After changing any canonical skill under
  `skills/`, run `npm run sync:cards` so the card-bundled copies under
  `cards/` stay aligned.
- Add a skill by creating `skills/<new-name>/SKILL.md`, adding it to
  `bundle.json`, updating the README table, and validating again.
- Coordinate breaking framework-surface changes with the Infinity Notes repo
  first; do not silently work around them here.
