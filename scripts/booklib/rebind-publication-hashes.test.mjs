import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {notesInventoryHash} from "./validate-ledgers.mjs";
import {rebindPublicationHashes} from "./rebind-publication-hashes.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "publication-rebind-"));
  const book = join(root, "examples", "book-x");
  const build = join(book, "book-build");
  const sections = join(build, "sections");
  const notes = join(book, "notes");
  const assets = join(book, "assets");
  mkdirSync(sections, {recursive: true});
  mkdirSync(notes, {recursive: true});
  mkdirSync(assets, {recursive: true});
  writeFileSync(join(notes, "Welcome.md"), "# Welcome\n");
  writeFileSync(join(sections, "records.json"), json({concepts: [], threads: []}));
  const asset = Buffer.from("exact-cover-bytes");
  writeFileSync(join(assets, "cover.jpg"), asset);

  const oldSource = {
    schema_version: 2,
    stage: "finalized",
    presentation_id: "book-x",
    corpus_sha256: "c".repeat(64),
    candidates: [{
      id: "source-v1",
      authorization_scopes: {
        source_visual_publication: {
          status: "pending",
          evidence_basis: null,
          evidence_reference: null,
          reviewer: null,
          confirmed_at: null,
          permitted_scope: null,
          constraints: null,
          expires_at: null,
        },
      },
    }],
    files: [{source_unit_id: "unit-1", path: "unit.md", candidate_id: "source-v1"}],
    intended_publication: {
      source_visuals: {authorization_scope: "source_visual_publication", status: "pending"},
    },
  };
  const newSource = structuredClone(oldSource);
  Object.assign(newSource.candidates[0].authorization_scopes.source_visual_publication, {
    status: "approved",
    evidence_basis: "documented_lawful_copy_user_or_organization_attestation",
    evidence_reference: "conversation://rights-confirmation",
    reviewer: {identity: "Owner", role: "rights authorizer"},
    confirmed_at: "2026-09-01T00:00:00.000Z",
    permitted_scope: ["source_visual_publication"],
    constraints: ["Cover only"],
    review_at: "2027-09-01T00:00:00.000Z",
  });
  newSource.intended_publication.source_visuals.status = "approved";
  writeFileSync(join(build, "source-manifest.json"), json(newSource));
  const oldSourceHash = sha256(json(oldSource));

  const oldImage = {schema_version: 1, asset_root: assets, files: [{
    path: "cover.jpg", sha256: sha256(asset), bytes: asset.length, mime: "image/jpeg",
    width: 1, height: 1, provenance: "Exact source cover", rights: "Cover only", publishable: true,
  }]};
  const newImage = structuredClone(oldImage);
  Object.assign(newImage.files[0], {
    publication_kind: "source_visual",
    authorization_scope: "source_visual_publication",
    source_candidate_id: "source-v1",
  });
  writeFileSync(join(book, "image-manifest.json"), json(newImage));
  writeFileSync(join(build, "image-manifest.json"), json(newImage));
  const oldImageHash = sha256(json(oldImage));

  const recordNames = ["source-unit-map", "coverage-ledger", "claim-ledger", "thread-skeleton"];
  for (const name of recordNames) writeFileSync(join(build, `${name}.json`), json({
    schema_version: 1,
    source_manifest_sha256: oldSourceHash,
    source_fingerprint: oldSource.corpus_sha256,
  }));
  writeFileSync(join(build, "visual-inventory.json"), json({
    schema_version: 1,
    source_manifest_sha256: oldSourceHash,
    image_manifest_sha256: oldImageHash,
    source_fingerprint: oldSource.corpus_sha256,
    units: [], candidates: [],
  }));
  const oldApproval = {
    status: "approved",
    reviewer: {identity: "Reviewer", role: "editor"},
    reviewed_at: "2026-08-01T00:00:00.000Z",
    rationale: "Reviewed baseline",
    reviewed_artifact_hashes: Object.fromEntries([
      "source_manifest", "source_unit_map", "coverage_ledger", "claim_ledger",
      "thread_skeleton", "visual_inventory", "image_manifest", "profile_fingerprint",
    ].map((key) => [key, "a".repeat(64)])),
  };
  writeFileSync(join(build, "book-profile.json"), json({
    schema_version: 1,
    source_manifest_sha256: oldSourceHash,
    image_manifest_sha256: oldImageHash,
    source_fingerprint: oldSource.corpus_sha256,
    generated_at: "2026-08-01T00:00:00.000Z",
    profile_fingerprint: "p".repeat(64).replaceAll("p", "b"),
    editorial_approval: oldApproval,
    independent_approval: structuredClone(oldApproval),
  }));

  const sectionBytes = readFileSync(join(sections, "records.json"));
  const sectionHash = createHash("sha256")
    .update("records.json").update("\0").update(sectionBytes).update("\0").digest("hex");
  const checkpoint = join(root, "checkpoint");
  const checkpointFiles = join(checkpoint, "files");
  mkdirSync(checkpointFiles, {recursive: true});
  writeFileSync(join(checkpointFiles, "book-build__source-manifest.json"), json(oldSource));
  writeFileSync(join(checkpointFiles, "image-manifest.json"), json(oldImage));
  const manifest = {
    kind: "publication-authority-rebind-baseline",
    notes_inventory_sha256: notesInventoryHash(book),
    section_records_sha256: sectionHash,
  };
  writeFileSync(join(checkpoint, "manifest.json"), json(manifest));
  return {book, checkpoint: join(checkpoint, "manifest.json"), root};
}

