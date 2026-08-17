// ABOUTME: Integration test verifying gen-book.mjs preserves Welcome.md across runs.
// ABOUTME: Ensures the orphan check can run after Phase 5 writes Welcome.md.

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const GEN_BOOK = join(dirname(fileURLToPath(import.meta.url)), "gen-book.mjs");

function runGenBook(configPath) {
  return spawnSync("node", [GEN_BOOK, configPath], { encoding: "utf8" });
}

describe("gen-book.mjs Welcome.md preservation", () => {
  let dir;

  before(() => {
    dir = mkdtempSync(join(tmpdir(), "gen-book-test-"));
    mkdirSync(join(dir, "book-build", "sections"), { recursive: true });
    mkdirSync(join(dir, "notes", "source"), { recursive: true });

    // Minimal book-config.json with required absolute paths
    writeFileSync(
      join(dir, "book-build", "book-config.json"),
      JSON.stringify({
        meta: { id: "test", title: "Test Book", authors: ["Author"] },
        sectionsDir: join(dir, "book-build", "sections"),
        bookDir: dir,
        root: {
          name: "Root Thread",
          snippet: "Root thread snippet.",
          claim: "Root claim about [[Alpha]] and [[Beta]].",
          points: [],
          uses_concepts: ["Alpha"],
        },
        labels: {
          "1": "Chapter 1: The Start, on the beginning",
          "2": "Chapter 2: The End, on the conclusion",
        },
        welcomeBlurb: "Test blurb.",
      })
    );

    // Two minimal section JSONs
    writeFileSync(
      join(dir, "book-build", "sections", "01-section.json"),
      JSON.stringify({
        concepts: [
          {
            name: "Alpha",
            snippet: "Alpha concept.",
            synthesis: "Alpha relates to [[Beta]] and [[Root Thread]].",
            key_examples: [
              {
                label: "Alpha example",
                setup: "Alpha setup.",
                quote: "Alpha quote.",
                chapter_ref: "Chapter 1: The Start, on the beginning",
              },
            ],
            why_it_matters: "Alpha matters because of [[Beta]] and [[Root Thread]].",
            source_chapters: [1],
          },
          {
            name: "Beta",
            snippet: "Beta concept.",
            synthesis: "Beta relates to [[Alpha]] and [[Root Thread]].",
            key_examples: [
              {
                label: "Beta example",
                setup: "Beta setup.",
                quote: "Beta quote.",
                chapter_ref: "Chapter 2: The End, on the conclusion",
              },
            ],
            why_it_matters: "Beta matters because of [[Alpha]] and [[Root Thread]].",
            source_chapters: [2],
          },
        ],
        threads: [
          {
            name: "Alpha Implies Beta",
            parent: "Root Thread",
            snippet: "Alpha and Beta are connected.",
            claim: "[[Alpha]] implies [[Beta]].",
            points: [
              {
                label: "Alpha point",
                concept_links: ["Alpha"],
                text: "[[Alpha]] is the first point, which links to [[Beta]].",
                quote: "Quote about alpha.",
                chapter_ref: "Chapter 1: The Start, on the beginning",
              },
            ],
            source_chapters: [1, 2],
          },
        ],
      })
    );
  });

  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test("first run generates notes without Welcome.md", () => {
    const result = runGenBook(join(dir, "book-build", "book-config.json"));
    assert.equal(result.status, 0, `gen-book.mjs failed: ${result.stderr}`);
    assert.match(result.stdout, /Generated:/);
    assert.ok(!existsSync(join(dir, "notes", "Welcome.md")), "Welcome.md should not exist after first run");
  });

  test("Welcome.md written by Phase 5 survives a second gen-book run", () => {
    // Phase 5: write Welcome.md
    const welcomePath = join(dir, "notes", "Welcome.md");
    writeFileSync(
      welcomePath,
      `---\ntitle: "Test Book"\nsnippet: "Test."\n---\n\n# Test Book\n\n[[Root Thread]]\n\n---\n\n*[[About]]*\n`
    );
    assert.ok(existsSync(welcomePath), "Welcome.md must exist before second run");

    // Second run (the --validate step)
    const result = runGenBook(join(dir, "book-build", "book-config.json"));

    // Welcome.md must survive the second run so the orphan check can execute
    assert.ok(
      existsSync(welcomePath),
      "Welcome.md was deleted by gen-book.mjs — it must be preserved across runs"
    );
    assert.match(
      result.stdout,
      /Graph valid/,
      `Expected graph valid message but got:\n${result.stdout}\n${result.stderr}`
    );
  });
});
