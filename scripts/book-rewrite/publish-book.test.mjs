import test from 'node:test'
import assert from 'node:assert/strict'
import {chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'

const uploader = new URL('./publish-book.sh', import.meta.url).pathname

const fixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'publish-wrapper-'))
  writeFileSync(join(root, 'meta.json'), JSON.stringify({id: 'book-a'}))
  const input = join(root, 'apply.json')
  writeFileSync(input, JSON.stringify({book_id: 'book-a', lock: {release_id: 'release-1'}, files: []}))
  return {root, input}
}

test('dry-run validates exact meta identity and performs no remote mutation', () => {
  const {root} = fixture()
  try {
    const result = spawnSync('bash', [uploader, 'book-a', '--dry-run'], {
      cwd: root, env: {...process.env, INFINITY_NOTES_BOOK_DIR: root}, encoding: 'utf8',
    })
    assert.equal(result.status, 0)
    assert.match(result.stdout, /"mutated":false/)
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('rejects directory-as-ID, metadata mismatch, bootstrap, and tokenless apply', () => {
  const {root, input} = fixture()
  try {
    const env = {...process.env, INFINITY_NOTES_BOOK_DIR: root, INFINITY_NOTES_WORKER_URL: 'https://worker.test'}
    assert.notEqual(spawnSync('bash', [uploader, 'examples/book-a', '--dry-run'], {cwd: root, env}).status, 0)
    assert.notEqual(spawnSync('bash', [uploader, 'book-b', '--dry-run'], {cwd: root, env}).status, 0)
    assert.notEqual(spawnSync('bash', [uploader, 'book-a', '--bootstrap'], {cwd: root, env}).status, 0)
    assert.notEqual(spawnSync('bash', [uploader, 'book-a', '--apply', '--input', input], {
      cwd: root, env: {...env, INFINITY_NOTES_RELEASE_TOKEN: ''},
    }).status, 0)
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('apply delegates exact reviewed input to ReleaseOps without Wrangler or curl', () => {
  const {root, input} = fixture()
  try {
    const capture = join(root, 'argv.txt')
    const shim = join(root, 'pnpm-shim.sh')
    writeFileSync(shim, `#!/bin/sh\nprintf '%s\\n' "$*" > "$CAPTURE"\n`)
    chmodSync(shim, 0o700)
    const result = spawnSync('bash', [uploader, 'book-a', '--apply', '--input', input, '--worker', 'https://worker.test'], {
      cwd: root, encoding: 'utf8', env: {...process.env, INFINITY_NOTES_BOOK_DIR: root,
        INFINITY_NOTES_RELEASE_TOKEN: 'environment-only-token', PNPM_BIN: shim, CAPTURE: capture},
    })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readFileSync(capture, 'utf8').trim(),
      `release-ops apply --worker https://worker.test --input ${input}`)
    const source = readFileSync(uploader, 'utf8')
    for (const forbidden of ['wrangler r2', 'r2 object put', '/api/books/', '/api/releases/lock/']) {
      assert.equal(source.toLowerCase().includes(forbidden), false, forbidden)
    }
  } finally { rmSync(root, {recursive: true, force: true}) }
})
