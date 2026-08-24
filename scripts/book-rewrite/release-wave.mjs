#!/usr/bin/env node
// Compatibility wrapper for the retired release-wave state machine. It only
// validates legacy argument names and delegates to the canonical ReleaseOps
// CLI; it never reads a token from argv or mutates Worker/R2 state itself.
import {existsSync, readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const COMMAND_ALIAS = new Map([
  ['plan', 'plan'], ['begin', 'begin'], ['apply', 'apply'], ['verify', 'verify-target'],
  ['verify-target', 'verify-target'], ['activate', 'activate'], ['verify-pages', 'verify-pages'],
  ['verify-live', 'verify-live'], ['release', 'close'], ['close', 'close'], ['rollback', 'rollback'],
  ['abort-before-apply', 'abort-before-apply'], ['status', 'status'],
])

const usage = 'usage: release-wave.mjs <release-ops-command> --worker <url> [--manifest|--input <reviewed-json>] [--output <path>] [--release-id <id>]'
const safeId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,127}$/.test(value)
const option = (args, ...names) => {
  for (const name of names) {
    const index = args.indexOf(name)
    if (index >= 0) return args[index + 1]
  }
  return undefined
}

export const validateCompatibilityInput = (command, path) => {
  if (!path || !existsSync(path)) throw new Error(`${command} requires an existing reviewed JSON input`)
  const value = JSON.parse(readFileSync(path, 'utf8'))
  if (command === 'plan') {
    if (value?.schema_version !== 1 || !safeId(value.release_id) || !safeId(value.book_id) ||
      !Array.isArray(value.entries) || typeof value.target_prefix !== 'string') {
      throw new Error('reviewed plan input is invalid; directory paths are never book IDs')
    }
  } else {
    const lock = value?.lock
    if (!lock || !safeId(lock.release_id) || typeof lock.plan_sha256 !== 'string') {
      throw new Error(`${command} input must carry the exact reviewed release lock`)
    }
  }
  return value
}

export function main(argv = process.argv.slice(2), env = process.env) {
  if (argv.includes('--help') || argv[0] === 'help') {
    process.stdout.write(`${usage}\n`)
    return 0
  }
  if (argv.includes('--token')) throw new Error('release tokens are accepted only from INFINITY_NOTES_RELEASE_TOKEN')
  if (argv.includes('--disposition')) throw new Error('disposition-only closure is retired; ReleaseOps reconstructs immutable evidence')
  const [legacyCommand, ...args] = argv
  const command = COMMAND_ALIAS.get(legacyCommand)
  if (!command) throw new Error(usage)
  const worker = option(args, '--worker')
  if (!worker) throw new Error(`${legacyCommand} requires --worker`)
  const input = option(args, '--input', '--manifest')
  if (command !== 'status') validateCompatibilityInput(command, input)
  const forwarded = ['release-ops', command, '--worker', worker]
  if (input) forwarded.push('--input', input)
  const output = option(args, '--output')
  if (output) forwarded.push('--output', output)
  const releaseId = option(args, '--release-id')
  if (releaseId) {
    if (!safeId(releaseId)) throw new Error('release id is invalid')
    forwarded.push('--release-id', releaseId)
  }
  const pnpm = env.PNPM_BIN || 'pnpm'
  const result = spawnSync(pnpm, forwarded, {stdio: 'inherit', env})
  if (result.error) throw result.error
  return result.status ?? 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main() } catch (error) {
    process.stderr.write(`release-wave: ${String(error instanceof Error ? error.message : error).replace(/token=[^\s]+/gi, 'token=[redacted]')}\n`)
    process.exitCode = 1
  }
}
