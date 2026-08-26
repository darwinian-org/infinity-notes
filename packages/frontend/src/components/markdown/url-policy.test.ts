// ABOUTME: Specifies the deny-by-default URL policy used for rendered Markdown links and images.
// ABOUTME: Allows safe ordinary URLs and narrow base64 image data while rejecting executable schemes.

import {describe, expect, it} from 'vitest'
import {markdownUrlTransform} from './url-policy'

describe('markdownUrlTransform', () => {
  it.each(['https://example.com/a', 'mailto:reader@example.com', './image.png'])(
    'allows safe URL %s',
    (url) => expect(markdownUrlTransform(url, 'href')).toBe(url),
  )

  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:msgbox(1)'])(
    'rejects executable URL %s',
    (url) => expect(markdownUrlTransform(url, 'href')).toBe(''),
  )

  it('allows only image media types in base64 data URLs', () => {
    expect(markdownUrlTransform('data:image/png;base64,iVBORw0KGgo=', 'src')).toContain(
      'data:image/png;base64,',
    )
    expect(markdownUrlTransform('data:text/html;base64,PHNjcmlwdD4=', 'src')).toBe('')
  })
})
