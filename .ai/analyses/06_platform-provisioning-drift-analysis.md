# ABOUTME: Analysis of provisioning drift between platform code, CLI template, and skills
# ABOUTME: Diagnoses the drift the chat feature exposed and recommends a stability strategy

# Platform Provisioning Drift Analysis

**Date**: 2026-07-12
**Author**: Claude + Remy
**Status**: Superseded
**References**: [.ai/analyses/05_chat-with-book-architecture.md, .ai/analyses/02_update-deployment-recipe.md, .ai/tasks/09_chat-with-book-implementation-plan.md, .ai/tasks/09_addendum01_platform-provisioning-stability.md, .ai/tasks/02_cli_create-infinity-notes-redesign.md, .ai/tasks/03_remote-content-management-api.md, .ai/tasks/02_multi-language-support.md, .ai/rules/07_sdk_export_governance.md, packages/create-infinity-notes/src/index.ts, packages/create-infinity-notes/template/wrangler.toml, packages/worker/src/types.ts, packages/worker/wrangler.toml, ../infinity-notes-skills/skills/scaffold-platform/SKILL.md, ../infinity-notes-skills/skills/deploy-book/SKILL.md, .claude/skills/setup-infinity-notes-project/SKILL.md]

---

> **Resolved analysis.** Task 09 Addendum 01 implemented the stability work
> recommended here. This document remains as the problem and decision record;
> use `.ai/knowledges/01_platform_architecture.md` and
> `.ai/knowledges/02_chat_runtime_configuration.md` for current behavior.

## Executive Summary

The chat feature (`.ai/analyses/05`, `.ai/tasks/09`) was implemented directly
in the live platform packages (`packages/worker`, `packages/frontend`) and
deployed. It works in production. But it exposed a structural problem: "what a
platform is" is described in five places that drift independently, and the
chat work only touched one of them. A newly scaffolded or forked platform
would silently lack the chat runtime, the `nodejs_compat` flag, and an
explicit production CORS allow-list.

Investigation found the drift predates chat and is worse than a missing
config block:

- The `create-infinity-notes` CLI **only scaffolds books**. It has no
  `platform` mode. Yet two skill homes document `npx create-infinity-notes
  platform` with platform prompts and tokens (`__PLATFORM_NAME__`,
  `__R2_BUCKET__`, `__API_DOMAIN__`) that do not exist.
- Both skill homes document a **write API with bearer auth** (`PUT`/`DELETE`
  notes, `/upload`, `/sync`, `wrangler secret put API_TOKEN`) and **`?lang=`
  multilingual** support. Neither exists in the deployed worker, which serves
  five read routes + `rebuild` + `chat`, and whose only secret is
  `CHAT_API_KEY`.
- The book template ships a **vestigial `wrangler.toml`** with `main =
  "worker/src/index.ts"` — a path a scaffolded book never contains — and a
  stale `compatibility_date = "2024-01-01"` with no chat configuration.
- **Zero** references to chat, `nodejs_compat`, rate limiting, or CORS exist
  anywhere in the skills or the CLI template.

