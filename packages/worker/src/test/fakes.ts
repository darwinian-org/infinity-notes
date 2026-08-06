// ABOUTME: Shared test fakes for the worker suite: in-memory R2 bucket and
// ABOUTME: a seeded example book used across route, indexer, and chat tests

export class FakeR2Object {
  constructor(
    private readonly value: string,
    readonly httpMetadata?: {contentType?: string},
  ) {}

  get body() {
    return this.value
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

  async get(key: string) {
    this.getCalls.push(key)
    const value = this.objects.get(key)
    return value === undefined
      ? null
      : new FakeR2Object(value, this.httpMetadata.get(key))
  }

  async put(
    key: string,
    value: string | ReadableStream | ArrayBuffer,
    options?: {httpMetadata?: {contentType?: string}},
  ) {
    if (typeof value !== 'string') throw new Error('FakeR2Bucket only supports strings')
    this.objects.set(key, value)
    this.httpMetadata.set(key, options?.httpMetadata)
    return null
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
