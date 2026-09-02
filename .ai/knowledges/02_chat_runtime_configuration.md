<!-- ABOUTME: Documents the chat runtime, retrieval, and streaming. -->
<!-- ABOUTME: Defines configuration, cache, health, and security rules. -->
<!-- markdownlint-disable MD013 -->

# Chat runtime and configuration

**Status**: Active
**Category**: Reference
**Tags**: chat, worker, retrieval, configuration, streaming, security
**Last Updated**: 2026-07-12
**References**: [Platform architecture](./01_platform_architecture.md), [Deployment and book operations](./03_deployment_book_operations.md), [`packages/worker/src/config.ts`](../../packages/worker/src/config.ts), [`packages/worker/src/chat/`](../../packages/worker/src/chat/), [`packages/worker/wrangler.toml`](../../packages/worker/wrangler.toml)

---

## Overview

Infinity Notes chat is a retrieval-assisted reading companion implemented in the Cloudflare Worker. A request names one book, loads that book's derived artifacts from R2, gives the model retrieval tools, and returns an AI SDK UI-message stream. The runtime is read-only with respect to book content; book artifacts are refreshed through the separate rebuild operation.

This document is the operating reference for chat behavior. See [Platform architecture](./01_platform_architecture.md) for package and storage boundaries, and [Deployment and book operations](./03_deployment_book_operations.md) for configuration commands, deployment, rebuild, verification, and rollback procedures.

## Request and stream flow

`POST /api/books/:bookId/chat` processes a request in this order:

1. **Configuration guard** — The route checks the required chat configuration before parsing the request or accessing R2. If `CHAT_API_KEY` is absent or empty, it returns `503` with `chat is not configured: missing CHAT_API_KEY`.
2. **Body validation** — The body must be JSON with a non-empty `messages` array. The route rejects more than 40 messages or more than 8,000 aggregate characters across text parts with `400 invalid chat request`.
3. **Rate limiting** — When `CHAT_RATE_LIMITER` is bound, the Worker limits the key `chat:<ip>`, using Cloudflare's `cf-connecting-ip` value and falling back to `unknown`. A denied request returns `429 rate limit exceeded`.
4. **Book context loading** — The Worker loads the book metadata, previews, and optional search index from R2. Missing metadata or previews makes the book unavailable and returns `404 unknown book`.
5. **Model execution** — The runtime builds a book-specific system prompt, converts UI messages to model messages, and exposes `search_notes` and `read_note` tools. A turn is capped at six model/tool steps and 1,500 output tokens. Client cancellation is forwarded through the request abort signal.
6. **Streaming response** — Successful requests return an AI SDK UI-message stream, identified by `x-vercel-ai-ui-message-stream: v1`. Errors that occur after streaming starts are reduced to the client-safe message `The reading companion is unavailable right now.`

The system instructions require grounded answers, exact-path wiki-link citations, honest acknowledgment when the corpus does not answer a question, response-language matching, and concise replies. These are model instructions, not a cryptographic guarantee; consumers must still treat generated text and citations as model output.

## Retrieval and book context

### Required R2 artifacts

The context loader reads these keys in parallel beneath `R2_PREFIX/<bookId>/`:

| Artifact | Required for chat | Purpose |
| ---------- | ------------------- | --------- |
| `meta.json` | Yes | Supplies the title, authors, and description used in the system prompt. |
| `_previews.json` | Yes | Supplies the complete note listing, snippets, types, and path-resolution data. |
| `_search_index.json` | No | Supplies the serialized MiniSearch full-text index. |
| `_notes/<path>.json` | On demand | Supplies full note markdown to the `read_note` tool. |

The rebuild operation derives `_previews.json`, `_search_index.json`, and the hydrated `_notes/` objects from the raw `notes/*.md` files. The generated search index covers note titles and markdown, boosts title matches, and enables fuzzy and prefix matching.

### Model tools

- `search_notes` searches the index and returns at most eight hits with path, title, snippet, type, and score.
- `read_note` first tries the exact note path. If that object is absent, it resolves the supplied value through the previews and tries the resolved path. A missing note is returned to the model as a tool-level error.

The system prompt includes every preview, but it instructs the model to search and read notes before answering beyond what that listing establishes. Full note markdown reaches the provider only when `read_note` is used.

### Search-index fallback

