// ABOUTME: MCP server factory — exposes search_books and chat_with_book.
// ABOUTME: Built fresh per request; env is closed over by index.ts (plan V4).
import {McpServer} from '@modelcontextprotocol/server'
import {Env} from './types'

export interface ServerContext {
  era?: 'modern' | 'legacy'
  requestInfo?: unknown
}

export const clientIpFrom = (requestInfo: unknown): string => {
  const headers = (requestInfo as {headers?: Headers} | undefined)?.headers
  return typeof headers?.get === 'function'
    ? headers.get('cf-connecting-ip') ?? 'unknown'
    : 'unknown'
}

export const createMcpServer = (env: Env, context?: ServerContext): McpServer => {
  const server = new McpServer({name: 'infinity-notes', version: '0.0.1'})
  // search_books registered in Task 6; chat_with_book in Task 9.
  void env
  void context
  return server
}
