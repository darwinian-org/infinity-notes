import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { PARITY_HEADINGS } from "./validate-bilingual.mjs";
import { requiredHeadings } from "./validate-notes.mjs";


const script = new URL("./validate-bilingual.mjs", import.meta.url).pathname;

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function frontmatter({ title, type, parent, chapters = [] }) {
  return `---
title: "${title}"
${type ? `type: "${type}"\n` : ""}${parent ? `parent: "${parent}"\n` : ""}source_chapter: [${chapters.join(", ")}]
---
`;
}

function concept(language, {
  title = language === "ko" ? "핵심 개념" : "Core Concept",
  type = "concept",
  chapters = [1],
  links = ["supporting-concept"],
  longBody = false,
  translatedQuote = false,
  evidenceLocator = true,
  omitLocalizedHeading = false,
} = {}) {
  const headings = language === "ko"
    ? {
        examples: omitLocalizedHeading ? "Examples in the Book" : "책 속 사례",
        matters: "책에서의 역할",
        sources: "출처",
      }
    : {
        examples: omitLocalizedHeading ? "책 속 사례" : "Examples in the Book",
        matters: "Why the Book Needs It",
        sources: "Source References",
      };
  const body = longBody
    ? "This deliberately expanded body contains many additional explanatory words. ".repeat(30)
    : language === "ko"
      ? "이 개념은 논증의 핵심 작동 방식을 설명한다."
      : "This concept explains the central mechanism of the argument.";
  const quote = translatedQuote
    ? `\n> This is a translated quotation. *(translation)*\n${
      evidenceLocator ? "\nOriginal-language evidence: chapter-1.md § 원문 절\n" : ""
    }`
    : "";
  return `${frontmatter({ title, type, chapters })}
# ${title}

${body}

## ${headings.examples}

${quote || "A source-grounded example develops the mechanism."}

## ${headings.matters}

The implications connect to ${links.map((link) => `[[${link}]]`).join(" and ")}.

## ${headings.sources}

- Chapter 1 — source evidence
`;
}

function thread(language, {
  title = language === "ko" ? "핵심 논증" : "Core Argument",
  type = "thread",
  parent,
  chapters = [1, 2],
  links = ["core-concept", "supporting-concept"],
  steps = 2,
  omitLocalizedHeading = false,
} = {}) {
  const argumentHeading = language === "ko"
    ? (omitLocalizedHeading ? "How the Argument Works" : "논증의 작동 방식")
    : (omitLocalizedHeading ? "논증의 작동 방식" : "How the Argument Works");
  const sourceHeading = language === "ko" ? "출처" : "Source References";
  const argumentSteps = Array.from({ length: steps }, (_, index) =>
    `${index + 1}. **${language === "ko" ? "단계" : "Step"} ${index + 1}**\n   ${
      links.map((link) => `[[${link}]]`).join(" and ")
    } develop the argument.`
  ).join("\n\n");
  return `${frontmatter({ title, type, parent, chapters })}
# ${title}

The thread reconstructs the book's argument.

## ${argumentHeading}

${argumentSteps}

## ${sourceHeading}

- Chapter 1 — source evidence
`;
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "validate-bilingual-"));
  const sourceNotes = join(root, "ko", "notes");
  const targetNotes = join(root, "en", "notes");
  const report = join(root, "book-build", "bilingual-validation.json");

  for (const notes of [sourceNotes, targetNotes]) {
    write(
      join(notes, "concepts", "supporting-concept.md"),
      concept(notes === sourceNotes ? "ko" : "en", { links: ["core-concept"] }),
    );
  }
  write(join(sourceNotes, "concepts", "core-concept.md"), concept("ko"));
  write(join(targetNotes, "concepts", "core-concept.md"), concept("en"));
  write(join(sourceNotes, "threads", "core-argument.md"), thread("ko"));
  write(join(targetNotes, "threads", "core-argument.md"), thread("en"));

  return { root, sourceNotes, targetNotes, report };
}

