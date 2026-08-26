// ABOUTME: Resolves note image sources: book-relative paths become worker asset
// ABOUTME: route URLs while external and data URLs pass through untouched

import {API_BASE} from '../api/client'

const EXTERNAL_URL = /^(https?:|data:)/

export const assetUrl = (bookId: string, src: string): string => {
  if (EXTERNAL_URL.test(src)) return src

  const segments = src
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
  if (segments[0] === 'assets') segments.shift()

  const path = segments.map(encodeURIComponent).join('/')

  return `${API_BASE}/books/${encodeURIComponent(bookId)}/assets/${path}`
}
