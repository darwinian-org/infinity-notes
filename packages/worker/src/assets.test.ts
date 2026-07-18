// ABOUTME: Tests for the book asset route: content types, cache and etag headers,
// ABOUTME: path decoding, R2 prefix isolation, and miss behavior

import {describe, expect, it} from 'vitest'
import app from './index'
import {FakeR2Bucket} from './test/fakes'

const request = (
  path: string,
  bucket: FakeR2Bucket,
  env: Record<string, unknown> = {},
) =>
  app.request(`http://worker.test${path}`, undefined, {
    NOTES_BUCKET: bucket as unknown as R2Bucket,
    ...env,
  })

describe('GET /api/books/:bookId/assets/*', () => {
  it('should serve an asset with the content type recorded at upload', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes', {
      httpMetadata: {contentType: 'image/png'},
    })

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(await response.text()).toBe('png-bytes')
  })

  it('should fall back to the file extension when upload metadata is absent', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.webp', 'webp-bytes')

    const response = await request('/api/books/hofstadter/assets/fig.webp', bucket)

    expect(response.headers.get('Content-Type')).toBe('image/webp')
  })

  it('should serve unknown extensions as octet streams', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/data.bin', 'bytes')

    const response = await request('/api/books/hofstadter/assets/data.bin', bucket)

    expect(response.headers.get('Content-Type')).toBe('application/octet-stream')
  })

  it('should resolve nested and URL-encoded asset paths', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/ch07/fig 2.png', 'nested-bytes')

    const response = await request(
      '/api/books/hofstadter/assets/ch07/fig%202.png',
      bucket,
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('nested-bytes')
  })

  it('should return the standard JSON error for missing assets', async () => {
    const bucket = new FakeR2Bucket()

    const response = await request('/api/books/hofstadter/assets/missing.png', bucket)

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({error: {message: 'unknown asset'}})
  })

  it('should send cache, etag, and nosniff headers', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    )
    expect(response.headers.get('ETag')).toBe('"fake-9"')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('should not reach objects outside the book assets prefix', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/meta.json', '{"id":"hofstadter"}')

    const response = await request(
      '/api/books/hofstadter/assets/..%2Fmeta.json',
      bucket,
    )

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({error: {message: 'unknown asset'}})
  })

  it('should read assets under a configured R2 prefix', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('custom/prefix/hofstadter/assets/fig.png', 'prefixed-bytes')

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket, {
      R2_PREFIX: 'custom/prefix',
    })

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('prefixed-bytes')
  })
})
