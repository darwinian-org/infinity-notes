import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
  const secondQuote = "Every useful model leaves something out.";
  writeFileSync(
    join(sourceRoot, sourceFile),
    `---\ntitle: Chapter One\nchapter_index: 1\n---\n\n# Chapter One\n\n${quote}\n\n${secondQuote}\n`,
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
  const secondEvidence = {
    file: sourceFile,
    chapter_index: 1,
    section: "Chapter One",
    quote: secondQuote,
    quote_sha256: quoteHash(secondQuote),
  };
  const section = {
    concepts: [{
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
      synthesis: "[[Map]] differs from [[Territory]] in important ways.",
      key_examples: [{
        label: "The map warning",
        setup: "The source states the distinction directly.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }, {
        label: "Necessary omission",
        setup: "The source explains that usefulness requires selective loss rather than exhaustive duplication.",
        quote: secondQuote,
        chapter_ref: "Chapter 1: Chapter One, on necessary omission",
        source: secondEvidence,
      }],
      book_role: "The distinction lets [[Models Must Remain Correctable]] use [[Map and Territory]] without treating a model as reality.",
      failure_modes: ["Treating a useful representation as an exhaustive duplicate."],
      why_it_matters: "It limits [[Model]] use and encourages [[Error Correction]].",
      source_chapters: [1],
    }],
    threads: [{
      claim_id: "claim-models-must-remain-correctable",
      decoder_role: "root",
      name: "Models Must Remain Correctable",
      snippet: "Models fail when mistaken for reality.",
      question: "Why must a useful model remain open to correction?",
      claim: "Useful models remain open to correction.",
      points: [{
        kind: "premise",
        label: "Representations remain partial",
        concept_links: ["Map and Territory"],
        text: "[[Map and Territory]] explains why every model omits detail.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }, {
        kind: "mechanism",
        label: "Selection creates blind spots",
        concept_links: ["Map and Territory"],
        text: "[[Map and Territory]] makes selection useful by excluding detail, which also creates blind spots.",
        quote: secondQuote,
        chapter_ref: "Chapter 1: Chapter One, on necessary omission",
        source: secondEvidence,
      }, {
        kind: "evidence",
        label: "The warning exposes category error",
        concept_links: ["Map and Territory"],
        text: "[[Map and Territory]] supplies a direct warning against identifying a representation with reality.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }, {
        kind: "inference",
        label: "Correction follows from partiality",
        concept_links: ["Map and Territory"],
        text: "Because [[Map and Territory]] keeps omissions visible, model use must preserve a route for correction.",
        quote: secondQuote,
        chapter_ref: "Chapter 1: Chapter One, on necessary omission",
        source: secondEvidence,
      }],
      concrete_anchors: [{
        label: "The map warning",
        explanation: "The aphorism isolates the category error that makes a partial representation appear complete.",
        quote,
        chapter_ref: "Chapter 1: Chapter One, on representation",
        source: evidence,
      }, {
        label: "Necessary omission",
        explanation: "The second passage identifies omission as the mechanism that makes representation useful and fallible.",
        quote: secondQuote,
        chapter_ref: "Chapter 1: Chapter One, on necessary omission",
        source: secondEvidence,
      }],
      qualification: "Correction does not make a model useless; it preserves usefulness by limiting the claim to what the model represents.",
      consequence: "Model users must compare predictions with reality and revise the representation when omitted structure becomes material.",
      link_roles: [{
        target: "Map and Territory",
        role: "prerequisite",
        explanation: "The concept supplies the distinction on which the corrective argument depends.",
      }],
      source_chapters: [1],
    }],
  };
  writeFileSync(sectionPath, `${JSON.stringify(section, null, 2)}\n`);

  const imageManifestPath = join(root, "image-manifest.json");
  const imageRecord = {
    asset: "chapter-01/diagram.png",
    alt: { en: "A map contrasts a simplified model with its territory" },
    caption: { en: "The chapter's central distinction rendered as a diagram." },
    placement: "after-synthesis",
    kind: "editorial-diagram",
    provenance: "Diagram created for this Infinity Notes edition",
    rights: "Copyright the edition author; licensed for publication",
  };
  writeFileSync(imageManifestPath, `${JSON.stringify({
    schema_version: 1,
    asset_root: join(root, "assets"),
    files: [{
      path: imageRecord.asset,
      sha256: "c".repeat(64),
      bytes: 24,
      mime: "image/png",
      width: 2,
      height: 3,
      provenance: imageRecord.provenance,
      rights: imageRecord.rights,
      publishable: true,
    }],
  }, null, 2)}\n`);

  return {
    imageManifestPath,
    imageRecord,
    manifestPath,
    section,
    sectionPath,
    sectionRoot,
    sourceRoot,
  };
}

