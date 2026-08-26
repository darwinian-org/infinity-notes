import assert from "node:assert/strict";
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {freezeVisuals} from "./freeze-visuals.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489", "hex");

function visualBook(status = "approved") {
  const root = mkdtempSync(join(tmpdir(), "freeze-visuals-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  const source = join(build, "source-private");
  mkdirSync(join(source, "images"), {recursive: true});
  mkdirSync(join(source, "pages"), {recursive: true});
  writeFileSync(join(source, "images", "figure.png"), PNG);
  writeFileSync(join(source, "pages", "page-001.png"), PNG);
  writeFileSync(join(source, "unit.md"), "# Private prose\n\n![Figure](images/figure.png)\n![Page](pages/page-001.png)\n");
  writeFileSync(join(build, "source-manifest.json"), `${JSON.stringify({
    schema_version: 2, stage: "finalized", presentation_id: "visual-book", source_root: source,
    corpus_sha256: "a".repeat(64),
    candidates: [{id: "source-a", authorization_scopes: {private_processing: {status}}}],
    files: [{source_unit_id: "unit-1", order: 1, path: "unit.md", classification: "substantive", candidate_id: "source-a"}],
  }, null, 2)}\n`);
  return {root, book, source};
}

test("freezes deterministic visual facts without source prose", () => {
  const f = visualBook();
  try {
    const first = freezeVisuals({bookRoot: f.book, generatedAt: "2026-08-23T00:00:00.000Z"});
    const second = freezeVisuals({bookRoot: f.book, generatedAt: "2026-08-23T00:00:00.000Z"});
    assert.deepEqual(second, first);
    assert.deepEqual(first.candidates.map((candidate) => candidate.candidate_type), ["embedded-asset", "pdf-page-render"]);
    assert.deepEqual(first.candidates.map((candidate) => candidate.source_unit_id), ["unit-1", "unit-1"]);
    assert.ok(first.candidates.every((candidate) => candidate.sha256 && candidate.mime === "image/png" && candidate.width === 1 && candidate.height === 1));
    assert.ok(first.candidates.every((candidate) => candidate.disposition_required === true));
    assert.doesNotMatch(JSON.stringify(first), /Private prose/);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test("checks private-processing authority before any assigned source read", () => {
  const f = visualBook("pending");
  rmSync(f.source, {recursive: true, force: true});
  try {
    assert.throws(() => freezeVisuals({bookRoot: f.book, generatedAt: "2026-08-23T00:00:00.000Z"}), /private.processing.*approved/i);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test("rejects image traversal outside the assigned private root", () => {
  const f = visualBook();
  try {
    writeFileSync(join(f.source, "unit.md"), "![escape](../../outside.png)\n");
    assert.throws(() => freezeVisuals({bookRoot: f.book, generatedAt: "2026-08-23T00:00:00.000Z"}), /unsafe|outside|traversal/i);
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});