test("dry-run proves the bounded rights delta without writing", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive: true, force: true}));
  const before = readFileSync(join(f.book, "book-build", "book-profile.json"));
  const result = rebindPublicationHashes({apply: false, baselineManifest: f.checkpoint, book: f.book});
  assert.equal(result.status, "dry-run");
  assert.deepEqual(result.changed_bindings, ["source_manifest", "image_manifest"]);
  assert.equal(result.notes_unchanged, true);
  assert.equal(result.sections_unchanged, true);
  assert.equal(readFileSync(join(f.book, "book-build", "book-profile.json")).equals(before), true);
});

test("apply rebinds only dependencies and leaves approvals pending", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive: true, force: true}));
  const result = rebindPublicationHashes({apply: true, baselineManifest: f.checkpoint, book: f.book});
  assert.equal(result.status, "written");
  const profile = JSON.parse(readFileSync(join(f.book, "book-build", "book-profile.json")));
  const visual = JSON.parse(readFileSync(join(f.book, "book-build", "visual-inventory.json")));
  const sourceHash = sha256(readFileSync(join(f.book, "book-build", "source-manifest.json")));
  const imageHash = sha256(readFileSync(join(f.book, "image-manifest.json")));
  assert.equal(profile.source_manifest_sha256, sourceHash);
  assert.equal(profile.image_manifest_sha256, imageHash);
  assert.equal(visual.source_manifest_sha256, sourceHash);
  assert.equal(visual.image_manifest_sha256, imageHash);
  assert.equal(profile.editorial_approval.status, "pending");
  assert.equal(profile.independent_approval.status, "pending");
  assert.equal(result.notes_unchanged, true);
  assert.equal(result.sections_unchanged, true);
});

test("rejects a semantic source delta outside the confirmed rights record", (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, {recursive: true, force: true}));
  const sourcePath = join(f.book, "book-build", "source-manifest.json");
  const source = JSON.parse(readFileSync(sourcePath));
  source.files[0].path = "different-unit.md";
  writeFileSync(sourcePath, json(source));
  assert.throws(
    () => rebindPublicationHashes({apply: false, baselineManifest: f.checkpoint, book: f.book}),
    /outside source_visual_publication authorization/i,
  );
});
