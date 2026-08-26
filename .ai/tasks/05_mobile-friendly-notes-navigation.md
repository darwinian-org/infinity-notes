# Mobile-Friendly Notes Navigation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the Vite frontend genuinely usable on phones by preserving note-stack navigation, supporting viewport changes, and removing mobile interaction traps.

**Architecture:** Keep the desktop horizontal `NotesBrowser` for medium and larger screens. Replace the current one-note mobile fallback with a mobile-first vertical note stack that renders all loaded notes, appends linked notes into the URL stack, and gives mobile users back-button-friendly navigation. Extract shared stack URL and responsive viewport logic so desktop and mobile modes use the same routing contract.

**Tech Stack:** React 18, React Router 6, TypeScript, Vite, Vitest, Testing Library, Tailwind CSS, Cloudflare Pages frontend.

---

## Investigation Summary

This task started from the deployed frontend being “not mobile-friendly.” The failure is not a simple horizontal overflow issue. I reproduced the deployed route:

```text
https://infinity-notes-96c.pages.dev/books/surfaces-and-essences/Welcome?stacked=About
```

with Chrome DevTools Protocol at mobile widths `320`, `390`, and `430`.

Observed evidence:

1. At `390x844`, the app enters `fallback` mode.
2. At `390x844`, the URL includes `?stacked=About`, but rendered headings are only:

   ```text
   surfaces-and-essences
   Surfaces and Essences
   ```

   The stacked `About These Notes` page is not rendered.

3. At `1400x900`, the same URL enters `browser` mode and renders:

   ```text
   surfaces-and-essences
   Surfaces and Essences
   About These Notes
   ```

4. On mobile, clicking `Analogy as the Core of Cognition` navigates to:

   ```text
   /books/surfaces-and-essences/Analogy%20as%20the%20Core%20of%20Cognition
   ```

   It replaces the current note context instead of stacking:

   ```text
   /books/surfaces-and-essences/Welcome?stacked=threads%2FAnalogy...
   ```

5. Across the tested mobile widths, `documentElement.scrollWidth` matched `clientWidth`. There was no global horizontal overflow, so the primary defect is navigation behavior and responsive mode architecture, not a single wide element.

6. Resizing after load is broken:

   - Desktop load, then resize to mobile: mode stays `browser`.
   - Mobile load, then resize to desktop: mode stays `fallback`.

7. Concept dictionary letter buttons are `32px x 32px`, below the common `44px` mobile touch target guideline.

## Root Causes

### Root Cause 1: Mobile fallback discards stacked notes

File: `packages/frontend/src/components/notes-fallback.tsx`

The component receives all loaded notes but immediately narrows them to one:

```typescript
const [note] = initialNotes
```

This means `NotePage` correctly parses `?stacked=About`, and `BookNotesPage` correctly fetches the stacked note, but mobile rendering discards it.

### Root Cause 2: Mobile backlink clicks use single-note navigation

File: `packages/frontend/src/components/notes-fallback.tsx`

The fallback click handler does this:

```typescript
navigate(noteUrl(bookId, path))
```

That route replaces the current context. Desktop uses `getCachedNote`, appends the note to the current stack, and serializes the stack into `?stacked=...`.

### Root Cause 3: Responsive mode is chosen once

File: `packages/frontend/src/components/notes.tsx`

The current mode is set only in a mount-time effect:

```typescript
useEffect(() => {
  setMode(screenIs('md') ? 'browser' : 'fallback')
}, [])
```

This misses resize, rotation, split-screen, browser devtools, and dynamic viewport changes.

### Root Cause 4: Some mobile touch targets are too small

File: `packages/frontend/src/components/concept-dictionary.tsx`

Alphabet buttons use:

```text
h-8 w-8
```

which is `32px x 32px`.

## Strategy Options Considered

### Option A: Improve the mobile fallback into a vertical stack

Render all loaded notes vertically on mobile, preserve the same stack URL contract as desktop, append linked notes below the tapped note, scroll to the newly appended note, and make mobile controls easier to tap.

**Pros:**
- Minimal architectural change.
- Keeps the desktop horizontal browser intact.
- Directly fixes the confirmed root causes.
- Fits mobile reading behavior better than horizontal sticky columns.
- Can be tested with component tests plus browser smoke checks.

**Cons:**
- Desktop and mobile still use different layouts.
- Some stack interactions need to be duplicated or extracted from `NotesBrowser`.

### Option B: Use the desktop horizontal browser everywhere

