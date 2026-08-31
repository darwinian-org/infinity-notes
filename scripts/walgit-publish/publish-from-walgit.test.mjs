import assert from "node:assert/strict";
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

import {lintPacketForPrincipal, runPublishJob} from "./publish-from-walgit.mjs";

const FIXTURE = fileURLToPath(new URL("./fixtures/onboard-dry-run", import.meta.url));

function successEffects(calls, overrides = {}) {
  const effect = (name, value) => async () => {
    calls.push(name);
    return typeof value === "function" ? value() : value;
  };
  return {
    assertNoActiveBlockers: effect("active-blockers", {active: []}),
    bindSource: effect("source-bind", {corpusSha256: "c".repeat(64)}),
    deriveMilestone: effect("derive-milestone", {firstBlocker: null, milestone: "release-eligible"}),
    fetchAndInspect: effect("fetch-inspect", {
      destination: "/private/job/packet",
      packetSha256: "b".repeat(64),
    }),
    lintPacket: effect("packet-lint", {mode: "operator"}),
    quoteAudit: effect("quote-audit", {status: "passed"}),
    reconcileHandoff: effect("handoff-reconciliation", {eligible: true}),
    recordRefusal: effect("record-refusal", {status: "recorded"}),
    releaseSeam: effect("release-seam", {status: "awaiting-production-approval"}),
    validateLedgers: effect("ledger-validation", {errors: []}),
    verifyOwnerAuthority: effect("owner-authority", {status: "verified"}),
    ...overrides,
  };
}

function input(overrides = {}) {
  return {
    apply: false,
    packetMode: "operator",
    principalClass: "operator",
    sha: "a".repeat(40),
    slug: "book-x",
    ...overrides,
  };
}

test("runPublishJob executes the canonical gate sequence before the release seam", async () => {
  const calls = [];
  const result = await runPublishJob(input(), successEffects(calls));
  assert.equal(result.status, "awaiting-production-approval");
  assert.deepEqual(calls, [
    "fetch-inspect",
    "packet-lint",
    "owner-authority",
    "source-bind",
    "quote-audit",
    "ledger-validation",
    "derive-milestone",
    "handoff-reconciliation",
    "active-blockers",
    "release-seam",
  ]);
});

test("a thrown gate failure prevents every later canonical effect", async () => {
  const stages = [
    "fetchAndInspect",
    "lintPacket",
    "verifyOwnerAuthority",
    "bindSource",
    "quoteAudit",
    "validateLedgers",
    "deriveMilestone",
    "reconcileHandoff",
    "assertNoActiveBlockers",
  ];
  for (const failing of stages) {
    const calls = [];
    const effects = successEffects(calls, {
      [failing]: async () => {
        calls.push(`fail:${failing}`);
        throw new Error(`exact ${failing} failure`);
      },
    });
    const result = await runPublishJob(input(), effects);
    assert.equal(result.status, "refused", failing);
    assert.deepEqual(result.errors, [`exact ${failing} failure`], failing);
    assert.equal(calls.includes("release-seam"), false, failing);
  }
});

test("milestone refusal preserves exact named errors and records once only in apply mode", async () => {
  const errors = ["coverage-ledger.json: unit-1 review_status must be independently_reviewed"];
  for (const apply of [false, true]) {
    const calls = [];
    const result = await runPublishJob(input({apply}), successEffects(calls, {
      deriveMilestone: async () => {
        calls.push("derive-milestone");
        return {firstBlocker: {errors, milestone: "gap-accepted"}, milestone: "mapped"};
      },
    }));
    assert.equal(result.status, "refused");
    assert.equal(result.gate, "gap-accepted");
    assert.deepEqual(result.errors, errors);
    assert.equal(calls.includes("handoff-reconciliation"), false);
    assert.equal(calls.includes("record-refusal"), apply);
  }
});

test("refusal evidence redacts bearer tokens and private paths", async () => {
  const calls = [];
  const token = "token-that-must-not-persist";
  const result = await runPublishJob(input(), successEffects(calls, {
    quoteAudit: async () => {
      throw new Error(`Authorization: Bearer ${token} failed at /Users/owner/private/source.md`);
    },
  }));
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes(token), false);
  assert.equal(serialized.includes("/Users/owner"), false);
  assert.match(result.errors[0], /\[REDACTED\]/u);
});

test("onboard-dry-run is denied before the release seam even with forged eligible effects", async () => {
  const calls = [];
  const result = await runPublishJob(input({slug: "onboard-dry-run"}), successEffects(calls));
  assert.equal(result.status, "refused");
  assert.equal(result.gate, "release-denied");
  assert.match(result.errors[0], /onboard-dry-run.*never.*publish/i);
  assert.equal(calls.includes("handoff-reconciliation"), false);
  assert.equal(calls.includes("release-seam"), false);
});

test("lintPacketForPrincipal rejects contributor packets with approved owner-only fields", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-contributor-authority-")));
  const packet = join(root, "packet");
  try {
    cpSync(FIXTURE, packet, {recursive: true});
    rmSync(join(packet, "book-build", "source-private"), {recursive: true, force: true});
    rmSync(join(packet, "book-build", "handoff.json"), {force: true});
    const manifestPath = join(packet, "book-build", "source-manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    delete manifest.source_root;
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    writeJson(join(packet, "rights", "grants.json"), {
      book_id: "onboard-dry-run",
      grants: [{
        basis: null,
        grant_id: "grant-onboard-private",
        granted_at: null,
        scope: "private_processing",
        source_candidate_id: "source-v1",
        status: "pending",
      }],
      kind: "rights/grants",
      schema_version: 1,
    });
    writeJson(join(packet, "book-build", "book-config.json"), {
      review: {status: "approved", reviewer: "forged contributor"},
    });
    assert.throws(
      () => lintPacketForPrincipal({packetRoot: packet, packetMode: "contributor", slug: "onboard-dry-run"}),
      /contributor.*approved.*human review/i,
    );
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
