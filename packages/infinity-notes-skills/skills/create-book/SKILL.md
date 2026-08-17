---
name: create-book
description: Use when creating a new Infinity Notes book or adding a translation to an existing book — scaffolding the content directory with create-infinity-notes, configuring meta.json metadata, and setting up multilingual books.
---

# Creating an Infinity Notes Book

A book is a content directory with metadata, starter notes, and an upload
script. It is created against an already-deployed platform (see the
`scaffold-platform` skill). After scaffolding, write content with the
`author-notes` skill and publish it with `deploy-book`.

## Scaffold a book

```bash
npx create-infinity-notes book
```

**Interactive prompts:**

```text
? Book ID (url-friendly): surfaces-and-essences
? Book title: Surfaces and Essences
? Authors (comma-separated): Douglas Hofstadter, Emmanuel Sander
? Description: Analogy as the fuel and fire of thinking
? API URL for your platform: https://api.notes.example.com
```

**Output:**

```text
surfaces-and-essences/
  meta.json
  notes/
    Welcome.md
    About.md
    concepts/
      .gitkeep
    threads/
      .gitkeep
  upload.sh
  README.md
```

## Scaffold a book translation

```bash
npx create-infinity-notes book --lang ko
```

**Interactive prompts:**

```text
? Book ID (must match existing book): surfaces-and-essences
? Language code (e.g., ko, ja, fr): ko
? Book title in this language: 표면과 본질
? Description in this language: 사고의 연료이자 불꽃인 유추
? API URL for your platform: https://api.notes.example.com
```

**Output:**

```text
surfaces-and-essences-ko/
  notes/
    Welcome.md
    About.md
    concepts/
      .gitkeep
    threads/
      .gitkeep
  upload.sh                        # Pre-configured with LANG=ko
```

No `meta.json` is created — the language entry is added to the existing book's
`meta.json` via the API or manually.

## No subcommand

Running `npx create-infinity-notes` without a subcommand prompts for a choice:

```text
Welcome to create-infinity-notes!

? What would you like to create?
  > platform  — Deploy the full infinity-notes infrastructure
    book      — Create a new book for an existing platform
```

## Placeholder Tokens

| Token | Where it appears | Source |
|---|---|---|
| `__BOOK_ID__` | `meta.json` id, `upload.sh` BOOK_ID | Book ID prompt |
| `__BOOK_TITLE__` | `meta.json` title, `Welcome.md` title/content, `About.md` | Book title prompt |
| `__BOOK_AUTHORS__` | `meta.json` authors array, `Welcome.md`, `About.md` | Authors prompt |
| `__BOOK_DESCRIPTION__` | `meta.json` description | Description prompt |
| `__API_URL__` | `upload.sh` API_URL default | API URL prompt |

### Verify interpolation

```bash
grep -r "__BOOK_ID__\|__BOOK_TITLE__\|__BOOK_AUTHORS__\|__BOOK_DESCRIPTION__\|__API_URL__" \
  surfaces-and-essences/ && echo "FAIL: placeholders remain" || echo "PASS"
```

## meta.json

### Monolingual book

```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking"
}
```

### Multilingual book

```json
{
  "id": "surfaces-and-essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "defaultLanguage": "en",
  "languages": {
    "en": {
      "title": "Surfaces and Essences",
      "description": "Analogy as the fuel and fire of thinking"
    },
    "ko": {
      "title": "표면과 본질",
      "description": "사고의 연료이자 불꽃인 유추"
    }
  }
}
```

- `languages` absent → monolingual book, no language routing
- `defaultLanguage` required when `languages` is present
- Top-level `title`/`description` removed when `languages` is present
- Each language entry requires at least `title`

## Book Directory Structure

```text
my-book/
├── meta.json                    # Book metadata (id, title, authors, description)
├── notes/
│   ├── Welcome.md               # Entry point (homepage, always required)
│   ├── About.md                 # Site info, navigation guide
│   ├── concepts/                # Atomic knowledge entries
│   │   ├── Some-Concept.md
│   │   └── ...
│   └── threads/                 # Hierarchical argument notes
│       ├── Root-Argument.md
│       ├── Sub-Argument.md
│       └── ...
├── upload.sh                    # Upload to platform and rebuild
└── README.md
```

Notes at any level are discovered recursively. Subdirectories are optional — a
book with all notes in the root works fine.

The homepage is always `Welcome.md` (resolved as `NOTE_INDEX_NAME = 'Welcome'`).
Replace the starter `Welcome.md` and `About.md` with real content.

## Next Steps

- Write concept and thread notes with the `author-notes` skill.
- Publish the book with the `deploy-book` skill.
