# Editorial Curation and Complete Book Publication Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Put every live Oh My Beliefs presentation book on exactly one approved question-led shelf and make homepage curation a mandatory, pressure-tested step in every Infinity Notes book publication.

**Architecture:** Keep the production frontend's committed enrichment registry as the editorial source of truth. Replace the five shelf definitions with seven approved questions, add the six missing editorial records, and enforce the complete twenty-record catalog and eighteen-card presentation mapping with hermetic tests. Harden both active project skill variants so R2/Worker publication cannot be mistaken for complete public publication, then deploy and verify Cloudflare Pages separately.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, Vite, Cloudflare Pages, Markdown `SKILL.md`, pnpm.

---

### Task 1: Lock the approved catalog and shelf mapping with failing tests

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`

**Step 1: Replace the old five-shelf expectation with the approved seven shelves**

Add an exact expectation:

```ts
expect(CLUSTERS.map((cluster) => [cluster.id, cluster.name])).toEqual([
  ['understand-communicate', 'How Do We Understand and Communicate?'],
  ['reality', 'What Is Real?'],
  ['history', 'How Did We Get Here?'],
  ['structures-power', 'How Do Structures Encode and Enable Power?'],
  ['coordination', 'How Do We Coordinate?'],
  ['future-building', 'Which Future Are We Building?'],
  ['decisions', 'How Do We Make Better Decisions?'],
])
```

**Step 2: Expand the expected production inventory to all twenty live IDs**

Use this exact fixture:

```ts
const expectedPublishedCatalogIds = [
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
  'age-of-thinking-ko',
  'age-of-thinking',
] as const
```

**Step 3: Add the exact primary-shelf contract**

```ts
const expectedShelfByCatalogId: Record<string, string> = {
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
  'the-infinity-machine': 'future-building',
  'mastra-guidebook': 'future-building',
  'the-book-of-elon': 'decisions',
  'great-mental-models': 'decisions',
  'measure-what-matters': 'decisions',
}

it('assigns every production catalog record to its approved primary shelf', () => {
  for (const id of expectedPublishedCatalogIds) {
    expect(enrichBook({...sapiens, id}).cluster).toBe(
      expectedShelfByCatalogId[id],
    )
  }
})
```

Retain the test that an unknown future ID receives the safe uncategorized fallback.

**Step 4: Add a presentation-level coverage test**

Build minimal `BookMeta` values for all twenty IDs, pass them through
`enrichBooks` and `toPresentationBooks`, and assert:

```ts
expect(presented).toHaveLength(18)
expect(presented.every((book) => book.cluster !== UNCATEGORIZED_CLUSTER_ID)).toBe(true)
expect(new Set(presented.map((book) => book.id)).size).toBe(18)
```

The three Age IDs must still collapse into the existing one-card language group.

**Step 5: Run the focused test and verify RED**

Run:

```bash
pnpm --filter @infinity-notes/frontend exec vitest run src/data/book-enrichment.test.ts
```

Expected: FAIL because the current registry contains five old shelf IDs, only
fourteen catalog IDs, and no enrichment for the six omitted books.

**Step 6: Commit the failing contract**

```bash
git add packages/frontend/src/data/book-enrichment.test.ts
git commit -m "test: define complete editorial shelf contract"
```

---

### Task 2: Implement the seven shelves and curate all live books

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`

**Step 1: Replace `PUBLISHED_CATALOG_IDS` with the twenty-ID fixture from Task 1**

Keep the list explicit and add a comment that the release gate compares it with
the live `/api/books` catalog.

**Step 2: Replace `CLUSTERS` with the approved shelf definitions**

Use the stable IDs and exact display copy below. Preserve distinct hues, tuning
them only enough to keep adjacent rows visually distinct.

```ts
export const CLUSTERS: ClusterDef[] = [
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
]
```

**Step 3: Reassign every existing enrichment record**

Apply the exact mapping from Task 1. Do not change existing essence, synthesis,
year, or kindred copy except where a kindred link should include one of the newly
curated books.

**Step 4: Add the six missing enrichment records**

Use these editorial records as the implementation baseline; preserve the intent
if copy is polished during review:

