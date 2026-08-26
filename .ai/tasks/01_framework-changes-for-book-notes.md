# Task: Framework Changes to Support Book-Derived Infinity Notes

## Context

The infinity-notes framework (living in `examples/demo-01/` as the reference
implementation) needs modifications to support book-derived sites with concept
and thread note types, subdirectory organization, a concept dictionary, and
thread breadcrumbs.

All code references below use `examples/demo-01/` as the base path.

---

## Change 1: Subdirectory Note Discovery

### File: `server/helpers/notes.ts` — `getNotes()`

**Current code (lines 8-15):**
```typescript
export const getNotes = async () => {
  const dir = await fs.readdir(notesPath)
  const noteNames = dir
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.replace('.md', ''))
  return Promise.all(noteNames.map((name) => readNote(name)))
}
```

**Problem:** `fs.readdir(notesPath)` only reads the top-level directory. Notes
in `concepts/` and `threads/` subdirectories are invisible.

**Fix:** Recursively walk subdirectories and build relative paths.

```typescript
export const getNotes = async () => {
  const noteNames = await discoverNotes(notesPath)
  return Promise.all(noteNames.map((name) => readNote(name)))
}

const discoverNotes = async (dir: string, prefix = ''): Promise<string[]> => {
  const entries = await fs.readdir(dir, {withFileTypes: true})
  const results: string[] = []

  for (const entry of entries) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      results.push(...await discoverNotes(path.join(dir, entry.name), relativePath))
    } else if (entry.name.endsWith('.md')) {
      results.push(relativePath.replace('.md', ''))
    }
  }

  return results
}
```

**Result:** `discoverNotes` returns paths like `['Welcome', 'About', 'concepts/Zeugma', 'threads/Root Argument']`.

---

## Change 2: Subdirectory-Aware Note Reading

### File: `server/helpers/notes.ts` — `readNote()`

**Current code (lines 18-35):**
```typescript
const readNote = async (name: string): Promise<Note> => {
  const escapedName = path.basename(name)
  const file = await fs.readFile(path.join(notesPath, escapedName + '.md'), 'utf8')
  // ...
}
```

**Problem:** `path.basename(name)` strips subdirectory — `concepts/Zeugma`
becomes `Zeugma`, so it looks for `notes/Zeugma.md` instead of
`notes/concepts/Zeugma.md`.

**Fix:** Use the full relative path, only sanitize the individual segments.

```typescript
const readNote = async (name: string): Promise<Note> => {
  const file = await fs.readFile(path.join(notesPath, name + '.md'), 'utf8')
  // ... rest unchanged, but note.path stores the full relative path
}
```

**Note:** We remove `path.basename()` since note names now include subdirectory
prefixes. The `name` parameter comes from `discoverNotes` which builds safe
relative paths from actual directory entries, so path traversal isn't a concern.

---

## Change 3: Frontmatter Extensions

### File: `app/interfaces/note.ts`

**Current code:**
```typescript
export interface NotePreview {
  path: string
  title: string
  snippet: string
}
export interface Note {
  path: string
  title: string
  snippet: string
  markdown: string
  linkedFromNotes: NotePreview[]
}
```

**Fix:** Add optional fields to both interfaces.

```typescript
export interface NotePreview {
  path: string
  title: string
  snippet: string
  type?: 'concept' | 'thread'
}
export interface Note {
  path: string
  title: string
  snippet: string
  markdown: string
  linkedFromNotes: NotePreview[]
  type?: 'concept' | 'thread'
  parent?: string
  sourceChapter?: number[]
}
```

### File: `server/helpers/notes.ts` — `readNote()` frontmatter parsing

**Current code (lines 23-34):**
```typescript
const {attributes, body} = parseFrontMatter<{
  title: string | undefined
  snippet: string | undefined
}>(file.toString())

return {
  path: name,
  title: attributes?.title || name,
  snippet: attributes?.snippet || markdownToSnippet(body),
  markdown: body,
  linkedFromNotes: [],
}
```

**Fix:** Parse and assign new fields.

```typescript
const {attributes, body} = parseFrontMatter<{
  title: string | undefined
  snippet: string | undefined
  type: 'concept' | 'thread' | undefined
  parent: string | undefined
  source_chapter: number[] | undefined
}>(file.toString())

return {
  path: name,
  title: attributes?.title || name,
  snippet: attributes?.snippet || markdownToSnippet(body),
  markdown: body,
  linkedFromNotes: [],
  type: attributes?.type,
  parent: attributes?.parent,
  sourceChapter: attributes?.source_chapter,
}
```

