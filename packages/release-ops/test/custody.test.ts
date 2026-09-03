// ABOUTME: Tests for custody — from an approved packet dossier to the exact bytes and identity a release binds (I352 T6).
// ABOUTME: Proves the gated packet is the built packet, evidence digests are bound, and the identity survives a re-fetch.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateReleaseRecord } from "../src/contracts.ts";
import { workerPlanSha256 } from "../src/client.ts";
import {
  deleteCheckout,
  materializeApprovedPacket,
  packetEvidence,
  planFromCustody,
  releaseIdentity,
} from "../src/custody.ts";
import { packetInventory } from "../../../scripts/walgit-publish/packet-inventory.mjs";

const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const SLUG = "bayesians-versus-frequentists";
const SHA = "c".repeat(40);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x80, 0xfe]);

const makePacket = (withAsset = true) => {
  const dir = mkdtempSync(join(tmpdir(), "custody-packet-"));
  mkdirSync(join(dir, "notes", "concepts"), {recursive: true});
  mkdirSync(join(dir, "book-build"), {recursive: true});
  mkdirSync(join(dir, "rights"), {recursive: true});
  writeFileSync(join(dir, "meta.json"), JSON.stringify({id: SLUG, title: "Bayesians Versus Frequentists", authors: [], description: "A pilot"}));
  writeFileSync(join(dir, "notes", "About.md"), "# About\n");
  writeFileSync(join(dir, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(dir, "notes", "concepts", "Prior.md"), "# Prior\n");
  const files = withAsset ? [{path: "cover.jpg", publishable: true, sha256: sha256(JPEG), mime: "image/jpeg"}] : [];
  if (withAsset) { mkdirSync(join(dir, "assets")); writeFileSync(join(dir, "assets", "cover.jpg"), JPEG); }
  writeFileSync(join(dir, "book-build", "image-manifest.json"), JSON.stringify({schema_version: 1, files}));
  writeFileSync(join(dir, "image-manifest.json"), JSON.stringify({schema_version: 1, files: []}));
  writeFileSync(join(dir, "book-build", "source-manifest.json"), JSON.stringify({presentation_id: SLUG}));
  writeFileSync(join(dir, "book-build", "source-unit-map.json"), JSON.stringify({units: []}));
  writeFileSync(join(dir, "book-build", "coverage-ledger.json"), JSON.stringify({schema_version: 1}));
  writeFileSync(join(dir, "book-build", "handoff.json"), JSON.stringify({kind: "handoff", milestone: "release-eligible"}));
  writeFileSync(join(dir, "rights", "grants.json"), JSON.stringify({schema_version: 1, grants: []}));
  return dir;
};

const dossierFor = (packet: string) => ({
  milestone: "release-eligible",
  packet_sha256: packetInventory(packet).packetSha256,
  release_source: {kind: "walgit" as const, sha: SHA, slug: SLUG},
});

// A fetcher that materializes a local "remote" packet; the real one is the git client.
const fetcherFor = (source: string) => async ({destination}: {destination: string}) => {
  cpSync(source, destination, {recursive: true});
  return {sha: SHA, slug: SLUG};
};

const remote = {
  activePointer: {schema_version: 1, base_prefix: "infinity-notes/books", layers: []},
  activePointerEtag: "etag-1",
  activeCatalogIds: ["power-law"],
  targetInventory: [],
  bookopsEventIds: [],
};

describe("materializeApprovedPacket", () => {
  it("fetches at the dossier's sha and proves the checkout is the gated packet", async () => {
    const packet = makePacket();
    const custody = await materializeApprovedPacket({dossier: dossierFor(packet), baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    expect(custody.packetSha256).toBe(dossierFor(packet).packet_sha256);
    expect(existsSync(join(custody.checkout, "notes", "Welcome.md"))).toBe(true);
    deleteCheckout(custody);
    expect(existsSync(custody.checkout)).toBe(false);
  });

  it("fails closed when the fetched bytes differ from the gated packet", async () => {
    const packet = makePacket();
    const dossier = dossierFor(packet);
    writeFileSync(join(packet, "notes", "Welcome.md"), "# Welcome (edited after gating)\n");
    await expect(materializeApprovedPacket({dossier, baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)})).rejects.toThrow(/packet-drift/);
  });

  it("refuses a dossier that is not release-eligible or malformed", async () => {
    const packet = makePacket();
    const bad = {...dossierFor(packet), milestone: "draft"};
    await expect(materializeApprovedPacket({dossier: bad, baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)})).rejects.toThrow(/release-eligible/);
  });
});

describe("packetEvidence", () => {
  it("digests exactly the five evidence files the plan binds", () => {
    const packet = makePacket();
    const evidence = packetEvidence(packet);
    expect(Object.keys(evidence).sort()).toEqual(["coverage_ledger", "handoff_record", "rights_grants", "source_manifest", "source_unit_map"]);
    expect(evidence.handoff_record).toBe(sha256(Buffer.from(JSON.stringify({kind: "handoff", milestone: "release-eligible"}))));
    expect(evidence.rights_grants).toBe(sha256(Buffer.from(JSON.stringify({schema_version: 1, grants: []}))));
  });

  it("fails closed when an evidence file is missing", () => {
    const packet = makePacket();
    rmSync(join(packet, "book-build", "handoff.json"));
    expect(() => packetEvidence(packet)).toThrow(/evidence-missing.*handoff/);
  });
});

describe("planFromCustody", () => {
  const inputs = (checkout: string, packet: string) => ({
    checkout,
    dossier: dossierFor(packet),
    releaseId: "i999-bayes-cccccccc-r1",
    frontendCommit: "a".repeat(40),
    validatorCommit: "b".repeat(40),
    remote,
  });

  it("produces the wave's upload plan, the entries with their bytes, and a plan record identity the validator accepts", async () => {
    const packet = makePacket();
    const custody = await materializeApprovedPacket({dossier: dossierFor(packet), baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    const {plan, entries, identity} = planFromCustody(inputs(custody.checkout, packet));
    expect(plan.targetPrefix).toBe("infinity-notes/releases/i999-bayes-cccccccc-r1/books");
    expect(plan.releaseType).toBe("addition");
    // The record's upload plan is the exact object the Worker digests; both digests agree.
    expect(workerPlanSha256(identity.upload_plan)).toBe(plan.planSha256);
    expect(identity.manifest_sha256).toBe(plan.manifestSha256);
    expect(identity.pointer_before_etag).toBe("etag-1");
    expect(identity.source_provenance).toEqual({kind: "walgit", slug: SLUG, sha: SHA, packet_sha256: dossierFor(packet).packet_sha256});
    // Every expected object, including the layer catalog, has its bytes.
    expect(entries.map((e) => e.key).sort()).toEqual(plan.expectedInventory.map((e: {key: string}) => e.key).sort());
    for (const entry of entries) {
      const expected = plan.expectedInventory.find((e: {key: string}) => e.key === entry.key)!;
      expect(entry.sha256).toBe(expected.sha256);
    }
    const catalog = entries.find((e) => e.key.endsWith("/_catalog.json"))!;
    expect(JSON.parse(String(catalog.content)).books[0].id).toBe(SLUG);
    const record = {
      schema_version: 1, kind: "release/plan", release_id: "i999-bayes-cccccccc-r1", recorded_at: "2026-09-03T00:00:00.000Z",
      predecessor_sha256s: [], plan_sha256: plan.planSha256, book_id: SLUG,
      entries: entries.map(({key, bytes, sha256: digest}) => ({key, bytes, sha256: digest})),
      ...identity,
    };
    expect(validateReleaseRecord(record, {uploadPlanDigest: workerPlanSha256(identity.upload_plan)}).problems).toEqual([]);
  });

  it("carries a binary asset through custody byte-for-byte", async () => {
    const packet = makePacket();
    const custody = await materializeApprovedPacket({dossier: dossierFor(packet), baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    const {entries} = planFromCustody(inputs(custody.checkout, packet));
    const asset = entries.find((e) => e.key.endsWith("/assets/cover.jpg"))!;
    expect(Buffer.isBuffer(asset.content)).toBe(true);
    expect(Buffer.compare(asset.content as Buffer, JPEG)).toBe(0);
    expect(asset.sha256).toBe(sha256(JPEG));
  });

  it("yields the identical identity from a second checkout at a different path (resume re-fetches)", async () => {
    const packet = makePacket();
    const dossier = dossierFor(packet);
    const first = await materializeApprovedPacket({dossier, baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    const second = await materializeApprovedPacket({dossier, baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    expect(first.checkout).not.toBe(second.checkout);
    const a = planFromCustody(inputs(first.checkout, packet));
    const b = planFromCustody(inputs(second.checkout, packet));
    expect(a.identity).toEqual(b.identity);
    expect(a.plan.planSha256).toBe(b.plan.planSha256);
    expect(JSON.stringify(a.identity.upload_plan)).not.toContain(first.checkout);
  });

  it("derives replacement when the book is already active", async () => {
    const packet = makePacket();
    const custody = await materializeApprovedPacket({dossier: dossierFor(packet), baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    const {plan} = planFromCustody({...inputs(custody.checkout, packet), remote: {...remote, activeCatalogIds: [SLUG]}});
    expect(plan.releaseType).toBe("replacement");
  });
});

describe("releaseIdentity", () => {
  const fields = {
    packet_sha256: "a".repeat(64), walgit_sha: SHA, slug: SLUG,
    evidence_sha256s: {rights_grants: "1".repeat(64), source_manifest: "2".repeat(64), source_unit_map: "3".repeat(64), coverage_ledger: "4".repeat(64), handoff_record: "5".repeat(64)},
    validator_commit: "b".repeat(40), frontend_commit: "a".repeat(40), inventory_sha256: "6".repeat(64),
  };
  it("is canonical over key order and changes with any input", () => {
    const reordered = {inventory_sha256: fields.inventory_sha256, frontend_commit: fields.frontend_commit, validator_commit: fields.validator_commit, evidence_sha256s: {handoff_record: "5".repeat(64), coverage_ledger: "4".repeat(64), source_unit_map: "3".repeat(64), source_manifest: "2".repeat(64), rights_grants: "1".repeat(64)}, slug: SLUG, walgit_sha: SHA, packet_sha256: fields.packet_sha256};
    expect(releaseIdentity(reordered)).toBe(releaseIdentity(fields));
    expect(releaseIdentity({...fields, frontend_commit: "f".repeat(40)})).not.toBe(releaseIdentity(fields));
    expect(releaseIdentity({...fields, evidence_sha256s: {...fields.evidence_sha256s, handoff_record: "9".repeat(64)}})).not.toBe(releaseIdentity(fields));
  });
});
