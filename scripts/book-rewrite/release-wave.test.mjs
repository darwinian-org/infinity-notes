import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {buildReleasePlan, verifyReleaseInventory} from './release-wave.mjs'

const makeBook = () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-release-wave-'))
  mkdirSync(join(directory, 'notes', 'concepts'), {recursive: true})
  writeFileSync(join(directory, 'meta.json'), JSON.stringify({
    id: 'bayesians-versus-frequentists',
    title: 'Bayesians Versus Frequentists',
    authors: [],
    description: 'A formal pilot',
  }))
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
  assert.equal(plan.expectedInventory.length, 8)
  assert.deepEqual(plan.pointerBefore, pointer)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_previews.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_notes/Welcome.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_search_index.json')), true)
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
