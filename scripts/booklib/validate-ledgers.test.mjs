import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { deriveMilestone } from "./derive-milestone.mjs";
import { BOOK_TYPES, bookTypeOf, notesInventoryHash } from "./validate-ledgers.mjs";

const CLI = new URL("./validate-ledgers.mjs", import.meta.url);
const SCHEMA = new URL("./ledger-schema.json", import.meta.url);
const HASH = /^[a-f0-9]{64}$/u;

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function hashObject(value) {
  return sha256(JSON.stringify(canonical(value)));
}

function planningCore(profile) {
  const core = Object.fromEntries(Object.entries(profile).filter(([key]) =>
    ![
      "profile_fingerprint",
      "editorial_approval",
      "independent_approval",
      "reviewer_separation_exception",
    ].includes(key)
  ));
  if (core.thread_exception && typeof core.thread_exception === "object") {
    core.thread_exception = Object.fromEntries(
      Object.entries(core.thread_exception).filter(([key]) => key !== "independent_approval"),
    );
  }
  return core;
}

function writeJson(path, value) {
  const bytes = json(value);
  writeFileSync(path, bytes);
  return sha256(bytes);
}

function sectionRecordsHash(files) {
  const hash = createHash("sha256");
  for (const [name, bytes] of [...files].sort(([left], [right]) => left.localeCompare(right, "en"))) {
    hash.update(name);
    hash.update("\0");
    hash.update(bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function acceptedDimensions(kind) {
  const names = kind === "concept"
    ? ["definition", "operation", "source_grounding", "boundaries", "book_role"]
    : ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"];
  return names.map((dimension) => ({
    dimension,
    score: 2,
    rationale: `The rendered ${kind} fulfills the ${dimension} function with source-specific explanatory prose.`,
  }));
}

function reviewer(identity, role, extra = {}) {
  return {
    status: "approved",
    reviewer: { identity, role },
    reviewed_at: "2026-08-03T12:00:00.000Z",
    rationale: "The complete synthetic artifact set was reviewed against the frozen source and release contract.",
    ...extra,
  };
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "book-ledgers-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  mkdirSync(build, { recursive: true });

  const sourceFingerprint = "a".repeat(64);
  const sourceManifest = {
    schema_version: 2,
    stage: "finalized",
    presentation_id: "synthetic-large-book",
    generated_at: "2026-08-03T10:00:00.000Z",
    corpus_sha256: sourceFingerprint,
    candidates: [{
      id: "source-v1",
      authorization_scopes: {
        private_processing: { status: "approved" },
        quotation_publication: { status: "approved" },
        source_visual_publication: { status: "approved" },
        derived_diagram_publication: { status: "approved" }
      }
    }],
    files: [
      { source_unit_id: "unit-1", order: 1, path: "unit-1.md", chapter_index: 1, classification: "substantive", candidate_id: "source-v1" },
      { source_unit_id: "unit-2", order: 2, path: "unit-2.md", chapter_index: 2, classification: "substantive", candidate_id: "source-v1" }
    ]
  };
  const sourceManifestPath = join(build, "source-manifest.json");
  const sourceManifestSha256 = writeJson(sourceManifestPath, sourceManifest);

  writeJson(join(build, "chapters.json"), {
    chapters: [
      { chapter_index: 1, title: "Chapter One" },
      { chapter_index: 2, title: "Chapter Two" }
    ]
  });
  writeJson(join(build, "concept-inventory.json"), {
    schema_version: 1,
    presentation_id: "synthetic-large-book",
    concepts: [{
      name: "Synthetic mechanism",
      definition: "The mechanism the fixture exercises end to end.",
      why: "It anchors coverage, sections, and decoder acceptance.",
      boundary: "It exists only inside the synthetic fixture."
    }]
  });

  const imageManifest = {
    schema_version: 1,
    files: [{
      path: "figure.png",
      publishable: true,
      sha256: "b".repeat(64),
      bytes: 100,
      mime: "image/png",
      width: 100,
      height: 80,
      provenance: "Synthetic rights-cleared source figure",
      rights: "Approved for this publication"
    }]
  };
  const imageManifestPath = join(book, "image-manifest.json");
  const imageManifestSha256 = writeJson(imageManifestPath, imageManifest);
  writeJson(join(build, "image-manifest.json"), imageManifest);

  const claims = Array.from({ length: 33 }, (_, index) => {
    const number = index + 1;
    const parent = number === 1 ? null : number <= 9 ? "claim-1" : `claim-${2 + ((number - 10) % 8)}`;
    return {
      claim_id: `claim-${number}`,
      canonical_claim: `Distinct synthetic claim ${number} explains mechanism ${number}.`,
      evidence: [{ source_unit_id: number % 2 ? "unit-1" : "unit-2", locator: `section-${number}` }],
      qualifications: [`Qualification ${number}`],
      parent_claim_id: parent,
      parent_relationship: parent ? "elaborates" : null,
      distinction_from_neighbors: `Claim ${number} has a separately reviewed explanatory role.`,
      reasoning_steps: [`Premise ${number}`, `Inference ${number}`],
      concepts: [`Concept ${number}`],
      disposition: "accepted",
      editorial_form_review: {
        candidate_shape: "claim",
        disposition: "accepted",
        rationale: "A human editor confirmed this is a supported explanatory proposition."
      },
      independent_review_outcome: reviewer("Independent Reviewer", "independent gap reviewer")
    };
  });

  const sourceUnitMap = {
    schema_version: 1,
    stage: "mapped",
    source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: sourceFingerprint,
    units: sourceManifest.files.map((file) => ({
      source_unit_id: file.source_unit_id,
      order: file.order,
      path: file.path,
      classification: file.classification,
      heading: `Heading ${file.order}`,
      synopsis: `Complete synopsis for source unit ${file.order}.`,
      role: "Develops a major part of the book's reasoning.",
      visual_references: file.order === 1 ? ["visual-1"] : [],
      cross_unit_relationships: [],
      mapping_status: "independently_reviewed"
    }))
  };
  const sourceUnitMapSha256 = writeJson(join(build, "source-unit-map.json"), sourceUnitMap);

  const coverageLedger = {
    schema_version: 1,
    source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: sourceFingerprint,
    units: sourceManifest.files.map((file) => ({
      source_unit_id: file.source_unit_id,
      concepts: ["Synthetic mechanism"],
      claim_ids: claims.filter((claim) => claim.evidence.some((entry) => entry.source_unit_id === file.source_unit_id)).map((claim) => claim.claim_id),
      reasoning: ["The unit connects evidence to its assigned claims."],
      qualifications: ["The synthetic fixture is bounded."],
      objections: [],
      examples: ["A synthetic example"],
      evidence: [{ locator: `source:${file.source_unit_id}` }],
      note_coverage: ["Root Argument"],
      exclusions: [],
      gaps: [],
      review_status: "independently_reviewed"
    })),
    aggregate_review: reviewer("Independent Reviewer", "independent gap reviewer")
  };
  const coverageLedgerSha256 = writeJson(join(build, "coverage-ledger.json"), coverageLedger);

  const claimLedger = {
    schema_version: 1,
    source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: sourceFingerprint,
    claims,
    semantic_distinctness_review: reviewer("Independent Reviewer", "independent gap reviewer", {
      method: "human_editorial_review"
    })
  };
  const claimLedgerSha256 = writeJson(join(build, "claim-ledger.json"), claimLedger);

  const threads = claims.map((claim, index) => {
    const number = index + 1;
    const parentThreadId = number === 1 ? null : number <= 9 ? "thread-1" : `thread-${2 + ((number - 10) % 8)}`;
    return {
      thread_id: `thread-${number}`,
      thread_name: number === 1 ? "Root Argument" : `Argument ${number}`,
      claim_id: claim.claim_id,
      parent_thread_id: parentThreadId,
      relationship: parentThreadId ? "elaborates" : null,
      depth: number === 1 ? 1 : number <= 9 ? 2 : 3,
      approval_status: "approved"
    };
  });
  const threadSkeleton = {
    schema_version: 1,
    source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: sourceFingerprint,
    threads
  };
  const threadSkeletonSha256 = writeJson(join(build, "thread-skeleton.json"), threadSkeleton);

  const visualInventory = {
    schema_version: 1,
    source_manifest_sha256: sourceManifestSha256,
    image_manifest_sha256: imageManifestSha256,
    source_fingerprint: sourceFingerprint,
    units: [
      { source_unit_id: "unit-1", visually_essential: true, rationale: "The figure carries an argumentative comparison.", candidate_ids: ["visual-1"] },
      { source_unit_id: "unit-2", visually_essential: false, rationale: "The reasoning is textual.", candidate_ids: [] }
    ],
    candidates: [{
      visual_id: "visual-1",
      source_unit_id: "unit-1",
      candidate_id: "source-v1",
      source_order: 1,
      argumentative_role: "Compares two mechanisms that the text discusses together.",
      essential: true,
      disposition: "selected",
      exclusion_reason: null,
      selected_asset: "figure.png",
      publication_kind: "source_visual",
      authorization_scope: "source_visual_publication",
      rights_decision: { status: "approved", basis: "Recorded project permission", reviewed_at: "2026-08-03T11:00:00.000Z" },
      target_claim_ids: ["claim-1"]
    }]
  };
  const visualInventorySha256 = writeJson(join(build, "visual-inventory.json"), visualInventory);

  const planningCoreValue = {
    schema_version: 1,
    source_manifest_sha256: sourceManifestSha256,
    image_manifest_sha256: imageManifestSha256,
    source_fingerprint: sourceFingerprint,
    source_scale: { classification: "standard_full_length", substantive_unit_count: 2, word_count: 60000 },
    adaptive_depth_rationale: "The source supports thirty-three distinct claims across eight major argumentative regions.",
    thread_planning_band: { minimum: 30, maximum: 45 },
    thread_exception: null,
    welcome_path_minimum: 7,
    visual_obligations: ["Preserve the essential comparison in unit-1."],
    formal_content_obligations: [],
    primary_shelf_proposal: { shelf_id: "understand-communicate", rationale: "The source asks how models communicate knowledge." },
    generated_at: "2026-08-03T11:00:00.000Z"
  };
  const profileFingerprint = hashObject(planningCoreValue);
  const reviewedArtifactHashes = {
    source_manifest: sourceManifestSha256,
    source_unit_map: sourceUnitMapSha256,
    coverage_ledger: coverageLedgerSha256,
    claim_ledger: claimLedgerSha256,
    thread_skeleton: threadSkeletonSha256,
    visual_inventory: visualInventorySha256,
    image_manifest: imageManifestSha256,
    profile_fingerprint: profileFingerprint
  };
  const bookProfile = {
    ...planningCoreValue,
    profile_fingerprint: profileFingerprint,
    editorial_approval: reviewer("Lead Editor", "lead editor", { reviewed_artifact_hashes: reviewedArtifactHashes }),
    independent_approval: reviewer("Independent Reviewer", "independent gap reviewer", { reviewed_artifact_hashes: reviewedArtifactHashes })
  };
  writeJson(join(build, "book-profile.json"), bookProfile);

  const readingPaths = Array.from({ length: 7 }, (_, index) => ({
    path_id: `path-${index + 1}`,
    label: index === 0 ? "Central thesis" : `Distinct route ${index + 1}`,
    status: "approved",
    rationale: `This route represents a different argumentative region ${index + 1}.`,
    representative_claim_ids: [`claim-${index + 1}`],
    items: [{
      thread: index === 0 ? "Root Argument" : `Argument ${index + 1}`,
      description: `Read the independently approved argument ${index + 1}.`
    }]
  }));
  const pathsFingerprint = hashObject(readingPaths);
  const bookConfig = {
    meta: { id: "synthetic-large-book", title: "Synthetic Large Book", authors: ["Author"], description: "A complete synthetic fixture." },
    root_thread: "Root Argument",
    welcome: {
      summary: ["A complete synthetic editorial graph."],
      reading_paths: readingPaths,
      paths_fingerprint: pathsFingerprint,
      semantic_distinctness_review: reviewer("Independent Navigation Reviewer", "independent editorial reviewer", {
        method: "human_editorial_review",
        reviewed_paths_sha256: pathsFingerprint
      })
    }
  };
  writeJson(join(build, "book-config.json"), bookConfig);

  const sectionsDirectory = join(build, "sections");
  const notesDirectory = join(book, "notes");
  mkdirSync(sectionsDirectory, { recursive: true });
  mkdirSync(join(notesDirectory, "concepts"), { recursive: true });
  mkdirSync(join(notesDirectory, "threads"), { recursive: true });
  const conceptRecord = {
    concept_id: "concept-synthetic-mechanism",
    decoder_role: "central",
    name: "Synthetic mechanism",
    key_examples: sourceManifest.files.map((unit) => ({
      label: `Mechanism in ${unit.source_unit_id}`,
      source: { file: unit.path, source_unit_id: unit.source_unit_id },
    })),
  };
  const threadRecords = claims.map((claim, index) => ({
    claim_id: claim.claim_id,
    decoder_role: index === 0 ? "root" : index < 9 ? "major" : "supporting",
    name: threads[index].thread_name,
    ...(threads[index].parent_thread_id
      ? {
        parent: threads.find(
          (candidate) => candidate.thread_id === threads[index].parent_thread_id,
        ).thread_name,
      }
      : {}),
    points: claim.evidence.map((entry) => ({
      label: `Reasoning for ${claim.claim_id}`,
      source: {
        file: sourceManifest.files.find((unit) => unit.source_unit_id === entry.source_unit_id).path,
        source_unit_id: entry.source_unit_id,
      },
    })),
    concrete_anchors: claim.evidence.map((entry) => ({
      label: `Anchor for ${claim.claim_id}`,
      source: {
        file: sourceManifest.files.find((unit) => unit.source_unit_id === entry.source_unit_id).path,
        source_unit_id: entry.source_unit_id,
      },
    })),
  }));
  const sectionPath = join(sectionsDirectory, "01-decoder-records.json");
  const writeSectionRecords = (records = threadRecords) => {
    const bytes = json({ concepts: [conceptRecord], threads: records });
    writeFileSync(sectionPath, bytes);
    return sectionRecordsHash([["01-decoder-records.json", bytes]]);
  };
  writeSectionRecords();

  const conceptNotePath = join(notesDirectory, "concepts", "Synthetic mechanism.md");
  writeFileSync(conceptNotePath, "# Synthetic mechanism\n\nA complete source-grounded concept decoder.\n");
  for (const record of threadRecords) {
    writeFileSync(
      join(notesDirectory, "threads", `${record.name}.md`),
      `# ${record.name}\n\nA complete source-grounded argument decoder for ${record.claim_id}.\n`,
    );
  }
  const validationReportPath = join(build, "validation-report.json");
  const writeDecoderAcceptance = (records = threadRecords) => {
    const acceptedNotes = [{
      kind: "concept",
      id: conceptRecord.concept_id,
      path: "concepts/Synthetic mechanism.md",
      note_sha256: sha256(readFileSync(conceptNotePath)),
      disposition: "accepted",
      dimensions: acceptedDimensions("concept"),
    }, ...records.map((record) => {
      const path = `threads/${record.name}.md`;
      return {
        kind: "thread",
        id: record.claim_id,
        path,
        note_sha256: sha256(readFileSync(join(notesDirectory, path))),
        disposition: "accepted",
        dimensions: acceptedDimensions("thread"),
      };
    })];
    writeJson(validationReportPath, {
      schema_version: 1,
      status: "passed",
      decoder_acceptance: {
        rubric_version: 1,
        status: "passed",
        section_records_sha256: sectionRecordsHash([[
          "01-decoder-records.json",
          readFileSync(sectionPath),
        ]]),
        notes: acceptedNotes,
        review: {
          method: "human_decoder_review",
          reviewer: { identity: "Decoder Reviewer", role: "decoder realization reviewer" },
          reviewed_at: "2026-08-03T13:00:00.000Z",
        },
      },
    });
  };
  writeDecoderAcceptance();

  writeFileSync(join(book, "meta.json"), json({
    id: "synthetic-large-book",
    title: "Synthetic Large Book",
  }));
  writeJson(join(build, "quote-review.json"), {
    waivers: [],
    audit: {
      status: "passed",
      release: true,
      notes_inventory_sha256: notesInventoryHash(book),
      quote_count: 0,
      hard_failures: 0,
      unresolved_warnings: 0,
      audited_at: "2026-08-03T14:00:00.000Z",
    },
  });

  // A current schema-v2 coordinator handoff projection bound to this
  // fixture's exact workspace bytes (release-mode hard cut).
  const handoffPaths = [
    "source-manifest.json", "source-unit-map.json", "coverage-ledger.json",
    "claim-ledger.json", "thread-skeleton.json", "visual-inventory.json",
    "book-profile.json", "book-config.json",
  ];
  const handoffFiles = handoffPaths
    .map((name) => {
      const bytes = readFileSync(join(build, name));
      return {
        path: `book-build/${name}`,
        type: "file",
        bytes: bytes.byteLength,
        sha256: sha256(bytes),
      };
    })
    .sort((left, right) => (left.path < right.path ? -1 : 1));
  writeJson(join(build, "handoff.json"), {
    schema_version: 2, kind: "handoff", presentation_id: "synthetic-large-book",
    workspace_root: "examples/synthetic-large-book",
    artifact_fingerprint: hashObject(handoffFiles),
    milestone: "release-eligible",
    gate_observations: [], acceptance_event_ids: ["a".repeat(64)],
    checkpoint_id: null, batch_id: "batch-1", attempt_id: "attempt-1", epoch: 1,
    blockers: [], next_transition: "release-eligible",
    decoder_binding_sha256: null, publication_reference: null,
    implementation_version: "bookops 0.1.0", generated_at: "2026-08-03T12:00:00.000Z",
  });

  const result = {
    root, book, build, conceptRecord, sectionPath, threadRecords, validationReportPath,
    read(name) { return JSON.parse(readFileSync(join(build, name), "utf8")); },
    write(name, value) { return writeJson(join(build, name), value); }
  };
  result.refreshWelcomeFingerprint = () => {
    const config = result.read("book-config.json");
    const fingerprint = hashObject(config.welcome.reading_paths);
    config.welcome.paths_fingerprint = fingerprint;
    config.welcome.semantic_distinctness_review.reviewed_paths_sha256 = fingerprint;
    result.write("book-config.json", config);
  };
  result.refreshHandoffFingerprint = () => {
    const handoff = result.read("handoff.json");
    const paths = [
      "source-manifest.json", "source-unit-map.json", "coverage-ledger.json",
      "claim-ledger.json", "thread-skeleton.json", "visual-inventory.json",
      "book-profile.json", "book-config.json",
    ];
    const files = paths
      .map((name) => {
        const bytes = readFileSync(join(build, name));
        return {
          path: `book-build/${name}`,
          type: "file",
          bytes: bytes.byteLength,
          sha256: sha256(bytes),
        };
      })
      .sort((left, right) => (left.path < right.path ? -1 : 1));
    handoff.artifact_fingerprint = hashObject(files);
    result.write("handoff.json", handoff);
  };
  result.refreshProfileBindings = () => {
    const profile = result.read("book-profile.json");
    const profileFingerprint = hashObject(planningCore(profile));
    profile.profile_fingerprint = profileFingerprint;
    const hashes = {
      source_manifest: sha256(readFileSync(join(build, "source-manifest.json"))),
      source_unit_map: sha256(readFileSync(join(build, "source-unit-map.json"))),
      coverage_ledger: sha256(readFileSync(join(build, "coverage-ledger.json"))),
      claim_ledger: sha256(readFileSync(join(build, "claim-ledger.json"))),
      thread_skeleton: sha256(readFileSync(join(build, "thread-skeleton.json"))),
      visual_inventory: sha256(readFileSync(join(build, "visual-inventory.json"))),
      image_manifest: sha256(readFileSync(join(book, "image-manifest.json"))),
      profile_fingerprint: profileFingerprint
    };
    profile.editorial_approval.reviewed_artifact_hashes = hashes;
    profile.independent_approval.reviewed_artifact_hashes = hashes;
    if (profile.thread_exception?.independent_approval) {
      profile.thread_exception.independent_approval.reviewed_artifact_hashes = hashes;
    }
    result.write("book-profile.json", profile);
  };
  result.approveSameReviewerException = () => {
    const coverage = result.read("coverage-ledger.json");
    coverage.aggregate_review.reviewer = { identity: "Lead Editor", role: "lead editor" };
    result.write("coverage-ledger.json", coverage);
    const claims = result.read("claim-ledger.json");
    claims.semantic_distinctness_review.reviewer = { identity: "Lead Editor", role: "lead editor" };
    result.write("claim-ledger.json", claims);
    const config = result.read("book-config.json");
    config.welcome.semantic_distinctness_review.reviewer = {
      identity: "Lead Editor",
      role: "lead editor",
    };
    result.write("book-config.json", config);
    const profile = result.read("book-profile.json");
    profile.independent_approval.reviewer = {
      identity: "Lead Editor",
      role: "lead editor and independent reviewer",
    };
    result.write("book-profile.json", profile);
    result.refreshProfileBindings();
    const rebound = result.read("book-profile.json");
    rebound.reviewer_separation_exception = {
      schema_version: 1,
      status: "approved",
      book_id: "synthetic-large-book",
      scope: "rights-and-hash-only-rebind",
      reviewer: {
        identity: "Lead Editor",
        role: "lead editor and independent reviewer",
      },
      approved_by: { identity: "Lead Editor", role: "project owner" },
      approved_at: "2026-08-03T12:00:00.000Z",
      rationale: "The owner approved one same-person review because this change only rebinds rights and artifact hashes while source, reasoning, notes, sections, and asset bytes remain unchanged.",
      reviewed_artifact_hashes: structuredClone(
        rebound.editorial_approval.reviewed_artifact_hashes,
      ),
    };
    result.write("book-profile.json", rebound);
    result.refreshHandoffFingerprint();
  };
  result.trimDecoders = (count) => {
    const retained = threadRecords.slice(0, count);
    writeSectionRecords(retained);
    writeDecoderAcceptance(retained);
  };
  return result;
}

function run(book, ...args) {
  return spawnSync(process.execPath, [CLI.pathname, "--book", book, "--release", ...args], { encoding: "utf8" });
}

function rejectMutation(t, label, mutate, expected) {
  t.test(label, (t) => {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    mutate(f);
    const result = run(f.book);
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stderr, expected);
  });
}

test("accepts a complete large-book release fixture", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "passed");
  assert.equal(report.mode, "release");
  assert.match(report.fingerprints.source_manifest_sha256, HASH);
});