function run(f) {
  return spawnSync(
    process.execPath,
    [CLI.pathname, "--manifest", f.manifestPath, "--dir", f.sectionRoot],
    { encoding: "utf8" },
  );
}

function runWithImages(f, language = "en") {
  return spawnSync(
    process.execPath,
    [
      CLI.pathname,
      "--manifest", f.manifestPath,
      "--dir", f.sectionRoot,
      "--image-manifest", f.imageManifestPath,
      "--language", language,
    ],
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

test("runtime validation executes the closed section schema", () => {
  const cases = [
    ["unknown top-level section field", (section) => {
      section.surprise = true;
    }, /schema: .*additional property 'surprise'/],
    ["unknown concept field", (section) => {
      section.concepts[0].mystery = 1;
    }, /schema: .*additional property 'mystery'/],
    ["unknown thread field", (section) => {
      section.threads[0].mystery = 1;
    }, /schema: .*additional property 'mystery'/],
    ["unknown point field", (section) => {
      section.threads[0].points[0].mystery = 1;
    }, /schema: .*additional property 'mystery'/],
    ["unknown evidence field", (section) => {
      section.threads[0].points[0].source.mystery = 1;
    }, /schema: .*additional property 'mystery'/],
  ];
  for (const [label, mutate, expected] of cases) {
    const f = fixture();
    writeSection(f, mutate);
    const result = run(f);
    assert.notEqual(result.status, 0, `${label}: expected validation failure`);
    assert.match(result.stderr, expected, `${label}: unexpected stderr:\n${result.stderr}`);
  }
});

test("shared section validation imposes no universal strand vocabulary", async () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].strands = ["monetary history"];
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);

  const { validateSections } = await import("./validate-sections.mjs");
  const withPolicy = validateSections({
    manifestPath: f.manifestPath,
    sectionDirectory: f.sectionRoot,
    strandPolicy: ["monetary history"],
  });
  assert.deepEqual(withPolicy.errors, []);
  const excludingPolicy = validateSections({
    manifestPath: f.manifestPath,
    sectionDirectory: f.sectionRoot,
    strandPolicy: ["quantum physics"],
  });
  assert.ok(
    excludingPolicy.errors.some((error) => /strand policy/i.test(error)),
    `expected strand-policy error, got: ${excludingPolicy.errors.join("; ")}`,
  );
});

test("library validation accepts an explicit bound source root without persisting it in the manifest", async () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(f.manifestPath, "utf8"));
  delete manifest.source_root;
  writeFileSync(f.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const before = readFileSync(f.manifestPath);
  const {validateSections} = await import("./validate-sections.mjs");
  const result = validateSections({
    manifestPath: f.manifestPath,
    sectionDirectory: f.sectionRoot,
    sourceRoot: f.sourceRoot,
  });
  assert.deepEqual(result.errors, []);
  assert.equal(readFileSync(f.manifestPath).equals(before), true);
});

test("accepts an uppercase canonical claim ID from a legacy or imported ledger", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].claim_id = "B00";
  });

  const result = run(f);

  assert.equal(result.status, 0, result.stderr);
});

