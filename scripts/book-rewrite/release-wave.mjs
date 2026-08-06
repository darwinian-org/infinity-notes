import {createHash} from 'node:crypto'
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join, relative, sep} from 'node:path'
import {
  buildBookIndex,
  buildSearchIndex,
  parseNote,
} from '../../packages/note-processor/dist/index.js'

const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const safePath = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.startsWith('/') &&
  !value.includes('\\') &&
  value.split('/').every((part) => part && part !== '.' && part !== '..')

const stable = (value) => JSON.stringify(value)
const r2KeyOrder = (left, right) => (left === right ? 0 : left < right ? -1 : 1)
const inventoryEntry = (key, value) => {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value)
  return {key, bytes: bytes.length, sha256: sha256(bytes)}
}

const walkMarkdown = (directory, relativeDirectory = '') =>
  readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    if (entry.name === 'source') return []
    const local = join(directory, entry.name)
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name
    if (entry.isDirectory()) return walkMarkdown(local, relativePath)
    return entry.isFile() && entry.name.endsWith('.md') ? [{local, relativePath}] : []
  })

const plannedBookInventory = (book, targetPrefix) => {
  if (!book || typeof book !== 'object' || !safePath(book.id) || typeof book.directory !== 'string') {
    throw new Error('release manifest contains an invalid book')
  }
  const notesRoot = join(book.directory, 'notes')
  const metaPath = join(book.directory, 'meta.json')
  if (!existsSync(notesRoot) || !existsSync(metaPath)) {
    throw new Error(`release book is missing public inputs: ${book.id}`)
  }

  const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
  if (meta.id !== book.id) throw new Error(`release manifest ID does not match metadata: ${book.id}`)
  const notes = walkMarkdown(notesRoot).sort((left, right) =>
    r2KeyOrder(left.relativePath, right.relativePath),
  )
  const rawNotes = notes.map(({local, relativePath}) => ({
    path: relativePath.replace(/\.md$/, ''),
    content: readFileSync(local, 'utf8'),
    key: `${targetPrefix}/${book.id}/notes/${relativePath}`,
  }))
  const index = buildBookIndex(rawNotes.map((note) => parseNote(note.path, note.content)))
  const assetManifestFiles = []
  const entries = [
    ...rawNotes.map((note) => inventoryEntry(note.key, note.content)),
    inventoryEntry(
      `${targetPrefix}/${book.id}/meta.json`,
      stable({...meta, noteCount: rawNotes.length}),
    ),
    inventoryEntry(`${targetPrefix}/${book.id}/_previews.json`, stable(index.previews)),
    inventoryEntry(
      `${targetPrefix}/${book.id}/_search_index.json`,
      buildSearchIndex(Object.values(index.notes)),
    ),
    ...Object.entries(index.notes).map(([path, note]) =>
      inventoryEntry(`${targetPrefix}/${book.id}/_notes/${path}.json`, stable(note)),
    ),
  ]

  const imageManifestPath = join(book.directory, 'image-manifest.json')
  if (existsSync(imageManifestPath)) {
    const imageManifest = JSON.parse(readFileSync(imageManifestPath, 'utf8'))
    if (!Array.isArray(imageManifest.files)) throw new Error(`invalid image manifest: ${book.id}`)
    for (const file of imageManifest.files) {
      if (!file.publishable) continue
      if (!safePath(file.path)) throw new Error(`unsafe image path: ${book.id}`)
      const assetPath = join(book.directory, 'assets', ...file.path.split('/'))
      if (!existsSync(assetPath)) throw new Error(`missing approved asset: ${book.id}`)
      assetManifestFiles.push({
        path: file.path,
        sha256: file.sha256,
        mime: file.mime,
      })
      entries.push(inventoryEntry(`${targetPrefix}/${book.id}/assets/${file.path}`, readFileSync(assetPath)))
    }
  }

  entries.push(
    inventoryEntry(
      `${targetPrefix}/${book.id}/_asset-manifest.json`,
      `${stable({schema_version: 1, files: assetManifestFiles})}\n`,
    ),
    inventoryEntry(
      `${targetPrefix}/${book.id}/_upload-pending-prune.json`,
      '{"schema_version":1,"attempted_raw":[],"stale_derived":[]}\n',
    ),
  )

  return {
    entries,
    meta: {...meta, noteCount: rawNotes.length},
  }
}

const equalSets = (left, right) =>
  left.length === right.length && [...left].sort().every((value, index) => value === [...right].sort()[index])

