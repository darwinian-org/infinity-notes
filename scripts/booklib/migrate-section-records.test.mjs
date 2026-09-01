import assert from "node:assert/strict";
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {
  convertLegacySectionRecords,
  migrateSectionRecordFiles,
} from "./migrate-section-records.mjs";

const concepts = [{name: "Exact concept", definition: "Preserved byte-for-byte as a JSON value."}];
const threads = [{name: "Exact claim", claim: "The wrapper changes while this record does not."}];

test("wraps only the named legacy array and preserves every record", () => {
  assert.deepEqual(convertLegacySectionRecords({kind: "concepts", value: concepts}), {
    changed: true,
    value: {concepts, threads: []},
  });
  assert.deepEqual(convertLegacySectionRecords({kind: "threads", value: threads}), {
    changed: true,
    value: {concepts: [], threads},
  });
  assert.throws(
    () => convertLegacySectionRecords({kind: "concepts", value: "invalid"}),
    /array or current object envelope/i,
  );
});

test("dry-run is read-only, apply is lossless, and rerun is idempotent", (t) => {
  const root = mkdtempSync(join(tmpdir(), "section-record-migration-"));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const sections = join(root, "book-build", "sections");
  mkdirSync(sections, {recursive: true});
  const conceptPath = join(sections, "concepts.json");
  const threadPath = join(sections, "threads.json");
  writeFileSync(conceptPath, `${JSON.stringify(concepts, null, 2)}\n`);
  writeFileSync(threadPath, `${JSON.stringify(threads, null, 2)}\n`);

  const dryRun = migrateSectionRecordFiles({apply: false, book: root});
  assert.equal(dryRun.status, "dry-run");
  assert.equal(readFileSync(conceptPath, "utf8").trimStart().startsWith("["), true);

  const applied = migrateSectionRecordFiles({apply: true, book: root});
  assert.equal(applied.status, "written");
  assert.deepEqual(JSON.parse(readFileSync(conceptPath)), {concepts, threads: []});
  assert.deepEqual(JSON.parse(readFileSync(threadPath)), {concepts: [], threads});
  for (const file of applied.files) assert.equal(file.record_sha256_before, file.record_sha256_after);

  const rerun = migrateSectionRecordFiles({apply: true, book: root});
  assert.equal(rerun.status, "unchanged");
});