### File: `server/helpers/notes.ts` — `noteToNotePreview()`

**Current code:**
```typescript
const noteToNotePreview = (note: Note): NotePreview => {
  return {
    path: note.path,
    title: note.title,
    snippet: markdownToSnippet(note.markdown),
  }
}
```

**Fix:** Include type.

```typescript
const noteToNotePreview = (note: Note): NotePreview => {
  return {
    path: note.path,
    title: note.title,
    snippet: markdownToSnippet(note.markdown),
    type: note.type,
  }
}
```

---

## Change 4: Flat Link Resolution

### File: `server/helpers/notes.ts` — new helper function

**Problem:** `[[Zeugma]]` must resolve to the note at `concepts/Zeugma` without
the author writing the full path. Currently, backlink detection uses exact string
matching: `n.markdown.includes(\`[[${name}]]\`)`.

**Fix:** Add a resolution helper and update `getHydratedNote()`.

```typescript
// Resolves a link name to the full note path.
// Tries exact match first, then basename match.
const resolveNotePath = (linkName: string, allNotes: Note[]): string | null => {
  // Exact match (e.g., 'concepts/Zeugma' or flat 'Welcome')
  const exact = allNotes.find((n) => n.path === linkName)
  if (exact) return exact.path

  // Basename match (e.g., 'Zeugma' matches 'concepts/Zeugma')
  const basename = path.basename(linkName)
  const matches = allNotes.filter(
    (n) => path.basename(n.path) === basename
  )

  if (matches.length === 1) return matches[0].path
  if (matches.length > 1) {
    console.warn(`Ambiguous link "${linkName}" matches: ${matches.map(n => n.path).join(', ')}`)
    return matches[0].path // First match as fallback
  }

  return null
}
```

### File: `server/helpers/notes.ts` — `getHydratedNote()`

**Current code:**
```typescript
export const getHydratedNote = async (name: string): Promise<Note | null> => {
  const allNotes = await getNotes()
  const note = allNotes.find((n) => n.path === name)

  if (!note) return null

  const linkedFromNotes = allNotes
    .filter((n) => n != note && n.path != NOTE_INDEX_NAME)
    .filter((n) => n.markdown.includes(`[[${name}]]`))
    .map(noteToNotePreview)

  return {
    ...note,
    linkedFromNotes,
  }
}
```

**Problem 1:** `allNotes.find((n) => n.path === name)` won't find `concepts/Zeugma`
if the URL passes just `Zeugma`.

**Problem 2:** `n.markdown.includes(\`[[${name}]]\`)` checks for the full path
in backlink syntax. But authors write `[[Zeugma]]`, not `[[concepts/Zeugma]]`.
So a note at `concepts/Zeugma` would never find its backlinks.

**Fix:**

```typescript
export const getHydratedNote = async (name: string): Promise<Note | null> => {
  const allNotes = await getNotes()

  // Resolve the requested name to a full path
  const resolvedPath = resolveNotePath(name, allNotes)
  if (!resolvedPath) return null

  const note = allNotes.find((n) => n.path === resolvedPath)
  if (!note) return null

  // The note's basename is what authors write in [[links]]
  const noteName = path.basename(note.path)

  const linkedFromNotes = allNotes
    .filter((n) => n !== note && n.path !== NOTE_INDEX_NAME)
    .filter((n) => {
      // Check if the note's markdown contains a backlink that resolves to our note.
      // Authors may write [[Zeugma]] or [[concepts/Zeugma]] — check both.
      return n.markdown.includes(`[[${noteName}]]`) ||
        (noteName !== note.path && n.markdown.includes(`[[${note.path}]]`))
    })
    .map(noteToNotePreview)

  return {
    ...note,
    linkedFromNotes,
  }
}
```

### File: `server/helpers/notes.ts` — `getNote()`

**Current code:**
```typescript
export const getNote = async (name: string): Promise<Note | null> => {
  try {
    return await readNote(name)
  } catch (error) {
    console.error(error)
    return null
  }
}
```

**Problem:** This bypasses resolution — it tries to read the file directly.
Used by the index page for the Welcome note.

**Fix:** Add resolution. Load all notes (cached), resolve, then return.

```typescript
export const getNote = async (name: string): Promise<Note | null> => {
  try {
    const allNotes = await getNotes()
    const resolvedPath = resolveNotePath(name, allNotes)
    if (!resolvedPath) return null
    return await readNote(resolvedPath)
  } catch (error) {
    console.error(error)
    return null
  }
}
```

### File: `server/helpers/notes-cache.ts` — `getNote()`