test("accepts paraphrase-only evidence with an explicitly empty public quote", () => {
  const f = fixture();
  writeSection(f, (section) => {
    const records = [
      ...section.concepts[0].key_examples,
      ...section.threads[0].points,
      ...section.threads[0].concrete_anchors,
    ];
    for (const record of records) {
      if (record.quote !== "The map is not the territory.") continue;
      record.quote = "";
      record.source = { ...record.source, quote: "" };
      delete record.source.quote_sha256;
    }
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
});

test("rejects math trapped in code spans across prose-bearing decoder fields", () => {
  const mutations = [
    ["concept definition", (section) => { section.concepts[0].definition = "The relation \`$x^2$\` is formal."; }],
    ["concept operation", (section) => { section.concepts[0].operation = "The mechanism is \`P(D\\mid H)\`."; }],
    ["thread claim", (section) => { section.threads[0].claim = "The relation \`$x^2$\` explains the claim."; }],
    ["thread point", (section) => { section.threads[0].points[0].text = "[[Map and Territory]] uses \`$x^2$\`."; }],
    ["thread anchor", (section) => { section.threads[0].concrete_anchors[0].explanation = "The case shows \`$x^2$\`."; }],
  ];

  for (const [label, mutate] of mutations) {
    const f = fixture();
    writeSection(f, mutate);
    const result = run(f);
    assert.notEqual(result.status, 0, label);
    assert.match(result.stderr, /math in a code span/i, label);
  }
});

test("rejects decoder records with missing required explanatory functions", () => {
  const cases = [
    ["concept identity", (section) => delete section.concepts[0].concept_id, /concept_id/i],
    ["concept role", (section) => delete section.concepts[0].decoder_role, /decoder_role/i],
    ["concept definition", (section) => delete section.concepts[0].definition, /definition/i],
    ["concept operation", (section) => delete section.concepts[0].operation, /operation/i],
    ["concept boundary", (section) => { section.concepts[0].boundaries = []; }, /boundar/i],
    ["concept book role", (section) => delete section.concepts[0].book_role, /book_role/i],
    ["thread identity", (section) => delete section.threads[0].claim_id, /claim_id/i],
    ["thread role", (section) => delete section.threads[0].decoder_role, /decoder_role/i],
    ["thread question", (section) => delete section.threads[0].question, /question/i],
    ["thread anchor", (section) => { section.threads[0].concrete_anchors = []; }, /anchor/i],
    ["thread qualification", (section) => delete section.threads[0].qualification, /qualification/i],
    ["thread consequence", (section) => delete section.threads[0].consequence, /consequence/i],
    ["thread link role", (section) => { section.threads[0].link_roles = []; }, /link_roles/i],
  ];
  for (const [label, mutate, expected] of cases) {
    const f = fixture();
    writeSection(f, mutate);
    const result = run(f);
    assert.notEqual(result.status, 0, label);
    assert.match(result.stderr, expected, label);
  }
});

test("enforces source-responsive decoder depth by thread and concept role", () => {
  const cases = [
    ["root reasoning", (section) => { section.threads[0].points = section.threads[0].points.slice(0, 3); }, /root.*4.*reasoning/i],
    ["root anchors", (section) => { section.threads[0].concrete_anchors = section.threads[0].concrete_anchors.slice(0, 1); }, /root.*2.*anchor/i],
    ["central examples", (section) => { section.concepts[0].key_examples = section.concepts[0].key_examples.slice(0, 1); }, /central.*2.*example/i],
    ["root role", (section) => { section.threads[0].decoder_role = "leaf"; }, /root.*decoder_role/i],
  ];
  for (const [label, mutate, expected] of cases) {
    const f = fixture();
    writeSection(f, mutate);
    const result = run(f);
    assert.notEqual(result.status, 0, label);
    assert.match(result.stderr, expected, label);
  }
});

test("rejects malformed thread strands regardless of book policy", () => {
  for (const strands of [
    [],
    ["quantum physics", "quantum physics"],
    [""],
  ]) {
    const f = fixture();
    writeSection(f, (section) => {
      section.threads[0].strands = strands;
    });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /thread strands/i);
  }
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

test("rejects legacy string thread points and a book role without a substantive link", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].points = ["A legacy point"];
    section.concepts[0].book_role = "No substantive link here.";
  });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /book_role.*link/i);
  assert.match(result.stderr, /legacy string point/i);
});

