# Infinity Notes Skills

> **Canonical source:** Edit these skills in
> [`darwinian-org/infinity-notes/packages/infinity-notes-skills`](https://github.com/darwinian-org/infinity-notes/tree/main/packages/infinity-notes-skills).
> The standalone `remyjkim/infinity-notes-skills` repository is a generated,
> read-only distribution mirror. Direct changes there will be overwritten.

Agent skills for creating, authoring, and deploying [Infinity Notes](https://github.com/remyjkim/infinity-notes)
projects and books in Claude Code, Codex, Cursor, and other agentic
environments.

Infinity Notes runs as three packages — a `note-processor` (parsing, linking,
hydration), a Hono `worker` on Cloudflare Workers backed by R2, and a Vite
React `frontend` served via Cloudflare Pages. These skills wrap the
`create-infinity-notes` CLI and the worker HTTP API so an agent can scaffold
the platform, create books, author interconnected notes, and deploy content.

Distributed via the Claude Code plugin marketplace, the Codex plugin / skill
install surfaces, and Vercel `npx skills add`.

## What's In This Repo

| Skill | Purpose | Scope |
| --- | --- | --- |
| `scaffold-platform` | Scaffold the worker + frontend monorepo, configure R2/domains, deploy to Cloudflare | platform |
| `create-book` | Create a new book or add a translation; configure `meta.json` | book |
| `capture-epub` | Ingest an EPUB into a book as one verbatim source note per chapter for later refinement | content |
| `author-notes` | Write concept and thread notes, link them, follow the authoring checklist | content |
| `deploy-book` | Upload notes and metadata via `upload.sh` or the worker API and rebuild the index | content |
| `setup-infinity-notes-project` | Configure and operate the shared platform and book scaffold | project |
| `author-infinity-notes-book` | Author source-grounded concept and thread notes | book |
| `audit-infinity-notes-book` | Audit and remediate book quality and graph integrity | book |
| `publish-infinity-notes-book` | Run publication, parity, and production verification gates | book |

The first five names are retained as compatibility workflows for existing
plugin and card consumers. The four `*-infinity-notes-*` workflows are the
current project-authoring, audit, and publication contract.

## Reusable Card

This repo also ships a Darwinian Minds card source under [cards](./cards):

- `@darwinian-org/infinity-notes` — a capability card bundling the four Infinity Notes skills
  for use through the `drwn` CLI.

The canonical skill sources live under [`skills`](./skills); the card bundles
copied skill directories under its own `skills/` tree so it can be applied as a
self-contained card source. During local development, apply it with a `file:`
ref:

```bash
drwn card apply file:/path/to/infinity-notes-skills/cards/infinity-notes
```

After editing canonical skills under `skills/`, re-sync the card copies:

```bash
npm run sync:cards
```

## Prerequisites

- Node.js and `npx` for `create-infinity-notes`
- A Cloudflare account with R2 and Workers/Pages for deployment
- One of: Claude Code, Codex CLI, Cursor, or another runtime supported by
  `npx skills add`

## Install

### Claude Code

```bash
/plugin marketplace add remyjkim/infinity-notes-skills
/plugin install infinity-notes@infinity-notes-skills
```

Then invoke any skill with `/infinity-notes:<skill-name>`, for example
`/infinity-notes:setup-infinity-notes-project`.

### Codex CLI

```bash
codex plugin marketplace add remyjkim/infinity-notes-skills
codex plugin install infinity-notes
```

### Codex Single Skill

Inside a Codex session:

```text
$skill-installer https://github.com/remyjkim/infinity-notes-skills/tree/main/skills/<skill-name>
```

### Vercel `npx skills add`

```bash
npx skills add remyjkim/infinity-notes-skills
```

Use `--agent <agent>` to target a specific runtime and `-g` for a global
install when supported.

## Development

The editable checkout lives inside the Infinity Notes monorepo:

```bash
cd packages/infinity-notes-skills
pnpm run check:identity
pnpm run lint:md
pnpm run validate:skills
pnpm run sync:cards
pnpm run sync:cards -- --check
```

The generated distribution mirror can also validate itself with npm:

```bash
npm install
npm run check:identity
npm run lint:md
npm run validate:skills
npm run sync:cards
npm run sync:cards -- --check
```

Canonical maintainers can verify or generate a clean distribution checkout with
`pnpm run sync:mirror`; see [MIRROR_POLICY.md](./MIRROR_POLICY.md). The
synchronizer never commits or pushes.

## Compatibility

- `create-infinity-notes` CLI (`platform`, `book`, `book --lang`)
- Infinity Notes worker HTTP API
- Claude Code current plugin system
- Codex plugin / skill install surfaces
- Other runtimes via `npx skills add`

Installation commands outside Claude Code should be smoke-tested before a
public release because those distribution surfaces evolve independently.

## Contributing

See [MAINTAINERS.md](./MAINTAINERS.md) for review and release conventions.

## License

MIT. See [LICENSE](./LICENSE).
