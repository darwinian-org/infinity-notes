// ABOUTME: Worker bindings and secrets for infinity-notes-mcp.
export interface Env {
  SERVICE_API: Fetcher
  MCP_BEARER_TOKEN?: string
  MCP_RATE_LIMITER?: RateLimit
  MCP_CATALOG_CACHE_TTL_SECONDS?: string
}