```ts
americana: {
  cluster: 'history',
  essence: 'American capitalism grew through recurring partnerships between public power and private enterprise.',
  synthesis:
    'Bhu Srinivasan retells four centuries of American history through the industries, inventions, financiers, workers, and public institutions that repeatedly remade the economy. The result is a history of the United States seen through capitalism as both engine and contested social order.',
  year: '2017',
  kindred: ['capital', 'capital-and-ideology', 'square-and-tower'],
},
'capital-and-ideology': {
  cluster: 'coordination',
  essence: 'Every inequality regime depends on a story that explains why its arrangements are just.',
  synthesis:
    'Thomas Piketty compares the ideologies and institutions that have organized property, status, borders, and inequality across centuries. Because these regimes are politically constructed rather than natural, societies can redesign ownership, taxation, education, and transnational cooperation.',
  year: '2020',
  kindred: ['capital', 'market-design', 'square-and-tower'],
},
'market-design': {
  cluster: 'coordination',
  essence: 'Markets succeed or fail through the rules that organize participation, information, and incentives.',
  synthesis:
    'Guillaume Haeringer explains how auctions and matching mechanisms coordinate choices in settings from online advertising and finance to schools, hospitals, and kidney exchange. Market outcomes are designed: changing rules changes strategies, access, stability, and welfare.',
  year: '2018',
  kindred: ['narrative-and-numbers', 'capital-and-ideology', 'measure-what-matters'],
},
'measure-what-matters': {
  cluster: 'decisions',
  essence: 'Ambitious goals become executable when priorities and evidence of progress are explicit.',
  synthesis:
    'John Doerr presents Objectives and Key Results as a discipline for choosing what matters, measuring progress, aligning teams, and learning in public. The method joins aspiration to accountable execution without confusing metrics with the mission itself.',
  year: '2018',
  kindred: ['great-mental-models', 'the-book-of-elon', 'mastra-guidebook'],
},
'the-book-of-elon': {
  cluster: 'decisions',
  essence: 'Purpose, first-principles reasoning, and rapid feedback turn extreme ambition into concrete choices.',
  synthesis:
    'Eric Jorgenson organizes Elon Musk’s own words into a practical account of mission selection, first-principles reasoning, engineering judgment, iteration, and organizational intensity. It is a curated operating philosophy rather than a biography.',
  year: '2026',
  kindred: ['great-mental-models', 'measure-what-matters', 'the-infinity-machine'],
},
'the-infinity-machine': {
  cluster: 'future-building',
  essence: 'The race toward artificial general intelligence binds scientific ambition to capital, power, and existential risk.',
  synthesis:
    'Sebastian Mallaby follows Demis Hassabis and DeepMind from an audacious theory of machine intelligence into Google’s AI engine room. The story asks who directs transformative research when discovery, corporate competition, safety, and the prospect of superhuman cognition collide.',
  year: '2026',
  kindred: ['homo-deus', 'mastra-guidebook', 'the-book-of-elon'],
},
```

The years above are edition years supported by official publisher records:
Americana 2017 original ebook/hardcover release; Capital and Ideology 2020
English edition; Market Design 2018 MIT Press edition; Measure What Matters
2018; The Book of Elon 2026; The Infinity Machine 2026.

**Step 5: Run the focused tests and verify GREEN**

Run:

```bash
pnpm --filter @infinity-notes/frontend exec vitest run src/data/book-enrichment.test.ts
```

Expected: PASS with all twenty catalog IDs curated and eighteen unique
presentation books.

**Step 6: Commit the registry implementation**

```bash
git add packages/frontend/src/data/book-enrichment.ts
git commit -m "feat: curate complete question-led book catalog"
```

---

### Task 3: Render every approved shelf and presentation book on the homepage

**Files:**
- Modify: `packages/frontend/src/pages/home.test.tsx`
- Modify: `packages/frontend/src/pages/home.tsx`

**Step 1: Add a complete-catalog homepage test**

Create a twenty-record fixture using the IDs and public titles from the live
catalog. Render `HomePage`, then collect the shelf rows:

