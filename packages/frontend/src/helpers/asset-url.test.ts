// ABOUTME: Tests for assetUrl: book-relative image paths rewritten to the worker
// ABOUTME: asset route, external and data URLs passed through untouched

import {describe, expect, it} from 'vitest'
import {assetUrl} from './asset-url'

describe('assetUrl', () => {
  it('should pass external and data URLs through untouched', () => {
    expect(assetUrl('capital', 'https://example.com/fig.png')).toBe(
      'https://example.com/fig.png',
    )
    expect(assetUrl('capital', 'http://example.com/fig.png')).toBe(
      'http://example.com/fig.png',
    )
    expect(assetUrl('capital', 'data:image/png;base64,AAAA')).toBe(
      'data:image/png;base64,AAAA',
    )
  })

  it('should rewrite book-relative paths to the asset route', () => {
    expect(assetUrl('capital', 'assets/fig.png')).toBe(
      '/api/books/capital/assets/fig.png',
    )
  })

  it('should normalize equivalent relative spellings to the same URL', () => {
    expect(assetUrl('capital', 'fig.png')).toBe('/api/books/capital/assets/fig.png')
    expect(assetUrl('capital', './fig.png')).toBe('/api/books/capital/assets/fig.png')
    expect(assetUrl('capital', '../../assets/fig.png')).toBe(
      '/api/books/capital/assets/fig.png',
    )
  })

  it('should keep nested paths and URL-encode segments individually', () => {
    expect(assetUrl('capital', 'ch07/fig 2.png')).toBe(
      '/api/books/capital/assets/ch07/fig%202.png',
    )
  })

  it('should URL-encode the book id', () => {
    expect(assetUrl('my book', 'fig.png')).toBe('/api/books/my%20book/assets/fig.png')
  })
})
