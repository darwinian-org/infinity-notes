import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const directory = dirname(fileURLToPath(import.meta.url));
const script = join(directory, "make-welcome.mjs");
const workflowScript = join(directory, "make-workflow.mjs");
const buildSourceScript = join(directory, "build-source.mjs");
const collectSectionsScript = join(directory, "collect-sections.mjs");
const finalizeSectionsScript = join(directory, "finalize-sections.mjs");
const normalizeSectionsScript = join(directory, "normalize-sections.mjs");
const prepareConfigScript = join(directory, "prepare-config.mjs");
const repairQuotesScript = join(directory, "repair-quotes.mjs");

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

const AUTHORIZATION_SCOPES = [
  "private_processing",
  "quotation_publication",
  "source_visual_publication",
  "derived_diagram_publication",
];

const ADMISSIBLE_EVIDENCE_BASES = [
  "documented_lawful_copy_user_or_organization_attestation",
  "publisher_or_rightsholder_permission_or_license",
  "documented_public_domain_or_open_license_basis",
  "recorded_counsel_legal_or_fair_use_review",
];

function authorizationRecord(scope, status = "pending") {
  const approved = status === "approved";
  return {
    status,
    evidence_basis: approved ? ADMISSIBLE_EVIDENCE_BASES[0] : null,
    evidence_reference: approved ? `fixture://authorization/${scope}` : null,
    reviewer: approved
      ? {
        identity: "Synthetic Rights Reviewer",
        role: "rights reviewer",
      }
      : null,
    confirmed_at: approved ? "2026-08-02T00:00:00.000Z" : null,
    permitted_scope: approved ? scope : null,
    constraints: approved
      ? [`${scope} remains bound to the reviewed synthetic fixture.`]
      : null,
    expires_at: approved ? "2999-01-01T00:00:00.000Z" : null,
  };
}

function sourceManifestSkeleton() {
  return {
    schema_version: 1,
    stage: "pre-extraction",
    candidate: {
      identity: "synthetic-fixture-source",
      path: "synthetic-extracted",
    },
    presentation_id: "synthetic",
    edition: {
      title: "Synthetic Book",
      volume: "single volume",
      language: "en",
    },
    authorization_scopes: Object.fromEntries(
      AUTHORIZATION_SCOPES.map((scope) => [
        scope,
        authorizationRecord(scope, scope === "private_processing" ? "approved" : "pending"),
      ]),
    ),
    handling: {
      text_quotations: {
        constraints: ["Preserve exact evidence; publication remains separately gated.\nNo inferred grant."],
      },
      source_visuals: {
        constraints: ["Private inventory only until source-visual approval."],
      },
    },
    constraints: {
      storage: "private workspace only",
      redistribution: false,
    },
    intended_transformations: [
      "Normalize authorized source text into deterministic private Markdown units.",
    ],
    intended_publication: {
      quotations: "separately gated",
      source_visuals: "separately gated",
      derived_diagrams: "separately gated",
    },
    normalization_target: "book-build/source-private",
    generated_at: null,
    source_root: null,
    corpus_sha256: null,
    file_count: null,
    word_count: null,
    files: null,
  };
}

