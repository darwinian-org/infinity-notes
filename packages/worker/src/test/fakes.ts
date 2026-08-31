// ABOUTME: Shared test fakes for the worker suite: in-memory R2 bucket and
// ABOUTME: a seeded example book used across route, indexer, and chat tests

export class FakeR2Object {
  constructor(
    private readonly value: string,
    readonly etag: string,
    readonly httpMetadata?: {contentType?: string},
  ) {}

  // Real R2 exposes the object as a single-use stream; each access yields a
  // fresh one so text/arrayBuffer/json consumers keep working.
  get body(): ReadableStream {
    return new Response(this.value).body!
  }

  get httpEtag() {
    return `"fake-${this.value.length}"`
  }

  async text() {
    return this.value
  }

  async arrayBuffer() {
    return new TextEncoder().encode(this.value).buffer
  }

  async json<T>() {
    return JSON.parse(this.value) as T
  }
}

export class FakeR2Bucket {
  readonly objects = new Map<string, string>()
  readonly httpMetadata = new Map<string, {contentType?: string} | undefined>()
  readonly getCalls: string[] = []
  private readonly etags = new Map<string, string>()
  private nextVersion = 1

  async get(key: string) {
    this.getCalls.push(key)
    const value = this.objects.get(key)
    return value === undefined
      ? null
      : new FakeR2Object(value, this.etags.get(key)!, this.httpMetadata.get(key))
  }

  async put(
    key: string,
    value: string | ReadableStream | ArrayBuffer | Uint8Array,
    options?: {
      httpMetadata?: {contentType?: string}
      onlyIf?: {etagMatches?: string; etagDoesNotMatch?: string}
    },
  ) {
    const stored = value instanceof Uint8Array
      ? new TextDecoder().decode(value)
      : value
    if (typeof stored !== 'string') throw new Error('FakeR2Bucket only supports string-decodable values')
    const existingEtag = this.etags.get(key)
    if (options?.onlyIf?.etagMatches && options.onlyIf.etagMatches !== existingEtag) return null
    if (options?.onlyIf?.etagDoesNotMatch === '*' && existingEtag) return null
    if (
      options?.onlyIf?.etagDoesNotMatch &&
      options.onlyIf.etagDoesNotMatch !== '*' &&
      options.onlyIf.etagDoesNotMatch === existingEtag
    ) return null
    const etag = `fake-${this.nextVersion++}`
    this.objects.set(key, stored)
    this.etags.set(key, etag)
    this.httpMetadata.set(key, options?.httpMetadata)
    return new FakeR2Object(stored, etag, options?.httpMetadata)
  }

  async list(options?: {prefix?: string; cursor?: string}) {
    const keys = [...this.objects.keys()]
      .filter((key) => key.startsWith(options?.prefix || ''))
      .sort()
    const cursor = options?.cursor ? Number(options.cursor) : 0
    const page = keys.slice(cursor, cursor + 2)
    const next = cursor + 2

    return {
      objects: page.map((key) => ({key})),
      truncated: next < keys.length,
      cursor: next < keys.length ? String(next) : undefined,
    }
  }
}

export const seedBook = async (bucket: FakeR2Bucket) => {
  await bucket.put(
    'books/hofstadter/meta.json',
    JSON.stringify({
      id: 'hofstadter',
      title: 'Surfaces and Essences',
      authors: ['Douglas Hofstadter', 'Emmanuel Sander'],
      description: 'Analogy as the fuel and fire of thinking',
    }),
  )
  await bucket.put(
    'books/hofstadter/notes/Welcome.md',
    '# Welcome\n\nStart with [[Zeugma]] and [[Root Thread]].',
  )
  await bucket.put(
    'books/hofstadter/notes/concepts/Zeugma.md',
    `---
title: Zeugma
snippet: A word bridges unlike senses.
type: concept
---

# Zeugma
`,
  )
  await bucket.put(
    'books/hofstadter/notes/threads/Root Thread.md',
    `---
title: Root Thread
type: thread
---

# Root Thread

Use [[Zeugma]].
`,
  )
}
