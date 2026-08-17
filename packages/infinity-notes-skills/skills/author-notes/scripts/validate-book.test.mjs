// ABOUTME: Tests for validate-book.mjs section JSON validator.
// ABOUTME: Covers structural requirements, inline link counts, attribution format, and rich-schema enforcement.

import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./validate-book.mjs", import.meta.url));

function run(args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { stdout: result.stdout, stderr: result.stderr, code: result.status };
}

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

function validConcept(overrides = {}) {
  return {
    name: "Test Concept",
    snippet: "A test concept.",
    synthesis:
      "This concept is central to understanding [[Related A]] and [[Related B]] together.",
    key_examples: [
      {
        label: "A clear illustrative example",
        setup: "The author opens with a vivid example.",
        quote: "Here is the verbatim passage.",
        chapter_ref: "Chapter 1: The Opening, on the core idea",
      },
    ],
    why_it_matters:
      "Without [[Related A]], this concept would not explain [[Related B]] or its consequences.",
    source_chapters: [1],
    ...overrides,
  };
}

function validThread(overrides = {}) {
  return {
    name: "Test Thread",
    snippet: "An argument thread.",
    claim: "The author argues that X leads to Y.",
    points: [
      {
        label: "First step of the argument",
        concept_links: ["Related A"],
        text: "The argument begins with [[Related A]] which establishes the ground.",
        quote: "A supporting quote.",
        chapter_ref: "Chapter 1: The Opening, on the argument",
      },
    ],
    source_chapters: [1],
    ...overrides,
  };
}

function writeSection(dir, name, data) {
  writeFileSync(join(dir, name), JSON.stringify(data), "utf8");
}

let tmpDir;
before(() => {
  tmpDir = join(tmpdir(), `validate-book-test-${process.pid}`);
  mkdirSync(tmpDir, { recursive: true });
});

// ---------------------------------------------------------------------------
// Valid input
// ---------------------------------------------------------------------------

describe("valid section JSON", () => {
  test("exits 0 for a fully valid section", () => {
    const f = join(tmpDir, "valid.json");
    writeSection(tmpDir, "valid.json", {
      concepts: [validConcept()],
      threads: [validThread()],
    });
    const { code } = run([f]);
    assert.equal(code, 0);
  });
});

// ---------------------------------------------------------------------------
// Concept validation
// ---------------------------------------------------------------------------