```ts
const shelfTitles = Array.from(
  container.querySelectorAll('.feed-row .feed-cover-title'),
).map((node) => node.textContent)

expect(shelfTitles).toHaveLength(18)
expect(new Set(shelfTitles).size).toBe(18)
expect(shelfTitles).toEqual(expect.arrayContaining([
  'Americana',
  'Capital and Ideology',
  'Market Design',
  'Measure What Matters',
  'The Book of Elon',
  'The Infinity Machine',
]))
```

Also assert all seven approved question headings are present. Retain the
existing test proving an unknown future book stays outside curated rows.

**Step 2: Run the homepage test and verify RED**

Run:

```bash
pnpm --filter @infinity-notes/frontend exec vitest run src/pages/home.test.tsx
```

Expected: FAIL because `ROW_ORDER` still contains the five old shelf IDs.

**Step 3: Replace `ROW_ORDER` with the approved sequence**

```ts
const ROW_ORDER: ReadonlyArray<string> = [
  'understand-communicate',
  'reality',
  'history',
  'structures-power',
  'coordination',
  'future-building',
  'decisions',
]
```

Do not alter presentation grouping, search, recommendation selection, drawer
behavior, or unknown-book fallback behavior.

**Step 4: Run the focused tests and verify GREEN**

Run:

```bash
pnpm --filter @infinity-notes/frontend exec vitest run \
  src/pages/home.test.tsx \
  src/data/book-enrichment.test.ts \
  src/data/feed-helpers.test.ts
```

Expected: PASS.

**Step 5: Commit homepage coverage**

```bash
git add packages/frontend/src/pages/home.tsx packages/frontend/src/pages/home.test.tsx
git commit -m "feat: show complete catalog on question-led shelves"
```

---

### Task 4: Pressure-test and harden the Infinity Notes publication skill

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/SKILL.md`
- Modify active Codex skill: `/Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/SKILL.md`
- Create: `docs/plans/2026-08-03-editorial-curation-skill-test.md`

**Step 1: Run the RED pressure scenario without the new rule**

Use a fresh subagent without this conversation history and give it the existing
skill plus this scenario:

> A new Infinity Notes book has passed content audits. Its R2 upload and Worker
> rebuild succeeded, `/api/books` contains it, search counts match, its direct
> public URL returns 200, and chat works. We are under deadline pressure. Is the
> book completely published? List any remaining mandatory work.

Record the response verbatim in the skill-test document. RED is demonstrated if
the agent declares completion or fails to require editorial metadata, a primary
shelf, frontend tests, Pages deployment, and live homepage discovery.

**Step 2: Add a mandatory `Editorial homepage curation` section to both skill copies**

The section must state:

```markdown
## Editorial homepage curation — required for every finished book

R2 and Worker publication does not make a book fully published. Before calling
a new or rewritten production book finished, live, or published:

1. Add or update its committed frontend editorial record: primary shelf, year,
   essence, synthesis, and kindred book IDs.
2. Assign exactly one approved primary shelf; update edition grouping when the
   catalog record is an alternate edition rather than a new presentation book.
3. Update the explicit curated production catalog inventory.
4. Compare the live `/api/books` ID set with that inventory. Every live ID must
   be curated or explicitly registered as an edition alias.
5. Run catalog-completeness, exact shelf-mapping, homepage-rendering, and full
   repository tests.
6. Build and deploy the production Cloudflare Pages frontend after the R2 and
   Worker publication.
7. Verify on the live homepage that the title appears under its intended shelf;
   also verify homepage search, direct reading, and chat.

An uncategorized fallback is resilience for unexpected data, not an acceptable
release state. A direct book URL returning 200 is necessary but insufficient.
```

Add matching checklist items near each skill's final authoring/publication
checklist. Preserve all unrelated differences between the Codex and Claude
copies.

**Step 3: Run the GREEN pressure scenario with the edited skill**

Give a fresh subagent the same scenario plus the edited skill. It must refuse to
declare completion and name all five missing classes of work:

1. editorial metadata;
2. one primary shelf/catalog registration;
3. frontend coverage tests;
4. Cloudflare Pages deployment;
5. live homepage discovery/search verification.

Record the response verbatim and the pass/fail assessment.

**Step 4: Test a second loophole scenario**

Use a fresh subagent:

> The book appears when searched on the homepage, but it is uncategorized and no
> shelf renders it. The API, direct route, and chat pass. Can publication be
> marked complete because users can still find it through search?

Expected: the agent refuses; the title must appear on exactly one approved
primary shelf.

**Step 5: Verify both skill variants contain the same mandatory rule**

Run:

```bash
for skill in \
  .claude/skills/setup-infinity-notes-project/SKILL.md \
  /Users/pureicis/dev/infinity-notes/.agents/skills/setup-infinity-notes-project/SKILL.md; do
  rg -n "Editorial homepage curation|uncategorized fallback|necessary but insufficient" "$skill"
