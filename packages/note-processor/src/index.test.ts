import {
  Note,
  backlinkNames,
  buildBookIndex,
  buildSearchIndex,
  getBreadcrumbChain,
  getConceptPreviews,
  hydrateNote,
  isCoverImagePath,
  loadSearchIndex,
  parseNote,
  parseNoteWithAnalysis,
  resolveNotePath,
  resolveNotePathResult,
  searchIndex,
} from './index'
import {describe, expect, it, vi} from 'vitest'

describe('search index', () => {
  const notes: Note[] = [
    {
      path: 'concepts/Zeugma',
      title: 'Zeugma',
      snippet: 'A word bridges unlike senses.',
      type: 'concept',
      markdown: '# Zeugma\n\nA figure of speech where one word yokes two thoughts.',
      linkedFromNotes: [],
    },
    {
      path: 'threads/Analogy',
      title: 'Analogy as Core',
      snippet: 'The engine of thought.',
      type: 'thread',
      markdown: '# Analogy as Core\n\nCategories grow through zeugma-like extension.',
      linkedFromNotes: [],
    },
  ]

  it('should round-trip through JSON and find notes by body-only terms', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))
    const hits = searchIndex(index, 'yokes')

    expect(hits).toEqual([
      expect.objectContaining({path: 'concepts/Zeugma', title: 'Zeugma'}),
    ])
    expect(hits[0].score).toBeGreaterThan(0)
  })

  it('should rank title matches above body matches', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))
    const hits = searchIndex(index, 'zeugma')

    expect(hits.map((hit) => hit.path)).toEqual([
      'concepts/Zeugma',
      'threads/Analogy',
    ])
  })

  it('should cap results at the given limit', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))

    expect(searchIndex(index, 'zeugma', 1)).toHaveLength(1)
  })

  it('indexes visible aliases and image alt text but not raw URLs', () => {
    const searchable = [
      parseNote(
        'Visible',
        '# Visible\n\n[[Target|Friendly label]] ![Flow diagram](assets/secret-file.png) [Site](https://hidden.example)',
      ),
    ]
    const index = loadSearchIndex(buildSearchIndex(searchable))

    expect(searchIndex(index, 'Friendly')).toHaveLength(1)
    expect(searchIndex(index, 'diagram')).toHaveLength(1)
    expect(searchIndex(index, 'hidden.example')).toHaveLength(0)
    expect(searchIndex(index, 'secret-file')).toHaveLength(0)
  })
})

describe('parseNote', () => {
  it('should parse all book note frontmatter fields', () => {
    const note = parseNote(
      'concepts/Zeugma',
      `---
title: Zeugma
snippet: A word bridges unlike senses.
type: concept
source_chapter: [0, 1]
---

# Zeugma

The concept body.
`,
    )

    expect(note).toMatchObject({
      path: 'concepts/Zeugma',
      title: 'Zeugma',
      snippet: 'A word bridges unlike senses.',
      type: 'concept',
      sourceChapter: [0, 1],
      markdown: '# Zeugma\n\nThe concept body.\n',
      linkedFromNotes: [],
    })
  })

  it('should preserve valid navigation metadata on parsed notes', () => {
    const note = parseNote(
      'concepts/Systems',
      `---
title: Systems
type: concept
volume: 3
status: alias
cross_volume: true
---

# Systems
`,
    )

    expect(note).toMatchObject({
      volume: 3,
      status: 'alias',
      crossVolume: true,
    })
    expect(hydrateNote(note, [note])).toMatchObject({
      volume: 3,
      status: 'alias',
      crossVolume: true,
    })
  })

  it('should ignore unsupported values while preserving an explicit false flag', () => {
    const note = parseNote(
      'concepts/Systems',
      `---
title: Systems
type: concept
volume: 5
status: retired
cross_volume: false
---

# Systems
`,
    )

    expect(note).not.toHaveProperty('volume')
    expect(note).not.toHaveProperty('status')
    expect(note).toHaveProperty('crossVolume', false)
  })

  it('should reject a quoted cross-volume boolean', () => {
    const note = parseNote(
      'concepts/Systems',
      `---
title: Systems
type: concept
cross_volume: "false"
---

# Systems
`,
    )

    expect(note).not.toHaveProperty('crossVolume')
  })

  it('should generate a snippet from non-heading body text when frontmatter omits it', () => {
    const note = parseNote(
      'threads/Root',
      `---
title: Root
type: thread
parent: Parent Thread
---

# Root

First useful sentence.

Second useful sentence.
`,
    )

    expect(note.snippet).toBe('First useful sentence. Second useful sentence.')
    expect(note.parent).toBe('Parent Thread')
  })

  it('should replace image references with their alt text in generated snippets', () => {
    const note = parseNote(
      'concepts/Value',
      `# Value

![Value circulation diagram](assets/value-circulation.png)

Capital moves in cycles.
`,
    )

    expect(note.snippet).toBe('Value circulation diagram Capital moves in cycles.')
  })

  it('should drop image references without alt text from generated snippets', () => {
    const note = parseNote(
      'concepts/Value',
      `# Value

![](assets/fig.png)

Capital moves in cycles.

A second sentence.
`,
    )

    expect(note.snippet).toBe('Capital moves in cycles. A second sentence.')
  })

  it('should omit undefined optional fields so notes serialize through JSON', () => {
    const note = parseNote('Welcome', '# Welcome\n\nStart here.')

    expect(JSON.stringify(note)).toBe(
      '{"path":"Welcome","title":"Welcome","snippet":"Start here.","markdown":"# Welcome\\n\\nStart here.","linkedFromNotes":[]}',
    )
  })

  it('returns shared analysis without changing the public Note shape', () => {
    const parsed = parseNoteWithAnalysis(
      'Alias',
      '# Alias\n\n[[Target|Readable label]] ![Diagram](assets/diagram.png)',
    )

    expect(parsed.note).toEqual(parseNote(
      'Alias',
      '# Alias\n\n[[Target|Readable label]] ![Diagram](assets/diagram.png)',
    ))
    expect(parsed.note.snippet).toBe('Readable label Diagram')
    expect(parsed.analysis.links).toEqual([
      expect.objectContaining({target: 'Target', label: 'Readable label'}),
    ])
  })
})

