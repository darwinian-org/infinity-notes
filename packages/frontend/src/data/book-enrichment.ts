// ABOUTME: Cluster catalogue and per-book enrichment (essence, synthesis, year, kindred).
// ABOUTME: Frontend overlay until the worker can ship the same fields inside BookMeta.

import type {BookMeta} from '@infinity-notes/note-processor'
import type {EditorialRotationEntry} from './feed-helpers'

export interface ClusterDef {
  id: string
  short: string
  name: string
  hue: number
  blurb: string
}

export interface BookEnrichment {
  cluster: string
  essence: string
  synthesis: string
  year: string
  kindred: string[]
}

export interface EnrichedBook extends BookMeta {
  cluster: string
  clusterName: string
  essence: string
  synthesis: string
  year: string
  kindred: string[]
}

export interface PresentationEdition {
  label: string
  bookId: string
}

export interface PresentationBook extends EnrichedBook {
  presentationGroupId?: string
  editions?: readonly PresentationEdition[]
  presentationSearchText?: string
}

interface PresentationGroupDefinition {
  id: string
  primaryBookId: string
  editions: readonly PresentationEdition[]
  suppressedAliases?: readonly string[]
}

export const PRESENTATION_GROUPS: readonly PresentationGroupDefinition[] = [
  {
    id: 'age-of-thinking',
    primaryBookId: 'age-of-thinking-en',
    editions: [
      {label: 'EN', bookId: 'age-of-thinking-en'},
      {label: '한국어', bookId: 'age-of-thinking-ko'},
    ],
    suppressedAliases: ['age-of-thinking'],
  },
]

export const UNCATEGORIZED_CLUSTER_ID = 'uncategorized'

// Keep this list explicit: release verification compares it with live
// /api/books, and a newly deployed book must receive editorial curation here.
export const PUBLISHED_CATALOG_IDS = [
  'a-world-appears',
  'americana',
  'capital-and-ideology',
  'capital',
  'homo-deus',
  'market-design',
  'mastra-guidebook',
  'measure-what-matters',
  'narrative-and-numbers',
  'nexus',
  'sapiens',
  'surfaces-and-essences',
  'age-of-thinking-en',
  'the-book-of-elon',
  'fabric-of-reality',
  'great-mental-models',
  'the-infinity-machine',
  'square-and-tower',
  'ways-of-seeing',
  'godel-escher-bach',
  'house-of-rothschild',
  'mystery-of-capital',
  'hegels-world-revolutions',
  'power-of-creative-destruction',
  'gifts-of-athena',
  'technological-republic',
  'addiction-by-design',
  'on-the-edge',
  'the-sages',
  'power-law',
  'shape',
  'uncountable',
  'thinking-in-bets',
  'the-information',
  'complete-conversations-with-god',
  'getting-more',
  'this-is-strategy',
  'founding-sales',
  'what-is-power',
  'genesis-ai-hope-and-the-human-spirit',
  'how-to-win-friends-and-influence-people',
  'poor-charlies-almanack',
  'from-tulips-to-bitcoins',
  'power-and-progress',
  'debt-the-first-5000-years',
  'the-pleistocene-social-contract',
  'high-growth-handbook',
  'we-who-wrestle-with-god',
  'noise',
  'trump-the-art-of-the-deal',
  'story',
  'the-rockefellers',
  'the-land-trap',
  'the-order-of-time',
  'basic-writings-of-john-stuart-mill',
  'two-paths-to-prosperity',
  'sparks-of-genius',
  'from-signal-to-symbol',
  'hooked',
  'bayesians-versus-frequentists',
  'age-of-thinking-ko',
  'age-of-thinking',
  'thinking-in-systems',
  'the-contrarian',
  'structures',
  'the-end-of-the-free-market',
  'the-future-of-money',
  'the-art-of-thinking-clearly',
  'the-man-who-solved-the-market',
  'big-debt-crises',
  'analysing-and-interpreting-the-yield-curve',
  '21st-century-monetary-policy',
  'algorithms-to-live-by',
  'changing-world-order',
  'complexity',
  'constitution-of-knowledge',
  'devil-take-the-hindmost',
  'efficiently-inefficient',
  'fault-lines',
  'finite-and-infinite-games',
  'how-to-solve-it',
  'intellectuals-and-society',
  'mastery',
  'material-world',
  'mathematical-finance',
  'modern-poker-theory',
  'on-task',
  'on-war',
  'one-mans-view-of-the-world',
  'philosophy-of-science',
  'physics-of-wall-street',
  'price-wars',
  'range',
  'secrets-of-sand-hill-road',
  'stabilizing-an-unstable-economy',
  'strategy-a-history',
  'superagency',
  'superforecasting',
  'the-art-of-war',
  'the-beginning-of-infinity',
  'the-king-of-oil',
  'the-new-lombard-street',
  'the-price-of-time',
  'the-price-of-tomorrow',
  'the-soros-lectures',
  'the-world-for-sale',
  'theory-and-reality',
  'trades-quotes-and-prices',
  'trillion-dollar-triage',
  'understanding-media',
  'who-gets-what-and-why',
  'why-we-sleep',
  'working-backwards',
  'world-of-oil-derivatives',
  'a-history-of-religious-ideas',
  'from-mathematics-to-generic-programming',
  'the-intelligent-investor',
] as const

type CatalogId = (typeof PUBLISHED_CATALOG_IDS)[number]

const PUBLISHED_CATALOG_ID_SET = new Set<string>(PUBLISHED_CATALOG_IDS)

function isCatalogId(id: string): id is CatalogId {
  return PUBLISHED_CATALOG_ID_SET.has(id)
}

// A deliberate, calendar-based recommendation sequence. The selector is pure
// and does not use visitors' behavior; unavailable scheduled books fall back
// to the first available entry in this editorial order.
export const EDITORIAL_ROTATION: readonly EditorialRotationEntry[] = [
  {
    startsOn: '2026-07-28',
    endsOn: '2026-08-10',
    bookId: 'age-of-thinking',
    reason: 'Return to five Greek tools that still shape how we reason.',
  },
  {
    startsOn: '2026-08-11',
    endsOn: '2026-08-24',
    bookId: 'nexus',
    reason: 'Examine how information networks determine what a society can know.',
  },
  {
    startsOn: '2026-08-25',
    endsOn: '2026-09-07',
    bookId: 'great-mental-models',
    reason: 'Build a richer latticework for seeing one problem from many angles.',
  },
  {
    startsOn: '2026-09-08',
    endsOn: '2026-09-21',
    bookId: 'sapiens',
    reason: 'See how shared stories let strangers cooperate at civilizational scale.',
  },
  {
    startsOn: '2026-09-22',
    endsOn: '2026-10-05',
    bookId: 'fabric-of-reality',
    reason: 'Follow the explanatory threads linking knowledge, nature, and progress.',
  },
  {
    startsOn: '2026-10-06',
    endsOn: '2026-10-19',
    bookId: 'capital',
    reason: 'Make the social machinery of value and accumulation visible again.',
  },
]

export const CLUSTERS = [
  {
    id: 'understand-communicate',
    short: 'Understanding',
    name: 'How Do We Understand and Communicate?',
    hue: 244,
    blurb: 'How language, analogy, and conceptual tools make thought shareable.',
  },
  {
    id: 'human-potential',
    short: 'Potential',
    name: 'How Do We Cultivate Human Potential?',
    hue: 326,
    blurb: 'How skill, discipline, and self-mastery turn capacity into capability.',
  },
  {
    id: 'reality',
    short: 'Reality',
    name: 'What Is Real?',
    hue: 196,
    blurb: 'How science and philosophy explain reality, life, and consciousness.',
  },
  {
    id: 'history',
    short: 'History',
    name: 'How Did We Get Here?',
    hue: 34,
    blurb: 'Long histories of the forces that made the modern world.',
  },
  {
    id: 'structures-power',
    short: 'Power',
    name: 'How Do Structures Encode and Enable Power?',
    hue: 352,
    blurb: 'How networks, institutions, property, and information distribute agency and control.',
  },
  {
    id: 'civilization-machinery',
    short: 'Civilization',
    name: 'What Runs the World?',
    hue: 280,
    blurb: 'The energy, resources, and macro systems that power and strain civilization.',
  },
  {
    id: 'value',
    short: 'Value',
    name: 'What Is Value — and Who Decides It?',
    hue: 132,
    blurb: 'How money, credit, and markets price the world — and decide what it\'s worth.',
  },
  {
    id: 'coordination',
    short: 'Coordination',
    name: 'How Do We Coordinate?',
    hue: 92,
    blurb: 'How markets, rules, narratives, and institutions align action at scale.',
  },
  {
    id: 'future-building',
    short: 'Futures',
    name: 'Which Future Are We Building?',
    hue: 158,
    blurb: 'How technology and new infrastructure reshape collective possibilities.',
  },
  {
    id: 'decisions',
    short: 'Decisions',
    name: 'How Do We Make Better Decisions?',
    hue: 68,
    blurb: 'How goals, mental models, and practical judgment improve action.',
  },
] as const satisfies readonly ClusterDef[]

type ClusterId = (typeof CLUSTERS)[number]['id']

type CuratedBookEnrichment = Omit<BookEnrichment, 'cluster' | 'kindred'> & {
  cluster: ClusterId
  kindred: CatalogId[]
}

const CLUSTER_BY_ID: ReadonlyMap<string, ClusterDef> = new Map(
  CLUSTERS.map((c) => [c.id, c]),
)
const UNCATEGORIZED_CLUSTER: ClusterDef = {
  id: UNCATEGORIZED_CLUSTER_ID,
  short: 'Other',
  name: 'Other Perspectives',
  hue: 24,
  blurb: 'A newly added perspective awaiting editorial curation.',
}

