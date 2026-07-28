// ABOUTME: Tests for feed-helpers: year parsing, search match, daily pick, kindred relation.
// ABOUTME: Pinned dates and seeded book sets verify deterministic browse behaviour.

import {describe, expect, it} from 'vitest'
import {
  dailyBook,
  feedRelated,
  matchScore,
  selectEditorialRecommendation,
  yearNum,
} from './feed-helpers'
import {
  enrichBooks,
  toPresentationBooks,
  type EnrichedBook,
} from './book-enrichment'

const mkBook = (over: Partial<EnrichedBook>): EnrichedBook => ({
  id: 'x',
  title: 'X',
  authors: ['Anon'],
  description: '',
  noteCount: 0,
  cluster: 'stoic',
  clusterName: 'Stoicism',
  essence: '',
  synthesis: '',
  year: '',
  kindred: [],
  ...over,
})

describe('yearNum', () => {
  it('parses CE numerals', () => {
    expect(yearNum('2011')).toBe(2011)
    expect(yearNum('c.180')).toBe(180)
    expect(yearNum('1532')).toBe(1532)
  })

  it('parses BCE as negative', () => {
    expect(yearNum('c.500 BCE')).toBe(-500)
    expect(yearNum('c.300 BCE')).toBe(-300)
  })

  it('returns 0 for empty or unparseable', () => {
    expect(yearNum('')).toBe(0)
    expect(yearNum('—')).toBe(0)
  })
})

describe('matchScore', () => {
  const book = mkBook({
    id: 'meditations',
    title: 'Meditations',
    authors: ['Marcus Aurelius'],
    essence: 'You only control your response.',
    synthesis: 'An emperor\'s notebook on tranquility.',
    clusterName: 'Stoicism & Self-Mastery',
  })

  it('matches across title, author, essence, synthesis, cluster', () => {
    expect(matchScore(book, 'meditations')).toBe(true)
    expect(matchScore(book, 'aurelius')).toBe(true)
    expect(matchScore(book, 'tranquility')).toBe(true)
    expect(matchScore(book, 'stoicism')).toBe(true)
  })

  it('requires every whitespace-split term to match', () => {
    expect(matchScore(book, 'marcus stoicism')).toBe(true)
    expect(matchScore(book, 'marcus nope')).toBe(false)
  })

  it('is case-insensitive', () => {
    expect(matchScore(book, 'MARCUS')).toBe(true)
  })

  it('returns false when query is empty', () => {
    expect(matchScore(book, '')).toBe(false)
    expect(matchScore(book, '   ')).toBe(false)
  })

  it('matches either Age edition while returning one presentation result', () => {
    const presented = toPresentationBooks(
      enrichBooks([
        {
          id: 'age-of-thinking',
          title: 'The Age of Thinking',
          authors: ['Kim Yong-kyu'],
          description: 'The retained legacy edition route.',
          noteCount: 33,
        },
        {
          id: 'age-of-thinking-en',
          title: 'The Age of Thinking',
          authors: ['Kim Yong-kyu'],
          description: 'Five Greek tools for clear thought.',
          noteCount: 33,
        },
        {
          id: 'age-of-thinking-ko',
          title: '생각의 시대',
          authors: ['김용규'],
          description: '은유와 원리로 생각하는 법.',
          noteCount: 33,
        },
        {
          id: 'sapiens',
          title: 'Sapiens',
          authors: ['Yuval Noah Harari'],
          description: 'A history of humankind.',
          noteCount: 88,
        },
      ]),
    )

    expect(
      presented.filter((candidate) => matchScore(candidate, 'Thinking')),
    ).toHaveLength(1)
    expect(
      presented.filter((candidate) => matchScore(candidate, '생각의 시대')),
    ).toHaveLength(1)
    expect(
      presented.filter((candidate) => matchScore(candidate, '은유')),
    ).toHaveLength(1)
    expect(
      presented.filter((candidate) => matchScore(candidate, 'Sapiens')),
    ).toHaveLength(1)
  })
})

describe('dailyBook', () => {
  const books = [
    mkBook({id: 'a'}),
    mkBook({id: 'b'}),
    mkBook({id: 'c'}),
    mkBook({id: 'd'}),
  ]

  it('is deterministic for the same calendar day', () => {
    const date = new Date('2026-06-03T00:00:00Z')
    expect(dailyBook(books, date)?.id).toBe(dailyBook(books, date)?.id)
  })

  it('rotates by day-of-year', () => {
    const day1 = new Date('2026-01-02T00:00:00Z')
    const day2 = new Date('2026-01-03T00:00:00Z')
    expect(dailyBook(books, day1)?.id).not.toBe(dailyBook(books, day2)?.id)
  })

  it('returns null when no books are available', () => {
    expect(dailyBook([], new Date())).toBeNull()
  })
})

