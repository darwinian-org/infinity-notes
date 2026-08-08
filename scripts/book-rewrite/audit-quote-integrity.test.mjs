import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

import { auditBook } from "./audit-quote-integrity.mjs";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureRoot = path.join(scriptsDir, "fixtures", "quote-integrity");
const auditor = path.join(scriptsDir, "audit-quote-integrity.mjs");

function audit(fixture, options = {}) {
  return auditBook({ bookDir: path.join(fixtureRoot, fixture), ...options });
}

function issueCodes(report) {
  return report.issues.map((issue) => issue.code);
}

test("warns when an English quotation is an orphaned five-word fragment", () => {
  const report = audit("orphaned-fragment");

  assert.ok(issueCodes(report).includes("short-english-quote"));
  assert.ok(issueCodes(report).includes("incomplete-excerpt-risk"));
  assert.equal(report.hardFailures.length, 0);
});

test("warns when a Sapiens-shaped citation repeats the setup", () => {
  const report = audit("duplicated-citation");
  const duplicate = report.issues.find((issue) => issue.code === "citation-duplicates-setup");

  assert.ok(duplicate, JSON.stringify(report.issues, null, 2));
  assert.equal(duplicate.severity, "warning");
});

test("fails a source quotation that has no reader-facing attribution", () => {
  const report = audit("missing-attribution");

  assert.ok(issueCodes(report).includes("missing-attribution"));
  assert.equal(report.hardFailures.length, 1);
});

test("fails translation provenance placed inside the visual quotation", () => {
  const report = audit("translation-provenance-in-quote");

  assert.ok(issueCodes(report).includes("provenance-in-quote"));
  assert.equal(report.hardFailures.length, 1);
});

test("accepts reviewed Korean terms, formulae, titles, and aphorisms", () => {
  const report = audit("reviewed-short-excerpts", { release: true });

  assert.equal(report.hardFailures.length, 0, JSON.stringify(report.issues, null, 2));
  assert.equal(report.unresolvedWarnings.length, 0, JSON.stringify(report.issues, null, 2));
  assert.equal(report.exitCode, 0);
});

test("returns a non-zero release result for an unreviewed warning", () => {
  const result = spawnSync(process.execPath, [auditor, "--release", path.join(fixtureRoot, "orphaned-fragment")], {
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /short-english-quote/);
});

test("package release command accepts a book directory after pnpm's argument separator", () => {
  const result = spawnSync("pnpm", ["audit:quotes", "--", path.join(fixtureRoot, "reviewed-short-excerpts")], {
    cwd: path.resolve(scriptsDir, "..", ".."),
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr);
});
