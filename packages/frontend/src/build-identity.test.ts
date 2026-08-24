import {describe, expect, it} from 'vitest'
import {injectBuildIdentity} from '../build-identity'

describe('frontend build identity', () => {
  it('embeds the exact reviewed commit and immutable build id', () => {
    const html = '<meta content="__INFINITY_NOTES_BUILD_SHA__"><meta content="__INFINITY_NOTES_BUILD_ID__">'
    expect(injectBuildIdentity(html, {INFINITY_NOTES_FRONTEND_BUILD_SHA: 'a'.repeat(40),
      INFINITY_NOTES_FRONTEND_BUILD_ID: 'pages-123'} as NodeJS.ProcessEnv))
      .toBe(`<meta content="${'a'.repeat(40)}"><meta content="pages-123">`)
  })

  it('does not embed unsafe attribute content', () => {
    expect(injectBuildIdentity('__INFINITY_NOTES_BUILD_SHA__', {INFINITY_NOTES_FRONTEND_BUILD_SHA: '"><script>'} as NodeJS.ProcessEnv))
      .toBe('development')
  })
})
