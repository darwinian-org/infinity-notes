// ABOUTME: Tests the platform config manifest and its scoped validators.
// ABOUTME: Ensures runtime defaults are defined once and validated consistently.
import {describe, expect, it} from 'vitest'
import {configValue, missingConfig, PLATFORM_CONFIG} from './config'

describe('platform config', () => {
  it('should report unset required chat configuration', () => {
    expect(missingConfig({NOTES_BUCKET: {}}, 'chat')).toEqual(['CHAT_API_KEY'])
  })

  it('should accept configured chat requirements', () => {
    expect(missingConfig({NOTES_BUCKET: {}, CHAT_API_KEY: 'key'}, 'chat')).toEqual([])
  })

  it('should treat empty values as unset', () => {
    expect(missingConfig({CHAT_API_KEY: ''}, 'chat')).toEqual(['CHAT_API_KEY'])
  })

  it('should provide optional chat defaults from the manifest', () => {
    expect(configValue({}, 'CHAT_API_BASE_URL')).toBe('https://api.z.ai/api/anthropic/v1')
    expect(configValue({}, 'CHAT_MODEL')).toBe('glm-4.7')
  })

  it('should describe the Wrangler table for every binding', () => {
    const bindings = PLATFORM_CONFIG.filter((key) => key.kind === 'binding')

    expect(bindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({name: 'NOTES_BUCKET', wranglerTable: 'r2_buckets'}),
        expect.objectContaining({name: 'CHAT_RATE_LIMITER', wranglerTable: 'ratelimits'}),
      ]),
    )
  })
})
