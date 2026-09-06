import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = new URL("./validate-notes.mjs", import.meta.url).pathname;

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function stableId(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function frontmatter({
  title,
  type,
  parent,
  chapters = [1],
  decoderRole,
}) {
  const decoderFields = type === "concept"
    ? `concept_id: "concept-${stableId(title)}"\ndecoder_role: "${decoderRole ?? "supporting"}"\n`
    : type === "thread"
      ? `claim_id: "claim-${stableId(title)}"\ndecoder_role: "${decoderRole ?? "root"}"\n`
      : "";
  return `---
title: "${title}"
snippet: "A source-grounded note."
${type ? `type: "${type}"\n` : ""}${decoderFields}${parent ? `parent: "${parent}"\n` : ""}source_chapter: [${chapters.join(", ")}]
---
`;
}

function concept(title, chapters = [1]) {
  return `${frontmatter({ title, type: "concept", chapters })}
# ${title}

Developed synthesis for ${title}.

The concept names a distinction and explains how it changes interpretation.

## Examples in the Book

**A grounded example**

The example explains the mechanism.

## Boundaries and Common Confusions

- **Neighbor:** This concept explains a specific relation; the neighboring idea explains a different failure.

## Failure Modes

- Treating the concept as a label without applying its mechanism.

## Why the Book Needs It

This concept clarifies the larger argument.

## Source References

- Chapter ${chapters[0]} — on the relevant evidence
`;
}

function thread(title, {
  parent,
  chapters = [1, 2],
  links = ["Concept One", "Concept Two"],
} = {}) {
  return `${frontmatter({ title, type: "thread", parent, chapters })}
# ${title}

The argument connects evidence to consequences.

**Question:** How does the evidence support the claim?

## How the Argument Works

1. **Premise — First step**
   ${links.map((link) => `[[${link}]]`).join(", ")} — source-grounded reasoning.

## Evidence and Cases

**A grounded case**

The case shows the mechanism operating under concrete conditions.

## Limits and Counterpressure

The claim applies within the conditions established by the evidence.

## What Follows

The reader can use the mechanism to distinguish prediction from explanation.

## Connections

The concepts above supply the argument's prerequisite distinctions.

## Source References

- Chapter ${chapters[0]} — on the argument
`;
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "validate-notes-"));
  const book = join(root, "book");
  const manifest = join(book, "book-build", "source-manifest.json");
  const report = join(book, "book-build", "validation-report.json");

  write(join(book, "notes", "concepts", "Concept One.md"), concept("Concept One", [1]));
  write(join(book, "notes", "concepts", "Concept Two.md"), concept("Concept Two", [2]));
  write(join(book, "notes", "threads", "Root Argument.md"), thread("Root Argument"));
  write(join(book, "notes", "Welcome.md"), `${frontmatter({ title: "Welcome", chapters: [] })}
# Example Book

*Example Author*

These notes contain 2 concept notes and 1 argument thread.

## Reading Paths

- [[Root Argument]]
- [[About]]
`);
  write(join(book, "notes", "About.md"), `${frontmatter({ title: "About", chapters: [] })}
# About These Notes

## Source

The original Markdown corpus.

## Method

A complete mapping read and source-grounded rewrite.

## Concepts

- [[Concept One]]
- [[Concept Two]]

## Thread Organization

- [[Root Argument]] — root
`);
  write(manifest, `${JSON.stringify({
    schema_version: 1,
    files: [
      { path: "chapter-1.md", chapter_index: 1, title: "One", classification: "substantive" },
      { path: "chapter-2.md", chapter_index: 2, title: "Two", classification: "substantive" },
      { path: "copyright.md", chapter_index: 99, title: "Copyright", classification: "front matter" },
    ],
  }, null, 2)}\n`);

  return { book, manifest, report };
}

function run(fixturePaths, imageManifest, language) {
  const args = [
    script,
    "--book", fixturePaths.book,
    "--manifest", fixturePaths.manifest,
    "--report", fixturePaths.report,
  ];
  if (imageManifest) args.push("--image-manifest", imageManifest);
  if (language) args.push("--language", language);
  return spawnSync(process.execPath, args, { encoding: "utf8" });
}

function reportFor(fixturePaths) {
  return JSON.parse(readFileSync(fixturePaths.report, "utf8"));
}

function codes(items) {
  return items.map((item) => item.code);
}

function png(width = 2, height = 3) {
  const data = Buffer.alloc(24);
  Buffer.from("89504e470d0a1a0a", "hex").copy(data);
  data.writeUInt32BE(13, 8);
  data.write("IHDR", 12, "ascii");
  data.writeUInt32BE(width, 16);
  data.writeUInt32BE(height, 20);
  return data;
}

function addImageFixture(f, {
  path = "chapter-01/diagram.png",
  referenced = true,
  bytes = png(),
} = {}) {
  const assetPath = join(f.book, "assets", path);
  write(assetPath, bytes);
  const imageManifest = join(
    f.book,
    "book-build",
    "image-manifest.json",
  );
  write(imageManifest, `${JSON.stringify({
    schema_version: 1,
    asset_root: join(f.book, "assets"),
    files: [{
      path,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
      mime: "image/png",
      width: 2,
      height: 3,
      provenance: "Created for the edition",
      rights: "Licensed for publication",
      publishable: true,
    }],
  }, null, 2)}\n`);
  if (referenced) {
    const note = join(f.book, "notes", "concepts", "Concept One.md");
    write(
      note,
      `${readFileSync(note, "utf8")}
![A diagram maps the first concept](assets/${path} "A useful diagram")
`,
    );
  }
  return imageManifest;
}