Make `NotesBrowserItemWidth` responsive, allow horizontal swipe scrolling on phones, and remove `NotesFallback`.

**Pros:**
- One interaction model.
- Fewer components.

**Cons:**
- The current desktop browser depends on fixed `625px` panels, sticky offsets, collapsed rails, and hover-oriented preview behavior.
- Horizontal multi-column reading is awkward on small screens.
- Higher risk of layout regressions.

### Option C: Build a full mobile route stack with separate stack state

Create a separate mobile navigation system with a stack drawer, bottom tabs, and a route model optimized for mobile.

**Pros:**
- Best long-term UX ceiling.
- Could support richer mobile affordances.

**Cons:**
- Too much scope for this bug fix.
- Requires product decisions beyond the observed root causes.

## Chosen Strategy

Use **Option A**.

The concrete target is a vertical mobile stack:

1. `/books/:bookId/Welcome?stacked=About` renders both `Welcome` and `About` on mobile.
2. Tapping a wiki backlink on mobile appends the resolved note under the tapped note.
3. The URL remains canonical, using the same first-note plus `stacked` query contract as desktop.
4. The browser Back button can step back through mobile stack additions.
5. Desktop behavior remains the horizontal stack browser.
6. Mode changes when viewport width crosses the `md` breakpoint.
7. Touch targets in mobile-specific controls are at least `44px`.

## Success Criteria

This task is complete only when all of these pass:

1. A mobile component test proves stacked notes render on mobile.
2. A mobile component test proves clicking a backlink appends a note instead of replacing the whole route.
3. A responsive-mode test proves mode changes when `window.innerWidth` crosses `768px`.
4. Existing desktop stack behavior remains covered and passing.
5. `ConceptDictionary` mobile letter controls are at least `44px` square in browser smoke verification.
6. At `320`, `390`, and `430` CSS pixel widths, key book/note routes have no document-level horizontal overflow.
7. Live or local browser smoke verifies `Welcome?stacked=About` renders both notes on mobile.
8. Live or local browser smoke verifies tapping `Analogy as the Core of Cognition` on mobile appends a stacked thread and updates the URL.
9. Frontend tests pass.
10. Frontend production build passes.

## Task 1: Add Component Test Infrastructure

**Files:**
- Modify: `packages/frontend/package.json`
- Modify: `packages/frontend/vite.config.ts`
- Create: `packages/frontend/src/test/setup.ts`

**Step 1: Add failing infrastructure expectation**

Before adding dependencies, run:

```bash
pnpm --filter @infinity-notes/frontend test -- --environment jsdom
```

Expected:

- Fails because `jsdom` is not installed, or because no setup exists for DOM component tests.

**Step 2: Add test dependencies**

Add these frontend dev dependencies:

```json
{
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.1.0",
    "@testing-library/user-event": "^14.5.2",
    "jsdom": "^25.0.1"
  }
}
```

Use the current package manager:

```bash
pnpm --filter @infinity-notes/frontend add -D @testing-library/jest-dom @testing-library/react @testing-library/user-event jsdom
```

**Step 3: Configure Vitest for component tests**

Update `packages/frontend/vite.config.ts`. Import `defineConfig` from
`vitest/config` so the `test` key is typed correctly:

```typescript
import {defineConfig} from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})
```

**Step 4: Add test setup**

Create `packages/frontend/src/test/setup.ts`:

```typescript
import '@testing-library/jest-dom/vitest'

const listeners = new Set<(event: MediaQueryListEvent) => void>()

const queryMatches = (query: string): boolean => {
  const minWidth = /min-width:\s*(\d+)px/.exec(query)?.[1]
  if (minWidth) return window.innerWidth >= Number(minWidth)
  return false
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): MediaQueryList => ({
    matches: queryMatches(query),
    media: query,
    onchange: null,
    addEventListener: (_event: 'change', listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_event: 'change', listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener)
    },
    addListener: (listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeListener: (listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  }),
})

window.addEventListener('resize', () => {
  for (const listener of listeners) {
    listener({matches: window.innerWidth >= 768} as MediaQueryListEvent)
  }
})
```

**Step 5: Verify existing tests still pass**

Run:

```bash
pnpm --filter @infinity-notes/frontend test
```

Expected:

- Existing API tests still pass.

## Task 2: Extract Shared Note Stack URL Helpers