describe('selectEditorialRecommendation', () => {
  const books = [
    mkBook({id: 'sapiens'}),
    mkBook({id: 'nexus'}),
    mkBook({id: 'great-mental-models'}),
  ]
  const schedule = [
    {
      startsOn: '2026-07-01',
      endsOn: '2026-07-14',
      bookId: 'sapiens',
      reason: 'See how shared stories scale cooperation.',
    },
    {
      startsOn: '2026-07-15',
      endsOn: '2026-07-28',
      bookId: 'nexus',
      reason: 'Examine the information networks shaping truth.',
    },
  ]

  it('selects the ordered entry for its explicit calendar window', () => {
    expect(
      selectEditorialRecommendation(
        books,
        schedule,
        new Date('2026-07-14T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'sapiens'}, reason: schedule[0].reason})
    expect(
      selectEditorialRecommendation(
        books,
        schedule,
        new Date('2026-07-15T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'nexus'}, reason: schedule[1].reason})
  })

  it('repeats the editorial windows in later calendar years', () => {
    expect(
      selectEditorialRecommendation(
        books,
        schedule,
        new Date('2027-07-20T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'nexus'}, reason: schedule[1].reason})
  })

  it('matches a calendar window that wraps from December into January', () => {
    const wrappingSchedule = [
      {
        startsOn: '2026-12-29',
        endsOn: '2027-01-03',
        bookId: 'nexus',
        reason: 'Follow the signal across the turn of the year.',
      },
      {
        startsOn: '2026-01-04',
        endsOn: '2026-12-28',
        bookId: 'sapiens',
        reason: 'Return to the human story for the rest of the year.',
      },
    ]

    expect(
      selectEditorialRecommendation(
        books,
        wrappingSchedule,
        new Date('2026-12-30T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'nexus'}})
    expect(
      selectEditorialRecommendation(
        books,
        wrappingSchedule,
        new Date('2027-01-02T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'nexus'}})
    expect(
      selectEditorialRecommendation(
        books,
        wrappingSchedule,
        new Date('2027-01-06T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'sapiens'}})
  })

  it('falls back to the first available scheduled book when the active book is absent', () => {
    expect(
      selectEditorialRecommendation(
        books.filter((book) => book.id !== 'nexus'),
        schedule,
        new Date('2026-07-20T12:00:00Z'),
      ),
    ).toMatchObject({book: {id: 'sapiens'}, reason: schedule[0].reason})
  })

  it('preserves the editorial reason attached to the selected entry', () => {
    const recommendation = selectEditorialRecommendation(
      books,
      schedule,
      new Date('2026-07-20T12:00:00Z'),
    )
    expect(recommendation?.reason).toBe(
      'Examine the information networks shaping truth.',
    )
  })

  it('resolves a presentation group schedule entry to its English-primary book', () => {
    const presented = toPresentationBooks(
      enrichBooks([
        {
          id: 'age-of-thinking',
          title: 'The Age of Thinking',
          authors: ['Kim Yong-kyu'],
          description: 'The retained legacy edition route.',
          noteCount: 33,
        },
        {
          id: 'age-of-thinking-en',
          title: 'The Age of Thinking',
          authors: ['Kim Yong-kyu'],
          description: 'Five Greek tools for clear thought.',
          noteCount: 33,
        },
        {
          id: 'age-of-thinking-ko',
          title: '생각의 시대',
          authors: ['김용규'],
          description: '은유와 원리로 생각하는 법.',
          noteCount: 33,
        },
      ]),
    )
    const ageSchedule = [
      {
        startsOn: '2026-07-28',
        endsOn: '2026-08-10',
        bookId: 'age-of-thinking',
        reason: 'Return to five Greek tools that still shape how we reason.',
      },
    ]

    expect(
      selectEditorialRecommendation(
        presented,
        ageSchedule,
        new Date('2026-08-01T12:00:00Z'),
      ),
    ).toMatchObject({
      book: {
        id: 'age-of-thinking-en',
        presentationGroupId: 'age-of-thinking',
      },
      reason: ageSchedule[0].reason,
    })
  })
})

describe('feedRelated', () => {
  const all = [
    mkBook({id: 'meditations', cluster: 'stoic', kindred: ['frankl']}),
    mkBook({id: 'seneca', cluster: 'stoic'}),
    mkBook({id: 'epictetus', cluster: 'stoic'}),
    mkBook({id: 'frankl', cluster: 'exist'}),
    mkBook({id: 'sisyphus', cluster: 'exist'}),
  ]

  it('returns kindred first, then same-cluster siblings', () => {
    const me = all[0]
    const related = feedRelated(me, all)
    expect(related[0].id).toBe('frankl')
    expect(related.slice(1).map((b) => b.id)).toEqual(
      expect.arrayContaining(['seneca', 'epictetus']),
    )
  })

  it('excludes the book itself', () => {
    const related = feedRelated(all[0], all)
    expect(related.find((b) => b.id === 'meditations')).toBeUndefined()
  })

  it('dedupes when kindred overlap with same-cluster picks', () => {
    const target = mkBook({id: 'target', cluster: 'stoic', kindred: ['seneca']})
    const related = feedRelated(target, [target, ...all])
    const ids = related.map((b) => b.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('caps results at 4 by default', () => {
    const many: EnrichedBook[] = Array.from({length: 10}, (_, i) =>
      mkBook({id: `s${i}`, cluster: 'stoic'}),
    )
    expect(feedRelated(many[0], many).length).toBe(4)
  })

  it('drops references to unknown kindred IDs', () => {
    const orphan = mkBook({id: 'o', cluster: 'stoic', kindred: ['ghost']})
    const related = feedRelated(orphan, [orphan, ...all])
    expect(related.find((b) => b.id === 'ghost')).toBeUndefined()
  })

  it('resolves a kindred presentation-group alias to its primary book', () => {
    const presented = toPresentationBooks(
      enrichBooks([
        {
          id: 'age-of-thinking-en',
          title: 'The Age of Thinking',
          authors: ['Kim Yong-kyu'],
          description: 'Five Greek tools for clear thought.',
          noteCount: 33,
        },
        {
          id: 'age-of-thinking-ko',
          title: '생각의 시대',
          authors: ['김용규'],
          description: '은유와 원리로 생각하는 법.',
          noteCount: 33,
        },
      ]),
    )
    const target = mkBook({
      id: 'surfaces-and-essences',
      cluster: 'science-reality',
      kindred: ['age-of-thinking'],
    })

    expect(feedRelated(target, [target, ...presented])).toMatchObject([
      {
        id: 'age-of-thinking-en',
        presentationGroupId: 'age-of-thinking',
      },
    ])
  })
})
