import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync, mkdirSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import test from 'node:test'
import {buildReleasePlan, releaseLockForPlan, verifyReleaseInventory} from './release-wave.mjs'
import {buildBookIndex, parseNote} from '../../packages/note-processor/dist/index.js'

const makeBook = () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-release-wave-'))
  mkdirSync(join(directory, 'notes', 'concepts'), {recursive: true})
  mkdirSync(join(directory, 'assets'), {recursive: true})
  mkdirSync(join(directory, 'book-build'), {recursive: true})
  writeFileSync(join(directory, 'meta.json'), JSON.stringify({
    id: 'bayesians-versus-frequentists',
    title: 'Bayesians Versus Frequentists',
    authors: [],
    description: 'A formal pilot',
  }))
  writeFileSync(join(directory, 'notes', 'About.md'), '# About\n')
  writeFileSync(join(directory, 'notes', 'Welcome.md'), '# Welcome\n\n$P(H\\mid D)$\n')
  writeFileSync(join(directory, 'notes', 'concepts', 'Prior.md'), '# Prior\n')
  const asset = '<svg xmlns="http://www.w3.org/2000/svg"><title>Bayesian update</title></svg>\n'
  writeFileSync(join(directory, 'assets', 'bayesian-update.svg'), asset)
  writeFileSync(join(directory, 'book-build', 'image-manifest.json'), JSON.stringify({
    schema_version: 1,
    files: [{
      path: 'bayesian-update.svg',
      publishable: true,
      sha256: createHash('sha256').update(asset).digest('hex'),
      mime: 'image/svg+xml',
    }],
  }))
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
  release_type: 'addition',
  curated_catalog_ids: ['bayesians-versus-frequentists'],
  books: [{id: 'bayesians-versus-frequentists', directory}],
  source_provenance: {
    kind: 'walgit',
    slug: 'bayesians-versus-frequentists',
    sha: 'c'.repeat(40),
    packet_sha256: 'd'.repeat(64),
  },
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
    activeCatalogBooks: [{id: 'power-law', title: 'The Power Law'}],
    targetInventory: [],
  })

  assert.equal(plan.status, 'planned')
  assert.equal(plan.books.length, 1)
  assert.equal(plan.releaseType, 'addition')
  assert.equal(plan.expectedInventory.length, 14)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_merged_catalog.json')), true)
  assert.deepEqual(plan.pointerBefore, pointer)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_previews.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_notes/Welcome.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_search_index.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_asset-manifest.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/_upload-pending-prune.json')), true)
  assert.equal(plan.expectedInventory.some((entry) => entry.key.endsWith('/assets/bayesian-update.svg')), true)
})

test('buildReleasePlan derives indexes in the lexical R2 key order and includes publisher sidecars', () => {
  const directory = makeBook()
  const plan = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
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
  const expectedAssetManifest = `${JSON.stringify({
    schema_version: 1,
    files: [{
      path: 'bayesian-update.svg',
      sha256: createHash('sha256').update(readFileSync(join(directory, 'assets', 'bayesian-update.svg'))).digest('hex'),
      mime: 'image/svg+xml',
    }],
  })}\n`

  assert.deepEqual(entries.get(`${prefix}/_previews.json`), {
    key: `${prefix}/_previews.json`,
    ...expectedPreview,
  })
  assert.deepEqual(entries.get(`${prefix}/_asset-manifest.json`), {
    key: `${prefix}/_asset-manifest.json`,
    bytes: Buffer.byteLength(expectedAssetManifest),
    sha256: createHash('sha256').update(expectedAssetManifest).digest('hex'),
  })
  assert.deepEqual(entries.get(`${prefix}/_upload-pending-prune.json`), {
    key: `${prefix}/_upload-pending-prune.json`,
    bytes: 59,
    sha256: '22749f5ad9e59d3b28d441a085471a48752e8b8a5c8ca7b86d644a7b29bf4656',
  })
})