function run(f, overrides = {}) {
  return spawnSync(process.execPath, [
    script,
    "--source-language", overrides.sourceLanguage ?? "ko",
    "--source-notes", overrides.sourceNotes ?? f.sourceNotes,
    "--target-language", overrides.targetLanguage ?? "en",
    "--target-notes", overrides.targetNotes ?? f.targetNotes,
    "--report", overrides.report ?? f.report,
  ], { encoding: "utf8" });
}

function reportFor(f) {
  return JSON.parse(readFileSync(f.report, "utf8"));
}

function codes(issues) {
  return issues.map((entry) => entry.code);
}

function figure({
  asset = "chapter-01/diagram.png",
  alt,
  caption,
  placement = "after-synthesis",
  kind = "editorial-diagram",
  provenance = "Created for this edition",
  rights = "Licensed for publication",
} = {}) {
  const metadata = {
    asset,
    placement,
    kind,
    provenance,
    rights,
    alt,
    caption,
  };
  const encoded = Buffer.from(JSON.stringify(metadata)).toString("base64url");
  return `<!-- infinity-image-meta:${encoded} -->
![${alt}](assets/${asset} "${caption}")

*${kind} — ${caption} Provenance: ${provenance}. Rights: ${rights}.*
`;
}

function addPairedFigure(f, overrides = {}) {
  const sourcePath = join(f.sourceNotes, "concepts", "core-concept.md");
  const targetPath = join(f.targetNotes, "concepts", "core-concept.md");
  const sourceFigure = figure({
    alt: "영역보다 단순한 모형을 보여 주는 도식",
    caption: "모형과 영역의 관계.",
    ...overrides.source,
  });
  const targetFigure = figure({
    alt: "A diagram shows a model simpler than its territory",
    caption: "The relationship between model and territory.",
    ...overrides.target,
  });
  write(sourcePath, `${readFileSync(sourcePath, "utf8")}\n${sourceFigure}`);
  write(targetPath, `${readFileSync(targetPath, "utf8")}\n${targetFigure}`);
  const bytes = overrides.sourceBytes ?? Buffer.from("same-image-bytes");
  write(join(f.root, "ko", "assets", "chapter-01", "diagram.png"), bytes);
  write(
    join(f.root, "en", "assets", "chapter-01", "diagram.png"),
    overrides.targetBytes ?? bytes,
  );
  return createHash("sha256").update(bytes).digest("hex");
}

test("writes a passing parity report for structurally equivalent localized trees", () => {
  const f = fixture();
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.equal(report.status, "passed");
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.editorial_sign_off_required, false);
  assert.equal(report.summary.paired_notes, 3);
  assert.equal(report.note_metrics.length, 3);
});

test("accepts localized figure text while enforcing shared image identity", () => {
  const f = fixture();
  const hash = addPairedFigure(f);
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const metric = reportFor(f).note_metrics.find(
    (entry) => entry.slug === "concepts/core-concept",
  );
  assert.equal(metric.source.image_count, 1);
  assert.equal(metric.target.image_count, 1);
  assert.equal(metric.images[0].sha256, hash);
});

test("reports mismatched image asset, kind, placement, provenance, rights, or order", () => {
  for (const [field, value] of [
    ["asset", "chapter-01/other.png"],
    ["kind", "source-figure"],
    ["placement", "after-key-examples"],
    ["provenance", "Different provenance"],
    ["rights", "Different rights"],
  ]) {
    const f = fixture();
    addPairedFigure(f, { target: { [field]: value } });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes("image-parity-mismatch"));
  }

  const ordered = fixture();
  addPairedFigure(ordered);
  const sourcePath = join(ordered.sourceNotes, "concepts", "core-concept.md");
  const targetPath = join(ordered.targetNotes, "concepts", "core-concept.md");
  const secondSource = figure({
    asset: "chapter-02/second.png",
    alt: "두 번째 상세 도식은 논증 순서를 보여 준다",
    caption: "두 번째 도식.",
    placement: "after-key-examples",
    kind: "source-figure",
  });
  const secondTarget = figure({
    asset: "chapter-02/second.png",
    alt: "A second detailed diagram shows the argument order",
    caption: "The second diagram.",
    placement: "after-key-examples",
    kind: "source-figure",
  });
  write(sourcePath, `${readFileSync(sourcePath, "utf8")}\n${secondSource}`);
  write(
    targetPath,
    readFileSync(targetPath, "utf8").replace(
      /<!-- infinity-image-meta:[A-Za-z0-9_-]+ -->[\s\S]*$/,
      `${secondTarget}\n${readFileSync(targetPath, "utf8").match(/<!-- infinity-image-meta:[A-Za-z0-9_-]+ -->[\s\S]*$/)[0]}`,
    ),
  );
  for (const language of ["ko", "en"]) {
    write(
      join(ordered.root, language, "assets", "chapter-02", "second.png"),
      Buffer.from("second-image"),
    );
  }
  const result = run(ordered);
  assert.notEqual(result.status, 0);
  assert.ok(codes(reportFor(ordered).errors).includes("image-parity-mismatch"));
});