export const buildReleasePlan = (manifest, remote) => {
  if (!manifest || typeof manifest !== 'object' || manifest.schema_version !== 1) {
    throw new Error('release manifest must use schema version 1')
  }
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/.test(manifest.release_id ?? '')) {
    throw new Error('release manifest has an invalid release ID')
  }
  if (!safePath(manifest.target_prefix) || !manifest.target_prefix.startsWith('infinity-notes/releases/')) {
    throw new Error('release manifest has an invalid target prefix')
  }
  if (!/^[a-f0-9]{40}$/.test(manifest.frontend_commit ?? '')) {
    throw new Error('release manifest must bind a full frontend commit')
  }
  if (!Array.isArray(manifest.books) || manifest.books.length === 0) {
    throw new Error('release manifest must contain at least one book')
  }
  const bookIds = manifest.books.map((book) => book?.id)
  if (new Set(bookIds).size !== bookIds.length || !bookIds.every(safePath)) {
    throw new Error('release manifest contains duplicate or unsafe book IDs')
  }
  if (!Array.isArray(manifest.curated_catalog_ids) || !equalSets(bookIds, manifest.curated_catalog_ids)) {
    throw new Error('curated catalog IDs must equal manifest book IDs')
  }
  if (!remote || !Array.isArray(remote.targetInventory) || remote.targetInventory.length !== 0) {
    throw new Error('immutable target prefix is not empty')
  }
  if (!remote.activePointer || !Array.isArray(remote.activeCatalogIds)) {
    throw new Error('release planning requires current active pointer and catalog evidence')
  }
  if (bookIds.some((id) => remote.activeCatalogIds.includes(id))) {
    throw new Error('release manifest includes a book that is already active')
  }

  const plannedBooks = manifest.books.map((book) => plannedBookInventory(book, manifest.target_prefix))
  const finalCatalog = plannedBooks.map((book) => book.meta).sort((left, right) =>
    left.title.localeCompare(right.title),
  )
  const expectedInventory = [
    ...plannedBooks.flatMap((book) => book.entries),
    inventoryEntry(`${manifest.target_prefix}/_catalog.json`, stable({books: finalCatalog})),
  ].sort((left, right) => left.key.localeCompare(right.key))

  return {
    schema_version: 1,
    status: 'planned',
    releaseId: manifest.release_id,
    targetPrefix: manifest.target_prefix,
    frontendCommit: manifest.frontend_commit,
    books: bookIds,
    bookIds,
    curatedCatalogIds: [...manifest.curated_catalog_ids].sort(),
    manifestSha256: sha256(stable(manifest)),
    pointerBefore: remote.activePointer,
    pointerBeforeSha256: sha256(stable(remote.activePointer)),
    activeCatalogIds: [...remote.activeCatalogIds].sort(),
    expectedInventory,
  }
}

export const verifyReleaseInventory = (plan, entries) => {
  const expected = stable([...plan.expectedInventory].sort((left, right) => left.key.localeCompare(right.key)))
  const actual = stable([...entries].sort((left, right) => left.key.localeCompare(right.key)))
  if (expected !== actual) throw new Error('release inventory does not match the planned inventory')
}

const required = (args, name) => {
  const index = args.indexOf(name)
  if (index < 0 || !args[index + 1]) throw new Error(`missing ${name}`)
  return args[index + 1]
}

const requestJson = async (url, token, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      'x-infinity-notes-release-token': token,
    },
  })
  if (!response.ok) throw new Error(`release endpoint failed: ${response.status} ${await response.text()}`)
  return response.json()
}

const main = async () => {
  const [command, ...args] = process.argv.slice(2)
  const manifestPath = required(args, '--manifest')
  const outputPath = required(args, '--output')
  const worker = required(args, '--worker').replace(/\/$/, '')
  const token = required(args, '--token')

  if (command === 'plan') {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const [activePointer, catalog, targetInventory] = await Promise.all([
      requestJson(`${worker}/api/releases/active`, token),
      fetch(`${worker}/api/books`).then(async (response) => {
        if (!response.ok) throw new Error(`catalog endpoint failed: ${response.status}`)
        return response.json()
      }),
      requestJson(
        `${worker}/api/releases/inventory?prefix=${encodeURIComponent(manifest.target_prefix)}`,
        token,
      ),
    ])
    const plan = buildReleasePlan(manifest, {
      activePointer,
      activeCatalogIds: catalog.books.map((book) => book.id),
      targetInventory: targetInventory.entries,
    })
    writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`)
    return
  }

  const plan = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (command === 'verify') {
    const inventory = await requestJson(
      `${worker}/api/releases/inventory?prefix=${encodeURIComponent(plan.targetPrefix)}`,
      token,
    )
    verifyReleaseInventory(plan, inventory.entries)
    plan.status = 'verified'
    writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`)
    return
  }

  if (command === 'activate') {
    if (plan.status !== 'verified') throw new Error('release plan must pass exact parity before activation')
    const currentPointer = await requestJson(`${worker}/api/releases/active`, token)
    if (sha256(stable(currentPointer)) !== plan.pointerBeforeSha256) {
      throw new Error('active release pointer changed after planning')
    }
    const pointer = {
      ...currentPointer,
      layers: [
        ...currentPointer.layers,
        {
          release_id: plan.releaseId,
          prefix: plan.targetPrefix,
          manifest_sha256: plan.manifestSha256,
        },
      ],
    }
    await requestJson(`${worker}/api/releases/activate`, token, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(pointer),
    })
    return
  }

  throw new Error('command must be plan, verify, or activate')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