export function getCluster(id: string): ClusterDef | null {
  if (id === UNCATEGORIZED_CLUSTER_ID) return UNCATEGORIZED_CLUSTER
  return CLUSTER_BY_ID.get(id) ?? null
}

// Curated enrichment for books currently in the catalog. Each entry mirrors the
// shape we expect to fold into meta.json once the worker schema gains these fields.
const ENRICHMENT = {
  sapiens: {
    cluster: 'history',
    essence: 'Shared fictions are what let strangers cooperate at scale.',
    synthesis:
      "Harari reads human history as the spread of imagined orders — money, gods, nations — that make millions of strangers move as one. Cognition gave us the trick; agriculture, empire, science and capitalism are its sequels.",
    year: '2011',
    kindred: [
      'homo-deus',
      'nexus',
      'great-mental-models',
      'complete-conversations-with-god',
      'we-who-wrestle-with-god',
      'the-pleistocene-social-contract',
    ],
  },
  'homo-deus': {
    cluster: 'future-building',
    essence: 'Humanism is being quietly replaced by Dataism.',
    synthesis:
      'Once humanity solved famine, plague and war, its agenda turned to upgrading itself. Harari argues the algorithms that once served us are inheriting the authority to decide what is good — and what counts as human.',
    year: '2016',
    kindred: ['the-infinity-machine', 'sapiens', 'nexus', 'fabric-of-reality'],
  },
  nexus: {
    cluster: 'structures-power',
    essence: 'Information networks decide which truths a society can hold.',
    synthesis:
      'From oral myth to AI, every leap in how we move information has reshaped political order. Harari traces the cost of mistaking more information for more truth — and what an AI-mediated network does to both.',
    year: '2024',
    kindred: [
      'sapiens',
      'homo-deus',
      'narrative-and-numbers',
      'ways-of-seeing',
      'addiction-by-design',
      'the-information',
      'what-is-power',
      'genesis-ai-hope-and-the-human-spirit',
      'hooked',
      'the-contrarian'],
  },
  'fabric-of-reality': {
    cluster: 'reality',
    essence:
      'Reality is best explained by four interwoven strands, not one master theory.',
    synthesis:
      'Deutsch braids quantum physics, evolution, computation and epistemology into a single fabric: each is a deeper explanation than any can be on its own, and good explanations are the engine of human progress.',
    year: '1997',
    kindred: [
      'surfaces-and-essences',
      'great-mental-models',
      'homo-deus',
      'godel-escher-bach',
      'uncountable',
      'complete-conversations-with-god',
      'we-who-wrestle-with-god',
      'the-order-of-time',
    ],
  },
  'surfaces-and-essences': {
    cluster: 'understand-communicate',
    essence: 'Analogy is the engine of thought, not its decoration.',
    synthesis:
      'Every concept we hold is a category-in-disguise; every new thought is a leap from one analogy to another. Hofstadter and Sander argue that thinking, at every scale, is the constant mapping of essences across surfaces.',
    year: '2013',
    kindred: [
      'fabric-of-reality',
      'great-mental-models',
      'age-of-thinking',
      'ways-of-seeing',
      'godel-escher-bach',
      'shape',
      'this-is-strategy',
      'uncountable',
      'the-information',
      'sparks-of-genius',
      'structures'],
  },
  'great-mental-models': {
    cluster: 'decisions',
    essence: 'Borrow models from every discipline; let them argue with each other.',
    synthesis:
      'A latticework of models — from physics to biology to economics — gives you more vantage points on the same situation. The argument among them is where judgement actually lives.',
    year: '2019',
    kindred: [
      'measure-what-matters',
      'the-book-of-elon',
      'surfaces-and-essences',
      'fabric-of-reality',
      'narrative-and-numbers',
      'godel-escher-bach',
      'on-the-edge',
      'the-sages',
      'thinking-in-systems',
      'thinking-in-bets',
      'shape',
      'this-is-strategy',
      'poor-charlies-almanack',
      'noise',
      'sparks-of-genius',
      'bayesians-versus-frequentists',
    ],
  },
  'narrative-and-numbers': {
    cluster: 'coordination',
    essence: 'Every valuation is a story dressed in numbers.',
    synthesis:
      "Damodaran insists the storyteller and the number-cruncher need each other: a price without a narrative is brittle, a narrative without numbers is wishful. Good investing is the discipline of holding both honest at once.",
    year: '2017',
    kindred: ['market-design', 'nexus', 'great-mental-models'],
  },
  'age-of-thinking': {
    cluster: 'understand-communicate',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'age-of-thinking-ko': {
    cluster: 'understand-communicate',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'age-of-thinking-en': {
    cluster: 'understand-communicate',
    essence: 'A handful of Greek tools — metaphor, principle, reason — built our minds.',
    synthesis:
      '김용규 traces civilisation back to five thinking tools the Greeks bequeathed us: metaphor, archē, logos, arithmos and dialectic. They are still the scaffolding of how any modern mind actually thinks.',
    year: '2014',
    kindred: ['surfaces-and-essences', 'great-mental-models'],
  },
  'a-world-appears': {
    cluster: 'reality',
    essence: 'Consciousness is a biological mystery that changes how we meet the world.',
    synthesis:
      'Michael Pollan follows consciousness from plant sentience and cellular bioelectricity through the biology of feeling and the phenomenology of thought. The result is less a settled theory than a more attentive relationship to the mystery of experience.',
    year: '2024',
    kindred: [
      'homo-deus',
      'surfaces-and-essences',
      'fabric-of-reality',
      'complete-conversations-with-god',
      'we-who-wrestle-with-god',
    ],
  },
  capital: {
    cluster: 'structures-power',
    essence: 'Capital turns labor, money, and commodities into a system of accumulation.',
    synthesis:
      'Marx examines how commodities, labor-power, and money produce surplus value, and how capitalism conceals the social relations that sustain it. The book makes accumulation and class legible as a system rather than a series of isolated exchanges.',
    year: '1867',
    kindred: [
      'americana',
      'capital-and-ideology',
      'narrative-and-numbers',
      'sapiens',
      'house-of-rothschild',
      'mystery-of-capital',
      'debt-the-first-5000-years',
      'the-end-of-the-free-market',
      'big-debt-crises'],
  },
  'square-and-tower': {
    cluster: 'structures-power',
    essence: 'Networks and hierarchies compete to shape global power.',
    synthesis:
      'Niall Ferguson reads history through the tension between informal networks and formal hierarchies. From the Reformation to the internet, neither form wins permanently; power changes as each exploits the weaknesses of the other.',
    year: '2017',
    kindred: [
      'nexus',
      'sapiens',
      'homo-deus',
      'house-of-rothschild',
      'hegels-world-revolutions',
      'what-is-power',
      'the-rockefellers',
      'debt-the-first-5000-years',
    ],
  },
  'mastra-guidebook': {
    cluster: 'future-building',
    essence: 'A practical guide to building capable AI agents with clear tools and memory.',
    synthesis:
      'The Mastra guidebook frames agent systems as a discipline of explicit models, tools, memory, and evaluation. It turns the vague idea of an AI assistant into a set of design choices that can be inspected and improved.',
    year: '2025',
    kindred: [
      'the-infinity-machine',
      'great-mental-models',
      'homo-deus',
      'surfaces-and-essences',
      'technological-republic',
    ],
  },
  americana: {
    cluster: 'history',
    essence: 'American capitalism grew through recurring partnerships between public power and private enterprise.',
    synthesis:
      'Bhu Srinivasan retells four centuries of American history through the industries, inventions, financiers, workers, and public institutions that repeatedly remade the economy. The result is a history of the United States seen through capitalism as both engine and contested social order.',
    year: '2017',
    kindred: [
      'capital',
      'capital-and-ideology',
      'square-and-tower',
      'house-of-rothschild',
      'gifts-of-athena',
      'the-rockefellers',
      'power-of-creative-destruction',
    ],
  },
  'capital-and-ideology': {
    cluster: 'coordination',
    essence: 'Every inequality regime depends on a story that explains why its arrangements are just.',
    synthesis:
      'Thomas Piketty compares the ideologies and institutions that have organized property, status, borders, and inequality across centuries. Because these regimes are politically constructed rather than natural, societies can redesign ownership, taxation, education, and transnational cooperation.',
    year: '2020',
    kindred: [
      'capital',
      'market-design',
      'square-and-tower',
      'mystery-of-capital',
      'the-land-trap',
      'hegels-world-revolutions',
      'basic-writings-of-john-stuart-mill',
      'what-is-power',
      'debt-the-first-5000-years',
    ],
  },
  'market-design': {
    cluster: 'coordination',
    essence: 'Markets succeed or fail through the rules that organize participation, information, and incentives.',
    synthesis:
      'Guillaume Haeringer explains how auctions and matching mechanisms coordinate choices in settings from online advertising and finance to schools, hospitals, and kidney exchange. Market outcomes are designed: changing rules changes strategies, access, stability, and welfare.',
    year: '2018',
    kindred: [
      'narrative-and-numbers',
      'capital-and-ideology',
      'measure-what-matters',
      'mystery-of-capital',
      'getting-more',
      'founding-sales',
    ],
  },
  'measure-what-matters': {
    cluster: 'decisions',
    essence: 'Ambitious goals become executable when priorities and evidence of progress are explicit.',
    synthesis:
      'John Doerr presents Objectives and Key Results as a discipline for choosing what matters, measuring progress, aligning teams, and learning in public. The method joins aspiration to accountable execution without confusing metrics with the mission itself.',
    year: '2018',
    kindred: [
      'great-mental-models',
      'the-book-of-elon',
      'mastra-guidebook',
      'thinking-in-bets',
      'getting-more',
      'this-is-strategy',
      'founding-sales',
      'high-growth-handbook',
    ],
  },
  'the-book-of-elon': {
    cluster: 'decisions',
    essence: 'Purpose, first-principles reasoning, and rapid feedback turn extreme ambition into concrete choices.',
    synthesis:
      'Eric Jorgenson organizes Elon Musk’s own words into a practical account of mission selection, first-principles reasoning, engineering judgment, iteration, and organizational intensity. It is a curated operating philosophy rather than a biography.',
    year: '2026',
    kindred: [
      'great-mental-models',
      'measure-what-matters',
      'the-infinity-machine',
      'this-is-strategy',
      'genesis-ai-hope-and-the-human-spirit',
      'trump-the-art-of-the-deal',
    ],
  },
  'the-infinity-machine': {
    cluster: 'value',
    essence: 'The race toward artificial general intelligence binds scientific ambition to capital, power, and existential risk.',
    synthesis:
      'Sebastian Mallaby follows Demis Hassabis and DeepMind from an audacious theory of machine intelligence into Google’s AI engine room. The story asks who directs transformative research when discovery, corporate competition, safety, and the prospect of superhuman cognition collide.',
    year: '2026',
    kindred: [
      'homo-deus',
      'mastra-guidebook',
      'the-book-of-elon',
      'technological-republic',
      'power-law',
      'genesis-ai-hope-and-the-human-spirit',
      'the-contrarian'],
  },
  'ways-of-seeing': {
    cluster: 'understand-communicate',
    essence: 'Seeing is learned, situated, and organized by power before it is ever neutral.',
    synthesis:
      'John Berger shows that images do not merely represent the world: reproduction, captions, ownership, gender, and advertising reorganize how a viewer meets it. The book teaches visual literacy by making the social choices inside looking visible.',
    year: '1972',
    kindred: [
      'surfaces-and-essences',
      'nexus',
      'godel-escher-bach',
      'shape',
      'story',
    ],
  },
  'godel-escher-bach': {
    cluster: 'understand-communicate',
    essence: 'Meaning and mind emerge when formal systems become able to refer to themselves.',
    synthesis:
      'Douglas Hofstadter braids mathematics, music, art, computation, language, and dialogue into an inquiry about self-reference. Strange loops show how symbols can acquire meaning—and how a self can emerge without appearing as an explicit rule inside the system.',
    year: '1979',
    kindred: [
      'surfaces-and-essences',
      'fabric-of-reality',
      'great-mental-models',
      'shape',
      'uncountable',
      'the-information',
      'sparks-of-genius',
      'from-signal-to-symbol',
      'structures'],
  },
  'house-of-rothschild': {
    cluster: 'structures-power',
    essence: 'Financial power grows from information, family organization, credibility, and access to states.',
    synthesis:
      'Across two centuries, Niall Ferguson reconstructs the Rothschild network as an institution rather than a legend. Its influence came from coordinated houses, privileged information, sovereign finance, and the difficult conversion of private wealth into durable political leverage.',
    year: '1998–2000',
    kindred: ['square-and-tower', 'capital', 'americana', 'the-rockefellers'],
  },
  'mystery-of-capital': {
    cluster: 'value',
    essence: 'Property systems turn possessions into legible, transferable, and accountable capital.',
    synthesis:
      'Hernando de Soto argues that assets become economically generative when institutions represent ownership, obligations, and identity in a common legal system. The provocative claim is that exclusion from formal property is not marginal to capitalism—it determines who can mobilize assets as capital.',
    year: '2000',
    kindred: [
      'capital',
      'capital-and-ideology',
      'market-design',
      'power-and-progress',
      'debt-the-first-5000-years',
      'the-land-trap',
    ],
  },
  'hegels-world-revolutions': {
    cluster: 'history',
    essence: 'Modern freedom emerged through revolutions in philosophy, religion, institutions, and historical judgment.',
    synthesis:
      'Richard Bourke reconstructs Hegel as a thinker of successive world revolutions rather than a prophet of automatic progress. Kant, Christianity, France, civil society, constitutional life, and later appropriations each transform what freedom can mean—and expose what it still fails to achieve.',
    year: '2023',
    kindred: [
      'capital-and-ideology',
      'square-and-tower',
      'sapiens',
      'what-is-power',
      'two-paths-to-prosperity',
    ],
  },
  'power-of-creative-destruction': {
    cluster: 'future-building',
    essence: 'Innovation creates prosperity by destroying incumbency, and therefore needs institutions that protect both entry and people.',
    synthesis:
      'Aghion, Antonin, and Bunel place creative destruction at the center of growth while refusing a laissez-faire conclusion. Competition, research, finance, education, labor protection, climate policy, and the state jointly determine whether innovation renews society or merely concentrates its gains.',
    year: '2021',
    kindred: [
      'gifts-of-athena',
      'power-law',
      'americana',
      'technological-republic',
      'power-and-progress',
    ],
  },
  'gifts-of-athena': {
    cluster: 'history',
    essence: 'Industrial progress accelerated when useful knowledge became easier to discover, access, and apply.',
    synthesis:
      'Joel Mokyr explains the Industrial Revolution through the changing relationship between propositional knowledge—what is known—and prescriptive knowledge—how things are done. Institutions, beliefs, experts, and lower access costs made invention cumulative rather than episodic.',
    year: '2002',
    kindred: [
      'power-of-creative-destruction',
      'americana',
      'power-law',
      'power-and-progress',
      'the-pleistocene-social-contract',
      'two-paths-to-prosperity',
    ],
  },
  'technological-republic': {
    cluster: 'future-building',
    essence: 'Technical capacity needs an argued public purpose or it retreats into convenience and private power.',
    synthesis:
      'Alexander Karp and Nicholas Zamiska call for a renewed alliance among technologists, democratic states, and ambitious national projects. Their prescription joins engineering capacity to civic confidence while raising hard questions about legitimacy, elite judgment, military power, and who gets to define the public purpose.',
    year: '2025',
    kindred: [
      'the-infinity-machine',
      'power-law',
      'mastra-guidebook',
      'addiction-by-design',
      'genesis-ai-hope-and-the-human-spirit',
      'power-and-progress',
    ],
  },
  'addiction-by-design': {
    cluster: 'structures-power',
    essence: 'Machine gambling engineers a continuous zone in which choice, attention, and loss are redesigned.',
    synthesis:
      'Natasha Dow Schüll follows gamblers, designers, casinos, regulators, and treatment systems to show addiction as an interaction between person and machine. Interfaces, rhythms, data, architecture, and therapeutic categories distribute agency while making extraction feel like escape.',
    year: '2012',
    kindred: ['nexus', 'technological-republic', 'on-the-edge', 'hooked'],
  },
  hooked: {
    cluster: 'structures-power',
    essence:
      'Habit-forming products organize attention by turning recurring needs into cycles of cue, action, reward, and investment.',
    synthesis:
      'Nir Eyal and Ryan Hoover present the Hook Model as a practical account of repeated engagement: triggers invite action, variable rewards sustain attention, and investment changes the next return. The map keeps the framework’s strategic use, empirical testing, and ethical limits together, rather than treating retention as an unqualified good.',
    year: '2014',
    kindred: ['addiction-by-design', 'nexus', 'this-is-strategy'],
  },
  'on-the-edge': {
    cluster: 'human-potential',
    essence: 'Risk becomes intelligent only when belief, incentives, survival, and consequences are judged together.',
    synthesis:
      'Nate Silver moves among poker, forecasting, venture capital, cryptocurrency, gambling, and existential risk to study cultures that bet. The useful lesson is not to imitate appetite for danger, but to separate calibration from confidence and private payoff from public consequence.',
    year: '2024',
    kindred: [
      'great-mental-models',
      'the-sages',
      'power-law',
      'addiction-by-design',
      'thinking-in-bets',
      'poor-charlies-almanack',
      'from-tulips-to-bitcoins',
      'the-man-who-solved-the-market'],
  },
  'the-sages': {
    cluster: 'decisions',
    essence: 'Judgment survives uncertainty by joining method to character, skepticism, and institutional awareness.',
    synthesis:
      'Charles R. Morris compares George Soros, Warren Buffett, and Paul Volcker as practitioners whose methods differ but whose skepticism runs deeper than formulas. Their careers illuminate how conviction can remain corrigible—and why exceptional outcomes are evidence to examine, not recipes to copy.',
    year: '2011',
    kindred: [
      'on-the-edge',
      'great-mental-models',
      'narrative-and-numbers',
      'thinking-in-bets',
      'how-to-win-friends-and-influence-people',
      'poor-charlies-almanack',
      'from-tulips-to-bitcoins',
    ],
  },
  'power-law': {
    cluster: 'value',
    essence: 'Venture capital organizes extreme uncertainty through portfolios, networks, governance, and concentrated bets.',
    synthesis:
      'Sebastian Mallaby traces how venture institutions learned to search for outliers, compound privileged access, and intervene in company-building. The same machinery that funds improbable futures also concentrates control, magnifies selection effects, and makes private returns an incomplete measure of public value.',
    year: '2022',
    kindred: [
      'technological-republic',
      'the-infinity-machine',
      'on-the-edge',
      'power-of-creative-destruction',
      'founding-sales',
      'from-tulips-to-bitcoins',
      'high-growth-handbook',
    ],
  },
  shape: {
    cluster: 'understand-communicate',
    essence: 'Geometry begins when we decide which relations must remain unchanged.',
    synthesis:
      'Jordan Ellenberg treats geometry as a discipline of chosen invariants. Proof, topology, random walks, optimization, semantic maps, epidemics, networks, and districting become related ways to preserve the right structure—while staying honest about what each representation leaves out.',
    year: '2021',
    kindred: [
      'surfaces-and-essences',
      'godel-escher-bach',
      'uncountable',
      'great-mental-models',
      'ways-of-seeing',
      'the-information',
      'structures'],
  },
  uncountable: {
    cluster: 'understand-communicate',
    essence: 'Every act of counting first decides what may be treated as the same.',
    synthesis:
      'David and Ricardo Nirenberg trace number through philosophy, theology, physics, economics, and literature to expose the choices hidden inside identity and equivalence. Their challenge is not to abandon mathematics, but to ask what each abstraction reveals, suppresses, and makes possible.',
    year: '2021',
    kindred: [
      'surfaces-and-essences',
      'godel-escher-bach',
      'shape',
      'fabric-of-reality',
      'the-order-of-time',
    ],
  },
  'thinking-in-bets': {
    cluster: 'decisions',
    essence: 'Judge a decision by the quality of the bet, not the luck of its result.',
    synthesis:
      'Annie Duke builds a practice for choosing under uncertainty: express beliefs probabilistically, separate process from outcome, invite organized dissent, and rehearse possible futures before they arrive. Better judgment comes from making uncertainty visible and learning without letting one result rewrite the decision.',
    year: '2018',
    kindred: [
      'great-mental-models',
      'on-the-edge',
      'the-sages',
      'measure-what-matters',
      'getting-more',
      'this-is-strategy',
      'noise',
      'poor-charlies-almanack',
      'from-tulips-to-bitcoins',
      'bayesians-versus-frequentists',
      'the-art-of-thinking-clearly'],
  },
  'bayesians-versus-frequentists': {
    cluster: 'decisions',
    essence:
      'Probability is not merely a calculation: it is a choice about what evidence can justify believing and doing.',
    synthesis:
      'This philosophical history puts Bayesian updating and frequentist calibration in productive tension. It follows how different accounts of chance, causation, model assumptions, and learning make the same data support different inferences—then argues that better judgment requires knowing which commitment a method carries, not treating a formula as self-interpreting.',
    year: '2016',
    kindred: ['great-mental-models', 'thinking-in-bets', 'noise'],
  },
  'the-information': {
    cluster: 'understand-communicate',
    essence:
      'Information became measurable when meaning was set aside—and harder to govern when abundance replaced scarcity.',
    synthesis:
      'James Gleick follows information from drums, alphabets, dictionaries, and telegraphs to entropy, genes, computation, and the networked flood. The history reveals a recurring bargain: abstraction makes messages transmissible and comparable, while every new channel changes what can be known, remembered, and lost.',
    year: '2011',
    kindred: [
      'nexus',
      'story',
      'godel-escher-bach',
      'shape',
      'surfaces-and-essences',
      'from-signal-to-symbol',
    ],
  },
  'from-signal-to-symbol': {
    cluster: 'understand-communicate',
    essence:
      'Language became possible through a long feedback between cooperative life, bodily capacities, cultural learning, and increasingly structured signs.',
    synthesis:
      'Ronald Planer and Kim Sterelny reconstruct language evolution without a single breakthrough. Their account follows how gesture, toolmaking, vocal control, hierarchy, and widening cooperation could create and stabilize richer expression, while keeping the patchy evidence and unresolved causal gaps in view.',
    year: '2021',
    kindred: [
      'the-information',
      'godel-escher-bach',
      'the-pleistocene-social-contract',
    ],
  },
  'complete-conversations-with-god': {
    cluster: 'reality',
    essence:
      'A claimed conversation with the divine relocates spiritual authority from institutions to inner experience.',
    synthesis:
      'Neale Donald Walsch presents a dialogic spiritual system in which divinity, freedom, relationship, purpose, and social life are reconsidered through an asserted inner conversation. These notes map the work’s claims and tensions as a worldview—not as established theology, science, medicine, or personal advice.',
    year: '2005',
    kindred: [
      'a-world-appears',
      'fabric-of-reality',
      'sapiens',
      'we-who-wrestle-with-god',
    ],
  },
  'getting-more': {
    cluster: 'coordination',
    essence:
      'Negotiation improves when you begin with the other person’s world, not your own demands.',
    synthesis:
      'Stuart Diamond frames negotiation as a disciplined search for the other party’s perceptions, emotions, standards, and differently valued trades. His method replaces force and abstract rationality with preparation, incremental movement, and relationship-aware problem solving—presented here as a practical framework rather than a universal law of human behavior.',
    year: '2010',
    kindred: [
      'market-design',
      'measure-what-matters',
      'thinking-in-bets',
      'founding-sales',
      'how-to-win-friends-and-influence-people',
      'trump-the-art-of-the-deal',
    ],
  },
  'this-is-strategy': {
    cluster: 'decisions',
    essence:
      'Strategy chooses the system worth changing, the people worth serving, and the constraints that make the choice coherent.',
    synthesis:
      'Seth Godin treats strategy as a persistent theory of change rather than a list of tactics. Status, games, systems, empathy, time, and the smallest viable audience become tools for choosing whom to serve and which conditions can make meaningful change compound.',
    year: '2024',
    kindred: [
      'great-mental-models',
      'measure-what-matters',
      'thinking-in-bets',
      'the-book-of-elon',
      'high-growth-handbook',
      'trump-the-art-of-the-deal',
      'story',
      'hooked',
    ],
  },
  'founding-sales': {
    cluster: 'coordination',
    essence:
      'Early sales becomes learnable when founders turn scattered conversations into a repeatable operating system.',
    synthesis:
      'Peter R. Kazanjy translates founder-led selling into a sequence of customer selection, outreach, discovery, pitching, pipeline management, closing, handoff, and scaling. The handbook makes go-to-market work inspectable while preserving the judgment needed before a repeatable motion actually exists.',
    year: '2020',
    kindred: [
      'getting-more',
      'market-design',
      'measure-what-matters',
      'power-law',
      'how-to-win-friends-and-influence-people',
      'high-growth-handbook',
    ],
  },
  'what-is-power': {
    cluster: 'structures-power',
    essence:
      'Power is most durable when it shapes action through continuity and freedom rather than visible coercion.',
    synthesis:
      'Byung-Chul Han compares coercion, violence, mediation, communication, continuity, and freedom to ask how one person’s will can inhabit another’s action. Power appears not only as prohibition but as a productive capacity to organize meaning and action—an interpretive framework whose neighboring concepts must remain carefully distinct.',
    year: '2005',
    kindred: [
      'square-and-tower',
      'nexus',
      'capital-and-ideology',
      'hegels-world-revolutions',
      'how-to-win-friends-and-influence-people',
      'basic-writings-of-john-stuart-mill',
      'the-pleistocene-social-contract',
    ],
  },
  'genesis-ai-hope-and-the-human-spirit': {
    cluster: 'future-building',
    essence:
      'AI changes the human horizon when synthetic intelligence becomes a partner, rival, and strategic actor at once.',
    synthesis:
      'Henry Kissinger, Craig Mundie, and Eric Schmidt examine AI as a new form of intelligence that can reshape knowledge, agency, war, politics, and human purpose. Their argument is a strategic and philosophical warning: institutions must govern systems whose reasoning and scale may exceed human comprehension without surrendering responsibility to them.',
    year: '2024',
    kindred: [
      'technological-republic',
      'nexus',
      'the-book-of-elon',
      'the-infinity-machine',
    ],
  },
  'how-to-win-friends-and-influence-people': {
    cluster: 'human-potential',
    essence:
      'Influence begins with disciplined attention to another person’s dignity, motives, and point of view.',
    synthesis:
      'Dale Carnegie joins restraint, appreciation, listening, perspective-taking, and face-saving into an interpersonal operating system. Its enduring usefulness lies in reducing defensiveness; its enduring tension is that humane attention can become technique unless sincerity and the other person’s agency remain central.',
    year: '1936',
    kindred: [
      'getting-more',
      'founding-sales',
      'what-is-power',
      'the-sages',
    ],
  },
  'poor-charlies-almanack': {
    cluster: 'decisions',
    essence:
      'Judgment improves when many models meet fallibility, incentives, patience, and disciplined worldly evidence.',
    synthesis:
      'Charles T. Munger’s speeches—and Peter Kaufman’s framing—assemble a practical philosophy of multidisciplinary reasoning. Inversion, incentives, psychology, opportunity cost, temperament, and long compounding work together as safeguards against error, while biography, business cases, and attributed quotations remain examples rather than universal proof.',
    year: '2005',
    kindred: [
      'great-mental-models',
      'thinking-in-bets',
      'the-sages',
      'on-the-edge',
    ],
  },
  'from-tulips-to-bitcoins': {
    cluster: 'value',
    essence:
      'Booms and busts turn on physical constraints, financial leverage, market power, and contagious belief—not one timeless bubble script.',
    synthesis:
      'Torsten Dennin compares commodity corners, shortages, financing structures, policy shocks, and digital-token speculation to show how markets amplify scarcity into narratives and narratives into fragility. The recurring cycle is a disciplined comparison, not a promise that every rise or crash has the same cause.',
    year: '2019',
    kindred: [
      'power-law',
      'on-the-edge',
      'the-sages',
      'thinking-in-bets',
    ],
  },
  'power-and-progress': {
    cluster: 'future-building',
    essence:
      'Technology becomes progress only when institutions direct its gains broadly instead of concentrating power and voice.',
    synthesis:
      'Daron Acemoglu and Simon Johnson trace how machines, science, labor conflict, state capacity, and democratic contest have repeatedly determined who benefits from innovation. Their question is not whether technology advances, but who shapes its direction, whose knowledge counts, and what institutions can make prosperity shared.',
    year: '2023',
    kindred: [
      'power-of-creative-destruction',
      'technological-republic',
      'gifts-of-athena',
      'mystery-of-capital',
    ],
  },
  'debt-the-first-5000-years': {
    cluster: 'value',
    essence:
      'Debt is a moral and political relation whose accounting can organize domination—or make cancellation thinkable.',
    synthesis:
      'David Graeber follows debt through everyday obligation, money, law, empire, religion, patriarchy, violence, and modern finance. Against the idea that markets begin with barter, he argues that accounting systems encode social claims and that their apparent inevitability has repeatedly been challenged, revised, and forgiven.',
    year: '2011',
    kindred: [
      'capital',
      'capital-and-ideology',
      'mystery-of-capital',
      'square-and-tower',
      'the-pleistocene-social-contract',
      'the-land-trap',
    ],
  },
  'the-pleistocene-social-contract': {
    cluster: 'history',
    essence:
      'Human cooperation became durable when cultural learning, ecological risk, and social enforcement began building one another.',
    synthesis:
      'This deep history reconstructs cooperation as an evolving social achievement rather than a single adaptation. Foraging risk, cumulative learning, reputation, norms, wider networks, dominance suppression, farming, property, ritual, and hierarchy form a sequence in which culture reshapes both the returns to cooperation and the problems it must solve.',
    year: '2021',
    kindred: [
      'sapiens',
      'gifts-of-athena',
      'what-is-power',
      'debt-the-first-5000-years',
      'from-signal-to-symbol',
    ],
  },
  'high-growth-handbook': {
    cluster: 'coordination',
    essence:
      'Sustained growth depends on turning founder-led effort into repeatable systems for leadership, talent, governance, capital, and responsibility.',
    synthesis:
      'Elad Gil assembles practitioner perspectives on the operating problems that follow product-market fit: executive leverage, boards, hiring, culture, market reach, product, financing, acquisition, and social responsibility. The framework makes scaling more inspectable while retaining its stage conditions, named voices, and the limits of any one company’s playbook.',
    year: '2018',
    kindred: [
      'founding-sales',
      'this-is-strategy',
      'measure-what-matters',
      'power-law',
    ],
  },
  'we-who-wrestle-with-god': {
    cluster: 'reality',
    essence:
      'Sacred stories become practical maps when their symbols reveal recurring problems of attention, sacrifice, responsibility, and renewal.',
    synthesis:
      'Jordan B. Peterson reads biblical narratives as layered accounts of human perception, moral development, social order, failure, and transformation. The notes reconstruct those interpretations as arguments—tracking where myth organizes experience, where ideals judge conduct, and where restoration requires renewed attention and practice—without presenting the readings as settled history or theology.',
    year: '2024',
    kindred: [
      'complete-conversations-with-god',
      'sapiens',
      'a-world-appears',
      'fabric-of-reality',
    ],
  },
  noise: {
    cluster: 'decisions',
    essence:
      'Noise is unwanted variability that makes equally capable people reach different judgments on the same case.',
    synthesis:
      'Kahneman, Sibony, and Sunstein distinguish noise from bias and show how occasion noise, patterned variation, and system design make judgment less reliable. Their remedy is decision hygiene: structure the process before the outcome tempts hindsight, while recognizing that rules cannot remove every human tradeoff.',
    year: '2021',
    kindred: ['thinking-in-bets', 'great-mental-models', 'bayesians-versus-frequentists',
      'the-art-of-thinking-clearly'],
  },
  'trump-the-art-of-the-deal': {
    cluster: 'decisions',
    essence:
      'A deal becomes possible when attention, leverage, timing, and the story around the bargain are deliberately shaped.',
    synthesis:
      'Donald Trump and Tony Schwartz present a personal operating theory of dealmaking built from visibility, leverage, persistence, selective risk, and negotiation. The notes preserve the work’s case-based claims as a particular business worldview, including its self-promotional incentives and limits, rather than as a universal guide.',
    year: '1987',
    kindred: ['getting-more', 'this-is-strategy', 'the-book-of-elon'],
  },
  story: {
    cluster: 'understand-communicate',
    essence:
      'Stories create meaning by arranging value-changing actions into an audience’s experience of cause, choice, and consequence.',
    synthesis:
      'Robert McKee treats story as the disciplined design of conflict, turning points, character choice, genre expectation, and value change. The map follows how form gives an audience a way to infer meaning while keeping the method’s screenwriting focus and its resistance to formulaic imitation in view.',
    year: '1997',
    kindred: ['ways-of-seeing', 'the-information', 'this-is-strategy'],
  },
  'the-rockefellers': {
    cluster: 'history',
    essence:
      'Dynastic power survives by changing industrial wealth into institutions, reputation, specialist careers, and systems of succession.',
    synthesis:
      'Peter Collier and David Horowitz follow the Rockefeller fortune through industrial concentration, philanthropy, electoral ambition, family management, and generational fracture. The map treats influence as a changing institutional system—neither a unitary conspiracy nor a private achievement detached from the democratic scrutiny, public costs, and personal burdens that constrained it.',
    year: '1976',
    kindred: ['house-of-rothschild', 'americana', 'square-and-tower'],
  },
  'the-land-trap': {
    cluster: 'structures-power',
    essence:
      'When land functions as home, collateral, tax base, and political stake at once, its price can organize both prosperity and crisis.',
    synthesis:
      'Mike Bird traces how land’s scarcity, immobility, socially produced location value, and collateral power shape credit, housing, reform, and political order. The book connects colonial expansion, Georgism, land reform, property bubbles, and today’s superstar cities while holding open the tradeoffs among ownership, affordability, public finance, and democratic power.',
    year: '2025',
    kindred: ['mystery-of-capital', 'capital-and-ideology', 'debt-the-first-5000-years'],
  },
  'the-order-of-time': {
    cluster: 'reality',
    essence:
      'Time is not a single universal flow but a layered set of physical, thermodynamic, and human ways of ordering change.',
    synthesis:
      'Carlo Rovelli moves from relativity and quantum gravity through entropy, memory, language, and the felt present. The map keeps distinct the book’s physical claim that time is relational and local, its account of why the past feels different, and its invitation to meet human experience without turning either physics or feeling into the whole story.',
    year: '2018',
    kindred: ['fabric-of-reality', 'uncountable'],
  },
  'basic-writings-of-john-stuart-mill': {
    cluster: 'structures-power',
    essence:
      'Freedom and social improvement require institutions that limit coercion, protect dissent, and treat each person’s development as politically consequential.',
    synthesis:
      'This anthology connects Mill’s arguments about liberty, women’s equality, representative government, and utility into a theory of fallible collective power. Its notes trace how free discussion, individuality, public justification, and equal civic standing constrain both state coercion and social conformity without pretending that private conduct has no social consequences.',
    year: '2002',
    kindred: ['capital-and-ideology', 'what-is-power'],
  },
  'two-paths-to-prosperity': {
    cluster: 'coordination',
    essence:
      'Prosperity follows different historical paths when cultures, organizations, and states reinforce distinct ways of extending cooperation and knowledge.',
    synthesis:
      'Avner Greif, Joel Mokyr, and Guido Tabellini explain Europe’s rise comparatively rather than as an automatic story of superiority. The book models feedback among moral scope, organizational form, state capacity, and knowledge institutions, using the Great Reversal to show how persistent arrangements can still remain contingent, contested, and changeable.',
    year: '2025',
    kindred: ['gifts-of-athena', 'hegels-world-revolutions'],
  },
  'sparks-of-genius': {
    cluster: 'human-potential',
    essence:
      'Creative insight becomes durable understanding when people practice, combine, and translate multiple ways of thinking.',
    synthesis:
      'Robert and Michele Root-Bernstein identify a working ecology of imaginative tools: observing, imaging, abstracting, patterning, analogizing, embodying, modeling, playing, transforming, and synthesizing. The map follows their claim that creativity is neither a mysterious trait nor a formula, but a disciplined movement among sensory, symbolic, and practical forms.',
    year: '2000',
    kindred: ['surfaces-and-essences', 'great-mental-models', 'godel-escher-bach'],
  },
  'thinking-in-systems': {
    cluster: 'decisions',
    essence:
      'Systems produce their own behavior through feedback, delays, and the goals their structures make persistent.',
    synthesis:
      'Donella Meadows gives readers a working language for seeing how stocks, flows, feedback loops, delays, and bounded information generate outcomes no participant intends. The practical question is where an intervention changes the system’s purpose or structure rather than merely pushing harder on a visible symptom.',
    year: '2008',
    kindred: ['great-mental-models', 'thinking-in-bets', 'noise'],
  },
  'the-contrarian': {
    cluster: 'structures-power',
    essence:
      'Venture capital, data infrastructure, media strategy, and political brokerage can become mutually reinforcing sources of power.',
    synthesis:
      'Max Chafkin traces how a contrarian posture travels from campus dispute to startup to investment thesis to government access, converting provocative ideas, venture wealth, and technical systems into durable political influence rather than mere opinion.',
    year: '2021',
    kindred: ['the-infinity-machine', 'nexus', 'square-and-tower', 'on-the-edge', 'the-end-of-the-free-market', 'the-man-who-solved-the-market'],
  },
  structures: {
    cluster: 'reality',
    essence:
      'Structures stand or fall by how loads travel through materials and geometry, not by how solid they appear.',
    synthesis:
      'J. E. Gordon explains how tension, compression, bending, torsion, and material toughness govern every structure from bridges to bones, and why efficiency, safety, and visible form all follow from the path that loads take through a design.',
    year: '1978',
    kindred: ['shape', 'godel-escher-bach', 'surfaces-and-essences'],
  },
  'the-end-of-the-free-market': {
    cluster: 'structures-power',
    essence:
      'States can use market activity, firms, capital, and strategic resources to accumulate political power.',
    synthesis:
      'Ian Bremmer argues that state capitalism is a toolkit rather than a creed: sovereign wealth funds, national champions, and resource control let states direct economic activity for political ends, changing the terms of global competition and governance.',
    year: '2010',
    kindred: ['the-contrarian', 'capital', 'debt-the-first-5000-years', 'nexus'],
  },
  'the-future-of-money': {
    cluster: 'value',
    essence:
      'Digital payments, private money, and central-bank digital currencies could reshape access, privacy, and monetary power.',
    synthesis:
      'Eswar S. Prasad maps how financial innovation lowers barriers and raises new exposures: mobile money broadens access, stablecoins and CBDCs redraw the boundary between public and private claims, and cross-border friction shifts the geography of monetary influence.',
    year: '2021',
    kindred: ['big-debt-crises', 'thinking-in-bets', 'the-end-of-the-free-market'],
  },
  'the-art-of-thinking-clearly': {
    cluster: 'decisions',
    essence:
      'Recurrent cognitive errors turn quick judgment into systematic mistake when biased evidence, causal stories, and incentives go unexamined.',
    synthesis:
      'Rolf Dobelli catalogues the decision traps that repeat across evidence gathering, causal reasoning, probability intuition, identity defense, and attention allocation, showing how each error becomes durable when the conditions that produce it go unnamed.',
    year: '2013',
    kindred: ['noise', 'thinking-in-bets', 'thinking-in-systems', 'great-mental-models'],
  },
  'the-man-who-solved-the-market': {
    cluster: 'value',
    essence:
      'A model-driven trading operation turns probabilistic insight into durable institutional capability.',
    synthesis:
      'Gregory Zuckerman follows how Jim Simons built Renaissance Technologies by treating markets as a data problem: rules replace intuition, patterns require algorithms, capacity constrains scale, secrecy protects and isolates, and incentives shape what the organization can discover.',
    year: '2019',
    kindred: ['the-contrarian', 'on-the-edge', 'the-future-of-money', 'the-art-of-thinking-clearly'],
  },
  'big-debt-crises': {
    cluster: 'value',
    essence:
      'Credit-led expansion becomes a debt crisis when policy and currency constraints shape how losses are distributed.',
    synthesis:
      'Ray Dalio reconstructs the template of debt cycles: how productive credit turns speculative, how balance-sheet recession differs from ordinary slowdown, how deflationary and inflationary deleveraging depend on currency denomination and policy mix, and why the politics of loss distribution determines recovery.',
    year: '2018',
    kindred: ['the-future-of-money', 'capital', 'debt-the-first-5000-years', 'the-end-of-the-free-market', 'analysing-and-interpreting-the-yield-curve'],
  },
  'analysing-and-interpreting-the-yield-curve': {
    cluster: 'value',
    essence:
      'A yield curve turns market prices into discount rates, forward rates, and macroeconomic signals—provided its construction respects liquidity and convention.',
    synthesis:
      'Moorad Choudhry explains how spot rates, forward rates, and curve fitting convert bond prices into a term structure of interest rates, how the curve’s shape signals growth and inflation expectations, and how relative-value and risk measures depend on careful construction rather than naive yield readings.',
    year: '2019',
    kindred: ['big-debt-crises', 'the-future-of-money', 'on-the-edge'],
  },
  '21st-century-monetary-policy': {
    cluster: 'history',
    essence: 'The Fed learned — slowly, painfully — that expectations, not just money supply, drive the economy.',
    synthesis: 'Bernanke traces the Fed’s journey from Volcker’s disinflation through the Great Moderation, the 2008 financial crisis, and COVID-19, showing how each era forced a rethink of the neutral rate, forward guidance, and the limits of conventional monetary tools.',
    year: '2022',
    kindred: ['theory-and-reality', 'physics-of-wall-street', 'mastery', 'thinking-in-systems'],
  },
  'algorithms-to-live-by': {
    cluster: 'decisions',
    essence: 'source-grounded map of how computer science reframes human decisions as problems of limited time, information, memory, attention, and coordination—yie',
    synthesis: 'A source-grounded map of how computer science reframes human decisions as problems of limited time, information, memory, attention, and coordination—yielding useful procedures while making their assumptions and limits explicit.',
    year: '2016',
    kindred: ['material-world', 'the-price-of-tomorrow', 'range', 'thinking-in-systems'],
  },
  'changing-world-order': {
    cluster: 'civilization-machinery',
    essence: 'source-grounded map of the recurring forces that raise and weaken countries: debt and money, internal order, external competition, productivity, capit',
    synthesis: 'A source-grounded map of the recurring forces that raise and weaken countries: debt and money, internal order, external competition, productivity, capital allocation, reserve-currency privilege, and the painful renewal that follows accumulated excesses.',
    year: '2021',
    kindred: ['21st-century-monetary-policy', 'price-wars', 'modern-poker-theory', 'thinking-in-systems'],
  },
  'complexity': {
    cluster: 'decisions',
    essence: 'source-grounded map of complexity as the study of emergent order: how many interacting agents generate patterns, adapt through feedback, coevolve, com',
    synthesis: 'A source-grounded map of complexity as the study of emergent order: how many interacting agents generate patterns, adapt through feedback, coevolve, compute, and resist explanation by isolated parts alone.',
    year: '2007',
    kindred: ['on-war', 'trades-quotes-and-prices', 'fault-lines', 'thinking-in-systems'],
  },
  'constitution-of-knowledge': {
    cluster: 'reality',
    essence: 'source-grounded map of the case that public knowledge is made by a distributed, error-correcting social order—and that both disinformation and coerciv',
    synthesis: 'A source-grounded map of the case that public knowledge is made by a distributed, error-correcting social order—and that both disinformation and coercive conformity damage the rules, institutions, and habits that let disagreement become learning.',
    year: '2021',
    kindred: ['stabilizing-an-unstable-economy', 'superagency', 'understanding-media', 'thinking-in-systems'],
  },
  'devil-take-the-hindmost': {
    cluster: 'value',
    essence: 'source-grounded historical map of speculation as a recurring system of risk transfer: credit and liquidity expand claims, narratives and innovation dr',
    synthesis: 'A source-grounded historical map of speculation as a recurring system of risk transfer: credit and liquidity expand claims, narratives and innovation draw participants in, leverage and manipulation magnify fragility, crashes redistribute losses, and institutions respond after the fact.',
    year: '1999',
    kindred: ['complexity', 'trades-quotes-and-prices', 'the-world-for-sale', 'thinking-in-systems'],
  },
  'efficiently-inefficient': {
    cluster: 'value',
    essence: 'causal map of why prices can be hard to beat without being perfectly efficient: active investors produce information and absorb liquidity demand, but',
    synthesis: 'A causal map of why prices can be hard to beat without being perfectly efficient: active investors produce information and absorb liquidity demand, but must be paid for the risks, costs, constraints, and scarce capacity of doing so.',
    year: '2015',
    kindred: ['21st-century-monetary-policy', 'complexity', 'fault-lines', 'thinking-in-systems'],
  },
  'fault-lines': {
    cluster: 'structures-power',
    essence: 'structured map of how domestic insecurity, international growth strategies, financial-system interfaces, and incentives reinforced one another until a',
    synthesis: 'A structured map of how domestic insecurity, international growth strategies, financial-system interfaces, and incentives reinforced one another until a housing bust became a systemic crisis.',
    year: '2010',
    kindred: ['physics-of-wall-street', 'superagency', 'the-soros-lectures', 'thinking-in-systems'],
  },
  'finite-and-infinite-games': {
    cluster: 'human-potential',
    essence: 'structured map of the distinction between bounded contests played to win and open-ended play organized to keep possibility, relationship, and creation',
    synthesis: 'A structured map of the distinction between bounded contests played to win and open-ended play organized to keep possibility, relationship, and creation alive.',
    year: '1986',
    kindred: ['physics-of-wall-street', 'constitution-of-knowledge', 'world-of-oil-derivatives', 'thinking-in-systems'],
  },
  'how-to-solve-it': {
    cluster: 'reality',
    essence: 'structured map of problem solving as a repeatable, adaptive cycle: clarify what is being asked, discover a viable connection, execute with checks, and',
    synthesis: 'A structured map of problem solving as a repeatable, adaptive cycle: clarify what is being asked, discover a viable connection, execute with checks, and turn the result into reusable knowledge.',
    year: '1945',
    kindred: ['the-art-of-war', 'the-world-for-sale', 'the-price-of-tomorrow', 'thinking-in-systems'],
  },
  'intellectuals-and-society': {
    cluster: 'structures-power',
    essence: 'structured map of the book\'s critique of idea-producing professions: their knowledge claims, incentives, institutional insulation, and influence on pu',
    synthesis: 'A structured map of the book\'s critique of idea-producing professions: their knowledge claims, incentives, institutional insulation, and influence on public decisions.',
    year: '2009',
    kindred: ['constitution-of-knowledge', 'superagency', 'trillion-dollar-triage', 'thinking-in-systems'],
  },
  'mastery': {
    cluster: 'human-potential',
    essence: 'source-grounded map of long-term development as a staged transformation: finding a fitting task, completing an apprenticeship, practicing against weak',
    synthesis: 'A source-grounded map of long-term development as a staged transformation: finding a fitting task, completing an apprenticeship, practicing against weakness, learning from mentors, reading social environments, experimenting creatively, and eventually forming contextual judgment.',
    year: '2012',
    kindred: ['working-backwards', 'changing-world-order', 'modern-poker-theory', 'thinking-in-systems'],
  },
  'material-world': {
    cluster: 'civilization-machinery',
    essence: 'The modern world is materially constructed from six substances whose supply chains determine geopolitics.',
    synthesis: 'Conway traces each material from extraction through processing to its role in semiconductors, infrastructure, energy, and batteries, arguing that the green transition depends on an unprecedented scramble for the same raw materials that built the industrial age.',
    year: '2024',
    kindred: ['theory-and-reality', 'trades-quotes-and-prices', 'complexity', 'thinking-in-systems'],
  },
  'mathematical-finance': {
    cluster: 'value',
    essence: 'Options are priced by replication and no-arbitrage, not by forecasting.',
    synthesis: 'Davis reconstructs the pillars of quantitative finance — binomial trees, Brownian motion, the Black-Scholes formula, and the fundamental theorem of asset pricing — then shows how each was reshaped by the 2008 crisis and the turn to market microstructure and model risk.',
    year: '2019',
    kindred: ['constitution-of-knowledge', 'efficiently-inefficient', 'philosophy-of-science', 'thinking-in-systems'],
  },
  'modern-poker-theory': {
    cluster: 'decisions',
    essence: 'Winning poker is not about reading people — it is about playing unexploitable game-theory-optimal ranges.',
    synthesis: 'Acevedo systematizes no-limit hold’em through GTO pre-flop charts, minimum-defense-frequency thresholds, and toy-game models, showing how modern solvers have transformed tournament strategy from feel to mathematics.',
    year: '2019',
    kindred: ['mastery', 'the-soros-lectures', 'why-we-sleep', 'thinking-in-systems'],
  },
  'on-task': {
    cluster: 'human-potential',
    essence: 'structured map of cognitive control: how the brain maintains goals, selects actions, stops routines, retrieves information, and balances stability aga',
    synthesis: 'A structured map of cognitive control: how the brain maintains goals, selects actions, stops routines, retrieves information, and balances stability against flexibility.',
    year: '2020',
    kindred: ['21st-century-monetary-policy', 'strategy-a-history', 'understanding-media', 'thinking-in-systems'],
  },
  'on-war': {
    cluster: 'structures-power',
    essence: 'source-grounded map of war as organized force directed by political purpose: a practice shaped by reciprocal escalation, friction, uncertainty, strate',
    synthesis: 'A source-grounded map of war as organized force directed by political purpose: a practice shaped by reciprocal escalation, friction, uncertainty, strategy, morale, the unequal strengths of defense and offense, and the limits imposed by real conditions.',
    year: '1832',
    kindred: ['intellectuals-and-society', 'the-art-of-war', 'on-task', 'thinking-in-systems'],
  },
  'one-mans-view-of-the-world': {
    cluster: 'civilization-machinery',
    essence: 'Culture, demography, and governance — not ideology — determine a nation’s trajectory.',
    synthesis: 'Lee assesses China’s ascent, America’s staying power, India’s potential, and the fragility of the Middle East through the lens of what works rather than what should be, arguing that Singapore’s survival depends on hard-nosed realism.',
    year: '2013',
    kindred: ['fault-lines', 'constitution-of-knowledge', 'secrets-of-sand-hill-road', 'thinking-in-systems'],
  },
  'philosophy-of-science': {
    cluster: 'reality',
    essence: 'compact map of science as a fallible, evidence-guided practice: its inferences and explanations are powerful without being deductively certain, its th',
    synthesis: 'A compact map of science as a fallible, evidence-guided practice: its inferences and explanations are powerful without being deductively certain, its theories reach beyond observation without escaping criticism, and its institutions and values shape what it can responsibly claim.',
    year: '2016',
    kindred: ['21st-century-monetary-policy', 'on-task', 'finite-and-infinite-games', 'thinking-in-systems'],
  },
  'physics-of-wall-street': {
    cluster: 'reality',
    essence: 'compact map of financial modeling as a revisable science: useful under explicit assumptions, hazardous when its limits, feedbacks, and institutional s',
    synthesis: 'A compact map of financial modeling as a revisable science: useful under explicit assumptions, hazardous when its limits, feedbacks, and institutional setting are ignored.',
    year: '2013',
    kindred: ['21st-century-monetary-policy', 'the-art-of-war', 'complexity', 'thinking-in-systems'],
  },
  'price-wars': {
    cluster: 'civilization-machinery',
    essence: 'Speculative capital in commodity futures markets turns local shocks into global convulsions.',
    synthesis: 'Russell follows the decade-long cascade from the 2010 food crisis through the Arab Spring and the Syria war, arguing that derivatives-fueled price swings, not just scarcity or tyranny, are a primary driver of modern instability.',
    year: '2024',
    kindred: ['the-price-of-tomorrow', 'fault-lines', 'mastery', 'thinking-in-systems'],
  },
  'range': {
    cluster: 'human-potential',
    essence: 'causal map of why early specialization can excel in stable tasks yet fail in uncertain ones, and how sampling, transfer, broad teams, and career exper',
    synthesis: 'A causal map of why early specialization can excel in stable tasks yet fail in uncertain ones, and how sampling, transfer, broad teams, and career experiments create adaptable range.',
    year: '2019',
    kindred: ['algorithms-to-live-by', '21st-century-monetary-policy', 'intellectuals-and-society', 'thinking-in-systems'],
  },
  'secrets-of-sand-hill-road': {
    cluster: 'value',
    essence: 'practical map of venture capital as an incentive system: where capital comes from, how its terms shape company decisions, and how founders can choose',
    synthesis: 'A practical map of venture capital as an incentive system: where capital comes from, how its terms shape company decisions, and how founders can choose and govern a long-term financing partnership.',
    year: '2019',
    kindred: ['21st-century-monetary-policy', 'working-backwards', 'on-war', 'thinking-in-systems'],
  },
  'stabilizing-an-unstable-economy': {
    cluster: 'value',
    essence: 'Stability is destabilizing — each period of calm encourages the leverage that guarantees the next crisis.',
    synthesis: 'Minsky integrates his financial-instability hypothesis with a price-profit theory of investment, a banking theory of endogenous money, and a prescription for employer-of-last-resort policy, arguing that capitalism’s inherent instability can be contained but not eliminated.',
    year: '1986',
    kindred: ['the-beginning-of-infinity', 'how-to-solve-it', '21st-century-monetary-policy', 'thinking-in-systems'],
  },
  'strategy-a-history': {
    cluster: 'structures-power',
    essence: 'source-grounded map of strategy as practical theory for converting purposes into effects when other actors resist, circumstances shift, knowledge is i',
    synthesis: 'A source-grounded map of strategy as practical theory for converting purposes into effects when other actors resist, circumstances shift, knowledge is incomplete, and success depends on learning as much as on design.',
    year: '2013',
    kindred: ['working-backwards', 'price-wars', 'the-price-of-time', 'thinking-in-systems'],
  },
  'superagency': {
    cluster: 'future-building',
    essence: 'structured map of the case that AI should be judged and governed by whether it expands human agency—and that broad access, iterative deployment, insti',
    synthesis: 'A structured map of the case that AI should be judged and governed by whether it expands human agency—and that broad access, iterative deployment, institutional adaptation, and network effects can turn individual augmentation into superagency.',
    year: '2025',
    kindred: ['the-price-of-time', 'the-king-of-oil', 'on-war', 'thinking-in-systems'],
  },
  'superforecasting': {
    cluster: 'decisions',
    essence: 'Good forecasting is a measurable, learnable skill — not a gift.',
    synthesis: 'Tetlock distills a decade of IARPA-sponsored research showing that numerate, open-minded superforecasters consistently outperform experts, and identifies the habits of mind — probabilistic thinking, fox-like eclecticism, constant updating — that make them better.',
    year: '2015',
    kindred: ['mathematical-finance', 'the-new-lombard-street', 'the-king-of-oil', 'thinking-in-systems'],
  },
  'the-art-of-war': {
    cluster: 'structures-power',
    essence: 'structured map of strategy as the disciplined shaping of conditions: assess before acting, conserve strength, frustrate opposition without needless de',
    synthesis: 'A structured map of strategy as the disciplined shaping of conditions: assess before acting, conserve strength, frustrate opposition without needless destruction, and adapt from reliable intelligence.',
    year: '500BC',
    kindred: ['changing-world-order', 'who-gets-what-and-why', 'why-we-sleep', 'thinking-in-systems'],
  },
  'the-beginning-of-infinity': {
    cluster: 'reality',
    essence: 'There is no boundary to what can be known — every problem that is solvable in principle is solvable in practice through good explanations.',
    synthesis: 'Deutsch argues that the same epistemological principle — the growth of knowledge through hard-to-vary explanations — underlies science, mathematics, art, and political progress, and that pessimism about human potential is itself a kind of error.',
    year: '2011',
    kindred: ['who-gets-what-and-why', 'working-backwards', 'fault-lines', 'thinking-in-systems'],
  },
  'the-king-of-oil': {
    cluster: 'civilization-machinery',
    essence: 'One man invented the spot oil market and became the template for the rogue trader.',
    synthesis: 'Ammann traces Rich’s life from his escape from the collapsing oil majors through the creation of the spot market, his prosecution, and decades as a fugitive, arguing that Rich’s methods — not his crimes — reshaped how the world trades oil.',
    year: '2009',
    kindred: ['complexity', 'the-new-lombard-street', 'philosophy-of-science', 'thinking-in-systems'],
  },
  'the-new-lombard-street': {
    cluster: 'value',
    essence: 'The central bank is a dealer, not just a lender — it must make markets when private dealers withdraw.',
    synthesis: 'Mehrling reframes the Fed’s role through the money view, showing how the 2008 crisis exposed the dealer function that keeps the credit system liquid and why the central bank cannot abandon it.',
    year: '2011',
    kindred: ['fault-lines', 'philosophy-of-science', 'algorithms-to-live-by', 'thinking-in-systems'],
  },
  'the-price-of-time': {
    cluster: 'value',
    essence: 'Interest is the price of time — and suppressing it through policy always produces unintended consequences.',
    synthesis: 'Chancellor traces the theory and practice of interest from usury debates through the natural rate, the Austrian business cycle, and the post-2008 experiment with zero rates, arguing that artificially cheap money drives speculation and malinvestment.',
    year: '2022',
    kindred: ['physics-of-wall-street', 'changing-world-order', 'price-wars', 'thinking-in-systems'],
  },
  'the-price-of-tomorrow': {
    cluster: 'value',
    essence: 'source-grounded map of the argument that technology-driven deflation conflicts with a credit-and-inflation economic system, producing unstable distrib',
    synthesis: 'A source-grounded map of the argument that technology-driven deflation conflicts with a credit-and-inflation economic system, producing unstable distributional and political transitions unless money, debt, incentives, and institutions are redesigned.',
    year: '2020',
    kindred: ['mathematical-finance', 'material-world', '21st-century-monetary-policy', 'thinking-in-systems'],
  },
  'the-soros-lectures': {
    cluster: 'value',
    essence: 'causal map of fallibility and reflexivity: how imperfect beliefs alter the situations they describe, producing feedback in markets, politics, institut',
    synthesis: 'A causal map of fallibility and reflexivity: how imperfect beliefs alter the situations they describe, producing feedback in markets, politics, institutions, and international order.',
    year: '2010',
    kindred: ['how-to-solve-it', 'changing-world-order', 'fault-lines', 'thinking-in-systems'],
  },
  'the-world-for-sale': {
    cluster: 'civilization-machinery',
    essence: 'A handful of secretive trading houses sit between producers and consumers, extracting enormous rents from the world’s raw materials.',
    synthesis: 'Blas and Farchy chronicle the Glencores and Trafiguras from their Cold War origins through sanctions-busting, African resource grabs, and the 2000s commodity boom, showing how traders turned physical logistics and political access into the greatest extraction business ever built.',
    year: '2021',
    kindred: ['the-king-of-oil', '21st-century-monetary-policy', 'range', 'thinking-in-systems'],
  },
  'theory-and-reality': {
    cluster: 'reality',
    essence: 'Science is our best tool for knowing reality, but there is no single rule that makes it work.',
    synthesis: 'Godfrey-Smith tours the major positions — positivism, Kuhn, Lakatos, Bayesianism, realism versus constructivism — and defends a naturalistic picture where science is a practice worth trusting even though no algorithm separates science from non-science.',
    year: '2003',
    kindred: ['devil-take-the-hindmost', 'changing-world-order', 'the-new-lombard-street', 'thinking-in-systems'],
  },
  'trades-quotes-and-prices': {
    cluster: 'value',
    essence: 'Market prices emerge from the mechanical interaction of order flow, queues, and impact — not from fundamentals or efficiency.',
    synthesis: 'Bouchaud and collaborators build a physics-informed theory of how the limit-order book, metaorder splitting, and the square-root law of impact determine prices, showing that real markets are far from the frictionless equilibrium of textbook finance.',
    year: '2018',
    kindred: ['price-wars', 'the-art-of-war', 'mastery', 'thinking-in-systems'],
  },
  'trillion-dollar-triage': {
    cluster: 'value',
    essence: 'source-grounded causal map of crisis governance during the pandemic: institutional independence, market plumbing, emergency lending, fiscal support, c',
    synthesis: 'A source-grounded causal map of crisis governance during the pandemic: institutional independence, market plumbing, emergency lending, fiscal support, communication, recovery, inflation, distribution, financial stability, and moral hazard.',
    year: '2022',
    kindred: ['stabilizing-an-unstable-economy', 'complexity', 'the-world-for-sale', 'thinking-in-systems'],
  },
  'understanding-media': {
    cluster: 'understand-communicate',
    essence: 'The medium is the message — the form of a technology, not its content, reshapes human perception and society.',
    synthesis: 'McLuhan argues that every medium from the wheel to television extends a human faculty and in doing so restructures the ratio of the senses, dissolving old social forms and creating new ones regardless of what content flows through it.',
    year: '1964',
    kindred: ['complexity', 'changing-world-order', 'modern-poker-theory', 'thinking-in-systems'],
  },
  'who-gets-what-and-why': {
    cluster: 'coordination',
    essence: 'structured map of how market rules make scarce opportunities findable, workable, and legitimate when price alone cannot decide who gets what.',
    synthesis: 'A structured map of how market rules make scarce opportunities findable, workable, and legitimate when price alone cannot decide who gets what.',
    year: '2015',
    kindred: ['stabilizing-an-unstable-economy', 'changing-world-order', 'fault-lines', 'thinking-in-systems'],
  },
  'why-we-sleep': {
    cluster: 'human-potential',
    essence: 'Sleep is the single most effective thing you can do to reset your brain and body — and we are chronically, dangerously sleep-deprived.',
    synthesis: 'Walker explains the architecture of REM and deep sleep, their roles in memory, immunity, and emotional regulation, and argues that the modern world’s disregard for sleep is a public-health emergency.',
    year: '2017',
    kindred: ['material-world', 'who-gets-what-and-why', 'fault-lines', 'thinking-in-systems'],
  },
  'working-backwards': {
    cluster: 'structures-power',
    essence: 'structured map of a management system that turns customer focus and long-term intent into repeatable hiring, planning, communication, organizational,',
    synthesis: 'A structured map of a management system that turns customer focus and long-term intent into repeatable hiring, planning, communication, organizational, and operating mechanisms.',
    year: '2021',
    kindred: ['constitution-of-knowledge', 'mathematical-finance', 'complexity', 'thinking-in-systems'],
  },
  'world-of-oil-derivatives': {
    cluster: 'civilization-machinery',
    essence: 'The oil derivatives market is a layered system of swaps, futures, and options that turns physical barrels into financial instruments.',
    synthesis: 'Newman covers the full stack from contract mechanics and settlement through participant analysis, trading strategies, and the risk-management practice of hedging physical exposure with financial instruments.',
    year: '2024',
    kindred: ['secrets-of-sand-hill-road', 'devil-take-the-hindmost', 'mastery', 'thinking-in-systems'],
  },
  'a-history-of-religious-ideas': {
    cluster: 'history',
    essence: 'The sacred is a permanent element in the structure of consciousness — not a stage humanity outgrows.',
    synthesis:
      'Eliade traces religious creativity from stone-age hierophanies through the agricultural revolution, the great axial-age traditions, and the modern West’s confrontation with desacralization, arguing that homo religiosus is the deep grammar of human meaning-making.',
    year: '1978',
    kindred: ['understanding-media', 'theory-and-reality', 'sapiens', 'the-beginning-of-infinity'],
  },
  'from-mathematics-to-generic-programming': {
    cluster: 'reality',
    essence: 'The deepest ideas in programming — abstraction, generics, algebraic structures — are ancient mathematical discoveries in modern dress.',
    synthesis:
      'Stepanov and Rose trace one recurring algorithm — the GCD — from ancient Greek geometry through Islamic algebra, Fermat, Euler, and abstract algebra to modern generic programming, arguing that programming reaches its full power when it re-encounters the mathematical structures its pioneers discovered millennia ago.',
    year: '2014',
    kindred: ['theory-and-reality', 'the-beginning-of-infinity', 'mathematical-finance', 'understanding-media'],
  },
  'the-intelligent-investor': {
    cluster: 'value',
    essence: 'A successful investor needs emotional discipline more than analytical brilliance — the margin of safety protects against error.',
    synthesis:
      'Graham builds a complete framework for the individual investor: the defensive versus enterprising distinction, the pricing-not-timing relationship to Mr. Market, balance-sheet tests of financial strength, and the Graham number, all anchored in the principle that price must be below intrinsic value.',
    year: '1949',
    kindred: ['mathematical-finance', 'the-new-lombard-street', 'trades-quotes-and-prices', 'the-price-of-time'],
  },
} satisfies Record<CatalogId, CuratedBookEnrichment>

function firstSentence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const sentence = trimmed.match(/[^.!?]+[.!?]/)?.[0]
  return (sentence ?? trimmed).trim()
}

export function enrichBook(book: BookMeta): EnrichedBook {
  const overlay = isCatalogId(book.id) ? ENRICHMENT[book.id] : undefined
  const clusterId = overlay?.cluster ?? UNCATEGORIZED_CLUSTER_ID
  const cluster = getCluster(clusterId) ?? getCluster(UNCATEGORIZED_CLUSTER_ID)!
  return {
    ...book,
    cluster: cluster.id,
    clusterName: cluster.name,
    essence: overlay?.essence ?? firstSentence(book.description),
    synthesis: overlay?.synthesis ?? book.description,
    year: overlay?.year ?? '',
    kindred: overlay?.kindred ?? [],
  }
}

export function enrichBooks(books: BookMeta[]): EnrichedBook[] {
  return books.map(enrichBook)
}

function searchableBookText(book: EnrichedBook): string {
  return [
    book.title,
    book.authors.join(' '),
    book.description,
    book.essence,
    book.synthesis,
    book.clusterName,
  ].join(' ')
}

export function toPresentationBooks(
  books: EnrichedBook[],
): PresentationBook[] {
  const byId = new Map(books.map((book) => [book.id, book]))
  const groupByMemberId = new Map(
    PRESENTATION_GROUPS.flatMap((group) =>
      [
        ...group.editions.map(
          (edition) => [edition.bookId, group] as const,
        ),
        ...(group.suppressedAliases ?? []).map(
          (bookId) => [bookId, group] as const,
        ),
      ],
    ),
  )
  const emittedGroups = new Set<string>()

  return books.flatMap((book) => {
    const group = groupByMemberId.get(book.id)
    if (!group) return [book]

    const primary = byId.get(group.primaryBookId)
    if (!primary) return [book]
    if (emittedGroups.has(group.id)) return []
    emittedGroups.add(group.id)

    const availableEditions = group.editions.filter((edition) =>
      byId.has(edition.bookId),
    )
    const editionBooks = availableEditions.map(
      (edition) => byId.get(edition.bookId)!,
    )

    return [{
      ...primary,
      presentationGroupId: group.id,
      editions: availableEditions,
      presentationSearchText: editionBooks.map(searchableBookText).join(' '),
    }]
  })
}