The recommended direction is **not** to build machinery that keeps a
generated template in lockstep with the packages. That optimizes for frequent
platform scaffolding, which the architecture explicitly says should be rare
("the Worker is shared infrastructure for multiple books — it shouldn't be
scaffolded per-project"). Instead:

1. **Make the platform fail loudly, not silently, when misconfigured** — a
   single config manifest in the worker that drives scoped, fail-fast
   validation (chat misconfig returns a clear 503 without taking content
   serving down) and a minimal health endpoint.
2. **Make that manifest the single source of truth** for the platform's
   runtime requirements (vars, secrets, bindings, compat flags).
3. **Guard drift automatically** with a `verify`-time check that the worker's
   `wrangler.toml` satisfies the manifest — replacing manual vigilance.
4. **Realign the skills to reality**: add the real chat/CORS/compat facts,
   and clearly demarcate the aspirational sections (platform mode, write API,
   multilingual) as planned-not-implemented, cross-referencing their task
   docs — without implementing or deleting them.
5. Keep the **book path** frictionless (it already is — rebuild auto-writes
   the search index) and add a post-deploy verification step to `deploy-book`.

The heavier "scaffold a full platform including chat" work is deferred and
folded into the existing CLI-redesign task, not done here.

The implementation of these moves is specified in
`.ai/tasks/09_addendum01_platform-provisioning-stability.md`.

---

## Context

`.ai/tasks/09` shipped chat by extending the live platform packages. The
follow-up question from Remy: when we add a new book or stand up a new
platform, will all the relevant additions be created properly? Answering it
required auditing every place that claims to describe a platform, and deciding
a durable strategy rather than patching the template ad hoc.

The design goal Remy set is explicit: **long-term optimality and stability**,
not the fastest patch. That rules out simply copying the chat config into the
template and moving on, because it would leave the underlying five-source
drift intact to recur on the next feature.

---

## Investigation

### The five sources of truth for "a platform"

| # | Source | Location | Touched by chat work? |
|---|---|---|---|
| 1 | Live packages | `packages/worker`, `packages/frontend` | Yes |
| 2 | CLI template | `packages/create-infinity-notes/template/` | No |
| 3 | In-repo skill | `.claude/skills/setup-infinity-notes-project/SKILL.md` (567 lines) | No |
| 4 | External skills | `infinity-notes-skills/skills/{scaffold-platform,deploy-book,...}` | No |
| 5 | Card mirror | `infinity-notes-skills/cards/notes-skills/skills/` | No (auto-synced from #4) |

Only #1 changed. #5 is already kept in sync with #4 by
`infinity-notes-skills/scripts/sync-card-skills.mjs` (with a `--check` mode
used in CI) — so the genuine independent sources are #1–#4.

### Evidence of pre-existing drift (skills describe features that do not exist)

**CLI has no platform mode.** `packages/create-infinity-notes/src/index.ts`
prompts only for book title / id / authors / description / R2 prefix and
copies a content-only book template (tokens: `__BOOK_ID__`, `__BOOK_TITLE__`,
`__BOOK_AUTHORS_JSON__`, `__BOOK_AUTHORS_TEXT__`, `__BOOK_DESCRIPTION__`,
`__R2_PREFIX__`). There is no subcommand dispatch. Yet:

- `scaffold-platform/SKILL.md:22` and
  `.claude/skills/setup-infinity-notes-project/SKILL.md:34` both instruct
  `npx create-infinity-notes platform`.
- Both document platform tokens (`__PLATFORM_NAME__`, `__R2_BUCKET__`,
  `__FRONTEND_DOMAIN__`, `__API_DOMAIN__`) that appear nowhere in the CLI.

**Write API is fictional.** `deploy-book/SKILL.md:30-41` and the in-repo skill
(`347`) document `POST /api/books`, `DELETE /api/books/:id`,
`PUT /api/books/:id/meta`, `PUT/DELETE /api/books/:id/notes/:path`,
`/upload`, `/sync`, and bearer-token auth via `API_TOKEN`. The deployed worker
(`packages/worker/src/index.ts`) implements only: `GET /api/books`,
`GET /api/books/:id/previews`, `GET /api/books/:id/concepts`,
`GET /api/books/:id/note/*`, `POST /api/books/:id/rebuild`, and now
`POST /api/books/:id/chat`. There is no auth middleware and no `API_TOKEN`
binding. `wrangler secret put API_TOKEN` (in-repo skill `234`) would create a
secret nothing reads.

**Multilingual is fictional.** Both skill homes describe `?lang=` query
parameters and per-language R2 subtrees. The worker has no language handling.

These aspirational features originate in untracked design docs
(`.ai/tasks/02_cli_create-infinity-notes-redesign.md`,
`03_remote-content-management-api.md`, `02_multi-language-support.md`). The
skills were written against the intended future, and the code never caught up.

### Evidence of chat-specific drift (new gaps this feature opened)

- `packages/create-infinity-notes/template/wrangler.toml`:
  `compatibility_date = "2024-01-01"`, no `compatibility_flags`, no chat vars.
  A platform derived from it cannot run the AI SDK (which needs
  `nodejs_compat`) and has no chat provider config.
- The same file carries `main = "worker/src/index.ts"` — vestigial worker
  config inside a content-only **book** template. A scaffolded book has no
  `worker/` directory. This is a drift artifact from when the template was
  platform-shaped.
- When `ALLOWED_ORIGINS` is configured, the worker enforces that allow-list
  and supports `*.domain` wildcard entries. When it is **unset**, the current
  worker intentionally falls back to permissive `*` behavior for local
  development. A production platform must therefore set it explicitly; the
  planned drift guard will enforce that deployment requirement. No skill
  documents this today, and CORS must not be treated as authorization.
- `grep` across `infinity-notes-skills/{skills,cards}` for
  `chat|CHAT|anthropic|nodejs_compat|ratelimit|ALLOWED_ORIGINS` returns
  nothing.

### Why the template drifts structurally

The CLI template is a **hand-maintained fork** of platform concerns. Every
platform feature (chat, KaTeX, mobile nav) must be propagated to the template
by hand, with nothing enforcing it. That is a DRY violation at the
provisioning layer, and it is the mechanism by which every one of the drifts
above occurred.

### The architecture already says platforms are rare

`.ai/tasks/02_migrate-to-vite-hono-r2.md` (Change 4) states the intent
plainly: the Worker is shared infrastructure serving multiple books;
`create-infinity-notes` should create a **book**, not an application. The CLI
today honors this (book-only). The skills are what invented a per-project
platform scaffold. This matters for the recommendation: investing in
platform-scaffold-generation machinery would build for a scenario the
architecture deliberately minimizes.

### Existing anti-drift assets we can build on

- `infinity-notes-skills/scripts/sync-card-skills.mjs` (`--check`) already
  keeps the card mirror (#5) aligned with canonical skills (#4).
- `infinity-notes-skills/scripts/validate-skills.mjs` validates frontmatter,
  but constrains it to exactly `name` + `description` (`ALLOWED_FIELDS`). So
  machine-readable config facts **cannot** live in skill frontmatter; they
  must live in the markdown body and reference a single upstream source.
- The root `verify` script already gates every commit across packages — the
  natural home for a drift-guard test.
- `.ai/rules/07_sdk_export_governance.md` establishes the precedent of a
  single enumerated table governing surface growth; the config manifest is the
  provisioning analog.

---

## Findings

1. Only 1 of 4 independent platform sources of truth was updated by the chat
   work; the template and both skill homes are stale.
2. The staleness is not only chat — the skills document a CLI platform mode, a
   write API with auth, and multilingual support that do not exist in code.
3. The template's drift mechanism is that it is a hand-maintained fork of
   platform config; nothing enforces parity with the packages.
4. The architecture intends platforms to be shared/rare and books to be the
   repeated unit, so the durable fix is fail-fast validation + a single
   requirements manifest + a drift guard — not scaffold-generation machinery.
5. Workers have no boot-time env; validation must be middleware/guard logic,
   and must be **scoped** so chat misconfiguration does not disable content
   serving.
6. Skill frontmatter is locked to name/description, so the manifest is the
   only viable single source for config facts that skills reference in prose.
7. The book path is already self-maintaining (rebuild writes the search
   index); only a post-deploy verification step is missing.

---

## Recommended Strategy

### Principle

One source of truth per concern, generation/validation flowing outward from
it, and a test that fails when reality drifts. Reduce the independent sources
from four toward one for the load-bearing facts.

### Move 1 — Config manifest + fail-fast, scoped validation (highest leverage)

Introduce `packages/worker/src/config.ts` describing every platform config
key: name, scope (`core` | `chat`), requirement (`required` |
`production` | `optional`), kind (`var` | `secret` | `binding`), default, and
description. Derive validators from it:

- `missingConfig(env, 'core')` / `missingConfig(env, 'chat')` return the
  required keys that are unset.
- The chat route guards on `missingConfig(env, 'chat')`: if non-empty, return
  **503** with a message naming the missing keys (never their values). Content
  routes are unaffected — a platform with broken chat still serves books.
- A minimal `GET /api/health` reports `{status, chat: 'ready' | 'unconfigured'}`
  so a fresh or forked platform operator can self-diagnose post-deploy.

This turns a silent misconfiguration (undefined auth → confusing upstream 401,
or default-`*` CORS in production) into a loud, specific, scoped signal.

### Move 2 — The manifest is the single requirements source

The manifest replaces the scattered, prose-only lists of "what a platform
needs." Skills and the deployment recipe reference it rather than each
re-describing env vars. New required config becomes one edit in one file, with
validation and the drift guard deriving from it automatically. This mirrors
the SDK export governance tier table (`.ai/rules/07`).

### Move 3 — Drift guard in `verify`

Add a dependency-free checker (`checkWranglerToml(tomlText, manifest)`) plus a
test asserting `packages/worker/wrangler.toml` satisfies the manifest: every
`var`-kind required/production key is present in the root `[vars]` table,
every required/production binding is in its declared Wrangler table,
`nodejs_compat` is present, and `compatibility_date` is at/after the chat
threshold. It intentionally cannot check secrets, which are absent from
`wrangler.toml`; the scoped runtime guard covers `CHAT_API_KEY`. Wired into the
worker test suite (already part of `verify`), this fails the build if a future
feature adds a manifest key without updating the deployment config.

### Move 4 — Realign skills to reality (both homes), without scope creep

Edit canonical skills (`infinity-notes-skills/skills/`) and the in-repo skill
to:

- Add the real chat deployment surface (secret `CHAT_API_KEY` from the z.ai
  key, `CHAT_API_BASE_URL`, `CHAT_MODEL`, `[[ratelimits]]` binding),
  `nodejs_compat`, and the `ALLOWED_ORIGINS` requirement — all pointing at the
  manifest as the authoritative list.
- Demarcate the aspirational sections (platform CLI mode, write API,
  multilingual) as **"Planned — not yet implemented,"** cross-referencing
  `02_cli_create-infinity-notes-redesign.md`,
  `03_remote-content-management-api.md`, and `02_multi-language-support.md`.

Then run `sync-card-skills.mjs` and `validate-skills.mjs` in the external
repo. This is documentation realignment: it neither implements nor deletes the
planned features; it stops the skills from lying about what exists today.

### Move 5 — Book-path verification + local secret hygiene

- Add a post-deploy verification step to `deploy-book` and the deployment
  recipe: after `rebuild`, confirm the book serves and the search index is
  live (an existence/smoke check), so a pre-chat book that missed its one-time
  rebuild is caught.
- Commit `packages/worker/.dev.vars.example` documenting `CHAT_API_KEY` (kept
  out of git via the existing `.dev.vars` ignore), so a fresh clone knows what
  local secret to provide.

### Explicitly out of scope (deferred, cross-referenced)

- **Generating the template from the live packages** / full scaffold-sync
  codegen. Reconsider only if multi-platform / white-label becomes a real
  product goal; the manifest + drift guard keep that door open without paying
  for it now.
- **Implementing** the platform CLI mode, the write API, or multilingual
  support. Those are large, separately-scoped efforts with their own task
  docs. The Tier-2 note "a future platform scaffold must include the chat
  runtime + config manifest + CORS" is folded into
  `02_cli_create-infinity-notes-redesign.md`, not built here.

---

## Risks & Trade-offs

- **Scoped validation complexity.** Getting the guard order right (503 config
  vs 400 body vs 429 rate-limit vs 404 book) matters; specified precisely in
  the task plan, and existing chat tests must be updated to supply
  `CHAT_API_KEY` before the guard is added (a TDD sequencing hazard).
- **Health endpoint is new surface** (`.ai/rules/07`). Kept minimal and
  justified by the stability goal; reports readiness by scope only, leaks no
  values.
- **Two skill homes remain.** We realign both rather than force a merge — they
  serve different audiences (distributable pack vs in-repo working skill).
  The residual duplication risk is mitigated by both referencing the manifest
  for config facts. A future consolidation is possible but is not required for
  stability and is not in scope.
- **Drift guard uses text assertions, not a TOML parser**, to avoid a new
  dependency. Adequate for presence checks; if richer validation is later
  needed, add a parser then.

---

## Open Questions

1. **Multi-platform future?** If independent/white-label platforms become a
   real goal, the calculus shifts toward genuine scaffold generation. Until
   then, Moves 1–5 are sufficient and forward-compatible. (Gates the deferred
   codegen only.)
2. **Skill home consolidation.** Should the in-repo consolidated skill and the
   external skill pack eventually merge to one canonical home? Deferred;
   flagged, not decided.
3. **Aspirational skill content.** Realign-by-annotation is the chosen
   treatment. If Remy prefers the skills strictly describe only shipped
   behavior, the planned sections could instead be extracted to the task docs
   and removed from the skills — a one-line decision that changes Move 4's
   edits.

---

## Appendix

### Config manifest sketch (authoritative shape for the task plan)

```typescript
// packages/worker/src/config.ts
export type ConfigScope = 'core' | 'chat'
export type ConfigRequirement = 'required' | 'production' | 'optional'
export type ConfigKind = 'var' | 'secret' | 'binding'
export type WranglerBindingTable = 'r2_buckets' | 'ratelimits'

export interface ConfigKey {
  name: string
  scope: ConfigScope
  requirement: ConfigRequirement
  kind: ConfigKind
  wranglerTable?: WranglerBindingTable
  default?: string
  description: string
}

export const PLATFORM_CONFIG: ConfigKey[] = [
  {name: 'NOTES_BUCKET', scope: 'core', requirement: 'required', kind: 'binding', wranglerTable: 'r2_buckets',
   description: 'R2 bucket binding holding book content'},
  {name: 'R2_PREFIX', scope: 'core', requirement: 'optional', kind: 'var', default: 'books',
   description: 'Key prefix under the bucket'},
  {name: 'ALLOWED_ORIGINS', scope: 'core', requirement: 'production', kind: 'var',
   description: 'Comma-separated CORS origins; *.domain matches subdomains. Unset defaults to permissive * — set explicitly in production.'},
  {name: 'CHAT_API_BASE_URL', scope: 'chat', requirement: 'optional', kind: 'var',
   default: 'https://api.z.ai/api/anthropic/v1',
   description: 'Anthropic-compatible chat API base URL (z.ai by default)'},
  {name: 'CHAT_MODEL', scope: 'chat', requirement: 'optional', kind: 'var', default: 'glm-4.7',
   description: 'Chat model id'},
  {name: 'CHAT_API_KEY', scope: 'chat', requirement: 'required', kind: 'secret',
   description: 'Chat provider key (the z.ai key, ZAI_API_KEY). Set via `wrangler secret put CHAT_API_KEY`.'},
  {name: 'CHAT_RATE_LIMITER', scope: 'chat', requirement: 'production', kind: 'binding', wranglerTable: 'ratelimits',
   description: 'Workers rate-limit binding for the chat route'},
]
```

### Current worker route + config reality (for handoff)

- Routes: `GET /api/books`, `/books/:id/previews`, `/books/:id/concepts`,
  `/books/:id/note/*`, `POST /books/:id/rebuild`, `POST /books/:id/chat`.
- `Env` (`packages/worker/src/types.ts`): `NOTES_BUCKET`, `R2_PREFIX?`,
  `ALLOWED_ORIGINS?`, `CHAT_API_BASE_URL?`, `CHAT_API_KEY?`, `CHAT_MODEL?`,
  `CHAT_RATE_LIMITER?`.
- `wrangler.toml`: `compatibility_date = "2026-06-01"`,
  `compatibility_flags = ["nodejs_compat"]`, `[vars]` R2_PREFIX +
  CHAT_API_BASE_URL + CHAT_MODEL + ALLOWED_ORIGINS, `[[ratelimits]]`
  CHAT_RATE_LIMITER (10/60s). Secret `CHAT_API_KEY` set via `wrangler secret`.

### Provider note

The chat key var is provider-neutral (`CHAT_API_KEY`) and points at z.ai's
Anthropic-compatible endpoint with GLM-4.7. In all docs and examples the value
is sourced from the existing `ZAI_API_KEY` — it stands in for
`ANTHROPIC_API_KEY`. No code references `ANTHROPIC_API_KEY`.