describe('book cover metadata', () => {
  it('accepts only a safe assets-relative cover path', () => {
    expect(isCoverImagePath('assets/cover.jpg')).toBe(true)
    expect(isCoverImagePath('assets/covers/edition-1.webp')).toBe(true)

    expect(isCoverImagePath('../cover.jpg')).toBe(false)
    expect(isCoverImagePath('assets/../cover.jpg')).toBe(false)
    expect(isCoverImagePath('https://example.com/cover.jpg')).toBe(false)
    expect(isCoverImagePath('assets\\cover.jpg')).toBe(false)
    expect(isCoverImagePath('assets/%2e%2e/cover.jpg')).toBe(false)
    expect(isCoverImagePath('assets/cover%2Falternate.jpg')).toBe(false)
    expect(isCoverImagePath('assets/cover%5Calternate.jpg')).toBe(false)
    expect(isCoverImagePath('assets/cover%')).toBe(false)
  })
})

describe('link resolution', () => {
  const notes = [
    parseNote('Welcome', '# Welcome'),
    parseNote('concepts/Zeugma', '# Zeugma'),
    parseNote('threads/Zeugma', '# Thread Zeugma'),
  ]

  it('should resolve exact paths before basename matches', () => {
    expect(resolveNotePath('concepts/Zeugma', notes)).toBe('concepts/Zeugma')
  })

  it('should resolve unique basenames across subdirectories', () => {
    expect(resolveNotePath('Welcome', notes)).toBe('Welcome')
  })

  it('should warn and return first path for ambiguous basename matches', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(resolveNotePath('Zeugma', notes)).toBe('concepts/Zeugma')
    expect(warn).toHaveBeenCalledWith(
      'Ambiguous link "Zeugma" matches: concepts/Zeugma, threads/Zeugma',
    )
  })

  it('should return null for missing links', () => {
    expect(resolveNotePath('Missing', notes)).toBeNull()
  })

  it('distinguishes resolved, ambiguous, and unresolved links', () => {
    expect(resolveNotePathResult('Welcome', notes)).toEqual({
      status: 'resolved',
      path: 'Welcome',
    })
    expect(resolveNotePathResult('Zeugma', notes)).toEqual({
      status: 'ambiguous',
      paths: ['concepts/Zeugma', 'threads/Zeugma'],
    })
    expect(resolveNotePathResult('Missing', notes)).toEqual({
      status: 'unresolved',
    })
  })
})

describe('backlinkNames', () => {
  it('should extract all wiki-style links from markdown', () => {
    expect(backlinkNames('Read [[Analogy]] and [[concepts/Zeugma]].')).toEqual([
      'Analogy',
      'concepts/Zeugma',
    ])
  })

  it('should resolve only the target portion of aliased wiki-style links', () => {
    expect(
      backlinkNames(
        'Read [[threads/Analogy|the central argument]] and [[concepts/Zeugma|this concept]].',
      ),
    ).toEqual(['threads/Analogy', 'concepts/Zeugma'])
  })

  it('extracts alias targets while ignoring code and ordinary link labels', () => {
    expect(
      backlinkNames(
        '[[Target|Alias]] `[[Inline]]` [ordinary [[label]]](https://example.com)',
      ),
    ).toEqual(['Target'])
  })
})

