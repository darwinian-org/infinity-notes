// ABOUTME: Shared test fakes for the worker suite: in-memory R2 bucket and
// ABOUTME: a seeded example book used across route, indexer, and chat tests

export class FakeR2Object {
  // Bytes are the stored form so objects that are not valid UTF-8 round-trip
  // exactly; `text()` decodes on demand the way R2 does.
  private readonly bytes: Uint8Array

  constructor(
    value: string | Uint8Array,
    readonly etag: string,
    readonly httpMetadata?: {contentType?: string},
  ) {
    this.bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  }

  // Real R2 exposes the object as a single-use stream; each access yields a
  // fresh one so text/arrayBuffer/json consumers keep working.
  get body(): ReadableStream {
    return new Response(this.bytes.slice().buffer as ArrayBuffer).body!
  }

  get httpEtag() {
    return `"fake-${this.bytes.length}"`
  }

  async text() {
    return new TextDecoder().decode(this.bytes)
  }

  async arrayBuffer(): Promise<ArrayBuffer> {
    return this.bytes.slice().buffer
  }

  async json<T>() {
    return JSON.parse(await this.text()) as T
  }
}

export class FakeR2Bucket {
  /** Byte-exact storage; `objects` remains the decoded view tests assert on. */
  readonly bytes = new Map<string, Uint8Array>()
  readonly objects = new Map<string, string>()
  readonly httpMetadata = new Map<string, {contentType?: string} | undefined>()
  readonly getCalls: string[] = []
  private readonly etags = new Map<string, string>()
  private nextVersion = 1

  async get(key: string) {
    this.getCalls.push(key)
    // `objects` stays authoritative for presence so tests that delete through
    // it keep working; `bytes` supplies the exact stored form when available.
    const decoded = this.objects.get(key)
    if (decoded === undefined) return null
    const stored = this.bytes.get(key) ?? new TextEncoder().encode(decoded)
    return new FakeR2Object(stored, this.etags.get(key)!, this.httpMetadata.get(key))
  }

  async put(
    key: string,
    value: string | ReadableStream | ArrayBuffer | Uint8Array,
    options?: {
      httpMetadata?: {contentType?: string}
      onlyIf?: {etagMatches?: string; etagDoesNotMatch?: string}
    },
  ) {
    const storedBytes = value instanceof Uint8Array
      ? new Uint8Array(value)
      : typeof value === 'string'
        ? new TextEncoder().encode(value)
        : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : null
    if (storedBytes === null) throw new Error('FakeR2Bucket only supports string, Uint8Array, or ArrayBuffer values')
    const stored = new TextDecoder().decode(storedBytes)
    const existingEtag = this.etags.get(key)
    if (options?.onlyIf?.etagMatches && options.onlyIf.etagMatches !== existingEtag) return null
    if (options?.onlyIf?.etagDoesNotMatch === '*' && existingEtag) return null
    if (
      options?.onlyIf?.etagDoesNotMatch &&
      options.onlyIf.etagDoesNotMatch !== '*' &&
      options.onlyIf.etagDoesNotMatch === existingEtag
    ) return null
    const etag = `fake-${this.nextVersion++}`
    this.bytes.set(key, storedBytes)
    this.objects.set(key, stored)
    this.etags.set(key, etag)
    this.httpMetadata.set(key, options?.httpMetadata)
    return new FakeR2Object(storedBytes, etag, options?.httpMetadata)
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
