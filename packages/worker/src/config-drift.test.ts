// ABOUTME: Tests that deployed Wrangler configuration satisfies the manifest.
// ABOUTME: Keeps required values in their real TOML tables, not comments or env overrides.
import {describe, expect, it} from 'vitest'
import {CHAT_COMPAT_DATE, checkWranglerToml, PLATFORM_CONFIG} from './config'
import wranglerToml from '../wrangler.toml?raw'

const GOOD = `
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]

[[r2_buckets]]
binding = "NOTES_BUCKET"

[[ratelimits]]
name = "CHAT_RATE_LIMITER"
[ratelimits.simple]
limit = 10
period = 60

[vars]
ALLOWED_ORIGINS = "https://notes.example.com"
`

const check = (toml: string) =>
  checkWranglerToml(toml, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE})

describe('checkWranglerToml', () => {
  it('should accept compliant production configuration', () => {
    expect(check(GOOD)).toEqual([])
  })

  it('should require compatibility configuration', () => {
    const errors = check(
      GOOD.replace('compatibility_date = "2026-06-01"', 'compatibility_date = "2024-01-01"')
        .replace('["nodejs_compat"]', '[]'),
    )

    expect(errors).toContain('missing compatibility_flags nodejs_compat')
    expect(errors).toContain(`compatibility_date must be >= ${CHAT_COMPAT_DATE}`)
  })

  it('should require production vars and bindings in their declared tables', () => {
    const errors = check(
      GOOD.replace('ALLOWED_ORIGINS = "https://notes.example.com"', '')
        .replace('binding = "NOTES_BUCKET"', '')
        .replace('name = "CHAT_RATE_LIMITER"', ''),
    )

    expect(errors).toEqual(
      expect.arrayContaining([
        'missing [vars] ALLOWED_ORIGINS',
        'missing [[r2_buckets]] binding NOTES_BUCKET',
        'missing [[ratelimits]] name CHAT_RATE_LIMITER',
      ]),
    )
  })

  it('should not accept comments or an environment-specific vars table', () => {
    const errors = check(
      GOOD.replace('ALLOWED_ORIGINS = "https://notes.example.com"', '') + `
        # ALLOWED_ORIGINS = "https://comment.example.com"
        [env.staging.vars]
        ALLOWED_ORIGINS = "https://staging.example.com"
      `,
    )

    expect(errors).toContain('missing [vars] ALLOWED_ORIGINS')
  })

  it('should accept the repository Wrangler configuration', () => {
    expect(check(wranglerToml)).toEqual([])
  })
})
