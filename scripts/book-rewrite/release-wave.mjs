import {createHash} from 'node:crypto'
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join, relative, resolve, sep} from 'node:path'
import {
  buildBookIndex,
  buildSearchIndex,
  parseNote,
} from '../../packages/note-processor/dist/index.js'
import {stablePointerSha256} from './stable-pointer.mjs'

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

const immutablePlanPayload = (plan) => {
  const {status, planSha256, ...immutable} = plan
  return immutable
}

const bookopsEventIds = (root = process.env.INFINITY_NOTES_BOOKOPS_ROOT ?? resolve('.infinity-notes/bookops')) => {
  const eventsRoot = join(root, 'events')
  if (!existsSync(eventsRoot)) return []
  const ids = []
  const walk = (directory) => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile() && entry.name.endsWith('.json')) {
        const event = JSON.parse(readFileSync(path, 'utf8'))
        if (typeof event.event_id === 'string' && /^[a-f0-9]{64}$/.test(event.event_id)) ids.push(event.event_id)
      }
    }
  }
  walk(eventsRoot)
  return ids
}

export const releasePlanSha256 = (plan) => sha256(stable(immutablePlanPayload(plan)))

// The bytes the Worker serves from the newest layer without walking prefixes.
// Byte parity with the Worker's per-prefix walk is the publisher's contract:
// newest book wins per id, whole catalog ordered by title. Both the planner
// and custody derive the artifact from this one function so the bytes cannot
// drift between plan and materialization.
export const mergedCatalogContent = (activeBooks, bookMetas) => {
  const byId = new Map(activeBooks.map((book) => [book.id, book]))
  for (const meta of bookMetas) byId.set(meta.id, meta)
  return stable({books: [...byId.values()].sort((left, right) => left.title.localeCompare(right.title))})
}

const walkMarkdown = (directory, relativeDirectory = '') =>
  readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    if (entry.name === 'source') return []
    const local = join(directory, entry.name)
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name
    if (entry.isDirectory()) return walkMarkdown(local, relativePath)
    return entry.isFile() && entry.name.endsWith('.md') ? [{local, relativePath}] : []
  })

export const buildBookReleaseInventory = (book) => {
  // `directory` is a local filesystem path and is legitimately absolute; only
  // the fields that become R2 keys are constrained by safePath.
  if (!book || typeof book !== 'object' || !safePath(book.id) || typeof book.directory !== 'string') {
    throw new Error('release manifest contains an invalid book')
  }
  const {targetPrefix} = book
  if (!safePath(targetPrefix)) throw new Error(`release manifest has an invalid target prefix: ${book.id}`)
  const notesRoot = join(book.directory, 'notes')
  const metaPath = join(book.directory, 'meta.json')
  if (!existsSync(notesRoot) || !existsSync(metaPath)) {
    throw new Error(`release book is missing public inputs: ${book.id}`)
  }

  const metaBytes = readFileSync(metaPath)
  const meta = JSON.parse(metaBytes.toString('utf8'))
  if (meta.id !== book.id) throw new Error(`release manifest ID does not match metadata: ${book.id}`)
  const notes = walkMarkdown(notesRoot).sort((left, right) =>
    r2KeyOrder(left.relativePath, right.relativePath),
  )
  const rawNotes = notes.map(({local, relativePath}) => ({
    path: relativePath.replace(/\.md$/, ''),
    content: readFileSync(local, 'utf8'),
    key: `${targetPrefix}/${book.id}/notes/${relativePath}`,
  }))
  const rebuiltMeta = stable({...meta, noteCount: rawNotes.length})
  const index = buildBookIndex(rawNotes.map((note) => parseNote(note.path, note.content)))
  const assetManifestFiles = []
  const entries = []
  const payloads = []
  const addPayload = (key, value) => {
    payloads.push({key, content: value})
    entries.push(inventoryEntry(key, value))
  }
  for (const note of rawNotes) addPayload(note.key, note.content)
  addPayload(`${targetPrefix}/${book.id}/meta.json`, rebuiltMeta)
  addPayload(`${targetPrefix}/${book.id}/_previews.json`, stable(index.previews))
  addPayload(
    `${targetPrefix}/${book.id}/_search_index.json`,
    buildSearchIndex(Object.values(index.notes)),
  )
  for (const [path, note] of Object.entries(index.notes)) {
    addPayload(`${targetPrefix}/${book.id}/_notes/${path}.json`, stable(note))
  }

  const imageManifestPath = join(book.directory, 'book-build', 'image-manifest.json')
  if (!existsSync(imageManifestPath)) {
    throw new Error(`release book is missing canonical image manifest: ${book.id}`)
  }
  const imageManifestBytes = readFileSync(imageManifestPath)
  const imageManifest = JSON.parse(imageManifestBytes.toString('utf8'))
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
    addPayload(`${targetPrefix}/${book.id}/assets/${file.path}`, readFileSync(assetPath))
  }

  addPayload(
    `${targetPrefix}/${book.id}/_asset-manifest.json`,
    `${stable({schema_version: 1, files: assetManifestFiles})}\n`,
  )
  addPayload(
    `${targetPrefix}/${book.id}/_upload-pending-prune.json`,
    '{"schema_version":1,"attempted_raw":[],"stale_derived":[]}\n',
  )

  return {
    entries,
    payloads,
    meta: {...meta, noteCount: rawNotes.length},
    imageManifestSha256: sha256(imageManifestBytes),
  }
}

