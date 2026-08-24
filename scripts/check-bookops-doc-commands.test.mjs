import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scanBookOpsDocs} from './check-bookops-doc-commands.mjs'

const allowed = new Set(['bookops runtime audit', 'release-ops plan', 'release-ops curation check', 'verify:production'])

test('accepts concrete canonical commands and placeholders', () => {
  const root = mkdtempSync(join(tmpdir(), 'bookops-doc-command-'))
  try {
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs/current.md'), `\n\`pnpm bookops runtime audit\`\n\`pnpm release-ops plan --worker <worker-url> --input <reviewed-json>\`\n\`pnpm release-ops curation check --root <dir> --live <url>\`\n\`pnpm verify:production <config.json>\`\n`)
    const report = scanBookOpsDocs({root, paths: ['docs/current.md'], allowedCapabilities: allowed})
    assert.equal(report.ok, true)
    assert.deepEqual(report.problems, [])
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('rejects direct mutation, compatibility authority, directory IDs, credentials, and unknown commands', () => {
  const root = mkdtempSync(join(tmpdir(), 'bookops-doc-command-'))
  try {
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs/current.md'), `
wrangler r2 object put bucket/key --file x
publish-book.sh examples/republic --bootstrap
POST https://worker/api/books/republic/rebuild
pnpm release-ops plan --token secret
pnpm bookops imaginary action
/Users/alice/private/repo
`)
    const report = scanBookOpsDocs({root, paths: ['docs/current.md'], allowedCapabilities: allowed})
    assert.equal(report.ok, false)
    assert.ok(report.problems.length >= 6)
  } finally { rmSync(root, {recursive: true, force: true}) }
})
