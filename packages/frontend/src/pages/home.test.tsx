// ABOUTME: Smoke tests for The Feed — top bar, hero, cluster rows, drawer flow, search results.
// ABOUTME: Mocks fetchBooks; relies on real enrichment data for known book IDs.

import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router-dom'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {HomePage} from './home'
import {fetchBooks} from '../api/client'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>()
  return {
    ...actual,
    fetchBooks: vi.fn(),
  }
})

const mockedFetchBooks = vi.mocked(fetchBooks)

const sapiens = {
  id: 'sapiens',
  title: 'Sapiens: A Brief History of Humankind',
  authors: ['Yuval Noah Harari'],
  description: 'A history of Homo sapiens organized around cooperation.',
  noteCount: 60,
}

const homoDeus = {
  id: 'homo-deus',
  title: 'Homo Deus: A Brief History of Tomorrow',
  authors: ['Yuval Noah Harari'],
  description: 'A speculative history of the future.',
  noteCount: 40,
}

const ageEnglish = {
  id: 'age-of-thinking-en',
  title: 'The Age of Thinking',
  authors: ['Kim Yong-kyu'],
  description: 'Five Greek tools for thinking clearly.',
  noteCount: 33,
}

const ageKorean = {
  id: 'age-of-thinking-ko',
  title: '생각의 시대',
  authors: ['김용규'],
  description: '은유와 원리, 문법으로 생각하는 법.',
  noteCount: 33,
}

const renderHome = () =>
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )

describe('HomePage', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('shows the brand mark and search input', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    expect(await screen.findByText(/Oh My Beliefs/i)).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText(/Search a belief, a thinker/i),
    ).toBeInTheDocument()
  })

  it('renders the perspective of the day hero once books load', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    expect(
      await screen.findByText(/Perspective of the day/i),
    ).toBeInTheDocument()
  })

  it('shows the stable editorial rationale for the featured recommendation', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    expect(
      await screen.findByText(/Editor's note:/i),
    ).toBeInTheDocument()
  })

  it('links the featured recommendation directly to reading and chat', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()

    const hero = await screen.findByRole('region', {
      name: /Perspective of the day/i,
    })
    expect(
      within(hero).getByRole('link', {name: 'Read the Book'}),
    ).toHaveAttribute('href', '/books/sapiens')
    expect(within(hero).getByRole('link', {name: 'Chat'})).toHaveAttribute(
      'href',
      '/books/sapiens?chat=1',
    )
    expect(
      within(hero).queryByRole('button', {name: /Open the belief/i}),
    ).not.toBeInTheDocument()
    expect(
      within(hero).queryByRole('button', {name: /Surprise me/i}),
    ).not.toBeInTheDocument()
  })

  it('renders cluster rows for clusters that have books', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    // Sapiens → "Society & Power"; Homo Deus → "Mind & Models"
    expect(
      await screen.findByRole('heading', {name: /Society & Power/i}),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {name: /Mind & Models/i}),
    ).toBeInTheDocument()
  })

  it('keeps an unknown future book out of the curated shelf rows', async () => {
    mockedFetchBooks.mockResolvedValue([
      sapiens,
      {
        id: 'future-book',
        title: 'A Future Perspective',
        authors: ['Future Author'],
        description: 'Awaiting editorial curation.',
        noteCount: 1,
      },
    ])
    renderHome()
    await screen.findByRole('heading', {name: /Society & Power/i})
    expect(
      screen.queryByRole('heading', {name: /Other Perspectives/i}),
    ).not.toBeInTheDocument()
  })

  it('uses topical shelves only, without duplicate chronological rows', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await screen.findByRole('heading', {name: /Society & Power/i})
    expect(
      screen.queryByRole('heading', {name: /Ancient roots/i}),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', {name: /The contemporary shelf/i}),
    ).not.toBeInTheDocument()
  })

  it('opens a cover-led bottom sheet without a breadcrumb trail', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([
      {...sapiens, coverImage: 'assets/cover.jpg'},
      homoDeus,
    ])
    renderHome()
    const sapiensCovers = await screen.findAllByRole('button', {
      name: /Open Sapiens/i,
    })
    await user.click(sapiensCovers[0])
    const drawer = await screen.findByRole('dialog', {name: /Sapiens/i})
    expect(drawer).toHaveAttribute('aria-roledescription', 'bottom sheet')
    expect(drawer).toHaveAttribute('aria-modal', 'true')
    expect(drawer).toHaveAttribute(
      'aria-labelledby',
      within(drawer).getByRole('heading', {name: /Sapiens/i}).id,
    )
    expect(drawer.querySelector('.feed-sheet-handle')).toBeInTheDocument()
    expect(drawer.querySelector('.feed-trail')).not.toBeInTheDocument()
    expect(
      within(drawer).getByRole('img', {
        name: /Cover of Sapiens: A Brief History of Humankind/i,
      }),
    ).toHaveAttribute('src', '/api/books/sapiens/assets/cover.jpg')
    expect(within(drawer).getByText(/The belief/i)).toBeInTheDocument()
    expect(
      within(drawer).getByRole('link', {name: /Read the Book/i}),
    ).toHaveAttribute('href', '/books/sapiens')
  })

  it('moves focus into the sheet and wraps keyboard navigation within it', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    const trigger = (await screen.findAllByRole('button', {
      name: /Open Sapiens/i,
    }))[0]

    await user.click(trigger)

    const sheet = await screen.findByRole('dialog', {name: /Sapiens/i})
    const close = within(sheet).getByRole('button', {name: /Close details/i})
    const last = within(sheet).getByRole('button', {
      name: /Homo Deus: A Brief History of Tomorrow/i,
    })
    expect(close).toHaveFocus()

    await user.tab({shift: true})
    expect(last).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
  })

  it('restores trigger focus and makes the mounted exit sheet inert', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    const trigger = (await screen.findAllByRole('button', {
      name: /Open Sapiens/i,
    }))[0]
    await user.click(trigger)
    const sheet = await screen.findByRole('dialog', {name: /Sapiens/i})

    await user.keyboard('{Escape}')

    expect(trigger).toHaveFocus()
    expect(sheet).toHaveAttribute('aria-hidden', 'true')
    expect(sheet).toHaveAttribute('inert')
    await user.tab({shift: true})
    expect(sheet.contains(document.activeElement)).toBe(false)
  })

  it('restores the opening trigger when the close control dismisses the sheet', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    const trigger = (await screen.findAllByRole('button', {
      name: /Open Sapiens/i,
    }))[0]
    await user.click(trigger)
    const sheet = await screen.findByRole('dialog', {name: /Sapiens/i})

    await user.click(
      within(sheet).getByRole('button', {name: /Close details/i}),
    )

    expect(trigger).toHaveFocus()
    expect(sheet).toHaveAttribute('inert')
  })

  it('filters into a results grid when the user searches', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await screen.findByText(/Perspective of the day/i)
    const input = screen.getByPlaceholderText(/Search a belief/i)
    await user.type(input, 'harari')
    expect(
      await screen.findByRole('heading', {name: /Perspectives/i}),
    ).toBeInTheDocument()
    expect(screen.getByText(/2 matching/i)).toBeInTheDocument()
  })

  it('shows an empty-state message when no perspectives match the search', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await screen.findByText(/Perspective of the day/i)
    const input = screen.getByPlaceholderText(/Search a belief/i)
    await user.type(input, 'zzzzzzz')
    expect(
      await screen.findByRole('heading', {name: /Nothing here/i}),
    ).toBeInTheDocument()
  })

  it('falls back to a calm message when the catalog is empty', async () => {
    mockedFetchBooks.mockResolvedValue([])
    renderHome()
    expect(
      await screen.findByText(/No perspectives are loaded yet/i),
    ).toBeInTheDocument()
  })

  it('shows the Age language editions as one English-primary shelf card', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, ageEnglish, ageKorean])
    renderHome()

    const shelf = await screen.findByRole('region', {name: 'Mind & Models'})
    expect(
      within(shelf).getAllByRole('button', {name: 'Open The Age of Thinking'}),
    ).toHaveLength(1)
    expect(
      within(shelf).queryByRole('button', {name: /Open 생각의 시대/}),
    ).not.toBeInTheDocument()
    expect(
      within(shelf).getByRole('button', {name: 'EN edition'}),
    ).toBeInTheDocument()
    expect(
      within(shelf).getByRole('button', {name: '한국어 edition'}),
    ).toBeInTheDocument()
  })

  it('searches both Age languages without duplicating the presentation card', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, ageEnglish, ageKorean])
    renderHome()

    await screen.findByText(/Perspective of the day/i)
    await user.type(screen.getByPlaceholderText(/Search a belief/i), '생각의 시대')

    expect(await screen.findByText(/1 matching/i)).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', {name: 'Open The Age of Thinking'}),
    ).toHaveLength(1)
  })

  it('opens the exact Korean edition when its language pill is selected', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, ageEnglish, ageKorean])
    renderHome()

    const shelf = await screen.findByRole('region', {name: 'Mind & Models'})
    await user.click(
      within(shelf).getByRole('button', {name: '한국어 edition'}),
    )

    const drawer = await screen.findByRole('dialog', {name: '생각의 시대'})
    expect(
      within(drawer).getByRole('link', {name: /Read the Book/i}),
    ).toHaveAttribute('href', '/books/age-of-thinking-ko')
    expect(
      within(drawer).getByRole('button', {name: '한국어 edition'}),
    ).toHaveAttribute('aria-pressed', 'true')
  })
})
