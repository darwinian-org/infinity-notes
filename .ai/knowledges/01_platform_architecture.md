<!-- ABOUTME: Describes current Infinity Notes authority and service boundaries. -->
<!-- ABOUTME: Separates private authoring, immutable publication, and public reads. -->

# Infinity Notes platform architecture

**Status:** Active

**Last updated:** 2026-08-23

**Architecture authority:** `.ai/analyses/cl0332_bookops_execution_readiness_target_architecture.md`

## System shape

Infinity Notes is one shared reading platform serving independently authored
books. A book is a canonical workspace, not an application deployment.

```text
private source + canonical workspace
  -> milestone oracle and human review
  -> private-authoring-complete
  -> tracked curation + publication authorization
  -> ReleaseOps read-only plan
  -> Worker-owned inactive target and immutable evidence
  -> conditional active pointer
  -> Pages/live/chat verification
  -> immutable live or rollback closure
  -> public Worker reads + Pages UI
```

## Authorities

| Authority | Owns | Does not own |
| --- | --- | --- |
| Canonical book workspace | Private source, manifests, ledgers, sections, public-note candidates | Runtime attempts or production state |
| Milestone oracle | Editorial predicates and first blocker in draft/release modes | Human judgment or publication permission |
| BookOps runtime | Registry, epochs, attempts, leases, blockers, observations, projections | Source bytes or editorial truth |
| Named humans / workflow | Review acceptance and authorization decisions | Generated content or remote mutation |
| ReleaseOps | Reviewable command sequence and authenticated Worker requests | Independent remote truth |
| Worker + R2 | Plan-bound bytes, active pointer, resolved routing/catalog, immutable release records | Pages deployment or editorial approval |
| Pages | Reviewed frontend build | Worker data or book authority |

## Package responsibilities

| Package | Responsibility |
| --- | --- |
| `@infinity-notes/markdown` | CommonMark/GFM, math, wiki links, visible text, headings, diagnostics |
| `@infinity-notes/note-processor` | Note parsing, graph/backlinks, previews, breadcrumbs, search serialization |
| `@infinity-notes/bookops` | Private file-backed control plane, migration, scheduling, review, recovery, projections |
| `@infinity-notes/release-ops` | Curation parity, release protocol, deployment identity, live verification |
| `@infinity-notes/worker` | Hono read/chat API and Worker-authoritative immutable publication transitions |
| `@infinity-notes/frontend` | React/Vite reading experience and embedded Pages build identity |
| `create-infinity-notes` | Standalone book scaffolding; generated helpers are not shared-production authority |

## Storage model

The active pointer selects a base prefix and zero or more immutable release
layers. Reads resolve newest layer first and then the base.

```text
<releases-root>/active.json
<releases-root>/<release-id>/books/<book-id>/...
<releases-root>/_private/active-release.lock.json
<releases-root>/_private/releases/<release-id>/release/*.json
<releases-root>/_private/releases/<release-id>/resolved-routing.json
<releases-root>/_private/releases/<release-id>/resolved-catalog.json
```

Each book layer contains metadata, public Markdown, hydrated notes, previews,
search, approved assets, an asset manifest, and the layer catalog. Private
source bytes never enter public storage.

## Publication state machine

1. `plan` observes the active pointer, live catalog, and empty target. It writes
   nothing remotely.
2. `begin` rechecks drift, persists the immutable plan, then acquires the
   dedicated lock.
3. `apply` uploads only exact planned bytes through the Worker.
4. `verify-target` computes hashes from actual R2 bytes.
5. `activate` conditionally changes the active pointer and persists resolved
   routing/catalog plus activation evidence.
6. `verify-pages` and `verify-live` bind build identity, UI/API/assets/search,
   screenshots, and a real chat-response hash.
7. `close` reconstructs every predecessor before releasing the lock.
8. `rollback` restores the prior pointer and requires Pages/live restoration
   evidence before rollback closure.

A status field, successful request, or HTTP 200 is never terminal evidence.

## Public Worker routes

Reader routes include health, catalog, previews, concepts, hydrated notes,
approved assets, and book chat. Protected release routes include active/lock
inspection, begin, plan-bound upload, target verification, activation,
Pages/live evidence, rollback, abort, close, and status.

The legacy direct rebuild route is available only in non-release scaffolding.
Release-configured production rejects it.

## Configuration and identity

`packages/worker/src/config.ts` is the runtime-key inventory;
`packages/worker/wrangler.toml` is the tracked Cloudflare configuration.
Production sets the release credential as a Worker secret and embeds a full
reviewed commit plus immutable build ID in Worker health/status. Pages embeds
the corresponding commit/build metadata in HTML.

Before production planning, local HEAD, reviewed commit, Worker identity, Pages
identity, tracked curation, and live catalog must agree. See `docs/bookops.md`.
