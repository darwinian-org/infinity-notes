// ABOUTME: Single source of truth for platform runtime configuration keys.
// ABOUTME: Drives scoped runtime guards and Wrangler configuration drift checks.

export type ConfigScope = 'core' | 'chat'
export type ConfigRequirement = 'required' | 'production' | 'optional'
export type ConfigKind = 'var' | 'secret' | 'binding'
export type WranglerBindingTable = 'r2_buckets' | 'ratelimits'

export interface ConfigKey {
  name: string
  scope: ConfigScope
  requirement: ConfigRequirement
  kind: ConfigKind
  wranglerTable?: WranglerBindingTable
  default?: string
  description: string
}

export const CHAT_COMPAT_DATE = '2026-06-01'

export const PLATFORM_CONFIG: ConfigKey[] = [
  {
    name: 'NOTES_BUCKET',
    scope: 'core',
    requirement: 'required',
    kind: 'binding',
    wranglerTable: 'r2_buckets',
    description: 'R2 bucket binding holding book content',
  },
  {
    name: 'R2_PREFIX',
    scope: 'core',
    requirement: 'optional',
    kind: 'var',
    default: 'books',
    description: 'Key prefix under the bucket',
  },
  {
    name: 'ACTIVE_RELEASE_POINTER_KEY',
    scope: 'core',
    requirement: 'optional',
    kind: 'var',
    description: 'R2 key containing the active versioned content-release pointer',
  },
  {
    name: 'RELEASES_ROOT',
    scope: 'core',
    requirement: 'optional',
    kind: 'var',
    description: 'R2 prefix root reserved for immutable content-release layers',
  },
  {
    name: 'RELEASE_PUBLISH_TOKEN',
    scope: 'core',
    requirement: 'optional',
    kind: 'secret',
    description: 'Token required for non-reader release operations',
  },
  {
    name: 'WORKER_BUILD_SHA',
    scope: 'core',
    requirement: 'optional',
    kind: 'var',
    description: 'Full reviewed source commit embedded by the deployment command',
  },
  {
    name: 'WORKER_BUILD_ID',
    scope: 'core',
    requirement: 'optional',
    kind: 'var',
    description: 'Immutable Worker deployment/build identifier',
  },
  {
    name: 'ALLOWED_ORIGINS',
    scope: 'core',
    requirement: 'production',
    kind: 'var',
    description:
      'Comma-separated CORS origins; *.domain matches subdomains. Unset defaults to permissive * — set explicitly in production.',
  },
  {
    name: 'CHAT_API_BASE_URL',
    scope: 'chat',
    requirement: 'optional',
    kind: 'var',
    default: 'https://api.z.ai/api/anthropic/v1',
    description: 'Anthropic-compatible chat API base URL (z.ai by default)',
  },
  {
    name: 'CHAT_MODEL',
    scope: 'chat',
    requirement: 'optional',
    kind: 'var',
    default: 'glm-4.7',
    description: 'Chat model id',
  },
  {
    name: 'CHAT_API_KEY',
    scope: 'chat',
    requirement: 'required',
    kind: 'secret',
    description:
      'Chat provider key (the z.ai key, ZAI_API_KEY). Set via `wrangler secret put CHAT_API_KEY`.',
  },
  {
    name: 'CHAT_RATE_LIMITER',
    scope: 'chat',
    requirement: 'production',
    kind: 'binding',
    wranglerTable: 'ratelimits',
    description: 'Workers rate-limit binding for the chat route',
  },
]

const valueAt = (env: object, name: string): unknown =>
  (env as Record<string, unknown>)[name]

const isSet = (value: unknown): boolean =>
  typeof value === 'string' ? value.length > 0 : value != null

export const missingConfig = (env: object, scope: ConfigScope): string[] =>
  PLATFORM_CONFIG.filter(
    (key) => key.scope === scope && key.requirement === 'required',
  )
    .filter((key) => !isSet(valueAt(env, key.name)))
    .map((key) => key.name)

export const configValue = (env: object, name: string): string | undefined => {
  const value = valueAt(env, name)
  if (typeof value === 'string' && value.length > 0) return value
  return PLATFORM_CONFIG.find((key) => key.name === name)?.default
}

const isBindingTable = (table: string | null): table is WranglerBindingTable =>
  table === 'r2_buckets' || table === 'ratelimits'

const bindingField = (table: WranglerBindingTable): 'binding' | 'name' =>
  table === 'r2_buckets' ? 'binding' : 'name'

interface ParsedWranglerToml {
  root: Map<string, string>
  vars: Set<string>
  bindings: Map<WranglerBindingTable, Set<string>>
}

const parseWranglerToml = (toml: string): ParsedWranglerToml => {
  const root = new Map<string, string>()
  const vars = new Set<string>()
  const bindings = new Map<WranglerBindingTable, Set<string>>()
  let table: string | null = null

  for (const rawLine of toml.split('\n')) {
    const line = rawLine.replace(/\s+#.*$/, '').trim()
    if (!line) continue

    const arrayTable = line.match(/^\[\[([\w.-]+)\]\]$/)?.[1]
    const namedTable = line.match(/^\[([\w.-]+)\]$/)?.[1]
    if (arrayTable || namedTable) {
      table = arrayTable ?? namedTable ?? null
      continue
    }

    const assignment = line.match(/^([\w-]+)\s*=\s*(.+)$/)
    if (!assignment) continue

    const [, name, value] = assignment
    if (table === null) root.set(name, value)
    if (table === 'vars') vars.add(name)

    if (isBindingTable(table) && name === bindingField(table)) {
      const binding = value.match(/^"([^"]+)"$/)?.[1]
      if (!binding) continue
      const entries = bindings.get(table) ?? new Set<string>()
      entries.add(binding)
      bindings.set(table, entries)
    }
  }

  return {root, vars, bindings}
}

export const checkWranglerToml = (
  toml: string,
  config: ConfigKey[],
  opts: {minCompatDate: string},
): string[] => {
  const errors: string[] = []
  const parsed = parseWranglerToml(toml)
  const flags = parsed.root.get('compatibility_flags') ?? ''
  const date = parsed.root.get('compatibility_date')?.match(/^"([\d-]+)"$/)?.[1]

  if (!/"nodejs_compat"/.test(flags)) {
    errors.push('missing compatibility_flags nodejs_compat')
  }
  if (!date || date < opts.minCompatDate) {
    errors.push(`compatibility_date must be >= ${opts.minCompatDate}`)
  }

  for (const key of config) {
    if (key.kind === 'var' && key.requirement !== 'optional' && !parsed.vars.has(key.name)) {
      errors.push(`missing [vars] ${key.name}`)
    }
    if (key.kind === 'binding' && key.requirement !== 'optional') {
      if (!key.wranglerTable) {
        errors.push(`manifest binding ${key.name} has no Wrangler table`)
        continue
      }
      if (!parsed.bindings.get(key.wranglerTable)?.has(key.name)) {
        errors.push(
          `missing [[${key.wranglerTable}]] ${bindingField(key.wranglerTable)} ${key.name}`,
        )
      }
    }
  }

  return errors
}
