// ABOUTME: Single source of truth for MCP worker configuration keys.
// ABOUTME: Drives the configured-check gate and the Wrangler drift test.
export type ConfigRequirement = 'required' | 'optional'
export type ConfigKind = 'var' | 'secret' | 'binding'
export type WranglerBindingTable = 'services' | 'ratelimits'

export interface ConfigKey {
  name: string
  requirement: ConfigRequirement
  kind: ConfigKind
  wranglerTable?: WranglerBindingTable
  default?: string
  description: string
}

export const MCP_COMPAT_DATE = '2026-06-01'

export const MCP_CONFIG: ConfigKey[] = [
  {
    name: 'SERVICE_API',
    requirement: 'required',
    kind: 'binding',
    wranglerTable: 'services',
    description: 'Service binding to the infinity-notes-api worker',
  },
  {
    name: 'MCP_BEARER_TOKEN',
    requirement: 'required',
    kind: 'secret',
    description: 'Bearer token gating /mcp. Set via `wrangler secret put MCP_BEARER_TOKEN`.',
  },
  {
    name: 'MCP_RATE_LIMITER',
    requirement: 'optional',
    kind: 'binding',
    wranglerTable: 'ratelimits',
    description: 'Per-IP rate limit for the MCP endpoint',
  },
  {
    name: 'MCP_CATALOG_CACHE_TTL_SECONDS',
    requirement: 'optional',
    kind: 'var',
    default: '60',
    description: 'Catalog cache TTL per isolate, in seconds',
  },
]

const valueAt = (env: object, name: string): unknown =>
  (env as Record<string, unknown>)[name]

const isSet = (value: unknown): boolean =>
  typeof value === 'string' ? value.length > 0 : value != null

export const missingConfig = (env: object): string[] =>
  MCP_CONFIG.filter((key) => key.requirement === 'required')
    .filter((key) => !isSet(valueAt(env, key.name)))
    .map((key) => key.name)

export const configValue = (env: object, name: string): string | undefined => {
  const value = valueAt(env, name)
  if (typeof value === 'string' && value.length > 0) return value
  return MCP_CONFIG.find((key) => key.name === name)?.default
}

const isBindingTable = (table: string | null): table is WranglerBindingTable =>
  table === 'services' || table === 'ratelimits'

const bindingField = (table: WranglerBindingTable): 'binding' | 'name' =>
  table === 'services' ? 'binding' : 'name'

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
