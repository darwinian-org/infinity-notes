// ABOUTME: Tests for the chat book-context loader: caching, index, fallback
import {describe, expect, it} from 'vitest'
import app from '../index'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {Env} from '../types'
import {clearContextCache, loadBookContext} from './context'

const envFor = (bucket: FakeR2Bucket): Env => ({
  NOTES_BUCKET: bucket as unknown as R2Bucket,
})

const rebuild = (bucket: FakeR2Bucket) =>
  app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )

describe('loadBookContext', () => {
  it('should load meta, previews, and a searchable index', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)

    const context = await loadBookContext(envFor(bucket), 'hofstadter')

    expect(context?.meta.title).toBe('Surfaces and Essences')
    expect(context?.previews).toHaveLength(3)
    expect(context?.search('zeugma')[0]).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma'}),
    )
  })

  it('should cache the context per book within an isolate', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)
    const env = envFor(bucket)

    await loadBookContext(env, 'hofstadter')
    const callsAfterFirst = bucket.getCalls.length
    await loadBookContext(env, 'hofstadter')

    expect(bucket.getCalls.length).toBe(callsAfterFirst)
  })

  it('should fall back to previews matching when the index artifact is missing', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)
    bucket.objects.delete('books/hofstadter/_search_index.json')

    const context = await loadBookContext(envFor(bucket), 'hofstadter')

    expect(context?.search('bridges')[0]).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma'}),
    )
  })

  it('should return null for an unknown book', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()

    expect(await loadBookContext(envFor(bucket), 'nope')).toBeNull()
  })

  it('should not serve a stale context after a rebuild', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)
    const env = envFor(bucket)

    const before = await loadBookContext(env, 'hofstadter')
    expect(before?.previews).toHaveLength(3)

    await bucket.put(
      'books/hofstadter/notes/concepts/Analogy.md',
      '---\ntitle: Analogy\ntype: concept\n---\n\n# Analogy\n',
    )
    await rebuild(bucket)

    const after = await loadBookContext(env, 'hofstadter')
    expect(after?.previews).toHaveLength(4)
  })
})