**Files:**
- Create: `packages/frontend/src/helpers/note-url.ts`
- Create: `packages/frontend/src/helpers/note-url.test.ts`
- Modify: `packages/frontend/src/components/notes-browser.tsx`
- Modify: `packages/frontend/src/components/notes-fallback.tsx`

**Step 1: Write failing tests**

Create `packages/frontend/src/helpers/note-url.test.ts`:

```typescript
import {describe, expect, it} from 'vitest'
import {noteStackUrl, singleNoteUrl} from './note-url'

describe('note URL helpers', () => {
  it('should encode nested note paths into route segments', () => {
    expect(singleNoteUrl('surfaces-and-essences', 'concepts/Zeugma')).toBe(
      '/books/surfaces-and-essences/concepts/Zeugma',
    )
  })

  it('should encode note stacks using stacked search params', () => {
    expect(
      noteStackUrl('surfaces-and-essences', [
        'Welcome',
        'threads/Analogy as the Core of Cognition',
        'concepts/Zeugma',
      ]),
    ).toBe(
      '/books/surfaces-and-essences/Welcome?stacked=threads%2FAnalogy+as+the+Core+of+Cognition&stacked=concepts%2FZeugma',
    )
  })
})
```

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/helpers/note-url.test.ts
```

Expected:

- Fails because `note-url.ts` does not exist.

**Step 2: Implement helper**

Create `packages/frontend/src/helpers/note-url.ts`:

```typescript
const encodePathSegments = (path: string): string => {
  return path.split('/').map(encodeURIComponent).join('/')
}

export const singleNoteUrl = (bookId: string, notePath: string): string => {
  return `/books/${bookId}/${encodePathSegments(notePath)}`
}

export const noteStackUrl = (bookId: string, notePaths: string[]): string => {
  const [firstPath, ...stackedPaths] = notePaths
  const url = new URL(singleNoteUrl(bookId, firstPath), window.location.origin)

  for (const stackedPath of stackedPaths) {
    url.searchParams.append('stacked', stackedPath)
  }

  return url.pathname + url.search
}
```

**Step 3: Replace duplicate local helpers**

In `packages/frontend/src/components/notes-browser.tsx`, delete the local `noteUrl` helper and import:

```typescript
import {noteStackUrl} from '../helpers/note-url'
```

Then replace:

```typescript
navigate(noteUrl(bookId, newNotes.map((note) => note.path)), {replace: true})
```

with:

```typescript
navigate(noteStackUrl(bookId, newNotes.map((note) => note.path)), {replace: true})
```

In `packages/frontend/src/components/notes-fallback.tsx`, delete the local `noteUrl` helper and import:

```typescript
import {singleNoteUrl} from '../helpers/note-url'
```

Temporarily keep the current single-note navigation until Task 4 replaces the component behavior.

**Step 4: Verify**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/helpers/note-url.test.ts
pnpm --filter @infinity-notes/frontend test
```

Expected:

- New helper tests pass.
- Existing frontend tests pass.

## Task 3: Replace One-Shot Screen Detection With Responsive Hook

**Files:**
- Create: `packages/frontend/src/helpers/use-media-query.ts`
- Create: `packages/frontend/src/helpers/use-media-query.test.tsx`
- Modify: `packages/frontend/src/components/notes.tsx`
- Keep or delete after migration: `packages/frontend/src/helpers/screen-size.ts`

**Step 1: Write failing responsive tests**

Create `packages/frontend/src/helpers/use-media-query.test.tsx`:

```typescript
import {renderHook, act} from '@testing-library/react'
import {describe, expect, it} from 'vitest'
import {useMediaQuery} from './use-media-query'

const resizeTo = (width: number) => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
  window.dispatchEvent(new Event('resize'))
}

describe('useMediaQuery', () => {
  it('should update when viewport crosses the md breakpoint', () => {
    resizeTo(390)
    const {result} = renderHook(() => useMediaQuery('(min-width: 768px)'))

    expect(result.current).toBe(false)

    act(() => resizeTo(900))
    expect(result.current).toBe(true)

    act(() => resizeTo(390))
    expect(result.current).toBe(false)
  })
})
```

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/helpers/use-media-query.test.tsx
```

Expected:

- Fails because `use-media-query.ts` does not exist.

**Step 2: Implement hook**

Create `packages/frontend/src/helpers/use-media-query.ts`:

```typescript
import {useEffect, useState} from 'react'

const matchesQuery = (query: string): boolean => {
  if (typeof window === 'undefined') return false
  return window.matchMedia(query).matches
}

