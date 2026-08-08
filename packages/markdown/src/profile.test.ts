// ABOUTME: Specifies the stable, code-owned Markdown profiles shared by all product consumers.
// ABOUTME: Guards deterministic extension ordering and duplicate extension registration.

import {describe, expect, it} from 'vitest'
import {createMarkdownProfile, markdownProfiles} from './profile'

describe('Markdown profiles', () => {
  it('provides explicit document, preview, and chat modes', () => {
    expect(Object.keys(markdownProfiles)).toEqual(['document', 'preview', 'chat'])
  })

  it('preserves extension order', () => {
    const profile = createMarkdownProfile('document', [
      {id: 'first'},
      {id: 'second'},
    ])

    expect(profile.extensions.map(({id}) => id)).toEqual(['first', 'second'])
  })

  it('rejects duplicate extension ids', () => {
    expect(() =>
      createMarkdownProfile('chat', [{id: 'wiki'}, {id: 'wiki'}]),
    ).toThrow('Duplicate Markdown extension id: wiki')
  })
})
