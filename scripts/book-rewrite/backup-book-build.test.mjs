// ABOUTME: Tests for the book-build backup path selection.
// ABOUTME: The critical property is that licensed source text never leaves the machine.
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {backupPaths} from './backup-book-build.mjs'

const makeBook = () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-backup-'))
  const build = join(directory, 'book-build')
  mkdirSync(join(build, 'sections'), {recursive: true})
  mkdirSync(join(build, 'reviews'), {recursive: true})
  mkdirSync(join(build, 'source-private'), {recursive: true})
  writeFileSync(join(build, 'coverage-ledger.json'), '{}')
  writeFileSync(join(build, 'claim-ledger.json'), '{}')
  writeFileSync(join(build, 'sections', 'concepts-01.json'), '{}')
  writeFileSync(join(build, 'reviews', 'packet.json'), '{}')
  writeFileSync(join(build, 'source-private', '01-chapter.md'), 'licensed source text')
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

test('a book with no book-build directory yields nothing rather than throwing', () => {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-backup-empty-'))
  assert.deepEqual(backupPaths(directory), [])
})