test("writes a passing report with note, link, and source-coverage metrics", () => {
  const f = fixture();
  const result = run(f);

  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.equal(report.status, "passed");
  assert.deepEqual(report.errors, []);
  assert.equal(report.note_metrics.length, 5);
  assert.deepEqual(report.link_counts, {
    total: 7,
    resolved: 7,
    unresolved: 0,
  });
  assert.deepEqual(report.source_coverage.uncovered, []);
  assert.equal(report.source_coverage.covered_count, 2);
  assert.equal(report.source_coverage.substantive_count, 2);
});

test("validates manifest-backed images and records image metrics", () => {
  const f = fixture();
  const imageManifest = addImageFixture(f);
  const result = run(f, imageManifest);
  assert.equal(result.status, 0, result.stderr);

  const report = reportFor(f);
  assert.deepEqual(report.image_counts, {
    references: 1,
    resolved: 1,
    unresolved: 0,
    publish_assets: 1,
    referenced_assets: 1,
    unreferenced_assets: 0,
  });
  const note = report.note_metrics.find(
    (metric) => metric.path === "concepts/Concept One.md",
  );
  assert.equal(note.images, 1);
});

test("requires an image manifest for every publishable local image", () => {
  const f = fixture();
  addImageFixture(f);
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.ok(codes(reportFor(f).errors).includes("missing-image-manifest"));
});

test("reports broken, external, data, and traversal image references", () => {
  for (const [source, expected] of [
    ["assets/missing.png", "broken-image-reference"],
    ["https://example.com/figure.png", "external-image-reference"],
    ["data:image/png;base64,AAAA", "data-image-reference"],
    ["assets/../source/private.png", "unsafe-image-reference"],
  ]) {
    const f = fixture();
    const imageManifest = addImageFixture(f, { referenced: false });
    const note = join(f.book, "notes", "concepts", "Concept One.md");
    write(
      note,
      `${readFileSync(note, "utf8")}\n![A descriptive image reference](${source})\n`,
    );
    const result = run(f, imageManifest);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes(expected), result.stderr);
  }
});

test("reports missing or weak image alt text", () => {
  for (const alt of ["", "diagram"]) {
    const f = fixture();
    const imageManifest = addImageFixture(f, { referenced: false });
    const note = join(f.book, "notes", "concepts", "Concept One.md");
    write(
      note,
      `${readFileSync(note, "utf8")}\n![${alt}](assets/chapter-01/diagram.png)\n`,
    );
    const result = run(f, imageManifest);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes("weak-image-alt"));
  }
});

test("reports unmanifested and unreferenced publish assets", () => {
  const unmanifested = fixture();
  const imageManifest = addImageFixture(unmanifested);
  write(join(unmanifested.book, "assets", "extra.png"), png(4, 4));
  assert.notEqual(run(unmanifested, imageManifest).status, 0);
  assert.ok(
    codes(reportFor(unmanifested).errors).includes("unmanifested-publish-asset"),
  );

  const unreferenced = fixture();
  const unreferencedManifest = addImageFixture(unreferenced, { referenced: false });
  assert.notEqual(run(unreferenced, unreferencedManifest).status, 0);
  assert.ok(codes(reportFor(unreferenced).errors).includes("unreferenced-asset"));
});

test("reports image manifest hash, byte, and MIME drift", () => {
  for (const mutate of [
    (file) => { file.sha256 = "0".repeat(64); },
    (file) => { file.bytes += 1; },
    (file) => { file.mime = "image/jpeg"; },
  ]) {
    const f = fixture();
    const imageManifest = addImageFixture(f);
    const manifest = JSON.parse(readFileSync(imageManifest, "utf8"));
    mutate(manifest.files[0]);
    write(imageManifest, JSON.stringify(manifest));
    const result = run(f, imageManifest);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes("image-manifest-drift"));
  }
});

test("rejects manifest assets without explicit publication approval", () => {
  const f = fixture();
  const imageManifest = addImageFixture(f);
  const manifest = JSON.parse(readFileSync(imageManifest, "utf8"));
  manifest.files[0].publishable = false;
  write(imageManifest, JSON.stringify(manifest));

  const result = run(f, imageManifest);
  assert.notEqual(result.status, 0);
  assert.ok(codes(reportFor(f).errors).includes("unapproved-image-asset"));
});

test("keeps private inventory auditable outside the publishable assets tree", () => {
  const f = fixture();
  const privateRoot = join(f.book, "book-build", "private-assets");
  const privateBytes = png(4, 4);
  write(join(privateRoot, "private.png"), privateBytes);
  const imageManifest = join(f.book, "book-build", "image-manifest.json");
  write(imageManifest, `${JSON.stringify({
    schema_version: 1,
    asset_root: privateRoot,
    files: [{
      path: "private.png",
      sha256: createHash("sha256").update(privateBytes).digest("hex"),
      bytes: privateBytes.length,
      mime: "image/png",
      width: 4,
      height: 4,
      provenance: "Private source inventory",
      rights: "Not licensed for publication",
      publishable: false,
    }],
  }, null, 2)}\n`);

  const result = run(f, imageManifest);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(reportFor(f).image_counts, {
    references: 0,
    resolved: 0,
    unresolved: 0,
    publish_assets: 0,
    referenced_assets: 0,
    unreferenced_assets: 0,
  });
});

