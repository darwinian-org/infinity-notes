// ABOUTME: Tests that the MCP worker's Wrangler configuration satisfies MCP_CONFIG.
// ABOUTME: Adapted from packages/worker/src/config-drift.test.ts, plus the services table.
import {describe, expect, it} from 'vitest'
import {checkWranglerToml, MCP_CONFIG, MCP_COMPAT_DATE} from './config'
import wranglerToml from '../wrangler.toml?raw'

const GOOD = `
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]

[[services]]
binding = "SERVICE_API"
service = "infinity-notes-api"

[[ratelimits]]
name = "MCP_RATE_LIMITER"
[ratelimits.simple]
limit = 30
period = 60

[vars]
MCP_CATALOG_CACHE_TTL_SECONDS = "60"
`

const check = (toml: string) =>
  checkWranglerToml(toml, MCP_CONFIG, {minCompatDate: MCP_COMPAT_DATE})

describe('checkWranglerToml (mcp)', () => {
  it('should accept compliant configuration', () => {
    expect(check(GOOD)).toEqual([])
  })

  it('should require the service binding and compatibility settings', () => {
    const errors = check(
      GOOD.replace('binding = "SERVICE_API"', '')
        .replace('compatibility_date = "2026-06-01"', 'compatibility_date = "2024-01-01"')
        .replace('["nodejs_compat"]', '[]'),
    )

    expect(errors).toEqual(
      expect.arrayContaining([
        'missing [[services]] binding SERVICE_API',
        'missing compatibility_flags nodejs_compat',
        `compatibility_date must be >= ${MCP_COMPAT_DATE}`,
      ]),
    )
  })

  it('should not accept an environment-specific vars table for required vars', () => {
    const errors = check(GOOD.replace('MCP_CATALOG_CACHE_TTL_SECONDS = "60"', '') + `
      [env.staging.vars]
      MCP_CATALOG_CACHE_TTL_SECONDS = "60"
    `)

    expect(errors).not.toContain('missing [vars] MCP_CATALOG_CACHE_TTL_SECONDS')
  })

  it('should accept the repository Wrangler configuration', () => {
    expect(check(wranglerToml)).toEqual([])
  })
})