test('buildReleasePlan binds metadata after the Worker adds the derived note count', () => {
  const directory = makeBook()
  const plan = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })
  const prefix = 'infinity-notes/releases/2026-08-05-bayes-pilot/books/bayesians-versus-frequentists'
  const sourceMeta = JSON.parse(readFileSync(join(directory, 'meta.json'), 'utf8'))
  const expected = JSON.stringify({...sourceMeta, noteCount: 3})

  assert.deepEqual(
    plan.expectedInventory.find((entry) => entry.key === `${prefix}/meta.json`),
    {
      key: `${prefix}/meta.json`,
      bytes: Buffer.byteLength(expected),
      sha256: createHash('sha256').update(expected).digest('hex'),
    },
  )
})

test('buildReleasePlan uses the canonical book-build image manifest and never falls back to root', () => {
  const directory = makeBook()
  const plan = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })
  const prefix = 'infinity-notes/releases/2026-08-05-bayes-pilot/books/bayesians-versus-frequentists'
  const asset = readFileSync(join(directory, 'assets', 'bayesian-update.svg'))

  assert.deepEqual(
    plan.expectedInventory.find((entry) => entry.key === `${prefix}/assets/bayesian-update.svg`),
    {
      key: `${prefix}/assets/bayesian-update.svg`,
      bytes: asset.length,
      sha256: createHash('sha256').update(asset).digest('hex'),
    },
  )
  assert.equal(
    plan.imageManifestSha256,
    createHash('sha256').update(readFileSync(join(directory, 'book-build', 'image-manifest.json'))).digest('hex'),
  )
})

test('buildReleasePlan binds the full canonical image manifest, including rights-only changes', () => {
  const directory = makeBook()
  const first = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })
  const manifestPath = join(directory, 'book-build', 'image-manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.files[0].rights_basis = 'editorial-license-v2'
  writeFileSync(manifestPath, JSON.stringify(manifest))
  const second = buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })

  assert.notEqual(first.imageManifestSha256, second.imageManifestSha256)
})

test('buildReleasePlan rejects a root-only image manifest', () => {
  const directory = makeBook()
  unlinkSync(join(directory, 'book-build', 'image-manifest.json'))

  assert.throws(
    () => buildReleasePlan(manifestFor(directory), {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /canonical image manifest/,
  )
})

test('buildReleasePlan requires a declared release type for its single book', () => {
  const manifest = manifestFor(makeBook())
  delete manifest.release_type

  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /release type/,
  )
})

test('buildReleasePlan requires exactly one valid source provenance record', () => {
  const directory = makeBook()
  const missing = manifestFor(directory)
  delete missing.source_provenance
  assert.throws(
    () => buildReleasePlan(missing, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /source provenance/i,
  )

  for (const source_provenance of [
    {kind: 'walgit', slug: '../book', sha: 'c'.repeat(40), packet_sha256: 'd'.repeat(64)},
    {kind: 'walgit', slug: 'other-book', sha: 'c'.repeat(12), packet_sha256: 'd'.repeat(64)},
    {kind: 'walgit', slug: 'other-book', sha: 'c'.repeat(40), packet_sha256: 'short'},
    {kind: 'walgit', slug: 'other-book', sha: 'c'.repeat(40), packet_sha256: 'd'.repeat(64), token: 'forbidden'},
  ]) {
    assert.throws(
      () => buildReleasePlan({...manifestFor(directory), source_provenance}, {
        activePointer: pointer,
        activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
      }),
      /source provenance/i,
    )
  }
})

test('buildReleasePlan accepts break-glass only for a pre-existing BookOps event', () => {
  const directory = makeBook()
  const eventId = 'e'.repeat(64)
  const manifest = {
    ...manifestFor(directory),
    source_provenance: {kind: 'break-glass', reason: 'Recover the verified publication path.', event_id: eventId},
  }
  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
      bookopsEventIds: [],
    }),
    /break-glass.*BookOps event/i,
  )
  const plan = buildReleasePlan(manifest, {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    bookopsEventIds: [eventId],
  })
  assert.deepEqual(plan.sourceProvenance, manifest.source_provenance)
})

