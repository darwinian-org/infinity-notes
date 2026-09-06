// ABOUTME: Smoke tests for The Feed — top bar, hero, cluster rows, drawer flow, search results.
// ABOUTME: Mocks fetchBooks; relies on real enrichment data for known book IDs.

import {fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import type {BookMeta} from '@infinity-notes/note-processor'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router-dom'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {HomePage} from './home'
import {fetchBooks} from '../api/client'
import {clearCaches} from '../api/cache'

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

const completeCatalog = (
  [
    ['a-world-appears', 'A World Appears: Exploring the Labyrinth of Consciousness'],
    ['americana', 'Americana'],
    ['capital-and-ideology', 'Capital and Ideology'],
    ['capital', 'Capital: A Critique of Political Economy, Volume One'],
    ['homo-deus', 'Homo Deus: A Brief History of Tomorrow'],
    ['market-design', 'Market Design'],
    ['mastra-guidebook', "Mastra AI: A Practitioner's Guidebook"],
    ['measure-what-matters', 'Measure What Matters'],
    ['narrative-and-numbers', 'Narrative and Numbers'],
    ['nexus', 'Nexus: A Brief History of Information Networks from the Stone Age to AI'],
    ['sapiens', 'Sapiens: A Brief History of Humankind'],
    ['surfaces-and-essences', 'Surfaces and Essences'],
    ['age-of-thinking-en', 'The Age of Thinking'],
    ['the-book-of-elon', 'The Book of Elon'],
    ['fabric-of-reality', 'The Fabric of Reality'],
    ['great-mental-models', 'The Great Mental Models'],
    ['the-infinity-machine', 'The Infinity Machine'],
    ['square-and-tower', 'The Square and the Tower: Networks, Hierarchies and the Struggle for Global Power'],
    ['ways-of-seeing', 'Ways of Seeing'],
    ['godel-escher-bach', 'Gödel, Escher, Bach: An Eternal Golden Braid'],
    ['house-of-rothschild', 'The House of Rothschild'],
    ['mystery-of-capital', 'The Mystery of Capital'],
    ['hegels-world-revolutions', 'Hegel’s World Revolutions'],
    ['power-of-creative-destruction', 'The Power of Creative Destruction'],
    ['gifts-of-athena', 'The Gifts of Athena'],
    ['technological-republic', 'The Technological Republic'],
    ['addiction-by-design', 'Addiction by Design'],
    ['on-the-edge', 'On the Edge'],
    ['the-sages', 'The Sages'],
    ['power-law', 'The Power Law'],
    ['shape', 'Shape: The Hidden Geometry of Information, Biology, Strategy, Democracy, and Everything Else'],
    ['uncountable', 'Uncountable: A Philosophical History of Number and Humanity'],
    ['thinking-in-bets', 'Thinking in Bets: Making Smarter Decisions When You Don’t Have All the Facts'],
    ['the-information', 'The Information: A History, a Theory, a Flood'],
    ['complete-conversations-with-god', 'The Complete Conversations with God'],
    ['getting-more', 'Getting More: How to Negotiate to Achieve Your Goals in the Real World'],
    ['this-is-strategy', 'This Is Strategy'],
    ['founding-sales', 'Founding Sales: The Early Stage Go-to-Market Handbook'],
    ['what-is-power', 'What Is Power?'],
    ['genesis-ai-hope-and-the-human-spirit', 'Genesis: Artificial Intelligence, Hope, and the Human Spirit'],
    ['how-to-win-friends-and-influence-people', 'How to Win Friends and Influence People'],
    ['poor-charlies-almanack', 'Poor Charlie’s Almanack: The Essential Wit and Wisdom of Charles T. Munger'],
    ['from-tulips-to-bitcoins', 'From Tulips to Bitcoins'],
    ['power-and-progress', 'Power and Progress: Our Thousand-Year Struggle Over Technology and Prosperity'],
    ['debt-the-first-5000-years', 'Debt: The First 5,000 Years'],
    ['the-pleistocene-social-contract', 'The Pleistocene Social Contract: Culture and Cooperation in Human Evolution'],
    ['high-growth-handbook', 'High Growth Handbook'],
    ['we-who-wrestle-with-god', 'We Who Wrestle with God: Perceptions of the Divine'],
    ['age-of-thinking-ko', '생각의 시대'],
    ['age-of-thinking', '생각의 시대'],
    ['changing-world-order', 'Principles for Dealing with the Changing World Order'],
    ['material-world', 'Material World'],
    ['price-wars', 'Price Wars'],
    ['the-king-of-oil', 'The King of Oil'],
    ['one-mans-view-of-the-world', 'One Man’s View of the World'],
    ['the-world-for-sale', 'The World for Sale'],
    ['world-of-oil-derivatives', 'World of Oil Derivatives'],
  ] as const
).map(
  ([id, title]): BookMeta => ({
    id,
    title,
    authors: ['Catalog Author'],
    description: `Catalog description for ${title}.`,
    noteCount: 1,
  }),
)

const expectedPresentationTitles = [
  'A World Appears: Exploring the Labyrinth of Consciousness',
  'Americana',
  'Capital and Ideology',
  'Capital: A Critique of Political Economy, Volume One',
  'Homo Deus: A Brief History of Tomorrow',
  'Market Design',
  "Mastra AI: A Practitioner's Guidebook",
  'Measure What Matters',
  'Narrative and Numbers',
  'Nexus: A Brief History of Information Networks from the Stone Age to AI',
  'Sapiens: A Brief History of Humankind',
  'Surfaces and Essences',
  'The Age of Thinking',
  'The Book of Elon',
  'The Fabric of Reality',
  'The Great Mental Models',
  'The Infinity Machine',
  'The Square and the Tower: Networks, Hierarchies and the Struggle for Global Power',
  'Ways of Seeing',
  'Gödel, Escher, Bach: An Eternal Golden Braid',
  'The House of Rothschild',
  'The Mystery of Capital',
  'Hegel’s World Revolutions',
  'The Power of Creative Destruction',
  'The Gifts of Athena',
  'The Technological Republic',
  'Addiction by Design',
  'On the Edge',
  'The Sages',
  'The Power Law',
  'Shape: The Hidden Geometry of Information, Biology, Strategy, Democracy, and Everything Else',
  'Uncountable: A Philosophical History of Number and Humanity',
  'Thinking in Bets: Making Smarter Decisions When You Don’t Have All the Facts',
  'The Information: A History, a Theory, a Flood',
  'The Complete Conversations with God',
  'Getting More: How to Negotiate to Achieve Your Goals in the Real World',
  'This Is Strategy',
  'Founding Sales: The Early Stage Go-to-Market Handbook',
  'What Is Power?',
  'Genesis: Artificial Intelligence, Hope, and the Human Spirit',
  'How to Win Friends and Influence People',
  'Poor Charlie’s Almanack: The Essential Wit and Wisdom of Charles T. Munger',
  'From Tulips to Bitcoins',
  'Power and Progress: Our Thousand-Year Struggle Over Technology and Prosperity',
  'Debt: The First 5,000 Years',
  'The Pleistocene Social Contract: Culture and Cooperation in Human Evolution',
  'High Growth Handbook',
  'We Who Wrestle with God: Perceptions of the Divine',
  'Principles for Dealing with the Changing World Order',
  'Material World',
  'Price Wars',
  'The King of Oil',
  'One Man’s View of the World',
  'The World for Sale',
  'World of Oil Derivatives',
].sort()

const approvedShelfHeadings = [
  'How Do We Understand and Communicate?',
  'How Do We Cultivate Human Potential?',
  'How Do We Make Better Decisions?',
  'What Is Real?',
  'How Did We Get Here?',
  'How Do Structures Encode and Enable Power?',
  'What Runs the World?',
  'What Is Value — and Who Decides It?',
  'How Do We Coordinate?',
  'Which Future Are We Building?',
]

const renderHome = () =>
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )

describe('HomePage', () => {
  afterEach(() => {
    vi.clearAllMocks()
    // The shelf now shares the app's single-flight cache; drop it so each
    // case observes its own mocked catalog.
    clearCaches()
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
    // Sapiens → history; Homo Deus → future-building.
    expect(
      await screen.findByRole('heading', {name: /How Did We Get Here\?/i}),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {name: /Which Future Are We Building\?/i}),
    ).toBeInTheDocument()
  })

  it('renders every approved shelf and presentation book exactly once', async () => {
    mockedFetchBooks.mockResolvedValue(completeCatalog)
    renderHome()

    const shelfTitles: string[] = []
    for (const heading of approvedShelfHeadings) {
      const shelf = await screen.findByRole('region', {name: heading})
      expect(
        within(shelf).getByRole('heading', {name: heading}),
      ).toBeInTheDocument()
      shelfTitles.push(
        ...within(shelf)
          .getAllByRole('button', {name: /^Open /})
          .map((button) => button.getAttribute('aria-label')!.slice(5)),
      )
    }

    expect(shelfTitles).toHaveLength(55)
    expect(new Set(shelfTitles).size).toBe(55)
    expect(shelfTitles.sort()).toEqual(expectedPresentationTitles)
  })

  it('shows an uncurated book on its own shelf rather than hiding it', async () => {
    // A contributor's book arrives before anyone has assigned it a cluster. Hiding it
    // until an owner curates it makes the contribution invisible on the day it ships;
    // the shelf names its state instead.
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
    const shelf = await screen.findByRole('heading', {name: /Other Perspectives/i})
    expect(shelf).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Open A Future Perspective'}),
    ).toBeInTheDocument()
  })

  it('keeps an uncurated book out of every curated shelf row', async () => {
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
    const curated = await screen.findByRole('heading', {name: /How Did We Get Here\?/i})
    const row = curated.closest('section') ?? curated.parentElement!
    expect(
      within(row).queryByRole('button', {name: 'Open A Future Perspective'}),
    ).not.toBeInTheDocument()
  })

  it('uses topical shelves only, without duplicate chronological rows', async () => {
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await screen.findByRole('heading', {name: /How Did We Get Here\?/i})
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

  it('closes the sheet when the handle row is dragged far enough down', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await user.click((await screen.findAllByRole('button', {name: /Open Sapiens/i}))[0])
    const drawer = await screen.findByRole('dialog', {name: /Sapiens/i})
    const grabZone = drawer.querySelector('.feed-drawer-top')!

    fireEvent.pointerDown(grabZone, {clientY: 300, pointerId: 1})
    fireEvent.pointerMove(grabZone, {clientY: 360, pointerId: 1})
    // The sheet follows the drag while held.
    expect(drawer).toHaveStyle('transform: translate(-50%, 60px)')
    fireEvent.pointerUp(grabZone, {clientY: 410, pointerId: 1})

    await waitFor(() =>
      expect(screen.queryByRole('dialog', {name: /Sapiens/i})).not.toBeInTheDocument(),
    )
  })

  it('springs back instead of closing on a token drag of the handle row', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await user.click((await screen.findAllByRole('button', {name: /Open Sapiens/i}))[0])
    const drawer = await screen.findByRole('dialog', {name: /Sapiens/i})
    const grabZone = drawer.querySelector('.feed-drawer-top')!

    fireEvent.pointerDown(grabZone, {clientY: 300, pointerId: 1})
    fireEvent.pointerMove(grabZone, {clientY: 312, pointerId: 1})
    fireEvent.pointerUp(grabZone, {clientY: 312, pointerId: 1})

    expect(await screen.findByRole('dialog', {name: /Sapiens/i})).toBeInTheDocument()
    expect(drawer).not.toHaveStyle('transform: translate(-50%, 12px)')
  })

  it('closes the sheet on a quick downward flick of the handle row', async () => {
    const user = userEvent.setup()
    mockedFetchBooks.mockResolvedValue([sapiens, homoDeus])
    renderHome()
    await user.click((await screen.findAllByRole('button', {name: /Open Sapiens/i}))[0])
    const drawer = await screen.findByRole('dialog', {name: /Sapiens/i})
    const grabZone = drawer.querySelector('.feed-drawer-top')!

    let now = 1000
    fireEvent.pointerDown(grabZone, {clientY: 300, pointerId: 1, timeStamp: now})
    now += 16
    fireEvent.pointerMove(grabZone, {clientY: 340, pointerId: 1, timeStamp: now})
    now += 16
    fireEvent.pointerUp(grabZone, {clientY: 380, pointerId: 1, timeStamp: now})

    await waitFor(() =>
      expect(screen.queryByRole('dialog', {name: /Sapiens/i})).not.toBeInTheDocument(),
    )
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

    const shelf = await screen.findByRole('region', {
      name: 'How Do We Understand and Communicate?',
    })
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

    const shelf = await screen.findByRole('region', {
      name: 'How Do We Understand and Communicate?',
    })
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
