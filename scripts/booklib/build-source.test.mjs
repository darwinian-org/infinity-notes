import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realpathSync } from "node:fs";
import test from "node:test";

function normalizedCorpusDigest(files) {
  const hash = createHash("sha256");
  for (const file of [...files].sort((left, right) => left.path.localeCompare(right.path, "en"))) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

const PAST = "2026-08-01T12:00:00.000Z";
const FUTURE_REVIEW = "2030-01-01T00:00:00.000Z";

function approvedAuthorization(id, candidateId, candidatePath, scope) {
  return {
    authorization_id: id,
    candidate_id: candidateId,
    candidate_path: candidatePath,
    status: "approved",
    evidence_basis: "documented_lawful_copy_user_or_organization_attestation",
    evidence_reference: "Fixture rights record R-1",
    reviewer: { identity: "Fixture Rights Reviewer", role: "rights reviewer" },
    confirmed_at: PAST,
    permitted_scope: [scope],
    constraints: "Fixture-approved private handling only.",
    review_at: FUTURE_REVIEW,
  };
}

function pendingAuthorization(id, candidateId, candidatePath) {
  return {
    authorization_id: id,
    candidate_id: candidateId,
    candidate_path: candidatePath,
    status: "pending",
    evidence_basis: null,
    evidence_reference: null,
    reviewer: null,
    confirmed_at: null,
    permitted_scope: null,
    constraints: null,
    review_at: null,
  };
}

function makeCandidate(root, name = "candidate.epub", id = "source-v1") {
  const path = join(root, name);
  const bytes = Buffer.from(`fixture-candidate-bytes:${id}\n`);
  writeFileSync(path, bytes);
  return {
    id,
    order: 1,
    volume: "Single volume",
    edition: { title: "Synthetic Source", publisher: "Fixture Press", language: "en", year: 2024 },
    path,
    bytes: bytes.byteLength,
    sha256: digest(bytes),
  };
}

function scopeMap(candidate, { privateProcessing = "approved", quotation = "approved", visual = "pending", diagram = "pending" } = {}) {
  const build = (status, prefix, scope) =>
    status === "approved"
      ? approvedAuthorization(`${prefix}-${candidate.id}`, candidate.id, candidate.path, scope)
      : pendingAuthorization(`${prefix}-${candidate.id}`, candidate.id, candidate.path);
  return {
    private_processing: build(privateProcessing, "auth-private", "private_processing"),
    quotation_publication: build(quotation, "auth-quote", "quotation_publication"),
    source_visual_publication: build(visual, "auth-visual", "source_visual_publication"),
    derived_diagram_publication: build(diagram, "auth-diagram", "derived_diagram_publication"),
  };
}

function aggregate(candidates, scope) {
  const statuses = candidates.map((candidate) => candidate.authorization_scopes[scope].status);
  if (statuses.every((status) => status === "approved")) return "approved";
  if (statuses.includes("denied")) return "denied";
  if (statuses.includes("expired")) return "expired";
  return "pending";
}

function preExtractionManifest(root, candidate) {
  const scoped = { ...candidate, authorization_scopes: scopeMap(candidate) };
  return {
    schema_version: 2,
    stage: "pre-extraction",
    presentation_id: "synthetic-source-book",
    normalization_target: "book-build/source-private",
    handling: {
      text_quotations: { constraints: ["Short quotations with attribution under the recorded license."] },
      source_visuals: { constraints: ["No source visuals are republished by this fixture."] },
    },
    constraints: { storage: "Local private workspace storage only.", redistribution: false },
    intended_transformations: ["Extract and normalize chapters into private Markdown units."],
    intended_publication: {
      quotations: { authorization_scope: "quotation_publication", status: aggregate([scoped], "quotation_publication") },
      source_visuals: { authorization_scope: "source_visual_publication", status: aggregate([scoped], "source_visual_publication") },
      derived_diagrams: { authorization_scope: "derived_diagram_publication", status: aggregate([scoped], "derived_diagram_publication") },
    },
    candidates: [scoped],
  };
}

test("exports stage-specific read-only source predicates", async () => {
  const module = await import("./build-source.mjs");
  assert.equal(typeof module.validatePreExtraction, "function", "validatePreExtraction export is required");
  assert.equal(typeof module.validateExtraction, "function", "validateExtraction export is required");
  assert.equal(typeof module.verifyFinalizedSource, "function", "verifyFinalizedSource export is required");
});

test("validatePreExtraction accepts metadata-only skeletons without reading source bytes", async () => {
  const { validatePreExtraction } = await import("./build-source.mjs");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-source-pre-")));
  t: {
    const candidate = makeCandidate(root);
    const manifest = preExtractionManifest(root, candidate);
    const reader = () => {
      throw new Error("source bytes must not be read before authorization and extraction");
    };
    assert.doesNotThrow(() => validatePreExtraction({ manifest, readCandidate: reader }));
  }
  rmSync(root, { recursive: true, force: true });
});

test("validatePreExtraction rejects missing governance, pending authority, and byte-derived fields", async () => {
  const { validatePreExtraction } = await import("./build-source.mjs");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-source-pre-")));
  const candidate = makeCandidate(root);

  const cases = [
    ["missing governance field", (manifest) => delete manifest.handling, /handling/i],
    ["pending private-processing authority", (manifest) => {
      manifest.candidates[0].authorization_scopes.private_processing =
        pendingAuthorization("auth-private-late", candidate.id, candidate.path);
    }, /private_processing authorization is pending.*approved is required/i],
    ["byte-derived extraction present", (manifest) => {
      manifest.extraction = { status: "validated" };
    }, /must not carry byte-derived/i],
    ["byte-derived files present", (manifest) => {
      manifest.files = [{ path: "unit-1.md", bytes: 1, sha256: "0".repeat(64) }];
    }, /must not carry byte-derived/i],
    ["byte-derived corpus hash present", (manifest) => {
      manifest.corpus_sha256 = "0".repeat(64);
    }, /must not carry byte-derived/i],
    ["wrong stage", (manifest) => {
      manifest.stage = "extraction_validated";
    }, /requires stage pre-extraction/i],
  ];
  for (const [label, mutate, expected] of cases) {
    const manifest = preExtractionManifest(root, candidate);
    mutate(manifest);
    assert.throws(() => validatePreExtraction({ manifest, readCandidate: null }), expected, label);
  }
  rmSync(root, { recursive: true, force: true });
});

test("validateExtraction verifies candidate bytes and complete normalized bindings", async () => {
  const { validateExtraction } = await import("./build-source.mjs");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-source-ext-")));
  const candidate = makeCandidate(root);
  const normalizedRoot = join(root, "normalized");
  mkdirSync(normalizedRoot);
  const unitBytes = Buffer.from("Normalized chapter body for unit one.\n");
  writeFileSync(join(normalizedRoot, "ch-1.md"), unitBytes);
  const manifest = preExtractionManifest(root, candidate);
  manifest.stage = "extraction_validated";
  manifest.extraction = {
    status: "validated",
    tool: { name: "fixture-extractor", version: "1.0.0" },
    rules: ["Deterministic chapter extraction rule one."],
    validation: {
      outcome: "passed",
      archive_test: "passed",
      evidence_reference: "Extraction log E-1",
      reviewer: { identity: "Extraction Reviewer", role: "extraction reviewer" },
      validated_at: PAST,
    },
    normalized_source: {
      root: normalizedRoot,
      corpus_sha256: normalizedCorpusDigest([{ path: "ch-1.md", bytes: unitBytes }]),
      file_count: 1,
      candidates: [{
        id: candidate.id,
        order: candidate.order,
        volume: candidate.volume,
        path: candidate.path,
        bytes: candidate.bytes,
        sha256: candidate.sha256,
        edition: candidate.edition,
      }],
      units: [{
        source_unit_id: "unit-1",
        order: 1,
        path: "ch-1.md",
        candidate_id: candidate.id,
        volume: candidate.volume,
        bytes: unitBytes.byteLength,
        sha256: digest(unitBytes),
        classification: "substantive",
      }],
    },
  };

  const readCandidate = (requested) => readFileSync(requested.path);
  const readNormalizedUnit = (unit) => readFileSync(join(normalizedRoot, unit.path));
  assert.doesNotThrow(() => validateExtraction({ manifest, readCandidate, readNormalizedUnit }));

  const tampered = structuredClone(manifest);
  tampered.extraction.normalized_source.units[0].sha256 = "0".repeat(64);
  assert.throws(
    () => validateExtraction({ manifest: tampered, readCandidate, readNormalizedUnit }),
    /sha256 mismatch/i,
    "tampered normalized binding must fail",
  );

  const wrongCandidateBytes = structuredClone(manifest);
  assert.throws(
    () => validateExtraction({ manifest: wrongCandidateBytes, readCandidate: () => Buffer.from("tampered"), readNormalizedUnit }),
    /bytes mismatch/i,
    "candidate byte drift must fail",
  );

  const missingTool = structuredClone(manifest);
  delete missingTool.extraction.tool;
  assert.throws(
    () => validateExtraction({ manifest: missingTool, readCandidate, readNormalizedUnit }),
    /tool must identify/i,
    "extraction tool evidence is required",
  );
  rmSync(root, { recursive: true, force: true });
});

function finalizedBookFixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-source-final-")));
  const candidate = makeCandidate(root);
  const book = join(root, "book");
  const build = join(book, "book-build");
  const normalizedRoot = join(build, "source-normalized");
  mkdirSync(normalizedRoot, { recursive: true });

  const chapters = [
    { body: "First normalized chapter body.", slug: "ch-1", title: "Chapter One", index: 1 },
    { body: "Second normalized chapter body.", slug: "ch-2", title: "Chapter Two", index: 2 },
  ].map((chapter, position) => {
    const bytes = Buffer.from(`${chapter.body}\n`);
    writeFileSync(join(normalizedRoot, `${chapter.slug}.md`), bytes);
    return {
      ...chapter,
      bytes,
      unit: {
        source_unit_id: `unit-${position + 1}`,
        order: position + 1,
        path: `${chapter.slug}.md`,
        candidate_id: candidate.id,
        volume: candidate.volume,
        bytes: bytes.byteLength,
        sha256: digest(bytes),
        classification: "substantive",
      },
    };
  });

  const extraction = {
    status: "validated",
    tool: { name: "fixture-extractor", version: "1.0.0" },
    rules: ["Deterministic chapter extraction rule one."],
    validation: {
      outcome: "passed",
      archive_test: "passed",
      evidence_reference: "Extraction log E-1",
      reviewer: { identity: "Extraction Reviewer", role: "extraction reviewer" },
      validated_at: PAST,
    },
    normalized_source: {
      root: normalizedRoot,
      corpus_sha256: normalizedCorpusDigest(chapters.map((chapter) => ({ path: `${chapter.slug}.md`, bytes: chapter.bytes }))),
      file_count: chapters.length,
      candidates: [{
        id: candidate.id,
        order: candidate.order,
        volume: candidate.volume,
        path: candidate.path,
        bytes: candidate.bytes,
        sha256: candidate.sha256,
        edition: candidate.edition,
      }],
      units: chapters.map((chapter) => chapter.unit),
    },
  };

  const manifest = preExtractionManifest(root, candidate);
  manifest.stage = "extraction_validated";
  manifest.extraction = extraction;
  writeFileSync(join(build, "source-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(book, "meta.json"), `${JSON.stringify({ id: "synthetic-source-book", title: "Synthetic Source Book" }, null, 2)}\n`);
  writeFileSync(join(build, "chapters.json"), `${JSON.stringify({
    presentation_id: "synthetic-source-book",
    source_root: normalizedRoot,
    normalization_target: "book-build/source-private",
    frozen_at: PAST,
    candidates: extraction.normalized_source.candidates,
    extraction,
    chapters: chapters.map((chapter) => ({
      file: `${chapter.slug}.md`,
      chapter_index: chapter.index,
      title: chapter.title,
      slug: chapter.slug,
      source_unit_id: chapter.unit.source_unit_id,
      candidate_id: candidate.id,
      volume: candidate.volume,
      bytes: chapter.bytes.byteLength,
      sha256: digest(chapter.bytes),
      classification: "substantive",
    })),
  }, null, 2)}\n`);
  return { root, book, build, normalizedRoot, candidate };
}

test("verifyFinalizedSource proves deterministic identity without replacing canonical bytes", async () => {
  const { buildSource, verifyFinalizedSource } = await import("./build-source.mjs");
  const fixture = finalizedBookFixture();
  try {
    const manifest = buildSource(fixture.book);
    assert.equal(manifest.stage, "finalized");

    const canonicalManifestPath = join(fixture.build, "source-manifest.json");
    const canonicalDirPath = join(fixture.build, "source-private");
    const manifestBefore = readFileSync(canonicalManifestPath);
    const unitBefore = readFileSync(join(canonicalDirPath, "ch-1.md"));

    const report = verifyFinalizedSource({ book: fixture.book });
    assert.equal(report.rebuiltIdentical, true);
    assert.equal(report.stage, "finalized");

    assert.deepEqual(readFileSync(canonicalManifestPath), manifestBefore, "canonical manifest bytes must be untouched");
    assert.deepEqual(readFileSync(join(canonicalDirPath, "ch-1.md")), unitBefore, "canonical unit bytes must be untouched");

    writeFileSync(join(canonicalDirPath, "ch-1.md"), "# Tampered\n\nbody\n");
    assert.throws(
      () => verifyFinalizedSource({ book: fixture.book }),
      /mismatch|not bound|corpus/i,
      "tampered canonical output must fail verification",
    );
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("validateGovernance lets an intent declared pending at freeze stand once the scope is approved, and never the reverse", async () => {
  const { validatePreExtraction } = await import("./build-source.mjs");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-source-drift-")));
  const candidate = makeCandidate(root);

  // The manifest froze while quotation_publication was pending; the owner approved the
  // scope afterwards. The frozen intent is stale, not wrong: the approval is the authority.
  const approvedLater = preExtractionManifest(root, candidate);
  approvedLater.intended_publication.quotations.status = "pending";
  assert.equal(aggregate(approvedLater.candidates, "quotation_publication"), "approved");
  assert.doesNotThrow(
    () => validatePreExtraction({ manifest: approvedLater, readCandidate: null }),
    "a pending intent under an approved scope must be accepted",
  );

  // The reverse — an intent that claims approval the scope does not have — stays a refusal.
  const overclaimed = preExtractionManifest(root, candidate);
  overclaimed.candidates[0].authorization_scopes.quotation_publication =
    pendingAuthorization("auth-quote-late", candidate.id, candidate.path);
  overclaimed.intended_publication.quotations.status = "approved";
  assert.throws(
    () => validatePreExtraction({ manifest: overclaimed, readCandidate: null }),
    /intended_publication\.quotations\.status.*must not claim approved/i,
    "an approved intent under a pending scope must be refused",
  );

  // Denied or expired scopes are never papered over by a stale intent either.
  const denied = preExtractionManifest(root, candidate);
  denied.candidates[0].authorization_scopes.quotation_publication = {
    ...pendingAuthorization("auth-quote-denied", candidate.id, candidate.path),
    status: "denied",
  };
  denied.intended_publication.quotations.status = "pending";
  assert.throws(
    () => validatePreExtraction({ manifest: denied, readCandidate: null }),
    /intended_publication\.quotations\.status.*must match/i,
    "a pending intent under a denied scope must be refused",
  );
  rmSync(root, { recursive: true, force: true });
});

test("verifyFinalizedSource binds the rerun to the book, not to the absolute path the book was frozen at", async () => {
  const { buildSource, verifyFinalizedSource } = await import("./build-source.mjs");
  const { cpSync } = await import("node:fs");
  const fixture = finalizedBookFixture();
  assert.equal(buildSource(fixture.book).stage, "finalized");
  // The same finalized book, verified from a second location. Only the location differs;
  // every byte the manifest binds is identical.
  const moved = realpathSync(mkdtempSync(join(tmpdir(), "build-source-moved-")));
  const movedBook = join(moved, "book");
  cpSync(fixture.book, movedBook, { recursive: true });
  let report;
  assert.doesNotThrow(
    () => { report = verifyFinalizedSource({ book: movedBook }); },
    "a finalized book must verify from any location with identical bytes",
  );
  assert.equal(report.rebuiltIdentical, true);
  rmSync(moved, { recursive: true, force: true });
  rmSync(fixture.root, { recursive: true, force: true });
});
