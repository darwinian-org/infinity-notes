# Remote MCP Server (Book Catalog Search + Book Chat): Target Architecture

**Date**: 2026-08-26
**Author**: ZCode + Pureicis
**Status**: Draft
**References**: [analyses/05_chat-with-book-architecture.md, knowledges/01_platform_architecture.md, knowledges/02_chat_runtime_configuration.md, packages/worker/src/index.ts, packages/worker/src/chat/, packages/worker/wrangler.toml, packages/note-processor/src/search.ts, https://modelcontextprotocol.io/specification/2026-07-28, https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/, https://github.com/modelcontextprotocol/typescript-sdk/releases]

---

## Executive decision and target outcome

Deploy a **new, dedicated, stateless Cloudflare Worker** — `infinity-notes-mcp`
(new package `packages/mcp-server`) — that exposes the published book catalog to
any MCP-capable client (Claude, Cursor, VS Code, ZCode, MCP Inspector) as
**exactly two tools** over the remote Streamable HTTP transport:

1. **`search_books`** — keyword search over the live published catalog, returning
   the top 10 best-matching books, ranked. This is the "find the right book"
   tool and is documented to clients as the tool to call first.
2. **`chat_with_book`** — ask a question about one specific book, served by the
   existing chat runtime (reached through a Workers **service binding** to the
   existing `infinity-notes-api` worker, not by duplicating its logic).

The four decisions that shape everything below, in one line each:

| # | Decision | Choice |
|---|----------|--------|
| D1 | Where the MCP server lives | Dedicated worker `infinity-notes-mcp` using `createMcpHandler` (stateless, dual-era); not mounted into the API worker, not `McpAgent` (deprecated) |
| D2 | How the chat tool reuses the existing chat feature | Service binding to the existing, already-tested `POST /api/books/:bookId/chat` endpoint; SSE stream aggregated to a final answer inside the MCP worker |
| D3 | How the keyword search index is built | Runtime fetch of the existing `GET /api/books` catalog through the same binding, per-isolate cache, in-memory MiniSearch index — no second stored copy of the catalog |
| D4 | How the endpoint is protected | Static bearer token gate now; full OAuth 2.1 (workers-oauth-provider) deferred with an explicit trigger |

**How to use this document.** This is the architecture authority for the MCP
server build: contracts, decisions, and verification. Live operational truth
(the deployed catalog, the active release pointer, chat configuration) stays in
its operational systems — R2 and the deployed workers — and is not frozen here.
Repository facts were verified at commit `2f45d71`.

---

## 1. Terminology: what "MCP version 2" means (investigation summary)

The MCP specification uses **date-based revisions, not semver** — there is no
official "MCP 2.0" version string. What a practitioner means by "MCP v2" in
August 2026 is unambiguous though, and this architecture targets it:

- **Protocol era**: the **`2026-07-28` specification revision** — the largest
  rewrite since launch, branded "the next generation of MCP" by both Anthropic
  and Cloudflare. Its defining change: a **stateless core**. The `initialize`
  handshake, sessions, and `Mcp-Session-Id` are gone from the core path;
  protocol version and capabilities travel **per request** in `_meta`
  (mirrored in the `Mcp-Protocol-Version` header). Servers are now natural
  fits for plain request/response Workers.
- **SDK line**: the **TypeScript SDK v2** scoped packages
  (`@modelcontextprotocol/server`, `-client`, `-core`, …), first released as
  `2.0.0` on **2026-07-27** (currently the npm `latest` for that package). The
  older single package `@modelcontextprotocol/sdk` remains maintained at
  `1.30.0` and speaks the legacy session-oriented protocol.

### 1.1 Revision map (what each era introduced)

| Revision | One-line significance |
|----------|----------------------|
| `2024-11-05` | Launch: JSON-RPC 2.0; stdio + HTTP+SSE; tools/resources/prompts |
| `2025-03-26` | OAuth 2.1 framework; **Streamable HTTP replaces HTTP+SSE**; tool annotations; JSON-RPC batching |
| `2025-06-18` | **Structured tool output** (`outputSchema` / `structuredContent`); resource links in tool results; elicitation; servers are OAuth resource servers; batching removed |
| `2025-11-25` | OIDC discovery; icons; tools-in-sampling; OAuth Client ID Metadata Documents (CIMD); experimental Tasks (async long-running ops); Dynamic Client Registration (DCR) put on a deprecation path (removal after summer 2027) |
| `2026-07-28` | **"MCP v2"**: stateless core (no sessions/initialize), per-request version negotiation in `_meta`, mandatory `server/discover`, Multi-Round-Trip Requests replace stream-based elicitation, `Mcp-Method`/`Mcp-Name` routing headers, caching hints, extensions framework (Tasks, MCP Apps), feature deprecation lifecycle |

### 1.2 Cloudflare hosting landscape (investigated, with deprecation flags)

| Option | Status (Aug 2026) | Verdict for this project |
|--------|-------------------|--------------------------|
| Plain Worker + `createMcpHandler` from `agents/mcp/server` + `McpServer` from `@modelcontextprotocol/server` v2 | **Current recommendation** in Cloudflare docs | **Selected (D1)** |
| `McpAgent` (Durable-Object-backed, `this.serve("/mcp")` — the March 2025 pattern) | **Deprecated and feature-frozen** | Rejected |
| `workers-mcp` (Worker entrypoint methods + local CLI stdio proxy) | Superseded; README redirects to the remote-server guide | Rejected |
| `mcp.cloudflare.com` free static hosting | Now only hosts Cloudflare's own managed servers; not user hosting | Not applicable |
| Cloudflare Access / MCP Server Portals | Enterprise governance of third-party MCP egress | Not applicable |

The selected handler is **dual-era by default**: it serves modern
(`2026-07-28`) clients via per-request `_meta` and legacy clients statelessly
(`legacy: "stateless"` — no session id, `GET`/`DELETE` answered `405`), so both
current and older clients work against one endpoint with zero session storage.
Its documented options (verified against the live docs page):
`route` (default `"/mcp"`), `legacy: "stateless" | "reject"` (default
`"stateless"`), `responseMode: "auto" | "json"` (default `"auto"`),
`corsOptions`, `allowedOriginHostnames`, `keepAliveMs` (15s), `maxSubscriptions`
(1,024). The server **factory is invoked once per request** — cross-request
state must live in DO/KV/R2/D1, which this design deliberately avoids needing.

### 1.3 Freshness risk and mitigation

`@modelcontextprotocol/server` `2.0.0` shipped on 2026-07-27 — one month old.
Mitigation: the MCP worker's dependency on the SDK is a **thin adapter surface**
(`McpServer` + `registerTool` + `createMcpHandler` only), versions are
**exactly pinned**, and JSON-RPC-level contract tests (§9) would catch breaking
SDK behavior before deploy.

---

## 2. Situation, complication, scope

**Situation.** The platform has 117 published books served by the
`infinity-notes-api` worker (R2-backed catalog via `GET /api/books`) and a
working per-book agentic chat feature (`POST /api/books/:bookId/chat`, SSE
streaming, grounded in per-book note indexes). None of this is reachable from
MCP clients.

**Complication.** Three forces make "just wrap it" non-trivial:

1. The MCP protocol just underwent its stateless rewrite (§1) — architecture
   built on 2025-era guidance (`McpAgent`, sessions, `initialize`) would be
   building on a deprecated foundation.
2. The existing chat endpoint is **SSE-streaming** (`toUIMessageStreamResponse`,
   AI SDK v7 UI-message stream) while an MCP tool call must return one final
   result. The chat runtime is also the most sensitive code in the system,
   behind `pnpm verify` gates — the design should not destabilize it.
3. The chat endpoint is **unauthenticated by design** (CORS + per-IP rate
   limit of 10/min only). Exposing it through a public, unauthenticated remote
   MCP server would create an open LLM-spend surface.

**Question.** How do we expose catalog search + book chat as a remote MCP
server on Cloudflare Workers — current-protocol, cheap to operate, honest
about auth — without duplicating catalog or chat logic and without touching
the runtime the site depends on?

**Scope.** Two tools; remote Streamable HTTP on `workers.dev`; bearer-token
gate; the published-notes catalog (the same data `ohmybeliefs.com` shows).

**Non-goals (v1).**

- No third tool, no `resources`/`prompts` MCP surfaces (tools only).
- No exposure of BookOps control-plane data (`.infinity-notes/bookops/` is
  private operational state with machine-local paths; deliberately excluded).
- No OAuth 2.1 provider, no custom domain, no Cloudflare Access (D4 records
  the escalation trigger).
- No cross-book note full-text search (per `05`'s open-question scoping);
  `search_books` searches **catalog metadata**, not note contents.
- No adoption of the experimental Tasks extension (§11 records the trigger).
- No changes to the existing worker's runtime behavior are required for
  phases 1–2 (header forwarding is done by the MCP worker, §6.2).

---

## 3. Repository baseline (what exists — evidence)

Verified at `2f45d71`; file:line references are the implementation anchors.

| Capability | Where | Facts that constrain this design |
|---|---|---|
| Hono API worker | `packages/worker/src/index.ts:170` | Single deployed worker `infinity-notes-api`; no routes/custom domain (workers.dev) |
| Catalog endpoint | `packages/worker/src/index.ts:195-197` | `GET /api/books` → `mergedCatalog()` → `{books: BookMeta[]}` sorted by title; public, unauthenticated |
| Catalog merge semantics | `packages/worker/src/releases.ts:147-162` | Merges release layers, dedupes by `book.id`, throws if active release catalog missing — release-aware truth lives here, **not** in any static file |
| Book metadata shape | `packages/note-processor/src/types.ts:19-26` | `BookMeta = {id, title, authors[], description, noteCount, coverImage?}` — `id` is the slug; there are no tags/keywords fields |
| Chat endpoint | `packages/worker/src/chat/route.ts:31-65` | Caps: ≤40 messages, ≤8,000 text chars (`route.ts:13-14`); `503` if chat unconfigured; `429` rate-limited **per `cf-connecting-ip`** (`route.ts:47-48`, key falls back to `chat:unknown`); `404` unknown book |
| Chat runtime | `packages/worker/src/chat/run.ts:24-45` | `streamText`, system prompt with full previews, `search_notes`/`read_note` tools, step cap 6, `maxOutputTokens` 1500, abort propagation; provider = Anthropic-compatible API (z.ai, `glm-4.7`) |
| Chat response format | `packages/worker/src/chat/run.ts:42-44` | **SSE UI-message stream**; header `x-vercel-ai-ui-message-stream: v1` asserted in `route.test.ts:81` — the versioned seam the aggregator guards on |
| Citations | `packages/worker/src/chat/system-prompt.ts:9-27` | Model cites sources inline as `[[path]]` wiki-links — extractable from the final text |
| Book context cache | `packages/worker/src/chat/context.ts:20,38-61` | Module-level `Map` isolate cache — the precedent for the MCP catalog cache |
| Search precedent | `packages/note-processor/src/search.ts:16-51` | MiniSearch (`^7.2.0`), fields with boost, `fuzzy: 0.2`, `prefix: true`, stored fields — the idiom the catalog index mirrors |
| Bindings/config governance | `packages/worker/wrangler.toml:1-29`, `src/config.ts:21-99,168-203` | `PLATFORM_CONFIG` + `checkWranglerToml` drift test — the pattern a second worker must replicate |
| Tests/deploy | `packages/worker/src/test/fakes.ts`, `README.md:288-294` | vitest with hand-rolled fakes via `app.request()` (no miniflare); manual `wrangler deploy` after `pnpm verify` | 

---

## 4. Target architecture views

### 4.1 System context and trust boundaries

Question this view answers: *who talks to what, across which trust boundaries,
and where is the only new component?*

```
  MCP clients
  (Claude desktop/code, Cursor, VS Code, ZCode, MCP Inspector)
      │
      │ E1: public HTTPS · Streamable HTTP POST /mcp
      │     Authorization: Bearer <MCP_BEARER_TOKEN>
      ▼
┌───────────────────────── workers.dev ─────────────────────────────┐
│  infinity-notes-mcp            [NEW — packages/mcp-server]        │
│  ┌────────────┐   ┌──────────────────────────┐   ┌─────────────┐  │
│  │ bearer gate│ → │ createMcpHandler         │   │ catalog     │  │
│  │ + per-IP   │   │ (stateless, dual-era)    │↔─ │ cache +     │  │
│  │ rate limit │   │ tool 1: search_books     │   │ MiniSearch  │  │
│  └────────────┘   │ tool 2: chat_with_book   │   └─────────────┘  │
│                   └────────────┬─────────────┘                    │
└────────────────────────────────┼──────────────────────────────────┘
                     E2: service binding SERVICE_API
                     (Cloudflare-internal; no public egress;
                      forwards cf-connecting-ip of E1 caller)
┌────────────────────────────────▼──────────────────────────────────┐
│  infinity-notes-api            [EXISTING — packages/worker]       │
│  GET  /api/books          → mergedCatalog() ──E3──► R2 carto-captures
│  POST /api/books/:id/chat → runBookChat()  ────E4──► z.ai glm-4.7 │
│  (per-IP rate limit 10/min; SSE UI-message stream response)       │
└───────────────────────────────────────────────────────────────────┘
```

| Edge | Boundary | What crosses it | Trust mechanism |
|------|----------|-----------------|-----------------|
| E1 | Internet → MCP worker | JSON-RPC tool calls | Bearer token (D4) + `MCP_RATE_LIMITER` per client IP |
| E2 | MCP worker → API worker (internal) | Two HTTP calls (§6.2); end-client IP forwarded in `cf-connecting-ip` | Service binding — callable only by this account's MCP worker; edge strips/sets `cf-connecting-ip` on all public ingress, so the header cannot be spoofed from outside |
| E3 | API worker → R2 | Catalog + book artifacts read | R2 binding (unchanged, existing) |
| E4 | API worker → z.ai | LLM calls | `CHAT_API_KEY` secret stays **only** in the API worker |

Invariant: **the MCP worker holds no durable state and no LLM credentials.**
Everything durable (catalog, releases, notes, chat config) remains owned by
the existing system; the MCP worker is a stateless, restart-safe adapter.

### 4.2 Tool call flows

Question this view answers: *what happens on one call of each tool?*

```
search_books("justice")
  1  client ── POST /mcp (JSON-RPC tools/call, Bearer) ──► mcp worker
  2  bearer gate + MCP_RATE_LIMITER pass
  3  catalog cache fresh (<60s)? ── no ──► GET /api/books (via SERVICE_API)
  3a                                     store {books, fetchedAt} (isolate)
  4  build/reuse MiniSearch index from cached books
  5  search → rank → cut to limit (≤10) → tie-break by title
  6  ◄── structuredContent {query,total,stale,results[]} + text summary

chat_with_book({bookId:"on-liberty", question:"..."})
  1  client ── POST /mcp (JSON-RPC tools/call, Bearer) ──► mcp worker
  2  bearer gate + MCP_RATE_LIMITER pass; pre-validate caps (§6.3)
  3  build UIMessage[] from history + question
  4  POST /api/books/on-liberty/chat via SERVICE_API
     · header cf-connecting-ip = E1 caller's IP (preserves per-IP 10/min)
     · signal = client request's abort signal
  5  API worker: its own rate limit → load context → runBookChat → SSE
  6  mcp worker aggregates SSE (guard: x-vercel-ai-ui-message-stream == v1)
     · accumulate text deltas; an `error` part fails the call
  7  extract citations /\[\[([^\]]+)\]\]/g from final answer
  8  ◄── structuredContent {bookId, answer, citations[]}
```

### 4.3 Authority model — who owns each authoritative fact

| Authoritative fact | Owner | Consumers (read-only) |
|---|---|---|
| Published catalog: ids, titles, authors, descriptions, note counts | R2 release-layer catalogs, merged by `infinity-notes-api` (`mergedCatalog`) | Site frontend; MCP `search_books` (via E2, never a stored copy) |
| Book chat behavior: prompts, retrieval tools, step/token caps, provider | `packages/worker/src/chat/*` (unchanged) | MCP `chat_with_book` (indirect, via E2) |
| Abuse limits on chat | API worker's `CHAT_RATE_LIMITER` (10/min per client IP, identity preserved across E2) | MCP worker honors mapped `429`s |
| MCP tool contracts (names, schemas, annotations, errors) | `packages/mcp-server` (this doc §6 is the spec of record) | All MCP clients |
| Access control to the MCP surface | `MCP_BEARER_TOKEN` secret on `infinity-notes-mcp` | Operator sets; clients present |
| Catalog search ranking (field weights, fuzzy, limit) | `packages/mcp-server` index spec (§6.4) | `search_books` |
| BookOps fleet state | `.infinity-notes/bookops/` (private) | **Nobody via MCP — out of scope** |

---

## 5. Decision ledger

Real alternatives, weighed. Decisions D1–D4 are **decided**; anything not here
is delegated to implementation (§10 records genuinely open items).

### D1 — Placement: dedicated stateless worker on `createMcpHandler`

**Situation.** The MCP surface must live somewhere on Cloudflare; §1.2 rules
out `McpAgent` (deprecated), `workers-mcp` (superseded), and managed hosting.
That leaves: a **new dedicated worker** vs **mounting the handler inside
`infinity-notes-api`**.

**Options.**

| Option | Pros | Cons |
|---|---|---|
| **A. Dedicated worker `infinity-notes-mcp`** (selected) | Blast-radius isolation (a bad MCP deploy cannot break the site API; `wrangler rollback` is scoped); independent deploy cadence for fast-moving protocol deps; MCP deps (`agents`, `@modelcontextprotocol/server` v2) stay out of the stable API worker; matches the "deploy an MCP server" intent | Second wrangler config + drift test to govern; one more artifact to deploy |
| B. Mount `createMcpHandler` under `/mcp` in `infinity-notes-api` | Single deploy artifact; precedent (`05` chose "extend the existing worker") for *endpoints* | Couples month-old SDK v2 + protocol-era churn into the worker the production site depends on; every MCP change redeploys the site API; a token-gate bug at the edge of the same worker threatens site traffic |

**Decision.** A. The `05` precedent favors extending for *thin HTTP endpoints*;
MCP is a protocol surface with its own dependency era and failure modes, which
flips the trade toward isolation. The config-governance con is neutralized by
replicating the existing drift-test pattern (§6.6).

### D2 — Chat reuse seam: service binding to the existing endpoint

**Situation.** Tool 2 must reuse the chat feature. The runtime streams SSE;
an MCP tool returns one result. The chat runtime is the most heavily gated
code in the repo.

**Options.**

| Option | Pros | Cons |
|---|---|---|
| **A. Service binding → existing `POST /api/books/:id/chat`, aggregate SSE** (selected) | Zero changes to the chat runtime; reuse of its deployed, tested behavior including release-layer resolution and per-IP rate limiting; chat config (`CHAT_API_KEY`, model) lives in exactly one place; MCP worker stays thin (no R2 binding, no AI SDK dep) | Coupling to the UI-message-stream format (mitigated: versioned header guard, §6.5); SSE parsing ~40 lines to own |
| B. Extract `src/chat/*` into a shared `chat-core` package with a non-streaming (`generateText`) path, imported by both workers | Native non-streaming result; single source of truth at the code level | Refactor of the most sensitive runtime; duplicates secrets/bindings wiring (R2, key, model, limiter) across two workers; two places to keep chat-configured |
| C. MCP worker calls the public workers.dev URL of the chat endpoint | Same as A but over public egress | Public round-trip; no binding auth boundary; strictly worse than A |

**Decision.** A. The stream-format coupling is the only real cost and it is
already versioned and test-asserted on the producer side
(`route.test.ts:81`). **Escalation to B** (recorded in §10) if the aggregation
guard trips on a format change or a second consumer needs non-streaming JSON
chat — B then becomes a refactor with tests, not an incident.

### D3 — Catalog keyword index: runtime fetch + in-memory MiniSearch

**Situation.** Tool 1 needs top-10 ranked keyword search over ~117 books.
Candidates: static index bundled at deploy time; runtime fetch + in-memory
index; KV; D1 (SQLite FTS5); Vectorize/semantic.

**Options.**

| Option | Pros | Cons |
|---|---|---|
| **A. Runtime `GET /api/books` (via binding) + per-isolate cache + MiniSearch** (selected) | Single source of truth — catalog changes (releases, new books) are visible within the cache TTL with **zero pipeline**; no second stored copy to drift (this repo's drift posture is explicit); reuses the release-aware merge already in production; MiniSearch idiom already proven in `note-processor` | One subrequest + one R2 read per isolate per TTL window (cold-start latency ~tens of ms, acceptable for tool calls); ranking computed per isolate |
| B. Deploy-time static index (generated JSON imported by the worker) | Zero cold-start I/O; index versioned with code | **Second copy of the catalog** that silently ages between deploys; needs a rebuild step wired into release flow or it lies; the exact drift class this repo tests against |
| C. Workers KV | Cheap store | No query language; scan-inverted-index hacks; eventual consistency; pointless at 117 records |
| D. D1 + FTS5 | Real BM25; growth path | Whole database binding for 117 static records; FTS5 case-sensitivity and remote-export quirks; overkill |
| E. Vectorize / semantic | Semantic recall | Needs an embedding pipeline for marginal benefit on ~117 short metadata records; `05` already rejected vectors for corpora of this scale in favor of keyword retrieval |

**Decision.** A, with the D1 FTS5 path explicitly reserved as the growth
trigger (§10) if the catalog grows into the thousands or ranking needs change.
Enrichment text (clusters/essence/synthesis, which live in frontend curation
data, not in the catalog API) is deliberately **not** merged in v1 — noted as
a quality enhancement with its own drift guard in §10.

### D4 — AuthN: bearer token gate now, OAuth 2.1 deferred

**Situation.** The chat tool proxies real LLM spend; the catalog is public
data. Remote MCP servers are reachable by anyone who learns the URL.

**Options.**

| Option | Pros | Cons |
|---|---|---|
| **A. Static bearer token (`MCP_BEARER_TOKEN` secret) checked before the handler** (selected) | ~15 lines; understood by every capable client via per-server `headers` config (Claude Code, Cursor, VS Code, ZCode, Inspector); rotatable via `wrangler secret put`; zero new bindings | No browser-based OAuth flow — **claude.ai web "custom connectors" cannot use it** (they require OAuth 2.1); tokens in client config |
| B. Full OAuth 2.1 via `cloudflare/workers-oauth-provider` (PKCE, RFC 9728 metadata, CIMD) | Works with claude.ai connectors; spec-complete for public servers | Needs `OAUTH_KV`, authorize UI, client registration policy, token rotation — a mini-product; premature for a first deployment with a known small user set |
| C. No auth (rate limits only) | Simplest | Open LLM-spend surface through `chat_with_book`; rejected outright |
| D. Cloudflare Access in front | Strong edge auth | Breaks non-browser OAuth/MCP client flows this server targets |

**Decision.** A now; B is a recorded escalation (§10) with a precise trigger:
"an MCP client that cannot send headers needs access" (in practice: claude.ai
web connectors). The gate is a constant-time compare on
`Authorization: Bearer …`, answering `401` + `WWW-Authenticate: Bearer
realm="infinity-notes-mcp"` so OAuth-capable clients see a spec-shaped
challenge if they ever hit it unauthenticated.

---

## 6. Implementation contract

### 6.1 Tool contracts (spec of record)

Both tools: `readOnlyHint: true` (no server-state mutation), results returned
as **both** human-readable `content` and machine-readable `structuredContent`
per the `2025-06-18+` structured-output convention. Deterministic ordering is
part of the contract (stable ranking + title tie-break).

**Tool 1 — `search_books`**

```
description: Search the published Infinity Notes book catalog by keyword.
  Returns the top 10 best-matching books, ranked by relevance. Call this
  first to find the right book id, then use chat_with_book to query it.
inputSchema:
  query  string, min 1 char            — free keywords (title/author/description)
  limit  integer, 1..10, default 10    — max results returned
structuredContent:
  query   string                       — echoed query
  total   integer                      — matches found before cutting to limit
  stale   boolean                      — true if served from degraded cache (§6.4)
  results array (≤ limit), rank-ordered:
    { rank:        integer (1-based)
      id:          string              — the bookId for chat_with_book
      title:       string
      authors:     string[]
      description: string
      noteCount:   integer
      score:       number              — MiniSearch relevance score
    }
content: text block "rank. id — Title (Authors)" one per line
annotations: { readOnlyHint: true }
```

**Tool 2 — `chat_with_book`**

```
description: Ask a question about one specific book. The answer is grounded
  in the book's notes and cites sources inline as [[path]] wiki-links.
  Find the book id with search_books first.
inputSchema:
  bookId   string, min 1               — catalog id (from search_books)
  question string, min 1               — the question to ask
  history  array (≤ 8) of {role: "user"|"assistant", content: string}, optional
                                          — prior turns for follow-up questions
structuredContent:
  bookId    string
  answer    string                     — final aggregated answer text
  citations string[]                   — unique [[path]] values, order of appearance
content: text block = answer
annotations: { readOnlyHint: true }    — note: not free (LLM call), not idempotent;
                                          cost is bounded by the existing runtime
                                          caps (step cap 6, 1500 max output tokens)
```

**Pre-validation (tool-side, before the binding call).** The chat endpoint's
caps (`route.ts:13-14`) surface as actionable tool errors rather than opaque
`400`s: total text (history + question) ≤ 8,000 chars; message count
(2×history + 1) ≤ 40. History converts to AI SDK `UIMessage`s
(`{id: randomUUID, role, parts: [{type: "text", text}]}`).

### 6.2 Service binding contract (E2)

| Call | Request | Response consumed | Errors mapped (§6.3) |
|---|---|---|---|
| Catalog | `GET /api/books` via `env.SERVICE_API` | `{books: BookMeta[]}` (status 200) | 5xx → stale-cache path |
| Chat | `POST /api/books/{bookId}/chat`, body `{messages: UIMessage[]}` | SSE stream, header `x-vercel-ai-ui-message-stream` (must be `v1`) | 400/404/429/503 mapped per taxonomy |

Mandatory headers on the chat call: `cf-connecting-ip: <E1 caller IP>` —
service-binding requests otherwise carry **no** `cf-connecting-ip`, which
would collapse all MCP chat traffic into the API's single `chat:unknown`
bucket (10 req/min shared; `route.ts:47-48`). Forwarding preserves per-client
limits and is spoof-safe: the edge sets `cf-connecting-ip` on public ingress,
and only this account's MCP worker can originate binding traffic. Also
forward `signal` (client abort propagates through to `runBookChat`'s existing
abort handling).

### 6.3 Error taxonomy (what each failure looks like to the MCP client)

| # | Condition | Source | Tool/HTTP result |
|---|---|---|---|
| 1 | Missing/wrong bearer | MCP gate | HTTP `401` + `WWW-Authenticate: Bearer realm="infinity-notes-mcp"`; handler never invoked |
| 2 | MCP rate limit exceeded | `MCP_RATE_LIMITER` | HTTP `429` `{error:{message:"rate limit exceeded"}}` |
| 3 | Catalog fetch network/5xx | binding | Stale cache if ≤ 24h old → results with `stale: true`; otherwise tool error "catalog temporarily unavailable — retry" |
| 4 | Catalog invalid (`mergedCatalog` throws) | API worker `500` | Tool error "catalog unavailable" (operator signal, not client-retryable) |
| 5 | Chat unconfigured (missing secret) | API `503` | Tool error "book chat is not configured on the server" (operator: `CHAT_API_KEY`) |
| 6 | Chat rate limit | API `429` | Tool error "chat rate limit reached — slow down" (per end-client IP) |
| 7 | Unknown `bookId` | API `404` | Tool error "unknown book — call search_books to find valid ids" |
| 8 | Caps exceeded | tool pre-validation | Tool error naming the cap and the offending field |
| 9 | Stream format drift | aggregation guard | Tool error "chat stream format v{n} unsupported — server-side guard tripped" (fix-forward; §10 escalation D2-B) |
| 10 | Provider failure mid-stream | `error` SSE part | Tool error (generic, no provider internals leaked — mirrors `run.ts` `onError` posture) |
| 11 | Client disconnect | abort signal | Call aborted through the binding; no tool result is produced |

### 6.4 Catalog cache and index spec

- **Cache**: module-level `{books, fetchedAt}` per isolate; TTL default **60s**
  (`MCP_CATALOG_CACHE_TTL_SECONDS`, tunable var); single-flight within a
  request; serve-stale up to **24h** only on fetch failure, flagged
  `stale: true` in `structuredContent`. Restart/isolate-recycle simply
  refetches — statelessness invariant holds.
- **Index**: MiniSearch `^7.2.0` (same version family as
  `packages/note-processor`), built lazily from the cached books, mirroring
  the proven idiom (`note-processor/src/search.ts:16-51`):
  fields `title` (boost **2**), `authors` (space-joined, boost 2),
  `description` (boost 1); `prefix: true`, `fuzzy: 0.2`; store
  `{id, title, authors, description, noteCount}`.
- **Ranking**: MiniSearch relevance order; deterministic tie-break
  `title.localeCompare`; cut to `limit` (≤10); `total` = match count pre-cut.

### 6.5 SSE aggregation spec

Consume the bound response body as an SSE stream: assert response header
`x-vercel-ai-ui-message-stream === "v1"` **before parsing** (guard for row 9
of §6.3); accumulate text from text-delta parts; an `error` part fails the
whole call (no partial answers); ignore lifecycle/metadata parts. The exact
part vocabulary is the installed AI SDK v7 UIMessage-stream vocabulary — pin
against the `ai` version in `packages/worker` and cover with fixture tests
(§9) so an SDK-major change fails tests, not production.

### 6.6 Bindings, vars, secrets, config governance

`packages/mcp-server/wrangler.toml` (target shape):

```toml
name = "infinity-notes-mcp"
main = "src/index.ts"
compatibility_date = "2026-06-01"          # match API worker
compatibility_flags = ["nodejs_compat"]

[[services]]
binding = "SERVICE_API"
service = "infinity-notes-api"

[vars]
MCP_CATALOG_CACHE_TTL_SECONDS = "60"

[[ratelimits]]
name = "MCP_RATE_LIMITER"
namespace_id = "1002"
[ratelimits.simple]
limit = 30                                 # cheap search tool; chat is capped at
period = 60                                # 10/min per IP by the API worker anyway
```

```ts
export interface Env {
  SERVICE_API: Fetcher
  MCP_BEARER_TOKEN?: string        // secret; unset ⇒ worker serves 503-style
                                   // "mcp is not configured" (mirrors chat's
                                   // missing-config posture)
  MCP_RATE_LIMITER?: RateLimit
  MCP_CATALOG_CACHE_TTL_SECONDS?: string
}
```

Secrets via `wrangler secret put MCP_BEARER_TOKEN`; `.dev.vars.example`
mirrors the repo pattern. **Config governance**: add
`packages/mcp-server/src/config.ts` + a wrangler drift test replicating the
`checkWranglerToml` pattern (`packages/worker/src/config.ts:168-203`) so the
second worker cannot drift either. Exact-pin `@modelcontextprotocol/server`
and `agents` (resolve latest supporting `legacy: "stateless"` at
implementation; do not float).

Handler wiring (shape of record, per the verified Cloudflare example):

```ts
import {McpServer} from '@modelcontextprotocol/server'
import {createMcpHandler} from 'agents/mcp/server'

const handler = createMcpHandler(createServer, {route: '/mcp', responseMode: 'json'})

export default {
  fetch(request, env, ctx) {
    // bearer gate + rate limit first (rows 1-2 of §6.3)
    // non-/mcp paths: GET / health JSON; everything else 404 JSON
    return handler(request, env, ctx)
  },
} satisfies ExportedHandler<Env>
```

`responseMode: 'json'` because both tools are pure request/response — no
streamed tool results in v1, deterministic behavior across eras.

### 6.7 Repository placement and phased rollout

New package `packages/mcp-server` (workspace, mirrors worker conventions:
`tsc --noEmit` build, `vitest run` tests, `wrangler dev`); wired into root
`pnpm verify`. No existing package changes in phases 1–2. Ownership: the MCP
server is implemented and owned as one package; every file it needs to know
about is listed in §3 and §6.

| Phase | Delivers | Acceptance gate |
|---|---|---|
| **1 — search surface** | Package scaffold; bearer gate; rate limit; `createMcpHandler` wiring; catalog fetch/cache/index; `search_books`; unit + contract tests; verify wiring | MCP Inspector (local `wrangler dev`) lists **exactly one tool**; ranked ≤10 results for sample queries; `401` without token; `pnpm verify` green |
| **2 — chat surface** | `chat_with_book`: UIMessage conversion, pre-validation, binding call with IP forwarding, SSE aggregation + format guard, citation extraction, full error mapping; tests incl. stream fixtures | Inspector lists exactly **two tools**; real question on a real book returns grounded answer with `[[citations]]`; unknown id → guided error; `429` mapping tested; `pnpm verify` green |
| **3 — deferred items** | §10 open decisions (OAuth, enrichment index, custom domain, Tasks) — each separately decided before build | n/a |

Deploy follows the existing manual runbook shape: `pnpm verify` →
`cd packages/mcp-server && wrangler secret put MCP_BEARER_TOKEN` →
`wrangler deploy`. Rollback = `wrangler rollback` on `infinity-notes-mcp`
only — the API worker is untouched (the D1 rationale, made concrete).

---

## 7. Failure, recovery, retry, rollback matrix

| Failure | Detection | Behavior | Recovery |
|---|---|---|---|
| Bearer token leaked/rotated | operator | `wrangler secret put MCP_BEARER_TOKEN`; clients update config | No state to clear (stateless) |
| Catalog fetch fails (transient) | non-200/exception on binding call | Serve stale ≤24h (`stale: true`); else retryable tool error | Next TTL window refetches |
| Catalog fetch fails (persistent, R2/release issue) | repeated failures | Tool error "catalog unavailable" — same underlying incident would also degrade the site | Fix is in the existing system, not the MCP worker |
| Chat provider down / streaming error | `error` SSE part | Whole call fails with generic tool error | Client retry; API-worker health governs |
| Stream format drift (AI SDK major bump) | §6.5 guard + fixture tests | Explicit drift error; **escalation to D2-B** recorded | Fix-forward in one package |
| Rate-limit storm via MCP | `MCP_RATE_LIMITER` / API `429` | `429`s at both layers; per-client identity preserved | Backoff; limits are vars/config |
| Bad deploy of MCP worker | deploy verification (§9) | `wrangler rollback infinity-notes-mcp` | Site and API unaffected |
| Worker restart / isolate recycle | n/a (stateless) | Catalog cache cold; refetch on next call | Nothing to restore |
| Ambiguous catalog identity (duplicate ids across layers) | impossible by construction — `mergedCatalog` dedupes by `book.id` | n/a | n/a |

---

## 8. Security and capability boundaries

- **What the MCP surface can reach**: the public catalog (same data as the
  website) and the existing chat behavior, both through one internal binding.
  It cannot read arbitrary notes, release internals, or BookOps state (those
  routes require the release token, are path-bound, or are not exposed at all
  — and are never called by the MCP worker).
- **What it cannot do**: mutate anything (no write routes called; tools carry
  `readOnlyHint`); hold credentials for the LLM provider (key stays in the
  API worker); persist any user data (no KV/D1/DO/R2 bindings at all).
- **Cost bounds**: chat spend is bounded by the existing runtime caps
  (≤6 steps, ≤1,500 output tokens per call) and the API worker's 10
  chat/min/client-IP limit, plus the MCP layer's 30 calls/min/IP. The bearer
  gate keeps the surface non-public.
- **Client compatibility (why bearer, per D4)**: header-token auth works with
  Claude Code (`claude mcp add --transport http`), Cursor, VS Code, ZCode
  (`type: "http"` + `headers`), and MCP Inspector. claude.ai **web** custom
  connectors require OAuth 2.1 and are the recorded D4 escalation trigger.
  Example client config (shape): `{"mcpServers":{"infinity-notes":{"type":"http","url":"https://infinity-notes-mcp.<account>.workers.dev/mcp","headers":{"Authorization":"Bearer <token>"}}}}`.

---

## 9. Verification strategy and success criteria

Tests follow the repo's established style — vitest with hand-rolled fakes, no
miniflare; the service binding is faked with a `Fetcher`-shaped object
returning fixture responses (extending `src/test/fakes.ts` patterns).

**Unit**

- Bearer gate: valid/invalid/missing token; constant-time path.
- Catalog cache: TTL expiry, single-flight, stale-on-error ≤24h + `stale`
  flag, refusal beyond 24h.
- Index/ranking: title hit outranks description hit; author match; fuzzy
  (`"nietze"` → Nietzsche); prefix; `limit` clamp; deterministic tie-break;
  `total` correctness.
- Chat pre-validation: caps with actionable messages; UIMessage conversion
  shape.
- SSE aggregation: happy path, `error` part, unknown version header (guard),
  ignore-non-text parts. Fixtures generated from the same `ai` version the
  worker pins.

**Contract (JSON-RPC against the handler via `fetch`)**

- Modern-era request (per-request `_meta` version) and legacy-era
  (`initialize`-first) both served; `tools/list` returns **exactly** the two
  tools with annotations and `outputSchema`; `tools/call` for both tools
  against a faked binding; every row of §6.3 exercised.

**Integration / manual**

- `wrangler dev` + MCP Inspector: connect Streamable HTTP, both tools, real
  catalog (dev service binding resolves to the deployed `infinity-notes-api`;
  confirm the current wrangler remote-binding behavior for local dev during
  implementation).
- Production smoke post-deploy: `401` without header; `search_books("justice")`
  returns *A Theory of Justice*-class relevance in top 10; a real
  `chat_with_book` question returns a grounded answer with citations.

**Objective success criteria**

- [ ] Inspector lists exactly two tools; nothing else exposed.
- [ ] `search_books` returns ranked ≤10 with `structuredContent` for
      representative queries (title, author, description, fuzzy).
- [ ] `chat_with_book` round-trips to a real book with `[[citations]]`
      extracted into `citations[]`.
- [ ] All §6.3 rows have a test or smoke demonstration.
- [ ] Unauthorized `POST /mcp` → `401` + `WWW-Authenticate`.
- [ ] `pnpm verify` green including new package and drift test.
- [ ] Deploy + rollback rehearsed on `infinity-notes-mcp` without touching
      `infinity-notes-api`.

**Observability** (kept minimal, matching the repo's posture): per-request
structured log `{tool, era, bookId?, status, latencyMs, catalogAgeS}` — never
the bearer token or full user text; `GET /` health JSON
`{status, tools: 2, mcp: "/mcp"}`; `wrangler tail` for live debugging.

---

## 10. Open decisions and the evidence that closes them

| # | Open item | Trigger / closing evidence |
|---|---|---|
| O1 | Full OAuth 2.1 provider (workers-oauth-provider, PKCE, CIMD) replacing the bearer gate | A needed client cannot send headers (claude.ai web custom connectors). Closing evidence: a concrete client-compat requirement. |
| O2 | Chat-core extraction (D2 → option B: shared package + non-streaming path) | §6.5 guard trips on an AI SDK stream-format change, or a second consumer needs JSON chat. Closing evidence: a failing format-guard test or a second consumer request. |
| O3 | Curation-enriched search index (clusters/essence/synthesis from frontend curation data) | Search-quality gaps on thematic queries. Closing evidence: concrete missed-query examples; must solve the drift guard (enrichment is frontend build data, not in the catalog API). |
| O4 | D1/FTS5 or other backend index | Catalog grows beyond ~1,000 books or ranking requirements change. |
| O5 | Experimental MCP Tasks extension for long-running chats | Observed client tool timeouts on 6-step chat calls (none observed in the existing web chat at current caps). |
| O6 | Custom domain for the MCP endpoint | A stable, shareable URL is needed (workers.dev suffices for v1). |
| O7 | Exact `agents` package version | Resolved at Phase 1 scaffold: latest release supporting `createMcpHandler` with `legacy: "stateless"`; then exact-pinned. |

---

## 11. Evidence register

**Repository (verified at `2f45d71`)**

- `packages/worker/src/index.ts:170-197` — Hono app, CORS middleware
  (header-decoration only; non-browser callers unaffected), `/api/books`.
- `packages/worker/src/chat/route.ts:13-14,31-65` — caps, `503/400/429/404`
  semantics, per-IP rate-limit key incl. `chat:unknown` fallback.
- `packages/worker/src/chat/run.ts:24-45`, `system-prompt.ts:9-27`,
  `tools.ts:14-40`, `context.ts:14-18,38-61` — streaming runtime, grounding,
  `[[path]]` citations, isolate cache, previews fallback.
- `packages/worker/src/releases.ts:147-162` — `mergedCatalog` layer merge,
  dedupe by `book.id`, title sort.
- `packages/worker/src/types.ts:1-12`, `wrangler.toml:1-29` — Env/bindings/
  vars/ratelimit; `src/config.ts:21-99,168-203` — config governance pattern.
- `packages/note-processor/src/search.ts:16-51`, `package.json:17` —
  MiniSearch `^7.2.0` idiom.
- `.ai/analyses/05_chat-with-book-architecture.md` — chat decisions this
  design inherits (BM25-over-vectors, abuse posture, cross-book scoping).
- `.ai/rules/00_docs_usage.md` — document form/naming this doc follows.
- Frontend curation/published-catalog (117 ids) — enrichment referenced by O3.

**External (accessed 2026-08-26)**

- MCP spec revisions + changelogs — `2026-07-28` (stateless core),
  `2025-11-25`, `2025-06-18`, `2025-03-26`:
  https://modelcontextprotocol.io/specification/2026-07-28 (+ `/changelog` pages).
- TypeScript SDK v2 — `@modelcontextprotocol/server` `2.0.0` (2026-07-27,
  npm `latest`): https://github.com/modelcontextprotocol/typescript-sdk/releases,
  https://registry.npmjs.org/@modelcontextprotocol/server
- Cloudflare handler API (options, factory-per-request, `McpAgent`
  deprecation, example code quoted in §6.6):
  https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/
- Remote MCP guide: …/guides/remote-mcp-server/ · deprecations:
  https://github.com/cloudflare/workers-mcp · framing:
  https://blog.cloudflare.com/mcp-v2/
- OAuth escalation (O1): https://github.com/cloudflare/workers-oauth-provider
- Tool-output/annotations conventions: spec pages under
  modelcontextprotocol.io (structured output `2025-06-18`; annotations
  `2025-03-26`).

---

## Change log

| Date | Change |
|---|---|
| 2026-08-26 | Initial draft — investigation (MCP `2026-07-28` era, SDK v2, Cloudflare handler API) and target architecture for `infinity-notes-mcp`; decisions D1–D4; open items O1–O7 |
