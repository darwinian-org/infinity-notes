// ABOUTME: Tests the shared stable-pointer digest and the wave planner's use of it.
// ABOUTME: A pointer carrying book_index must hash the same way the Worker hashes it, or every lock acquire 409s.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildReleasePlan } from "./release-wave.mjs";
import { stablePointer, stablePointerSha256 } from "./stable-pointer.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const fixtureBook = () => {
  const root = mkdtempSync(join(tmpdir(), "stable-pointer-fixture-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  mkdirSync(join(root, "book-build"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n\nOriginal body.\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture","title":"Original"}\n');
  writeFileSync(join(root, "book-build", "image-manifest.json"), '{"schema_version":1,"files":[]}\n');
  return root;
};

// Deliberately non-alphabetical key order with the index in the middle: the
// Worker does not canonicalize, so neither may the helper or the planner.
const pointerWithIndex = {
  schema_version: 1,
  layers: [{ release_id: "r-1", prefix: "infinity-notes/releases/r-1/books", manifest_sha256: "a".repeat(64) }],
  book_index: { fixture: "infinity-notes/releases/r-1/books" },
  base_prefix: "infinity-notes/books",
};

const planFor = (root, activePointer) =>
  buildReleasePlan(
    {
      schema_version: 1,
      release_id: "fixture-release",
      target_prefix: "infinity-notes/releases/fixture-release/books",
      frontend_commit: "a".repeat(40),
      release_type: "addition",
      curated_catalog_ids: ["fixture"],
      books: [{ id: "fixture", directory: root }],
      source_provenance: { kind: "walgit", slug: "fixture", sha: "c".repeat(40), packet_sha256: "d".repeat(64) },
    },
    { activePointer, activePointerEtag: "pointer-etag-v1", activeCatalogIds: [], activeCatalogBooks: [], targetInventory: [] },
  );

test("stablePointer strips book_index and preserves the order of every other key", () => {
  const stripped = stablePointer(pointerWithIndex);
  assert.deepEqual(Object.keys(stripped), ["schema_version", "layers", "base_prefix"]);
  assert.equal(stablePointer(null), null);
  assert.equal(stablePointer("not-a-pointer"), null);
});

test("stablePointerSha256 is the sha256 of JSON.stringify of the stripped pointer, byte for byte", () => {
  const { book_index: _index, ...without } = pointerWithIndex;
  assert.equal(stablePointerSha256(pointerWithIndex), sha256(JSON.stringify(without)));
  assert.equal(stablePointerSha256(pointerWithIndex), stablePointerSha256(without));
});

test("the wave planner binds pointer_before to the stable pointer, not the full one", () => {
  const root = fixtureBook();
  const plan = planFor(root, pointerWithIndex);
  assert.equal(plan.pointerBeforeSha256, stablePointerSha256(pointerWithIndex));
  // The full-pointer digest is the latent 409; it must not be what the lock binds.
  assert.notEqual(plan.pointerBeforeSha256, sha256(JSON.stringify(pointerWithIndex)));
});

test("a pointer without book_index plans to the same digest as today", () => {
  const root = fixtureBook();
  const plain = { schema_version: 1, base_prefix: "infinity-notes/books", layers: [] };
  const plan = planFor(root, plain);
  assert.equal(plan.pointerBeforeSha256, sha256(JSON.stringify(plain)));
});
