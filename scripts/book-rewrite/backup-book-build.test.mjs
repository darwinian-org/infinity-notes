// ABOUTME: Tests for the book-build backup path selection.
// ABOUTME: The critical property is that licensed source text never leaves the machine.
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {backupPaths, assertBucketPrivate, assertNoPublicBinding} from './backup-book-build.mjs'

const makeBook = () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-backup-'))
  const build = join(directory, 'book-build')
  mkdirSync(join(build, 'sections'), {recursive: true})
  mkdirSync(join(build, 'reviews'), {recursive: true})
  mkdirSync(join(build, 'source-private'), {recursive: true})
  mkdirSync(join(build, 'visual-private'), {recursive: true})
  writeFileSync(join(build, 'coverage-ledger.json'), '{}')
  writeFileSync(join(build, 'claim-ledger.json'), '{}')
  writeFileSync(join(build, 'sections', 'concepts-01.json'), '{}')
  writeFileSync(join(build, 'reviews', 'packet.json'), '{}')
  writeFileSync(join(build, 'source-private', '01-chapter.md'), 'licensed source text')
  writeFileSync(join(build, 'visual-private', '01-source-figure.jpg'), 'licensed source illustration')
  return directory
}

test('collects the derived authoring artifacts, including nested directories', () => {
  const paths = backupPaths(makeBook())
  assert.deepEqual(paths, [
    'claim-ledger.json',
    'coverage-ledger.json',
    'reviews/packet.json',
    'sections/concepts-01.json',
  ])
})

test('never collects licensed source text', () => {
  const paths = backupPaths(makeBook())
  assert.equal(
    paths.some((path) => path.split('/')[0] === 'source-private'),
    false,
    'source-private must never reach the backup',
  )
})

test('never collects private source illustrations', () => {
  const paths = backupPaths(makeBook())
  assert.equal(
    paths.some((path) => path.split('/')[0] === 'visual-private'),
    false,
    'visual-private must never reach the backup',
  )
})

test('a book with no book-build directory yields nothing rather than throwing', () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-backup-empty-'))
  assert.deepEqual(backupPaths(directory), [])
})

test('refuses to upload when the canary proved the bucket is publicly readable', () => {
  assert.throws(
    () => assertBucketPrivate({canaryStatus: 200, bucket: 'carto-captures'}),
    /publicly readable/,
    'a reachable canary must stop the run',
  )
})

test('proceeds when the canary is not publicly reachable', () => {
  assert.doesNotThrow(() => assertBucketPrivate({canaryStatus: 404, bucket: 'private-bucket'}))
})

test('rejects a bucket whose r2.dev public access is enabled', () => {
  assert.throws(
    () => assertNoPublicBinding({
      bucket: 'carto-captures',
      devUrl: "Public access is enabled at 'https://pub-abc.r2.dev'.",
      domains: 'There are no custom domains connected to this bucket.',
    }),
    /public access is enabled/i,
  )
})

test('rejects a bucket that has a custom domain attached', () => {
  assert.throws(
    () => assertNoPublicBinding({
      bucket: 'somewhere',
      devUrl: 'Public access via the r2.dev URL is disabled.',
      domains: 'domain: files.example.com  status: active',
    }),
    /custom domain/i,
  )
})

test('accepts a bucket with no r2.dev access and no custom domain', () => {
  assert.doesNotThrow(() => assertNoPublicBinding({
    bucket: 'infinity-notes-book-build',
    devUrl: 'Public access via the r2.dev URL is disabled.',
    domains: 'There are no custom domains connected to this bucket.',
  }))
})
