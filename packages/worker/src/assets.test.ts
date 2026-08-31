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
  init?: RequestInit,
) =>
  app.request(`http://worker.test${path}`, init, {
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
    // Server-side revocation is immediate: the manifest no longer approves the
    // path, so the next fetch 404s while the stale object bytes remain stored.
    // Browsers may keep serving a cached copy for up to the max-age=3600 window
    // after revocation — an accepted ≤1 h visibility lag (approved decision);
    // stale-while-revalidate only serves one stale copy while revalidating.
    const revoked = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(revoked.status).toBe(404)
    expect(revoked.headers.get('Cache-Control')).toBe('no-store')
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

  it('serves an approved path without per-request hashing; integrity gates at publish time', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'drifted-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('approved-bytes'),
      mime: 'image/png',
    }])

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('drifted-bytes')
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

  it('serves approved assets cacheable with a quoted ETag and nosniff', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }])
    const httpEtag = (await bucket.get('books/hofstadter/assets/fig.png'))!.httpEtag

    const response = await request('/api/books/hofstadter/assets/fig.png', bucket)

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, stale-while-revalidate=86400',
    )
    expect(response.headers.get('ETag')).toBe(httpEtag)
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(await response.text()).toBe('png-bytes')
  })

  it('answers an exact If-None-Match with 304, an empty body, and the same headers', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }])
    const etag = (await request('/api/books/hofstadter/assets/fig.png', bucket))
      .headers.get('ETag')!

    const revalidated = await request('/api/books/hofstadter/assets/fig.png', bucket, {}, {
      headers: {'If-None-Match': etag},
    })

    expect(revalidated.status).toBe(304)
    expect(revalidated.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, stale-while-revalidate=86400',
    )
    expect(revalidated.headers.get('ETag')).toBe(etag)
    expect(revalidated.headers.get('Content-Type')).toBe('image/png')
    expect(revalidated.headers.get('X-Content-Type-Options')).toBe('nosniff')
    await expect(revalidated.text()).resolves.toBe('')
  })

  it('keeps asset 404s uncacheable for unknown, unsafe, and unapproved paths', async () => {
    const bucket = new FakeR2Bucket()
    await bucket.put('books/hofstadter/assets/fig.png', 'png-bytes')
    await activate(bucket, [{
      path: 'fig.png',
      sha256: await hash('png-bytes'),
      mime: 'image/png',
    }])

    const unknown = await request('/api/books/hofstadter/assets/other.png', bucket)
    expect(unknown.status).toBe(404)
    expect(unknown.headers.get('Cache-Control')).toBe('no-store')

    const unsafe = await request('/api/books/hofstadter/assets/..%2Ffig.png', bucket)
    expect(unsafe.status).toBe(404)
    expect(unsafe.headers.get('Cache-Control')).toBe('no-store')

    const unapproved = await request('/api/books/other-book/assets/fig.png', bucket)
    expect(unapproved.status).toBe(404)
    expect(unapproved.headers.get('Cache-Control')).toBe('no-store')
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