If `_search_index.json` is absent, chat remains available. Search falls back to case-insensitive substring matching across preview titles and snippets, returning at most eight matches with a score of zero.

This fallback is a continuity mechanism, not an equivalent search implementation: it does not search full markdown and does not provide fuzzy, prefix, or ranked full-text retrieval. A malformed index is also different from an absent index—the current loader does not recover from invalid serialized index content. Production verification should therefore confirm that the generated index exists and can be loaded, not merely that previews exist.

## Configuration authority

`PLATFORM_CONFIG` in [`packages/worker/src/config.ts`](../../packages/worker/src/config.ts) is the authoritative inventory for runtime keys. Each entry declares a scope, requirement level, kind, default where applicable, and the corresponding Wrangler binding table when relevant. Runtime code obtains optional defaults through that manifest, while the drift tests compare the manifest with the checked-in Wrangler configuration.

Requirement levels have distinct meanings:

| Requirement | Meaning | Runtime behavior |
| ------------- | --------- | ------------------ |
| `required` | The scoped feature cannot run without the value or binding. | `missingConfig` reports absent required entries for the requested scope. The chat route uses this guard for `CHAT_API_KEY`. |
| `production` | Production must explicitly declare the control, although local/test execution may omit it. | It is enforced through Wrangler drift validation, not by the chat runtime guard or health endpoint. |
| `optional` | The platform has a safe functional default or can operate without the setting. | `configValue` returns a non-empty environment value first, then the manifest default. |

Configuration kinds also matter:

- **Secrets** must be supplied through Wrangler secret storage in deployed environments and through an ignored local secrets file during development. They do not belong in `wrangler.toml`, examples, logs, screenshots, or documentation.
- **Variables** are non-secret strings declared under Wrangler variables.
- **Bindings** connect the Worker to Cloudflare resources such as R2 and the rate limiter.

### Chat and adjacent platform keys

| Key | Requirement | Purpose and default |
| ----- | ------------- | --------------------- |
| `CHAT_API_KEY` | Required secret | Authenticates the Anthropic-compatible provider. There is no default. |
| `CHAT_API_BASE_URL` | Optional variable | Provider endpoint; defaults to `https://api.z.ai/api/anthropic/v1`. |
| `CHAT_MODEL` | Optional variable | Provider model identifier; defaults to `glm-4.7`. |
| `CHAT_RATE_LIMITER` | Production binding | Applies per-IP chat request limits. The checked-in production configuration allows 10 requests per 60 seconds. |
| `NOTES_BUCKET` | Required core binding | Holds raw and derived book content. |
| `R2_PREFIX` | Optional core variable | Namespaces all book keys; defaults to `books`. |
| `ALLOWED_ORIGINS` | Production core variable | Comma-separated exact origins and `*.domain` subdomain patterns for browser CORS. An unset value is permissive. |

The checked-in Wrangler file also declares `nodejs_compat` and a compatibility date at or above the manifest's minimum chat compatibility date. The configuration-drift tests validate the top-level Wrangler declarations; changes to named environment blocks still require deliberate deployment review and environment-specific smoke tests.

## Health semantics

`GET /api/health` always reports the Worker process status and the chat configuration state:

```json
{
  "status": "ok",
  "chat": "ready"
}
```

`chat` is `ready` only when the required chat configuration guard sees a non-empty `CHAT_API_KEY`; otherwise it is `unconfigured`. This endpoint is intentionally shallow. A `200` response with `chat: ready` does **not** prove any of the following:

- the provider accepts the key or model name;
- the provider is reachable;
- the R2 bucket contains a particular book or valid derived artifacts;
- the rate-limiter binding is present or accepting requests;
- CORS is correct for the intended frontend origin; or
- a complete chat request can retrieve notes and finish a stream.

Deployment acceptance must pair health with R2 artifact checks, CORS checks, and a real streamed chat smoke test. Those procedures live in [Deployment and book operations](./03_deployment_book_operations.md).

## Rate limiting, request caps, and cost boundaries

The route-level controls limit different dimensions:

- The request validator caps history at 40 messages and text content at 8,000 characters.
- The model run caps generation at 1,500 output tokens and six model/tool steps.
- The production rate limiter caps requests by Cloudflare-provided client IP according to `wrangler.toml`.

