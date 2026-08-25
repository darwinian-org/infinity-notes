import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  clearCaches,
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
} from './cache'
import * as client from './client'

const books = [
  {
    id: 'sapiens',
    title: 'Sapiens: A Brief History of Humankind',
    authors: ['Yuval Noah Harari'],
    description: 'A history of humankind.',
    noteCount: 10,
  },
  {
    id: 'surfaces-and-essences',
    title: 'Surfaces and Essences',
    authors: ['Douglas Hofstadter', 'Emmanuel Sander'],
    description: 'Analogy as the fuel and fire of thinking.',
    noteCount: 12,
  },
]

describe('api cache', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    clearCaches()
  })

  it('should fetch previews once per book', async () => {
    const fetchPreviews = vi
      .spyOn(client, 'fetchPreviews')
      .mockResolvedValue([{path: 'Welcome', title: 'Welcome', snippet: ''}])

    await getCachedPreviews('hofstadter')
    await getCachedPreviews('hofstadter')

    expect(fetchPreviews).toHaveBeenCalledTimes(1)
  })

  it('should cache fetched notes per book and path', async () => {
    const fetchNote = vi.spyOn(client, 'fetchNote').mockResolvedValue({
      path: 'Welcome',
      title: 'Welcome',
      snippet: '',
      markdown: '# Welcome',
      linkedFromNotes: [],
    })

    await getCachedNote('hofstadter', 'Welcome')
    await getCachedNote('hofstadter', 'Welcome')

    expect(fetchNote).toHaveBeenCalledTimes(1)
  })

  it('resolves a unique flat wiki-link target to its canonical nested note path', async () => {
    vi.spyOn(client, 'fetchPreviews').mockResolvedValue([
      {
        path: 'threads/Class Struggle Organizes Written History',
        title: 'Class Struggle Organizes Written History',
        snippet: '',
        type: 'thread',
      },
    ])
    const fetchNote = vi.spyOn(client, 'fetchNote').mockImplementation(
      async (_bookId, path) =>
        path.startsWith('threads/')
          ? {
              path: 'threads/Class Struggle Organizes Written History',
              title: 'Class Struggle Organizes Written History',
              snippet: '',
              markdown: '# Class Struggle Organizes Written History',
              linkedFromNotes: [],
            }
          : null,
    )

    await expect(
      getCachedNote('the-communist-manifesto', 'Class Struggle Organizes Written History'),
    ).resolves.toMatchObject({
      path: 'threads/Class Struggle Organizes Written History',
    })
    expect(fetchNote).toHaveBeenCalledWith(
      'the-communist-manifesto',
      'threads/Class Struggle Organizes Written History',
    )
  })

  it('fetches the catalog once while selecting metadata for multiple books', async () => {
    const fetchBooks = vi.spyOn(client, 'fetchBooks').mockResolvedValue(books)

    await expect(getCachedBookMeta('sapiens')).resolves.toEqual(books[0])
    await expect(getCachedBookMeta('surfaces-and-essences')).resolves.toEqual(
      books[1],
    )

    expect(fetchBooks).toHaveBeenCalledTimes(1)
  })

  it('returns null when the catalog does not contain the requested book', async () => {
    vi.spyOn(client, 'fetchBooks').mockResolvedValue(books)

    await expect(getCachedBookMeta('unknown-book')).resolves.toBeNull()
  })
})