test("runtime validation executes the closed ledger schemas", (t) => {
  const cases = [
    ["unknown top-level ledger field", (f) => {
      const coverage = f.read("coverage-ledger.json");
      coverage.unexpected_top_level = true;
      f.write("coverage-ledger.json", coverage);
    }, /coverage-ledger\.json: schema: .*additional property/i],
    ["unknown nested ledger field", (f) => {
      const claims = f.read("claim-ledger.json");
      claims.claims[0].secret_extra = "injected";
      f.write("claim-ledger.json", claims);
    }, /claim-ledger\.json: schema: .*additional property/i],
    ["unknown welcome field", (f) => {
      const config = f.read("book-config.json");
      config.welcome.surprise = true;
      f.write("book-config.json", config);
    }, /book-config\.json: schema: .*additional property/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("ledger boundary reconciles concept inventory and chapter-map evidence", (t) => {  const cases = [
    ["missing concept inventory in release", (f) => {
      rmSync(join(f.build, "concept-inventory.json"));
    }, /concept-inventory\.json: required/i],
    ["unconsumed inventory concept", (f) => {
      const inventory = f.read("concept-inventory.json");
      inventory.concepts.push({
        name: "Phantom Concept",
        definition: "Never mapped.",
        why: "Never planned.",
        boundary: "Never reconciled."
      });
      f.write("concept-inventory.json", inventory);
    }, /concept-inventory\.json: .*Phantom Concept.*not reconciled/i],
    ["covered concept missing from inventory", (f) => {
      const inventory = f.read("concept-inventory.json");
      inventory.concepts = [];
      f.write("concept-inventory.json", inventory);
    }, /coverage-ledger\.json: concept 'Synthetic mechanism' is absent from concept-inventory\.json/i],
    ["missing chapter-map evidence in release", (f) => {
      rmSync(join(f.build, "chapters.json"));
    }, /chapters\.json: required/i],
    ["stale chapter-map evidence", (f) => {
      const chapters = f.read("chapters.json");
      chapters.chapters = chapters.chapters.filter((chapter) => chapter.chapter_index !== 2);
      f.write("chapters.json", chapters);
    }, /chapters\.json: .*chapter 2/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("release closure gates reject unauthorized, unevidenced, or misbound releases", (t) => {
  const cases = [
    ["quotation publication not approved", (f) => {
      const manifest = f.read("source-manifest.json");
      manifest.candidates[0].authorization_scopes.quotation_publication.status = "pending";
      f.write("source-manifest.json", manifest);
      f.refreshProfileBindings();
    }, /quotation-publication: candidate source-v1 authorization is pending/i],
    ["missing quote-review audit outcome", (f) => {
      rmSync(join(f.build, "quote-review.json"));
    }, /quote-review\.json: a passed release audit outcome is required/i],
    ["stale quote-review audit binding", (f) => {
      const review = f.read("quote-review.json");
      review.audit.notes_inventory_sha256 = "0".repeat(64);
      f.write("quote-review.json", review);
    }, /quote-review\.json: audit outcome is not a current passed release audit/i],
    ["public identity drift", (f) => {
      writeFileSync(join(f.book, "meta.json"), json({ id: "synthetic-large-book", title: "A Different Title" }));
    }, /public-identity: root meta\.json identity does not match/i],
    ["acceptance without human decoder provenance", (f) => {
      const report = JSON.parse(readFileSync(f.validationReportPath, "utf8"));
      delete report.decoder_acceptance.review;
      writeJson(f.validationReportPath, report);
    }, /decoder-realization: acceptance must record method human_decoder_review/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("paraphrase-only zero-quotation release may leave quotation authority pending", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const manifest = f.read("source-manifest.json");
  manifest.candidates[0].authorization_scopes.quotation_publication.status = "pending";
  const manifestHash = f.write("source-manifest.json", manifest);
  for (const name of [
    "source-unit-map.json", "coverage-ledger.json", "claim-ledger.json",
    "thread-skeleton.json", "visual-inventory.json", "book-profile.json",
  ]) {
    const artifact = f.read(name);
    artifact.source_manifest_sha256 = manifestHash;
    f.write(name, artifact);
  }
  f.refreshProfileBindings();
  const review = f.read("quote-review.json");
  review.public_quote_policy = {
    schema_version: 1,
    mode: "paraphrase_only_no_source_quotations",
    status: "approved",
    reviewer: {identity: "Independent Reviewer", role: "independent human quotation reviewer"},
    reviewed_at: "2026-08-03T14:00:00.000Z",
    rationale: "The exact public notes contain no source quotation, inline attributed source wording, or unmarked long verbatim run; pending quotation authority is therefore unused.",
    notes_inventory_sha256: review.audit.notes_inventory_sha256,
    quote_count: 0,
    inline_quoted_spans: 0,
    unmarked_verbatim_runs: 0,
  };
  f.write("quote-review.json", review);
  f.refreshHandoffFingerprint();
  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
});

test("a same-inventory machine re-audit does not invalidate human zero-quotation review", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const manifest = f.read("source-manifest.json");
  manifest.candidates[0].authorization_scopes.quotation_publication.status = "pending";
  const manifestHash = f.write("source-manifest.json", manifest);
  for (const name of [
    "source-unit-map.json", "coverage-ledger.json", "claim-ledger.json",
    "thread-skeleton.json", "visual-inventory.json", "book-profile.json",
  ]) {
    const artifact = f.read(name);
    artifact.source_manifest_sha256 = manifestHash;
    f.write(name, artifact);
  }
  f.refreshProfileBindings();
  const review = f.read("quote-review.json");
  review.audit.audited_at = "2026-08-03T15:00:00.000Z";
  review.public_quote_policy = {
    schema_version: 1,
    mode: "paraphrase_only_no_source_quotations",
    status: "approved",
    reviewer: {identity: "Independent Reviewer", role: "independent human quotation reviewer"},
    reviewed_at: "2026-08-03T14:00:00.000Z",
    rationale: "The human reviewed the exact public notes; a later deterministic machine audit found the same zero-quotation result.",
    notes_inventory_sha256: review.audit.notes_inventory_sha256,
    quote_count: 0,
    inline_quoted_spans: 0,
    unmarked_verbatim_runs: 0,
  };
  f.write("quote-review.json", review);
  f.refreshHandoffFingerprint();
  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
});

test("books without chapter indexes need no chapter-map evidence", () => {
  const f = fixture();
  rmSync(join(f.build, "chapters.json"));
  const manifest = f.read("source-manifest.json");
  for (const file of manifest.files) delete file.chapter_index;
  const manifestHash = f.write("source-manifest.json", manifest);
  for (const name of [
    "source-unit-map.json",
    "coverage-ledger.json",
    "claim-ledger.json",
    "thread-skeleton.json",
    "visual-inventory.json"
  ]) {
    const artifact = f.read(name);
    artifact.source_manifest_sha256 = manifestHash;
    f.write(name, artifact);
  }
  const profile = f.read("book-profile.json");
  profile.source_manifest_sha256 = manifestHash;
  f.write("book-profile.json", profile);
  f.refreshProfileBindings();
  f.refreshHandoffFingerprint();
  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
});

test("release accepts only a current schema-v2 coordinator handoff projection", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  
  // Missing handoff in release mode fails the hard cut.
  rmSync(join(f.build, "handoff.json"));
  let result = run(f.book);
  assert.notEqual(result.status, 0, result.stdout);
  assert.match(result.stderr, /release mode requires a current schema-v2 handoff/i);

  // Schema-v1 legacy status string can never release.
  writeJson(join(f.build, "handoff.json"), {schema_version: 1, status: "private-authoring-complete"});
  result = run(f.book);
  assert.match(result.stderr, /accepts only a schema-v2 coordinator handoff/i);

  // Author-authored schema-v2 shape without acceptance/epoch/attempt.
  writeJson(join(f.build, "handoff.json"), {schema_version: 2, kind: "handoff", presentation_id: "synthetic-large-book"});
  result = run(f.book);
  assert.match(result.stderr, /at least one bound acceptance event/i);

  // Full projection with a stale artifact fingerprint.
  writeJson(join(f.build, "handoff.json"), {
    schema_version: 2, kind: "handoff", presentation_id: "synthetic-large-book",
    artifact_fingerprint: "0".repeat(64), acceptance_event_ids: ["a".repeat(64)],
    attempt_id: "attempt-1", epoch: 1, blockers: [],
  });
  result = run(f.book);
  assert.match(result.stderr, /artifact fingerprint is stale/i);

  // Unresolved blocker refuses release.
  writeJson(join(f.build, "handoff.json"), {
    schema_version: 2, kind: "handoff", presentation_id: "synthetic-large-book",
    artifact_fingerprint: currentWorkspaceFingerprint(f.book),
    acceptance_event_ids: ["a".repeat(64)], attempt_id: "attempt-1", epoch: 1,
    blockers: ["blk-open"],
  });
  result = run(f.book);
  assert.match(result.stderr, /unresolved release blockers/i);

  // A current, complete projection passes the handoff gate itself.
  writeJson(join(f.build, "handoff.json"), {
    schema_version: 2, kind: "handoff", presentation_id: "synthetic-large-book",
    artifact_fingerprint: currentWorkspaceFingerprint(f.book),
    acceptance_event_ids: ["a".repeat(64)], attempt_id: "attempt-1", epoch: 1,
    blockers: [], milestone: "release-eligible",
  });
  result = run(f.book);
  assert.doesNotMatch(result.stderr, /handoff\.json/i, `handoff gate must be satisfied:\n${result.stderr}`);
});

function currentWorkspaceFingerprint(book) {
  const paths = [
    "book-build/source-manifest.json", "book-build/source-unit-map.json",
    "book-build/coverage-ledger.json", "book-build/claim-ledger.json",
    "book-build/thread-skeleton.json", "book-build/visual-inventory.json",
    "book-build/book-profile.json", "book-build/book-config.json",
  ].filter((relative) => existsSync(join(book, relative)));
  const files = paths
    .map((relative) => {
      const bytes = readFileSync(join(book, relative));
      return {
        path: relative,
        type: "file",
        bytes: bytes.byteLength,
        sha256: sha256(bytes),
      };
    })
    .sort((left, right) => (left.path < right.path ? -1 : 1));
  return hashObject(files);
}

test("release requires the canonical image manifest used by the immutable publisher", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  rmSync(join(f.build, "image-manifest.json"));
  const result = run(f.book);
  assert.notEqual(result.status, 0, result.stdout);
  assert.match(result.stderr, /book-build\/image-manifest\.json: required/i);
});

test("release requires complete, source-bound decoder records", (t) => {
  const cases = [
    ["missing section records", (f) => {
      rmSync(join(f.build, "sections"), { recursive: true, force: true });
    }, /decoder sections.*required/i],
    ["missing accepted claim decoder", (f) => {
      const section = JSON.parse(readFileSync(f.sectionPath, "utf8"));
      section.threads = section.threads.filter((thread) => thread.claim_id !== "claim-33");
      writeJson(f.sectionPath, section);
    }, /accepted claim claim-33.*decoder record/i],
    ["claim source mismatch", (f) => {
      const section = JSON.parse(readFileSync(f.sectionPath, "utf8"));
      section.threads[0].points[0].source.file = "unit-2.md";
      section.threads[0].concrete_anchors[0].source.file = "unit-2.md";
      writeJson(f.sectionPath, section);
    }, /claim-1.*source binding.*claim-ledger/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("release requires hash-bound decoder acceptance with all dimensions passing", (t) => {
  const cases = [
    ["missing validation report", (f) => {
      rmSync(f.validationReportPath);
    }, /validation-report\.json.*required/i],
    ["stale note hash", (f) => {
      const report = JSON.parse(readFileSync(f.validationReportPath, "utf8"));
      report.decoder_acceptance.notes[0].note_sha256 = "0".repeat(64);
      writeJson(f.validationReportPath, report);
    }, /concept-synthetic-mechanism.*note hash mismatch/i],
    ["repair-needed rubric dimension", (f) => {
      const report = JSON.parse(readFileSync(f.validationReportPath, "utf8"));
      report.decoder_acceptance.notes[1].dimensions[1].score = 1;
      writeJson(f.validationReportPath, report);
    }, /claim-1.*reasoning.*score 2/i],
    ["duplicate rubric dimension", (f) => {
      const report = JSON.parse(readFileSync(f.validationReportPath, "utf8"));
      report.decoder_acceptance.notes[1].dimensions.push(
        structuredClone(report.decoder_acceptance.notes[1].dimensions[0]),
      );
      writeJson(f.validationReportPath, report);
    }, /claim-1.*duplicate decoder dimension.*claim/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("ledger schema documents every closed artifact contract", () => {
  const schema = JSON.parse(readFileSync(SCHEMA, "utf8"));
  for (const name of [
    "sourceUnitMap",
    "coverageLedger",
    "claimLedger",
    "threadSkeleton",
    "visualInventory",
    "bookProfile",
    "approvedWelcome",
  ]) {
    assert.ok(schema.$defs[name], `missing schema definition ${name}`);
    const contract = schema.$defs[name].allOf?.at(-1) ?? schema.$defs[name];
    assert.equal(contract.additionalProperties, false, `${name} must reject unknown fields`);
  }
  assert.match(schema.description, /never inferred from string similarity/i);
  assert.ok(schema.$defs.reviewerSeparationException);
  assert.equal(schema.$defs.reviewerSeparationException.additionalProperties, false);
});

test("same-person editorial review requires one exact hash-bound book exception", async (t) => {
  await t.test("the exact approved exception passes without weakening other release gates", (t) => {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    f.approveSameReviewerException();
    const result = run(f.book);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  });

  const cases = [
    ["missing exception", (profile) => { delete profile.reviewer_separation_exception; }, /reviewer separation exception.*required/i],
    ["null exception", (profile) => { profile.reviewer_separation_exception = null; }, /reviewer separation exception.*required/i],
    ["pending exception", (profile) => { profile.reviewer_separation_exception.status = "pending"; }, /reviewer.separation.exception.*approved|schema/i],
    ["wrong book", (profile) => { profile.reviewer_separation_exception.book_id = "another-book"; }, /reviewer separation exception.*book/i],
    ["wrong scope", (profile) => { profile.reviewer_separation_exception.scope = "general-review"; }, /reviewer.separation.exception.*scope|schema/i],
    ["alias identity", (profile) => { profile.reviewer_separation_exception.reviewer.identity = "Lead Editor Alias"; }, /reviewer separation exception.*identity/i],
    ["different approver", (profile) => { profile.reviewer_separation_exception.approved_by.identity = "Other Owner"; }, /reviewer separation exception.*approver/i],
    ["stale timestamp", (profile) => { profile.reviewer_separation_exception.approved_at = "2026-08-03T10:00:00.000Z"; }, /reviewer separation exception.*stale/i],
    ["future timestamp", (profile) => { profile.reviewer_separation_exception.approved_at = "2999-01-01T00:00:00.000Z"; }, /reviewer separation exception.*non-future/i],
    ["placeholder rationale", (profile) => { profile.reviewer_separation_exception.rationale = "TBD"; }, /reviewer separation exception.*meaningful rationale/i],
    ["wrong artifact hash", (profile) => { profile.reviewer_separation_exception.reviewed_artifact_hashes.source_manifest = "0".repeat(64); }, /reviewer separation exception.*source manifest.*hash/i],
    ["extra field", (profile) => { profile.reviewer_separation_exception.alias = "not allowed"; }, /reviewer.separation.exception.*alias|schema/i],
    ["pending underlying approval", (profile) => { profile.independent_approval.status = "pending"; }, /independent approval.*approved/i],
  ];
  for (const [label, mutate, expected] of cases) {
    await t.test(label, (t) => {
      const f = fixture();
      t.after(() => rmSync(f.root, { recursive: true, force: true }));
      f.approveSameReviewerException();
      const profile = f.read("book-profile.json");
      mutate(profile);
      f.write("book-profile.json", profile);
      f.refreshHandoffFingerprint();
      const result = run(f.book);
      assert.notEqual(result.status, 0, result.stdout);
      assert.match(`${result.stdout}\n${result.stderr}`, expected);
    });
  }
});

test("release gate rejects representative editorial contract violations", (t) => {
  rejectMutation(t, "missing source unit", (f) => {
    const value = f.read("source-unit-map.json");
    value.units.pop();
    f.write("source-unit-map.json", value);
  }, /missing source unit.*unit-2/i);

  rejectMutation(t, "claim without valid evidence", (f) => {
    const value = f.read("claim-ledger.json");
    value.claims[0].evidence = [];
    f.write("claim-ledger.json", value);
  }, /claim-1.*evidence/i);

  rejectMutation(t, "graph with no root and invalid depth", (f) => {
    const value = f.read("thread-skeleton.json");
    value.threads[0].parent_thread_id = "thread-2";
    value.threads[0].depth = 5;
    f.write("thread-skeleton.json", value);
  }, /exactly one root|depth.*2.*4|cycle/i);

  rejectMutation(t, "same-author or hash-stale independent approval", (f) => {
    const value = f.read("book-profile.json");
    value.independent_approval.reviewer.identity = "Lead Editor";
    value.independent_approval.reviewed_artifact_hashes.source_manifest = "0".repeat(64);
    f.write("book-profile.json", value);
  }, /independent.*different|source.manifest.*hash/i);

  rejectMutation(t, "essential visual without coverage and current rights", (f) => {
    const value = f.read("visual-inventory.json");
    value.candidates[0].disposition = "pending";
    value.candidates[0].selected_asset = null;
    value.candidates[0].rights_decision.status = "pending";
    f.write("visual-inventory.json", value);
  }, /visual-1.*selected|reasoned exclusion|rights/i);

  rejectMutation(t, "fewer than seven approved Welcome paths", (f) => {
    const value = f.read("book-config.json");
    value.welcome.reading_paths = value.welcome.reading_paths.slice(0, 6);
    f.write("book-config.json", value);
  }, /at least 7 approved Welcome paths/i);
});

test("source mapping and coverage reconcile exact units and exclusions", (t) => {
  const cases = [
    ["unknown map unit", (f) => {
      const value = f.read("source-unit-map.json");
      value.units.push({ ...value.units[0], source_unit_id: "unit-unknown", order: 3, path: "unknown.md" });
      f.write("source-unit-map.json", value);
    }, /unknown source unit.*unit-unknown/i],
    ["duplicate coverage unit", (f) => {
      const value = f.read("coverage-ledger.json");
      value.units.push(structuredClone(value.units[0]));
      f.write("coverage-ledger.json", value);
    }, /duplicate source unit.*unit-1/i],
    ["unreasoned exclusion", (f) => {
      const value = f.read("coverage-ledger.json");
      value.units[0].exclusions = [{ disposition: "excluded", reason: " " }];
      f.write("coverage-ledger.json", value);
    }, /unreasoned exclusion/i],
    ["pending unit review", (f) => {
      const value = f.read("coverage-ledger.json");
      value.units[0].review_status = "pending";
      f.write("coverage-ledger.json", value);
    }, /review_status.*independently_reviewed/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("claim ledgers reject identity, evidence, placeholder, and exact-canonical defects", (t) => {
  const cases = [
    ["missing claim ID", (f) => {
      const value = f.read("claim-ledger.json");
      value.claims[0].claim_id = "";
      f.write("claim-ledger.json", value);
    }, /missing claim ID/i],
    ["duplicate claim ID", (f) => {
      const value = f.read("claim-ledger.json");
      value.claims[1].claim_id = "claim-1";
      f.write("claim-ledger.json", value);
    }, /duplicate claim ID.*claim-1/i],
    ["unknown coverage claim ID", (f) => {
      const value = f.read("coverage-ledger.json");
      value.units[0].claim_ids.push("claim-unknown");
      f.write("coverage-ledger.json", value);
    }, /unknown claim ID.*claim-unknown/i],
    ["duplicate coverage claim ID", (f) => {
      const value = f.read("coverage-ledger.json");
      value.units[0].claim_ids.push(value.units[0].claim_ids[0]);
      f.write("coverage-ledger.json", value);
    }, /duplicate claim ID/i],
    ["duplicate canonical claim", (f) => {
      const value = f.read("claim-ledger.json");
      value.claims[1].canonical_claim = value.claims[0].canonical_claim.toUpperCase();
      f.write("claim-ledger.json", value);
    }, /duplicate canonical claim/i],
    ["topic placeholder accepted without disposition", (f) => {
      const value = f.read("claim-ledger.json");
      value.claims[0].canonical_claim = "Chapter 1: Markets";
      value.claims[0].editorial_form_review = {
        candidate_shape: "topic_or_chapter_placeholder",
        disposition: "accepted",
        rationale: "This is a chapter label."
      };
      f.write("claim-ledger.json", value);
    }, /topic.chapter-shaped placeholder.*non-accepted editorial disposition/i],
    ["semantic distinctness inferred by heuristic", (f) => {
      const value = f.read("claim-ledger.json");
      value.semantic_distinctness_review.method = "string_similarity";
      f.write("claim-ledger.json", value);
    }, /human_editorial_review/i],
    ["line locator outside the private source", (f) => {
      const privateSource = join(f.build, "source-private");
      mkdirSync(privateSource, { recursive: true });
      writeFileSync(join(privateSource, "unit-1.md"), "first line\nsecond line\n");
      const value = f.read("claim-ledger.json");
      value.claims[0].evidence[0].locator = "unit-1.md:1-3";
      f.write("claim-ledger.json", value);
    }, /claim-1.*locator.*outside.*unit-1\.md.*2 lines/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("thread graph fails closed on roots, cycles, reachability, depth, and planning bands", (t) => {
  const cases = [
    ["multiple roots", (f) => {
      const value = f.read("thread-skeleton.json");
      value.threads[1].parent_thread_id = null;
      value.threads[1].relationship = null;
      value.threads[1].depth = 1;
      f.write("thread-skeleton.json", value);
    }, /exactly one root thread, found 2/i],
    ["parent cycle", (f) => {
      const value = f.read("thread-skeleton.json");
      value.threads[0].parent_thread_id = "thread-2";
      value.threads[0].relationship = "qualified by";
      f.write("thread-skeleton.json", value);
    }, /parent cycle|exactly one root/i],
    ["unknown parent creates unreachable thread", (f) => {
      const value = f.read("thread-skeleton.json");
      value.threads[9].parent_thread_id = "thread-missing";
      f.write("thread-skeleton.json", value);
    }, /unknown parent.*thread-missing|unreachable thread/i],
    ["depth above four", (f) => {
      const value = f.read("thread-skeleton.json");
      value.threads[9].parent_thread_id = "thread-11";
      value.threads[10].parent_thread_id = "thread-12";
      value.threads[11].parent_thread_id = "thread-13";
      value.threads[9].depth = 6;
      value.threads[10].depth = 5;
      value.threads[11].depth = 4;
      f.write("thread-skeleton.json", value);
    }, /hierarchy depth.*2–4/i],
    ["top-level count below six without exception", (f) => {
      const value = f.read("thread-skeleton.json");
      for (const number of [7, 8, 9]) {
        value.threads[number - 1].parent_thread_id = "thread-2";
        value.threads[number - 1].depth = 3;
      }
      f.write("thread-skeleton.json", value);
    }, /top-level count 5 outside 6–9.*thread_exception/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("below-thirty graphs require source-specific non-author hash-bound approval", (t) => {
  rejectMutation(t, "missing below-thirty exception", (f) => {
    const claims = f.read("claim-ledger.json");
    claims.claims = claims.claims.slice(0, 8);
    f.write("claim-ledger.json", claims);
    const coverage = f.read("coverage-ledger.json");
    coverage.units.forEach((unit) => { unit.claim_ids = unit.claim_ids.filter((id) => Number(id.split("-")[1]) <= 8); });
    f.write("coverage-ledger.json", coverage);
    const graph = f.read("thread-skeleton.json");
    graph.threads = graph.threads.slice(0, 8);
    f.write("thread-skeleton.json", graph);
  }, /below-30 graph.*thread_exception/i);

  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const claims = f.read("claim-ledger.json");
  claims.claims = claims.claims.slice(0, 8);
  f.write("claim-ledger.json", claims);
  const coverage = f.read("coverage-ledger.json");
  coverage.units.forEach((unit) => { unit.claim_ids = unit.claim_ids.filter((id) => Number(id.split("-")[1]) <= 8); });
  f.write("coverage-ledger.json", coverage);
  const graph = f.read("thread-skeleton.json");
  graph.threads = graph.threads.slice(0, 8);
  f.write("thread-skeleton.json", graph);
  f.trimDecoders(8);
  const profile = f.read("book-profile.json");
  profile.thread_planning_band = null;
  profile.thread_exception = {
    rationale: "This tightly focused source supports one root and seven non-overlapping branches without padding.",
    source_scale_rationale: "The independently reviewed map covers two compact substantive units and every accepted claim.",
    independent_approval: reviewer("Exception Reviewer", "independent gap reviewer")
  };
  f.write("book-profile.json", profile);
  f.refreshProfileBindings();
  f.refreshHandoffFingerprint();
  const result = run(f.book);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).counts.threads, 8);
});

test("Welcome paths require approved, reasoned, claim-bound, valid-thread navigation", (t) => {
  const cases = [
    ["missing rationale", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].rationale = "";
      f.write("book-config.json", value);
    }, /path-1.*requires a rationale/i],
    ["missing representative claims", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].representative_claim_ids = [];
      f.write("book-config.json", value);
    }, /path-1.*requires representative claim IDs/i],
    ["duplicate representative claim", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].representative_claim_ids = ["claim-1", "claim-1"];
      f.write("book-config.json", value);
    }, /path-1.*duplicate claim ID.*claim-1/i],
    ["unknown representative claim", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].representative_claim_ids = ["claim-unknown"];
      f.write("book-config.json", value);
    }, /path-1.*unknown or unapproved claim ID/i],
    ["invalid thread", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].items[0].thread = "Missing Thread";
      f.write("book-config.json", value);
    }, /path-1.*invalid or unapproved thread/i],
    ["unapproved path", (f) => {
      const value = f.read("book-config.json");
      value.welcome.reading_paths[0].status = "pending";
      f.write("book-config.json", value);
    }, /path-1.*unapproved Welcome path/i],
    ["heuristic distinctness review", (f) => {
      const value = f.read("book-config.json");
      value.welcome.semantic_distinctness_review.method = "embedding_similarity";
      f.write("book-config.json", value);
    }, /human_editorial_review/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("visual coverage reconciles essentiality, assets, public rights scopes, and hashes", (t) => {
  const cases = [
    ["essential unit without candidate", (f) => {
      const value = f.read("visual-inventory.json");
      value.units[0].candidate_ids = [];
      f.write("visual-inventory.json", value);
    }, /visually essential source unit unit-1.*neither.*selected visual.*reasoned exclusion/i],
    ["unreasoned candidate exclusion", (f) => {
      const value = f.read("visual-inventory.json");
      value.candidates[0].disposition = "excluded";
      value.candidates[0].exclusion_reason = "pending";
      value.candidates[0].selected_asset = null;
      f.write("visual-inventory.json", value);
    }, /visual-1 exclusion requires a specific reason/i],
    ["selected asset missing from manifest", (f) => {
      const value = f.read("visual-inventory.json");
      value.candidates[0].selected_asset = "missing.png";
      f.write("visual-inventory.json", value);
    }, /selected asset is absent from the image manifest/i],
    ["selected asset not publishable", (f) => {
      const value = JSON.parse(readFileSync(join(f.book, "image-manifest.json"), "utf8"));
      value.files[0].publishable = false;
      writeJson(join(f.book, "image-manifest.json"), value);
    }, /selected asset is not publishable/i],
    ["public scope pending", (f) => {
      const value = f.read("source-manifest.json");
      value.candidates[0].authorization_scopes.source_visual_publication.status = "pending";
      f.write("source-manifest.json", value);
    }, /source_visual_publication authorization is not approved/i],
    ["unclassified cover-only asset", (f) => {
      const visual = f.read("visual-inventory.json");
      visual.candidates = [];
      for (const unit of visual.units) {
        unit.candidate_ids = [];
        unit.visually_essential = false;
        unit.rationale = "No inline source visual is selected; the cover is publication metadata.";
      }
      f.write("visual-inventory.json", visual);
    }, /cover-only.*requires a valid publication_kind and matching authorization_scope/i],
    ["cover-only source asset with public scope pending", (f) => {
      const visual = f.read("visual-inventory.json");
      visual.candidates = [];
      for (const unit of visual.units) {
        unit.candidate_ids = [];
        unit.visually_essential = false;
        unit.rationale = "No inline source visual is selected; the cover is publication metadata.";
      }
      f.write("visual-inventory.json", visual);

      const image = JSON.parse(readFileSync(join(f.book, "image-manifest.json"), "utf8"));
      image.files[0].publication_kind = "source_visual";
      image.files[0].authorization_scope = "source_visual_publication";
      image.files[0].source_candidate_id = "source-v1";
      writeJson(join(f.book, "image-manifest.json"), image);
      writeJson(join(f.build, "image-manifest.json"), image);

      const source = f.read("source-manifest.json");
      source.candidates[0].authorization_scopes.source_visual_publication.status = "pending";
      f.write("source-manifest.json", source);
    }, /cover-only.*source_visual_publication authorization is not approved/i],
    ["image manifest hash drift", (f) => {
      const value = f.read("visual-inventory.json");
      value.image_manifest_sha256 = "0".repeat(64);
      f.write("visual-inventory.json", value);
    }, /image manifest hash drift/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("release approvals and fingerprints are complete, current, independent, and exact", (t) => {
  const cases = [
    ["incomplete reviewer role", (f) => {
      const value = f.read("book-profile.json");
      delete value.independent_approval.reviewer.role;
      f.write("book-profile.json", value);
    }, /independent approval.*reviewer identity and role/i],
    ["stale approval timestamp", (f) => {
      const value = f.read("book-profile.json");
      value.independent_approval.reviewed_at = "2026-08-03T09:00:00.000Z";
      f.write("book-profile.json", value);
    }, /independent approval.*stale/i],
    ["profile fingerprint mismatch", (f) => {
      const value = f.read("book-profile.json");
      value.adaptive_depth_rationale += " Drift.";
      f.write("book-profile.json", value);
    }, /planning profile fingerprint mismatch/i],
    ["source manifest hash drift", (f) => {
      const value = f.read("source-unit-map.json");
      value.source_manifest_sha256 = "0".repeat(64);
      f.write("source-unit-map.json", value);
    }, /source manifest hash drift/i],
    ["Welcome review hash mismatch", (f) => {
      const value = f.read("book-config.json");
      value.welcome.semantic_distinctness_review.reviewed_paths_sha256 = "0".repeat(64);
      f.write("book-config.json", value);
    }, /Welcome semantic distinctness review hash mismatch/i],
    ["source scale count mismatch", (f) => {
      const value = f.read("book-profile.json");
      value.source_scale.substantive_unit_count = 99;
      f.write("book-profile.json", value);
    }, /source_scale substantive_unit_count must match manifest/i],
    ["graph outside planning band", (f) => {
      const value = f.read("book-profile.json");
      value.thread_planning_band = { minimum: 40, maximum: 45 };
      f.write("book-profile.json", value);
    }, /thread count 33 outside approved planning band 40–45.*thread_exception/i]
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);
});

test("default validation is read-only and explicit report output is deterministic", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const before = readFileSync(join(f.build, "book-config.json"));
  const draft = spawnSync(process.execPath, [CLI.pathname, "--book", f.book], { encoding: "utf8" });
  assert.equal(draft.status, 0, draft.stderr);
  assert.deepEqual(readFileSync(join(f.build, "book-config.json")), before);
  const reportPath = join(f.root, "ledger-report.json");
  const released = run(f.book, "--report", reportPath);
  assert.equal(released.status, 0, released.stderr);
  assert.equal(readFileSync(reportPath, "utf8"), released.stdout);
  assert.equal(JSON.parse(released.stdout).status, "passed");
});

test("a book declares its type on the profile, and the type is a closed vocabulary", (t) => {
  t.test("the vocabulary is closed and default means today's contract", () => {
    assert.deepEqual(
      [...BOOK_TYPES],
      ["default", "treatise", "analysis", "practice", "formal", "history", "narrative"],
    );
    assert.equal(bookTypeOf(undefined), "default", "a profile that never declared a type is untyped, not invalid");
    assert.equal(bookTypeOf({}), "default");
    assert.equal(bookTypeOf({ book_type: "treatise" }), "treatise");
  });

  t.test("a declared type passes every gate a book already passed", () => {
    const untyped = fixture();
    t.after(() => rmSync(untyped.root, { recursive: true, force: true }));
    const treatise = fixture();
    t.after(() => rmSync(treatise.root, { recursive: true, force: true }));
    const profile = treatise.read("book-profile.json");
    profile.book_type = "treatise";
    treatise.write("book-profile.json", profile);
    // The type is part of the planning core, so declaring it re-approves the profile.
    treatise.refreshProfileBindings();
    treatise.refreshHandoffFingerprint();
    const released = run(treatise.book);
    assert.equal(released.status, 0, released.stderr);
    assert.equal(
      deriveMilestone({ book: treatise.book, release: true }).milestone,
      deriveMilestone({ book: untyped.book, release: true }).milestone,
    );
  });

  t.test("an undeclared type behaves exactly as a declared default", () => {
    const undeclared = fixture();
    t.after(() => rmSync(undeclared.root, { recursive: true, force: true }));
    const declared = fixture();
    t.after(() => rmSync(declared.root, { recursive: true, force: true }));
    const profile = declared.read("book-profile.json");
    profile.book_type = "default";
    declared.write("book-profile.json", profile);
    declared.refreshProfileBindings();
    declared.refreshHandoffFingerprint();
    assert.equal(
      deriveMilestone({ book: declared.book, release: true }).milestone,
      deriveMilestone({ book: undeclared.book, release: true }).milestone,
    );
  });

  for (const [label, value] of [["an unknown type", "novel"], ["an empty type", ""], ["a non-string type", 3]]) {
    t.test(`${label} is refused`, () => {
      const f = fixture();
      t.after(() => rmSync(f.root, { recursive: true, force: true }));
      const profile = f.read("book-profile.json");
      profile.book_type = value;
      f.write("book-profile.json", profile);
      f.refreshProfileBindings();
      const released = run(f.book);
      assert.equal(released.status, 1);
      assert.match(released.stdout + released.stderr, /book-profile\.json/);
      const derived = deriveMilestone({ book: f.book, release: true });
      assert.equal(derived.milestone, "mapped", "an unusable type blocks the book at gap-accepted");
    });
  }

  t.test("the profile is required at gap-accepted, not later", () => {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    rmSync(join(f.build, "book-profile.json"));
    const derived = deriveMilestone({ book: f.book, release: true });
    assert.equal(derived.milestone, "mapped");
    assert.equal(derived.firstBlocker.milestone, "gap-accepted");
    assert.match(derived.firstBlocker.errors.join("\n"), /book-profile\.json/);
  });
});

test("record names stay renderable and thread names never collide with concept names", (t) => {
  // Names become note filenames and URL segments, and the note_coverage filter compares a
  // note's basename to the concept name. Both norms hold in every live book today; nothing
  // in the ledger contract held them there.
  const cases = [
    ["a concept name carrying a path separator", (f) => {
      const coverage = f.read("coverage-ledger.json");
      coverage.units[0].concepts[0] = "Map/Territory";
      f.write("coverage-ledger.json", coverage);
    }, /coverage-ledger\.json: concept 'Map\/Territory' cannot be rendered as a note name/i],
    ["a concept name carrying a reserved character", (f) => {
      const coverage = f.read("coverage-ledger.json");
      coverage.units[0].concepts[0] = "Models: A Primer";
      f.write("coverage-ledger.json", coverage);
    }, /coverage-ledger\.json: concept 'Models: A Primer' cannot be rendered as a note name/i],
    ["a thread name carrying a path separator", (f) => {
      const skeleton = f.read("thread-skeleton.json");
      skeleton.threads[1].thread_name = "Models/Correctable";
      f.write("thread-skeleton.json", skeleton);
    }, /thread-skeleton\.json: thread 'Models\/Correctable' cannot be rendered as a note name/i],
    ["a thread name equal to a concept name", (f) => {
      const coverage = f.read("coverage-ledger.json");
      const concept = coverage.units[0].concepts[0];
      const skeleton = f.read("thread-skeleton.json");
      skeleton.threads[1].thread_name = concept;
      f.write("thread-skeleton.json", skeleton);
    }, /thread-skeleton\.json: thread name '.+' is already a concept name/i],
  ];
  for (const [label, mutate, expected] of cases) rejectMutation(t, label, mutate, expected);

  t.test("an unrenderable concept name blocks the book at gap-accepted, where the repair is cheap", () => {
    const f = fixture();
    t.after(() => rmSync(f.root, { recursive: true, force: true }));
    const coverage = f.read("coverage-ledger.json");
    coverage.units[0].concepts[0] = "Map/Territory";
    f.write("coverage-ledger.json", coverage);
    const derived = deriveMilestone({ book: f.book, release: true });
    assert.equal(derived.firstBlocker.milestone, "gap-accepted");
  });
});
