// ABOUTME: MCP server factory — exposes search_books and chat_with_book.
// ABOUTME: Built fresh per request; env is closed over by index.ts (plan V4).
import {McpServer} from '@modelcontextprotocol/server'
import {z} from 'zod'
import {fetchCatalog} from './catalog'
import {ensureCatalogSearch, searchCatalog} from './search'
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
  // chat_with_book registered in Task 9.
  void context

  server.registerTool(
    'search_books',
    {
      description:
        'Search the published Infinity Notes book catalog by keyword. Returns the top 10 best-matching books, ranked by relevance. Call this first to find the right book id, then use chat_with_book to ask about it.',
      inputSchema: {
        query: z
          .string()
          .min(1)
          .describe('Free keywords matched against title, authors, and description'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(10)
          .optional()
          .describe('Maximum results to return (default 10)'),
      },
      outputSchema: {
        query: z.string(),
        total: z.number().int(),
        stale: z.boolean(),
        results: z.array(
          z.object({
            rank: z.number().int(),
            id: z.string(),
            title: z.string(),
            authors: z.array(z.string()),
            description: z.string(),
            noteCount: z.number().int(),
            score: z.number(),
          }),
        ),
      },
      annotations: {readOnlyHint: true},
    },
    async ({query, limit}) => {
      const catalog = await fetchCatalog(env)
      if (!catalog) {
        return {
          content: [{type: 'text', text: 'catalog temporarily unavailable — retry'}],
          isError: true,
        }
      }

      const {index, booksById} = ensureCatalogSearch(catalog.books)
      const {total, hits} = searchCatalog(index, booksById, query, limit ?? 10)
      const text = hits.length
        ? hits
            .map((hit) => `${hit.rank}. ${hit.id} — ${hit.title} (${hit.authors.join(', ')})`)
            .join('\n')
        : 'no matching books'

      return {
        content: [{type: 'text', text}],
        structuredContent: {query, total, stale: catalog.stale, results: hits},
      }
    },
  )

  return server
}
