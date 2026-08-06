import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  rmSync,
  symlinkSync,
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

function authorizationRecord(
  scope,
  status = "pending",
  { candidateId = "source-v1", candidatePath = "/synthetic/source-v1.epub" } = {},
) {
  const approved = status === "approved";
  return {
    authorization_id: `auth-${candidateId}-${scope}`,
    candidate_id: candidateId,
    candidate_path: candidatePath,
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

const SYNTHETIC_SOURCE_BYTES = "Synthetic source bytes.\n";
const SYNTHETIC_CANDIDATE_BYTES = "Synthetic reviewed candidate bytes.\n";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])]),
  );
}

function objectHash(value) {
  return sha256(JSON.stringify(canonicalJson(value)));
}

function corpusSha256(files) {
  const hash = createHash("sha256");
  for (const file of [...files].sort((left, right) =>
    left.path.localeCompare(right.path, "en")
  )) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function sourceIdentity({
  presentationId = "synthetic",
  candidatePath,
  candidateBytes = SYNTHETIC_CANDIDATE_BYTES,
  candidates,
  sourceRoot,
  chapters,
}) {
  const canonicalSourceRoot = sourceRoot ? realpathSync(sourceRoot) : sourceRoot;
  const candidateInputs = candidates ?? [{
    id: "source-v1",
    order: 1,
    volume: "Volume 1",
    edition: {
      title: "Synthetic Book",
      publisher: "Fixture Press",
      year: 2026,
      language: "en",
    },
    path: candidatePath,
    bytes: candidateBytes,
  }];
  const candidateRecords = candidateInputs.map((candidate, index) => ({
    id: candidate.id ?? `source-v${index + 1}`,
    order: candidate.order ?? index + 1,
    volume: candidate.volume ?? `Volume ${index + 1}`,
    edition: candidate.edition ?? {
      title: "Synthetic Book",
      publisher: "Fixture Press",
      year: 2026,
      language: "en",
    },
    path: candidate.path ? realpathSync(candidate.path) : candidate.path,
    bytes: Buffer.byteLength(candidate.bytes),
    sha256: sha256(candidate.bytes),
  }));
  const chapterInputs = chapters ?? candidateRecords.map((candidate, index) => ({
    source_unit_id: `${candidate.id}-unit-001`,
    file: candidateRecords.length === 1 ? "one.md" : `v${index + 1}-one.md`,
    bytes: SYNTHETIC_SOURCE_BYTES.replace("source", `${candidate.volume} source`),
    candidate_id: candidate.id,
    volume: candidate.volume,
  }));
  const normalizedFiles = chapterInputs.map((chapter, index) => ({
    source_unit_id: chapter.source_unit_id ?? `source-v1-unit-${String(index + 1).padStart(3, "0")}`,
    order: index + 1,
    path: chapter.file,
    bytes: Buffer.byteLength(chapter.bytes),
    sha256: sha256(chapter.bytes),
    candidate_id: chapter.candidate_id ?? candidateRecords[0].id,
    volume: chapter.volume ?? candidateRecords[0].volume,
    classification: chapter.classification ?? "substantive",
  }));
  const normalizedSource = {
    root: canonicalSourceRoot,
    candidates: structuredClone(candidateRecords),
    corpus_sha256: corpusSha256(chapterInputs.map((chapter) => ({
      path: chapter.file,
      bytes: Buffer.from(chapter.bytes),
    }))),
    file_count: chapterInputs.length,
    units: normalizedFiles,
  };
  return {
    presentationId,
    candidates: candidateRecords,
    candidate: candidateRecords[0],
    candidateBindings: structuredClone(candidateRecords),
    extraction: {
      status: "validated",
      tool: {
        name: "Synthetic Fixture Extractor",
        version: "1.0.0",
      },
      rules: ["Preserve ordered normalized text units without substantive omission."],
      validation: {
        outcome: "passed",
        archive_test: "passed",
        evidence_reference: "fixture://extraction/validated",
        reviewer: {
          identity: "Synthetic Extraction Reviewer",
          role: "extraction reviewer",
        },
        validated_at: "2026-08-03T00:00:00.000Z",
      },
      normalized_source: normalizedSource,
    },
    normalizedSource,
    normalizedFiles,
  };
}

function sourceManifest(identity, stage = "extraction_validated") {
  const preExtraction = stage === "pre-extraction";
  return {
    schema_version: 2,
    stage,
    candidates: identity.candidates.map((candidate) => ({
      ...structuredClone(candidate),
      bytes: preExtraction ? null : candidate.bytes,
      sha256: preExtraction ? null : candidate.sha256,
      authorization_scopes: Object.fromEntries(
        AUTHORIZATION_SCOPES.map((scope) => [
          scope,
          authorizationRecord(
            scope,
            scope === "private_processing" ? "approved" : "pending",
            { candidateId: candidate.id, candidatePath: candidate.path },
          ),
        ]),
      ),
    })),
    presentation_id: identity.presentationId,
    edition: {
      title: "Synthetic Book",
      volume: "single volume",
      language: "en",
    },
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
      quotations: {
        authorization_scope: "quotation_publication",
        status: "pending",
      },
      source_visuals: {
        authorization_scope: "source_visual_publication",
        status: "pending",
      },
      derived_diagrams: {
        authorization_scope: "derived_diagram_publication",
        status: "pending",
      },
    },
    normalization_target: "book-build/source-private",
    extraction: preExtraction
      ? {
        status: "pending",
        tool: null,
        rules: null,
        validation: null,
        normalized_source: null,
      }
      : structuredClone(identity.extraction),
    generated_at: null,
    source_root: null,
    corpus_sha256: null,
    file_count: null,
    word_count: null,
    files: null,
  };
}

function extractionValidatedManifest(identity) {
  return sourceManifest(identity, "extraction_validated");
}

function preExtractionManifest(identity) {
  return sourceManifest(identity, "pre-extraction");
}

