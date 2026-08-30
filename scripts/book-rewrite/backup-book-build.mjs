#!/usr/bin/env node
// ABOUTME: Backs up each book's derived authoring artifacts to R2 as one archive per book.
// ABOUTME: Licensed source text under source-private/ is excluded and never leaves the machine.
//
// Why this exists. Book content lives under examples/, which .gitignore excludes
// by design, and a release uploads only notes/ and its derived indexes. So the
// authoring artifacts - ledgers, manifests, skeletons, decoder records - existed
// in exactly one place: the working directory that produced them. On 2026-08-23 a
// git worktree removal deleted 31 books' artifacts permanently; git had nothing to
// restore because ignored files are never staged.
//
// This backs up every local book, released or not, because the books at risk are
// the ones that have NOT been released yet. It deliberately does not run inside the
// release wave: coupling it there would protect only books that reach a release, and
// would perturb the immutable plan's expected inventory and its plan_sha256.
//
// source-private/ is excluded. It is the licensed source copy, it is re-obtainable,
// and the source manifests state that redistributing the source itself is not
// permitted. The derived artifacts do quote the source in places - a claim ledger's
// canonical_claim can be near-verbatim - so this writes to a private bucket prefix
// that no worker route reads, not to a git remote.
//
// Usage:
//   node scripts/book-rewrite/backup-book-build.mjs list <book-id>
//   node scripts/book-rewrite/backup-book-build.mjs backup <book-id>...
//   node scripts/book-rewrite/backup-book-build.mjs backup --all
//   node scripts/book-rewrite/backup-book-build.mjs restore <book-id>
import {existsSync, mkdtempSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'

const BUCKET = 'carto-captures'
const PREFIX = 'infinity-notes/book-build'
const EXCLUDED_ROOTS = new Set(['source-private'])

const walk = (directory, relativeDirectory = '') =>
  readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name
    if (relativeDirectory === '' && EXCLUDED_ROOTS.has(entry.name)) return []
    if (entry.isDirectory()) return walk(join(directory, entry.name), relativePath)
    return entry.isFile() ? [relativePath] : []
  })

/** Paths under a book's book-build/ that belong in its backup, relative to book-build/. */
export const backupPaths = (bookDirectory) => {
  const build = join(bookDirectory, 'book-build')
  if (!existsSync(build)) return []
  return walk(build).sort()
}

const archiveKey = (bookId) => `${PREFIX}/${bookId}.tar.gz`

const run = (command, args) => {
  const result = spawnSync(command, args, {encoding: 'utf8'})
  if (result.status !== 0) {
    throw new Error(`${command} failed: ${(result.stderr || result.stdout || '').trim().slice(0, 400)}`)
  }
  return result.stdout
}

const backupBook = (bookId) => {
  const directory = join('examples', bookId)
  const paths = backupPaths(directory)
  if (paths.length === 0) return {bookId, skipped: 'no book-build/'}
  const scratch = mkdtempSync(join(tmpdir(), 'infinity-bb-'))
  const listFile = join(scratch, 'paths.txt')
  const archive = join(scratch, `${bookId}.tar.gz`)
  writeFileSync(listFile, `${paths.join('\n')}\n`)
  run('tar', ['czf', archive, '-C', join(directory, 'book-build'), '-T', listFile])
  run('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${archiveKey(bookId)}`,
    '--file', archive, '--remote'])
  return {bookId, files: paths.length}
}

const restoreBook = (bookId) => {
  const destination = join('examples', bookId, 'book-build')
  const scratch = mkdtempSync(join(tmpdir(), 'infinity-bb-restore-'))
  const archive = join(scratch, `${bookId}.tar.gz`)
  run('npx', ['wrangler', 'r2', 'object', 'get', `${BUCKET}/${archiveKey(bookId)}`,
    '--file', archive, '--remote'])
  mkdirSync(destination, {recursive: true})
  run('tar', ['xzf', archive, '-C', destination])
  return {bookId, restoredTo: destination}
}

const localBooks = () =>
  readdirSync('examples', {withFileTypes: true})
    .filter((entry) => entry.isDirectory() && existsSync(join('examples', entry.name, 'book-build')))
    .map((entry) => entry.name)
    .sort()

const main = () => {
  const [command, ...rest] = process.argv.slice(2)
  if (command === 'list') {
    for (const path of backupPaths(join('examples', rest[0]))) console.log(path)
    return 0
  }
  if (command === 'backup') {
    const books = rest.includes('--all') ? localBooks() : rest
    if (books.length === 0) throw new Error('name at least one book, or pass --all')
    let failed = 0
    for (const bookId of books) {
      try {
        const result = backupBook(bookId)
        console.log(result.skipped ? `  skip ${bookId}: ${result.skipped}` : `  ok   ${bookId} (${result.files} files)`)
      } catch (error) {
        failed += 1
        console.log(`  FAIL ${bookId}: ${error.message.slice(0, 160)}`)
      }
    }
    console.log(`${books.length} book(s), ${failed} failed`)
    return failed === 0 ? 0 : 1
  }
  if (command === 'restore') {
    console.log(JSON.stringify(restoreBook(rest[0])))
    return 0
  }
  console.log(new URL(import.meta.url).pathname)
  return 2
}

if (process.argv[1] && process.argv[1].endsWith('backup-book-build.mjs')) {
  process.exit(main())
}
