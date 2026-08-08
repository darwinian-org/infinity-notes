import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router-dom'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {NotesFallback} from './notes-fallback'
import {Note} from '../interfaces/note'
import {getCachedNote} from '../api/cache'

const note = (path: string, title: string): Note => ({
  path,
  title,
  snippet: '',
  markdown: `# ${title}`,
  linkedFromNotes: [],
})

vi.mock('../api/cache', () => ({
  getCachedNote: vi.fn(),
}))

const mockedGetCachedNote = vi.mocked(getCachedNote)

const LocationProbe = () => {
  const location = useLocation()
  return <output aria-label="location">{location.pathname + location.search}</output>
}

describe('NotesFallback', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('should render only the active note body in the mobile stack', () => {
    render(
      <MemoryRouter>
        <NotesFallback
          bookId="surfaces-and-essences"
          initialNotes={[
            note('Welcome', 'Surfaces and Essences'),
            note('About', 'About These Notes'),
          ]}
          concepts={[]}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', {name: 'About These Notes'}),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', {name: 'Surfaces and Essences'}),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Open Surfaces and Essences'}),
    ).toBeInTheDocument()
  })

  it('should append a linked note to the mobile stack', async () => {
    const user = userEvent.setup()
    mockedGetCachedNote.mockResolvedValue(
      note(
        'threads/Analogy as the Core of Cognition',
        'Analogy as the Core of Cognition',
      ),
    )

    render(
      <MemoryRouter>
        <LocationProbe />
        <NotesFallback
          bookId="surfaces-and-essences"
          initialNotes={[
            {
              ...note('Welcome', 'Surfaces and Essences'),
              markdown:
                '# Surfaces and Essences\n\n[[Analogy as the Core of Cognition]]',
            },
          ]}
          concepts={[]}
        />
      </MemoryRouter>,
    )

    await user.click(
      screen.getByRole('link', {name: 'Analogy as the Core of Cognition'}),
    )

    expect(mockedGetCachedNote).toHaveBeenCalledWith(
      'surfaces-and-essences',
      'Analogy as the Core of Cognition',
    )
    expect(
      await screen.findByRole('heading', {
        name: 'Analogy as the Core of Cognition',
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', {name: 'Surfaces and Essences'}),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('location')).toHaveTextContent(
      '/books/surfaces-and-essences/Welcome?stacked=threads%2FAnalogy+as+the+Core+of+Cognition',
    )
  })

  it('should activate a preceding page from its stack edge', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter
        initialEntries={[
          '/books/surfaces-and-essences/Welcome?stacked=About&stacked=End',
        ]}
      >
        <LocationProbe />
        <NotesFallback
          bookId="surfaces-and-essences"
          initialNotes={[
            note('Welcome', 'Surfaces and Essences'),
            note('About', 'About These Notes'),
            note('End', 'Last Page'),
          ]}
          concepts={[]}
        />
      </MemoryRouter>,
    )

    await user.click(
      screen.getByRole('button', {name: 'Open Surfaces and Essences'}),
    )

    expect(
      screen.getByRole('heading', {name: 'Surfaces and Essences'}),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', {name: 'Last Page'})).not.toBeInTheDocument()
    expect(screen.getByLabelText('location')).toHaveTextContent(
      '/books/surfaces-and-essences/Welcome',
    )
  })

  it('should activate an already stacked wiki-link target', async () => {
    const user = userEvent.setup()
    mockedGetCachedNote.mockResolvedValue(note('Welcome', 'Surfaces and Essences'))

    render(
      <MemoryRouter
        initialEntries={[
          '/books/surfaces-and-essences/Welcome?stacked=About',
        ]}
      >
        <LocationProbe />
        <NotesFallback
          bookId="surfaces-and-essences"
          initialNotes={[
            note('Welcome', 'Surfaces and Essences'),
            {
              ...note('About', 'About These Notes'),
              markdown: '# About These Notes\n\n[[Surfaces and Essences]]',
            },
          ]}
          concepts={[]}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('link', {name: 'Surfaces and Essences'}))

    expect(
      screen.getByRole('heading', {name: 'Surfaces and Essences'}),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', {name: 'About These Notes'}),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('location')).toHaveTextContent(
      '/books/surfaces-and-essences/Welcome',
    )
  })

  it('should render math in the mobile fallback body', () => {
    const {container} = render(
      <MemoryRouter>
        <NotesFallback
          bookId="surfaces-and-essences"
          initialNotes={[
            {
              ...note('Quantum Probability', 'Quantum Probability'),
              markdown: 'Born rule: $P_i = |\\psi_i|^2$.',
            },
          ]}
          concepts={[]}
        />
      </MemoryRouter>,
    )

    expect(container.querySelector('.katex')).toBeInTheDocument()
    expect(container.querySelector('[data-markdown-mode="document"]')).toBeInTheDocument()
  })
})