function buildSourceFixture({ sourceExists = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "booklib-authorized-source-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const extracted = join(root, "synthetic-extracted");
  mkdirSync(build, { recursive: true });
  mkdirSync(extracted);
  if (sourceExists) writeFileSync(join(extracted, "one.md"), "Synthetic source bytes.\n");
  writeJson(join(build, "chapters.json"), {
    source_root: extracted,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: [{
      file: "one.md",
      chapter_index: 1,
      title: "One",
      slug: "book_001_one",
      classification: "substantive",
    }],
  });
  return {
    root,
    book,
    build,
    extracted,
    manifestPath: join(build, "source-manifest.json"),
  };
}

function fixture() {
  const book = mkdtempSync(join(tmpdir(), "booklib-welcome-"));
  const build = join(book, "book-build");
  mkdirSync(build);
  mkdirSync(join(book, "notes"));
  writeJson(join(build, "book-config.json"), {
    meta: {
      id: "example",
      title: "Example",
      authors: ["Author"],
      description: "A source-grounded example.",
      language: "en",
    },
    root_thread: "Root",
    about: {
      source_citation: "*Example* by Author.",
      method: "Rewritten from a frozen source with exact evidence records.",
    },
  });
  writeJson(join(build, "inventory.clean.json"), {
    concepts: [{
      name: "Practice",
      description: "A reusable operating practice.",
      source_chapters: [1],
    }],
    threads: [
      {
        name: "Root",
        claim: "U.S. markets matter. A second sentence.",
        parent: null,
        source_chapters: [1],
      },
      {
        name: "Branch",
        claim: "Why now? Because timing matters!",
        parent: "Root",
        source_chapters: [1],
      },
    ],
  });
  return book;
}

test("prepares canonical navigation inputs without bypassing validated rendering", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));

  const result = spawnSync(process.execPath, [script, book], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(
    readFileSync(join(book, "book-build", "book-config.json"), "utf8"),
  );
  assert.equal(
    config.welcome.reading_paths[0].items[0].description,
    "U.S. markets matter. A second sentence.",
  );
  assert.equal(
    config.welcome.reading_paths[1].items[0].description,
    "Why now? Because timing matters!",
  );
  assert.match(config.about.method, /frozen source/i);
  assert.equal(existsSync(join(book, "notes", "Welcome.md")), false);
});

test("preserves explicitly curated reading paths as canonical generator input", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const path = join(book, "book-build", "book-config.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.welcome = {
    summary: ["A deliberately curated summary."],
    reading_paths: [{
      label: "Begin with the tension",
      items: [{
        thread: "Branch",
        description: "The curated description keeps both sentences. Nothing is truncated.",
      }],
    }],
  };
  writeJson(path, config);
  const result = spawnSync(process.execPath, [script, book], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const updated = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(updated.welcome, config.welcome);
  assert.equal(existsSync(join(book, "notes", "Welcome.md")), false);
});