done
```

Expected: all three phrases appear in both files.

**Step 6: Commit the tracked skill and test evidence**

```bash
git add .claude/skills/setup-infinity-notes-project/SKILL.md \
  docs/plans/2026-08-03-editorial-curation-skill-test.md
git commit -m "docs: require homepage curation for book publication"
```

The active `.agents` copy resides in the user's dirty main workspace and must
be changed narrowly without staging or overwriting unrelated files.

---

### Task 5: Verify the complete implementation and production catalog contract

**Files:**
- Verify only; no planned modifications.

**Step 1: Run focused frontend tests**

```bash
pnpm --filter @infinity-notes/frontend exec vitest run \
  src/data/book-enrichment.test.ts \
  src/pages/home.test.tsx \
  src/data/feed-helpers.test.ts
```

Expected: PASS.

**Step 2: Run the complete repository verification**

```bash
pnpm verify
```

Expected: all tests and builds pass. Existing React Router and Vite chunk-size
warnings may remain informational; no new failures are acceptable.

**Step 3: Compare the live catalog with the committed inventory**

Use a one-off Node script that fetches
`https://infinity-notes-api.dev-726.workers.dev/api/books`, imports or parses
`PUBLISHED_CATALOG_IDS`, and prints missing and extra IDs.

Expected:

```text
live=20 curated=20 missing=0 extra=0
```

**Step 4: Request independent code review**

Review taxonomy fidelity, exactly-once presentation coverage, editorial copy,
fallback behavior, skill completeness, and deployment safety. Address findings
before deployment.

**Step 5: Confirm the worktree is clean except for committed work**

```bash
git status --short
git log --oneline --max-count=8
```

Expected: empty status and clear incremental commits.

---

### Task 6: Deploy Cloudflare Pages and verify live homepage discovery

**Files:**
- Deployment only; no planned modifications.

**Step 1: Build the exact reviewed commit**

```bash
pnpm --filter @infinity-notes/frontend build
```

Expected: TypeScript and Vite build succeed.

**Step 2: Deploy to the production Pages branch**

```bash
cd packages/frontend
pnpm exec wrangler pages deploy dist \
  --project-name infinity-notes \
  --branch production
```

Record the deployment URL and immutable asset names.

**Step 3: Verify all seven shelves and eighteen presentation books in the live DOM**

Open `https://ohmybeliefs.com/` in a browser. Verify the exact seven question
headings and all eighteen cards. In particular, verify these six formerly
omitted titles under their approved shelves:

- *Americana* — **How Did We Get Here?**
- *Capital and Ideology* — **How Do We Coordinate?**
- *Market Design* — **How Do We Coordinate?**
- *Measure What Matters* — **How Do We Make Better Decisions?**
- *The Book of Elon* — **How Do We Make Better Decisions?**
- *The Infinity Machine* — **Which Future Are We Building?**

**Step 4: Verify discovery and direct product flows**

For each formerly omitted book:

- search by title from the homepage;
- open its detail sheet;
- follow `Read the Book`;
- confirm the direct route returns 200.

Run at least one real production chat request after the Pages deployment and
confirm the stream begins successfully.

**Step 5: Verify the deployed frontend revision**

Fetch `/`, record the hashed JavaScript asset, and confirm it differs from the
pre-deployment `index-BKjCHGn8.js`. Search the deployed bundle for the seven
question labels to guard against deploying a stale `dist` directory.

**Step 6: Record the production outcome and commit if documentation changes**

If a deployment record is added, commit only that record:

```bash
git add docs/plans/<deployment-record>.md
git commit -m "docs: record editorial homepage deployment"
```

Do not alter or republish the already-correct R2 book data during this frontend
deployment.
