// ABOUTME: Proves the shared stable-pointer digest matches the Worker's lock-hash exactly.
// ABOUTME: Guards the book_index contract: a divergence here means every lock acquire 409s once a pointer carries an index.
import {describe, expect, it} from 'vitest'

import {sha256Json, stablePointer} from './index'
import {stablePointerSha256} from '../../../scripts/book-rewrite/stable-pointer.mjs'

// Key order is deliberately non-alphabetical and the index is in the middle:
// the Worker does not canonicalize, so the shared helper must not either.
const pointerWithIndex = {
  schema_version: 1,
  layers: [
    {release_id: 'r-1', prefix: 'infinity-notes/releases/r-1/books', manifest_sha256: 'a'.repeat(64)},
    {release_id: 'r-2', prefix: 'infinity-notes/releases/r-2/books', manifest_sha256: 'b'.repeat(64)},
  ],
  book_index: {'book-a': 'infinity-notes/releases/r-2/books'},
  base_prefix: 'infinity-notes/books',
}

describe('stable pointer digest parity', () => {
  it('hashes a pointer carrying book_index exactly as the Worker does', async () => {
    expect(stablePointerSha256(pointerWithIndex)).toBe(await sha256Json(stablePointer(pointerWithIndex)))
  })

  it('is unchanged by the presence or absence of book_index', async () => {
    const {book_index: _index, ...without} = pointerWithIndex
    expect(stablePointerSha256(pointerWithIndex)).toBe(stablePointerSha256(without))
    expect(stablePointerSha256(without)).toBe(await sha256Json(stablePointer(without)))
  })

  it('preserves key order rather than canonicalizing, matching the Worker', () => {
    const reordered = {base_prefix: pointerWithIndex.base_prefix, layers: pointerWithIndex.layers, schema_version: 1}
    // Same content, different order: the Worker treats these as different bytes.
    expect(stablePointerSha256(reordered)).not.toBe(stablePointerSha256(pointerWithIndex))
  })
})
