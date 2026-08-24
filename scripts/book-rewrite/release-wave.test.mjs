import test from 'node:test'
import assert from 'node:assert/strict'
import {chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {main, validateCompatibilityInput} from './release-wave.mjs'

const planInput = {schema_version: 1, release_id: 'release-1', release_type: 'addition', book_id: 'book-a',
  target_prefix: 'books/_releases/release-1/books', manifest_sha256: 'a'.repeat(64),
  entries: [{key: 'books/_releases/release-1/books/book-a/meta.json', bytes: 2, sha256: 'b'.repeat(64)}]}

test('compatibility wrapper validates reviewed input without accepting a directory as identity', () => {
  const root = mkdtempSync(join(tmpdir(), 'release-wave-wrapper-'))
  try {
    const input = join(root, 'plan.json')
    writeFileSync(input, JSON.stringify(planInput))
    assert.equal(validateCompatibilityInput('plan', input).book_id, 'book-a')
    writeFileSync(input, JSON.stringify({...planInput, book_id: 'examples/book-a'}))
    assert.throws(() => validateCompatibilityInput('plan', input), /directory paths/i)
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('legacy aliases delegate exactly once to the canonical ReleaseOps CLI', () => {
  const root = mkdtempSync(join(tmpdir(), 'release-wave-delegate-'))
  try {
    const input = join(root, 'input.json')
    const capture = join(root, 'argv.txt')
    const shim = join(root, 'pnpm-shim.sh')
    writeFileSync(input, JSON.stringify({lock: {release_id: 'release-1', plan_sha256: 'a'.repeat(64)}}))
    writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$*" > "$CAPTURE"\n`)
    chmodSync(shim, 0o700)
    const status = main(['verify', '--worker', 'https://worker.test', '--manifest', input],
      {...process.env, PNPM_BIN: shim, CAPTURE: capture})
    assert.equal(status, 0)
    assert.equal(readFileSync(capture, 'utf8').trim(),
      `release-ops verify-target --worker https://worker.test --input ${input}`)
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('wrapper rejects CLI tokens and disposition-only closure without echoing a secret', () => {
  const script = join(process.cwd(), 'scripts/book-rewrite/release-wave.mjs')
  const token = spawnSync(process.execPath, [script, 'plan', '--token', 'not-for-logs'], {encoding: 'utf8'})
  assert.notEqual(token.status, 0)
  assert.doesNotMatch(token.stderr, /not-for-logs/)
  const disposition = spawnSync(process.execPath, [script, 'release', '--disposition', 'live-verified'], {encoding: 'utf8'})
  assert.notEqual(disposition.status, 0)
  assert.match(disposition.stderr, /immutable evidence/i)
})

test('wrapper source contains no direct remote mutation primitive', () => {
  const source = readFileSync(new URL('./release-wave.mjs', import.meta.url), 'utf8')
  for (const forbidden of ['wrangler r2', '/api/releases/lock/acquire', '/api/releases/lock/release', 'r2 object put']) {
    assert.equal(source.includes(forbidden), false, forbidden)
  }
})