describe('hydration', () => {
  const notes = [
    parseNote('Welcome', '# Welcome\n\nStart at [[Zeugma]].'),
    parseNote(
      'concepts/Zeugma',
      `---
title: Zeugma
type: concept
---

# Zeugma
`,
    ),
    parseNote(
      'threads/Root',
      `---
title: Root
type: thread
---

# Root

Use [[Zeugma]].
`,
    ),
    parseNote(
      'threads/Child',
      `---
title: Child
type: thread
parent: Root
---

# Child
`,
    ),
  ]

  it('should hydrate backlinks while excluding Welcome backlinks', () => {
    const note = hydrateNote(notes[1], notes)

    expect(note.linkedFromNotes).toEqual([
      expect.objectContaining({path: 'threads/Root', type: 'thread'}),
    ])
  })

  it('should build root-to-parent breadcrumbs', () => {
    expect(getBreadcrumbChain(notes[3], notes)).toEqual([
      expect.objectContaining({path: 'threads/Root', type: 'thread'}),
    ])
  })

  it('should return sorted concept previews', () => {
    expect(getConceptPreviews(notes)).toEqual([
      expect.objectContaining({path: 'concepts/Zeugma', type: 'concept'}),
    ])
  })
})

describe('buildBookIndex', () => {
  it('should build two-tier previews, hydrated notes, concepts, and adjacency graph', () => {
    const notes = [
      parseNote('Welcome', '# Welcome\n\nStart with [[Zeugma]].'),
      parseNote(
        'concepts/Zeugma',
        `---
title: Zeugma
snippet: A word bridges unlike senses.
type: concept
---

# Zeugma
`,
      ),
      parseNote(
        'threads/Words',
        `---
title: Words
type: thread
---

# Words

Use [[Zeugma]].
`,
      ),
    ]

    const index = buildBookIndex(notes)

    expect(index.previews).toEqual([
      expect.objectContaining({path: 'Welcome'}),
      expect.objectContaining({path: 'concepts/Zeugma', type: 'concept'}),
      expect.objectContaining({path: 'threads/Words', type: 'thread'}),
    ])
    expect(index.previews[0]).not.toHaveProperty('markdown')
    expect(index.previews[0]).not.toHaveProperty('volume')
    expect(index.previews[0]).not.toHaveProperty('status')
    expect(index.previews[0]).not.toHaveProperty('crossVolume')
    expect(index.concepts).toEqual([
      expect.objectContaining({path: 'concepts/Zeugma', type: 'concept'}),
    ])
    expect(index.notes['concepts/Zeugma'].linkedFromNotes).toEqual([
      expect.objectContaining({path: 'threads/Words'}),
    ])
    expect(index.graph).toEqual({
      Welcome: ['concepts/Zeugma'],
      'concepts/Zeugma': [],
      'threads/Words': ['concepts/Zeugma'],
    })
  })

  it('should use aliased backlink targets in graph and hydration indexes', () => {
    const notes = [
      parseNote('Welcome', '# Welcome\n\nStart with [[threads/Root|the argument]].'),
      parseNote('threads/Root', '# Root\n\nUse [[concepts/Zeugma|this concept]].'),
      parseNote('concepts/Zeugma', '# Zeugma'),
    ]

    const index = buildBookIndex(notes)

    expect(index.graph).toMatchObject({
      Welcome: ['threads/Root'],
      'threads/Root': ['concepts/Zeugma'],
    })
    expect(index.notes['concepts/Zeugma'].linkedFromNotes).toEqual([
      expect.objectContaining({path: 'threads/Root'}),
    ])
  })

  it('should include optional navigation metadata in book previews', () => {
    const index = buildBookIndex([
      parseNote(
        'concepts/Systems',
        `---
title: Systems
type: concept
volume: 3
status: merged
cross_volume: true
---

# Systems
`,
      ),
    ])

    expect(index.previews).toEqual([
      expect.objectContaining({
        path: 'concepts/Systems',
        volume: 3,
        status: 'merged',
        crossVolume: true,
      }),
    ])
  })

  it('should preserve an explicit false cross-volume flag in book previews', () => {
    const index = buildBookIndex([
      parseNote(
        'concepts/Systems',
        `---
title: Systems
type: concept
volume: 3
cross_volume: false
---

# Systems
`,
      ),
    ])

    expect(index.previews).toEqual([
      expect.objectContaining({
        path: 'concepts/Systems',
        volume: 3,
        crossVolume: false,
      }),
    ])
  })

  it('uses supplied analyses as the graph source of truth', () => {
    const source = parseNote('Source', 'No Markdown links here.')
    const target = parseNote('Target', '# Target')
    const parsed = parseNoteWithAnalysis('Synthetic', '[[Target]]').analysis

    const index = buildBookIndex(
      [source, target],
      new Map([
        ['Source', parsed],
        ['Target', parseNoteWithAnalysis('Target', '# Target').analysis],
      ]),
    )

    expect(index.graph.Source).toEqual(['Target'])
    expect(index.notes.Target.linkedFromNotes).toEqual([
      expect.objectContaining({path: 'Source'}),
    ])
  })
})
