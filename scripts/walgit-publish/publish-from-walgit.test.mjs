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

import {
  lintPacketForPrincipal,
  createDefaultEffects,
  runPublishJob,
  tokenSourceFromEnvironment,
} from "./publish-from-walgit.mjs";
import {seedSourceCacheFromOperator} from "./source-cache.mjs";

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

test("the default fetch effect passes captured CLI input to the secure transport", async () => {
  const observed = [];
  const effects = createDefaultEffects(input({
    baseUrl: "https://walgit.example/books",
    tokenSource: async () => "secret",
  }), {
    async fetchAndMaterializePacket(options) {
      observed.push(options);
      mkdirSync(options.destination, {recursive: true});
      writeFileSync(join(options.destination, "packet.txt"), "packet\n");
      return {destination: options.destination, fileCount: 1, totalBytes: 7};
    },
  });
  const result = await effects.fetchAndInspect({input: {baseUrl: "wrong-wrapper-value"}});
  try {
    assert.equal(observed[0].baseUrl, "https://walgit.example/books");
    assert.equal(observed[0].sha, "a".repeat(40));
    assert.equal(observed[0].slug, "book-x");
    assert.equal(result.packetSha256.length, 64);
  } finally {
    effects.cleanup({packet: result});
  }
});

test("the default stack crosses a real temporary checkout into source binding", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-default-stack-")));
  const cacheRoot = join(root, "source-cache");
  const sourceManifest = JSON.parse(readFileSync(join(FIXTURE, "book-build", "source-manifest.json"), "utf8"));
  seedSourceCacheFromOperator({
    cacheRoot,
    manifest: sourceManifest,
    sourceRoot: join(FIXTURE, "book-build", "source-private"),
  });
  const jobInput = input({
    baseUrl: "https://walgit.example/books",
    cacheRoot,
    packetMode: "contributor",
    principalClass: "contributor",
    runtimeRoot: join(root, "bookops"),
    slug: "onboard-dry-run",
    tokenSource: async () => "secret",
  });
  const effects = createDefaultEffects(jobInput, {
    async fetchAndMaterializePacket(options) {
      cpSync(FIXTURE, options.destination, {recursive: true});
      rmSync(join(options.destination, "book-build", "source-private"), {recursive: true, force: true});
      rmSync(join(options.destination, "book-build", "handoff.json"), {force: true});
      const manifestPath = join(options.destination, "book-build", "source-manifest.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      delete manifest.source_root;
      writeJson(manifestPath, manifest);
      writeJson(join(options.destination, "rights", "grants.json"), {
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
      return {destination: options.destination, fileCount: 9, totalBytes: 1};
    },
  });
  try {
    const result = await runPublishJob(jobInput, effects);
    assert.equal(result.status, "refused");
    assert.equal(result.gate, "gap-accepted");
    assert.deepEqual(result.errors, [
      "coverage-ledger.json: unit-1 review_status must be independently_reviewed",
    ]);
    assert.equal(result.errors.some((error) => /canonical directory|source-bind/iu.test(error)), false);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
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

test("environment token sources resolve without placing the secret in configuration output", async () => {
  const token = "runtime-secret-value";
  const source = tokenSourceFromEnvironment("WALGIT_TOKEN_TEST", {WALGIT_TOKEN_TEST: token});
  assert.equal(await source(), token);
  assert.equal(JSON.stringify({tokenEnv: "WALGIT_TOKEN_TEST"}).includes(token), false);
  assert.throws(() => tokenSourceFromEnvironment("../../TOKEN", {}), /variable name is invalid/i);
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