function buildSourceFixture({ sourceExists = true, candidateCount = 1 } = {}) {
  const root = mkdtempSync(join(tmpdir(), "booklib-authorized-source-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const extracted = join(root, "synthetic-extracted");
  mkdirSync(build, { recursive: true });
  mkdirSync(extracted);
  const candidates = Array.from({ length: candidateCount }, (_, index) => {
    const order = index + 1;
    const path = join(root, `synthetic-candidate-v${order}.bin`);
    const bytes = `Synthetic reviewed candidate Volume ${order} bytes.\n`;
    writeFileSync(path, bytes);
    return {
      id: `source-v${order}`,
      order,
      volume: `Volume ${order}`,
      edition: {
        title: "Synthetic Book",
        publisher: "Fixture Press",
        year: 2026,
        language: "en",
      },
      path,
      bytes,
    };
  });
  const chapterInputs = candidates.map((candidate, index) => ({
    source_unit_id: `${candidate.id}-unit-001`,
    file: candidateCount === 1 ? "one.md" : `v${index + 1}-one.md`,
    bytes: SYNTHETIC_SOURCE_BYTES.replace("source", `${candidate.volume} source`),
    candidate_id: candidate.id,
    volume: candidate.volume,
  }));
  if (sourceExists) {
    for (const chapter of chapterInputs) {
      writeFileSync(join(extracted, chapter.file), chapter.bytes);
    }
  }
  const identity = sourceIdentity({ candidates, sourceRoot: extracted, chapters: chapterInputs });
  writeJson(join(book, "meta.json"), {
    id: identity.presentationId,
    title: "Synthetic Book",
    authors: ["Author"],
    description: "Synthetic source compatibility.",
  });
  writeJson(join(build, "chapters.json"), {
    presentation_id: identity.presentationId,
    candidates: identity.candidateBindings,
    extraction: identity.extraction,
    normalization_target: "book-build/source-private",
    source_root: identity.normalizedSource.root,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: identity.normalizedFiles.map((unit, index) => ({
      source_unit_id: unit.source_unit_id,
      file: unit.path,
      bytes: unit.bytes,
      sha256: unit.sha256,
      candidate_id: unit.candidate_id,
      volume: unit.volume,
      chapter_index: index + 1,
      title: candidateCount === 1 ? "One" : `${unit.volume} One`,
      slug: candidateCount === 1
        ? "book_001_one"
        : `book_${String(index + 1).padStart(3, "0")}_v${index + 1}_one`,
      classification: unit.classification,
    })),
  });
  return {
    root,
    book,
    build,
    extracted,
    candidate: candidates[0].path,
    candidates: candidates.map((candidate) => candidate.path),
    identity,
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

function installApprovedWelcome(book) {
  const build = join(book, "book-build");
  const inventory = JSON.parse(readFileSync(join(build, "inventory.clean.json"), "utf8"));
  inventory.threads[0].claim_id = "claim-root";
  inventory.threads[0].approval_status = "approved";
  inventory.threads[1].claim_id = "claim-branch";
  inventory.threads[1].approval_status = "approved";
  writeJson(join(build, "inventory.clean.json"), inventory);
  const config = JSON.parse(readFileSync(join(build, "book-config.json"), "utf8"));
  const paths = Array.from({ length: 7 }, (_, index) => ({
    path_id: `path-${index + 1}`,
    label: index === 0 ? "Central thesis" : `Distinct path ${index + 1}`,
    status: "approved",
    rationale: `A human reviewer approved argumentative entrance ${index + 1}.`,
    representative_claim_ids: [index === 0 ? "claim-root" : "claim-branch"],
    items: [{
      thread: index === 0 ? "Root" : "Branch",
      description: index === 0
        ? "The central claim establishes the complete frame."
        : `The branch supplies independently reviewed entrance ${index + 1}.`,
    }],
  }));
  const fingerprint = objectHash(paths);
  config.welcome = {
    summary: ["A deliberately approved navigation model."],
    reading_paths: paths,
    paths_fingerprint: fingerprint,
    semantic_distinctness_review: {
      status: "approved",
      reviewer: {
        identity: "Independent Navigation Reviewer",
        role: "independent editorial reviewer",
      },
      reviewed_at: "2026-08-03T12:00:00.000Z",
      rationale: "The seven entrances were reviewed as intellectually distinct reading purposes.",
      method: "human_editorial_review",
      reviewed_paths_sha256: fingerprint,
    },
  };
  writeJson(join(build, "book-config.json"), config);
  return config;
}

test("release mode refuses to invent Welcome paths from thread order", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const path = join(book, "book-build", "book-config.json");
  const before = readFileSync(path, "utf8");
  const result = spawnSync(process.execPath, [script, book, "--release"], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /at least 7 explicitly approved Welcome paths.*thread order.*prohibited/i);
  assert.equal(readFileSync(path, "utf8"), before);
});

test("release mode consumes only exact approved claim-bound Welcome paths", (t) => {
  const book = fixture();
  t.after(() => rmSync(book, { recursive: true, force: true }));
  const approved = installApprovedWelcome(book);
  const result = spawnSync(process.execPath, [script, book, "--release"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const updated = JSON.parse(
    readFileSync(join(book, "book-build", "book-config.json"), "utf8"),
  );
  assert.deepEqual(updated.welcome, approved.welcome);
  assert.equal(existsSync(join(book, "notes", "Welcome.md")), false);
});

test("release Welcome rejects unknown claims and unsigned semantic distinctness", async (t) => {
  for (const [label, mutate, expected] of [
    ["unknown claim", (config) => {
      config.welcome.reading_paths[0].representative_claim_ids = ["claim-missing"];
    }, /unknown or unapproved claim ID.*claim-missing/i],
    ["string heuristic", (config) => {
      config.welcome.semantic_distinctness_review.method = "string_similarity";
    }, /signed human review/i],
  ]) {
    await t.test(label, () => {
      const book = fixture();
      t.after(() => rmSync(book, { recursive: true, force: true }));
      const config = installApprovedWelcome(book);
      mutate(config);
      writeJson(join(book, "book-build", "book-config.json"), config);
      const result = spawnSync(process.execPath, [script, book, "--release"], { encoding: "utf8" });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
    });
  }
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
  assert.match(generated, /createHash/);
  assert.match(generated, /source-unit:/);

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
        for (const name of [
          "source-unit-map.json",
          "coverage-ledger.json",
          "claim-ledger.json",
          "visual-inventory.json",
        ]) {
          assert.equal(
            existsSync(join(book, "book-build", name)),
            true,
            `${name} must exist before Synthesize begins`,
          );
        }
        writeJson(join(book, "book-build", "inventory.json"), {
          root_thread: "Root",
          concept_inventory: [],
          thread_skeleton: [],
          source_units: ["chapter.md"],
        });
        for (const name of [
          "chapter-map.md",
          "concept-inventory.md",
          "thread-skeleton.md",
        ]) {
          writeFileSync(
            join(book, "book-build", name),
            `# ${name}\n\n<!-- source-unit: chapter.md -->\n`,
          );
        }
        return {
          root_thread: "Root",
          concept_inventory: [],
          thread_skeleton: [],
        };
      }
      return {
        source_units: [{
          path: "chapter.md",
          synopsis: "A complete map.",
          concepts: [],
          claims: [],
          visual_candidates: [],
        }],
      };
    },
    () => {},
  );
  assert.deepEqual(phases, ["Map", "Synthesize"]);
  assert.equal(outcome.root_thread, "Root");
  assert.deepEqual(Object.keys(outcome.artifact_hashes).sort(), [
    "chapter-map.md",
    "claim-ledger.json",
    "concept-inventory.md",
    "coverage-ledger.json",
    "inventory.json",
    "source-unit-map.json",
    "thread-skeleton.md",
    "visual-inventory.json",
  ]);
  assert.ok(Object.values(outcome.artifact_hashes).every((hash) =>
    /^[a-f0-9]{64}$/u.test(hash)
  ));
  assert.ok(prompts.every((prompt) => prompt.includes("source-private")));
  const candidateMap = JSON.parse(
    readFileSync(join(book, "book-build", "source-unit-map.json"), "utf8"),
  );
  assert.equal(candidateMap.stage, "candidate");
  assert.deepEqual(candidateMap.units.map((unit) => unit.path), ["chapter.md"]);
  assert.match(candidateMap.source_manifest_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(
    JSON.parse(readFileSync(join(book, "book-build", "coverage-ledger.json"), "utf8"))
      .units[0].review_status,
    "candidate",
  );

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

test("mapping workflow rejects incomplete, duplicate, and unknown mapped inventories", async (t) => {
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
  const workflow = join(book, "book-build", "mapping-reconcile-workflow.mjs");
  const result = spawnSync(
    process.execPath,
    [workflowScript, book, "mapping", workflow],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const executable = readFileSync(workflow, "utf8").replace(
    "export const meta =",
    "const meta =",
  );
  const runWorkflow = new AsyncFunction("phase", "parallel", "agent", "log", executable);
  const mappedUnit = (path) => ({
    path,
    synopsis: "Mapped in full.",
    concepts: [],
    claims: [],
    visual_candidates: [],
  });

  for (const [label, sourceUnits, expected] of [
    ["missing", [], /missing mapped source unit.*chapter\.md/i],
    ["duplicate", [mappedUnit("chapter.md"), mappedUnit("chapter.md")], /duplicate mapped source unit.*chapter\.md/i],
    ["unknown", [mappedUnit("chapter.md"), mappedUnit("unknown.md")], /unknown mapped source unit.*unknown\.md/i],
  ]) {
    await t.test(label, async () => {
      let synthesized = false;
      await assert.rejects(
        runWorkflow(
          () => {},
          async (jobs) => Promise.all(jobs.map((job) => job())),
          async (_prompt, options) => {
            if (options.label === "synthesize") synthesized = true;
            return options.label === "synthesize"
              ? { root_thread: "Root", concept_inventory: [], thread_skeleton: [] }
              : { source_units: sourceUnits };
          },
          () => {},
        ),
        expected,
      );
      assert.equal(synthesized, false, "invalid maps must fail before synthesis");
    });
  }
});

test("mapping workflow verifies required artifact files, structure, coverage, and hashes", async (t) => {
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
  const workflow = join(book, "book-build", "mapping-artifacts-workflow.mjs");
  const result = spawnSync(
    process.execPath,
    [workflowScript, book, "mapping", workflow],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const executable = readFileSync(workflow, "utf8").replace(
    "export const meta =",
    "const meta =",
  );
  const runWorkflow = new AsyncFunction("phase", "parallel", "agent", "log", executable);
  const artifactNames = [
    "inventory.json",
    "chapter-map.md",
    "concept-inventory.md",
    "thread-skeleton.md",
  ];
  const clearArtifacts = () => {
    for (const name of artifactNames) {
      rmSync(join(book, "book-build", name), { force: true });
    }
  };
  const writeValidArtifacts = () => {
    writeJson(join(book, "book-build", "inventory.json"), {
      root_thread: "Root",
      concept_inventory: [],
      thread_skeleton: [],
      source_units: ["chapter.md"],
    });
    for (const name of artifactNames.slice(1)) {
      writeFileSync(
        join(book, "book-build", name),
        `# Verified\n\n<!-- source-unit: chapter.md -->\n`,
      );
    }
  };
  const run = (synthesize) => runWorkflow(
    () => {},
    async (jobs) => Promise.all(jobs.map((job) => job())),
    async (_prompt, options) => {
      if (options.label === "synthesize") {
        synthesize();
        return { root_thread: "Root", concept_inventory: [], thread_skeleton: [] };
      }
      return {
        source_units: [{
          path: "chapter.md",
          synopsis: "Mapped in full.",
          concepts: [],
          claims: [],
          visual_candidates: [],
        }],
      };
    },
    () => {},
  );

  clearArtifacts();
  await assert.rejects(run(() => {}), /required artifact.*inventory\.json/i);

  clearArtifacts();
  await assert.rejects(run(() => {
    writeFileSync(join(book, "book-build", "inventory.json"), "{bad json\n");
    for (const name of artifactNames.slice(1)) {
      writeFileSync(join(book, "book-build", name), "# Present\n");
    }
  }), /inventory\.json.*valid JSON/i);

  clearArtifacts();
  await assert.rejects(run(() => {
    writeValidArtifacts();
    writeFileSync(
      join(book, "book-build", "chapter-map.md"),
      "# Missing coverage\n",
    );
  }), /missing source unit.*chapter-map\.md.*chapter\.md/i);

  clearArtifacts();
  const outcome = await run(writeValidArtifacts);
  for (const name of artifactNames) {
    assert.equal(
      outcome.artifact_hashes[name],
      sha256(readFileSync(join(book, "book-build", name))),
    );
  }
});

test("builds a deterministic private source and prepares complete current config", (t) => {
  const root = mkdtempSync(join(tmpdir(), "booklib-source-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const book = join(root, "book");
  const extracted = join(root, "synthetic-extracted");
  const candidate = join(root, "synthetic-candidate.bin");
  mkdirSync(join(book, "book-build"), { recursive: true });
  mkdirSync(extracted);
  writeFileSync(join(extracted, "one.md"), "A synthetic source sentence.\n");
  writeFileSync(candidate, SYNTHETIC_CANDIDATE_BYTES);
  const identity = sourceIdentity({
    candidatePath: candidate,
    sourceRoot: extracted,
    chapters: [{ file: "one.md", bytes: "A synthetic source sentence.\n" }],
  });
  writeJson(join(book, "meta.json"), {
    id: "synthetic",
    title: "Synthetic Book",
    authors: ["Author"],
    description: "Synthetic source compatibility.",
  });
  writeJson(join(book, "book-build", "chapters.json"), {
    title: "Synthetic Book",
    author: "Author",
    presentation_id: identity.presentationId,
    candidates: identity.candidateBindings,
    extraction: identity.extraction,
    normalization_target: "book-build/source-private",
    source_root: identity.normalizedSource.root,
    frozen_at: "2026-08-03T00:00:00.000Z",
    chapters: [{
      source_unit_id: identity.normalizedFiles[0].source_unit_id,
      file: "one.md",
      bytes: identity.normalizedFiles[0].bytes,
      sha256: identity.normalizedFiles[0].sha256,
      candidate_id: identity.normalizedFiles[0].candidate_id,
      volume: identity.normalizedFiles[0].volume,
      chapter_index: 1,
      title: "One",
      slug: "book_001_one",
      classification: "substantive",
    }],
  });
  writeJson(
    join(book, "book-build", "source-manifest.json"),
    extractionValidatedManifest(identity),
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

test("source lifecycle blocks pre-extraction and incomplete validated states before reads", async (t) => {
  const cases = [
    ["pre-extraction pending", (fixture) => preExtractionManifest(fixture.identity), /stage.*pre-extraction.*extraction_validated/i],
    ["pre-extraction foreknowledge", (fixture) => {
      const manifest = preExtractionManifest(fixture.identity);
      manifest.candidates[0].bytes = fixture.identity.candidates[0].bytes;
      manifest.candidates[0].sha256 = fixture.identity.candidates[0].sha256;
      manifest.extraction = structuredClone(fixture.identity.extraction);
      return manifest;
    }, /stage.*pre-extraction.*extraction_validated/i],
    ["unsupported stage", (fixture) => {
      const manifest = extractionValidatedManifest(fixture.identity);
      manifest.stage = "extracting";
      return manifest;
    }, /unsupported source manifest stage/i],
    ["validated without extraction evidence", (fixture) => {
      const manifest = extractionValidatedManifest(fixture.identity);
      manifest.extraction.validation = null;
      return manifest;
    }, /extraction\.validation/i],
    ["finalized without frozen inputs", (fixture) => {
      const manifest = extractionValidatedManifest(fixture.identity);
      manifest.stage = "finalized";
      manifest.extraction.normalized_source = null;
      return manifest;
    }, /finalized.*normalized_source/i],
    ["finalized without prior deterministic output", (fixture) => {
      const manifest = extractionValidatedManifest(fixture.identity);
      manifest.stage = "finalized";
      return manifest;
    }, /finalized.*generated_at/i],
  ];

  for (const [label, manifestFor, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      writeJson(fixture.manifestPath, manifestFor(fixture));
      const before = readFileSync(fixture.manifestPath, "utf8");
      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("validated and finalized source manifests require exact numeric schema v2 before reads", async (t) => {
  const invalidSchemas = [
    ["missing", (manifest) => { delete manifest.schema_version; }],
    ["null", (manifest) => { manifest.schema_version = null; }],
    ["string", (manifest) => { manifest.schema_version = "2"; }],
    ["unsupported", (manifest) => { manifest.schema_version = 3; }],
  ];

  for (const stage of ["extraction_validated", "finalized"]) {
    for (const [schemaLabel, mutateSchema] of invalidSchemas) {
      await t.test(`${stage} ${schemaLabel}`, () => {
        const fixture = buildSourceFixture({ sourceExists: stage === "finalized" });
        t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
        let manifest = extractionValidatedManifest(fixture.identity);
        writeJson(fixture.manifestPath, manifest);
        if (stage === "finalized") {
          const setup = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
            encoding: "utf8",
          });
          assert.equal(setup.status, 0, setup.stderr);
          manifest = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
        }

        const inaccessibleCandidate = join(fixture.root, "inaccessible-candidate.bin");
        manifest.candidates[0].path = inaccessibleCandidate;
        for (const scope of AUTHORIZATION_SCOPES) {
          manifest.candidates[0].authorization_scopes[scope].candidate_path =
            inaccessibleCandidate;
        }
        manifest.extraction.normalized_source.candidates[0].path = inaccessibleCandidate;
        const specPath = join(fixture.build, "chapters.json");
        const spec = JSON.parse(readFileSync(specPath, "utf8"));
        spec.candidates[0].path = inaccessibleCandidate;
        spec.extraction.normalized_source.candidates[0].path = inaccessibleCandidate;
        writeJson(specPath, spec);
        rmSync(join(fixture.extracted, "one.md"), { force: true });
        mutateSchema(manifest);
        writeJson(fixture.manifestPath, manifest);
        const before = readFileSync(fixture.manifestPath, "utf8");
        const hadOutput = existsSync(join(fixture.build, "source-private"));

        const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
          encoding: "utf8",
        });
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /schema_version.*exact numeric 2/i);
        assert.doesNotMatch(result.stderr, /ENOENT|inaccessible-candidate|one\.md/i);
        assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
        assert.equal(existsSync(join(fixture.build, "source-private")), hadOutput);
      });
    }
  }
});

test("builds and deterministically reruns one presentation from two ordered volumes", (t) => {
  const fixture = buildSourceFixture({ candidateCount: 2 });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const reviewed = extractionValidatedManifest(fixture.identity);
  writeJson(fixture.manifestPath, reviewed);

  const first = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(first.status, 0, first.stderr);
  const firstBytes = readFileSync(fixture.manifestPath, "utf8");
  const finalized = JSON.parse(firstBytes);
  assert.equal(finalized.schema_version, 2);
  assert.equal(finalized.stage, "finalized");
  assert.deepEqual(finalized.candidates.map(({ id, order, volume }) => ({ id, order, volume })), [
    { id: "source-v1", order: 1, volume: "Volume 1" },
    { id: "source-v2", order: 2, volume: "Volume 2" },
  ]);
  assert.deepEqual(finalized.files.map(({ candidate_id, volume }) => ({ candidate_id, volume })), [
    { candidate_id: "source-v1", volume: "Volume 1" },
    { candidate_id: "source-v2", volume: "Volume 2" },
  ]);
  for (const field of [
    "candidates",
    "handling",
    "constraints",
    "intended_transformations",
    "intended_publication",
    "normalization_target",
    "extraction",
  ]) {
    assert.deepEqual(finalized[field], reviewed[field]);
  }

  const second = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(fixture.manifestPath, "utf8"), firstBytes);

  const drifted = JSON.parse(firstBytes);
  drifted.files[0].sha256 = "0".repeat(64);
  writeJson(fixture.manifestPath, drifted);
  const driftedBytes = readFileSync(fixture.manifestPath, "utf8");
  const rejected = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /finalized.*deterministic rerun output/i);
  assert.equal(readFileSync(fixture.manifestPath, "utf8"), driftedBytes);
});

test("multi-source bindings reject candidate, authorization, and unit ambiguity", async (t) => {
  const cases = [
    ["duplicate candidate id", ({ manifest }) => { manifest.candidates[1].id = manifest.candidates[0].id; }, /duplicate candidate id/i],
    ["candidate order mismatch", ({ manifest }) => { manifest.candidates[1].order = 1; }, /candidate order/i],
    ["candidate volume mismatch", ({ spec }) => { spec.candidates[1].volume = "Volume X"; }, /candidate.*volume.*mismatch/i],
    ["candidate fingerprint mismatch", ({ spec }) => { spec.candidates[1].sha256 = "0".repeat(64); }, /candidate.*sha256.*mismatch/i],
    ["reused volume approval", ({ manifest }) => {
      manifest.candidates[1].authorization_scopes.private_processing = structuredClone(
        manifest.candidates[0].authorization_scopes.private_processing,
      );
    }, /source-v2.*private_processing.*candidate_id|authorization.*reused/i],
    ["reused authorization id", ({ manifest }) => {
      manifest.candidates[1].authorization_scopes.private_processing.authorization_id =
        manifest.candidates[0].authorization_scopes.private_processing.authorization_id;
    }, /authorization_id.*reused/i],
    ["pending second-volume approval", ({ manifest }) => {
      manifest.candidates[1].authorization_scopes.private_processing.status = "pending";
    }, /source-v2.*private_processing.*pending/i],
    ["unknown unit candidate", ({ manifest, spec }) => {
      manifest.extraction.normalized_source.units[1].candidate_id = "source-v3";
      spec.extraction.normalized_source.units[1].candidate_id = "source-v3";
      spec.chapters[1].candidate_id = "source-v3";
    }, /unknown candidate.*source-v3/i],
    ["unreferenced candidate", ({ manifest, spec }) => {
      manifest.extraction.normalized_source.units.splice(1, 1);
      manifest.extraction.normalized_source.file_count = 1;
      spec.extraction.normalized_source.units.splice(1, 1);
      spec.extraction.normalized_source.file_count = 1;
      spec.chapters.splice(1, 1);
    }, /candidate.*source-v2.*no normalized unit/i],
    ["ambiguous source unit", ({ manifest, spec }) => {
      manifest.extraction.normalized_source.units[1].source_unit_id =
        manifest.extraction.normalized_source.units[0].source_unit_id;
      spec.extraction.normalized_source.units[1].source_unit_id =
        spec.extraction.normalized_source.units[0].source_unit_id;
      spec.chapters[1].source_unit_id = spec.chapters[0].source_unit_id;
    }, /duplicate source_unit_id/i],
  ];

  for (const [label, mutate, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false, candidateCount: 2 });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const manifest = extractionValidatedManifest(fixture.identity);
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      mutate({ fixture, manifest, spec });
      writeJson(fixture.manifestPath, manifest);
      writeJson(specPath, spec);
      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|v[12]-one\.md/i);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("candidate paths reject lexical and filesystem aliases before any source read", async (t) => {
  function bindCandidatePath(manifest, spec, index, path) {
    manifest.candidates[index].path = path;
    for (const scope of AUTHORIZATION_SCOPES) {
      manifest.candidates[index].authorization_scopes[scope].candidate_path = path;
    }
    manifest.extraction.normalized_source.candidates[index].path = path;
    spec.candidates[index].path = path;
    spec.extraction.normalized_source.candidates[index].path = path;
  }

  const cases = [
    ["dot-segment duplicate", ({ fixture, manifest, spec }) => {
      const canonical = join(fixture.root, "inaccessible-candidate.epub");
      bindCandidatePath(manifest, spec, 0, canonical);
      bindCandidatePath(
        manifest,
        spec,
        1,
        `${fixture.root}/./inaccessible-candidate.epub`,
      );
    }, /candidate.*path.*canonical/i],
    ["parent-segment duplicate", ({ fixture, manifest, spec }) => {
      const canonical = join(fixture.root, "inaccessible-candidate.epub");
      bindCandidatePath(manifest, spec, 0, canonical);
      bindCandidatePath(
        manifest,
        spec,
        1,
        `${fixture.root}/nested/../inaccessible-candidate.epub`,
      );
    }, /candidate.*path.*canonical/i],
    ["relative path", ({ manifest, spec }) => {
      bindCandidatePath(manifest, spec, 0, "relative-candidate.epub");
    }, /candidate.*path.*absolute/i],
    ["symlink alias", ({ fixture, manifest, spec }) => {
      const alias = join(fixture.root, "candidate-symlink.epub");
      symlinkSync(fixture.candidates[1], alias);
      bindCandidatePath(manifest, spec, 1, alias);
      manifest.candidates[0].sha256 = "0".repeat(64);
      manifest.extraction.normalized_source.candidates[0].sha256 = "0".repeat(64);
      spec.candidates[0].sha256 = "0".repeat(64);
      spec.extraction.normalized_source.candidates[0].sha256 = "0".repeat(64);
    }, /source-v2 candidate path.*canonical|symlink/i],
    ["hard-link inode alias", ({ fixture, manifest, spec }) => {
      rmSync(fixture.candidates[1]);
      linkSync(fixture.candidates[0], fixture.candidates[1]);
      for (const binding of [
        manifest.candidates[1],
        manifest.extraction.normalized_source.candidates[1],
        spec.candidates[1],
        spec.extraction.normalized_source.candidates[1],
      ]) {
        binding.bytes = manifest.candidates[0].bytes;
        binding.sha256 = manifest.candidates[0].sha256;
      }
    }, /duplicate candidate file identity|inode alias/i],
  ];

  for (const [label, mutate, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false, candidateCount: 2 });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const manifest = extractionValidatedManifest(fixture.identity);
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      mutate({ fixture, manifest, spec });
      writeJson(fixture.manifestPath, manifest);
      writeJson(specPath, spec);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|sha256 mismatch|v[12]-one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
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
      const skeleton = extractionValidatedManifest(fixture.identity);
      entry.update(skeleton.candidates[0].authorization_scopes);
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
  const skeleton = extractionValidatedManifest(fixture.identity);
  skeleton.candidates[0].authorization_scopes.private_processing.status = "pending";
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
      const skeleton = extractionValidatedManifest(fixture.identity);
      delete skeleton.candidates[0].authorization_scopes[missingScope];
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
      const skeleton = extractionValidatedManifest(fixture.identity);
      update(skeleton.candidates[0].authorization_scopes.private_processing);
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
      const skeleton = extractionValidatedManifest(fixture.identity);
      const record = skeleton.candidates[0].authorization_scopes[scope];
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
      const skeleton = extractionValidatedManifest(fixture.identity);
      skeleton.candidates[0].authorization_scopes[scope].permitted_scope = [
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
  const skeleton = extractionValidatedManifest(fixture.identity);
  skeleton.candidates[0].authorization_scopes.quotation_publication = authorizationRecord(
    "quotation_publication",
    "approved",
    {
      candidateId: skeleton.candidates[0].id,
      candidatePath: skeleton.candidates[0].path,
    },
  );
  skeleton.candidates[0].authorization_scopes.quotation_publication.permitted_scope = [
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
  const skeleton = extractionValidatedManifest(fixture.identity);
  skeleton.candidates[0].authorization_scopes.private_processing.permitted_scope = [
    "private_processing",
  ];
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const finalized = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
  assert.deepEqual(
    finalized.candidates[0].authorization_scopes.private_processing.permitted_scope,
    ["private_processing"],
  );
});

test("approved scopes accept only the four admissible evidence bases", async (t) => {
  for (const evidenceBasis of ADMISSIBLE_EVIDENCE_BASES) {
    await t.test(evidenceBasis, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = extractionValidatedManifest(fixture.identity);
      skeleton.candidates[0].authorization_scopes.private_processing.evidence_basis = evidenceBasis;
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
  const skeleton = extractionValidatedManifest(fixture.identity);
  writeJson(fixture.manifestPath, skeleton);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  const finalized = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
  for (const scope of AUTHORIZATION_SCOPES.slice(1)) {
    assert.deepEqual(
      finalized.candidates[0].authorization_scopes[scope],
      authorizationRecord(scope, "pending", {
        candidateId: finalized.candidates[0].id,
        candidatePath: finalized.candidates[0].path,
      }),
    );
  }
});

test("an approved publication scope also requires complete admissible evidence", (t) => {
  const fixture = buildSourceFixture({ sourceExists: false });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = extractionValidatedManifest(fixture.identity);
  skeleton.candidates[0].authorization_scopes.quotation_publication = authorizationRecord(
    "quotation_publication",
    "approved",
    {
      candidateId: skeleton.candidates[0].id,
      candidatePath: skeleton.candidates[0].path,
    },
  );
  skeleton.candidates[0].authorization_scopes.quotation_publication.evidence_basis = "request_to_process";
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
      const skeleton = extractionValidatedManifest(fixture.identity);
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

test("source identity records fail closed before any normalized source access", async (t) => {
  const cases = [
    ["candidate identity", (fixture, skeleton) => { delete skeleton.candidates[0].id; }, /candidates\[0\]\.id/i],
    ["candidate edition", (fixture, skeleton) => { delete skeleton.candidates[0].edition.publisher; }, /candidates\[0\]\.edition\.publisher/i],
    ["candidate path", (fixture, skeleton) => { delete skeleton.candidates[0].path; }, /candidates\[0\]\.path/i],
    ["candidate bytes", (fixture, skeleton) => { skeleton.candidates[0].bytes = -1; }, /candidates\[0\]\.bytes/i],
    ["candidate hash", (fixture, skeleton) => { skeleton.candidates[0].sha256 = "bad"; }, /candidates\[0\]\.sha256/i],
    ["presentation identity", (fixture, skeleton) => { skeleton.presentation_id = "different"; }, /presentation_id/i],
    ["missing normalized binding", (fixture, skeleton) => { delete skeleton.extraction.normalized_source; }, /normalized_source/i],
    ["normalized root", (fixture, skeleton) => { skeleton.extraction.normalized_source.root = join(fixture.root, "other"); }, /extraction.*reviewed manifest/i],
    ["normalized candidate identity", (fixture, skeleton) => { skeleton.extraction.normalized_source.candidates[0].id = "different"; }, /candidate id mismatch/i],
    ["normalized candidate hash", (fixture, skeleton) => { skeleton.extraction.normalized_source.candidates[0].sha256 = "0".repeat(64); }, /candidate sha256 mismatch/i],
    ["normalized corpus hash", (fixture, skeleton) => { skeleton.extraction.normalized_source.corpus_sha256 = "bad"; }, /corpus_sha256/i],
    ["normalized file count", (fixture, skeleton) => { skeleton.extraction.normalized_source.file_count = 0; }, /file_count/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = extractionValidatedManifest(fixture.identity);
      update(fixture, skeleton);
      writeJson(fixture.manifestPath, skeleton);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source identity must agree across meta, chapters, and reviewed manifest", async (t) => {
  const cases = [
    ["meta presentation mismatch", (fixture) => {
      const meta = JSON.parse(readFileSync(join(fixture.book, "meta.json"), "utf8"));
      meta.id = "other-presentation";
      writeJson(join(fixture.book, "meta.json"), meta);
    }, /presentation_id.*meta/i],
    ["chapters presentation mismatch", (fixture) => {
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.presentation_id = "other-presentation";
      writeJson(specPath, spec);
    }, /presentation_id.*chapters/i],
    ["candidate approval reused for another source", (fixture) => {
      const otherCandidate = join(fixture.root, "other-candidate.bin");
      const otherRoot = join(fixture.root, "other-normalized");
      writeFileSync(otherCandidate, "Other candidate bytes.\n");
      mkdirSync(otherRoot);
      writeFileSync(join(otherRoot, "one.md"), "Other normalized bytes.\n");
      const other = sourceIdentity({
        candidatePath: otherCandidate,
        candidateBytes: "Other candidate bytes.\n",
        sourceRoot: otherRoot,
        chapters: [{ file: "one.md", bytes: "Other normalized bytes.\n" }],
      });
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.candidates = other.candidateBindings;
      spec.extraction = other.extraction;
      spec.source_root = other.normalizedSource.root;
      spec.chapters[0].source_unit_id = other.normalizedFiles[0].source_unit_id;
      spec.chapters[0].candidate_id = other.normalizedFiles[0].candidate_id;
      spec.chapters[0].volume = other.normalizedFiles[0].volume;
      spec.chapters[0].bytes = other.normalizedFiles[0].bytes;
      spec.chapters[0].sha256 = other.normalizedFiles[0].sha256;
      writeJson(specPath, spec);
    }, /chapters\.json candidates.*candidate.*mismatch/i],
    ["normalized root mismatch", (fixture) => {
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.source_root = fixture.root;
      writeJson(specPath, spec);
    }, /source_root.*normalized_source\.root/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = extractionValidatedManifest(fixture.identity);
      writeJson(fixture.manifestPath, skeleton);
      update(fixture);
      const before = readFileSync(fixture.manifestPath, "utf8");

      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("candidate binding compares reviewed fields without depending on JSON key order", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  writeJson(fixture.manifestPath, extractionValidatedManifest(fixture.identity));
  const specPath = join(fixture.build, "chapters.json");
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  const candidate = spec.candidates[0];
  spec.candidates[0] = {
    sha256: candidate.sha256,
    bytes: candidate.bytes,
    path: candidate.path,
    volume: candidate.volume,
    edition: {
      language: candidate.edition.language,
      year: candidate.edition.year,
      publisher: candidate.edition.publisher,
      title: candidate.edition.title,
    },
    order: candidate.order,
    id: candidate.id,
  };
  writeJson(specPath, spec);

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("source build rejects duplicate normalized source paths", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const specPath = join(fixture.build, "chapters.json");
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  spec.chapters.push({
    ...structuredClone(spec.chapters[0]),
    chapter_index: 2,
    title: "Duplicate",
    slug: "book_002_duplicate",
  });
  writeJson(specPath, spec);
  writeJson(fixture.manifestPath, extractionValidatedManifest(fixture.identity));

  const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate chapter source path.*one\.md/i);
  assert.equal(existsSync(join(fixture.build, "source-private")), false);
});

test("source fingerprints bind approvals to the exact candidate and normalized bytes", async (t) => {
  const cases = [
    ["candidate size/hash mismatch", (fixture) => {
      writeFileSync(fixture.candidate, "Mutated reviewed candidate bytes.\n");
    }, /candidate.*(?:bytes|sha256).*mismatch/i],
    ["chapter size/hash mismatch", (fixture) => {
      writeFileSync(join(fixture.extracted, "one.md"), "Mutated normalized bytes.\n");
    }, /one\.md.*(?:bytes|sha256).*mismatch/i],
    ["declared chapter fingerprint mismatch", (fixture) => {
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.chapters[0].sha256 = "0".repeat(64);
      writeJson(specPath, spec);
    }, /one\.md.*sha256.*mismatch/i],
    ["declared corpus fingerprint mismatch", (fixture) => {
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.extraction.normalized_source.corpus_sha256 = "0".repeat(64);
      const skeleton = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
      skeleton.extraction.normalized_source.corpus_sha256 = "0".repeat(64);
      writeJson(specPath, spec);
      writeJson(fixture.manifestPath, skeleton);
    }, /normalized source corpus_sha256 mismatch/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      writeJson(fixture.manifestPath, extractionValidatedManifest(fixture.identity));
      update(fixture);
      const before = readFileSync(fixture.manifestPath, "utf8");
      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source paths must be canonical, contained regular files without symlinks", async (t) => {
  const cases = [
    ["outside-root traversal", (fixture) => {
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      spec.chapters[0].file = "../outside.md";
      writeJson(specPath, spec);
    }, /unsafe chapter source path/i],
    ["source root symlink", (fixture) => {
      const linkedRoot = join(fixture.root, "linked-normalized");
      symlinkSync(fixture.extracted, linkedRoot, "dir");
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      const skeleton = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
      spec.source_root = linkedRoot;
      spec.extraction.normalized_source.root = linkedRoot;
      skeleton.extraction.normalized_source.root = linkedRoot;
      writeJson(specPath, spec);
      writeJson(fixture.manifestPath, skeleton);
    }, /source root.*canonical|symlink/i],
    ["source file symlink", (fixture) => {
      const outside = join(fixture.root, "outside.md");
      writeFileSync(outside, SYNTHETIC_SOURCE_BYTES);
      rmSync(join(fixture.extracted, "one.md"));
      symlinkSync(outside, join(fixture.extracted, "one.md"));
    }, /one\.md.*symlink|canonical|contained/i],
    ["intermediate directory symlink", (fixture) => {
      const outside = join(fixture.root, "outside-directory");
      mkdirSync(outside);
      const sourceBytes = SYNTHETIC_SOURCE_BYTES.replace("source", "Volume 1 source");
      writeFileSync(join(outside, "one.md"), sourceBytes);
      symlinkSync(outside, join(fixture.extracted, "nested"), "dir");
      rmSync(join(fixture.extracted, "one.md"));
      const specPath = join(fixture.build, "chapters.json");
      const spec = JSON.parse(readFileSync(specPath, "utf8"));
      const skeleton = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
      spec.chapters[0].file = "nested/one.md";
      spec.extraction.normalized_source.units[0].path = "nested/one.md";
      skeleton.extraction.normalized_source.units[0].path = "nested/one.md";
      const corpus = corpusSha256([{
        path: "nested/one.md",
        bytes: Buffer.from(sourceBytes),
      }]);
      spec.extraction.normalized_source.corpus_sha256 = corpus;
      skeleton.extraction.normalized_source.corpus_sha256 = corpus;
      writeJson(specPath, spec);
      writeJson(fixture.manifestPath, skeleton);
    }, /nested\/one\.md.*symlink|canonical|contained/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture();
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      writeJson(fixture.manifestPath, extractionValidatedManifest(fixture.identity));
      update(fixture);
      const before = readFileSync(fixture.manifestPath, "utf8");
      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source governance records require concrete, scope-consistent policy shapes", async (t) => {
  const cases = [
    ["quotation handling object", (skeleton) => { skeleton.handling.text_quotations = null; }, /handling\.text_quotations/i],
    ["quotation constraints", (skeleton) => { skeleton.handling.text_quotations.constraints = []; }, /handling\.text_quotations\.constraints/i],
    ["visual constraints", (skeleton) => { skeleton.handling.source_visuals.constraints = ["pending"]; }, /handling\.source_visuals\.constraints/i],
    ["storage constraint", (skeleton) => { skeleton.constraints.storage = "TBD"; }, /constraints\.storage/i],
    ["redistribution boolean", (skeleton) => { skeleton.constraints.redistribution = "false"; }, /constraints\.redistribution/i],
    ["transformations list", (skeleton) => { skeleton.intended_transformations = []; }, /intended_transformations/i],
    ["transformation value", (skeleton) => { skeleton.intended_transformations = ["placeholder"]; }, /intended_transformations/i],
    ["quotation publication entry", (skeleton) => { delete skeleton.intended_publication.quotations; }, /intended_publication\.quotations/i],
    ["publication scope mapping", (skeleton) => { skeleton.intended_publication.source_visuals.authorization_scope = "quotation_publication"; }, /intended_publication\.source_visuals.*authorization_scope/i],
    ["publication status consistency", (skeleton) => { skeleton.intended_publication.derived_diagrams.status = "approved"; }, /intended_publication\.derived_diagrams.*status/i],
    ["unsafe normalization target", (skeleton) => { skeleton.normalization_target = "../public"; }, /normalization_target/i],
  ];

  for (const [label, update, expected] of cases) {
    await t.test(label, () => {
      const fixture = buildSourceFixture({ sourceExists: false });
      t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
      const skeleton = extractionValidatedManifest(fixture.identity);
      update(skeleton);
      writeJson(fixture.manifestPath, skeleton);
      const before = readFileSync(fixture.manifestPath, "utf8");
      const result = spawnSync(process.execPath, [buildSourceScript, fixture.book], {
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
      assert.doesNotMatch(result.stderr, /ENOENT|one\.md/i);
      assert.equal(readFileSync(fixture.manifestPath, "utf8"), before);
      assert.equal(existsSync(join(fixture.build, "source-private")), false);
    });
  }
});

test("source finalization merges hashes and units without rewriting governance", (t) => {
  const fixture = buildSourceFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const skeleton = extractionValidatedManifest(fixture.identity);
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
  const skeleton = extractionValidatedManifest(fixture.identity);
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
