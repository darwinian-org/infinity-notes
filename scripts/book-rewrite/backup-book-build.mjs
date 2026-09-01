#!/usr/bin/env node
// ABOUTME: Backs up each book's derived authoring artifacts to R2 as one archive per book.
// ABOUTME: Licensed source text and private source illustrations are excluded and never leave the machine.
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
// source-private/ and visual-private/ are excluded. They are licensed source
// copies, are re-obtainable, and the source manifests may restrict them to the
// local/iCloud workspace. The derived artifacts still quote the source in places - a claim
// ledger's canonical_claim can be near-verbatim - so where these archives land
// matters, and the destination is not a detail to be assumed.
//
// The bucket that serves published notes, carto-captures, has a public r2.dev
// binding that exposes EVERY key in it: a release note answers 200 on that URL.
// "No worker route reads this prefix" is therefore not the same as private, and
// an earlier revision of this script relied on exactly that mistaken inference.
// So the destination is never defaulted; it is named explicitly, and before any
// upload the run proves the bucket is unreachable from its public URL by writing
// a canary and fetching it. Configuration is not evidence.
//
// Env:
//   INFINITY_NOTES_BACKUP_BUCKET      required; the destination bucket
//   INFINITY_NOTES_BACKUP_PUBLIC_URL  optional; that bucket's public r2.dev URL,
//                                     probed with a canary. Without it the run
//                                     refuses, because absence of a URL is not
//                                     proof that none exists.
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

const PREFIX = 'infinity-notes/book-build'
const EXCLUDED_ROOTS = new Set(['source-private', 'visual-private'])

const bucketName = () => {
  const bucket = process.env.INFINITY_NOTES_BACKUP_BUCKET
  if (!bucket) {
    throw new Error(
      'set INFINITY_NOTES_BACKUP_BUCKET. Do not point it at carto-captures: that bucket ' +
        'has a public r2.dev binding and every key in it is world-readable.',
    )
  }
  return bucket
}

/**
 * Refuse a bucket that Cloudflare reports as publicly served.
 *
 * A bucket with no public URL has nothing for the canary to fetch, so "no URL"
 * would otherwise be taken on trust - the same unverified inference that made
 * carto-captures look private. This reads the binding state instead.
 */
export const assertNoPublicBinding = ({bucket, devUrl, domains}) => {
  if (/public access is enabled/i.test(devUrl)) {
    throw new Error(`${bucket}: r2.dev public access is enabled. ${devUrl.trim()}`)
  }
  if (!/no custom domains/i.test(domains)) {
    throw new Error(`${bucket}: a custom domain is attached, which serves the bucket publicly.`)
  }
}

/** Refuse the run unless a canary proved the destination is not publicly readable. */
export const assertBucketPrivate = ({canaryStatus, bucket}) => {
  if (canaryStatus === 200) {
    throw new Error(
      `${bucket} is publicly readable: the canary object answered 200 on its public URL. ` +
        'These archives quote source text; pick a bucket with no public binding.',
    )
  }
}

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
  run('npx', ['wrangler', 'r2', 'object', 'put', `${bucketName()}/${archiveKey(bookId)}`,
    '--file', archive, '--remote'])
  return {bookId, files: paths.length}
}

const restoreBook = (bookId) => {
  const destination = join('examples', bookId, 'book-build')
  const scratch = mkdtempSync(join(tmpdir(), 'infinity-bb-restore-'))
  const archive = join(scratch, `${bookId}.tar.gz`)
  run('npx', ['wrangler', 'r2', 'object', 'get', `${bucketName()}/${archiveKey(bookId)}`,
    '--file', archive, '--remote'])
  mkdirSync(destination, {recursive: true})
  run('tar', ['xzf', archive, '-C', destination])
  return {bookId, restoredTo: destination}
}

/** Write a canary, fetch it over the bucket's public URL, delete it, and judge. */
const probeBucketIsPrivate = () => {
  const bucket = bucketName()
  const publicUrl = process.env.INFINITY_NOTES_BACKUP_PUBLIC_URL
  if (!publicUrl) {
    // No URL given: ask Cloudflare what it actually serves rather than assuming.
    assertNoPublicBinding({
      bucket,
      devUrl: run('npx', ['wrangler', 'r2', 'bucket', 'dev-url', 'get', bucket]),
      domains: run('npx', ['wrangler', 'r2', 'bucket', 'domain', 'list', bucket]),
    })
    console.log(`  binding check: ${bucket} has no r2.dev access and no custom domain`)
    return
  }
  const key = `${PREFIX}/.canary`
  const scratch = mkdtempSync(join(tmpdir(), 'infinity-canary-'))
  const file = join(scratch, 'canary.txt')
  writeFileSync(file, 'infinity-notes backup canary\n')
  run('npx', ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', file, '--remote'])
  const probe = spawnSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '25',
    `${publicUrl.replace(/\/$/, '')}/${key}`], {encoding: 'utf8'})
  run('npx', ['wrangler', 'r2', 'object', 'delete', `${bucket}/${key}`, '--remote'])
  assertBucketPrivate({canaryStatus: Number(probe.stdout.trim()), bucket})
  console.log(`  canary: ${bucket} is not publicly reachable (${probe.stdout.trim()})`)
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
    probeBucketIsPrivate()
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
