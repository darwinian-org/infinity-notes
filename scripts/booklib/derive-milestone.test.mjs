import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { deriveMilestone } from "./derive-milestone.mjs";
import { renderNotes } from "./render-notes.mjs";
import { notesInventoryHash } from "./validate-ledgers.mjs";
import {
  ACCOUNTABLE_HUMAN_GATES,
  ACCOUNTABLE_REVIEW_MODE,
  reviewableCoreSha256,
  reviewPolicySha256,
} from "../../packages/review-contracts/src/index.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const normalizedQuote = (value) => value.replace(/\r\n?/g, "\n").replace(/\s+/gu, " ").trim();
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const canonical = (value) => Array.isArray(value)
  ? value.map(canonical)
  : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
    : value;
const hashObject = (value) => sha256(JSON.stringify(canonical(value)));

function planningCore(profile) {
  const core = Object.fromEntries(Object.entries(profile).filter(([key]) =>
    !["profile_fingerprint", "editorial_approval", "independent_approval"].includes(key)));
  if (core.thread_exception && typeof core.thread_exception === "object") {
    core.thread_exception = Object.fromEntries(
      Object.entries(core.thread_exception).filter(([key]) => key !== "independent_approval"),
    );
  }
  return core;
}

const CONCEPT_NAME = "Map and Territory";
const ROOT_THREAD = "Models Must Remain Correctable";
const CHILD_THREAD = "Correction Preserves Usefulness";

function reviewer(identity, role, extra = {}) {
  return {
    status: "approved",
    reviewer: { identity, role },
    reviewed_at: "2026-08-01T12:00:00.000Z",
    rationale: "Reviewed against the frozen source and release contract.",
    ...extra,
  };
}