**Current code:**
```typescript
export const getNote = async (path: string) => {
  const notes = await getNotes()
  return notes.find((note) => note.path === path)
}
```

**Fix:** Use basename resolution as a fallback.

```typescript
export const getNote = async (notePath: string) => {
  const allNotes = await getNotes()
  // Exact match first
  const exact = allNotes.find((note) => note.path === notePath)
  if (exact) return exact
  // Basename match
  const base = path.basename(notePath)
  return allNotes.find((note) => path.basename(note.path) === base)
}
```

### File: `app/client/notes.ts`

**Current code:**
```typescript
export const getNote = async (path: string): Promise<Note | null> => {
  const request = await fetch(`/api/note?path=${path}`)
  // ...
}
```

**Fix:** URL-encode the path (slashes in `concepts/Zeugma`).

```typescript
export const getNote = async (notePath: string): Promise<Note | null> => {
  const request = await fetch(`/api/note?path=${encodeURIComponent(notePath)}`)
  // ...
}
```

### File: `app/components/note-backlink.tsx`

**Current code:**
```typescript
<a
  className="text-blue-500"
  href={path}
  onClick={onClick}
  // ...
>
  {path}
</a>
```

**Problem:** The `href` and displayed text are the raw path from `[[link]]`
syntax. When authors write `[[Zeugma]]`, this is fine — it shows "Zeugma" and
links to `/Zeugma`. But if the note lives at `concepts/Zeugma`, the link
should navigate to `/concepts/Zeugma`.

**Resolution approach:** The server resolves links at render time. The backlink
component shows the link text as-is (which is the user-friendly name). The
`onClick` handler calls `onClickBacklink` which fetches the note through the
API — the API does the resolution. The `href` is for SEO/fallback and should
also work, but since the `onClick` prevents default navigation and uses
client-side fetching instead, the exact `href` matters less.

**Fix:** No change needed to the component itself. The `onClick` handler goes
through `onClickBacklink` → client `getNote()` → API → `getHydratedNote()`
which now does resolution. The `href={path}` will show the short name, which
is fine since `onClick` prevents default.

---

## Change 5: Pass Concept List to Pages

### File: `pages/[...paths].tsx`

**Current code:**
```typescript
export const getServerSideProps: GetServerSideProps = async (context) => {
  const path = castArray(context.query.paths || []).join('/')
  const stackedPaths = castArray(context.query.stacked || [])
  const notes = await Promise.all([path, ...stackedPaths].map(getNote))
  const initialNotes = notes.filter((note) => note)
  return {
    props: {initialNotes},
  }
}
```

**Fix:** Also fetch and pass all concept notes for the dictionary.

```typescript
import {getNotes} from 'server/helpers/notes'

export const getServerSideProps: GetServerSideProps = async (context) => {
  const path = castArray(context.query.paths || []).join('/')
  const stackedPaths = castArray(context.query.stacked || [])
  const [notes, allNotes] = await Promise.all([
    Promise.all([path, ...stackedPaths].map(getNote)),
    getNotes(),
  ])
  const initialNotes = notes.filter((note) => note)
  const concepts = allNotes
    .filter((n) => n.type === 'concept')
    .map(noteToNotePreview)
    .sort((a, b) => a.title.localeCompare(b.title))

  return {
    props: {initialNotes, concepts},
  }
}
```

Need to import `noteToNotePreview` or recreate it. Since it's in
`server/helpers/notes.ts`, export it from there.

### File: `pages/index.tsx`

Same change — pass concepts alongside the welcome note.

```typescript
import {getNote, getNotes} from 'server/helpers/notes'

export const getStaticProps: GetStaticProps = async (context) => {
  const [welcomeNote, allNotes] = await Promise.all([
    getNote(NOTE_INDEX_NAME),
    getNotes(),
  ])
  const concepts = allNotes
    .filter((n) => n.type === 'concept')
    .map(noteToNotePreview)
    .sort((a, b) => a.title.localeCompare(b.title))

  return {
    props: {notes: [welcomeNote], concepts},
  }
}
```

### Prop threading

The `concepts` prop needs to flow through:
`[...paths].tsx` / `index.tsx` → `<Notes>` → `<NotesBrowser>` → `<NotesBrowserItem>` → `<ConceptDictionary>`

And similarly:
`[...paths].tsx` / `index.tsx` → `<Notes>` → `<NotesFallback>` → `<ConceptDictionary>`

---

## Change 6: Concept Dictionary Component

### New file: `app/components/concept-dictionary.tsx`

