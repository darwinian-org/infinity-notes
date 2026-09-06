import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const CLI = new URL("./gen-book.mjs", import.meta.url);
const { commitGeneratedTree, renderConcept } = await import("./gen-book.mjs");

test("renders a source-referenced concept example without a public quotation", () => {
  const markdown = renderConcept({
    concept_id: "concept-paraphrase",
    decoder_role: "supporting",
    name: "Paraphrase",
    snippet: "Evidence can remain private while its argument is paraphrased.",
    definition: "A paraphrase restates sourced meaning without reproducing its wording.",
    operation: "It keeps the public explanation inspectable while private evidence supports it.",
    boundaries: [{
      neighbor: "Quotation",
      positive_distinction: "Paraphrase preserves meaning in newly written language.",
      negative_distinction: "Quotation reproduces the source's exact words.",
    }],
    key_examples: [{
      label: "Private evidence",
      setup: "The source develops the distinction without a reader-facing excerpt.",
      quote: "",
      chapter_ref: "Chapter 1: Evidence, on the distinction",
      source: { file: "chapter.md", chapter_index: 1, section: "Evidence", quote: "" },
    }],
    book_role: "[[Paraphrase]] lets [[Evidence]] support the public decoder without exposing source text.",
    failure_modes: ["Replacing the source's meaning with an unsupported generalization."],
    source_chapters: [1],
  });
  assert.match(markdown, /The source develops the distinction/);
  assert.match(markdown, /## Boundaries and Common Confusions/);
  assert.match(markdown, /## Why the Book Needs It/);
  assert.doesNotMatch(markdown, /^> /m);
  assert.match(markdown, /Chapter 1: Evidence — on the distinction/);
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "gen-book-"));
  const bookDir = join(root, "book");
  const sectionsDir = join(bookDir, "book-build", "sections");
  mkdirSync(sectionsDir, { recursive: true });
  mkdirSync(join(bookDir, "notes", "source"), { recursive: true });
  writeFileSync(join(bookDir, "notes", "source", "chapter.md"), "private source");

  const concept = {
    concept_id: "concept-map-and-territory",
    decoder_role: "central",
    name: "Map and Territory",
    snippet: "Representations simplify reality.",
    definition: "A map is a selective representation of a more detailed territory.",
    operation: "Selection makes reasoning tractable while creating omissions that must remain visible.",
    boundaries: [{
      neighbor: "Model Error",
      positive_distinction: "Map and Territory names the relation between a representation and what it represents.",
      negative_distinction: "Model Error is a failure within that relation, not the relation itself.",
    }],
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
    book_role: "The distinction lets [[Models Must Remain Correctable]] use [[Map and Territory]] without treating a model as reality.",
    failure_modes: ["Treating a useful representation as an exhaustive duplicate."],
    source_chapters: [1],
  };
  const rootThread = {
    claim_id: "claim-models-must-remain-correctable",
    decoder_role: "root",
    name: "Models Must Remain Correctable",
    snippet: "Useful models remain open to correction.",
    question: "Why must a useful model remain open to correction?",
    claim: "Models help only while people remember their limits.",
    strands: ["quantum physics", "Popperian epistemology"],
    parent: null,
    children: [],
    points: [
      {
        kind: "premise",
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
      },
      {
        kind: "mechanism",
        label: "Selection creates blind spots",
        concept_links: ["Map and Territory"],
        text: "Selective representation helps reasoning by excluding detail, which also creates blind spots.",
        quote: "Every useful model leaves something out.",
        chapter_ref: "Chapter 1: Representation, on necessary omission",
        source: {
          file: "book_001.md",
          chapter_index: 1,
          section: "Omission",
          quote: "Every useful model leaves something out.",
          quote_sha256: "b".repeat(64),
        },
      },
      {
        kind: "evidence",
        label: "The warning exposes category error",
        concept_links: ["Map and Territory"],
        text: "The warning shows how a partial representation can be mistaken for reality.",
        quote: "The map is not the territory.",
        chapter_ref: "Chapter 1: Representation, on the central distinction",
        source: {
          file: "book_001.md",
          chapter_index: 1,
          section: "Representation",
          quote: "The map is not the territory.",
          quote_sha256: "a".repeat(64),
        },
      },
      {
        kind: "inference",
        label: "Partiality requires correction",
        concept_links: ["Map and Territory"],
        text: "Because omissions can become material, model use must preserve a route for correction.",
        quote: "Every useful model leaves something out.",
        chapter_ref: "Chapter 1: Representation, on necessary omission",
        source: {
          file: "book_001.md",
          chapter_index: 1,
          section: "Omission",
          quote: "Every useful model leaves something out.",
          quote_sha256: "b".repeat(64),
        },
      },
    ],
    concrete_anchors: [{
      label: "The map warning",
      explanation: "The aphorism isolates the category error that makes a representation appear complete.",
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
      label: "Necessary omission",
      explanation: "The example identifies omission as both the source of usefulness and the reason correction remains necessary.",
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
    qualification: "Correction does not make a model useless; it preserves usefulness by limiting what the model claims.",
    consequence: "Model users must compare predictions with reality and revise the representation when omitted structure matters.",
    link_roles: [{
      target: "Map and Territory",
      role: "prerequisite",
      explanation: "The concept supplies the distinction on which the corrective argument depends.",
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
      language: "en",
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
  assert.match(concept, /concept_id: "concept-map-and-territory"/);
  assert.match(concept, /decoder_role: "central"/);
  assert.match(concept, /## Examples in the Book/);
  assert.match(concept, /\*\*The map warning\*\*/);
  assert.match(concept, /> The map is not the territory\./);
  assert.match(concept, /## Boundaries and Common Confusions/);
  assert.match(concept, /Model Error/);
  assert.match(concept, /## Failure Modes/);
  assert.match(concept, /## Why the Book Needs It/);
  assert.match(concept, /on the central distinction/);
  assert.match(concept, /on necessary omission/);

  const thread = readFileSync(
    join(f.bookDir, "notes", "threads", "Models Must Remain Correctable.md"),
    "utf8",
  );
  assert.match(thread, /claim_id: "claim-models-must-remain-correctable"/);
  assert.match(thread, /decoder_role: "root"/);
  assert.match(thread, /\*\*Question:\*\* Why must a useful model remain open to correction\?/);
  assert.match(thread, /## How the Argument Works/);
  assert.match(thread, /1\. \*\*Premise — Representations remain partial\*\*/);
  assert.match(
    thread,
    /strands: \["quantum physics", "Popperian epistemology"\]/,
  );
  assert.match(thread, /\[\[Map and Territory\]\] —/);
  assert.match(thread, /> The map is not the territory\./);
  assert.match(thread, /## Evidence and Cases/);
  assert.match(thread, /The aphorism isolates the category error/);
  assert.match(thread, /## Limits and Counterpressure/);
  assert.match(thread, /## What Follows/);
  assert.match(thread, /## Connections/);
  assert.match(thread, /\[\[Map and Territory\]\] \(prerequisite\)/);
  assert.doesNotMatch(thread, /1\. Models help/);

  const welcome = readFileSync(join(f.bookDir, "notes", "Welcome.md"), "utf8");
  assert.match(welcome, /\*\*Core thesis\*\*/);
  assert.match(welcome, /\[\[Models Must Remain Correctable\]\]/);
  // The entry page names the author, under the title and in the snippet, so a
  // reader landing on Welcome knows whose book this is without opening About.
  assert.match(welcome, /^# .+\n\n\*.+\*$/m);
  assert.match(welcome, /^snippet: "Entry point to .+ by .+"$/m);

  const about = readFileSync(join(f.bookDir, "notes", "About.md"), "utf8");
  assert.match(about, /Completely rewritten from the original Markdown source/);
  assert.match(about, /\[\[Map and Territory\]\]/);
  assert.match(about, /\[\[Models Must Remain Correctable\]\]/);

  assert.equal(
    readFileSync(join(f.bookDir, "notes", "source", "chapter.md"), "utf8"),
    "private source",
  );
});

test("renders configured About source coverage in navigation frontmatter", () => {
  const f = fixture();
  f.config.about.source_chapters = [1, 2];
  writeFileSync(f.configPath, `${JSON.stringify(f.config, null, 2)}\n`);

  const result = run(f.configPath);

  assert.equal(result.status, 0, result.stderr);
  assert.match(
    readFileSync(join(f.bookDir, "notes", "About.md"), "utf8"),
    /source_chapter: \[1, 2\]/,
  );
});

test("merges canonical strands when a thread spans section records", () => {
  const f = fixture();
  const secondSection = {
    concepts: [],
    threads: [{
      ...structuredClone(f.section.threads[0]),
      strands: ["universal computation"],
    }],
  };
  writeFileSync(
    join(f.config.sectionsDir, "02-section.json"),
    `${JSON.stringify(secondSection, null, 2)}\n`,
  );

  const result = run(f.configPath);
  assert.equal(result.status, 0, result.stderr);
  const thread = readFileSync(
    join(f.bookDir, "notes", "threads", "Models Must Remain Correctable.md"),
    "utf8",
  );
  assert.match(
    thread,
    /strands: \["quantum physics", "Popperian epistemology", "universal computation"\]/,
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

test("emits localized image figures at stable concept and thread placements", () => {
  const f = fixture();
  const baseImage = {
    asset: "chapter 01/model (detail).png",
    alt: { en: "A model omits details found in the territory" },
    caption: { en: "A visual comparison of representation and reality." },
    kind: "editorial-diagram",
    provenance: "Created for this Infinity Notes edition",
    rights: "Copyright the edition author; licensed for publication",
  };
  f.section.concepts[0].images = [
    { ...structuredClone(baseImage), placement: "after-synthesis" },
    {
      ...structuredClone(baseImage),
      asset: "chapter-01/source.png",
      kind: "source-figure",
      placement: "after-key-examples",
      alt: { en: "The original source figure labels model and territory" },
    },
  ];
  f.section.threads[0].images = [{
    ...structuredClone(baseImage),
    asset: "chapter-01/argument.png",
    placement: "after-argument",
  }];
  writeFileSync(f.sectionPath, `${JSON.stringify(f.section, null, 2)}\n`);

  const first = run(f.configPath);
  assert.equal(first.status, 0, first.stderr);
  const conceptPath = join(
    f.bookDir,
    "notes",
    "concepts",
    "Map and Territory.md",
  );
  const concept = readFileSync(conceptPath, "utf8");
  const synthesisFigure = concept.indexOf(
    '![A model omits details found in the territory](assets/chapter%2001/model%20%28detail%29.png "A visual comparison of representation and reality.")',
  );
  assert.ok(synthesisFigure > concept.indexOf("A map is a selective representation"));
  assert.ok(synthesisFigure < concept.indexOf("## Examples in the Book"));
  const sourceFigure = concept.indexOf("assets/chapter-01/source.png");
  assert.ok(sourceFigure > concept.indexOf("**Models omit detail**"));
  assert.ok(sourceFigure < concept.indexOf("## Boundaries and Common Confusions"));
  assert.match(concept, /Editorial diagram — A visual comparison/);
  assert.match(concept, /Provenance: Created for this Infinity Notes edition/);
  assert.match(concept, /Rights: Copyright the edition author/);

  const threadPath = join(
    f.bookDir,
    "notes",
    "threads",
    "Models Must Remain Correctable.md",
  );
  const thread = readFileSync(threadPath, "utf8");
  assert.ok(thread.indexOf("assets/chapter-01/argument.png") > thread.indexOf("1. **"));
  assert.ok(thread.indexOf("assets/chapter-01/argument.png") < thread.indexOf("## Source References"));

  const firstConcept = readFileSync(conceptPath, "utf8");
  const firstThread = readFileSync(threadPath, "utf8");
  const second = run(f.configPath);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(conceptPath, "utf8"), firstConcept);
  assert.equal(readFileSync(threadPath, "utf8"), firstThread);
});

test("rejects unsafe or untranslated image records before replacing output", () => {
  for (const mutate of [
    (image) => { image.asset = "../escape.png"; },
    (image) => { delete image.alt.en; },
    (image) => { delete image.caption.en; },
  ]) {
    const f = fixture();
    const existing = join(f.bookDir, "notes", "concepts", "Existing.md");
    mkdirSync(join(f.bookDir, "notes", "concepts"), { recursive: true });
    writeFileSync(existing, "keep me");
    const image = {
      asset: "figure.png",
      alt: { en: "A useful description of the book figure" },
      caption: { en: "A useful localized caption." },
      placement: "after-synthesis",
      kind: "source-figure",
      provenance: "Original book",
      rights: "Permission documented",
    };
    mutate(image);
    f.section.concepts[0].images = [image];
    writeFileSync(f.sectionPath, `${JSON.stringify(f.section, null, 2)}\n`);

    const result = run(f.configPath);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /image/i);
    assert.equal(readFileSync(existing, "utf8"), "keep me");
  }
});

test("escapes Markdown punctuation in figures and emits parseable metadata", () => {
  const f = fixture();
  f.section.concepts[0].images = [{
    asset: "figure.png",
    alt: { en: "A [model] contrasts (selected) territory" },
    caption: { en: 'A *selected* view [with context] and "labels".' },
    placement: "after-synthesis",
    kind: "editorial-diagram",
    provenance: "Edition [diagram] *team*",
    rights: "Licensed (print and web) *edition*",
  }];
  writeFileSync(f.sectionPath, `${JSON.stringify(f.section, null, 2)}\n`);

  const result = run(f.configPath);
  assert.equal(result.status, 0, result.stderr);
  const markdown = readFileSync(
    join(f.bookDir, "notes", "concepts", "Map and Territory.md"),
    "utf8",
  );
  assert.match(markdown, /<!-- infinity-image-meta:[A-Za-z0-9_-]+ -->/);
  assert.match(
    markdown,
    /!\[A \\\[model\\\] contrasts \\\(selected\\\) territory\]/,
  );
  assert.match(markdown, /A \\\*selected\\\* view \\\[with context\\\]/);
  assert.match(markdown, /Provenance: Edition \\\[diagram\\\] \\\*team\\\*/);
});

test("rejects multiline figure text before replacing generated notes", () => {
  for (const field of ["alt", "caption", "provenance", "rights"]) {
    const f = fixture();
    const existing = join(f.bookDir, "notes", "concepts", "Existing.md");
    mkdirSync(join(f.bookDir, "notes", "concepts"), { recursive: true });
    writeFileSync(existing, "keep me");
    const image = {
      asset: "figure.png",
      alt: { en: "A useful description of the figure" },
      caption: { en: "A useful localized caption." },
      placement: "after-synthesis",
      kind: "source-figure",
      provenance: "Original book",
      rights: "Permission documented",
    };
    if (field === "alt" || field === "caption") {
      image[field].en += "\nInjected Markdown";
    } else {
      image[field] += "\nInjected Markdown";
    }
    f.section.concepts[0].images = [image];
    writeFileSync(f.sectionPath, `${JSON.stringify(f.section, null, 2)}\n`);

    const result = run(f.configPath);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /multiline image text/i);
    assert.equal(readFileSync(existing, "utf8"), "keep me");
  }
});

function transactionFixture() {
  const root = mkdtempSync(join(tmpdir(), "gen-book-transaction-"));
  const bookDir = join(root, "book");
  const stagingRoot = join(root, "staging");
  writeFileSync(join(root, ".keep"), "");
  mkdirSync(join(bookDir, "notes", "concepts"), { recursive: true });
  mkdirSync(join(stagingRoot, "notes", "concepts"), { recursive: true });
  writeFileSync(join(bookDir, "notes", "concepts", "Old.md"), "old notes");
  writeFileSync(join(bookDir, "meta.json"), "old meta");
  writeFileSync(join(stagingRoot, "notes", "concepts", "New.md"), "new notes");
  writeFileSync(join(stagingRoot, "meta.json"), "new meta");
  return { root, bookDir, stagingRoot };
}

function failRenameAt(callToFail, code = "EIO") {
  let calls = 0;
  return (source, target) => {
    calls += 1;
    if (calls === callToFail) {
      const error = new Error(`injected rename failure ${callToFail}`);
      error.code = code;
      throw error;
    }
    renameSync(source, target);
  };
}

function assertOldGenerationPreserved(f) {
  assert.equal(
    readFileSync(join(f.bookDir, "notes", "concepts", "Old.md"), "utf8"),
    "old notes",
  );
  assert.equal(readFileSync(join(f.bookDir, "meta.json"), "utf8"), "old meta");
  assert.equal(existsSync(join(f.bookDir, "notes", "concepts", "New.md")), false);
}

test("rolls back the entire generated set when commit fails mid-replacement", () => {
  const f = transactionFixture();
  assert.throws(
    () => commitGeneratedTree(f.bookDir, f.stagingRoot, {
      rename: failRenameAt(4),
    }),
    /injected rename failure/,
  );
  assertOldGenerationPreserved(f);
});

test("rolls back on a cross-device-like staged rename error", () => {
  const f = transactionFixture();
  assert.throws(
    () => commitGeneratedTree(f.bookDir, f.stagingRoot, {
      rename: failRenameAt(3, "EXDEV"),
    }),
    /injected rename failure/,
  );
  assertOldGenerationPreserved(f);
});

test("preserves and reports the backup when rollback restore renames fail", () => {
  const f = transactionFixture();
  let calls = 0;
  const rename = (source, target) => {
    calls += 1;
    if (calls === 4) {
      const error = new Error("injected commit failure");
      error.code = "EIO";
      throw error;
    }
    if (source.includes("-rewrite-backup-")) {
      const error = new Error("persistent restore failure");
      error.code = "EACCES";
      throw error;
    }
    renameSync(source, target);
  };

  assert.throws(
    () => commitGeneratedTree(f.bookDir, f.stagingRoot, { rename }),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.match(error.message, /backup preserved at:/i);
      return true;
    },
  );

  const backups = readdirSync(f.root)
    .filter((entry) => entry.startsWith(".book-rewrite-backup-"));
  assert.equal(backups.length, 1);
  const backupRoot = join(f.root, backups[0]);
  assert.equal(
    readFileSync(join(backupRoot, "notes", "concepts", "Old.md"), "utf8"),
    "old notes",
  );
  assert.equal(readFileSync(join(backupRoot, "meta.json"), "utf8"), "old meta");
});

test("reports committed output separately when backup cleanup fails", () => {
  const f = transactionFixture();
  const remove = (target, options) => {
    if (target.includes("-rewrite-backup-")) {
      const error = new Error("persistent cleanup failure");
      error.code = "EACCES";
      throw error;
    }
    rmSync(target, options);
  };

  const result = commitGeneratedTree(f.bookDir, f.stagingRoot, { remove });
  assert.equal(result.status, "committed_with_backup_cleanup_warning");
  assert.match(result.warning, /output was committed/i);
  assert.match(result.warning, /backup cleanup failed/i);
  assert.ok(result.backup_path.includes("-rewrite-backup-"));
  assert.equal(
    readFileSync(join(f.bookDir, "notes", "concepts", "New.md"), "utf8"),
    "new notes",
  );
  assert.equal(readFileSync(join(f.bookDir, "meta.json"), "utf8"), "new meta");
  assert.equal(
    readFileSync(
      join(result.backup_path, "notes", "concepts", "Old.md"),
      "utf8",
    ),
    "old notes",
  );
});

test("a book that names no contributor renders exactly as it does today", () => {
  const f = fixture();
  const before = run(f.configPath);
  assert.equal(before.status, 0, before.stderr);
  const welcome = readFileSync(join(f.bookDir, "notes", "Welcome.md"), "utf8");
  const about = readFileSync(join(f.bookDir, "notes", "About.md"), "utf8");

  // The credit is additive. Every book in the corpus declares no contributors, so none of
  // their rendered bytes may move — the deterministic-render gate would fail every one.
  assert.doesNotMatch(welcome, /Notes by/);
  assert.doesNotMatch(about, /## Contributors/);
  // The author's byline is still the only line under the title.
  assert.match(welcome, /^# Book\n\n\*Author\*\n/m);
});

test("a declared contributor is credited beneath the book's author, never in place of it", () => {
  const f = fixture();
  const config = JSON.parse(readFileSync(f.configPath, "utf8"));
  config.meta.contributors = [
    {name: "Jane Doe", role: "notes"},
    {name: "Sam Lee", role: "notes"},
  ];
  writeFileSync(f.configPath, `${JSON.stringify(config, null, 2)}\n`);

  const result = run(f.configPath);
  assert.equal(result.status, 0, result.stderr);
  const welcome = readFileSync(join(f.bookDir, "notes", "Welcome.md"), "utf8");
  const about = readFileSync(join(f.bookDir, "notes", "About.md"), "utf8");

  // Author first, then who wrote the notes: two distinct lines, in that order, so the
  // book's author can never be read as the note writer.
  assert.match(welcome, /^# Book\n\n\*Author\*\n\n\*Notes by Jane Doe and Sam Lee\*\n/m);
  // The snippet still names the book's author, not the contributor.
  assert.match(welcome, /^snippet: "Entry point to Book by Author"$/m);
  assert.match(about, /## Contributors\n\n- Jane Doe — notes\n- Sam Lee — notes/);
});
