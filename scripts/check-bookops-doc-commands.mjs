#!/usr/bin/env node
import {existsSync, readFileSync} from 'node:fs'
import {execFileSync, spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {dirname, join, resolve} from 'node:path'

export const CURRENT_BOOKOPS_DOCS = [
  'README.md', 'docs/bookops.md',
  '.ai/knowledges/01_platform_architecture.md', '.ai/knowledges/02_chat_runtime_configuration.md',
  '.ai/knowledges/03_deployment_book_operations.md',
  '.agents/skills/setup-infinity-notes-project/SKILL.md',
  '.agents/skills/publish-infinity-notes-book/references/book-publication-runbook.md',
  'packages/infinity-notes-skills/skills/setup-infinity-notes-project/SKILL.md',
  'packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md',
  'packages/infinity-notes-skills/cards/infinity-notes/skills/setup-infinity-notes-project/SKILL.md',
  'packages/infinity-notes-skills/cards/infinity-notes/skills/publish-infinity-notes-book/references/book-publication-runbook.md',
  '.ai/tasks/bookops_factory_blueprint.html', '.ai/tasks/bookops_operations_execution_graph.html',
  '.ai/tasks/bookops_dashboard.html',
]

const FORBIDDEN = [
  [/wrangler\s+r2\s+object\s+(?:put|delete)/giu, 'direct Wrangler R2 mutation'],
  [/POST\s+[^\s`]*\/api\/books\/[^\s`]+\/rebuild/giu, 'unauthenticated direct rebuild'],
  [/\/api\/releases\/lock\/(?:acquire|release|delete)/giu, 'direct lock mutation'],
  [/publish-book\.sh|release-wave\.mjs/giu, 'compatibility script presented as current authority'],
  [/--bootstrap\b/giu, 'bootstrap publication escape hatch'],
  [/--force(?:-unlock|-pointer|\b)/giu, 'forced release state mutation'],
  [/pnpm\s+release-ops[^\n`]*--token\b/giu, 'release token on command line'],
  [/pnpm\s+bookops\s+review\s+open[^\n`]*--(?:token|host)\b/giu, 'review preview credential or network bind override'],
  [/pnpm\s+bookops\s+review\s+open[^\n`]*source-private/giu, 'private source used as a remote preview input'],
  [/named human author\/reviewer topology|independently reviewed authorization|independently verifies[^.]*role separation|AI\/default\/same-person approvals are rejected/giu,
    'superseded dual-person reviewer topology in current guidance'],
  [/accountable[^.\n]{0,80}(?:independent_approval|independent_review_outcome)|(?:independent_approval|independent_review_outcome)[^.\n]{0,80}accountable/giu,
    'mixed accountable and independent evidence vocabulary'],
  [/\b(?:publish-book\.sh|release-ops\s+apply)\s+examples\//giu, 'directory used as book identity'],
  [/\/Users\/[A-Za-z0-9._-]+\//gu, 'absolute user-home path'],
]

const commandPattern = /pnpm\s+(?:bookops(?::views)?|release-ops|verify:production)\b[^\n<`]*/gu

export function extractDocumentedCommands(text) {
  return [...text.matchAll(commandPattern)].map((match) => match[0].trim().replace(/[.,;:]$/u, ''))
}

const normalizedCapability = (command) => command.replace(/^pnpm\s+/u, '')

export function scanBookOpsDocs({root, paths = CURRENT_BOOKOPS_DOCS, allowedCapabilities}) {
  const problems = []
  const commands = []
  for (const relative of paths) {
    const path = join(root, relative)
    if (!existsSync(path)) {
      problems.push({path: relative, rule: 'missing', detail: 'current documentation path is missing'})
      continue
    }
    const text = readFileSync(path, 'utf8')
    for (const [pattern, detail] of FORBIDDEN) {
      pattern.lastIndex = 0
      if (pattern.test(text)) problems.push({path: relative, rule: 'forbidden-guidance', detail})
    }
    commands.push(...extractDocumentedCommands(text).map((command) => ({path: relative, command})))
  }
  const allowed = [...allowedCapabilities].sort((left, right) => right.length - left.length)
  for (const documented of commands) {
    const normalized = normalizedCapability(documented.command)
    if (normalized.startsWith('bookops:views')) continue
    if (!allowed.some((capability) => normalized === capability || normalized.startsWith(`${capability} `))) {
      problems.push({path: documented.path, rule: 'unknown-command', detail: documented.command})
    }
  }
  return {ok: problems.length === 0, problems, commands}
}

function runtimeCapabilities(root) {
  const built = join(root, 'packages/bookops/dist/index.js')
  const output = execFileSync(process.execPath, [built, 'capabilities', '--json'], {cwd: root, encoding: 'utf8'})
  return new Set(JSON.parse(output).map((capability) => capability.command))
}

function verifyHelp(root, commands) {
  const bookops = join(root, 'packages/bookops/dist/index.js')
  const releaseOps = join(root, 'packages/release-ops/dist/cli.js')
  const views = join(root, 'packages/bookops/dist/generate.js')
  const invocations = new Map()
  for (const {command} of commands) {
    if (command.startsWith('pnpm bookops:views')) invocations.set('views', [views, '--help'])
    else if (command.startsWith('pnpm release-ops')) invocations.set('release-ops', [releaseOps, '--help'])
    else if (command.startsWith('pnpm bookops ')) {
      const family = command.split(/\s+/u)[2]
      invocations.set(`bookops-${family}`, [bookops, ...(family ? [family] : []), '--help'])
    }
  }
  for (const [name, [script, ...args]] of invocations) {
    const result = spawnSync(process.execPath, [script, ...args], {cwd: root, encoding: 'utf8'})
    if (result.status !== 0) throw new Error(`documented command help failed (${name}): ${result.stderr}`)
  }
}

export function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const report = scanBookOpsDocs({root, allowedCapabilities: runtimeCapabilities(root)})
  if (!report.ok) {
    for (const problem of report.problems) process.stderr.write(`${problem.path}: ${problem.rule}: ${problem.detail}\n`)
    return 1
  }
  verifyHelp(root, report.commands)
  process.stdout.write(`BookOps documentation commands verified: ${report.commands.length}\n`)
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main() } catch (error) {
    process.stderr.write(`check-bookops-doc-commands: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