**Behavior:**
- Collapsed by default, header: "Concept Dictionary (N concepts)"
- A-Z letter bar — horizontal row of clickable letters
- Clicking a letter expands that letter's section (accordion, one at a time)
- Each entry: concept name + snippet
- Clicking an entry triggers `onClickBacklink`
- Letters with no concepts are grayed out / non-clickable

**Props:**
```typescript
interface Props {
  concepts: NotePreview[]
  onClickBacklink?: (event: React.MouseEvent, path: string) => void
}
```

**Rough structure:**
```tsx
const ConceptDictionary: React.FC<Props> = ({concepts, onClickBacklink}) => {
  const [expanded, setExpanded] = useState(false)
  const [activeLetter, setActiveLetter] = useState<string | null>(null)

  const grouped = groupByFirstLetter(concepts) // Record<string, NotePreview[]>
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

  if (!concepts.length) return null

  return (
    <div className="bg-gray-50 rounded-md px-6 py-5">
      <button onClick={() => setExpanded(!expanded)}>
        Concept Dictionary ({concepts.length} concepts)
      </button>

      {expanded && (
        <>
          {/* A-Z bar */}
          <div className="flex flex-wrap gap-1 mt-3">
            {alphabet.map((letter) => (
              <button
                key={letter}
                disabled={!grouped[letter]}
                onClick={() => setActiveLetter(
                  activeLetter === letter ? null : letter
                )}
                className={/* active/inactive/disabled styling */}
              >
                {letter}
              </button>
            ))}
          </div>

          {/* Active letter's concepts */}
          {activeLetter && grouped[activeLetter] && (
            <div className="grid md:grid-cols-2 grid-cols-1 gap-3 mt-3">
              {grouped[activeLetter].map((concept) => (
                <div
                  key={concept.path}
                  onClick={(e) => onClickBacklink?.(e, concept.path)}
                  className="cursor-pointer"
                >
                  <h4>{concept.title}</h4>
                  <p className="text-sm text-gray-500 truncate">
                    {concept.snippet}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
```

### Integration: `app/components/notes-browser-item.tsx`

Add after `<NoteLinks>`:

```tsx
<div className="flex-1 flex-col px-8 py-8 space-y-8">
  <NoteMarkdown markdown={note.markdown} onClickBacklink={onClickBacklink} />
  <NoteLinks note={note} onClickBacklink={onClickBacklink} />
  <ConceptDictionary concepts={concepts} onClickBacklink={onClickBacklink} />
</div>
```

### Integration: `app/components/notes-fallback.tsx`

Same — add `<ConceptDictionary>` after `<NoteLinks>`.

---

## Change 7: Thread Breadcrumb Component

### New file: `app/components/thread-breadcrumb.tsx`

**Behavior:**
- Only renders when `note.type === 'thread'` and `note.parent` exists
- Walks up the `parent` chain by fetching each parent note
- Renders: `Root > Parent > Current` with clickable ancestors
- Fetches parents client-side using the notes cache

**Props:**
```typescript
interface Props {
  note: Note
  allNotes: Note[]  // Or use client-side fetch
  onClickBacklink?: (event: React.MouseEvent, path: string) => void
}
```

**Approach consideration:** The parent chain needs to be resolved. Two options:

**Option A — Server-side:** Compute the full breadcrumb chain in
`getServerSideProps` and pass it as a prop. Simple, no client-side fetching.
Requires a new server helper `getBreadcrumbChain(note, allNotes)`.

**Option B — Client-side:** The component fetches parents on mount using the
existing client-side note cache. More dynamic but adds loading states.

**Recommendation:** Option A. The server already has all notes loaded. Add a
helper:

```typescript
// server/helpers/notes.ts
export const getBreadcrumbChain = (note: Note, allNotes: Note[]): NotePreview[] => {
  const chain: NotePreview[] = []
  let current = note

  while (current.parent) {
    const parentPath = resolveNotePath(current.parent, allNotes)
    if (!parentPath) break
    const parent = allNotes.find((n) => n.path === parentPath)
    if (!parent) break
    chain.unshift(noteToNotePreview(parent))
    current = parent
  }

  return chain
}
```

Pass the breadcrumb data alongside each note in `getServerSideProps`. This
means the page props become richer — each note needs its breadcrumb chain.
Simplest approach: extend the Note interface with an optional `breadcrumb` field
populated server-side.

### Integration: `app/components/notes-browser-item.tsx`

Add above `<NoteMarkdown>`:

```tsx
<div className="flex-1 flex-col px-8 py-8 space-y-8">
  {note.type === 'thread' && note.breadcrumb?.length > 0 && (
    <ThreadBreadcrumb breadcrumb={note.breadcrumb} onClickBacklink={onClickBacklink} />
  )}
  <NoteMarkdown markdown={note.markdown} onClickBacklink={onClickBacklink} />
  <NoteLinks note={note} onClickBacklink={onClickBacklink} />
  <ConceptDictionary concepts={concepts} onClickBacklink={onClickBacklink} />
</div>
```

---

## Change 8: Note Type Badge

### File: `app/components/notes-browser-item.tsx`

Add a small badge near the note title in the collapsed vertical text and in the
expanded header area.

**In the collapsed state** (the vertical title):
```tsx
<div className="... writing-vertical">
  {note.type && (
    <span className="text-xs text-gray-400 mr-1">
      {note.type}
    </span>
  )}
  {note.title}
</div>
```

**In the expanded state**, add a badge above or next to the h1 that
`<NoteMarkdown>` renders. Since the h1 comes from the markdown content itself,
the cleanest approach is to add a small badge line *above* the `<NoteMarkdown>`
component:

```tsx
{note.type && (
  <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">
    {note.type}
  </span>
)}
<NoteMarkdown ... />
```

---

## Change 9: Template Updates

### Directory: `packages/create-infinity-notes/template/`

**Add subdirectories:**
- `template/notes/concepts/.gitkeep`
- `template/notes/threads/.gitkeep`

Using `.gitkeep` files so the empty directories are tracked in git. The
scaffolding tool copies directories recursively, so these will be created in
new projects.

**Optionally** add example notes demonstrating the format, but this may
overcomplicate the starter template. Lean toward keeping the template minimal
and documenting the format in the recipe manual instead.

---

## Implementation Order

These changes have dependencies. Recommended sequence:

1. **Interfaces first** (Change 3) — everything depends on the types
2. **Note discovery + reading** (Changes 1-2) — foundation for everything else
3. **Flat link resolution** (Change 4) — needed before any notes in subdirs work
4. **Pass concept list to pages** (Change 5) — needed by the dictionary
5. **Concept dictionary component** (Change 6) — depends on 3, 4, 5
6. **Thread breadcrumb** (Change 7) — depends on 3, 4
7. **Note type badge** (Change 8) — depends on 3, small change
8. **Template updates** (Change 9) — independent, can be done anytime

Changes 5-8 can largely be parallelized after 1-4 are done.

---

## Testing Strategy

### Unit tests for note discovery
- Notes in flat directory still discovered
- Notes in `concepts/` subdirectory discovered with correct paths
- Notes in `threads/` subdirectory discovered with correct paths
- Nested deeper than one level (if we want to support it)
- Non-markdown files in subdirectories are ignored

### Unit tests for flat link resolution
- `resolveNotePath('Welcome', allNotes)` → `'Welcome'` (flat, exact match)
- `resolveNotePath('Zeugma', allNotes)` → `'concepts/Zeugma'` (basename match)
- `resolveNotePath('concepts/Zeugma', allNotes)` → `'concepts/Zeugma'` (exact match)
- `resolveNotePath('Nonexistent', allNotes)` → `null`
- Ambiguous match logs warning, returns first match

### Unit tests for backlink detection
- Note A at `concepts/Zeugma` with content `...text...`
- Note B at `threads/Words` with content `...[[Zeugma]]...`
- `getHydratedNote('concepts/Zeugma')` → `linkedFromNotes` includes Note B

### Unit tests for frontmatter parsing
- Note with `type: concept` parsed correctly
- Note with `type: thread` and `parent: Root` parsed correctly
- Note with no type/parent fields still works (backwards compat)
- Note with `source_chapter: [1, 3]` parsed as array

### Integration tests for breadcrumb chain
- Thread with parent → chain has one entry
- Thread with grandparent → chain has two entries in correct order
- Thread with no parent → empty chain
- Thread with broken parent reference → chain stops at break

### Component tests for concept dictionary
- Renders nothing when concepts list is empty
- Shows correct count in header
- A-Z bar renders all letters
- Letters with no concepts are disabled
- Clicking letter expands that section
- Clicking same letter collapses it
- Each concept entry shows title and snippet
- Clicking entry calls onClickBacklink

### E2E verification
- Navigate to a concept note via URL
- Navigate to a thread note via URL
- Click a `[[concept]]` link from a thread note — stacks correctly
- Hover preview works for notes in subdirectories
- Breadcrumb appears on thread notes
- Breadcrumb links stack parent notes
- Concept dictionary appears on all pages
- Mobile fallback works with subdirectory notes
