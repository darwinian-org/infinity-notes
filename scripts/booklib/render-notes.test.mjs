import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const booklibDirectory = dirname(fileURLToPath(import.meta.url));
const script = join(booklibDirectory, "render-notes.mjs");
const linkCheckScript = join(booklibDirectory, "link-check.mjs");
const { renderNotes, stageGeneration } = await import("./render-notes.mjs");

function quoteHash(value) {
  return createHash("sha256")
    .update(value.replace(/\r\n?/g, "\n").replace(/\s+/gu, " ").trim())
    .digest("hex");
}

function pngBytes() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mNk+M/wHwAF/gL+WnY4WQAAAABJRU5ErkJggg==",
    "base64",
  );
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "booklib-render-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const sections = join(build, "sections");
  const sourceRoot = join(build, "source-private");
  const inventoryAssets = join(build, "image-inventory");
  const publicAssets = join(book, "assets");
  mkdirSync(sections, { recursive: true });
  mkdirSync(sourceRoot, { recursive: true });
  mkdirSync(inventoryAssets, { recursive: true });
  mkdirSync(publicAssets, { recursive: true });

  const sourceFile = "book_001_chapter.md";
  const quote = `Choose one of two guardrails:

* Pair the goal with a counter-metric.
* Stop when the cost exceeds the benefit.`;
  writeFileSync(
    join(sourceRoot, sourceFile),
    `---\ntitle: Guardrails\nchapter_index: 1\n---\n\n# Guardrails\n\n${quote}\n`,
  );
  const sourceManifest = join(build, "source-manifest.json");
  writeJson(sourceManifest, {
    schema_version: 1,
    source_root: sourceRoot,
    files: [{
      path: sourceFile,
      chapter_index: 1,
      title: "Guardrails",
      classification: "substantive",
    }],
  });

  const image = "guardrails.png";
  const bytes = pngBytes();
  writeFileSync(join(inventoryAssets, image), bytes);
  writeFileSync(join(publicAssets, image), bytes);
  const imageHash = createHash("sha256").update(bytes).digest("hex");
  const imageManifest = join(build, "image-manifest.json");
  const imageProvenance = "Diagram created for this Infinity Notes edition";
  const imageRights = "Copyright the edition author; licensed for publication";
  writeJson(imageManifest, {
    schema_version: 1,
    asset_root: inventoryAssets,
    files: [{
      path: image,
      publishable: true,
      sha256: imageHash,
      bytes: bytes.length,
      mime: "image/png",
      width: 1,
      height: 1,
      provenance: imageProvenance,
      rights: imageRights,
    }],
  });

  const evidence = {
    file: sourceFile,
    chapter_index: 1,
    section: "Guardrails",
    quote,
    quote_sha256: quoteHash(quote),
  };
  const imageRecord = {
    asset: image,
    alt: { en: "Two guardrails constrain an otherwise open-ended goal" },
    caption: { en: "A compact comparison of counter-metrics and stopping rules." },
    placement: "after-synthesis",
    kind: "editorial-diagram",
    provenance: imageProvenance,
    rights: imageRights,
  };
  const concept = {
    concept_id: "concept-guardrail-design",
    decoder_role: "supporting",
    name: "Guardrail Design",
    snippet: "Guardrails preserve what a metric would otherwise sacrifice.",
    definition: "A guardrail is an explicit constraint placed beside an optimizing goal.",
    operation: "It makes [[Guardrail Design|trade-offs]] visible before optimization hides them.",
    boundaries: [{
      neighbor: "Goal Setting",
      positive_distinction: "Guardrail design specifies what optimization must preserve or stop doing.",
      negative_distinction: "Goal setting specifies the target to pursue, not the constraint on pursuit.",
    }],
    key_examples: [{
      label: "Two practical guardrails",
      setup: "The source presents the alternatives as an actionable list.",
      quote,
      chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
      source: structuredClone(evidence),
    }],
    book_role: "[[Guardrail Design|Constraints]] explain why [[Goals Need Explicit Guardrails]] before measurement begins.",
    failure_modes: ["Naming a value without defining a counter-metric or stopping rule."],
    source_chapters: [1],
    images: [imageRecord],
  };
  const thread = {
    claim_id: "claim-goals-need-explicit-guardrails",
    decoder_role: "root",
    name: "Goals Need Explicit Guardrails",
    snippet: "A goal becomes safer when its non-goals are made explicit.",
    question: "Why should guardrails be selected before optimization begins?",
    claim: "Choose guardrails before a metric begins to optimize behavior.",
    parent: null,
    children: [],
    points: [
      {
        kind: "premise",
        label: "Choose the constraint in advance",
        concept_links: ["Guardrail Design"],
        text: "[[Guardrail Design|Explicit constraints]] bound optimization.",
        quote,
        chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
        source: structuredClone(evidence),
      },
      {
        kind: "mechanism",
        label: "Counter-metrics expose sacrifice",
        concept_links: ["Guardrail Design"],
        text: "[[Guardrail Design|A counter-metric]] reveals the value that an optimizing target would otherwise consume.",
        quote,
        chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
        source: structuredClone(evidence),
      },
      {
        kind: "evidence",
        label: "Two forms cover value and cost",
        concept_links: ["Guardrail Design"],
        text: "The paired [[Guardrail Design|examples]] constrain optimization through a protected outcome or a stopping cost.",
        quote,
        chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
        source: structuredClone(evidence),
      },
      {
        kind: "inference",
        label: "Prior commitment preserves correction",
        concept_links: ["Guardrail Design"],
        text: "Selecting [[Guardrail Design|the constraint]] first prevents the optimized metric from redefining success after harm appears.",
        quote,
        chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
        source: structuredClone(evidence),
      },
    ],
    concrete_anchors: [{
      label: "Counter-metric",
      explanation: "The first alternative preserves a competing value while the primary metric improves.",
      quote,
      chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
      source: structuredClone(evidence),
    }, {
      label: "Stopping rule",
      explanation: "The second alternative turns excess cost into an explicit reason to stop optimizing.",
      quote,
      chapter_ref: "Chapter 1: Guardrails, on counter-metrics and stopping rules",
      source: structuredClone(evidence),
    }],
    qualification: "A guardrail cannot anticipate every cost, so it complements rather than replaces ongoing observation.",
    consequence: "Teams must select protected values and stopping conditions before the target metric begins steering behavior.",
    link_roles: [{
      target: "Guardrail Design",
      role: "prerequisite",
      explanation: "The concept supplies the constraint mechanism used by the argument.",
    }],
    source_chapters: [1],
  };
  const sectionPath = join(sections, "01-guardrails.json");
  writeJson(sectionPath, { concepts: [concept], threads: [thread] });

  const report = join(build, "validation-report.json");
  const config = {
    meta: {
      id: "fixture-book",
      title: "Fixture Book",
      authors: ["Author"],
      description: "A deterministic compatibility fixture.",
      language: "en",
    },
    bookDir: book,
    sectionsDir: sections,
    source_manifest: sourceManifest,
    image_manifest: imageManifest,
    validation_report: report,
    root_thread: thread.name,
    welcome: {
      summary: [
        "This edition reconstructs the source's argument about guardrails.",
        "Each note keeps its evidence and editorial links visible.",
      ],
      reading_paths: [{
        label: "Core argument",
        items: [{
          thread: thread.name,
          description: thread.claim,
        }],
      }],
    },
    about: {
      source_citation: "*Fixture Book* by Author.",
      method: "Rewritten from a frozen source with exact evidence records.",
    },
  };
  const configPath = join(build, "book-config.json");
  writeJson(configPath, config);

  return {
    book,
    concept,
    config,
    configPath,
    report,
    root,
    sectionPath,
    thread,
  };
}

