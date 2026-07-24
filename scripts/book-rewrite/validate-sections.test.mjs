import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const CLI = new URL("./validate-sections.mjs", import.meta.url);

function normalizedQuote(value) {
  return value.replace(/\r\n?/g, "\n").replace(/\s+/gu, " ").trim();
}

function quoteHash(value) {
  return createHash("sha256").update(normalizedQuote(value)).digest("hex");
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "validate-sections-"));
  const sourceRoot = join(root, "source");
  const sectionRoot = join(root, "sections");
  mkdirSync(sourceRoot);
  mkdirSync(sectionRoot);

  const sourceFile = "book_001_chapter.md";
  const quote = "The map is not the territory.";
  writeFileSync(
    join(sourceRoot, sourceFile),
    `---\ntitle: Chapter One\nchapter_index: 1\n---\n\n# Chapter One\n\n${quote}\n`,
  );

  const manifestPath = join(root, "source-manifest.json");
  writeFileSync(
    manifestPath,
    `${JSON.stringify({
      schema_version: 1,
      source_root: sourceRoot,
      files: [{
        path: sourceFile,
        chapter_index: 1,
        title: "Chapter One",
      }],
    }, null, 2)}\n`,
  );

  const sectionPath = join(sectionRoot, "01-section.json");
  const evidence = {
    file: sourceFile,
    chapter_index: 1,
    section: "Chapter One",
    quote,
    quote_sha256: quoteHash(quote),
  };
  const section = {
    concepts: [{
      name: "Map and Territory",
      snippet: "Representations simplify reality.",
      synthesis: "[[Map]] differs from [[Territory]] in important ways.",
      key_examples: [{
        label: "The map warning",
        setup: "The source states the distinction directly.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }],
      why_it_matters: "It limits [[Model]] use and encourages [[Error Correction]].",
      source_chapters: [1],
    }],
    threads: [{
      name: "Models Must Remain Correctable",
      snippet: "Models fail when mistaken for reality.",
      claim: "Useful models remain open to correction.",
      points: [{
        label: "Representations remain partial",
        concept_links: ["Map and Territory"],
        text: "[[Map and Territory]] explains why every model omits detail.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }],
      source_chapters: [1],
    }],
  };
  writeFileSync(sectionPath, `${JSON.stringify(section, null, 2)}\n`);

  return { manifestPath, section, sectionPath, sectionRoot };
}

function run(f) {
  return spawnSync(
    process.execPath,
    [CLI.pathname, "--manifest", f.manifestPath, "--dir", f.sectionRoot],
    { encoding: "utf8" },
  );
}

function writeSection(f, mutate) {
  const section = structuredClone(f.section);
  mutate(section);
  writeFileSync(f.sectionPath, `${JSON.stringify(section, null, 2)}\n`);
}

test("accepts rich section records whose evidence matches the source", () => {
  const f = fixture();
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 section file.*validated/i);
});

test("rejects evidence that names an unknown source file", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.concepts[0].key_examples[0].source.file = "missing.md";
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unknown source file.*missing\.md/i);
});

test("rejects a source chapter mismatch", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].points[0].source.chapter_index = 2;
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /chapter_index 2.*manifest.*1/i);
});

test("requires a non-empty section locator", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.concepts[0].key_examples[0].source.section = " ";
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing source section/i);
});

test("rejects a quotation that is absent from the source", () => {
  const f = fixture();
  writeSection(f, (section) => {
    const example = section.concepts[0].key_examples[0];
    example.quote = "A synthesized sentence.";
    example.source.quote = example.quote;
    example.source.quote_sha256 = quoteHash(example.quote);
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /quote not found in source/i);
});

test("rejects a quotation hash mismatch", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].points[0].source.quote_sha256 = "0".repeat(64);
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /quote_sha256 mismatch/i);
});

test("rejects evidence whose quote differs from the rendered quote", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.concepts[0].key_examples[0].source.quote = "Different quote.";
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /rendered quote does not match source\.quote/i);
});

test("rejects legacy string thread points and insufficient inline links", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].points = ["A legacy point"];
    section.concepts[0].synthesis = "No links here.";
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /fewer than 2 inline links/i);
  assert.match(result.stderr, /legacy string point/i);
});