const equalSets = (left, right) =>
  left.length === right.length && [...left].sort().every((value, index) => value === [...right].sort()[index])

const sourceProvenance = (value, bookIds, bookopsEventIds = []) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('release manifest requires source provenance')
  }
  if (value.kind === 'walgit') {
    if (
      Object.keys(value).sort().join(',') !== 'kind,packet_sha256,sha,slug' ||
      !safePath(value.slug) || value.slug !== bookIds[0] ||
      !/^[a-f0-9]{40}$/.test(value.sha ?? '') ||
      !/^[a-f0-9]{64}$/.test(value.packet_sha256 ?? '')
    ) throw new Error('release manifest has invalid walgit source provenance')
    return {...value}
  }
  if (value.kind === 'walgit-preservation') {
    if (
      Object.keys(value).sort().join(',') !== 'kind,record_sha256,sha,slug' ||
      !safePath(value.slug) || value.slug !== bookIds[0] ||
      !/^[a-f0-9]{40}$/.test(value.sha ?? '') ||
      !/^[a-f0-9]{64}$/.test(value.record_sha256 ?? '')
    ) throw new Error('release manifest has invalid walgit-preservation source provenance')
    return {...value}
  }
  if (value.kind === 'break-glass') {
    if (
      Object.keys(value).sort().join(',') !== 'event_id,kind,reason' ||
      typeof value.reason !== 'string' || !value.reason.trim() ||
      !/^[a-f0-9]{64}$/.test(value.event_id ?? '') ||
      !bookopsEventIds.includes(value.event_id)
    ) throw new Error('break-glass source provenance requires a pre-existing BookOps event')
    return {...value, reason: value.reason.trim()}
  }
  throw new Error('release manifest has invalid source provenance kind')
}

