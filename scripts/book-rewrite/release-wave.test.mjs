import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {buildReleasePlan, verifyReleaseInventory} from './release-wave.mjs'
import {buildBookIndex, parseNote} from '../../packages/note-processor/dist/index.js'

const makeBook = () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-release-wave-'))
  mkdirSync(join(directory, 'notes', 'concepts'), {recursive: true})
  writeFileSync(join(directory, 'meta.json'), JSON.stringify({
    id: 'bayesians-versus-frequentists',
    title: 'Bayesians Versus Frequentists',
    authors: [],
    description: 'A formal pilot',
  }))
  writeFileSync(join(directory, 'notes', 'About.md'), '# About\n')
  writeFileSync(join(directory, 'notes', 'Welcome.md'), '# Welcome\n\n$P(H\\mid D)$\n')
  writeFileSync(join(directory, 'notes', 'concepts', 'Prior.md'), '# Prior\n')
  writeFileSync(join(directory, 'image-manifest.json'), JSON.stringify({
    schema_version: 1,
    files: [],
  }))
  return directory
}

const manifestFor = (directory) => ({
  schema_version: 1,
  release_id: '2026-08-05-bayes-pilot',
  target_prefix: 'infinity-notes/releases/2026-08-05-bayes-pilot/books',
  frontend_commit: 'a'.repeat(40),
  curated_catalog_ids: ['bayesians-versus-frequentists'],
  books: [{id: 'bayesians-versus-frequentists', directory}],
})

const pointer = {
  schema_version: 1,
  base_prefix: 'infinity-notes/books',
  layers: [],
}

test('buildReleasePlan binds one inactive book to its exact local inventory', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activeCatalogIds: ['power-law'],
    targetInventory: [],
  })

  assert.equal(plan.status, 'planned')
  assert.equal(plan.books.length, 1)
  assert.equal(plan.expectedInventory.length, 12)
  assert.deepEqual(plan.pointerBefore, pointer)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_previews.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_notes/Welcome.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_search_index.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_asset-manifest.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_upload-pending-prune.json')), true)
})

test('buildReleasePlan derives indexes in the lexical R2 key order and includes publisher sidecars', () => {
  const directory = makeBook()
  const plan = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
    targetInventory: [],
  })
  const prefix = 'infinity-notes/releases/2026-08-05-bayes-pilot/books/bayesians-versus-frequentists'
  const entries = new Map(plan.expectedInventory.map((entry) => [entry.key, entry]))
  const rawNotes = ['About', 'Welcome', 'concepts/Prior'].map((path) =>
    parseNote(path, readFileSync(join(directory, 'notes', `${path}.md`), 'utf8')),
  )
  const expectedPreviews = JSON.stringify(buildBookIndex(rawNotes).previews)
  const expectedPreview = {
    bytes: Buffer.byteLength(expectedPreviews),
    sha256: createHash('sha256').update(expectedPreviews).digest('hex'),
  }

  assert.deepEqual(entries.get(`${prefix}/_previews.json`), {
    key: `${prefix}/_previews.json`,
    ...expectedPreview,
  })
  assert.deepEqual(entries.get(`${prefix}/_asset-manifest.json`), {
    key: `${prefix}/_asset-manifest.json`,
    bytes: 32,
    sha256: '82e65208236da0cefc69e31daf91a1f8196f571401f8fa5e0d0a550d51967be9',
  })
  assert.deepEqual(entries.get(`${prefix}/_upload-pending-prune.json`), {
    key: `${prefix}/_upload-pending-prune.json`,
    bytes: 59,
    sha256: '22749f5ad9e59d3b28d441a085471a48752e8b8a5c8ca7b86d644a7b29bf4656',
  })
})

test('buildReleasePlan rejects any mixed, already-live, or nonempty immutable target', () => {
  const directory = makeBook()
  const manifest = manifestFor(directory)

  assert.throws(
    () => buildReleasePlan({...manifest, curated_catalog_ids: ['different-id']}, {
      activePointer: pointer,
      activeCatalogIds: [],
      targetInventory: [],
    }),
    /curated catalog IDs must equal manifest book IDs/,
  )
  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: ['bayesians-versus-frequentists'],
      targetInventory: [],
    }),
    /already active/,
  )
  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: [],
      targetInventory: [{key: 'infinity-notes/releases/old-object', bytes: 1, sha256: 'a'.repeat(64)}],
    }),
    /immutable target prefix is not empty/,
  )
})

test('verifyReleaseInventory requires exact remote parity before activation', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activeCatalogIds: [],
    targetInventory: [],
  })

  assert.doesNotThrow(() => verifyReleaseInventory(plan, plan.expectedInventory))
  assert.throws(
    () => verifyReleaseInventory(plan, plan.expectedInventory.slice(1)),
    /release inventory does not match the planned inventory/,
  )
})