test("independently rejects unsupported image bytes even when a manifest is hand-edited", () => {
  for (const [path, bytes, mime] of [
    ["chapter-01/unknown.bin", Buffer.from("not an image"), null],
    [
      "chapter-01/vector.svg",
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      "image/svg+xml",
    ],
  ]) {
    const f = fixture();
    const imageManifest = addImageFixture(f, { path, bytes });
    const manifest = JSON.parse(readFileSync(imageManifest, "utf8"));
    manifest.files[0].mime = mime;
    write(imageManifest, JSON.stringify(manifest));
    const result = run(f, imageManifest);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes("unsupported-image-binary"));
  }
});

test("independently rejects extension and magic-byte MIME disagreement", () => {
  const f = fixture();
  const imageManifest = addImageFixture(f, {
    path: "chapter-01/disguised.jpg",
    bytes: png(),
  });
  const result = run(f, imageManifest);
  assert.notEqual(result.status, 0);
  assert.ok(
    codes(reportFor(f).errors).includes("image-extension-mime-mismatch"),
  );
});

test("parses escaped Markdown punctuation emitted by the figure generator", () => {
  const f = fixture();
  const imageManifest = addImageFixture(f, { referenced: false });
  const note = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    note,
    `${readFileSync(note, "utf8")}
![A \\[model\\] contrasts \\(selected\\) territory](assets/chapter-01/diagram.png "A \\"quoted\\" caption")
`,
  );
  const result = run(f, imageManifest);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(reportFor(f).image_counts.resolved, 1);
});

test("discovers parser-equivalent inline and reference images recursively", () => {
  const f = fixture();
  const imageManifest = addImageFixture(f, { referenced: false });
  const note = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    note,
    `${readFileSync(note, "utf8")}
- ![An inline nested diagram](assets/chapter-01/diagram.png)

> ![A full reference diagram][full-figure]

![A collapsed reference diagram][]

![A shortcut reference diagram]

\\![Escaped syntax is not an image](https://example.com/not-an-image.png)

[full-figure]: assets/chapter-01/diagram.png "Full"
[A collapsed reference diagram]: assets/chapter-01/diagram.png "Collapsed"
[A shortcut reference diagram]: assets/chapter-01/diagram.png "Shortcut"
`,
  );

  const result = run(f, imageManifest);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(reportFor(f).image_counts, {
    references: 4,
    resolved: 4,
    unresolved: 0,
    publish_assets: 1,
    referenced_assets: 1,
    unreferenced_assets: 0,
  });
});

test("rejects prohibited sources discovered through reference image syntax", () => {
  for (const [source, expected] of [
    ["https://example.com/image.png", "external-image-reference"],
    ["data:image/png;base64,AAAA", "data-image-reference"],
    ["assets/../source/private.png", "unsafe-image-reference"],
  ]) {
    const f = fixture();
    const imageManifest = addImageFixture(f, { referenced: false });
    const note = join(f.book, "notes", "concepts", "Concept One.md");
    write(
      note,
      `${readFileSync(note, "utf8")}
![A descriptive reference image][prohibited]

[prohibited]: ${source}
`,
    );
    const result = run(f, imageManifest);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes(expected), result.stderr);
  }
});

test("reports duplicate titles", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept Two.md");
  write(path, readFileSync(path, "utf8").replace('title: "Concept Two"', 'title: "Concept One"'));

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("duplicate-title"));
});

test("reports unresolved wikilinks", () => {
  const f = fixture();
  const path = join(f.book, "notes", "threads", "Root Argument.md");
  write(path, `${readFileSync(path, "utf8")}\n[[Missing Note]]\n`);

  assert.notEqual(run(f).status, 0);
  const report = reportFor(f);
  assert.ok(codes(report.errors).includes("unresolved-wikilink"));
  assert.equal(report.link_counts.unresolved, 1);
});

test("reports a missing thread parent", () => {
  const f = fixture();
  const path = join(f.book, "notes", "threads", "Root Argument.md");
  write(path, readFileSync(path, "utf8").replace('type: "thread"', 'type: "thread"\nparent: "Missing Parent"'));

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("missing-parent"));
});

test("reports a thread parent cycle", () => {
  const f = fixture();
  const rootPath = join(f.book, "notes", "threads", "Root Argument.md");
  write(rootPath, readFileSync(rootPath, "utf8").replace('type: "thread"', 'type: "thread"\nparent: "Child Argument"'));
  write(
    join(f.book, "notes", "threads", "Child Argument.md"),
    thread("Child Argument", { parent: "Root Argument", links: ["Concept One"] }),
  );
  const aboutPath = join(f.book, "notes", "About.md");
  write(aboutPath, `${readFileSync(aboutPath, "utf8")}\n- [[Child Argument]] — supports [[Root Argument]]\n`);
  const welcomePath = join(f.book, "notes", "Welcome.md");
  write(welcomePath, readFileSync(welcomePath, "utf8").replace("1 argument thread", "2 argument threads"));

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("parent-cycle"));
});