export const buildReleasePlan = (manifest, remote, options = {}) => {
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
  if (!Array.isArray(manifest.books) || manifest.books.length !== 1) {
    throw new Error('release manifest must contain exactly one book')
  }
  const bookIds = manifest.books.map((book) => book?.id)
  if (new Set(bookIds).size !== bookIds.length || !bookIds.every(safePath)) {
    throw new Error('release manifest contains duplicate or unsafe book IDs')
  }
  if (!Array.isArray(manifest.curated_catalog_ids) || !equalSets(bookIds, manifest.curated_catalog_ids)) {
    throw new Error('curated catalog IDs must equal manifest book IDs')
  }
  if (!['addition', 'replacement'].includes(manifest.release_type)) {
    throw new Error('release manifest must declare release type: addition or replacement')
  }
  if (!remote || !Array.isArray(remote.targetInventory) || remote.targetInventory.length !== 0) {
    throw new Error('immutable target prefix is not empty')
  }
  if (!remote.activePointer || !Array.isArray(remote.activeCatalogIds) || !Array.isArray(remote.activeCatalogBooks)) {
    throw new Error('release planning requires current active pointer and catalog evidence')
  }
  const [bookId] = bookIds
  const provenance = sourceProvenance(
    manifest.source_provenance,
    bookIds,
    remote.bookopsEventIds ?? [],
  )
  const active = remote.activeCatalogIds.includes(bookId)
  if (manifest.release_type === 'addition' && active) {
    throw new Error('addition release type cannot include an already active catalog ID')
  }
  if (manifest.release_type === 'replacement' && !active) {
    throw new Error('replacement release type requires an already active catalog ID')
  }

  // A caller that materializes books outside the manifest (release custody)
  // resolves their directories here, so no local path enters the manifest
  // digest and the plan survives a re-fetch into a different checkout.
  const plannedBooks = manifest.books.map((book) =>
    buildBookReleaseInventory({
      ...book,
      directory: options.resolveDirectory ? options.resolveDirectory(book) : book.directory,
      targetPrefix: manifest.target_prefix,
    }),
  )
  const finalCatalog = plannedBooks.map((book) => book.meta).sort((left, right) =>
    left.title.localeCompare(right.title),
  )
  const expectedInventory = [
    ...plannedBooks.flatMap((book) => book.entries),
    inventoryEntry(`${manifest.target_prefix}/_catalog.json`, stable({books: finalCatalog})),
    inventoryEntry(`${manifest.target_prefix}/_merged_catalog.json`, mergedCatalogContent(remote.activeCatalogBooks, finalCatalog)),
  ].sort((left, right) => left.key.localeCompare(right.key))

  const plan = {
    schema_version: 1,
    status: 'planned',
    releaseId: manifest.release_id,
    targetPrefix: manifest.target_prefix,
    frontendCommit: manifest.frontend_commit,
    releaseType: manifest.release_type,
    books: bookIds,
    bookIds,
    curatedCatalogIds: [...manifest.curated_catalog_ids].sort(),
    manifestSha256: sha256(stable(manifest)),
    pointerBefore: remote.activePointer,
    // The lock binds the pointer with book_index projected out, exactly as
    // the Worker hashes it; the full pointer would 409 once an index exists.
    pointerBeforeSha256: stablePointerSha256(remote.activePointer),
    pointerBeforeEtag: typeof remote.activePointerEtag === 'string'
      ? remote.activePointerEtag
      : null,
    activeCatalogIds: [...remote.activeCatalogIds].sort(),
    activeCatalogBooks: remote.activeCatalogBooks,
    imageManifestSha256: plannedBooks[0].imageManifestSha256,
    sourceProvenance: provenance,
    expectedInventory,
  }
  return {...plan, planSha256: releasePlanSha256(plan)}
}

export const releaseLockForPlan = (plan) => {
  if (
    !plan ||
    plan.schema_version !== 1 ||
    typeof plan.releaseId !== 'string' ||
    typeof plan.targetPrefix !== 'string' ||
    typeof plan.manifestSha256 !== 'string' ||
    typeof plan.pointerBeforeSha256 !== 'string' ||
    typeof plan.pointerBeforeEtag !== 'string' ||
    typeof plan.imageManifestSha256 !== 'string' ||
    typeof plan.planSha256 !== 'string' ||
    !plan.sourceProvenance ||
    !/^[a-f0-9]{64}$/.test(plan.manifestSha256) ||
    !/^[a-f0-9]{64}$/.test(plan.pointerBeforeSha256) ||
    !/^[a-f0-9]{64}$/.test(plan.planSha256) ||
    !/^[a-f0-9]{64}$/.test(plan.imageManifestSha256) ||
    plan.planSha256 !== releasePlanSha256(plan)
  ) throw new Error('release plan is missing its immutable lock binding')

  sourceProvenance(plan.sourceProvenance, plan.bookIds ?? plan.books, [
    plan.sourceProvenance?.event_id,
  ].filter(Boolean))

  return {
    schema_version: 1,
    release_id: plan.releaseId,
    target_prefix: plan.targetPrefix,
    manifest_sha256: plan.manifestSha256,
    pointer_before_sha256: plan.pointerBeforeSha256,
    pointer_before_etag: plan.pointerBeforeEtag,
    plan_sha256: plan.planSha256,
    source_provenance: plan.sourceProvenance,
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

const assertKnownArguments = (args) => {
  const known = new Set(['--manifest', '--output', '--worker', '--disposition'])
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (!argument.startsWith('--')) throw new Error(`unexpected argument: ${argument}`)
    if (!known.has(argument)) throw new Error(`unknown argument: ${argument}`)
    if (!args[index + 1] || args[index + 1].startsWith('--')) {
      throw new Error(`missing ${argument}`)
    }
    index += 1
  }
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

const requestJsonWithHeaders = async (url, token, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      'x-infinity-notes-release-token': token,
    },
  })
  if (!response.ok) throw new Error(`release endpoint failed: ${response.status} ${await response.text()}`)
  return {value: await response.json(), headers: response.headers}
}