test("generated workflow executes a source-grounded mapping and synthesis contract", async (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const config = JSON.parse(
    readFileSync(join(book, "book-build", "book-config.json"), "utf8"),
  );
  writeJson(join(book, "meta.json"), config.meta);
  writeJson(join(book, "book-build", "source-manifest.json"), {
    schema_version: 1,
    source_root: join(book, "book-build", "source-private"),
    files: [{ path: "chapter.md", chapter_index: 1, title: "Chapter" }],
  });
  const workflow = join(book, "book-build", "workflow.mjs");
  const result = spawnSync(
    process.execPath,
    [workflowScript, book, "mapping", workflow],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const generated = readFileSync(workflow, "utf8");
  assert.match(generated, /validate-sections\.mjs/);
  assert.match(generated, /validate-notes\.mjs/);
  assert.doesNotMatch(generated, /run-audit|audit-quote-integrity/);
  assert.match(generated, /render-notes\.mjs/);
  assert.match(generated, /link-check\.mjs/);
  assert.match(generated, /source-private/);
  assert.match(generated, /Read every assigned source file in full/);
  assert.match(generated, /inventory\.json/);
  assert.match(generated, /chapter-map\.md/);
  assert.match(generated, /phase\("Synthesize"\)/);

  const phases = [];
  const prompts = [];
  const executable = generated.replace("export const meta =", "const meta =");
  const runWorkflow = new AsyncFunction("phase", "parallel", "agent", "log", executable);
  const outcome = await runWorkflow(
    (phase) => phases.push(phase),
    async (jobs) => Promise.all(jobs.map((job) => job())),
    async (prompt, options) => {
      prompts.push(prompt);
      if (options.label === "synthesize") {
        return {
          root_thread: "Root",
          concept_inventory: [],
          thread_skeleton: [],
          wrote_files: true,
        };
      }
      return { source_units: [] };
    },
    () => {},
  );
  assert.deepEqual(phases, ["Map", "Synthesize"]);
  assert.equal(outcome.root_thread, "Root");
  assert.ok(prompts.every((prompt) => prompt.includes("source-private")));

  const conceptsWorkflow = join(book, "book-build", "concepts-workflow.mjs");
  const conceptsResult = spawnSync(
    process.execPath,
    [workflowScript, book, "concepts", conceptsWorkflow],
    { encoding: "utf8" },
  );
  assert.equal(conceptsResult.status, 0, conceptsResult.stderr);
  const conceptsGenerated = readFileSync(conceptsWorkflow, "utf8");
  assert.match(conceptsGenerated, /const schema =/);
  assert.match(conceptsGenerated, /key_examples/);
  assert.match(conceptsGenerated, /quote_sha256/);
  assert.match(conceptsGenerated, /images/);
  assert.match(conceptsGenerated, /schema, agentType/);
  assert.match(conceptsGenerated, /A reusable operating practice/);
  assert.match(conceptsGenerated, /chapter\.md/);
});

test("builds a deterministic private source and prepares complete current config", (t) => {
  const root = mkdtempSync(join(tmpdir(), "booklib-source-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const book = join(root, "book");
  const extracted = join(root, "synthetic-extracted");
  mkdirSync(join(book, "book-build"), { recursive: true });
  mkdirSync(extracted);
  writeFileSync(join(extracted, "one.md"), "A synthetic source sentence.\n");
  writeJson(join(book, "meta.json"), {
    id: "synthetic",
    title: "Synthetic Book",
    authors: ["Author"],
    description: "Synthetic source compatibility.",
  });
  writeJson(join(book, "book-build", "chapters.json"), {
    title: "Synthetic Book",
    author: "Author",
    source_root: extracted,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: [{
      file: "one.md",
      chapter_index: 1,
      title: "One",
      slug: "book_001_one",
      classification: "substantive",
    }],
  });
  writeJson(
    join(book, "book-build", "source-manifest.json"),
    sourceManifestSkeleton(),
  );

  const first = spawnSync(process.execPath, [buildSourceScript, book], {
    encoding: "utf8",
  });
  assert.equal(first.status, 0, first.stderr);
  const manifestPath = join(book, "book-build", "source-manifest.json");
  const firstManifest = readFileSync(manifestPath, "utf8");
  assert.match(firstManifest, /"generated_at": "2026-08-03T00:00:00.000Z"/);
  assert.match(firstManifest, /"classification": "substantive"/);
  assert.doesNotMatch(firstManifest, /notes\/source/);
  const second = spawnSync(process.execPath, [buildSourceScript, book], {
    encoding: "utf8",
  });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(manifestPath, "utf8"), firstManifest);

  writeJson(join(book, "book-build", "inventory.json"), {
    root_thread: "Root",
    concept_inventory: [{
      name: "Practice",
      description: "A reusable practice.",
      chapters: [1],
      notes: "Central mechanism.",
    }],
    thread_skeleton: [
      {
        name: "Root",
        claim: "U.S. institutions adapt. The qualification remains visible.",
        parent: null,
        chapters: [1],
      },
      {
        name: "Branch",
        claim: "Why adapt? Because constraints change!",
        parent: "Root",
        chapters: [1],
      },
    ],
  });
  const prepared = spawnSync(process.execPath, [prepareConfigScript, book], {
    encoding: "utf8",
  });
  assert.equal(prepared.status, 0, prepared.stderr);
  const config = JSON.parse(
    readFileSync(join(book, "book-build", "book-config.json"), "utf8"),
  );
  assert.equal(config.source_manifest, manifestPath);
  assert.equal(config.root_thread, "Root");
  assert.equal(
    config.welcome.reading_paths[0].items[0].description,
    "U.S. institutions adapt. The qualification remains visible.",
  );
  assert.match(config.about.method, /frozen source/i);
});

test("source build requires a pre-extraction manifest skeleton before source access", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /pre-extraction source-manifest skeleton.*required/i);
  assert.equal(existsSync(fixture.manifestPath), false);
  assert.equal(existsSync(join(fixture.build, "source-private")), false);
});