These limits reduce accidental overload and provider cost, but they are not authentication, authorization, a user quota, or a guarantee of bounded prompt size. The system prompt includes all note previews, and retrieved note markdown contributes to provider input. Very large books therefore need separate prompt-size and cost observation even when the request body is small.

If `CHAT_RATE_LIMITER` is missing at runtime, the route skips rate limiting. Because the manifest marks the binding as a production requirement, a deployed production Worker without it is misconfigured even if `/api/health` reports `chat: ready`.

## CORS and access control

CORS applies to `/api/*` browser requests. `ALLOWED_ORIGINS` accepts comma-separated exact origins and wildcard-subdomain entries such as `*.example.pages.dev`. If the variable is absent, the Worker uses a permissive wildcard policy; production must set it explicitly.

CORS is a browser response-sharing policy, not an authentication boundary. It does not prevent scripts, command-line clients, servers, or direct HTTP callers from reaching an endpoint. Do not use the CORS allowlist as evidence that chat, reads, or maintenance operations are private.

The chat endpoint has no user authentication; its abuse control is the production rate limiter plus request and generation caps. `POST /api/books/:bookId/rebuild` performs R2 reads and writes, rebuilds the shared catalog, and clears the in-isolate chat context cache. Its protection is lane-dependent: a release-configured Worker (production) requires the `x-release-token` header to match `RELEASE_PUBLISH_TOKEN` *and* a held release lock, returning 403 otherwise, while a pointer-less deployment leaves the route open and must be protected with a path-specific Cloudflare control. Do not represent CORS as protection in either lane.

## Cache behavior and invalidation

Chat uses an in-memory context cache per Worker isolate. Its key combines the effective R2 prefix and book ID, so distinct prefixes do not share context. A cached entry contains metadata, previews, and the selected search function; subsequent chat requests in the same isolate avoid re-reading those artifacts.

A successful rebuild clears the entire in-isolate context cache after writing the derived artifacts and catalog. The next chat request in that isolate reloads current R2 data. This has several operational consequences:

- Uploading or overwriting raw notes without rebuilding does not refresh derived artifacts or chat context.
- Writing R2 objects directly does not notify existing Worker isolates or invalidate their context maps.
- Deploying or recycling an isolate eventually yields an empty process-local cache, but it is not a substitute for rebuilding derived artifacts.
- A failed rebuild does not reach the cache-clear step.

The read APIs also attach HTTP cache headers. Content JSON (catalog, preview, concept, and note responses) carries `public, max-age=60, stale-while-revalidate=600` with a strong `ETag` derived from the active pointer's R2 etag; assets carry `public, max-age=3600, stale-while-revalidate=86400`. The authoritative matrix lives in the deployment knowledge doc. Clearing chat's in-memory context does not purge those browser or edge caches, and the Worker's own 60-second pointer/catalog memo is separate again. Operators must distinguish chat-context freshness from cached read-API freshness when validating an update: JSON settles within roughly two minutes of an activation, while a replaced same-path asset can remain visible for up to an hour.

## Operational and security invariants

The following conditions must remain true for a production chat deployment:

1. `PLATFORM_CONFIG` remains the single inventory for keys, defaults, scope, requirement, and kind; runtime code and documentation must not introduce duplicate defaults.
2. `CHAT_API_KEY` remains server-side secret material and is never shipped to the Pages frontend or committed to source control.
3. Production explicitly configures `ALLOWED_ORIGINS` and `CHAT_RATE_LIMITER`, even though the shallow health check does not validate them.
4. R2 prefixes isolate environments, and deployment verification checks the intended prefix before rebuilding or serving a book.
5. Every raw-note change is followed by a successful rebuild and artifact verification before chat freshness is accepted.
6. Book metadata, previews, user messages, and tool-read note markdown may be sent to the configured provider. Only content approved for that processing boundary belongs in the corpus.
7. Provider output and citations remain untrusted generated content at rendering boundaries. The frontend must continue to escape or safely render stream content.
8. CORS is never treated as endpoint authentication. The rebuild route is token- and lock-gated on release-configured deployments and open on pointer-less ones; the latter must be protected at the edge.
9. Health, CORS, R2, rate-limit, and end-to-end stream checks are separate signals; no single check establishes full readiness.

When implementation behavior changes, update this document in the same change and verify it against the Worker route, configuration manifest, context loader, model runner, tools, and Wrangler file.