describe("concept validation", () => {
  test("rejects concept with no synthesis", () => {
    const f = join(tmpDir, "no-synthesis.json");
    writeSection(tmpDir, "no-synthesis.json", {
      concepts: [validConcept({ synthesis: "" })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /missing "synthesis"/);
  });

  test("rejects synthesis with fewer than 2 inline links", () => {
    const f = join(tmpDir, "few-links.json");
    writeSection(tmpDir, "few-links.json", {
      concepts: [validConcept({ synthesis: "Only one [[link]] here." })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /synthesis has fewer than 2 \[\[inline links\]\]/);
  });

  test("rejects concept with empty key_examples", () => {
    const f = join(tmpDir, "no-examples.json");
    writeSection(tmpDir, "no-examples.json", {
      concepts: [validConcept({ key_examples: [] })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /"key_examples" must be a non-empty array/);
  });

  test("rejects key_example with missing quote", () => {
    const f = join(tmpDir, "no-quote.json");
    const c = validConcept();
    c.key_examples[0].quote = "";
    writeSection(tmpDir, "no-quote.json", { concepts: [c], threads: [] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /missing "quote"/);
  });

  test("rejects key_example with malformed chapter_ref", () => {
    const f = join(tmpDir, "bad-ref.json");
    const c = validConcept();
    c.key_examples[0].chapter_ref = "Chapter 1 bad format";
    writeSection(tmpDir, "bad-ref.json", { concepts: [c], threads: [] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /"chapter_ref" must match/);
  });

  test("rejects concept with empty why_it_matters", () => {
    const f = join(tmpDir, "no-wim.json");
    writeSection(tmpDir, "no-wim.json", {
      concepts: [validConcept({ why_it_matters: "" })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /missing "why_it_matters"/);
  });

  test("rejects why_it_matters with fewer than 2 inline links", () => {
    const f = join(tmpDir, "wim-few-links.json");
    writeSection(tmpDir, "wim-few-links.json", {
      concepts: [validConcept({ why_it_matters: "Only [[one]] link." })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /why_it_matters has fewer than 2 \[\[inline links\]\]/);
  });

  test("rejects concept with empty source_chapters", () => {
    const f = join(tmpDir, "no-chapters.json");
    writeSection(tmpDir, "no-chapters.json", {
      concepts: [validConcept({ source_chapters: [] })],
      threads: [],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /"source_chapters" must be a non-empty array/);
  });
});

// ---------------------------------------------------------------------------
// Thread validation
// ---------------------------------------------------------------------------

describe("thread validation", () => {
  test("rejects thread with missing claim", () => {
    const f = join(tmpDir, "no-claim.json");
    writeSection(tmpDir, "no-claim.json", {
      concepts: [],
      threads: [validThread({ claim: "" })],
    });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /missing "claim"/);
  });

  test("rejects legacy string point in section JSON", () => {
    const f = join(tmpDir, "legacy-point.json");
    const t = validThread({ points: ["A plain string point."] });
    writeSection(tmpDir, "legacy-point.json", { concepts: [], threads: [t] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /legacy string/);
  });

  test("rejects thread point with no inline links in text", () => {
    const f = join(tmpDir, "no-point-links.json");
    const t = validThread();
    t.points[0].text = "No links in this text at all.";
    writeSection(tmpDir, "no-point-links.json", { concepts: [], threads: [t] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /text has no \[\[inline links\]\]/);
  });

  test("rejects thread point with malformed chapter_ref", () => {
    const f = join(tmpDir, "bad-thread-ref.json");
    const t = validThread();
    t.points[0].chapter_ref = "Chap 1 wrong";
    writeSection(tmpDir, "bad-thread-ref.json", { concepts: [], threads: [t] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /"chapter_ref" must match/);
  });

  test("rejects thread point with undefined quote", () => {
    const f = join(tmpDir, "missing-quote.json");
    const t = validThread();
    delete t.points[0].quote;
    writeSection(tmpDir, "missing-quote.json", { concepts: [], threads: [t] });
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /"quote" must be present/);
  });

  test("accepts thread point with empty string quote", () => {
    const f = join(tmpDir, "empty-quote.json");
    const t = validThread();
    t.points[0].quote = "";
    writeSection(tmpDir, "empty-quote.json", { concepts: [], threads: [t] });
    const { code } = run([f]);
    assert.equal(code, 0);
  });
});

// ---------------------------------------------------------------------------
// Multiple files and --dir flag
// ---------------------------------------------------------------------------

describe("multiple files and --dir", () => {
  test("validates multiple files passed as args", () => {
    const f1 = join(tmpDir, "multi1.json");
    const f2 = join(tmpDir, "multi2.json");
    writeSection(tmpDir, "multi1.json", { concepts: [validConcept()], threads: [] });
    writeSection(tmpDir, "multi2.json", { concepts: [], threads: [validThread()] });
    const { code } = run([f1, f2]);
    assert.equal(code, 0);
  });

  test("reports errors from multiple files", () => {
    const f1 = join(tmpDir, "err1.json");
    const f2 = join(tmpDir, "err2.json");
    writeSection(tmpDir, "err1.json", { concepts: [validConcept({ snippet: "" })], threads: [] });
    writeSection(tmpDir, "err2.json", { concepts: [validConcept({ key_examples: [] })], threads: [] });
    const { code, stderr } = run([f1, f2]);
    assert.equal(code, 1);
    assert.match(stderr, /VALIDATION ERRORS/);
    assert.match(stderr, /missing "snippet"/);
    assert.match(stderr, /"key_examples"/);
  });

  test("--dir flag reads all JSON files in a directory", () => {
    const subDir = join(tmpDir, "section-dir");
    mkdirSync(subDir, { recursive: true });
    writeSection(subDir, "s01.json", { concepts: [validConcept()], threads: [] });
    writeSection(subDir, "s02.json", { concepts: [], threads: [validThread()] });
    const { code, stdout } = run(["--dir", subDir]);
    assert.equal(code, 0);
    assert.match(stdout, /2 file\(s\) validated/);
  });
});

// ---------------------------------------------------------------------------
// JSON parse error
// ---------------------------------------------------------------------------

describe("JSON parse error", () => {
  test("reports parse error for invalid JSON", () => {
    const f = join(tmpDir, "bad-json.json");
    writeFileSync(f, "{ not valid json }", "utf8");
    const { code, stderr } = run([f]);
    assert.equal(code, 1);
    assert.match(stderr, /JSON parse error/);
  });
});