const main = async () => {
  const [command, ...args] = process.argv.slice(2)
  if (!['plan', 'verify', 'activate', 'release'].includes(command)) {
    throw new Error('command must be plan, verify, activate, or release')
  }
  assertKnownArguments(args)
  const manifestPath = required(args, '--manifest')
  const outputPath = required(args, '--output')
  const worker = required(args, '--worker').replace(/\/$/, '')
  const token = process.env.INFINITY_NOTES_RELEASE_TOKEN
  if (!token) throw new Error('missing protected INFINITY_NOTES_RELEASE_TOKEN environment variable')

  if (command === 'plan') {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const [active, catalog, targetInventory] = await Promise.all([
      requestJsonWithHeaders(`${worker}/api/releases/active`, token),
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
      activePointer: active.value,
      activePointerEtag: active.headers.get('x-infinity-notes-release-pointer-etag'),
      activeCatalogIds: catalog.books.map((book) => book.id),
      activeCatalogBooks: catalog.books,
      targetInventory: targetInventory.entries,
      bookopsEventIds: bookopsEventIds(),
    })
    writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`)
    // Materialize the exact planned bytes for worker-API upload (the plan
    // itself only carries hashes). Written as a sibling sidecar so the plan
    // format and its lock binding stay untouched.
    const inventories = manifest.books.map((book) =>
      buildBookReleaseInventory({...book, targetPrefix: manifest.target_prefix}),
    )
    const toFile = (payload) => ({
      key: payload.key,
      content_base64: (Buffer.isBuffer(payload.content)
        ? payload.content
        : Buffer.from(payload.content, 'utf8')
      ).toString('base64'),
    })
    const finalCatalog = inventories
      .map((inventory) => inventory.meta)
      .sort((left, right) => left.title.localeCompare(right.title))
    const uploadFiles = [
      ...inventories.flatMap((inventory) => inventory.payloads.map(toFile)),
      toFile({key: `${manifest.target_prefix}/_catalog.json`, content: stable({books: finalCatalog})}),
      toFile({key: `${manifest.target_prefix}/_merged_catalog.json`, content: mergedCatalogContent(catalog.books, finalCatalog)}),
    ]
    writeFileSync(
      `${outputPath.replace(/\.json$/u, '')}.upload.json`,
      `${JSON.stringify({release_id: manifest.release_id, files: uploadFiles}, null, 2)}\n`,
    )
    await requestJson(`${worker}/api/releases/lock/acquire`, token, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(releaseLockForPlan(plan)),
    })
    return
  }

  const plan = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const lock = releaseLockForPlan(plan)
  if (command === 'verify') {
    await requestJson(`${worker}/api/releases/lock/assert`, token, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(lock),
    })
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
    const pointer = {
      ...plan.pointerBefore,
      layers: [
        ...plan.pointerBefore.layers,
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
      body: JSON.stringify({pointer, lock}),
    })
    return
  }

  if (plan.status !== 'verified' && plan.status !== 'rollback-verified') {
    throw new Error('release plan requires a verified closure disposition')
  }
  const disposition = required(args, '--disposition')
  if (
    (disposition === 'live-verified' && plan.status !== 'verified') ||
    (disposition === 'rollback-verified' && plan.status !== 'rollback-verified') ||
    !['live-verified', 'rollback-verified'].includes(disposition)
  ) throw new Error('release plan closure disposition does not match its verified state')
  await requestJson(`${worker}/api/releases/lock/release`, token, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      lock,
      closure: {disposition, plan_sha256: lock.plan_sha256},
    }),
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
