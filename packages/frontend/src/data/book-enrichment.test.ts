// ABOUTME: Tests for the enrichment merge — BookMeta gets cluster/essence/synthesis/kindred,
// ABOUTME: with safe fallbacks when no curated entry exists for a given book id.

import {describe, expect, it} from 'vitest'
import type {BookMeta} from '@infinity-notes/note-processor'
import {
  CLUSTERS,
  PUBLISHED_CATALOG_IDS,
  UNCATEGORIZED_CLUSTER_ID,
  enrichBook,
  enrichBooks,
  getCluster,
  toPresentationBooks,
} from './book-enrichment'

const sapiens: BookMeta = {
  id: 'sapiens',
  title: 'Sapiens: A Brief History of Humankind',
  authors: ['Yuval Noah Harari'],
  description:
    'A history of Homo sapiens organized around cooperation, myths, empires, markets, science, and power.',
  noteCount: 60,
}

const unknownBook: BookMeta = {
  id: 'made-up-book-id',
  title: 'A Book Not In Enrichment',
  authors: ['Nobody'],
  description: 'Two sentences. This is the second one.',
  noteCount: 1,
}

describe('enrichBook', () => {
  it('applies curated enrichment when present', () => {
    const enriched = enrichBook(sapiens)
    expect(enriched.cluster).not.toBe(UNCATEGORIZED_CLUSTER_ID)
    expect(enriched.essence.length).toBeGreaterThan(0)
    expect(enriched.synthesis.length).toBeGreaterThan(0)
    expect(enriched.year).not.toBe('')
    expect(enriched.clusterName).toBe(getCluster(enriched.cluster)?.name)
  })

  it('falls back gracefully for books without enrichment', () => {
    const enriched = enrichBook(unknownBook)
    expect(enriched.cluster).toBe(UNCATEGORIZED_CLUSTER_ID)
    expect(enriched.essence).toBe('Two sentences.')
    expect(enriched.synthesis).toBe(unknownBook.description)
    expect(enriched.year).toBe('')
    expect(enriched.kindred).toEqual([])
    expect(enriched.clusterName).toBe(
      getCluster(UNCATEGORIZED_CLUSTER_ID)?.name,
    )
  })

  it('preserves all BookMeta fields verbatim', () => {
    const enriched = enrichBook(sapiens)
    expect(enriched.id).toBe(sapiens.id)
    expect(enriched.title).toBe(sapiens.title)
    expect(enriched.authors).toEqual(sapiens.authors)
    expect(enriched.description).toBe(sapiens.description)
    expect(enriched.noteCount).toBe(sapiens.noteCount)
  })
})

describe('enrichBooks', () => {
  it('preserves input order', () => {
    const order = [unknownBook, sapiens]
    const enriched = enrichBooks(order)
    expect(enriched.map((b) => b.id)).toEqual(['made-up-book-id', 'sapiens'])
  })
})

describe('toPresentationBooks', () => {
  const ageEnglish: BookMeta = {
    id: 'age-of-thinking-en',
    title: 'The Age of Thinking',
    authors: ['Kim Yong-kyu'],
    description: 'Five Greek tools for thinking clearly.',
    noteCount: 33,
  }
  const ageKorean: BookMeta = {
    id: 'age-of-thinking-ko',
    title: '생각의 시대',
    authors: ['김용규'],
    description: '은유와 원리, 문법으로 생각하는 법.',
    noteCount: 33,
  }

  it('represents the Age language editions as one English-primary card', () => {
    const unrelated = enrichBook(sapiens)
    const raw = [unrelated, enrichBook(ageKorean), enrichBook(ageEnglish)]

    const presented = toPresentationBooks(raw)

    expect(presented.map((book) => book.id)).toEqual([
      'sapiens',
      'age-of-thinking-en',
    ])
    expect(presented[1]).toMatchObject({
      id: 'age-of-thinking-en',
      title: 'The Age of Thinking',
      editions: [
        {label: 'EN', bookId: 'age-of-thinking-en'},
        {label: '한국어', bookId: 'age-of-thinking-ko'},
      ],
    })
    expect(presented[0]).toBe(unrelated)
  })

  it('does not mutate either raw edition', () => {
    const raw = [enrichBook(ageEnglish), enrichBook(ageKorean)]
    const snapshot = structuredClone(raw)

    toPresentationBooks(raw)

    expect(raw).toEqual(snapshot)
  })

  it('suppresses the legacy Age record when both language editions are available', () => {
    const legacyAge: BookMeta = {
      id: 'age-of-thinking',
      title: 'The Age of Thinking',
      authors: ['Kim Yong-kyu'],
      description: 'The retained legacy edition route.',
      noteCount: 33,
    }
    const raw = enrichBooks([legacyAge, ageKorean, ageEnglish])

    const presented = toPresentationBooks(raw)

    expect(presented).toHaveLength(1)
    expect(presented[0]).toMatchObject({
      id: 'age-of-thinking-en',
      presentationGroupId: 'age-of-thinking',
      editions: [
        {label: 'EN', bookId: 'age-of-thinking-en'},
        {label: '한국어', bookId: 'age-of-thinking-ko'},
      ],
    })
    expect(
      presented[0].editions?.some(
        (edition) => edition.bookId === 'age-of-thinking',
      ),
    ).toBe(false)
    expect(raw.map((book) => book.id)).toContain('age-of-thinking')
  })
})

