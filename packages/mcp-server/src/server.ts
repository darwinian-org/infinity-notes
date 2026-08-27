// ABOUTME: MCP server factory — exposes search_books and chat_with_book.
// ABOUTME: Built fresh per request; env is closed over by index.ts (plan V4).
import {McpServer} from '@modelcontextprotocol/server'
import {z} from 'zod'
import {chatWithBook} from './chat'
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
  const clientIp = clientIpFrom(context?.requestInfo)
  const server = new McpServer({name: 'infinity-notes', version: '0.0.1'})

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
            noteCount: z.number().int().nullable(),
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

  server.registerTool(
    'chat_with_book',
    {
      description:
        "Ask a question about one specific book from the catalog. The answer is grounded in the book's notes and cites sources inline as [[path]] wiki-links. Find the book id with search_books first.",
      inputSchema: {
        bookId: z.string().min(1).describe('Catalog book id (from search_books results)'),
        question: z.string().min(1).describe('The question to ask'),
        history: z
          .array(z.object({role: z.enum(['user', 'assistant']), content: z.string()}))
          .max(8)
          .optional()
          .describe('Prior turns for follow-up questions'),
      },
      outputSchema: {
        bookId: z.string(),
        answer: z.string(),
        citations: z.array(z.string()),
      },
      annotations: {readOnlyHint: true},
    },
    async ({bookId, question, history}) => {
      const outcome = await chatWithBook(env, clientIp, {bookId, question, history})
      if (!outcome.ok) {
        return {content: [{type: 'text', text: outcome.error}], isError: true}
      }
      return {
        content: [{type: 'text', text: outcome.answer}],
        structuredContent: {
          bookId: outcome.bookId,
          answer: outcome.answer,
          citations: outcome.citations,
        },
      }
    },
  )

  return server
}