test("source build rejects missing, pending, denied, and expired private approval", async (t) => {
  const cases = [
    {
      label: "missing",
      update(scopes) {
        delete scopes.private_processing;
      },
      expected: /private_processing.*missing/i,
    },
    {
      label: "pending",
      update(scopes) {
        scopes.private_processing.status = "pending";
      },
      expected: /private_processing.*pending/i,
    },
    {
      label: "denied",
      update(scopes) {
        scopes.private_processing.status = "denied";
      },
      expected: /private_processing.*denied/i,
    },
    {
      label: "expired",
      update(scopes) {
        scopes.private_processing.expires_at = "2000-01-01T00:00:00.000Z";
      },
      expected: /private_processing.*expired/i,
    },
  ];

  for (const entry of cases) {
    await t.test(entry.label, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      entry.update(skeleton.authorization_scopes);
      writeJson(fixture.manifestPath, skeleton);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, entry.expected);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("authorization is checked before attempting to read missing source bytes", (t) => {
  const fixture = buildSourceFixture({ sourceExists: false });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  skeleton.authorization_scopes.private_processing.status = "pending";
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private_processing.*pending/i);
  assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
});

test("source build requires every canonical authorization scope", async (t) => {
  for (const missingScope of AUTHORIZATION_SCOPES) {
    await t.test(missingScope, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      delete skeleton.authorization_scopes[missingScope];
      writeJson(fixture.manifestPath, skeleton);

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        new RegExp(`authorization scope.*${missingScope}`, "i"),
      );
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source authorization records fail closed on every missing or invalid field", async (t) => {
  const cases = [
    ["missing status", (record) => delete record.status, "status"],
    ["invented status", (record) => { record.status = "granted"; }, "status"],
    ["missing evidence basis", (record) => delete record.evidence_basis, "evidence_basis"],
    ["null approved evidence basis", (record) => { record.evidence_basis = null; }, "evidence_basis"],
    ["blank evidence basis", (record) => { record.evidence_basis = " "; }, "evidence_basis"],
    ["invented evidence basis", (record) => { record.evidence_basis = "file_possession"; }, "evidence_basis"],
    ["missing evidence reference", (record) => delete record.evidence_reference, "evidence_reference"],
    ["null approved evidence reference", (record) => { record.evidence_reference = null; }, "evidence_reference"],
    ["blank evidence reference", (record) => { record.evidence_reference = "\t"; }, "evidence_reference"],
    ["invented evidence reference", (record) => { record.evidence_reference = "invented"; }, "evidence_reference"],
    ["missing reviewer", (record) => delete record.reviewer, "reviewer"],
    ["null approved reviewer", (record) => { record.reviewer = null; }, "reviewer"],
    ["missing reviewer identity", (record) => delete record.reviewer.identity, "identity"],
    ["blank reviewer identity", (record) => { record.reviewer.identity = " "; }, "identity"],
    ["placeholder reviewer identity", (record) => { record.reviewer.identity = "unknown"; }, "identity"],
    ["missing reviewer role", (record) => delete record.reviewer.role, "role"],
    ["blank reviewer role", (record) => { record.reviewer.role = ""; }, "role"],
    ["placeholder reviewer role", (record) => { record.reviewer.role = "TBD"; }, "role"],
    ["missing confirmation time", (record) => delete record.confirmed_at, "confirmed_at"],
    ["null approved confirmation time", (record) => { record.confirmed_at = null; }, "confirmed_at"],
    ["invalid confirmation time", (record) => { record.confirmed_at = "not-a-time"; }, "confirmed_at"],
    ["future confirmation time", (record) => { record.confirmed_at = "2999-01-01T00:00:00.000Z"; }, "confirmed_at"],
    ["missing permitted scope", (record) => delete record.permitted_scope, "permitted_scope"],
    ["null approved permitted scope", (record) => { record.permitted_scope = null; }, "permitted_scope"],
    ["blank permitted scope", (record) => { record.permitted_scope = " "; }, "permitted_scope"],
    ["wrong permitted scope", (record) => { record.permitted_scope = "quotation_publication"; }, "permitted_scope"],
    ["empty permitted scope array", (record) => { record.permitted_scope = []; }, "permitted_scope"],
    ["wrong permitted scope array", (record) => { record.permitted_scope = ["quotation_publication"]; }, "permitted_scope"],
    ["overbroad permitted scope array", (record) => { record.permitted_scope = ["private_processing", "quotation_publication"]; }, "permitted_scope"],
    ["duplicate permitted scope array", (record) => { record.permitted_scope = ["private_processing", "private_processing"]; }, "permitted_scope"],
    ["arbitrary extra permitted scope", (record) => { record.permitted_scope = ["private_processing", "invented_scope"]; }, "permitted_scope"],
    ["missing constraints", (record) => delete record.constraints, "constraints"],
    ["null approved constraints", (record) => { record.constraints = null; }, "constraints"],
    ["empty constraints", (record) => { record.constraints = []; }, "constraints"],
    ["blank constraints", (record) => { record.constraints = [" "]; }, "constraints"],
    ["placeholder constraints", (record) => { record.constraints = ["pending"]; }, "constraints"],
    ["missing expiry or review date", (record) => delete record.expires_at, "expiry_or_review_date"],
    ["null approved expiry or review date", (record) => { record.expires_at = null; }, "expiry_or_review_date"],
    ["invalid expiry or review date", (record) => { record.expires_at = "not-a-time"; }, "expiry_or_review_date"],
  ];

  for (const [label, update, field] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      update(skeleton.authorization_scopes.private_processing);
      writeJson(fixture.manifestPath, skeleton);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        new RegExp(`private_processing.*${field}`, "i"),
      );
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("field-level authorization validation applies to all four scopes", async (t) => {
  for (const scope of AUTHORIZATION_SCOPES) {
    await t.test(scope, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      const record = skeleton.authorization_scopes[scope];
      record.evidence_reference = " ";
      writeJson(fixture.manifestPath, skeleton);

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        new RegExp(`${scope}.*evidence_reference`, "i"),
      );
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
    });
  }
});

test("each authorization record rejects scope bleed before source access", async (t) => {
  for (let index = 0; index < AUTHORIZATION_SCOPES.length; index += 1) {
    const scope = AUTHORIZATION_SCOPES[index];
    const neighboringScope = AUTHORIZATION_SCOPES[(index + 1) % AUTHORIZATION_SCOPES.length];
    await t.test(scope, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      skeleton.authorization_scopes[scope].permitted_scope = [
        scope,
        neighboringScope,
      ];
      writeJson(fixture.manifestPath, skeleton);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, new RegExp(`${scope}.*permitted_scope`, "i"));
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("an approved publication record cannot authorize a neighboring scope", (t) => {
  const fixture = buildSourceFixture({ sourceExists: false });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  skeleton.authorization_scopes.quotation_publication = authorizationRecord(
    "quotation_publication",
    "approved",
  );
  skeleton.authorization_scopes.quotation_publication.permitted_scope = [
    "quotation_publication",
    "source_visual_publication",
  ];
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /quotation_publication.*permitted_scope/i);
  assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
});

test("one-element permitted-scope arrays retain compatibility without widening authority", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  skeleton.authorization_scopes.private_processing.permitted_scope = [
    "private_processing",
  ];
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const finalized = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
  assert.deepEqual(
    finalized.authorization_scopes.private_processing.permitted_scope,
    ["private_processing"],
  );
});

test("approved scopes accept only the four admissible evidence bases", async (t) => {
  for (const evidenceBasis of ADMISSIBLE_EVIDENCE_BASES) {
    await t.test(evidenceBasis, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      skeleton.authorization_scopes.private_processing.evidence_basis = evidenceBasis;
      writeJson(fixture.manifestPath, skeleton);

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.equal(result.status, 0, result.stderr);
    });
  }
});

test("pending publication scopes require explicit null fields and stay pending", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const finalized = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
  for (const scope of AUTHORIZATION_SCOPES.slice(1)) {
    assert.deepEqual(
      finalized.authorization_scopes[scope],
      authorizationRecord(scope, "pending"),
    );
  }
});

test("an approved publication scope also requires complete admissible evidence", (t) => {
  const fixture = buildSourceFixture({ sourceExists: false });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  skeleton.authorization_scopes.quotation_publication = authorizationRecord(
    "quotation_publication",
    "approved",
  );
  skeleton.authorization_scopes.quotation_publication.evidence_basis = "request_to_process";
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /quotation_publication.*evidence_basis/i);
  assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
});

test("source build requires reviewed handling and intended-use records", async (t) => {
  for (const missingField of [
    "handling",
    "constraints",
    "intended_transformations",
    "intended_publication",
  ]) {
    await t.test(missingField, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = sourceManifestSkeleton();
      delete skeleton[missingField];
      writeJson(fixture.manifestPath, skeleton);

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        new RegExp(`pre-extraction manifest.*${missingField}`, "i"),
      );
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source finalization merges hashes and units without rewriting governance", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = sourceManifestSkeleton();
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const finalized = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));

  for (const field of [
    "candidate",
    "presentation_id",
    "edition",
    "authorization_scopes",
    "handling",
    "constraints",
    "intended_transformations",
    "intended_publication",
    "normalization_target",
  ]) {
    assert.equal(
      JSON.stringify(finalized[field]),
      JSON.stringify(skeleton[field]),
      `${field} must retain the exact reviewed value`,
    );
  }
  assert.equal(finalized.stage, "finalized");
  assert.equal(finalized.generated_at, "2026-08-03T00:00:00.000Z");
  assert.equal(finalized.file_count, 1);
  assert.equal(finalized.files[0].path, "book_001_one.md");
  assert.equal(finalized.files[0].classification, "substantive");
  assert.match(finalized.files[0].sha256, /^[a-f0-9]{64}$/);
  assert.match(finalized.corpus_sha256, /^[a-f0-9]{64}$/);
});

