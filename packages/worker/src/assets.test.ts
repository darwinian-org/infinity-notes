// ABOUTME: Tests fail-closed book asset authorization, integrity, MIME, and cache behavior.
// ABOUTME: Covers publication activation and immediate rights revocation without object deletion.

import {describe, expect, it} from 'vitest'
import app from './index'
import {FakeR2Bucket} from './test/fakes'

type ApprovedAsset = {
  path: string
  sha256: string
  mime: string
}

const request = (
  path: string,
  bucket: FakeR2Bucket,
  env: Record<string, unknown> = {},
) =>
  app.request(`http://worker.test${path}`, undefined, {
    NOTES_BUCKET: bucket as unknown as R2Bucket,
    ...env,
  })

const hash = async (body: string) => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(body),
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

const activate = async (
  bucket: FakeR2Bucket,
  files: ApprovedAsset[],
  prefix = 'books',
) => {
  await bucket.put(
    `${prefix}/hofstadter/_asset-manifest.json`,
    JSON.stringify({schema_version: 1, files}),
  )
}

describe('GET /api/books/:bookId/assets/*', () => {
  it('serves only a path approved by the active manifest with its declared MIME', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes', {
      httpMetadata: {contentType: 'text/plain'},
    })
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }])

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(await response.text()).toBe('png-bytes')
  })

  it('accepts the exact raster extension and MIME allowlist', async () => {
    const bucket = new FakeR2Bucket()
    const allowed = [
      ['figure.PNG', 'image/png'],
      ['photo.jpg', 'image/jpeg'],
      ['photo.JPEG', 'image/jpeg'],
      ['animation.gif', 'image/gif'],
      ['diagram.WebP', 'image/webp'],
      ['cover.avif', 'image/avif'],
    ]
    const files: ApprovedAsset[] = []
    for (const [path, mime] of allowed) {
      const body = `bytes:${path}`
      await bucket.put(`books/hofstadter/assets/${path}`, body)
      files.push({path, mime, sha256: await hash(body)})
    }
    await activate(bucket, files)

    for (const [path, mime] of allowed) {
      const response = await request(
        `/api/books/hofstadter/assets/${path}`,
        bucket,
      )
      expect(response.status, path).toBe(200)
      expect(response.headers.get('Content-Type'), path).toBe(mime)
    }
  })

  it('denies every asset when the active manifest is missing or malformed', async () => {
    for (const manifest of [undefined, '{bad json', JSON.stringify({files: 'bad'})]) {
      const bucket = new FakeR2Bucket()
      await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
      if (manifest !== undefined) {
        await bucket.put('books/hofstadter/_asset-manifest.json', manifest)
      }

      const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({error: {message: 'unknown asset'}})
    }
  })

  it('immediately denies public-to-private and removed paths while stale bytes remain', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
    const publicEntry = {
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }
    await activate(bucket, [publicEntry])
    expect((await request('/api/books/hofstadter/assets/fig.png', bucket)).status)
      .toBe(200)

    await activate(bucket, [])
    const revoked = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(revoked.status).toBe(404)
    expect(revoked.headers.get('Cache-Control')).toBe('private, no-store')
    expect(bucket.objects.has('books/hofstadter/assets/fig.png')).toBe(true)
  })

  it('serves a newly approved path after manifest activation', async () => {
    const bucket = new FakeR2Bucket()
    await activate(bucket, [])
    await bucket.put('books/hofstadter/assets/new.webp', 'new-bytes')
    expect((await request('/api/books/hofstadter/assets/new.webp', bucket)).status)
      .toBe(404)

    await activate(bucket, [{
      path: 'new.webp',
      sha256: await hash('new-bytes'),
      mime: 'image/webp',
    }])
    const approved = await request('/api/books/hofstadter/assets/new.webp', bucket)

    expect(approved.status).toBe(200)
    expect(approved.headers.get('Content-Type')).toBe('image/webp')
  })

  it('denies an approved path when its stored bytes do not match the active hash', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'stale-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('approved-bytes'),
      mime: 'image/png',
    }])

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.status).toBe(404)
  })

  it('denies SVG, unknown image MIME, non-image MIME, and extension mismatches', async () => {
    for (const [path, mime] of [
      ['diagram.svg', 'image/svg+xml'],
      ['photo.heic', 'image/heic'],
      ['payload.png', 'text/plain'],
      ['mismatch.jpg', 'image/png'],
      ['unknown.bin', 'image/png'],
    ]) {
      const bucket = new FakeR2Bucket()
      await bucket.put(`books/hofstadter/assets/${path}`, 'asset-bytes')
      await activate(bucket, [{
        path,
        sha256: await hash('asset-bytes'),
        mime,
      }])

      const response = await request(
        `/api/books/hofstadter/assets/${path}`,
        bucket,
      )

      expect(response.status, `${path} with ${mime}`).toBe(404)
    }
  })

  it('resolves nested and URL-encoded approved paths', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/ch07/fig 2.png', 'nested-bytes')
    await activate(bucket, [{
      path: 'ch07/fig 2.png',
      sha256: await hash('nested-bytes'),
      mime: 'image/png',
    }])

    const response = await request(
      '/api/books/hofstadter/assets/ch07/fig%202.png',
      bucket,
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('nested-bytes')
  })

  it('sends no-store and nosniff headers so revocation cannot be cached', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }])

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('ETag')).toBe('"fake-9"')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('does not reach objects outside the book assets prefix', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/meta.json', '{"id":"hofstadter"}')
    await activate(bucket, [{
      path: '../meta.json',
      sha256: await hash('{"id":"hofstadter"}'),
      mime: 'application/json',
    }])

    const response = await request(
      '/api/books/hofstadter/assets/..%2Fmeta.json',
      bucket,
    )

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({error: {message: 'unknown asset'}})
  })

  it('reads the active manifest and assets under a configured R2 prefix', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put(
      'custom/prefix/hofstadter/assets/fig.png',
      'prefixed-bytes',
    )
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('prefixed-bytes'),
      mime: 'image/png',
    }], 'custom/prefix')

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket, {
      R2_PREFIX: 'custom/prefix',
    })

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('prefixed-bytes')
  })
})