function run(book) {
  return spawnSync(process.execPath, [script, book], { encoding: "utf8" });
}

test("renders current rich records only after section and note validation", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));

  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);

  const concept = readFileSync(
    join(f.book, "notes", "concepts", "Guardrail Design.md"),
    "utf8",
  );
  const thread = readFileSync(
    join(f.book, "notes", "threads", "Goals Need Explicit Guardrails.md"),
    "utf8",
  );
  assert.match(concept, /A guardrail is an explicit constraint/);
  assert.match(concept, /<!-- infinity-image-meta:[A-Za-z0-9_-]+ -->/);
  assert.match(concept, /assets\/guardrails\.png/);
  assert.match(concept, /## Examples in the Book/);
  assert.match(concept, /## Boundaries and Common Confusions/);
  assert.match(thread, /## How the Argument Works/);
  assert.match(thread, /## Evidence and Cases/);
  assert.match(thread, /\[\[Guardrail Design\|Explicit constraints\]\]/);
  assert.match(
    thread,
    /   > Choose one of two guardrails:\n   >\n   > \* Pair the goal with a counter-metric\.\n   > \* Stop when the cost exceeds the benefit\.\n   >\n   > — Chapter 1: Guardrails, on counter-metrics and stopping rules/,
  );

  const report = JSON.parse(readFileSync(f.report, "utf8"));
  assert.equal(report.status, "passed");
  assert.deepEqual(report.link_counts, {
    total: report.link_counts.total,
    resolved: report.link_counts.total,
    unresolved: 0,
  });
  assert.equal(report.image_counts.unresolved, 0);
  assert.equal(report.source_coverage.percent, 100);

  const linkCheck = spawnSync(
    process.execPath,
    [linkCheckScript, f.book],
    { encoding: "utf8" },
  );
  assert.equal(linkCheck.status, 0, linkCheck.stderr);
  assert.match(linkCheck.stdout, /resolved.*unresolved:0/i);
});

test("stages deterministic rendering entirely inside the assigned canonical book root", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const staged = stageGeneration(f.book);
  try {
    for (const directory of [staged.stagingBook, staged.rendererInput]) {
      const local = relative(f.book, directory);
      assert.ok(local && local !== ".." && !local.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`));
    }
  } finally {
    rmSync(staged.stagingBook, {recursive: true, force: true});
    rmSync(staged.rendererInput, {recursive: true, force: true});
  }
});

test("accepts a separate derived render config without modifying canonical book-config", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const derivedConfig = join(f.book, "book-build", "authoring-config.json");
  writeJson(derivedConfig, f.config);
  writeJson(f.configPath, { canonical: true });

  const result = spawnSync(
    process.execPath,
    [script, f.book, "--config", derivedConfig],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(f.configPath, "utf8")), { canonical: true });
});

test("fails closed on rich evidence drift before replacing existing notes", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  mkdirSync(join(f.book, "notes"), { recursive: true });
  writeFileSync(join(f.book, "notes", "Welcome.md"), "existing generation\n");
  const section = JSON.parse(readFileSync(f.sectionPath, "utf8"));
  section.threads[0].points[0].source.quote_sha256 = "0".repeat(64);
  writeJson(f.sectionPath, section);

  const result = run(f.book);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /section validation failed/i);
  assert.match(result.stderr, /quote_sha256 mismatch/i);
  assert.equal(
    readFileSync(join(f.book, "notes", "Welcome.md"), "utf8"),
    "existing generation\n",
  );
});

test("allows one canonical note to accumulate evidence across section records", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const section = JSON.parse(readFileSync(f.sectionPath, "utf8"));
  writeJson(
    join(f.config.sectionsDir, "02-more-evidence.json"),
    structuredClone(section),
  );

  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 concepts and 1 threads/i);
});

test("rejects navigation names and portable note-name collisions before rendering", (t) => {
  for (const mutate of [
    (section) => { section.concepts[0].name = "About"; },
    (section) => {
      section.concepts.push({
        ...structuredClone(section.concepts[0]),
        name: "guardrail design",
      });
    },
  ]) {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const section = JSON.parse(readFileSync(f.sectionPath, "utf8"));
    mutate(section);
    writeJson(f.sectionPath, section);

    const result = run(f.book);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /reserved|portable.*collision/i);
    assert.equal(existsSync(join(f.book, "notes")), false);
  }
});

test("rejects traversal and symlinked validation-report targets before rendering", async (t) => {
  const cases = [
    ["outside book-build", (f, config) => {
      config.validation_report = join(f.book, "outside-report.json");
    }, /validation_report.*within book-build/i],
    ["report symlink", (f, config) => {
      const outside = join(f.root, "outside-report.json");
      writeFileSync(outside, "outside\n");
      symlinkSync(outside, f.report);
      config.validation_report = f.report;
    }, /validation_report.*symlink/i],
    ["intermediate symlink", (f, config) => {
      const outside = join(f.root, "outside-directory");
      mkdirSync(outside);
      const linked = join(f.book, "book-build", "linked");
      symlinkSync(outside, linked, "dir");
      config.validation_report = join(linked, "validation-report.json");
    }, /validation_report.*symlink/i],
    ["control-artifact collision", (_f, config) => {
      config.validation_report = config.source_manifest;
    }, /validation_report.*dedicated.*validation-report\.json/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const f = fixture();
      t.after(() => rmSync(f.root, { recursive: true, force: true }));
      const config = JSON.parse(readFileSync(f.configPath, "utf8"));
      update(f, config);
      writeJson(f.configPath, config);

      const result = run(f.book);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.equal(existsSync(join(f.book, "notes")), false);
    });
  }
});

function installOldGeneration(f) {
  mkdirSync(join(f.book, "notes"), { recursive: true });
  writeFileSync(join(f.book, "notes", "Welcome.md"), "old notes\n");
  writeFileSync(join(f.book, "meta.json"), "old meta\n");
  writeFileSync(f.report, "old report\n");
}

function assertOldGeneration(f) {
  assert.equal(readFileSync(join(f.book, "notes", "Welcome.md"), "utf8"), "old notes\n");
  assert.equal(readFileSync(join(f.book, "meta.json"), "utf8"), "old meta\n");
  assert.equal(readFileSync(f.report, "utf8"), "old report\n");
}

function temporaryResidue(f) {
  const bookResidue = readdirSync(f.book).filter((entry) =>
    entry.startsWith(".booklib-stage-") || entry.startsWith(".book-rewrite-backup-")
  );
  const buildResidue = readdirSync(join(f.book, "book-build"))
    .filter((entry) => entry.startsWith(".booklib-sections-"))
    .map((entry) => `book-build/${entry}`);
  return [...bookResidue, ...buildResidue];
}

test("report staging failure leaves the prior generation untouched without residue", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  installOldGeneration(f);

  assert.throws(
    () => renderNotes(f.book, {
      writeReport() {
        throw new Error("injected report staging failure");
      },
    }),
    /injected report staging failure/i,
  );
  assertOldGeneration(f);
  assert.deepEqual(temporaryResidue(f), []);
});

test("report install failure rolls notes, meta, and report back as one generation", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  installOldGeneration(f);

  assert.throws(
    () => renderNotes(f.book, {
      rename(source, target) {
        if (source.endsWith("staged-validation-report.json")) {
          throw new Error("injected report install failure");
        }
        renameSync(source, target);
      },
    }),
    /injected report install failure/i,
  );
  assertOldGeneration(f);
  assert.deepEqual(temporaryResidue(f), []);
});

test("report rollback failure preserves the recovery backup and reports its path", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  installOldGeneration(f);

  assert.throws(
    () => renderNotes(f.book, {
      rename(source, target) {
        if (source.endsWith("staged-validation-report.json")) {
          throw new Error("injected report install failure");
        }
        if (
          source.includes("-rewrite-backup-") &&
          source.endsWith("validation-report.json")
        ) {
          throw new Error("injected report rollback failure");
        }
        renameSync(source, target);
      },
    }),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.match(error.message, /backup preserved at:/i);
      return true;
    },
  );

  const backups = temporaryResidue(f).filter((entry) =>
    entry.startsWith(".book-rewrite-backup-")
  );
  assert.equal(backups.length, 1);
  assert.equal(
    readFileSync(join(f.book, backups[0], "validation-report.json"), "utf8"),
    "old report\n",
  );
});

test("does not restore the obsolete quote-audit runner or its missing dependency", () => {
  const files = existsSync(booklibDirectory)
    ? readdirSync(booklibDirectory).filter((file) => file.endsWith(".mjs"))
    : [];
  assert.equal(files.includes("run-audit.mjs"), false);
  for (const file of files) {
    assert.doesNotMatch(
      readFileSync(join(booklibDirectory, file), "utf8"),
      /audit-quote-integrity\.mjs/,
      `${file} must use the hardened validators instead of the missing audit tool`,
    );
  }
});

test("any render invalidates prior decoder acceptance", () => {
  const f = fixture();
  const reportPath = join(f.book, "book-build", "validation-report.json");
  const first = spawnSync(process.execPath, [script, f.book], { encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  report.decoder_acceptance = {
    rubric_version: 1,
    status: "passed",
    section_records_sha256: "0".repeat(64),
    notes: [],
  };
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  const second = spawnSync(process.execPath, [script, f.book], { encoding: "utf8" });

  assert.equal(second.status, 0, second.stderr);
  const after = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(after.decoder_acceptance, undefined,
    "a fresh render must drop prior decoder acceptance so stale evidence cannot survive");
});