test("source build failure leaves the reviewed manifest and prior output untouched", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const chaptersPath = join(fixture.build, "chapters.json");
  const chapters = JSON.parse(readFileSync(chaptersPath, "utf8"));
  chapters.chapters.push({
    file: "missing.md",
    chapter_index: 2,
    title: "Missing",
    slug: "book_002_missing",
    classification: "substantive",
  });
  writeJson(chaptersPath, chapters);
  const skeleton = sourceManifestSkeleton();
  writeJson(fixture.manifestPath, skeleton);
  const reviewedManifest = readFileSync(fixture.manifestPath, "utf8");
  const output = join(fixture.build, "source-private");
  mkdirSync(output);
  writeFileSync(join(output, "sentinel.md"), "Previously committed private unit.\n");

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.equal(readFileSync(fixture.manifestPath, "utf8"), reviewedManifest);
  assert.equal(
    readFileSync(join(output, "sentinel.md"), "utf8"),
    "Previously committed private unit.\n",
  );
  assert.deepEqual(readdirSync(output), ["sentinel.md"]);
  assert.equal(
    readdirSync(fixture.build).some((name) =>
      name.startsWith(".source-private-") || name.startsWith(".source-commit-")
    ),
    false,
  );
});

test("collects rich evidence and images, canonicalizes aliases, and repairs exact quotes", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const build = join(book, "book-build");
  const sourceRoot = join(build, "source-private");
  mkdirSync(sourceRoot);
  writeFileSync(
    join(sourceRoot, "chapter.md"),
    "# Chapter\n\n“Choose the source.”\n",
  );
  const config = JSON.parse(readFileSync(join(build, "book-config.json"), "utf8"));
  config.sourceRoot = sourceRoot;
  config.labels = { 1: "Chapter 1: Chapter" };
  writeJson(join(build, "book-config.json"), config);
  const inventory = JSON.parse(
    readFileSync(join(build, "inventory.clean.json"), "utf8"),
  );
  inventory.concepts = [{ name: "Guardrail #Design", source_chapters: [1] }];
  writeJson(join(build, "inventory.clean.json"), inventory);
  const journal = join(build, "concepts.jsonl");
  writeFileSync(journal, `${JSON.stringify({
    output: {
      concepts: [{
        name: "Guardrail #Design",
        snippet: "A source-grounded design practice.",
        synthesis: "[[guardrail design|A guardrail]] supports [[guardrail design|practice]].",
        why_it_matters: "[[guardrail design|Practice]] needs [[guardrail design|boundaries]].",
        source_chapters: [1],
        images: [{ asset: "diagram.png", placement: "after-synthesis" }],
        key_examples: [{
          label: "Source choice",
          setup: "The source gives a concise instruction.",
          quote: "\"Choose the source.\"",
          file: "chapter.md",
          chapter_index: 1,
          section: "Source choice",
        }],
      }],
    },
  })}\n`);

  const collected = spawnSync(
    process.execPath,
    [collectSectionsScript, book, "--kind", "concepts", "--journal", journal],
    { encoding: "utf8" },
  );
  assert.equal(collected.status, 0, collected.stderr);
  let section = JSON.parse(
    readFileSync(join(build, "sections", "concepts.json"), "utf8"),
  );
  assert.equal(section.concepts[0].key_examples[0].quote, '"Choose the source."');
  assert.equal(
    section.concepts[0].key_examples[0].source.quote,
    '"Choose the source."',
  );
  assert.match(
    section.concepts[0].key_examples[0].source.quote_sha256,
    /^[a-f0-9]{64}$/,
  );
  assert.deepEqual(section.concepts[0].images, [
    { asset: "diagram.png", placement: "after-synthesis" },
  ]);

  const normalized = spawnSync(process.execPath, [normalizeSectionsScript, book], {
    encoding: "utf8",
  });
  assert.equal(normalized.status, 0, normalized.stderr);
  const finalized = spawnSync(process.execPath, [finalizeSectionsScript, book], {
    encoding: "utf8",
  });
  assert.equal(finalized.status, 0, finalized.stderr);
  section = JSON.parse(
    readFileSync(join(build, "sections", "concepts.json"), "utf8"),
  );
  assert.equal(section.concepts[0].name, "Guardrail Design");
  assert.match(section.concepts[0].synthesis, /\[\[Guardrail Design\|A guardrail\]\]/);
  assert.match(section.concepts[0].why_it_matters, /\[\[Guardrail Design\|boundaries\]\]/);

  const repaired = spawnSync(
    process.execPath,
    [repairQuotesScript, book, "concepts"],
    { encoding: "utf8" },
  );
  assert.equal(repaired.status, 0, repaired.stderr);
  section = JSON.parse(
    readFileSync(join(build, "sections", "concepts.json"), "utf8"),
  );
  const example = section.concepts[0].key_examples[0];
  assert.equal(example.quote, "“Choose the source.”");
  assert.equal(example.source.quote, "“Choose the source.”");
  assert.match(example.source.quote_sha256, /^[a-f0-9]{64}$/);
});