test("reports a thread cycle when parents use canonical stable slugs", () => {
  const f = fixture();
  const rootPath = join(f.book, "notes", "threads", "Root Argument.md");
  write(
    rootPath,
    readFileSync(rootPath, "utf8").replace(
      'type: "thread"',
      'type: "thread"\nparent: "threads/Child Argument"',
    ),
  );
  write(
    join(f.book, "notes", "threads", "Child Argument.md"),
    thread("Child Argument", {
      parent: "threads/Root Argument",
      links: ["Concept One"],
    }),
  );
  const aboutPath = join(f.book, "notes", "About.md");
  write(
    aboutPath,
    `${readFileSync(aboutPath, "utf8")}\n- [[Child Argument]] — supports [[Root Argument]]\n`,
  );
  const welcomePath = join(f.book, "notes", "Welcome.md");
  write(
    welcomePath,
    readFileSync(welcomePath, "utf8").replace(
      "1 argument thread",
      "2 argument threads",
    ),
  );

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("parent-cycle"));
});

test("reports concepts that no thread uses", () => {
  const f = fixture();
  const path = join(f.book, "notes", "threads", "Root Argument.md");
  write(path, readFileSync(path, "utf8").replace("[[Concept Two]]", "second concept"));

  assert.notEqual(run(f).status, 0);
  const orphan = reportFor(f).errors.find((error) => error.code === "orphan-concept");
  assert.equal(orphan.title, "Concept Two");
});

test("reports missing type-specific headings", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(path, readFileSync(path, "utf8").replace("## Why the Book Needs It", "## Consequences"));

  assert.notEqual(run(f).status, 0);
  const error = reportFor(f).errors.find((item) => item.code === "missing-heading");
  assert.equal(error.heading, "Why the Book Needs It");
});

test("rejects decoder sections that contain links but no explanatory prose", () => {
  for (const [relativePath, start, end] of [
    [
      ["concepts", "Concept One.md"],
      "## Boundaries and Common Confusions",
      "## Failure Modes",
    ],
    [
      ["threads", "Root Argument.md"],
      "## How the Argument Works",
      "## Evidence and Cases",
    ],
  ]) {
    const f = fixture();
    const path = join(f.book, "notes", ...relativePath);
    const content = readFileSync(path, "utf8");
    const replacement = `${start}\n\n- [[Concept One]]\n\n${end}`;
    write(path, content.replace(
      new RegExp(`${start}[\\s\\S]*?${end}`),
      replacement,
    ));

    assert.notEqual(run(f).status, 0);
    assert.ok(codes(reportFor(f).errors).includes("empty-decoder-section"));
  }
});

test("requires stable decoder identity and role metadata", () => {
  for (const [relativePath, field] of [
    [["concepts", "Concept One.md"], "concept_id"],
    [["threads", "Root Argument.md"], "claim_id"],
    [["threads", "Root Argument.md"], "decoder_role"],
  ]) {
    const f = fixture();
    const path = join(f.book, "notes", ...relativePath);
    write(
      path,
      readFileSync(path, "utf8").replace(new RegExp(`^${field}:.*\\n`, "m"), ""),
    );

    assert.notEqual(run(f).status, 0);
    assert.ok(codes(reportFor(f).errors).includes("missing-decoder-metadata"));
  }
});

test("accepts an uppercase canonical claim ID from an imported ledger", () => {
  const f = fixture();
  const path = join(f.book, "notes", "threads", "Root Argument.md");
  write(
    path,
    readFileSync(path, "utf8").replace(
      'claim_id: "claim-root-argument"',
      'claim_id: "B00"',
    ),
  );

  const result = run(f);

  assert.equal(result.status, 0, result.stderr);
});

test("allows a localized display title to differ from the stable filename slug", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    path,
    readFileSync(path, "utf8")
      .replace('title: "Concept One"', 'title: "Localized Concept"')
      .replace("# Concept One", "# Localized Concept"),
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
});

