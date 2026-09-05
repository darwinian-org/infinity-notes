# Reusable Card

This repo ships a Darwinian Minds card source in addition to the
plugin-distributed skills.

## Cards

| Card | Purpose | Contents |
| --- | --- | --- |
| `@infinity-notes/notes-skills` | Tools card for the Infinity Notes workflow | `scaffold-platform`, `create-book`, `author-notes`, `deploy-book` |

## Development Model

The canonical skill sources live under [`../skills`](../skills). The card
bundles copied skill directories under its own `skills/` tree so it can be
published or applied as a self-contained card source.

Whenever a canonical skill changes, re-sync the card copies:

```bash
npm run sync:cards
```

Check for drift without modifying files:

```bash
npm run sync:cards -- --check
```

## Local Dogfooding

Use a `file:` ref during local development:

```bash
drwn card apply file:/path/to/infinity-notes-skills/cards/infinity-notes
```

The `file:` path points directly at the card source directory that contains
`card.json`.

## Publishing Later

If you want a published local-store card instead of a `file:` ref:

1. Copy the card source into `~/.agents/drwn/sources/...`
2. Run `drwn card source doctor <name> --json`
3. Run `drwn card publish <name>`
4. Validate with `drwn card validate <name>@<version> --json`
5. Apply the published ref with `drwn card apply @infinity-notes/notes-skills@<version>`