describe('published catalog curation', () => {
  const expectedPublishedCatalogIds = [
    '21st-century-monetary-policy',
    'a-history-of-religious-ideas',
    'a-theory-of-justice',
    'a-world-appears',
    'addiction-by-design',
    'after-virtue',
    'age-of-thinking',
    'age-of-thinking-en',
    'age-of-thinking-ko',
    'algorithms-to-live-by',
    'americana',
    'analysing-and-interpreting-the-yield-curve',
    'anarchy-state-and-utopia',
    'basic-writings-of-john-stuart-mill',
    'bayesians-versus-frequentists',
    'between-facts-and-norms',
    'big-debt-crises',
    'capital',
    'capital-and-ideology',
    'capital-volume-i',
    'changing-world-order',
    'complete-conversations-with-god',
    'complexity',
    'constitution-of-knowledge',
    'debt-the-first-5000-years',
    'democracy-in-america',
    'devil-take-the-hindmost',
    'discipline-and-punish',
    'discourse-on-the-origin-of-inequality',
    'discourses-on-livy',
    'efficiently-inefficient',
    'fabric-of-reality',
    'fault-lines',
    'finite-and-infinite-games',
    'founding-sales',
    'from-mathematics-to-generic-programming',
    'from-signal-to-symbol',
    'from-tulips-to-bitcoins',
    'genesis-ai-hope-and-the-human-spirit',
    'getting-more',
    'gifts-of-athena',
    'godel-escher-bach',
    'great-mental-models',
    'hegels-world-revolutions',
    'high-growth-handbook',
    'homo-deus',
    'hooked',
    'house-of-rothschild',
    'how-to-solve-it',
    'how-to-win-friends-and-influence-people',
    'intellectuals-and-society',
    'market-design',
    'mastery',
    'mastra-guidebook',
    'material-world',
    'mathematical-finance',
    'measure-what-matters',
    'modern-poker-theory',
    'mystery-of-capital',
    'narrative-and-numbers',
    'nexus',
    'noise',
    'on-liberty',
    'on-task',
    'on-the-edge',
    'on-the-genealogy-of-morality',
    'on-the-republic',
    'on-war',
    'one-mans-view-of-the-world',
    'philosophy-of-science',
    'physics-of-wall-street',
    'politics',
    'politics-as-a-vocation',
    'poor-charlies-almanack',
    'power-and-progress',
    'power-law',
    'power-of-creative-destruction',
    'price-wars',
    'range',
    'reflections-on-the-revolution-in-france',
    'republic',
    'republicanism',
    'sapiens',
    'secrets-of-sand-hill-road',
    'shape',
    'sparks-of-genius',
    'square-and-tower',
    'stabilizing-an-unstable-economy',
    'state-and-revolution',
    'story',
    'strategy-a-history',
    'structures',
    'superagency',
    'superforecasting',
    'surfaces-and-essences',
    'technological-republic',
    'the-art-of-thinking-clearly',
    'the-art-of-war',
    'the-beginning-of-infinity',
    'the-book-of-elon',
    'the-city-of-god',
    'the-communist-manifesto',
    'the-constitution-of-liberty',
    'the-contrarian',
    'the-end-of-the-free-market',
    'the-future-of-money',
    'the-infinity-machine',
    'the-information',
    'the-intelligent-investor',
    'the-king-of-oil',
    'the-land-trap',
    'the-little-prince',
    'the-man-who-solved-the-market',
    'the-new-lombard-street',
    'the-order-of-time',
    'the-origins-of-totalitarianism',
    'the-pleistocene-social-contract',
    'the-price-of-time',
    'the-price-of-tomorrow',
    'the-prince',
    'the-rockefellers',
    'the-sages',
    'the-social-contract',
    'the-soros-lectures',
    'the-spirit-of-the-laws',
    'the-world-for-sale',
    'theological-political-treatise',
    'theory-and-reality',
    'thinking-in-bets',
    'thinking-in-systems',
    'this-is-strategy',
    'total-freedom',
    'trades-quotes-and-prices',
    'trillion-dollar-triage',
    'trump-the-art-of-the-deal',
    'two-paths-to-prosperity',
    'two-treatises-of-government',
    'uncountable',
    'understanding-media',
    'ways-of-seeing',
    'we-who-wrestle-with-god',
    'what-is-power',
    'who-gets-what-and-why',
    'why-we-sleep',
    'working-backwards',
    'world-of-oil-derivatives',
  ] as const

  const expectedShelfByCatalogId = {
    'surfaces-and-essences': 'understand-communicate',
    'age-of-thinking': 'understand-communicate',
    'age-of-thinking-en': 'understand-communicate',
    'age-of-thinking-ko': 'understand-communicate',
    'fabric-of-reality': 'reality',
    'a-world-appears': 'reality',
    sapiens: 'history',
    americana: 'history',
    'square-and-tower': 'structures-power',
    capital: 'structures-power',
    nexus: 'structures-power',
    'narrative-and-numbers': 'coordination',
    'market-design': 'coordination',
    'capital-and-ideology': 'coordination',
    'homo-deus': 'future-building',
    'the-infinity-machine': 'value',
    'mastra-guidebook': 'future-building',
    'the-book-of-elon': 'decisions',
    'great-mental-models': 'decisions',
    'measure-what-matters': 'decisions',
    'ways-of-seeing': 'understand-communicate',
    'godel-escher-bach': 'understand-communicate',
    'house-of-rothschild': 'structures-power',
    'mystery-of-capital': 'value',
    'hegels-world-revolutions': 'history',
    'power-of-creative-destruction': 'future-building',
    'gifts-of-athena': 'history',
    'technological-republic': 'future-building',
    'addiction-by-design': 'structures-power',
    'on-the-edge': 'human-potential',
    'the-sages': 'decisions',
    'power-law': 'value',
    shape: 'understand-communicate',
    uncountable: 'understand-communicate',
    'thinking-in-bets': 'decisions',
    'the-information': 'understand-communicate',
    'complete-conversations-with-god': 'reality',
    'getting-more': 'coordination',
    'this-is-strategy': 'decisions',
    'founding-sales': 'coordination',
    'what-is-power': 'structures-power',
    'genesis-ai-hope-and-the-human-spirit': 'future-building',
    'how-to-win-friends-and-influence-people': 'human-potential',
    'poor-charlies-almanack': 'decisions',
    'from-tulips-to-bitcoins': 'value',
    'power-and-progress': 'future-building',
    'debt-the-first-5000-years': 'value',
    'the-pleistocene-social-contract': 'history',
    'high-growth-handbook': 'coordination',
    'we-who-wrestle-with-god': 'reality',
    noise: 'decisions',
    'trump-the-art-of-the-deal': 'decisions',
    story: 'understand-communicate',
    'the-rockefellers': 'history',
    'the-land-trap': 'structures-power',
    'the-little-prince': 'understand-communicate',
    'the-order-of-time': 'reality',
    'basic-writings-of-john-stuart-mill': 'structures-power',
    'two-paths-to-prosperity': 'coordination',
    'sparks-of-genius': 'human-potential',
    'from-signal-to-symbol': 'understand-communicate',
    hooked: 'structures-power',
    'bayesians-versus-frequentists': 'decisions',
    'total-freedom': 'human-potential',
    'thinking-in-systems': 'decisions',
    'the-contrarian': 'structures-power',
    'structures': 'reality',
    'the-end-of-the-free-market': 'structures-power',
    'the-future-of-money': 'value',
    'the-art-of-thinking-clearly': 'decisions',
    'the-man-who-solved-the-market': 'value',
    'big-debt-crises': 'value',
    'analysing-and-interpreting-the-yield-curve': 'value',
      '21st-century-monetary-policy': 'history',
    'algorithms-to-live-by': 'decisions',
    'changing-world-order': 'civilization-machinery',
    'complexity': 'decisions',
    'constitution-of-knowledge': 'reality',
    'devil-take-the-hindmost': 'value',
    'efficiently-inefficient': 'value',
    'fault-lines': 'structures-power',
    'finite-and-infinite-games': 'human-potential',
    'how-to-solve-it': 'reality',
    'intellectuals-and-society': 'structures-power',
    'mastery': 'human-potential',
    'material-world': 'civilization-machinery',
    'mathematical-finance': 'value',
    'modern-poker-theory': 'decisions',
    'politics-as-a-vocation': 'structures-power',
    'discourse-on-the-origin-of-inequality': 'history',
    'the-communist-manifesto': 'history',
    'capital-volume-i': 'structures-power',
    'discourses-on-livy': 'structures-power',
    'the-constitution-of-liberty': 'structures-power',
    'a-theory-of-justice': 'structures-power',
    'the-spirit-of-the-laws': 'structures-power',
    'between-facts-and-norms': 'structures-power',
    'theological-political-treatise': 'structures-power',
    'two-treatises-of-government': 'structures-power',
    'republic': 'structures-power',
    'on-liberty': 'structures-power',
    'on-task': 'human-potential',
    'on-war': 'structures-power',
    'one-mans-view-of-the-world': 'civilization-machinery',
    'philosophy-of-science': 'reality',
    'physics-of-wall-street': 'reality',
    'price-wars': 'civilization-machinery',
    'range': 'human-potential',
    'secrets-of-sand-hill-road': 'value',
    'stabilizing-an-unstable-economy': 'value',
    'strategy-a-history': 'structures-power',
    'superagency': 'future-building',
    'superforecasting': 'decisions',
    'the-art-of-war': 'structures-power',
    'the-beginning-of-infinity': 'reality',
    'the-king-of-oil': 'civilization-machinery',
    'the-new-lombard-street': 'value',
    'the-price-of-time': 'value',
    'the-price-of-tomorrow': 'value',
    'the-soros-lectures': 'value',
    'the-world-for-sale': 'civilization-machinery',
    'theory-and-reality': 'reality',
    'trades-quotes-and-prices': 'value',
    'trillion-dollar-triage': 'value',
    'understanding-media': 'understand-communicate',
    'who-gets-what-and-why': 'coordination',
    'why-we-sleep': 'human-potential',
    'working-backwards': 'structures-power',
    'world-of-oil-derivatives': 'civilization-machinery',
    'a-history-of-religious-ideas': 'history',
    'from-mathematics-to-generic-programming': 'reality',
    'the-intelligent-investor': 'value',
    'after-virtue': 'structures-power',
    'anarchy-state-and-utopia': 'structures-power',
    'democracy-in-america': 'structures-power',
    'discipline-and-punish': 'structures-power',
    'on-the-genealogy-of-morality': 'structures-power',
    'on-the-republic': 'structures-power',
    politics: 'structures-power',
    'reflections-on-the-revolution-in-france': 'structures-power',
    republicanism: 'structures-power',
    'state-and-revolution': 'structures-power',
    'the-city-of-god': 'structures-power',
    'the-origins-of-totalitarianism': 'structures-power',
    'the-prince': 'structures-power',
    'the-social-contract': 'structures-power',
} satisfies Record<(typeof expectedPublishedCatalogIds)[number], string>

  const expectedPresentationIds = [
    '21st-century-monetary-policy',
    'a-history-of-religious-ideas',
    'a-theory-of-justice',
    'a-world-appears',
    'addiction-by-design',
    'after-virtue',
    'age-of-thinking-en',
    'algorithms-to-live-by',
    'americana',
    'analysing-and-interpreting-the-yield-curve',
    'anarchy-state-and-utopia',
    'basic-writings-of-john-stuart-mill',
    'bayesians-versus-frequentists',
    'between-facts-and-norms',
    'big-debt-crises',
    'capital',
    'capital-and-ideology',
    'capital-volume-i',
    'changing-world-order',
    'complete-conversations-with-god',
    'complexity',
    'constitution-of-knowledge',
    'debt-the-first-5000-years',
    'democracy-in-america',
    'devil-take-the-hindmost',
    'discipline-and-punish',
    'discourse-on-the-origin-of-inequality',
    'discourses-on-livy',
    'efficiently-inefficient',
    'fabric-of-reality',
    'fault-lines',
    'finite-and-infinite-games',
    'founding-sales',
    'from-mathematics-to-generic-programming',
    'from-signal-to-symbol',
    'from-tulips-to-bitcoins',
    'genesis-ai-hope-and-the-human-spirit',
    'getting-more',
    'gifts-of-athena',
    'godel-escher-bach',
    'great-mental-models',
    'hegels-world-revolutions',
    'high-growth-handbook',
    'homo-deus',
    'hooked',
    'house-of-rothschild',
    'how-to-solve-it',
    'how-to-win-friends-and-influence-people',
    'intellectuals-and-society',
    'market-design',
    'mastery',
    'mastra-guidebook',
    'material-world',
    'mathematical-finance',
    'measure-what-matters',
    'modern-poker-theory',
    'mystery-of-capital',
    'narrative-and-numbers',
    'nexus',
    'noise',
    'on-liberty',
    'on-task',
    'on-the-edge',
    'on-the-genealogy-of-morality',
    'on-the-republic',
    'on-war',
    'one-mans-view-of-the-world',
    'philosophy-of-science',
    'physics-of-wall-street',
    'politics',
    'politics-as-a-vocation',
    'poor-charlies-almanack',
    'power-and-progress',
    'power-law',
    'power-of-creative-destruction',
    'price-wars',
    'range',
    'reflections-on-the-revolution-in-france',
    'republic',
    'republicanism',
    'sapiens',
    'secrets-of-sand-hill-road',
    'shape',
    'sparks-of-genius',
    'square-and-tower',
    'stabilizing-an-unstable-economy',
    'state-and-revolution',
    'story',
    'strategy-a-history',
    'structures',
    'superagency',
    'superforecasting',
    'surfaces-and-essences',
    'technological-republic',
    'the-art-of-thinking-clearly',
    'the-art-of-war',
    'the-beginning-of-infinity',
    'the-book-of-elon',
    'the-city-of-god',
    'the-communist-manifesto',
    'the-constitution-of-liberty',
    'the-contrarian',
    'the-end-of-the-free-market',
    'the-future-of-money',
    'the-infinity-machine',
    'the-information',
    'the-intelligent-investor',
    'the-king-of-oil',
    'the-land-trap',
    'the-little-prince',
    'the-man-who-solved-the-market',
    'the-new-lombard-street',
    'the-order-of-time',
    'the-origins-of-totalitarianism',
    'the-pleistocene-social-contract',
    'the-price-of-time',
    'the-price-of-tomorrow',
    'the-prince',
    'the-rockefellers',
    'the-sages',
    'the-social-contract',
    'the-soros-lectures',
    'the-spirit-of-the-laws',
    'the-world-for-sale',
    'theological-political-treatise',
    'theory-and-reality',
    'thinking-in-bets',
    'thinking-in-systems',
    'this-is-strategy',
    'total-freedom',
    'trades-quotes-and-prices',
    'trillion-dollar-triage',
    'trump-the-art-of-the-deal',
    'two-paths-to-prosperity',
    'two-treatises-of-government',
    'uncountable',
    'understanding-media',
    'ways-of-seeing',
    'we-who-wrestle-with-god',
    'what-is-power',
    'who-gets-what-and-why',
    'why-we-sleep',
    'working-backwards',
    'world-of-oil-derivatives',
]

  const reciprocalKindredPairs = [
    ['capital', 'americana'],
    ['capital', 'capital-and-ideology'],
    ['narrative-and-numbers', 'market-design'],
    ['great-mental-models', 'measure-what-matters'],
    ['great-mental-models', 'the-book-of-elon'],
    ['homo-deus', 'the-infinity-machine'],
    ['mastra-guidebook', 'the-infinity-machine'],
    ['surfaces-and-essences', 'ways-of-seeing'],
    ['surfaces-and-essences', 'the-little-prince'],
    ['ways-of-seeing', 'the-little-prince'],
    ['story', 'the-little-prince'],
    ['surfaces-and-essences', 'godel-escher-bach'],
    ['fabric-of-reality', 'godel-escher-bach'],
    ['great-mental-models', 'godel-escher-bach'],
    ['great-mental-models', 'on-the-edge'],
    ['great-mental-models', 'the-sages'],
    ['nexus', 'ways-of-seeing'],
    ['nexus', 'addiction-by-design'],
    ['capital', 'house-of-rothschild'],
    ['capital', 'mystery-of-capital'],
    ['square-and-tower', 'house-of-rothschild'],
    ['square-and-tower', 'hegels-world-revolutions'],
    ['americana', 'house-of-rothschild'],
    ['americana', 'gifts-of-athena'],
    ['americana', 'power-of-creative-destruction'],
    ['capital-and-ideology', 'mystery-of-capital'],
    ['capital-and-ideology', 'hegels-world-revolutions'],
    ['market-design', 'mystery-of-capital'],
    ['mastra-guidebook', 'technological-republic'],
    ['the-infinity-machine', 'technological-republic'],
    ['the-infinity-machine', 'power-law'],
    ['surfaces-and-essences', 'shape'],
    ['surfaces-and-essences', 'uncountable'],
    ['godel-escher-bach', 'shape'],
    ['godel-escher-bach', 'uncountable'],
    ['great-mental-models', 'shape'],
    ['ways-of-seeing', 'shape'],
    ['fabric-of-reality', 'uncountable'],
    ['great-mental-models', 'thinking-in-bets'],
    ['on-the-edge', 'thinking-in-bets'],
    ['the-sages', 'thinking-in-bets'],
    ['measure-what-matters', 'thinking-in-bets'],
    ['nexus', 'the-information'],
    ['godel-escher-bach', 'the-information'],
    ['shape', 'the-information'],
    ['surfaces-and-essences', 'the-information'],
    ['a-world-appears', 'complete-conversations-with-god'],
    ['fabric-of-reality', 'complete-conversations-with-god'],
    ['sapiens', 'complete-conversations-with-god'],
    ['market-design', 'getting-more'],
    ['measure-what-matters', 'getting-more'],
    ['thinking-in-bets', 'getting-more'],
    ['great-mental-models', 'this-is-strategy'],
    ['measure-what-matters', 'this-is-strategy'],
    ['thinking-in-bets', 'this-is-strategy'],
    ['the-book-of-elon', 'this-is-strategy'],
    ['getting-more', 'founding-sales'],
    ['market-design', 'founding-sales'],
    ['measure-what-matters', 'founding-sales'],
    ['power-law', 'founding-sales'],
    ['square-and-tower', 'what-is-power'],
    ['nexus', 'what-is-power'],
    ['capital-and-ideology', 'what-is-power'],
    ['hegels-world-revolutions', 'what-is-power'],
    ['technological-republic', 'genesis-ai-hope-and-the-human-spirit'],
    ['nexus', 'genesis-ai-hope-and-the-human-spirit'],
    ['the-book-of-elon', 'genesis-ai-hope-and-the-human-spirit'],
    ['the-infinity-machine', 'genesis-ai-hope-and-the-human-spirit'],
    ['getting-more', 'how-to-win-friends-and-influence-people'],
    ['founding-sales', 'how-to-win-friends-and-influence-people'],
    ['what-is-power', 'how-to-win-friends-and-influence-people'],
    ['the-sages', 'how-to-win-friends-and-influence-people'],
    ['great-mental-models', 'poor-charlies-almanack'],
    ['thinking-in-bets', 'poor-charlies-almanack'],
    ['the-sages', 'poor-charlies-almanack'],
    ['on-the-edge', 'poor-charlies-almanack'],
    ['power-law', 'from-tulips-to-bitcoins'],
    ['on-the-edge', 'from-tulips-to-bitcoins'],
    ['the-sages', 'from-tulips-to-bitcoins'],
    ['thinking-in-bets', 'from-tulips-to-bitcoins'],
    ['power-of-creative-destruction', 'power-and-progress'],
    ['technological-republic', 'power-and-progress'],
    ['gifts-of-athena', 'power-and-progress'],
    ['mystery-of-capital', 'power-and-progress'],
    ['capital', 'debt-the-first-5000-years'],
    ['capital-and-ideology', 'debt-the-first-5000-years'],
    ['mystery-of-capital', 'debt-the-first-5000-years'],
    ['square-and-tower', 'debt-the-first-5000-years'],
    ['sapiens', 'the-pleistocene-social-contract'],
    ['gifts-of-athena', 'the-pleistocene-social-contract'],
    ['what-is-power', 'the-pleistocene-social-contract'],
    ['debt-the-first-5000-years', 'the-pleistocene-social-contract'],
    ['founding-sales', 'high-growth-handbook'],
    ['this-is-strategy', 'high-growth-handbook'],
    ['measure-what-matters', 'high-growth-handbook'],
    ['power-law', 'high-growth-handbook'],
    ['complete-conversations-with-god', 'we-who-wrestle-with-god'],
    ['a-world-appears', 'we-who-wrestle-with-god'],
    ['fabric-of-reality', 'we-who-wrestle-with-god'],
    ['sapiens', 'we-who-wrestle-with-god'],
    ['thinking-in-bets', 'noise'],
    ['great-mental-models', 'noise'],
    ['getting-more', 'trump-the-art-of-the-deal'],
    ['this-is-strategy', 'trump-the-art-of-the-deal'],
    ['the-book-of-elon', 'trump-the-art-of-the-deal'],
    ['ways-of-seeing', 'story'],
    ['the-information', 'story'],
    ['this-is-strategy', 'story'],
    ['house-of-rothschild', 'the-rockefellers'],
    ['americana', 'the-rockefellers'],
    ['square-and-tower', 'the-rockefellers'],
    ['mystery-of-capital', 'the-land-trap'],
    ['capital-and-ideology', 'the-land-trap'],
    ['debt-the-first-5000-years', 'the-land-trap'],
    ['fabric-of-reality', 'the-order-of-time'],
    ['uncountable', 'the-order-of-time'],
    ['capital-and-ideology', 'basic-writings-of-john-stuart-mill'],
    ['what-is-power', 'basic-writings-of-john-stuart-mill'],
    ['gifts-of-athena', 'two-paths-to-prosperity'],
    ['hegels-world-revolutions', 'two-paths-to-prosperity'],
    ['surfaces-and-essences', 'sparks-of-genius'],
    ['great-mental-models', 'sparks-of-genius'],
    ['godel-escher-bach', 'sparks-of-genius'],
    ['the-information', 'from-signal-to-symbol'],
    ['godel-escher-bach', 'from-signal-to-symbol'],
    ['the-pleistocene-social-contract', 'from-signal-to-symbol'],
    ['addiction-by-design', 'hooked'],
    ['nexus', 'hooked'],
    ['this-is-strategy', 'hooked'],
    ['great-mental-models', 'bayesians-versus-frequentists'],
    ['thinking-in-bets', 'bayesians-versus-frequentists'],
    ['noise', 'bayesians-versus-frequentists'],
    ['great-mental-models', 'thinking-in-systems'],
    ['the-infinity-machine', 'the-contrarian'],
    ['nexus', 'the-contrarian'],
    ['shape', 'structures'],
    ['godel-escher-bach', 'structures'],
    ['surfaces-and-essences', 'structures'],
    ['the-contrarian', 'the-end-of-the-free-market'],
    ['capital', 'the-end-of-the-free-market'],
    ['big-debt-crises', 'the-future-of-money'],
    ['noise', 'the-art-of-thinking-clearly'],
    ['thinking-in-bets', 'the-art-of-thinking-clearly'],
    ['the-contrarian', 'the-man-who-solved-the-market'],
    ['on-the-edge', 'the-man-who-solved-the-market'],
    ['capital', 'big-debt-crises'],
    ['the-future-of-money', 'big-debt-crises'],
    ['big-debt-crises', 'analysing-and-interpreting-the-yield-curve'],
  ] as const

  it('records the complete currently-published catalog explicitly', () => {
    expect(PUBLISHED_CATALOG_IDS).toEqual(expectedPublishedCatalogIds)
  })

  it('curates The Little Prince as a paraphrase-first relational-perception book', () => {
    const book = enrichBook({
      id: 'the-little-prince',
      title: 'The Little Prince',
      authors: ['Antoine de Saint-Exupéry'],
      description: 'A philosophical novella about care, perception, and responsibility.',
      noteCount: 61,
    })
    expect(book.cluster).toBe('understand-communicate')
    expect(book.year).toBe('1943')
    expect(book.essence).toMatch(/care|unique|irreplaceable/i)
    expect(book.synthesis).toMatch(/paraphrase|Katherine Woods|illustration/i)
    expect(book.kindred).toEqual([
      'surfaces-and-essences',
      'ways-of-seeing',
      'story',
    ])
  })

  it('assigns every production catalog record to its approved primary shelf', () => {
    for (const id of expectedPublishedCatalogIds) {
      expect(enrichBook({...sapiens, id}).cluster).toBe(
        expectedShelfByCatalogId[id],
      )
    }
  })

  it('resolves every curated kindred ID to a published catalog record', () => {
    const publishedIds = new Set<string>(expectedPublishedCatalogIds)

    for (const id of expectedPublishedCatalogIds) {
      for (const kindredId of enrichBook({...sapiens, id}).kindred) {
        expect(publishedIds.has(kindredId), `${id} -> ${kindredId}`).toBe(true)
      }
    }
  })

  it('connects newly curated books reciprocally to established books', () => {
    for (const [establishedId, newId] of reciprocalKindredPairs) {
      expect(enrichBook({...sapiens, id: establishedId}).kindred).toContain(newId)
      expect(enrichBook({...sapiens, id: newId}).kindred).toContain(establishedId)
    }
  })

  it('presents every catalog book exactly once after edition grouping', () => {
    const catalog = expectedPublishedCatalogIds.map((id) => ({
      id,
      title: id,
      authors: ['Catalog Author'],
      description: `Catalog description for ${id}.`,
      noteCount: 1,
    })) satisfies BookMeta[]

    const presented = toPresentationBooks(enrichBooks(catalog))

    expect(presented.map((book) => book.id)).toEqual(
      expectedPresentationIds,
    )
      expect(presented).toHaveLength(144)
    expect(
      presented.every(
        (book) => book.cluster !== UNCATEGORIZED_CLUSTER_ID,
      ),
    ).toBe(true)
    expect(new Set(presented.map((book) => book.id)).size).toBe(144)
  })
})