test('buildReleasePlan accepts an active ID only as an explicit replacement', () => {
  const directory = makeBook()
  const manifest = {...manifestFor(directory), release_type: 'replacement'}

  const plan = buildReleasePlan(manifest, {
    activePointer: pointer,
    activeCatalogIds: ['bayesians-versus-frequentists'],
    activeCatalogBooks: [{id: 'bayesians-versus-frequentists', title: 'Bayesians versus Frequentists'}],
    targetInventory: [],
  })

  assert.equal(plan.releaseType, 'replacement')
})

test('buildReleasePlan rejects release intent that disagrees with catalog state', () => {
  const directory = makeBook()
  const manifest = manifestFor(directory)

  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: ['bayesians-versus-frequentists'],
      activeCatalogBooks: [{id: 'bayesians-versus-frequentists', title: 'Bayesians versus Frequentists'}],
      targetInventory: [],
    }),
    /addition.*already active/,
  )
  assert.throws(
    () => buildReleasePlan({...manifest, release_type: 'replacement'}, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /replacement.*active/,
  )
})

test('buildReleasePlan rejects multiple books in one immutable release manifest', () => {
  const manifest = manifestFor(makeBook())
  manifest.books.push({id: 'another-book', directory: manifest.books[0].directory})
  manifest.curated_catalog_ids.push('another-book')

  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /exactly one book/,
  )
})

test('buildReleasePlan rejects a mixed curation, reused target, or unsafe catalog mutation', () => {
  const directory = makeBook()
  const manifest = manifestFor(directory)

  assert.throws(
    () => buildReleasePlan({...manifest, curated_catalog_ids: ['different-id']}, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
    }),
    /curated catalog IDs must equal manifest book IDs/,
  )
  assert.throws(
    () => buildReleasePlan(manifest, {
      activePointer: pointer,
      activeCatalogIds: [],
activeCatalogBooks: [],targetInventory: [{key: 'infinity-notes/releases/old-object', bytes: 1, sha256: 'a'.repeat(64)}],
    }),
    /immutable target prefix is not empty/,
  )
})

test('release-wave refuses a token passed through CLI arguments without echoing it', () => {
  const script = join(process.cwd(), 'scripts', 'book-rewrite', 'release-wave.mjs')
  const result = spawnSync(process.execPath, [script, 'plan', '--token', 'not-for-logs'], {
    encoding: 'utf8',
    env: {...process.env, INFINITY_NOTES_RELEASE_TOKEN: ''},
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /unknown argument: --token/)
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /not-for-logs/)
})

test('release-wave requires its protected environment credential before remote planning', () => {
  const directory = makeBook()
  const manifestPath = join(directory, 'release-manifest.json')
  const outputPath = join(directory, 'release-plan.json')
  writeFileSync(manifestPath, JSON.stringify(manifestFor(directory)))
  const script = join(process.cwd(), 'scripts', 'book-rewrite', 'release-wave.mjs')
  const result = spawnSync(process.execPath, [
    script,
    'plan',
    '--manifest', manifestPath,
    '--output', outputPath,
    '--worker', 'https://release-worker.invalid',
  ], {
    encoding: 'utf8',
    env: {...process.env, INFINITY_NOTES_RELEASE_TOKEN: ''},
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /INFINITY_NOTES_RELEASE_TOKEN/)
})

test('release-wave rejects an incomplete plan before it can release the publication lock', () => {
  const directory = makeBook()
  const planPath = join(directory, 'release-plan.json')
  const outputPath = join(directory, 'release-output.json')
  writeFileSync(planPath, JSON.stringify(buildReleasePlan(manifestFor(directory), {
    activePointer: pointer,
    activePointerEtag: 'pointer-etag-v1',
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })))
  const script = join(process.cwd(), 'scripts', 'book-rewrite', 'release-wave.mjs')
  const result = spawnSync(process.execPath, [
    script,
    'release',
    '--manifest', planPath,
    '--output', outputPath,
    '--worker', 'https://release-worker.invalid',
  ], {
    encoding: 'utf8',
    env: {...process.env, INFINITY_NOTES_RELEASE_TOKEN: 'release-token'},
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /verified closure disposition/)
  assert.doesNotMatch(result.stderr, /fetch failed/)
})

test('verifyReleaseInventory requires exact remote parity before activation', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })

  assert.doesNotThrow(() => verifyReleaseInventory(plan, plan.expectedInventory))
  assert.throws(
    () => verifyReleaseInventory(plan, plan.expectedInventory.slice(1)),
    /release inventory does not match the planned inventory/,
  )
})