test("accepts a localized image record reconciled with the image manifest", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.concepts[0].images = [f.imageRecord];
  });

  const result = runWithImages(f);
  assert.equal(result.status, 0, result.stderr);
});

test("requires an image manifest and language whenever section images exist", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.concepts[0].images = [f.imageRecord];
  });

  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /image manifest.*language.*required/i);
});

test("rejects missing and unsafe image assets", () => {
  for (const [asset, expected] of [
    ["missing.png", /unknown image asset.*missing\.png/i],
    ["../escape.png", /unsafe image asset/i],
    ["https://example.com/figure.png", /unsafe image asset/i],
    ["data:image/png;base64,AAAA", /unsafe image asset/i],
  ]) {
    const f = fixture();
    writeSection(f, (section) => {
      section.concepts[0].images = [{ ...f.imageRecord, asset }];
    });
    const result = runWithImages(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});

test("requires useful localized alt and caption fields", () => {
  for (const mutate of [
    (image) => { image.alt.en = "diagram"; },
    (image) => { delete image.alt.en; },
    (image) => { image.caption.en = " "; },
  ]) {
    const f = fixture();
    writeSection(f, (section) => {
      const image = structuredClone(f.imageRecord);
      mutate(image);
      section.concepts[0].images = [image];
    });
    const result = runWithImages(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /localized (alt|caption)/i);
  }
});

test("rejects image placement, kind, provenance, and rights drift", () => {
  for (const [field, value, expected] of [
    ["placement", "before-title", /invalid concept placement/i],
    ["kind", "decorative", /invalid image kind/i],
    ["provenance", "Invented source", /provenance.*does not match/i],
    ["rights", "Probably fair use", /rights.*does not match/i],
  ]) {
    const f = fixture();
    writeSection(f, (section) => {
      section.concepts[0].images = [{ ...structuredClone(f.imageRecord), [field]: value }];
    });
    const result = runWithImages(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});

test("uses thread-specific image placements", () => {
  const f = fixture();
  writeSection(f, (section) => {
    section.threads[0].images = [{
      ...f.imageRecord,
      placement: "after-argument",
      kind: "source-figure",
    }];
  });
  assert.equal(runWithImages(f).status, 0);

  writeSection(f, (section) => {
    section.threads[0].images = [{
      ...f.imageRecord,
      placement: "after-synthesis",
    }];
  });
  const result = runWithImages(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /invalid thread placement/i);
});

test("rejects an image manifest entry without explicit publication approval", () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(f.imageManifestPath, "utf8"));
  manifest.files[0].publishable = false;
  writeFileSync(f.imageManifestPath, JSON.stringify(manifest));
  writeSection(f, (section) => {
    section.concepts[0].images = [f.imageRecord];
  });

  const result = runWithImages(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not approved for publication/i);
});

test("rejects multiline image text before Markdown generation", () => {
  for (const field of ["alt", "caption", "provenance", "rights"]) {
    const f = fixture();
    writeSection(f, (section) => {
      const image = structuredClone(f.imageRecord);
      if (field === "alt" || field === "caption") {
        image[field].en += "\nInjected Markdown";
      } else {
        image[field] += "\nInjected Markdown";
      }
      section.concepts[0].images = [image];
    });
    const result = runWithImages(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /multiline image text/i);
  }
});