describe('CLUSTERS', () => {
  it('contains exactly the ten approved question-led shelves', () => {
    expect(CLUSTERS.map((cluster) => [cluster.id, cluster.name])).toEqual([
      ['understand-communicate', 'How Do We Understand and Communicate?'],
      ['human-potential', 'How Do We Cultivate Human Potential?'],
      ['reality', 'What Is Real?'],
      ['history', 'How Did We Get Here?'],
      [
        'structures-power',
        'How Do Structures Encode and Enable Power?',
      ],
      ['civilization-machinery', 'What Runs the World?'],
      ['value', 'What Is Value — and Who Decides It?'],
      ['coordination', 'How Do We Coordinate?'],
      ['future-building', 'Which Future Are We Building?'],
      ['decisions', 'How Do We Make Better Decisions?'],
    ])
  })

  it('every cluster has a unique id and a hue', () => {
    const ids = CLUSTERS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of CLUSTERS) {
      expect(typeof c.hue).toBe('number')
      expect(c.name.length).toBeGreaterThan(0)
    }
  })
})

describe('getCluster', () => {
  it('returns the cluster definition for known ids', () => {
    const understanding = getCluster('understand-communicate')
    expect(understanding?.short).toBe('Understanding')
  })

  it('returns null for unknown ids', () => {
    expect(getCluster('nope')).toBeNull()
  })
})