test("resolves localized titles, links, parents, and inventories by stable slug", () => {
  const f = fixture();
  const conceptOne = join(f.book, "notes", "concepts", "핵심 개념.md");
  const conceptTwo = join(f.book, "notes", "concepts", "보조 개념.md");
  const rootThread = join(f.book, "notes", "threads", "핵심 논증.md");
  renameSync(
    join(f.book, "notes", "concepts", "Concept One.md"),
    conceptOne,
  );
  renameSync(
    join(f.book, "notes", "concepts", "Concept Two.md"),
    conceptTwo,
  );
  renameSync(
    join(f.book, "notes", "threads", "Root Argument.md"),
    rootThread,
  );
  write(conceptOne, readFileSync(conceptOne, "utf8")
    .replace('title: "Concept One"', 'title: "Core Concept"\nslug: "핵심 개념"\ncanonical_slug: "concepts/핵심 개념"')
    .replace("# Concept One", "# Core Concept")
    .replace("## Examples in the Book", "## 책 속 사례")
    .replace("## Boundaries and Common Confusions", "## 경계와 흔한 혼동")
    .replace("## Failure Modes", "## 오용 양상")
    .replace("## Why the Book Needs It", "## 책에서의 역할")
    .replace("## Source References", "## 출처"));
  write(conceptTwo, readFileSync(conceptTwo, "utf8")
    .replace('title: "Concept Two"', 'title: "Supporting Concept"\nslug: "보조 개념"\ncanonical_slug: "concepts/보조 개념"')
    .replace("# Concept Two", "# Supporting Concept")
    .replace("## Examples in the Book", "## 책 속 사례")
    .replace("## Boundaries and Common Confusions", "## 경계와 흔한 혼동")
    .replace("## Failure Modes", "## 오용 양상")
    .replace("## Why the Book Needs It", "## 책에서의 역할")
    .replace("## Source References", "## 출처"));
  write(rootThread, readFileSync(rootThread, "utf8")
    .replace('title: "Root Argument"', 'title: "Central Argument"\nslug: "핵심 논증"\ncanonical_slug: "threads/핵심 논증"')
    .replace("# Root Argument", "# Central Argument")
    .replaceAll("[[Concept One]]", "[[핵심 개념]]")
    .replaceAll("[[Concept Two]]", "[[보조 개념]]")
    .replace("## How the Argument Works", "## 논증의 작동 방식")
    .replace("## Evidence and Cases", "## 근거와 사례")
    .replace("## Limits and Counterpressure", "## 한계와 반대 압력")
    .replace("## What Follows", "## 따라오는 결과")
    .replace("## Connections", "## 연결")
    .replace("## Source References", "## 출처"));
  const welcomePath = join(f.book, "notes", "Welcome.md");
  write(welcomePath, readFileSync(welcomePath, "utf8")
    .replace('title: "Welcome"', 'title: "환영합니다"\nslug: "Welcome"\ncanonical_slug: "Welcome"')
    .replace("## Reading Paths", "## 읽기 경로")
    .replace("[[Root Argument]]", "[[핵심 논증]]"));
  const aboutPath = join(f.book, "notes", "About.md");
  write(aboutPath, readFileSync(aboutPath, "utf8")
    .replace('title: "About"', 'title: "이 노트에 대하여"\nslug: "About"\ncanonical_slug: "About"')
    .replace("## Source", "## 출처")
    .replace("## Method", "## 집필 방법")
    .replace("## Concepts", "## 개념")
    .replace("## Thread Organization", "## 논증 구조")
    .replace("[[Concept One]]", "[[핵심 개념]]")
    .replace("[[Concept Two]]", "[[보조 개념]]")
    .replace("[[Root Argument]]", "[[핵심 논증]]"));

  const result = run(f, undefined, "ko");
  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.deepEqual(report.errors, []);
  assert.equal(
    report.note_metrics.find((note) => note.path === "concepts/핵심 개념.md")
      ?.canonical_slug,
    "concepts/핵심 개념",
  );
});

test("rejects unsafe, filename-mismatched, and duplicate stable slugs", () => {
  for (const [mutation, expectedCode] of [
    [
      (content) => content.replace(
        'title: "Concept One"',
        'title: "Concept One"\nslug: "../escape"',
      ),
      "unsafe-slug",
    ],
    [
      (content) => content.replace(
        'title: "Concept One"',
        'title: "Concept One"\nslug: "wrong-name"',
      ),
      "slug-filename-mismatch",
    ],
    [
      (content) => content.replace(
        'title: "Concept One"',
        'title: "Concept One"\ncanonical_slug: "threads/Concept One"',
      ),
      "canonical-slug-path-mismatch",
    ],
  ]) {
    const f = fixture();
    const path = join(f.book, "notes", "concepts", "Concept One.md");
    write(path, mutation(readFileSync(path, "utf8")));
    assert.notEqual(run(f).status, 0);
    assert.ok(codes(reportFor(f).errors).includes(expectedCode));
  }

  const duplicated = fixture();
  const first = join(duplicated.book, "notes", "concepts", "Concept One.md");
  const second = join(duplicated.book, "notes", "concepts", "Concept Two.md");
  write(first, readFileSync(first, "utf8").replace(
    'title: "Concept One"',
    'title: "Concept One"\nslug: "Concept One"',
  ));
  write(second, readFileSync(second, "utf8").replace(
    'title: "Concept Two"',
    'title: "Concept Two"\nslug: "Concept One"',
  ));
  assert.notEqual(run(duplicated).status, 0);
  assert.ok(codes(reportFor(duplicated).errors).includes("duplicate-slug"));
});

test("rejects encoded traversal, portable trailing characters, and Windows devices", () => {
  for (const slug of [
    "%2e%2e",
    "Core%2fEscape",
    "Core%5cEscape",
    "Core%ZZ",
    "Core.",
    "Core ",
    "CON",
    "con.txt",
  ]) {
    const f = fixture();
    const path = join(f.book, "notes", "concepts", "Concept One.md");
    write(
      path,
      readFileSync(path, "utf8").replace(
        'title: "Concept One"',
        `title: "Concept One"\nslug: "${slug}"`,
      ),
    );
    assert.notEqual(run(f).status, 0, `expected "${slug}" to fail`);
    assert.ok(
      codes(reportFor(f).errors).includes("unsafe-slug"),
      `expected unsafe-slug for "${slug}"`,
    );
  }
});