export const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => matchesQuery(query))

  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)

    update()
    media.addEventListener('change', update)

    return () => media.removeEventListener('change', update)
  }, [query])

  return matches
}
```

The test setup from Task 1 provides a `matchMedia` stub that derives
`(min-width: 768px)` from `window.innerWidth` and emits `change` events on
`resize`.

**Step 3: Update `Notes`**

Change `packages/frontend/src/components/notes.tsx` from state plus one-shot effect to:

```typescript
import {useMediaQuery} from '../helpers/use-media-query'

export const Notes: React.FC<Props> = ({bookId, initialNotes = [], concepts = []}) => {
  const isDesktop = useMediaQuery('(min-width: 768px)')

  return isDesktop ? (
    <NotesBrowser bookId={bookId} initialNotes={initialNotes} concepts={concepts} />
  ) : (
    <NotesFallback bookId={bookId} initialNotes={initialNotes} concepts={concepts} />
  )
}
```

**Step 4: Verify**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/helpers/use-media-query.test.tsx
pnpm --filter @infinity-notes/frontend test
```

Expected:

- Responsive hook test passes.
- Existing tests pass.

## Task 4: Turn Mobile Fallback Into a Vertical Stack

**Files:**
- Modify: `packages/frontend/src/components/notes-fallback.tsx`
- Create: `packages/frontend/src/components/notes-fallback.test.tsx`
- Modify if useful: `packages/frontend/src/components/notes.tsx`

**Step 1: Write failing test for rendering all stacked notes**

Create `packages/frontend/src/components/notes-fallback.test.tsx`:

```typescript
import {render, screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {describe, expect, it, vi} from 'vitest'
import {NotesFallback} from './notes-fallback'
import {Note} from '../interfaces/note'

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

describe('NotesFallback', () => {
  it('should render every note in the mobile stack', () => {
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

    expect(screen.getByRole('heading', {name: 'Surfaces and Essences'})).toBeInTheDocument()
    expect(screen.getByRole('heading', {name: 'About These Notes'})).toBeInTheDocument()
  })
})
```

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/notes-fallback.test.tsx
```

Expected:

- Fails because `NotesFallback` currently renders only the first note.

**Step 2: Implement vertical stack rendering**

Replace the single-note rendering shape with a stack:

```typescript
const [viewNotes, setViewNotes] = useState<Note[]>(initialNotes)

useEffect(() => {
  setViewNotes(initialNotes)
}, [initialNotes])

return (
  <div className="fallback flex-1 overflow-y-auto px-5 py-5 md:px-8 md:py-8">
    <div className="space-y-10">
      {viewNotes.map((note, index) => (
        <section
          key={`${index}-${note.path}`}
          data-note-path={note.path}
          className="scroll-mt-5 border-b border-gray-100 pb-10 last:border-b-0 last:pb-0"
        >
          <ThreadBreadcrumb note={note} onClickBacklink={(event, path) => onClickBacklink(event, path, index)} />
          {note.type && (
            <span className="mt-4 inline-block text-xs font-medium text-gray-400 uppercase">
              {note.type}
            </span>
          )}
          <NoteMarkdown
            bookId={bookId}
            markdown={note.markdown}
            onClickBacklink={(event, path) => onClickBacklink(event, path, index)}
          />
          <NoteLinks
            bookId={bookId}
            note={note}
            onClickBacklink={(event, path) => onClickBacklink(event, path, index)}
          />
        </section>
      ))}
      <ConceptDictionary concepts={concepts} onClickBacklink={(event, path) => onClickBacklink(event, path, viewNotes.length - 1)} />
    </div>
  </div>
)
```

The concept dictionary should appear once after the stack on mobile. Rendering it once avoids repeating 61 concept controls after every stacked note.

**Step 3: Verify first mobile stack test passes**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/notes-fallback.test.tsx
```

Expected:

- The first `NotesFallback` test passes.

## Task 5: Preserve Stack Navigation on Mobile Backlink Clicks

**Files:**
- Modify: `packages/frontend/src/components/notes-fallback.tsx`
- Modify: `packages/frontend/src/components/notes-fallback.test.tsx`

**Step 1: Add failing backlink append test**

Append this test to `packages/frontend/src/components/notes-fallback.test.tsx`.
Move the imports to the top of the file with the other imports:

```typescript
import userEvent from '@testing-library/user-event'
import {getCachedNote} from '../api/cache'
import {useLocation} from 'react-router-dom'

const mockedGetCachedNote = vi.mocked(getCachedNote)

const LocationProbe = () => {
  const location = useLocation()
  return <output aria-label="location">{location.pathname + location.search}</output>
}

it('should append a linked note to the mobile stack', async () => {
  const user = userEvent.setup()
  mockedGetCachedNote.mockResolvedValue(
    note('threads/Analogy as the Core of Cognition', 'Analogy as the Core of Cognition'),
  )

  render(
    <MemoryRouter>
      <LocationProbe />
      <NotesFallback
        bookId="surfaces-and-essences"
        initialNotes={[
          {
            ...note('Welcome', 'Surfaces and Essences'),
            markdown: '# Surfaces and Essences\n\n[[Analogy as the Core of Cognition]]',
          },
        ]}
        concepts={[]}
      />
    </MemoryRouter>,
  )

  await user.click(screen.getByRole('link', {name: 'Analogy as the Core of Cognition'}))

  expect(mockedGetCachedNote).toHaveBeenCalledWith(
    'surfaces-and-essences',
    'Analogy as the Core of Cognition',
  )
  expect(
    await screen.findByRole('heading', {name: 'Analogy as the Core of Cognition'}),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('location')).toHaveTextContent(
    '/books/surfaces-and-essences/Welcome?stacked=threads%2FAnalogy+as+the+Core+of+Cognition',
  )
})
```

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/notes-fallback.test.tsx
```

Expected:

- Fails because current mobile fallback navigates directly instead of fetching and appending.

**Step 2: Implement mobile append behavior**

In `packages/frontend/src/components/notes-fallback.tsx`, import:

```typescript
import {useEffect, useRef, useState} from 'react'
import {getCachedNote} from '../api/cache'
import {noteStackUrl} from '../helpers/note-url'
```

Implement:

```typescript
const navigate = useNavigate()
const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
const [viewNotes, setViewNotes] = useState<Note[]>(initialNotes)

useEffect(() => {
  setViewNotes(initialNotes)
}, [initialNotes])

const onClickBacklink = async (
  event: React.MouseEvent,
  path: string,
  index: number,
) => {
  event.preventDefault()

  const appendNote = await getCachedNote(bookId, path)
  if (!appendNote) return

  const existingIndex = viewNotes.findIndex((note) => note.path === appendNote.path)
  if (existingIndex >= 0) {
    sectionRefs.current[appendNote.path]?.scrollIntoView({
      block: 'start',
      behavior: 'smooth',
    })
    return
  }

  const newNotes = [...viewNotes.slice(0, index + 1), appendNote]
  setViewNotes(newNotes)
  navigate(noteStackUrl(bookId, newNotes.map((note) => note.path)))

  requestAnimationFrame(() => {
    sectionRefs.current[appendNote.path]?.scrollIntoView({
      block: 'start',
      behavior: 'smooth',
    })
  })
}
```

Use normal `navigate(...)` without `{replace: true}` on mobile so the browser Back button can step back through mobile reading actions.

**Step 3: Verify**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/notes-fallback.test.tsx
pnpm --filter @infinity-notes/frontend test
```

Expected:

- Mobile fallback tests pass.
- Existing tests pass.

## Task 6: Improve Mobile Touch Targets and Layout Shell

**Files:**
- Modify: `packages/frontend/src/components/concept-dictionary.tsx`
- Modify: `packages/frontend/src/components/layout.tsx`
- Modify: `packages/frontend/src/styles.css`

**Step 1: Increase concept dictionary touch targets**

Change alphabet buttons from:

```text
h-8 w-8 rounded-md text-sm font-medium
```

to:

```text
h-11 w-11 md:h-8 md:w-8 rounded-md text-sm font-medium
```

This gives phones `44px` controls while preserving denser desktop controls.

**Step 2: Make concept result buttons easier to tap**

Change concept result button class from:

```text
text-left bg-white rounded-md px-4 py-3 text-gray-600 hover:bg-blue-50
```

to:

```text
min-h-11 text-left bg-white rounded-md px-4 py-3 text-gray-600 hover:bg-blue-50
```

**Step 3: Make the app shell use dynamic viewport height**

Change `packages/frontend/src/components/layout.tsx` to:

```typescript
import React from 'react'

export const Layout: React.FC<React.PropsWithChildren> = ({children}) => {
  return <div className="app-shell overflow-hidden flex flex-col">{children}</div>
}
```

Add to `packages/frontend/src/styles.css`:

```css
.app-shell {
  position: fixed;
  inset: 0;
  height: 100%;
}

@supports (height: 100dvh) {
  .app-shell {
    height: 100dvh;
  }
}
```

This keeps the existing full-screen app model but handles modern mobile browser dynamic viewport behavior better than relying only on `absolute inset-0`.

**Step 4: Verify build**

Run:

```bash
pnpm --filter @infinity-notes/frontend build
```

Expected:

- TypeScript and Vite build pass.

## Task 7: Add Browser-Level Mobile Smoke Script

**Files:**
- Create: `packages/frontend/scripts/mobile-smoke.mjs`
- Modify: `packages/frontend/package.json`

**Step 1: Create smoke script**

Create `packages/frontend/scripts/mobile-smoke.mjs`. It should use the Chrome DevTools Protocol with the local Chrome binary and assert:

1. At `320`, `390`, and `430` widths, these routes have no horizontal overflow:

   ```text
   /
   /books/surfaces-and-essences
   /books/surfaces-and-essences/Welcome?stacked=About
   /books/surfaces-and-essences/threads/Analogy%20as%20the%20Core%20of%20Cognition
   /books/surfaces-and-essences/concepts/Analogy-Categorization%20Identity
   ```

2. On mobile, `Welcome?stacked=About` renders both:

   ```text
   Surfaces and Essences
   About These Notes
   ```

3. On mobile, clicking `Analogy as the Core of Cognition` appends the thread and updates the URL to include `stacked=threads%2FAnalogy...`.

4. On desktop width `1400`, the route still uses `.browser`.

5. Expanded concept dictionary letter buttons are at least `44px` square at mobile widths.

The script should accept a base URL:

```bash
node scripts/mobile-smoke.mjs http://localhost:4173
node scripts/mobile-smoke.mjs https://infinity-notes-96c.pages.dev
```

**Step 2: Add package script**

In `packages/frontend/package.json`, add:

```json
{
  "scripts": {
    "smoke:mobile": "node scripts/mobile-smoke.mjs"
  }
}
```

**Step 3: Run against local preview**

Run:

```bash
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec vite preview --host 127.0.0.1 --port 4173
```

In another process:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile -- http://127.0.0.1:4173
```

Expected:

- Smoke script exits 0.
- It prints each checked route and viewport width.

## Task 8: Full Verification

**Files:**
- No source changes expected unless verification finds an issue.

**Step 1: Run frontend tests**

Run:

```bash
pnpm --filter @infinity-notes/frontend test
```

Expected:

- All frontend tests pass, including component tests.

**Step 2: Run frontend production build**

Run:

```bash
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
```

Expected:

- Build exits 0.

**Step 3: Run mobile smoke locally**

Run local preview and smoke:

```bash
pnpm --filter @infinity-notes/frontend exec vite preview --host 127.0.0.1 --port 4173
pnpm --filter @infinity-notes/frontend smoke:mobile -- http://127.0.0.1:4173
```

Expected:

- Smoke exits 0.

**Step 4: Verify package impact**

Run the broader package checks:

```bash
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/worker test
pnpm --filter create-infinity-notes test
```

Expected:

- All pass.

## Task 9: Optional Deployment Verification

**Files:**
- No source changes expected.

Only deploy if explicitly requested.

**Step 1: Deploy frontend**

Run:

```bash
VITE_API_URL=https://infinity-notes-api.dev-726.workers.dev/api pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec wrangler pages deploy dist --project-name infinity-notes --branch production --commit-dirty=true
```

**Step 2: Run smoke against production**

Run:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile -- https://infinity-notes-96c.pages.dev
```

Expected:

- Production smoke exits 0.

## Rollback Plan

If component tests pass but browser smoke fails:

1. Keep the extracted URL helper and tests.
2. Revert only the mobile layout component changes.
3. Re-run the smoke script against the reverted state to confirm the failure returns to the known baseline.
4. Reassess whether Option B is necessary.

If the responsive hook causes mode flapping:

1. Keep the hook isolated.
2. Add a debounce only if a browser smoke run proves repeated mode toggling.
3. Do not add debounce preemptively.

## Notes

- Do not change Worker APIs for this task. The Worker already resolves short note names to full paths.
- Do not reintroduce the desktop horizontal browser on mobile.
- Do not repeat the concept dictionary after every mobile stacked note.
- Avoid visual card nesting. Mobile note sections should be separated by spacing and dividers, not nested framed cards.
- Task 04 migrates the repo to pnpm before this task runs, so all commands use pnpm.
