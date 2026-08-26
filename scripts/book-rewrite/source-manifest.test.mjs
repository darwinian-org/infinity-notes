import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const CLI = new URL("./source-manifest.mjs", import.meta.url);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "source-manifest-"));
  const sourceRoot = join(root, "source");
  mkdirSync(sourceRoot);
  return {
    root,
    sourceRoot,
    output: join(root, "book-build", "source-manifest.json"),
  };
}

function source(title, chapterIndex, body) {
  return `---
title: ${title}
chapter_index: ${chapterIndex}
---

# ${title}

${body}
`;
}

function run(...args) {
  return spawnSync(process.execPath, [CLI.pathname, ...args], {
    encoding: "utf8",
  });
}

test("writes a deterministic manifest with source metadata and hashes", () => {
  const f = fixture();
  writeFileSync(join(f.sourceRoot, "book_002_beta.md"), source("Beta", 2, "two words"));
  writeFileSync(join(f.sourceRoot, "book_001_alpha.md"), source("Alpha", 1, "three source words"));
  writeFileSync(join(f.sourceRoot, "ignore.txt"), "not markdown");

  const first = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--output", f.output,
  );
  assert.equal(first.status, 0, first.stderr);

  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.schema_version, 1);
  assert.equal(manifest.source_root, f.sourceRoot);
  assert.equal(manifest.include, "book_*.md");
  assert.equal(manifest.file_count, 2);
  assert.deepEqual(manifest.files.map((file) => file.path), [
    "book_001_alpha.md",
    "book_002_beta.md",
  ]);
  assert.deepEqual(manifest.files.map((file) => file.chapter_index), [1, 2]);
  assert.deepEqual(manifest.files.map((file) => file.title), ["Alpha", "Beta"]);
  assert.match(manifest.corpus_sha256, /^[a-f0-9]{64}$/);
  assert.ok(manifest.files.every((file) => /^[a-f0-9]{64}$/.test(file.sha256)));
  assert.ok(manifest.files.every((file) => file.bytes > 0 && file.words > 0));
  assert.ok(manifest.word_count >= 5);

  const secondOutput = join(f.root, "second.json");
  const second = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--output", secondOutput,
  );
  assert.equal(second.status, 0, second.stderr);
  const repeated = JSON.parse(readFileSync(secondOutput, "utf8"));
  assert.equal(repeated.corpus_sha256, manifest.corpus_sha256);
  assert.deepEqual(repeated.files, manifest.files);
});

test("supports excludes without making filesystem order significant", () => {
  const f = fixture();
  writeFileSync(join(f.sourceRoot, "book_003_index.md"), source("Index", 3, "index"));
  writeFileSync(join(f.sourceRoot, "book_001_main.md"), source("Main", 1, "main"));

  const result = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--exclude", "*_index.md",
    "--output", f.output,
  );
  assert.equal(result.status, 0, result.stderr);

  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.exclude, "*_index.md");
  assert.deepEqual(manifest.files.map((file) => file.path), ["book_001_main.md"]);
});

test("rejects an empty source file", () => {
  const f = fixture();
  writeFileSync(join(f.sourceRoot, "book_001_empty.md"), " \n");

  const result = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--output", f.output,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /empty source file.*book_001_empty\.md/i);
});

test("rejects duplicate chapter indexes", () => {
  const f = fixture();
  writeFileSync(join(f.sourceRoot, "book_001_a.md"), source("A", 1, "alpha"));
  writeFileSync(join(f.sourceRoot, "book_002_b.md"), source("B", 1, "beta"));

  const result = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--output", f.output,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate chapter_index 1/i);
});

test("fails when no source files match", () => {
  const f = fixture();
  writeFileSync(join(f.sourceRoot, "other.md"), source("Other", 1, "body"));

  const result = run(
    "--root", f.sourceRoot,
    "--include", "book_*.md",
    "--output", f.output,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no source files matched/i);
});