test("rejects case-folded and Unicode-normalized portable identifier collisions", () => {
  for (const [firstSlug, secondSlug] of [
    ["Core", "core"],
    ["Café", "Cafe\u0301"],
  ]) {
    const f = fixture();
    const first = join(f.book, "notes", "concepts", "Concept One.md");
    const second = join(f.book, "notes", "concepts", "Concept Two.md");
    write(first, readFileSync(first, "utf8").replace(
      'title: "Concept One"',
      `title: "Concept One"\nslug: "${firstSlug}"`,
    ));
    write(second, readFileSync(second, "utf8").replace(
      'title: "Concept Two"',
      `title: "Concept Two"\nslug: "${secondSlug}"`,
    ));
    assert.notEqual(run(f).status, 0);
    assert.ok(
      codes(reportFor(f).errors).includes("portable-slug-collision"),
      `${firstSlug} and ${secondSlug} should collide portably`,
    );
  }

  const canonical = fixture();
  const first = join(canonical.book, "notes", "concepts", "Concept One.md");
  const second = join(canonical.book, "notes", "concepts", "Concept Two.md");
  write(first, readFileSync(first, "utf8").replace(
    'title: "Concept One"',
    'title: "Concept One"\ncanonical_slug: "concepts/Core"',
  ));
  write(second, readFileSync(second, "utf8").replace(
    'title: "Concept Two"',
    'title: "Concept Two"\ncanonical_slug: "concepts/core"',
  ));
  assert.notEqual(run(canonical).status, 0);
  assert.ok(
    codes(reportFor(canonical).errors).includes(
      "portable-canonical-slug-collision",
    ),
  );

  const titles = fixture();
  const titleOne = join(titles.book, "notes", "concepts", "Concept One.md");
  const titleTwo = join(titles.book, "notes", "concepts", "Concept Two.md");
  write(titleOne, readFileSync(titleOne, "utf8").replace(
    'title: "Concept One"',
    'title: "Café"',
  ));
  write(titleTwo, readFileSync(titleTwo, "utf8").replace(
    'title: "Concept Two"',
    'title: "CAFÉ"',
  ));
  assert.notEqual(run(titles).status, 0);
  assert.ok(
    codes(reportFor(titles).errors).includes("portable-title-collision"),
  );
});

test("requires both Welcome.md and About.md", () => {
  for (const filename of ["Welcome.md", "About.md"]) {
    const f = fixture();
    rmSync(join(f.book, "notes", filename));

    assert.notEqual(run(f).status, 0);
    const error = reportFor(f).errors.find(
      (item) => item.code === "missing-navigation-note" && item.note === filename,
    );
    assert.ok(error, `expected a missing-navigation-note error for ${filename}`);
  }
});

test("rejects publishable Markdown outside recognized note locations", () => {
  const f = fixture();
  write(
    join(f.book, "notes", "Draft.md"),
    `${frontmatter({ title: "Draft", chapters: [] })}
# Draft

This file would otherwise be included by the uploader.
`,
  );

  assert.notEqual(run(f).status, 0);
  const error = reportFor(f).errors.find(
    (item) => item.code === "unrecognized-note-location",
  );
  assert.equal(error?.note, "Draft.md");
});

test("validates concept structure from its directory when type is missing", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    path,
    readFileSync(path, "utf8")
      .replace('type: "concept"\n', "")
      .replace("## Why the Book Needs It", "## Consequences"),
  );

  assert.notEqual(run(f).status, 0);
  const errors = reportFor(f).errors;
  assert.ok(codes(errors).includes("missing-note-type"));
  assert.ok(errors.some(
    (item) => item.code === "missing-heading" && item.heading === "Why the Book Needs It",
  ));
});

test("rejects invalid and directory-inconsistent note types", () => {
  const invalid = fixture();
  const invalidPath = join(invalid.book, "notes", "concepts", "Concept One.md");
  write(
    invalidPath,
    readFileSync(invalidPath, "utf8").replace('type: "concept"', 'type: "glossary"'),
  );
  assert.notEqual(run(invalid).status, 0);
  assert.ok(codes(reportFor(invalid).errors).includes("invalid-note-type"));

  const inconsistent = fixture();
  const inconsistentPath = join(
    inconsistent.book,
    "notes",
    "concepts",
    "Concept One.md",
  );
  write(
    inconsistentPath,
    readFileSync(inconsistentPath, "utf8")
      .replace('type: "concept"', 'type: "thread"')
      .replace("## Why the Book Needs It", "## Consequences"),
  );
  assert.notEqual(run(inconsistent).status, 0);
  const inconsistentErrors = reportFor(inconsistent).errors;
  assert.ok(codes(inconsistentErrors).includes("directory-type-mismatch"));
  assert.ok(inconsistentErrors.some(
    (item) => item.code === "missing-heading" && item.heading === "Why the Book Needs It",
  ));
});

test("reports stale Welcome counts and incomplete About inventories", () => {
  const f = fixture();
  const welcomePath = join(f.book, "notes", "Welcome.md");
  write(welcomePath, readFileSync(welcomePath, "utf8").replace("2 concept notes", "3 concept notes"));
  const aboutPath = join(f.book, "notes", "About.md");
  write(aboutPath, readFileSync(aboutPath, "utf8").replace("- [[Concept Two]]\n", ""));

  assert.notEqual(run(f).status, 0);
  const reportCodes = codes(reportFor(f).errors);
  assert.ok(reportCodes.includes("stale-navigation-count"));
  assert.ok(reportCodes.includes("stale-about-inventory"));
});

