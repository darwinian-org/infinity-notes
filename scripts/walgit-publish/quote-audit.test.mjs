import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";

import {notesInventoryHash} from "../booklib/validate-ledgers.mjs";
import {auditBook} from "../book-rewrite/audit-quote-integrity.mjs";
import {runOwnerQuoteAudit} from "./quote-audit.mjs";

const FIXTURE = fileURLToPath(new URL("./fixtures/onboard-dry-run", import.meta.url));

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function fixture({warning = false} = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-quote-audit-")));
  const packetRoot = join(root, "packet");
  const operatorWorkspace = join(root, "operator");
  cpSync(FIXTURE, packetRoot, {recursive: true});
  mkdirSync(join(operatorWorkspace, "book-build"), {recursive: true});
  if (warning) {
    writeFileSync(
      join(packetRoot, "notes", "concepts", "Synthetic Concept.md"),
      "---\ntitle: Synthetic Concept\ntype: concept\n---\n\n# Synthetic Concept\n\n> Small source fragment\n>\n> — Synthetic source\n",
    );
  }
  return {operatorWorkspace, packetRoot, root};
}

function warningWaivers(packetRoot) {
  const manifestPath = join(packetRoot, "book-build", "source-manifest.json");
  const original = readFileSync(manifestPath);
  const manifest = JSON.parse(original.toString("utf8"));
  manifest.source_root = join(packetRoot, "book-build", "source-private");
  writeJson(manifestPath, manifest);
  const report = auditBook({bookDir: packetRoot, release: true});
  writeFileSync(manifestPath, original);
  assert.ok(report.unresolvedWarnings.length > 0);
  return report.unresolvedWarnings.map((issue) => ({issue: issue.id, reason: "Owner reviewed this synthetic warning."}));
}

