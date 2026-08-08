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
    cluster: 'future-building',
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
    cluster: 'structures-power',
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
    cluster: 'decisions',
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
    cluster: 'future-building',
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
    cluster: 'coordination',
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
    cluster: 'decisions',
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
    cluster: 'structures-power',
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
    cluster: 'understand-communicate',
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
    cluster: 'decisions',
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
    cluster: 'decisions',
    essence:
      'A model-driven trading operation turns probabilistic insight into durable institutional capability.',
    synthesis:
      'Gregory Zuckerman follows how Jim Simons built Renaissance Technologies by treating markets as a data problem: rules replace intuition, patterns require algorithms, capacity constrains scale, secrecy protects and isolates, and incentives shape what the organization can discover.',
    year: '2019',
    kindred: ['the-contrarian', 'on-the-edge', 'the-future-of-money', 'the-art-of-thinking-clearly'],
  },
  'big-debt-crises': {
    cluster: 'decisions',
    essence:
      'Credit-led expansion becomes a debt crisis when policy and currency constraints shape how losses are distributed.',
    synthesis:
      'Ray Dalio reconstructs the template of debt cycles: how productive credit turns speculative, how balance-sheet recession differs from ordinary slowdown, how deflationary and inflationary deleveraging depend on currency denomination and policy mix, and why the politics of loss distribution determines recovery.',
    year: '2018',
    kindred: ['the-future-of-money', 'capital', 'debt-the-first-5000-years', 'the-end-of-the-free-market', 'analysing-and-interpreting-the-yield-curve'],
  },
  'analysing-and-interpreting-the-yield-curve': {
    cluster: 'decisions',
    essence:
      'A yield curve turns market prices into discount rates, forward rates, and macroeconomic signals—provided its construction respects liquidity and convention.',
    synthesis:
      'Moorad Choudhry explains how spot rates, forward rates, and curve fitting convert bond prices into a term structure of interest rates, how the curve’s shape signals growth and inflation expectations, and how relative-value and risk measures depend on careful construction rather than naive yield readings.',
    year: '2019',
    kindred: ['big-debt-crises', 'the-future-of-money', 'on-the-edge'],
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
