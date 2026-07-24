import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const CLI = new URL("./gen-book.mjs", import.meta.url);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "gen-book-"));
  const bookDir = join(root, "book");
  const sectionsDir = join(bookDir, "book-build", "sections");
  mkdirSync(sectionsDir, { recursive: true });
  mkdirSync(join(bookDir, "notes", "source"), { recursive: true });
  writeFileSync(join(bookDir, "notes", "source", "chapter.md"), "private source");

  const concept = {
    name: "Map and Territory",
    snippet: "Representations simplify reality.",
    synthesis: "[[Map]] is useful because it differs from [[Territory]].",
    key_examples: [{
      label: "The map warning",
      setup: "A concise warning against confusing models with reality.",
      quote: "The map is not the territory.",
      chapter_ref: "Chapter 1: Representation, on the central distinction",
      source: {
        file: "book_001.md",
        chapter_index: 1,
        section: "Representation",
        quote: "The map is not the territory.",
        quote_sha256: "a".repeat(64),
      },
    }, {
      label: "Models omit detail",
      setup: "The chapter makes the consequence explicit.",
      quote: "Every useful model leaves something out.",
      chapter_ref: "Chapter 1: Representation, on necessary omission",
      source: {
        file: "book_001.md",
        chapter_index: 1,
        section: "Omission",
        quote: "Every useful model leaves something out.",
        quote_sha256: "b".repeat(64),
      },
    }],
    why_it_matters: "[[Model]] users need [[Error Correction]].",
    source_chapters: [1],
  };
  const rootThread = {
    name: "Models Must Remain Correctable",
    snippet: "Useful models remain open to correction.",
    claim: "Models help only while people remember their limits.",
    parent: null,
    children: [],
    points: [{
      label: "Representations remain partial",
      concept_links: ["Map and Territory"],
      text: "[[Map and Territory]] explains why every model omits detail.",
      quote: "The map is not the territory.",
      chapter_ref: "Chapter 1: Representation, on the central distinction",
      source: {
        file: "book_001.md",
        chapter_index: 1,
        section: "Representation",
        quote: "The map is not the territory.",
        quote_sha256: "a".repeat(64),
      },
    }],
    source_chapters: [1],
  };
  const section = { concepts: [concept], threads: [rootThread] };
  const sectionPath = join(sectionsDir, "01-section.json");
  writeFileSync(sectionPath, `${JSON.stringify(section, null, 2)}\n`);

  const config = {
    meta: {
      id: "book",
      title: "Book",
      authors: ["Author"],
      description: "A source-grounded book.",
    },
    bookDir,
    sectionsDir,
    root_thread: rootThread.name,
    welcome: {
      summary: [
        "The book explains why representations remain useful and dangerous.",
        "These notes reconstruct the evidence and its implications.",
      ],
      reading_paths: [{
        label: "Core thesis",
        items: [{
          thread: rootThread.name,
          description: "Start with the central argument.",
        }],
      }],
    },
    about: {
      source_citation: "*Book* by Author.",
      method: "Completely rewritten from the original Markdown source.",
    },
  };
  const configPath = join(bookDir, "book-build", "book-config.json");
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return { bookDir, config, configPath, section, sectionPath };
}

function run(configPath) {
  return spawnSync(process.execPath, [CLI.pathname, configPath], {
    encoding: "utf8",
  });
}

test("generates rich concepts, root threads, navigation, and descriptive sources", () => {
  const f = fixture();
  const result = run(f.configPath);
  assert.equal(result.status, 0, result.stderr);

  const concept = readFileSync(
    join(f.bookDir, "notes", "concepts", "Map and Territory.md"),
    "utf8",
  );
  assert.match(concept, /## Key Examples/);
  assert.match(concept, /\*\*The map warning\*\*/);
  assert.match(concept, /> The map is not the territory\./);
  assert.match(concept, /## Why It Matters/);
  assert.match(concept, /on the central distinction/);
  assert.match(concept, /on necessary omission/);

  const thread = readFileSync(
    join(f.bookDir, "notes", "threads", "Models Must Remain Correctable.md"),
    "utf8",
  );
  assert.match(thread, /1\. \*\*Representations remain partial\*\*/);
  assert.match(thread, /\[\[Map and Territory\]\] —/);
  assert.match(thread, /> The map is not the territory\./);
  assert.doesNotMatch(thread, /1\. Models help/);

  const welcome = readFileSync(join(f.bookDir, "notes", "Welcome.md"), "utf8");
  assert.match(welcome, /\*\*Core thesis\*\*/);
  assert.match(welcome, /\[\[Models Must Remain Correctable\]\]/);

  const about = readFileSync(join(f.bookDir, "notes", "About.md"), "utf8");
  assert.match(about, /Completely rewritten from the original Markdown source/);
  assert.match(about, /\[\[Map and Territory\]\]/);
  assert.match(about, /\[\[Models Must Remain Correctable\]\]/);

  assert.equal(
    readFileSync(join(f.bookDir, "notes", "source", "chapter.md"), "utf8"),
    "private source",
  );
});

test("rejects a legacy string point in the root and preserves existing output", () => {
  const f = fixture();
  const existing = join(f.bookDir, "notes", "concepts", "Existing.md");
  mkdirSync(join(f.bookDir, "notes", "concepts"), { recursive: true });
  writeFileSync(existing, "keep me");
  f.section.threads[0].points = ["Legacy root point"];
  writeFileSync(f.sectionPath, `${JSON.stringify(f.section, null, 2)}\n`);

  const result = run(f.configPath);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /legacy string point/i);
  assert.equal(readFileSync(existing, "utf8"), "keep me");
});

test("requires complete Welcome and About context before replacing notes", () => {
  const f = fixture();
  const existingWelcome = join(f.bookDir, "notes", "Welcome.md");
  writeFileSync(existingWelcome, "existing welcome");
  delete f.config.welcome;
  writeFileSync(f.configPath, `${JSON.stringify(f.config, null, 2)}\n`);

  const result = run(f.configPath);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing welcome context/i);
  assert.equal(readFileSync(existingWelcome, "utf8"), "existing welcome");
});

test("rejects a configured root thread that is absent from sections", () => {
  const f = fixture();
  f.config.root_thread = "Missing Root";
  writeFileSync(f.configPath, `${JSON.stringify(f.config, null, 2)}\n`);

  const result = run(f.configPath);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /root thread.*Missing Root.*not found/i);
  assert.equal(existsSync(join(f.bookDir, "notes", "concepts")), false);
});