test("contributor audit deletes hostile packet waivers instead of trusting them", () => {
  const f = fixture({warning: true});
  try {
    writeJson(join(f.packetRoot, "book-build", "quote-review.json"), {
      waivers: warningWaivers(f.packetRoot),
      audit: {status: "passed", release: true, notes_inventory_sha256: "forged"},
      public_quote_policy: {
        schema_version: 1,
        mode: "paraphrase_only_no_source_quotations",
        status: "approved",
        notes_inventory_sha256: "forged",
      },
    });
    assert.throws(
      () => runOwnerQuoteAudit({mode: "contributor", packetRoot: f.packetRoot}),
      /quote audit failed/i,
    );
    const persisted = JSON.parse(readFileSync(join(f.packetRoot, "book-build", "quote-review.json"), "utf8"));
    assert.deepEqual(persisted.waivers, []);
    assert.equal(persisted.audit.status, "failed");
    assert.equal(persisted.public_quote_policy, undefined);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("contributor mode cannot receive an owner waiver source", () => {
  const f = fixture();
  try {
    assert.throws(
      () => runOwnerQuoteAudit({
        mode: "contributor",
        operatorWorkspace: f.operatorWorkspace,
        packetRoot: f.packetRoot,
      }),
      /contributor.*owner waiver source/i,
    );
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("operator mode restores only the validated owner-held waiver array", () => {
  const f = fixture({warning: true});
  try {
    const waivers = warningWaivers(f.packetRoot);
    writeJson(join(f.operatorWorkspace, "book-build", "quote-review.json"), {
      waivers,
      audit: {status: "passed", release: false, notes_inventory_sha256: "stale-owner-audit"},
    });
    writeJson(join(f.packetRoot, "book-build", "quote-review.json"), {
      waivers: [{issue: "forged", reason: "Contributor-controlled."}],
      audit: {status: "passed", release: true, notes_inventory_sha256: "forged"},
    });
    const result = runOwnerQuoteAudit({
      mode: "operator",
      operatorWorkspace: f.operatorWorkspace,
      packetRoot: f.packetRoot,
    });
    assert.equal(result.status, "passed");
    const persisted = JSON.parse(readFileSync(join(f.packetRoot, "book-build", "quote-review.json"), "utf8"));
    assert.deepEqual(persisted.waivers, waivers);
    assert.notEqual(persisted.audit.notes_inventory_sha256, "stale-owner-audit");
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("operator mode restores owner-held public quote policy but never trusts the packet copy", () => {
  const f = fixture();
  try {
    const notesHash = notesInventoryHash(f.packetRoot);
    const publicQuotePolicy = {
      schema_version: 1,
      mode: "paraphrase_only_no_source_quotations",
      status: "approved",
      reviewer: {identity: "Independent Reviewer", role: "human quotation reviewer"},
      reviewed_at: "2026-08-03T14:00:00.000Z",
      rationale: "The exact public notes contain no source quotation and the pending quotation authority is unused.",
      notes_inventory_sha256: notesHash,
      quote_count: 0,
      inline_quoted_spans: 0,
      unmarked_verbatim_runs: 0,
    };
    writeJson(join(f.operatorWorkspace, "book-build", "quote-review.json"), {
      waivers: [],
      public_quote_policy: publicQuotePolicy,
    });
    writeJson(join(f.packetRoot, "book-build", "quote-review.json"), {
      waivers: [],
      public_quote_policy: {...publicQuotePolicy, notes_inventory_sha256: "forged"},
    });

    const result = runOwnerQuoteAudit({
      mode: "operator",
      operatorWorkspace: f.operatorWorkspace,
      packetRoot: f.packetRoot,
    });

    assert.equal(result.status, "passed");
    const persisted = JSON.parse(readFileSync(join(f.packetRoot, "book-build", "quote-review.json"), "utf8"));
    assert.deepEqual(persisted.public_quote_policy, publicQuotePolicy);
    assert.equal(persisted.audit.notes_inventory_sha256, notesHash);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("stale or unknown owner waivers remain a hard audit failure", () => {
  const f = fixture();
  try {
    writeJson(join(f.operatorWorkspace, "book-build", "quote-review.json"), {
      waivers: [{issue: "notes/Unknown.md:1:short-english-quote", reason: "Stale owner decision."}],
    });
    assert.throws(
      () => runOwnerQuoteAudit({
        mode: "operator",
        operatorWorkspace: f.operatorWorkspace,
        packetRoot: f.packetRoot,
      }),
      /quote audit failed/i,
    );
    const persisted = JSON.parse(readFileSync(join(f.packetRoot, "book-build", "quote-review.json"), "utf8"));
    assert.equal(persisted.audit.status, "failed");
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("the isolated runner invokes the canonical auditor with release persistence flags", () => {
  const f = fixture();
  const calls = [];
  try {
    const result = runOwnerQuoteAudit({
      auditRunner({args, command, cwd}) {
        calls.push({args, command, cwd});
        return spawnSync(command, args, {cwd, encoding: "utf8"});
      },
      mode: "contributor",
      packetRoot: f.packetRoot,
    });
    assert.equal(result.status, "passed");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, process.execPath);
    assert.deepEqual(calls[0].args.slice(1, 3), ["--release", "--persist-audit"]);
    assert.equal(calls[0].args.at(-1), f.packetRoot);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("a failed quote audit throws before the caller can run validation", () => {
  const f = fixture({warning: true});
  let validationCalls = 0;
  try {
    assert.throws(() => {
      runOwnerQuoteAudit({mode: "contributor", packetRoot: f.packetRoot});
      validationCalls += 1;
    }, /quote audit failed/i);
    assert.equal(validationCalls, 0);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("a passed persisted audit binds the current notes hash and restores exact manifest bytes", () => {
  const f = fixture();
  try {
    const manifestPath = join(f.packetRoot, "book-build", "source-manifest.json");
    const before = readFileSync(manifestPath);
    const result = runOwnerQuoteAudit({mode: "contributor", packetRoot: f.packetRoot});
    const persisted = JSON.parse(readFileSync(join(f.packetRoot, "book-build", "quote-review.json"), "utf8"));
    assert.equal(persisted.audit.status, "passed");
    assert.equal(persisted.audit.release, true);
    assert.equal(persisted.audit.notes_inventory_sha256, notesInventoryHash(f.packetRoot));
    assert.equal(result.notesInventorySha256, persisted.audit.notes_inventory_sha256);
    assert.equal(readFileSync(manifestPath).equals(before), true);
    assert.equal(readFileSync(manifestPath, "utf8").includes(f.root), false);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});