test("source-building, collection, and repair reject traversal evidence paths", (t) => {
  const root = mkdtempSync(join(tmpdir(), "booklib-path-safety-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const extracted = join(root, "extracted");
  mkdirSync(build, { recursive: true });
  mkdirSync(extracted);
  writeFileSync(join(root, "outside.md"), "outside source\n");
  writeJson(join(book, "meta.json"), {
    id: "unsafe",
    title: "Unsafe",
    authors: ["Author"],
    description: "Unsafe path fixture.",
  });
  writeJson(join(build, "chapters.json"), {
    title: "Unsafe",
    author: "Author",
    source_root: extracted,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: [{
      file: "../outside.md",
      chapter_index: 1,
      title: "Outside",
      slug: "outside",
    }],
  });
  const built = spawnSync(process.execPath, [buildSourceScript, book], {
    encoding: "utf8",
  });
  assert.notEqual(built.status, 0);
  assert.match(built.stderr, /unsafe chapter source path/i);

  const sourceRoot = join(build, "source-private");
  mkdirSync(sourceRoot);
  writeJson(join(build, "book-config.json"), {
    sourceRoot,
    labels: { 1: "Chapter 1" },
  });
  writeJson(join(build, "inventory.clean.json"), {
    concepts: [{ name: "Unsafe" }],
    threads: [],
  });
  const journal = join(build, "unsafe.jsonl");
  writeFileSync(journal, `${JSON.stringify({ concepts: [{
    name: "Unsafe",
    key_examples: [{
      label: "Traversal",
      setup: "Must be rejected.",
      quote: "outside source",
      file: "../outside.md",
      chapter_index: 1,
      section: "Traversal",
    }],
  }] })}\n`);
  const collected = spawnSync(
    process.execPath,
    [collectSectionsScript, book, "--kind", "concepts", "--journal", journal],
    { encoding: "utf8" },
  );
  assert.notEqual(collected.status, 0);
  assert.match(collected.stderr, /unsafe source evidence path/i);

  mkdirSync(join(build, "sections"));
  writeJson(join(build, "sections", "concepts.json"), {
    concepts: [{
      name: "Unsafe",
      key_examples: [{
        label: "Traversal",
        quote: "outside source",
        source: {
          file: "../outside.md",
          chapter_index: 1,
          section: "Traversal",
          quote: "outside source",
        },
      }],
    }],
    threads: [],
  });
  const repaired = spawnSync(
    process.execPath,
    [repairQuotesScript, book, "concepts"],
    { encoding: "utf8" },
  );
  assert.notEqual(repaired.status, 0);
  assert.match(repaired.stderr, /unsafe source evidence path/i);
});

test("collection fails closed on malformed or incomplete assigned output", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const build = join(book, "book-build");
  const sourceRoot = join(build, "source-private");
  mkdirSync(sourceRoot);
  writeFileSync(join(sourceRoot, "chapter.md"), "Exact source sentence.\n");
  const config = JSON.parse(readFileSync(join(build, "book-config.json"), "utf8"));
  config.sourceRoot = sourceRoot;
  writeJson(join(build, "book-config.json"), config);
  writeJson(join(build, "inventory.clean.json"), {
    concepts: [{ name: "Assigned A" }, { name: "Assigned B" }],
    threads: [],
  });
  const journal = join(build, "partial.jsonl");
  writeFileSync(journal, `${JSON.stringify({ concepts: [{ name: "Assigned A" }] })}\nnot-json\n`);
  const malformed = spawnSync(
    process.execPath,
    [collectSectionsScript, book, "--kind", "concepts", "--journal", journal],
    { encoding: "utf8" },
  );
  assert.notEqual(malformed.status, 0);
  assert.match(malformed.stderr, /malformed journal line 2/i);
  assert.equal(existsSync(join(build, "sections", "concepts.json")), false);

  writeFileSync(journal, `${JSON.stringify({ concepts: [{ name: "Assigned A" }] })}\n`);
  const incomplete = spawnSync(
    process.execPath,
    [collectSectionsScript, book, "--kind", "concepts", "--journal", journal],
    { encoding: "utf8" },
  );
  assert.notEqual(incomplete.status, 0);
  assert.match(incomplete.stderr, /missing assigned.*Assigned B/i);
  assert.equal(existsSync(join(build, "sections", "concepts.json")), false);
});

test("finalization rejects cross-type hierarchy and concept relationships", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const sections = join(book, "book-build", "sections");
  mkdirSync(sections);
  writeJson(join(book, "book-build", "inventory.clean.json"), {
    concepts: [{ name: "Concept A" }],
    threads: [{ name: "Thread A", parent: null }],
  });
  writeJson(join(sections, "concepts.json"), {
    concepts: [{ name: "Concept A", synthesis: "", why_it_matters: "" }],
    threads: [],
  });
  writeJson(join(sections, "threads.json"), {
    concepts: [],
    threads: [{
      name: "Thread A",
      parent: null,
      children: ["Concept A"],
      points: [{ label: "Wrong type", text: "", concept_links: ["Thread A"] }],
    }],
  });
  const result = spawnSync(process.execPath, [finalizeSectionsScript, book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /thread child.*Concept A|concept link.*Thread A/i);
});

test("quote repair rejects ambiguous folded typographic matches", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const build = join(book, "book-build");
  const sourceRoot = join(build, "source-private");
  mkdirSync(sourceRoot);
  mkdirSync(join(build, "sections"));
  writeFileSync(
    join(sourceRoot, "chapter.md"),
    "“Choose the source.”\n\n”Choose the source.“\n",
  );
  const config = JSON.parse(readFileSync(join(build, "book-config.json"), "utf8"));
  config.sourceRoot = sourceRoot;
  writeJson(join(build, "book-config.json"), config);
  writeJson(join(build, "sections", "concepts.json"), {
    concepts: [{
      name: "Ambiguous",
      key_examples: [{
        label: "Two matches",
        quote: '"Choose the source."',
        source: {
          file: "chapter.md",
          chapter_index: 1,
          section: "Two matches",
          quote: '"Choose the source."',
        },
      }],
    }],
    threads: [],
  });
  const result = spawnSync(
    process.execPath,
    [repairQuotesScript, book, "concepts"],
    { encoding: "utf8" },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ambiguous typographic/i);
});

test("source build rejects portable slug collisions", (t) => {
  const root = mkdtempSync(join(tmpdir(), "booklib-slug-collision-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const book = join(root, "book");
  const extracted = join(root, "extracted");
  mkdirSync(join(book, "book-build"), { recursive: true });
  mkdirSync(extracted);
  writeFileSync(join(extracted, "one.md"), "One.\n");
  writeFileSync(join(extracted, "two.md"), "Two.\n");
  writeJson(join(book, "book-build", "chapters.json"), {
    source_root: extracted,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: [
      { file: "one.md", chapter_index: 1, title: "One", slug: "Unit" },
      { file: "two.md", chapter_index: 2, title: "Two", slug: "unit" },
    ],
  });
  const result = spawnSync(process.execPath, [buildSourceScript, book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /portable source slug collision/i);
});
