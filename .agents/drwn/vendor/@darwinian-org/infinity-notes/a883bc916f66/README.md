# @darwinian-org/infinity-notes

Card bundling operational skills for the [Infinity Notes](https://github.com/darwinian-org/infinity-notes) project — source-grounded book notes on Cloudflare Workers + R2 + Vite/Pages.

## Skills

| Skill | Purpose |
|---|---|
| `setup-infinity-notes-project` | Scaffolding books, configuring R2 storage, uploading content, local development |
| `author-infinity-notes-book` | Note format, source-grounded quotations, linking, authoring checklist (with authoring recipe + decoder contract references) |
| `publish-infinity-notes-book` | Editorial homepage curation, deployment, publication runbook (with publication runbook reference) |
| `audit-infinity-notes-book` | Quality contract, release gates, remediation states (with quality contract reference) |

## Workflow

Book work follows a gated sequence: **setup** → **author** → **audit** → **publish**. Each skill declares its reference files as blocking prerequisites. Cross-references guide the flow between skills.

## Origin

Derived from the single `setup-infinity-notes-project` skill in the `infinity-notes` repo (`.agents/skills/setup-infinity-notes-project/`), split by concern into four focused skills. Reference files are copied verbatim.