test("reports stale numeric counts in About", () => {
  const f = fixture();
  const aboutPath = join(f.book, "notes", "About.md");
  write(
    aboutPath,
    `${readFileSync(aboutPath, "utf8")}\nThese notes contain 3 concept notes and 1 argument thread.\n`,
  );

  assert.notEqual(run(f).status, 0);
  const error = reportFor(f).errors.find(
    (item) => item.code === "stale-navigation-count" && item.note === "About.md",
  );
  assert.deepEqual(
    { kind: error?.kind, declared: error?.declared, actual: error?.actual },
    { kind: "concept", declared: 3, actual: 2 },
  );
});

test("reports natural-language plural counts in English and Korean navigation", () => {
  const english = fixture();
  const englishWelcome = join(english.book, "notes", "Welcome.md");
  write(
    englishWelcome,
    readFileSync(englishWelcome, "utf8").replace(
      "2 concept notes and 1 argument thread",
      "3 concepts and 1 argument thread",
    ),
  );
  assert.notEqual(run(english).status, 0);
  assert.ok(reportFor(english).errors.some(
    (item) =>
      item.code === "stale-navigation-count" &&
      item.kind === "concept" &&
      item.declared === 3,
  ));

  const korean = fixture();
  const koreanWelcome = join(korean.book, "notes", "Welcome.md");
  write(
    koreanWelcome,
    readFileSync(koreanWelcome, "utf8")
      .replace("2 concept notes and 1 argument thread", "3개 개념과 1개 논증 스레드")
      .replace("## Reading Paths", "## 읽기 경로"),
  );
  const koreanAbout = join(korean.book, "notes", "About.md");
  write(
    koreanAbout,
    readFileSync(koreanAbout, "utf8")
      .replace("## Source", "## 출처")
      .replace("## Method", "## 집필 방법")
      .replace("## Concepts", "## 개념")
      .replace("## Thread Organization", "## 논증 구조"),
  );
  for (const path of [
    join(korean.book, "notes", "concepts", "Concept One.md"),
    join(korean.book, "notes", "concepts", "Concept Two.md"),
  ]) {
    write(
      path,
      readFileSync(path, "utf8")
        .replace("## Key Examples", "## 핵심 사례")
        .replace("## Why It Matters", "## 왜 중요한가")
        .replace("## Source References", "## 출처"),
    );
  }
  const koreanThread = join(korean.book, "notes", "threads", "Root Argument.md");
  write(
    koreanThread,
    readFileSync(koreanThread, "utf8")
      .replace("## The Argument", "## 논증")
      .replace("## Source References", "## 출처"),
  );
  assert.notEqual(run(korean, undefined, "ko").status, 0);
  assert.ok(reportFor(korean).errors.some(
    (item) =>
      item.code === "stale-navigation-count" &&
      item.kind === "concept" &&
      item.declared === 3,
  ));
});

test("recognizes correct and stale bare singular concept and thread counts", () => {
  const correct = fixture();
  rmSync(join(correct.book, "notes", "concepts", "Concept Two.md"));
  const correctThread = join(
    correct.book,
    "notes",
    "threads",
    "Root Argument.md",
  );
  write(
    correctThread,
    readFileSync(correctThread, "utf8").replace(
      ", [[Concept Two]]",
      "",
    ),
  );
  const correctWelcome = join(correct.book, "notes", "Welcome.md");
  write(
    correctWelcome,
    readFileSync(correctWelcome, "utf8").replace(
      "2 concept notes and 1 argument thread",
      "1 concept and 1 thread",
    ),
  );
  const correctAbout = join(correct.book, "notes", "About.md");
  write(
    correctAbout,
    `${readFileSync(correctAbout, "utf8")
      .replace("- [[Concept Two]]\n", "")}
This edition contains 1 concept and 1 thread.
`,
  );
  const correctResult = run(correct);
  assert.equal(correctResult.status, 0, correctResult.stderr);

  const stale = fixture();
  rmSync(join(stale.book, "notes", "concepts", "Concept Two.md"));
  const staleThread = join(stale.book, "notes", "threads", "Root Argument.md");
  write(
    staleThread,
    readFileSync(staleThread, "utf8").replace(", [[Concept Two]]", ""),
  );
  const staleWelcome = join(stale.book, "notes", "Welcome.md");
  write(
    staleWelcome,
    readFileSync(staleWelcome, "utf8").replace(
      "2 concept notes and 1 argument thread",
      "2 concept and 2 thread",
    ),
  );
  const staleAbout = join(stale.book, "notes", "About.md");
  write(
    staleAbout,
    `${readFileSync(staleAbout, "utf8").replace("- [[Concept Two]]\n", "")}
This edition contains 2 concept and 2 thread.
`,
  );
  assert.notEqual(run(stale).status, 0);
  const staleCountIssues = reportFor(stale).errors.filter(
    (item) => item.code === "stale-navigation-count",
  );
  assert.ok(staleCountIssues.some(
    (item) => item.kind === "concept" && item.declared === 2,
  ));
  assert.ok(staleCountIssues.some(
    (item) => item.kind === "thread" && item.declared === 2,
  ));
});

