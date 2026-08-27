# Task 20 Completion: Remote MCP Server (infinity-notes-mcp)

**Status**: Completed
**Completed**: 2026-08-27 (UTC 03:26)
**Plan**: [20_remote-mcp-server_task_plan.md]
**Architecture**: [../analyses/11_remote_mcp_server_target_architecture.md]
**Branch**: `mcp-server` (from `main` @ `2f45d71`)

---

## What shipped

A dedicated, stateless Cloudflare Worker `infinity-notes-mcp` (package
`packages/mcp-server`) exposing exactly two MCP tools over Streamable HTTP,
bearer-token gated, with zero durable state and zero changes to the
`infinity-notes-api` runtime. Wired into the root `pnpm verify` gate.

- **Endpoint**: `https://infinity-notes-mcp.dev-726.workers.dev/mcp`
  (final version `1289b590-380f-4a9a-807f-6ff853e7ece0`, `preview_urls = false`)
- **Tools**: `search_books` (MiniSearch over the live published catalog,
  top-10 ranked, stale-flagged cache ≤24h) and `chat_with_book` (service
  binding → existing chat endpoint, SSE aggregated, `[[citations]]` extracted)
- **Auth**: `Authorization: Bearer <MCP_BEARER_TOKEN>` (secret set via
  wrangler; rotate with `wrangler secret put MCP_BEARER_TOKEN`)
- **Runtime deps** (exact pins): `@modelcontextprotocol/server@2.0.0`,
  `agents@0.21.0`, `minisearch@^7.2.0`, `zod@^4.4.3`

## Task → commit map

| Task | Commit |
|---|---|
| 1. Scaffold + config drift governance | `6a3fa0b` |
| 2. Stateless handler + dual-era contract | `8fc2227` |
| 3. Gates (bearer/rate limit/configured) + health | `4dafb1b` |
| 4. Catalog client (TTL cache, stale-on-error) | `1515f58` |
| 5. MiniSearch index, deterministic ranking | `399690e` |
| 6. `search_books` tool | `a1970aa` |
| 7. Chat protocol conversion + caps | `0d4697f` |
| 8. SSE aggregation + format guard | `1bc6a86` |
| 9. `chat_with_book` tool | `f01f19e` |
| 10. Verify wiring + README runbook | `6a88f46` |
| 11. Deploy (`preview_urls = false`, surfaces list) | `973a48b` |

## Verification evidence

- **Unit/contract**: 49 tests in `packages/mcp-server` (8 files); full
  monorepo `pnpm verify` green on 2026-08-27 (markdown 39, worker 68,
  frontend 153, bookops 128, note-processor 30, mcp-server 49, script suites).
- **Local dev** (`wrangler dev`, `remote = true` service binding to the
  deployed API — plan V9 confirmed working): health OK; unauthenticated →
  401; `tools/list` → exactly `['search_books', 'chat_with_book']`;
  `search_books("monetary policy")` → 4 hits, ranked (top:
  `21st-century-monetary-policy`); `chat_with_book` → grounded answer with
  3 real `[[citations]]` through the full chain (MCP → binding → chat route
  → LLM → SSE aggregation).
- **Production**: health OK; 401 + `www-authenticate: Bearer
  realm="infinity-notes-mcp"`; two tools listed; search "monetary policy"
  → 4 hits; real chat call → 3 citations; unknown book → `isError` with
  "call search_books" guidance; final deploy re-verified via "algorithms"
  search.
- **Rollback rehearsal**: `wrangler rollback infinity-notes-mcp` then
  redeploy — endpoint healthy throughout.
- **`packages/worker` untouched**: verified via git — no commits modify it.
- **Post-deploy verification (2026-08-27, usage-guide session)**: both MCP eras
  verified against production (modern `_meta` `2026-07-28` tools/call; legacy
  `initialize` handshake + stateless tools/list); a real third-party client
  (MCP Inspector `--cli`) completed tools/list and tools/call round trips.
  That real-data test exposed a production defect fixture tests could not
  catch: 28/118 live catalog records omit `noteCount` and were silently
  filtered out of the search index. Fixed (`6327a83` — normalize instead of
  drop; `noteCount` now nullable), redeployed (`239aada0`), and verified in
  production (`consciousness` → `a-world-appears` rank 1).

## Deviations from plan / architecture (all recorded, none blocking)

1. **`src/test/raw-modules.d.ts` added** (plan gap): ambient declaration for
   `*.toml?raw` imports, mirroring the worker's file; tsc requires it.
2. **Empty-server behavior (V-table amendment)**: an `McpServer` with zero
   tools registers no `tools/*` methods — `tools/list`/`tools/call` return
   `-32601`, not `tools: []` / `-32602`. The staged tests encoded this;
   `-32602` coverage restored once `search_books` existed.
3. **`StatelessMcpHandler` type** demands `(request, env, ctx)`; wrapped for
   1-arg invocation (runtime-valid per spike).
4. **Known deviation from architecture §4.2**: client-abort signals do not
   propagate through the tool → binding call. Chat calls are bounded by the
   existing runtime caps (step cap 6, 1500 max output tokens) so orphaned
   runs self-terminate. Follow-up if it matters in practice.
5. Minor plan-test fixes during execution: gate-test env needed a
   `SERVICE_API` stub; `toMatchObject` array-length semantics; undici
   `duplex` constraint on re-reading recorded request bodies; union
   narrowing for `ChatOutcome`; MiniSearch `Options` imported as named type
   (house idiom) instead of the `MiniSearch.Options` namespace.

## Operational notes

- The bearer token was generated at deploy time (`openssl rand -hex 32`) and
  provided to the operator out-of-band (session transcript). Rotate if the
  transcript is shared: `wrangler secret put MCP_BEARER_TOKEN`.
- Smoke observation: the published catalog (118 books) currently contains no
  political-theory canon (e.g. "justice" → 0 hits is correct behavior, not a
  search defect); the bookops migration fleet is not yet published.
- Client config (README has the full shape): `type: "http"`,
  `url: https://infinity-notes-mcp.dev-726.workers.dev/mcp`, header
  `Authorization: Bearer <token>`. claude.ai web custom connectors remain
  blocked until OAuth (architecture open item O1).

## Open items (unchanged from architecture doc §10)

O1 OAuth 2.1 provider (trigger: claude.ai web connector need) · O2 chat-core
extraction (trigger: stream-format guard trip or second JSON-chat consumer) ·
O3 curation-enriched search index · O4 D1/FTS5 growth path · O5 Tasks
extension (no tool timeouts observed) · O6 custom domain · O7 resolved —
`agents@0.21.0` pinned.
