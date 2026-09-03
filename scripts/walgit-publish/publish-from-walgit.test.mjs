import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  readdirSync,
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
import * as contributorProof from "./contributor-proof.mjs";
import {seedSourceCacheFromOperator} from "./source-cache.mjs";

const FIXTURE = fileURLToPath(new URL("./fixtures/onboard-dry-run", import.meta.url));
const CONTRIBUTOR_PROOF_CLI = fileURLToPath(new URL("./contributor-proof.mjs", import.meta.url));

function canonicalPacketDigest(root) {
  const files = [];
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) walk(absolute, path);
      else if (entry.isFile()) files.push({bytes: readFileSync(absolute), path});
    }
  };
  walk(root);
  const hash = createHash("sha256");
  for (const file of files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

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

test("contributor mode deterministically records owner-evidence-missing before source binding", async () => {
  const calls = [];
  const result = await runPublishJob(input({
    apply: true,
    packetMode: "contributor",
    principalClass: "contributor",
  }), successEffects(calls, {
    bindSource: async () => {
      calls.push("unexpected-source-bind");
      return {corpusSha256: "c".repeat(64)};
    },
    deriveMilestone: async () => {
      calls.push("unexpected-eligible");
      return {firstBlocker: null, milestone: "release-eligible"};
    },
  }));
  assert.equal(result.status, "refused");
  assert.equal(result.gate, "owner-evidence-missing");
  assert.deepEqual(result.errors, [
    "contributor packet requires private owner evidence before source binding",
  ]);
  assert.deepEqual(calls, [
    "fetch-inspect",
    "packet-lint",
    "owner-authority",
    "record-refusal",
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

test("the default contributor stack crosses a real temporary checkout before owner refusal", async () => {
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
    assert.equal(result.gate, "owner-evidence-missing");
    assert.deepEqual(result.errors, [
      "contributor packet requires private owner evidence before source binding",
    ]);
    assert.equal(result.errors.some((error) => /canonical directory|source cache/iu.test(error)), false);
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

test("contributor proof preflight emits only a path-free digest for a new non-catalog slug", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-contributor-proof-")));
  const packet = join(root, "packet");
  const catalog = join(root, "catalog.json");
  const inventory = join(root, "inventory.json");
  cpSync(FIXTURE, packet, {recursive: true});
  rmSync(join(packet, "book-build", "source-private"), {recursive: true, force: true});
  rmSync(join(packet, "book-build", "handoff.json"), {force: true});
  rmSync(join(packet, "book-build", "image-manifest.json"), {force: true});
  rmSync(join(packet, "image-manifest.json"), {force: true});
  const meta = JSON.parse(readFileSync(join(packet, "meta.json"), "utf8"));
  meta.id = "proof-book";
  writeJson(join(packet, "meta.json"), meta);
  const manifest = JSON.parse(readFileSync(join(packet, "book-build", "source-manifest.json"), "utf8"));
  manifest.presentation_id = "proof-book";
  delete manifest.source_root;
  manifest.candidates[0].path = "source-v1.md";
  for (const scope of Object.values(manifest.candidates[0].authorization_scopes)) {
    if (scope && typeof scope === "object") scope.candidate_path = "source-v1.md";
  }
  writeJson(join(packet, "book-build", "source-manifest.json"), manifest);
  writeJson(join(packet, "rights", "grants.json"), {
    book_id: "proof-book",
    grants: [{
      basis: null,
      grant_id: "proof-private-processing",
      granted_at: null,
      scope: "private_processing",
      source_candidate_id: manifest.candidates[0].id,
      status: "pending",
    }],
    kind: "rights/grants",
    schema_version: 1,
  });
  writeJson(catalog, {catalog_ids: ["live-book"]});
  writeJson(inventory, {entries: [{class: "already-staged", id: "live-book"}]});
  try {
    const result = spawnSync(process.execPath, [
      CONTRIBUTOR_PROOF_CLI,
      "--packet", packet,
      "--slug", "proof-book",
      "--catalog", catalog,
      "--inventory", inventory,
    ], {encoding: "utf8"});
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(output), ["file_count", "packet_sha256", "slug", "status", "total_bytes"]);
    assert.equal(output.slug, "proof-book");
    assert.equal(output.status, "ready-for-owner-approved-push");
    assert.match(output.packet_sha256, /^[a-f0-9]{64}$/u);
    assert.equal(JSON.stringify(output).includes(root), false);

    meta.id = "live-book";
    writeJson(join(packet, "meta.json"), meta);
    const denied = spawnSync(process.execPath, [
      CONTRIBUTOR_PROOF_CLI,
      "--packet", packet,
      "--slug", "live-book",
      "--catalog", catalog,
      "--inventory", inventory,
    ], {encoding: "utf8"});
    assert.notEqual(denied.status, 0);
    assert.match(denied.stderr, /live catalog|already staged/iu);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test("creates an assetless proof packet without mutating the canonical workspace", () => {
  assert.equal(typeof contributorProof.createContributorPacket, "function");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-contributor-packet-")));
  const workspace = join(root, "workspace");
  const output = join(root, "packet");
  cpSync(FIXTURE, workspace, {recursive: true});
  const meta = JSON.parse(readFileSync(join(workspace, "meta.json"), "utf8"));
  meta.id = "proof-book";
  writeJson(join(workspace, "meta.json"), meta);
  const manifestPath = join(workspace, "book-build", "source-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.presentation_id = "proof-book";
  writeJson(manifestPath, manifest);
  const before = readFileSync(manifestPath);
  try {
    const result = contributorProof.createContributorPacket({
      apply: true,
      out: output,
      slug: "proof-book",
      workspace,
    });
    assert.equal(result.status, "written");
    assert.match(result.packet_sha256, /^[a-f0-9]{64}$/u);
    assert.equal(result.packet_sha256, canonicalPacketDigest(output));
    assert.equal(readFileSync(manifestPath).equals(before), true);
    assert.equal(existsSync(join(output, "book-build", "source-private")), false);
    assert.equal(existsSync(join(output, "assets")), false);
    assert.equal(existsSync(join(output, "book-build", "handoff.json")), false);
    assert.equal(JSON.stringify(JSON.parse(readFileSync(
      join(output, "book-build", "source-manifest.json"), "utf8",
    ))).includes(root), false);
    const local = contributorProof.inspectContributorProof({
      catalog: {catalog_ids: []},
      inventory: {entries: []},
      packet: output,
      slug: "proof-book",
    });
    assert.equal(local.packet_sha256, result.packet_sha256);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

test("packetInventory is the single canonical packet digest shared by intake, staging, and custody", async () => {
  const {packetInventory} = await import("./packet-inventory.mjs");
  const built = packetInventory(FIXTURE);
  assert.equal(built.packetSha256, canonicalPacketDigest(FIXTURE));
  assert.deepEqual(built.files.map((file) => file.path), [...built.files.map((file) => file.path)].sort());
  assert.ok(built.files.every((file) => /^[a-f0-9]{64}$/.test(file.sha256) && Number.isInteger(file.bytes)));
});