test("requires localized figure alt and caption text", () => {
  for (const field of ["alt", "caption"]) {
    const f = fixture();
    addPairedFigure(f, { target: { [field]: "" } });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes("missing-localized-image-text"));
  }
});

test("reports missing or byte-different paired image binaries", () => {
  const different = fixture();
  addPairedFigure(different, { targetBytes: Buffer.from("different-image") });
  assert.notEqual(run(different).status, 0);
  assert.ok(codes(reportFor(different).errors).includes("image-binary-mismatch"));

  const missing = fixture();
  addPairedFigure(missing);
  rmSync(join(missing.root, "en", "assets", "chapter-01", "diagram.png"));
  assert.notEqual(run(missing).status, 0);
  assert.ok(codes(reportFor(missing).errors).includes("missing-image-binary"));
});

test("reconciles metadata comments with adjacent rendered image tokens", () => {
  for (const [mutate, expected] of [
    [
      (content) => content.replace(
        "assets/chapter-01/diagram.png",
        "assets/chapter-01/divergent.png",
      ),
      "rendered-image-metadata-mismatch",
    ],
    [
      (content) => content.replace(
        "![A diagram shows a model simpler than its territory]",
        "![A visibly different localized alt]",
      ),
      "rendered-image-metadata-mismatch",
    ],
    [
      (content) => content.replace(
        ' "The relationship between model and territory.")',
        ' "A different visible caption")',
      ),
      "rendered-image-metadata-mismatch",
    ],
    [
      (content) => content.replace(
        /(-->\n)(!\[A diagram)/,
        "$1Intervening prose.\n\n$2",
      ),
      "image-metadata-adjacency",
    ],
    [
      (content) => content.replace(
        /<!-- infinity-image-meta:[A-Za-z0-9_-]+ -->\n/,
        "",
      ),
      "unpaired-rendered-image",
    ],
  ]) {
    const f = fixture();
    addPairedFigure(f);
    const targetPath = join(f.targetNotes, "concepts", "core-concept.md");
    write(targetPath, mutate(readFileSync(targetPath, "utf8")));

    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.ok(codes(reportFor(f).errors).includes(expected), result.stderr);
  }
});

test("reports a note missing in either language by stable relative slug", () => {
  const f = fixture();
  rmSync(join(f.sourceNotes, "concepts", "supporting-concept.md"));
  write(join(f.targetNotes, "concepts", "target-only.md"), concept("en"));
  write(join(f.sourceNotes, "concepts", "source-only.md"), concept("ko"));

  assert.notEqual(run(f).status, 0);
  const missing = reportFor(f).errors.filter((entry) => entry.code === "missing-note");
  assert.deepEqual(
    missing.map((entry) => [entry.slug, entry.missing_language]).sort(),
    [
      ["concepts/supporting-concept", "ko"],
      ["concepts/target-only", "ko"],
      ["concepts/source-only", "en"],
    ].sort(),
  );
});

test("reports mismatched type, parent, and source chapters", () => {
  const f = fixture();
  write(
    join(f.targetNotes, "threads", "core-argument.md"),
    thread("en", {
      type: "concept",
      parent: "different-parent",
      chapters: [2, 3],
    }),
  );

  assert.notEqual(run(f).status, 0);
  const errorCodes = codes(reportFor(f).errors);
  assert.ok(errorCodes.includes("type-mismatch"));
  assert.ok(errorCodes.includes("parent-mismatch"));
  assert.ok(errorCodes.includes("source-chapter-mismatch"));
});

test("reports mismatched concept and thread link targets", () => {
  const f = fixture();
  write(
    join(f.targetNotes, "concepts", "core-concept.md"),
    concept("en", { links: ["different-concept"] }),
  );
  write(
    join(f.targetNotes, "threads", "core-argument.md"),
    thread("en", { links: ["core-concept", "different-concept"] }),
  );

  assert.notEqual(run(f).status, 0);
  const mismatches = reportFor(f).errors.filter(
    (entry) => entry.code === "link-target-mismatch",
  );
  assert.deepEqual(
    mismatches.map((entry) => entry.slug).sort(),
    ["concepts/core-concept", "threads/core-argument"],
  );
});

test("reports mismatched thread argument-step counts", () => {
  const f = fixture();
  write(join(f.targetNotes, "threads", "core-argument.md"), thread("en", { steps: 1 }));

  assert.notEqual(run(f).status, 0);
  const mismatch = reportFor(f).errors.find(
    (entry) => entry.code === "argument-step-count-mismatch",
  );
  assert.equal(mismatch.slug, "threads/core-argument");
  assert.equal(mismatch.source_count, 2);
  assert.equal(mismatch.target_count, 1);
});

test("counts argument steps only inside the localized argument section", () => {
  const f = fixture();
  const targetPath = join(f.targetNotes, "threads", "core-argument.md");
  write(
    targetPath,
    `${readFileSync(targetPath, "utf8")}\n## Further Reading\n\n1. An ordered bibliography entry.\n`,
  );

  assert.equal(run(f).status, 0);
  assert.ok(
    !codes(reportFor(f).errors).includes("argument-step-count-mismatch"),
  );
});

test("reports missing type-specific localized headings", () => {
  const f = fixture();
  write(
    join(f.sourceNotes, "concepts", "core-concept.md"),
    concept("ko", { omitLocalizedHeading: true }),
  );

  assert.notEqual(run(f).status, 0);
  const missing = reportFor(f).errors.find(
    (entry) => entry.code === "missing-localized-heading",
  );
  assert.equal(missing.language, "ko");
  assert.equal(missing.heading, "책 속 사례");
});

test("warns without failing when paired bodies have a large size ratio", () => {
  const f = fixture();
  write(
    join(f.targetNotes, "concepts", "core-concept.md"),
    concept("en", { longBody: true }),
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.equal(report.status, "passed_with_warnings");
  const warning = report.warnings.find((entry) => entry.code === "body-size-ratio");
  assert.equal(warning.slug, "concepts/core-concept");
  assert.ok(warning.ratio > 2);
});

test("warns when a target localized section covers too few source semantic blocks", () => {
  const f = fixture();
  const sourcePath = join(f.sourceNotes, "concepts", "core-concept.md");
  write(
    sourcePath,
    readFileSync(sourcePath, "utf8").replace(
      "A source-grounded example develops the mechanism.",
      [
        "첫 번째 사례는 개념의 원인이 어떻게 작동하는지 구체적으로 설명한다.",
        "두 번째 사례는 같은 메커니즘이 다른 조건에서 어떻게 달라지는지 보여 준다.",
        "세 번째 사례는 반례를 통해 개념의 적용 한계와 판단 기준을 분명하게 만든다.",
      ].join("\n\n"),
    ),
  );

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const report = reportFor(f);
  assert.equal(report.status, "passed_with_warnings");
  assert.equal(report.editorial_sign_off_required, true);
  assert.ok(!codes(report.warnings).includes("body-size-ratio"));
  const warning = report.warnings.find(
    (entry) => entry.code === "semantic-section-coverage",
  );
  assert.equal(warning.slug, "concepts/core-concept");
  assert.equal(warning.section, "examples");
  assert.equal(warning.source_blocks, 3);
  assert.equal(warning.target_blocks, 1);
  assert.ok(warning.target_coverage_ratio < 0.6);
});

test("reports a translated quote without its original-language evidence locator", () => {
  const f = fixture();
  write(
    join(f.targetNotes, "concepts", "core-concept.md"),
    concept("en", { translatedQuote: true, evidenceLocator: false }),
  );

  assert.notEqual(run(f).status, 0);
  const error = reportFor(f).errors.find(
    (entry) => entry.code === "missing-original-evidence-locator",
  );
  assert.equal(error.slug, "concepts/core-concept");
  assert.equal(error.language, "en");
});

test("recognizes a translation label immediately after a block quotation", () => {
  const f = fixture();
  const path = join(f.targetNotes, "concepts", "core-concept.md");
  write(
    path,
    concept("en").replace(
      "A source-grounded example develops the mechanism.",
      "> This is translated source prose.\n\n*Translation from the Korean original.*",
    ),
  );

  assert.notEqual(run(f).status, 0);
  assert.ok(
    codes(reportFor(f).errors).includes("missing-original-evidence-locator"),
  );
});

test("accepts a translated quote with an explicit original-language locator", () => {
  const f = fixture();
  write(
    join(f.targetNotes, "concepts", "core-concept.md"),
    concept("en", { translatedQuote: true, evidenceLocator: true }),
  );

  assert.equal(run(f).status, 0);
  assert.ok(!codes(reportFor(f).errors).includes("missing-original-evidence-locator"));
});

test("rejects incomplete CLI arguments without writing a report", () => {
  const f = fixture();
  const result = spawnSync(process.execPath, [
    script,
    "--source-language", "ko",
  ], { encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing required option --source-notes/i);
});

test("rejects either missing note root without writing a report", () => {
  for (const side of ["source", "target"]) {
    const f = fixture();
    const missing = join(f.root, `${side}-missing`, "notes");
    const result = run(f, {
      [`${side}Notes`]: missing,
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`${side} note root does not exist`, "i"));
    assert.equal(existsSync(f.report), false);
  }
});

test("rejects either note root when it is not a directory", () => {
  for (const side of ["source", "target"]) {
    const f = fixture();
    const file = join(f.root, `${side}-notes.txt`);
    write(file, "not a note directory");
    const result = run(f, {
      [`${side}Notes`]: file,
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`${side} note root is not a directory`, "i"));
    assert.equal(existsSync(f.report), false);
  }
});

test("rejects either note tree when it contains no Markdown notes", () => {
  for (const side of ["source", "target"]) {
    const f = fixture();
    const emptyNotes = join(f.root, `${side}-empty`, "notes");
    mkdirSync(emptyNotes, { recursive: true });
    write(join(emptyNotes, "README.txt"), "not Markdown");
    const result = run(f, {
      [`${side}Notes`]: emptyNotes,
    });

    assert.notEqual(result.status, 0);
    assert.match(
      result.stderr,
      new RegExp(`${side} note root contains no Markdown notes`, "i"),
    );
    assert.equal(existsSync(f.report), false);
  }
});

test("rejects source and target note roots that resolve to the same path", () => {
  const f = fixture();
  const result = run(f, { targetNotes: join(f.sourceNotes, ".") });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source and target note roots must differ/i);
  assert.equal(existsSync(f.report), false);
});

test("rejects source and target language identifiers that are equivalent", () => {
  const f = fixture();
  const result = run(f, { sourceLanguage: "KO", targetLanguage: "ko" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source and target language identifiers must differ/i);
  assert.equal(existsSync(f.report), false);
});

test("leaves an existing report untouched when an input invariant fails", () => {
  const f = fixture();
  write(f.report, "previous validated report\n");
  const result = run(f, {
    targetNotes: join(f.root, "missing-target", "notes"),
  });

  assert.notEqual(result.status, 0);
  assert.equal(readFileSync(f.report, "utf8"), "previous validated report\n");
});

test("bilingual parity headings are a subset of the canonical validate-notes headings", () => {
  for (const language of ["en", "ko"]) {
    for (const type of ["concept", "thread"]) {
      const canonical = requiredHeadings(language, type);
      for (const heading of PARITY_HEADINGS[language][type]) {
        assert.ok(canonical.includes(heading), `${language} ${type} "${heading}" must be a canonical required heading`);
      }
    }
  }
});