test('releaseLockForPlan binds an immutable plan to its exact active-pointer version', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activePointerEtag: 'pointer-etag-v1',
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })

  assert.deepEqual(releaseLockForPlan(plan), {
    schema_version: 1,
    release_id: plan.releaseId,
    target_prefix: plan.targetPrefix,
    manifest_sha256: plan.manifestSha256,
    pointer_before_sha256: plan.pointerBeforeSha256,
    pointer_before_etag: 'pointer-etag-v1',
    plan_sha256: plan.planSha256,
    source_provenance: plan.sourceProvenance,
  })
})

test('releaseLockForPlan rejects provenance drift after planning', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activePointerEtag: 'pointer-etag-v1',
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })
  assert.throws(
    () => releaseLockForPlan({
      ...plan,
      sourceProvenance: {...plan.sourceProvenance, sha: 'f'.repeat(40)},
    }),
    /immutable lock binding/i,
  )
})

test('releaseLockForPlan rejects a persisted plan whose immutable payload was changed', () => {
  const plan = buildReleasePlan(manifestFor(makeBook()), {
    activePointer: pointer,
    activePointerEtag: 'pointer-etag-v1',
    activeCatalogIds: [],
activeCatalogBooks: [],
    targetInventory: [],
  })

  assert.throws(
    () => releaseLockForPlan({...plan, targetPrefix: 'infinity-notes/releases/tampered/books'}),
    /immutable lock binding/,
  )
})

test('buildReleasePlan resolves book directories outside the manifest so the plan digest survives a re-fetch', () => {
  const first = makeBook()
  const second = makeBook()
  const manifest = {...manifestFor(first), books: [{id: 'bayesians-versus-frequentists'}]}
  const remote = {activePointer: pointer, activeCatalogIds: ['power-law'],
    activeCatalogBooks: [{id: 'power-law', title: 'The Power Law'}], targetInventory: []}
  const planFirst = buildReleasePlan(manifest, remote, {resolveDirectory: () => first})
  const planSecond = buildReleasePlan(manifest, remote, {resolveDirectory: () => second})
  assert.equal(planFirst.planSha256, planSecond.planSha256)
  assert.equal(planFirst.manifestSha256, planSecond.manifestSha256)
  assert.ok(planFirst.expectedInventory.some((entry) => entry.key.endsWith('/notes/Welcome.md')))
  assert.throws(() => buildReleasePlan(manifest, remote), /invalid book/)
})

test('buildReleasePlan accepts a preservation provenance with exactly its keys for the manifest book', () => {
  const directory = makeBook()
  const manifest = manifestFor(directory)
  const slug = manifest.books[0].id
  const provenance = {kind: 'walgit-preservation', slug, sha: 'c'.repeat(40), record_sha256: 'e'.repeat(64)}
  const plan = buildReleasePlan({...manifest, source_provenance: provenance}, {activePointer: pointer, activeCatalogIds: [], activeCatalogBooks: [], targetInventory: []})
  assert.deepEqual(plan.sourceProvenance, provenance)
  for (const bad of [
    {...provenance, packet_sha256: 'd'.repeat(64)},
    {kind: 'walgit-preservation', slug: 'other-book-entirely', sha: 'c'.repeat(40), record_sha256: 'e'.repeat(64)},
    {kind: 'walgit-preservation', slug, sha: 'c'.repeat(40)},
    {kind: 'walgit-preservation', slug, sha: 'c'.repeat(40), record_sha256: 'short'},
  ]) {
    assert.throws(
      () => buildReleasePlan({...manifest, source_provenance: bad}, {activePointer: pointer, activeCatalogIds: [], activeCatalogBooks: [], targetInventory: []}),
      /source provenance/i,
    )
  }
})