function buildMilestoneBook() {
  const root = mkdtempSync(join(tmpdir(), "derive-milestone-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const sourceRoot = join(root, "source");
  const sectionsDirectory = join(build, "sections");
  mkdirSync(build, { recursive: true });
  mkdirSync(sourceRoot, { recursive: true });
  mkdirSync(sectionsDirectory, { recursive: true });

  const sourceFile = "chapter.md";
  const quote = "The map is not the territory.";
  const secondQuote = "Every useful model leaves something out.";
  const sourceBytes = Buffer.from(
    `---\ntitle: Chapter One\nchapter_index: 1\n---\n\n# Chapter One\n\n${quote}\n\n${secondQuote}\n`,
  );
  writeFileSync(join(sourceRoot, sourceFile), sourceBytes);

  const corpusHash = sha256(`${sourceFile}\0${sourceBytes}\0`);
  const manifest = {
    schema_version: 2,
    stage: "finalized",
    presentation_id: "milestone-book",
    generated_at: "2026-08-01T10:00:00.000Z",
    corpus_sha256: corpusHash,
    source_root: sourceRoot,
    candidates: [{
      id: "source-v1",
      authorization_scopes: {
        private_processing: { status: "approved" },
        quotation_publication: { status: "approved" },
        source_visual_publication: { status: "approved" },
        derived_diagram_publication: { status: "approved" },
      },
    }],
    files: [{
      source_unit_id: "unit-1",
      order: 1,
      path: sourceFile,
      chapter_index: 1,
      classification: "substantive",
      candidate_id: "source-v1",
    }],
    file_count: 1,
    word_count: 24,
  };
  const manifestSha = sha256(Buffer.from(json(manifest)));
  writeFileSync(join(build, "source-manifest.json"), json(manifest));

  writeFileSync(join(build, "chapters.json"), json({
    chapters: [{ chapter_index: 1, title: "Chapter One" }],
  }));
  writeFileSync(join(build, "concept-inventory.json"), json({
    schema_version: 1,
    presentation_id: "milestone-book",
    concepts: [{
      name: CONCEPT_NAME,
      definition: "A map is a selective representation of a territory.",
      why: "It grounds every modeling decision in the book.",
      boundary: "It is not the territory itself.",
    }],
  }));

  const evidence = (quoteText) => ({
    file: sourceFile,
    chapter_index: 1,
    section: "Chapter One",
    quote: quoteText,
    quote_sha256: sha256(normalizedQuote(quoteText)),
  });
  const firstEvidence = evidence(quote);
  const secondEvidence = evidence(secondQuote);

  const concept = {
    concept_id: "concept-map-and-territory",
    decoder_role: "central",
    name: CONCEPT_NAME,
    snippet: "Representations simplify reality.",
    definition: "A map is a selective representation of a more detailed territory.",
    operation: "Selection makes reasoning tractable while creating omissions that must remain visible.",
    synthesis: "[[Map and Territory]] keeps selection explicit.",
    why_it_matters: "It limits [[Model]] misuse.",
    boundaries: [{
      neighbor: "Model Error",
      positive_distinction: "Map and Territory names the relation between representation and reality.",
      negative_distinction: "Model Error is a failure within that relation.",
    }],
    key_examples: [{
      label: "The map warning",
      setup: "The source states the distinction directly.",
      quote,
      chapter_ref: "Chapter 1: Chapter One, on representation",
      source: firstEvidence,
    }, {
      label: "Necessary omission",
      setup: "The source explains that usefulness requires selective loss.",
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }],
    book_role: "The distinction lets [[Models Must Remain Correctable]] avoid treating a model as reality.",
    failure_modes: ["Treating a useful representation as exhaustive."],
    source_chapters: [1],
    images: [{
      asset: "guardrails.png",
      alt: { en: "A map contrasts a simplified model with its territory" },
      caption: { en: "The chapter's central distinction rendered as a diagram." },
      placement: "after-synthesis",
      kind: "editorial-diagram",
      provenance: "Created for this edition",
      rights: "Licensed for publication",
    }],
  };
  const rootThread = {
    claim_id: "claim-models-must-remain-correctable",
    decoder_role: "root",
    name: ROOT_THREAD,
    snippet: "Models fail when mistaken for reality.",
    question: "Why must a useful model remain open to correction?",
    claim: "Useful models remain open to correction.",
    points: [{
      kind: "premise",
      label: "Representations remain partial",
      concept_links: [CONCEPT_NAME],
      text: `[[${CONCEPT_NAME}]] explains why every model omits detail.`,
      quote,
      chapter_ref: "Chapter 1: Chapter One, on representation",
      source: firstEvidence,
    }, {
      kind: "evidence",
      label: "The warning exposes category error",
      concept_links: [CONCEPT_NAME],
      text: `[[${CONCEPT_NAME}]] supplies a direct warning against identifying a representation with reality.`,
      quote,
      chapter_ref: "Chapter 1: Chapter One, on representation",
      source: firstEvidence,
    }, {
      kind: "mechanism",
      label: "Selection creates blind spots",
      concept_links: [CONCEPT_NAME],
      text: `[[${CONCEPT_NAME}]] makes selection useful by excluding detail, which also creates blind spots.`,
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }, {
      kind: "inference",
      label: "Correction follows from partiality",
      concept_links: [CONCEPT_NAME],
      text: `Because [[${CONCEPT_NAME}]] keeps omissions visible, model use must preserve a route for correction.`,
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }],
    concrete_anchors: [{
      label: "The map warning",
      explanation: "The aphorism isolates the category error.",
      quote,
      chapter_ref: "Chapter 1: Chapter One, on representation",
      source: firstEvidence,
    }, {
      label: "Necessary omission",
      explanation: "Omission is the mechanism that makes representation useful and fallible.",
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }],
    qualification: "Correction does not make a model useless.",
    consequence: "Model users must compare predictions with reality.",
    link_roles: [{
      target: CONCEPT_NAME,
      role: "prerequisite",
      explanation: "The concept supplies the distinction the argument depends on.",
    }],
    source_chapters: [1],
  };
  const childThread = {
    claim_id: "claim-correction-preserves-usefulness",
    decoder_role: "major",
    name: CHILD_THREAD,
    snippet: "Correction preserves usefulness.",
    question: "How does correction preserve a model's usefulness?",
    claim: "Correction preserves usefulness by limiting claims.",
    parent: ROOT_THREAD,
    points: [{
      kind: "mechanism",
      label: "Bounded claims stay useful",
      concept_links: [CONCEPT_NAME],
      text: `[[${CONCEPT_NAME}]] bounds what a model claims, so [[${ROOT_THREAD}]] stays correctable.`,
      quote,
      chapter_ref: "Chapter 1: Chapter One, on representation",
      source: firstEvidence,
    }, {
      kind: "evidence",
      label: "Omission is the mechanism",
      concept_links: [CONCEPT_NAME],
      text: `[[${CONCEPT_NAME}]] shows omission makes representation useful and fallible at once.`,
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }, {
      kind: "implication",
      label: "Usefulness survives error",
      concept_links: [CONCEPT_NAME],
      text: `Because [[${CONCEPT_NAME}]] limits claims, discovered error does not destroy usefulness.`,
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }],
    concrete_anchors: [{
      label: "Necessary omission",
      explanation: "Omission is the mechanism that makes representation useful and fallible.",
      quote: secondQuote,
      chapter_ref: "Chapter 1: Chapter One, on necessary omission",
      source: secondEvidence,
    }],
    qualification: "Bounded claims still require monitoring.",
    consequence: "Usefulness survives discovered error.",
    link_roles: [{
      target: ROOT_THREAD,
      role: "elaboration",
      explanation: "It elaborates the corrective requirement.",
    }],
    source_chapters: [1],
  };
  writeFileSync(join(sectionsDirectory, "01-records.json"), json({
    concepts: [concept],
    threads: [rootThread, childThread],
  }));

  const PNG = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489" +
    "0000000d4944415478da63fcffff3f0300050201f34d3f1f" +
    "0000000049454e44ae426082",
    "hex",
  );
  mkdirSync(join(book, "assets"), { recursive: true });
  writeFileSync(join(book, "assets", "guardrails.png"), PNG);
  const imageManifest = {
    schema_version: 1,
    asset_root: join(book, "assets"),
    files: [{
      path: "guardrails.png",
      publishable: true,
      sha256: sha256(PNG),
      bytes: PNG.length,
      mime: "image/png",
      width: 1,
      height: 1,
      provenance: "Created for this edition",
      rights: "Licensed for publication",
    }],
  };
  const imageManifestBytes = Buffer.from(json(imageManifest));
  writeFileSync(join(build, "image-manifest.json"), imageManifestBytes);
  const imageManifestSha = sha256(imageManifestBytes);

  const writeUnitMap = () => writeFileSync(join(build, "source-unit-map.json"), json({
    schema_version: 1,
    stage: "mapped",
    source_manifest_sha256: manifestSha,
    source_fingerprint: corpusHash,
    units: [{
      source_unit_id: "unit-1",
      order: 1,
      path: sourceFile,
      classification: "substantive",
      heading: "Chapter One",
      synopsis: "Introduces the map-territory distinction.",
      role: "Grounds the argument for correctable models.",
      visual_references: [],
      cross_unit_relationships: [],
      mapping_status: "mapped",
    }],
  }));

  const writeCoverage = () => writeFileSync(join(build, "coverage-ledger.json"), json({
    schema_version: 1,
    source_manifest_sha256: manifestSha,
    source_fingerprint: corpusHash,
    units: [{
      source_unit_id: "unit-1",
      concepts: [CONCEPT_NAME],
      claim_ids: ["claim-models-must-remain-correctable", "claim-correction-preserves-usefulness"],
      reasoning: ["The unit connects evidence to both claims."],
      qualifications: [],
      objections: [],
      examples: [],
      evidence: [{ locator: "Chapter One" }],
      note_coverage: [ROOT_THREAD],
      exclusions: [],
      gaps: [],
      review_status: "independently_reviewed",
    }],
    aggregate_review: reviewer("Independent Reviewer", "independent gap reviewer"),
  }));

  const writeClaims = () => writeFileSync(join(build, "claim-ledger.json"), json({
    schema_version: 1,
    source_manifest_sha256: manifestSha,
    source_fingerprint: corpusHash,
    claims: [{
      claim_id: "claim-models-must-remain-correctable",
      canonical_claim: "Useful models remain open to correction.",
      evidence: [{ source_unit_id: "unit-1", locator: "Chapter One" }],
      qualifications: [],
      parent_claim_id: null,
      parent_relationship: null,
      distinction_from_neighbors: "It is the root corrective requirement.",
      reasoning_steps: ["Models omit detail.", "Omission requires correctability."],
      concepts: [CONCEPT_NAME],
      disposition: "accepted",
      editorial_form_review: { candidate_shape: "claim", disposition: "accepted", rationale: "A supported proposition." },
      independent_review_outcome: reviewer("Independent Reviewer", "independent gap reviewer"),
    }, {
      claim_id: "claim-correction-preserves-usefulness",
      canonical_claim: "Correction preserves usefulness by limiting claims.",
      evidence: [{ source_unit_id: "unit-1", locator: "Chapter One" }],
      qualifications: [],
      parent_claim_id: "claim-models-must-remain-correctable",
      parent_relationship: "elaborates",
      distinction_from_neighbors: "It explains the benefit the root requires.",
      reasoning_steps: ["Bounded claims limit exposure.", "Limited exposure preserves usefulness."],
      concepts: [CONCEPT_NAME],
      disposition: "accepted",
      editorial_form_review: { candidate_shape: "claim", disposition: "accepted", rationale: "A supported proposition." },
      independent_review_outcome: reviewer("Independent Reviewer", "independent gap reviewer"),
    }],
    semantic_distinctness_review: reviewer("Independent Reviewer", "independent gap reviewer", {
      method: "human_editorial_review",
    }),
  }));

  const writeThreads = () => writeFileSync(join(build, "thread-skeleton.json"), json({
    schema_version: 1,
    source_manifest_sha256: manifestSha,
    source_fingerprint: corpusHash,
    threads: [{
      thread_id: "thread-1",
      thread_name: ROOT_THREAD,
      claim_id: "claim-models-must-remain-correctable",
      parent_thread_id: null,
      relationship: null,
      depth: 1,
      approval_status: "approved",
    }, {
      thread_id: "thread-2",
      thread_name: CHILD_THREAD,
      claim_id: "claim-correction-preserves-usefulness",
      parent_thread_id: "thread-1",
      relationship: "elaborates",
      depth: 2,
      approval_status: "approved",
    }],
  }));

  const writeProfile = () => {
    const threadExceptionCore = {
      rationale: "A compact single-chapter source supports only a two-thread graph.",
      source_scale_rationale: "One substantive unit cannot ground a six-thread top level.",
    };
    const planning = {
      schema_version: 1,
      source_manifest_sha256: manifestSha,
      image_manifest_sha256: imageManifestSha,
      source_fingerprint: corpusHash,
      source_scale: { classification: "compact", substantive_unit_count: 1, word_count: 24 },
      adaptive_depth_rationale: "A compact source supports a two-thread exception graph.",
      thread_planning_band: null,
      thread_exception: threadExceptionCore,
      welcome_path_minimum: 7,
      visual_obligations: [],
      formal_content_obligations: [],
      primary_shelf_proposal: { shelf_id: "understand-communicate", rationale: "The source asks how models communicate knowledge." },
      generated_at: "2026-08-01T11:00:00.000Z",
    };
    const profileFingerprint = hashObject(planning);
    const hashes = {
      source_manifest: manifestSha,
      source_unit_map: sha256(readFileSync(join(build, "source-unit-map.json"))),
      coverage_ledger: sha256(readFileSync(join(build, "coverage-ledger.json"))),
      claim_ledger: sha256(readFileSync(join(build, "claim-ledger.json"))),
      thread_skeleton: sha256(readFileSync(join(build, "thread-skeleton.json"))),
      visual_inventory: sha256(readFileSync(join(build, "visual-inventory.json"))),
      image_manifest: imageManifestSha,
      profile_fingerprint: profileFingerprint,
    };
    const profile = {
      ...planning,
      thread_exception: {
        ...threadExceptionCore,
        independent_approval: reviewer("Independent Reviewer", "independent scale reviewer", {
          reviewed_artifact_hashes: hashes,
        }),
      },
      profile_fingerprint: profileFingerprint,
      editorial_approval: reviewer("Lead Editor", "lead editor", { reviewed_artifact_hashes: hashes }),
      independent_approval: reviewer("Independent Reviewer", "independent gap reviewer", {
        reviewed_artifact_hashes: hashes,
      }),
    };
    writeFileSync(join(build, "book-profile.json"), json(profile));
  };

  const writeVisuals = () => writeFileSync(join(build, "visual-inventory.json"), json({
    schema_version: 1,
    source_manifest_sha256: manifestSha,
    image_manifest_sha256: imageManifestSha,
    source_fingerprint: corpusHash,
    units: [{
      source_unit_id: "unit-1",
      visually_essential: false,
      rationale: "The reasoning is textual for this compact source.",
      candidate_ids: [],
    }],
    candidates: [],
  }));

  const writeConfig = () => {
    const readingPaths = Array.from({ length: 7 }, (_, index) => ({
      path_id: `path-${index + 1}`,
      label: index === 0 ? "Central thesis" : `Distinct route ${index + 1}`,
      status: "approved",
      rationale: `Route ${index + 1} represents a different reading emphasis.`,
      representative_claim_ids: [index % 2 === 0 ? "claim-models-must-remain-correctable" : "claim-correction-preserves-usefulness"],
      items: [{
        thread: index % 2 === 0 ? ROOT_THREAD : CHILD_THREAD,
        description: `Read the approved argument for route ${index + 1}.`,
      }],
    }));
    const pathsFingerprint = hashObject(readingPaths);
    writeFileSync(join(build, "book-config.json"), json({
      meta: {
        id: "milestone-book",
        title: "Milestone Book",
        authors: ["Author"],
        description: "A complete synthetic milestone fixture.",
        language: "en",
      },
      root_thread: ROOT_THREAD,
      welcome: {
        summary: ["A complete synthetic editorial graph."],
        reading_paths: readingPaths,
        paths_fingerprint: pathsFingerprint,
        semantic_distinctness_review: reviewer("Independent Navigation Reviewer", "independent editorial reviewer", {
          method: "human_editorial_review",
          reviewed_paths_sha256: pathsFingerprint,
        }),
      },
      about: {
        source_citation: "Synthetic Source, Fixture Press, 2024.",
        method: "Deterministic synthetic fixture.",
      },
    }));
    writeFileSync(join(book, "meta.json"), json({
      id: "milestone-book",
      title: "Milestone Book",
    }));
  };

  const writeAcceptance = () => {
    const report = JSON.parse(readFileSync(join(build, "validation-report.json"), "utf8"));
    const noteEntry = (kind, id, name) => {
      const path = `${kind === "concept" ? "concepts" : "threads"}/${name}.md`;
      const dimensions = (kind === "concept"
        ? ["definition", "operation", "source_grounding", "boundaries", "book_role"]
        : ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"])
        .map((dimension) => ({
          dimension,
          score: 2,
          rationale: `Human-reviewed ${dimension} for ${name}: the rendered note realizes this dimension in reviewed prose.`,
        }));
      return { kind, id, name, path, note_sha256: sha256(readFileSync(join(book, "notes", path))), disposition: "accepted", dimensions };
    };
    const files = readdirSorted(join(build, "sections"));
    const sectionHash = sectionRecordsHash(join(build, "sections"), files);
    report.decoder_acceptance = {
      rubric_version: 1,
      status: "passed",
      section_records_sha256: sectionHash,
      notes: [
        noteEntry("concept", concept.concept_id, CONCEPT_NAME),
        noteEntry("thread", rootThread.claim_id, ROOT_THREAD),
        noteEntry("thread", childThread.claim_id, CHILD_THREAD),
      ],
      review: {
        method: "human_decoder_review",
        reviewer: { identity: "Decoder Reviewer", role: "decoder realization reviewer" },
        reviewed_at: "2026-08-01T13:00:00.000Z",
      },
    };
    writeFileSync(join(build, "validation-report.json"), json(report));
  };

  const writeQuoteReview = () => {
    writeFileSync(join(build, "quote-review.json"), json({
      waivers: [],
      audit: {
        status: "passed",
        release: true,
        notes_inventory_sha256: notesInventoryHash(book),
        quote_count: 3,
        hard_failures: 0,
        unresolved_warnings: 0,
        audited_at: "2026-08-01T15:00:00.000Z",
      },
    }));
  };

  const buildAll = () => {
    writeUnitMap();
    writeCoverage();
    writeClaims();
    writeThreads();
    writeVisuals();
    writeProfile();
    writeConfig();
    renderNotes(book);
    writeAcceptance();
    writeQuoteReview();
  };

  return {
    root, book, build, sourceRoot, concept, rootThread, childThread,
    corpusHash, manifestSha, imageManifestSha,
    buildAll, writeUnitMap, writeCoverage, writeClaims, writeThreads, writeVisuals, writeProfile, writeConfig, writeAcceptance,
  };
}

function readdirSorted(directory) {
  const { readdirSync } = require_fs();
  return readdirSync(directory).filter((name) => name.endsWith(".json")).sort((left, right) => left.localeCompare(right, "en"));
}

function require_fs() {
  return fsModule;
}

import * as fsModule from "node:fs";

function sectionRecordsHash(sectionsDirectory, files) {
  const hash = createHash("sha256");
  for (const name of files) {
    hash.update(name);
    hash.update("\0");
    hash.update(readFileSync(join(sectionsDirectory, name)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function verificationNotesHash(notes) {
  const hash = createHash("sha256");
  for (const note of [...notes].sort((left, right) => left.path.localeCompare(right.path, "en"))) {
    hash.update(note.path);
    hash.update("\0");
    hash.update(note.note_sha256);
    hash.update("\0");
  }
  return hash.digest("hex");
}

test("a complete book derives every milestone up to release-eligible", () => {
  const fixture = buildMilestoneBook();
  try {
    fixture.buildAll();
    const draft = deriveMilestone({ book: fixture.book });
    assert.equal(draft.milestone, "private-authoring-complete", JSON.stringify(draft.firstBlocker, null, 2));
    const release = deriveMilestone({ book: fixture.book, release: true });
    assert.equal(release.milestone, "release-eligible", JSON.stringify(release.firstBlocker, null, 2));
    assert.equal(release.firstBlocker, null);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("agents verify editorial evidence while one accountable human owns every v2 architecture gate", () => {
  const fixture = buildMilestoneBook();
  try {
    fixture.buildAll();
    const reviewerRecord = {identity: "Human Reviewer", role: "accountable editor"};
    const policy = {schema_version: 2, kind: "review/policy", mode: ACCOUNTABLE_REVIEW_MODE,
      presentation_id: "milestone-book", reviewer: reviewerRecord, scope: [...ACCOUNTABLE_HUMAN_GATES],
      effective_at: "2026-08-01T11:30:00.000Z",
      authorization: {basis: "Owner-approved BookOps governance", reference: "architecture://I332-AHR-A1/v1.0"}};
    const policySha = reviewPolicySha256(policy);
    const policyDir = join(fixture.build, "reviews", "policies");
    mkdirSync(policyDir, {recursive: true});
    writeFileSync(join(policyDir, `${policySha}.json`), json(policy));
    const graphDecisionPath = "book-build/reviews/graph-approved-aaaaaaaaaaaaaaaa.json";
    writeFileSync(join(fixture.book, graphDecisionPath), json({schema_version: 1, kind: "review/decision",
      packet_id: "a".repeat(64), status: "approved", reviewer: reviewerRecord,
      reviewed_at: "2026-08-01T12:00:00.000Z",
      rationale: "I reviewed every claim, distinction, graph edge, exception, and qualification in the exact dossier.", scores: []}));
    const accountable = (approval, reviewPath = graphDecisionPath) => ({...approval, reviewer: reviewerRecord,
      method: "human_accountable_review", review_policy_sha256: policySha, review_record_path: reviewPath});

    const coverage = JSON.parse(readFileSync(join(fixture.build, "coverage-ledger.json"), "utf8"));
    const coverageRecordPath = join(fixture.build, "coverage-verification.json");
    writeFileSync(coverageRecordPath, json({schema_version: 1, kind: "agent/coverage-verification",
      presentation_id: "milestone-book", attempt_id: "attempt-coverage-1", epoch: 1,
      verified_at: "2026-08-01T11:45:00.000Z",
      source_manifest_sha256: sha256(readFileSync(join(fixture.build, "source-manifest.json"))),
      source_unit_map_sha256: sha256(readFileSync(join(fixture.build, "source-unit-map.json"))),
      coverage_ledger_sha256: sha256(readFileSync(join(fixture.build, "coverage-ledger.json"))),
      status: "passed", blockers: [],
      aggregate_rationale: "Every substantive source unit and its material coverage fields were independently verified.",
      units: [{source_unit_id: "unit-1", status: "passed",
        rationale: "The substantive unit has explicit reasoning and no unresolved material coverage gap."}]}));
    coverage.schema_version = 2;
    coverage.units = coverage.units.map((unit) => ({...unit, review_status: "agent_verified"}));
    coverage.aggregate_review = {status: "approved", method: "independent_agent_coverage_verification",
      verifier: {attempt_id: "attempt-coverage-1", epoch: 1}, verified_at: "2026-08-01T11:45:00.000Z",
      rationale: "Every substantive source unit and its material coverage fields were independently verified.",
      verification_record_path: "book-build/coverage-verification.json",
      verification_record_sha256: sha256(readFileSync(coverageRecordPath))};
    writeFileSync(join(fixture.build, "coverage-ledger.json"), json(coverage));

    const claims = JSON.parse(readFileSync(join(fixture.build, "claim-ledger.json"), "utf8"));
    claims.schema_version = 2;
    claims.claims = claims.claims.map(({independent_review_outcome, ...claim}) => ({...claim,
      accountable_review_outcome: accountable(independent_review_outcome)}));
    claims.semantic_distinctness_review = accountable(claims.semantic_distinctness_review);
    writeFileSync(join(fixture.build, "claim-ledger.json"), json(claims));

    const skeleton = JSON.parse(readFileSync(join(fixture.build, "thread-skeleton.json"), "utf8"));
    skeleton.schema_version = 2;
    writeFileSync(join(fixture.build, "thread-skeleton.json"), json(skeleton));

    const legacyProfile = JSON.parse(readFileSync(join(fixture.build, "book-profile.json"), "utf8"));
    const {editorial_approval: _editorial, independent_approval, profile_fingerprint: _fingerprint,
      ...profileCore} = legacyProfile;
    const {independent_approval: exceptionApproval, ...exceptionCore} = profileCore.thread_exception;
    const profileBeforeApproval = {...profileCore, schema_version: 2, review_policy_sha256: policySha,
      thread_exception: {...exceptionCore}};
    const profileFingerprint = reviewableCoreSha256("book-build/book-profile.json", profileBeforeApproval);
    const hashes = {source_manifest: sha256(readFileSync(join(fixture.build, "source-manifest.json"))),
      source_unit_map: sha256(readFileSync(join(fixture.build, "source-unit-map.json"))),
      coverage_ledger: sha256(readFileSync(join(fixture.build, "coverage-ledger.json"))),
      claim_ledger: sha256(readFileSync(join(fixture.build, "claim-ledger.json"))),
      thread_skeleton: sha256(readFileSync(join(fixture.build, "thread-skeleton.json"))),
      visual_inventory: sha256(readFileSync(join(fixture.build, "visual-inventory.json"))),
      image_manifest: sha256(readFileSync(join(fixture.build, "image-manifest.json"))), profile_fingerprint: profileFingerprint};
    const profile = {...profileBeforeApproval, profile_fingerprint: profileFingerprint,
      thread_exception: {...exceptionCore, accountable_approval: accountable({...exceptionApproval,
        reviewed_artifact_hashes: hashes})},
      accountable_approval: accountable({...independent_approval, reviewed_artifact_hashes: hashes})};
    writeFileSync(join(fixture.build, "book-profile.json"), json(profile));

    const validationReport = JSON.parse(readFileSync(join(fixture.build, "validation-report.json"), "utf8"));
    const decoderRecordPath = join(fixture.build, "decoder-verification.json");
    writeFileSync(decoderRecordPath, json({schema_version: 1, kind: "agent/decoder-verification",
      presentation_id: "milestone-book", attempt_id: "attempt-decoder-1", epoch: 2,
      verified_at: "2026-08-01T13:00:00.000Z",
      section_records_sha256: validationReport.decoder_acceptance.section_records_sha256,
      rendered_notes_sha256: verificationNotesHash(validationReport.decoder_acceptance.notes),
      status: "passed", blockers: [], notes: validationReport.decoder_acceptance.notes}));
    delete validationReport.decoder_acceptance.review;
    validationReport.decoder_acceptance.verification = {
      method: "independent_agent_decoder_verification", attempt_id: "attempt-decoder-1", epoch: 2,
      verified_at: "2026-08-01T13:00:00.000Z", record_path: "book-build/decoder-verification.json",
      record_sha256: sha256(readFileSync(decoderRecordPath)),
    };
    writeFileSync(join(fixture.build, "validation-report.json"), json(validationReport));
    const bookConfig = JSON.parse(readFileSync(join(fixture.build, "book-config.json"), "utf8"));
    bookConfig.welcome.semantic_distinctness_review.reviewer = reviewerRecord;
    writeFileSync(join(fixture.build, "book-config.json"), json(bookConfig));
    const result = deriveMilestone({book: fixture.book});
    assert.equal(result.milestone, "private-authoring-complete", JSON.stringify(result.firstBlocker, null, 2));

    bookConfig.welcome.semantic_distinctness_review.reviewer = {identity: "Another Human", role: "accountable editor"};
    writeFileSync(join(fixture.build, "book-config.json"), json(bookConfig));
    const rejected = deriveMilestone({book: fixture.book});
    assert.equal(rejected.milestone, "decoder-accepted");
    assert.equal(rejected.firstBlocker?.milestone, "private-authoring-complete");
    assert.match(rejected.firstBlocker.errors.join("\n"), /designated accountable human/i);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("adjacent boundaries stop at their first missing predicate", () => {
  const cases = [
    ["missing unit map blocks mapped", (f) => {
      rmSync(join(f.build, "source-unit-map.json"));
    }, null, "mapped"],
    ["missing coverage blocks gap-accepted", (f) => {
      rmSync(join(f.build, "coverage-ledger.json"));
    }, "mapped", "gap-accepted"],
    ["missing thread skeleton blocks graph-approved", (f) => {
      rmSync(join(f.build, "thread-skeleton.json"));
    }, "gap-accepted", "graph-approved"],
    ["missing sections block sections-authored", (f) => {
      rmSync(join(f.build, "sections"), { recursive: true, force: true });
    }, "graph-approved", "sections-authored"],
    ["missing notes block rendered", (f) => {
      rmSync(join(f.book, "notes"), { recursive: true, force: true });
    }, "sections-authored", "rendered"],
    ["dropped acceptance blocks decoder-accepted", (f) => {
      const report = JSON.parse(readFileSync(join(f.build, "validation-report.json"), "utf8"));
      delete report.decoder_acceptance;
      writeFileSync(join(f.build, "validation-report.json"), json(report));
    }, "rendered", "decoder-accepted"],
    ["stale welcome fingerprint blocks private-authoring-complete", (f) => {
      const config = JSON.parse(readFileSync(join(f.build, "book-config.json"), "utf8"));
      config.welcome.paths_fingerprint = "0".repeat(64);
      writeFileSync(join(f.build, "book-config.json"), json(config));
    }, "decoder-accepted", "private-authoring-complete"],
  ];
  for (const [label, mutate, expectedMilestone, expectedBlocker] of cases) {
    const fixture = buildMilestoneBook();
    try {
      fixture.buildAll();
      mutate(fixture);
      const result = deriveMilestone({ book: fixture.book });
      assert.equal(result.milestone, expectedMilestone, `${label}: milestone`);
      assert.equal(result.firstBlocker?.milestone, expectedBlocker, `${label}: blocker`);
    } finally {
      rmSync(fixture.root, { recursive: true, force: true });
    }
  }
});

test("milestone names require current human acceptance at their named boundary", () => {
  const cases = [
    ["pending gap review", (f) => {
      const coverage = JSON.parse(readFileSync(join(f.build, "coverage-ledger.json"), "utf8"));
      coverage.aggregate_review = {status: "pending", reviewer: null, reviewed_at: null, rationale: null};
      writeFileSync(join(f.build, "coverage-ledger.json"), json(coverage));
    }, "mapped", "gap-accepted"],
    ["pending graph approval", (f) => {
      const profile = JSON.parse(readFileSync(join(f.build, "book-profile.json"), "utf8"));
      profile.editorial_approval = {status: "pending", reviewer: null, reviewed_at: null, rationale: null, reviewed_artifact_hashes: profile.editorial_approval.reviewed_artifact_hashes};
      writeFileSync(join(f.build, "book-profile.json"), json(profile));
    }, "gap-accepted", "graph-approved"],
    ["missing decoder reviewer provenance", (f) => {
      const report = JSON.parse(readFileSync(join(f.build, "validation-report.json"), "utf8"));
      delete report.decoder_acceptance.review;
      writeFileSync(join(f.build, "validation-report.json"), json(report));
    }, "rendered", "decoder-accepted"],
    ["pending Welcome approval", (f) => {
      const config = JSON.parse(readFileSync(join(f.build, "book-config.json"), "utf8"));
      config.welcome.semantic_distinctness_review = {status: "pending", reviewer: null, reviewed_at: null, rationale: null, method: "human_editorial_review", reviewed_paths_sha256: config.welcome.paths_fingerprint};
      writeFileSync(join(f.build, "book-config.json"), json(config));
    }, "decoder-accepted", "private-authoring-complete"],
  ];
  for (const [label, mutate, expectedMilestone, expectedBlocker] of cases) {
    const fixture = buildMilestoneBook();
    try {
      fixture.buildAll();
      mutate(fixture);
      const result = deriveMilestone({book: fixture.book});
      assert.equal(result.milestone, expectedMilestone, `${label}: milestone`);
      assert.equal(result.firstBlocker?.milestone, expectedBlocker, `${label}: blocker`);
    } finally {
      rmSync(fixture.root, {recursive: true, force: true});
    }
  }
});

test("book-build image manifest is the sole normal-operation authority", () => {
  const buildOnly = buildMilestoneBook();
  try {
    buildOnly.buildAll();
    const result = deriveMilestone({book: buildOnly.book});
    assert.equal(result.milestone, "private-authoring-complete", JSON.stringify(result.firstBlocker));
  } finally { rmSync(buildOnly.root, {recursive: true, force: true}); }

  const rootOnly = buildMilestoneBook();
  try {
    rootOnly.buildAll();
    writeFileSync(join(rootOnly.book, "image-manifest.json"), readFileSync(join(rootOnly.build, "image-manifest.json")));
    rmSync(join(rootOnly.build, "image-manifest.json"));
    const result = deriveMilestone({book: rootOnly.book});
    assert.equal(result.milestone, "gap-accepted");
    assert.equal(result.firstBlocker?.milestone, "graph-approved");
    assert.match(result.firstBlocker.errors.join("\n"), /image manifest hash mismatch/iu);
  } finally { rmSync(rootOnly.root, {recursive: true, force: true}); }

  const split = buildMilestoneBook();
  try {
    split.buildAll();
    writeFileSync(join(split.book, "image-manifest.json"), json({schema_version: 1, files: []}));
    const result = deriveMilestone({book: split.book});
    assert.equal(result.milestone, "decoder-accepted");
    assert.match(result.firstBlocker.errors.join("\n"), /split image manifests differ/iu);
  } finally { rmSync(split.root, {recursive: true, force: true}); }
});