test("reports note source chapters that are absent from the manifest", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(path, readFileSync(path, "utf8").replace("source_chapter: [1]", "source_chapter: [404]"));

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("unknown-source-chapter"));
});

test("accepts finalized source manifests that use canonical unit order", () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(f.manifest, "utf8"));
  for (const file of manifest.files) {
    file.order = file.chapter_index;
    delete file.chapter_index;
  }
  write(f.manifest, `${JSON.stringify(manifest, null, 2)}\n`);

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(reportFor(f).source_coverage, {
    substantive_count: 2,
    covered_count: 2,
    covered: [1, 2],
    uncovered: [],
    percent: 100,
  });
});

test("reports substantive manifest chapters missing from note coverage", () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(f.manifest, "utf8"));
  manifest.files.push({
    path: "chapter-3.md",
    chapter_index: 3,
    title: "Three",
    classification: "substantive",
  });
  write(f.manifest, `${JSON.stringify(manifest, null, 2)}\n`);

  assert.notEqual(run(f).status, 0);
  const report = reportFor(f);
  assert.ok(codes(report.errors).includes("uncovered-source-chapter"));
  assert.deepEqual(report.source_coverage.uncovered, [3]);
});

test("credits About source accounting for a substantive legal or apparatus unit", () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(f.manifest, "utf8"));
  manifest.files.find((file) => file.chapter_index === 99).classification = "substantive";
  write(f.manifest, `${JSON.stringify(manifest, null, 2)}\n`);
  const aboutPath = join(f.book, "notes", "About.md");
  write(
    aboutPath,
    readFileSync(aboutPath, "utf8").replace(
      "source_chapter: []",
      "source_chapter: [99]",
    ),
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(reportFor(f).source_coverage, {
    substantive_count: 3,
    covered_count: 3,
    covered: [1, 2, 99],
    uncovered: [],
    percent: 100,
  });
});

test("credits a manifest path reference to its numeric chapter coverage", () => {
  const f = fixture();
  const conceptPath = join(f.book, "notes", "concepts", "Concept Two.md");
  write(
    conceptPath,
    readFileSync(conceptPath, "utf8").replace(
      "source_chapter: [2]",
      'source_chapter: ["chapter-2.md"]',
    ),
  );
  const threadPath = join(f.book, "notes", "threads", "Root Argument.md");
  write(
    threadPath,
    readFileSync(threadPath, "utf8").replace("source_chapter: [1, 2]", "source_chapter: [1]"),
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(reportFor(f).source_coverage, {
    substantive_count: 2,
    covered_count: 2,
    covered: [1, 2],
    uncovered: [],
    percent: 100,
  });
});

test("reports forbidden legacy boilerplate", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(path, `${readFileSync(path, "utf8")}
This concept functions as a reusable lens for reading the book's larger argument rather than as a standalone fact.
`);

  assert.notEqual(run(f).status, 0);
  assert.ok(codes(reportFor(f).errors).includes("legacy-boilerplate"));
});

test("rejects KaTeX and raw LaTeX trapped in inline code spans", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    path,
    `${readFileSync(path, "utf8")}
The relation \`$x^2$\` is meaningful, as is the conditional \`P(D\\mid H)\`.
`,
  );

  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    codes(reportFor(f).errors).filter((code) => code.includes("code-span")),
    ["math-in-code-span", "latex-in-code-span"],
  );
});

test("does not mistake fenced examples, currency, or bare KaTeX for trapped math", () => {
  const f = fixture();
  const path = join(f.book, "notes", "concepts", "Concept One.md");
  write(
    path,
    `${readFileSync(path, "utf8")}
The price is \`$5\`, and the relation $x^2$ is rendered as mathematics.

\`\`\`markdown
Example code: \`$x^2$\`
\`\`\`
`,
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!codes(reportFor(f).errors).includes("math-in-code-span"));
});

test("warns when private source Markdown exists under notes/source", () => {
  const f = fixture();
  write(join(f.book, "notes", "source", "chapter.md"), "Private source text.");

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.equal(report.status, "passed");
  assert.ok(codes(report.warnings).includes("source-publishing-risk"));
});

test("the entry page must name the book's author, so a rendering vintage cannot silently drop it", () => {
  const f = fixture();
  const welcomePath = join(f.book, "notes", "Welcome.md");
  // 112 of 146 published books lost their byline to an older generator, and nothing
  // caught it. The gate is what stops that recurring.
  write(welcomePath, readFileSync(welcomePath, "utf8").replace("\n*Example Author*\n", ""));
  run(f);
  assert.ok(codes(reportFor(f).errors).includes("welcome-missing-byline"));
});

test("a Welcome page whose byline is not the line under the title is still refused", () => {
  const f = fixture();
  const welcomePath = join(f.book, "notes", "Welcome.md");
  // An italic line elsewhere in the page is not a byline.
  write(welcomePath, readFileSync(welcomePath, "utf8")
    .replace("\n*Example Author*\n", "")
    .replace("## Reading Paths", "*Example Author*\n\n## Reading Paths"));
  run(f);
  assert.ok(codes(reportFor(f).errors).includes("welcome-missing-byline"));
});
