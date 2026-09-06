// ABOUTME: Tests for custody — from an approved packet dossier to the exact bytes and identity a release binds (I352 T6).
// ABOUTME: Proves the gated packet is the built packet, evidence digests are bound, and the identity survives a re-fetch.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

import { JPEG, SHA, SLUG, makePacket, makePreservedTree, sha256 } from "./helpers/packet.ts";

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
  activeCatalogBooks: [{id: "power-law", title: "The Power Law"}],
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
    // The served-catalog artifact merges the observed live catalog with this
    // book, title-ordered — the exact bytes the Worker's fast path serves.
    const merged = entries.find((e) => e.key.endsWith("/_merged_catalog.json"))!;
    const mergedBooks = JSON.parse(String(merged.content)).books as Array<{id: string; title: string}>;
    expect(mergedBooks.map((book) => book.id).sort()).toEqual([SLUG, "power-law"].sort());
    expect([...mergedBooks].sort((left, right) => left.title.localeCompare(right.title))).toEqual(mergedBooks);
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

  it("derives the target prefix from the configured releases root (staging lives under infinity-notes/releases/staging)", async () => {
    const packet = makePacket();
    const custody = await materializeApprovedPacket({dossier: dossierFor(packet), baseUrl: "https://walgit.test", tokenSource: () => "t", fetchPacket: fetcherFor(packet)});
    const {plan, identity} = planFromCustody({...inputs(custody.checkout, packet), releasesRoot: "infinity-notes/releases/staging"});
    expect(plan.targetPrefix).toBe("infinity-notes/releases/staging/i999-bayes-cccccccc-r1/books");
    expect(identity.target_prefix).toBe(plan.targetPrefix);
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

describe("preservation custody (I369)", () => {
  const preservedDossier = (tree: {treeSha256: string}) => ({
    milestone: "release-eligible",
    packet_sha256: tree.treeSha256,
    release_source: {kind: "walgit-preservation" as const, sha: SHA, slug: SLUG},
  });

  it("materializes a preserved tree, proves it against its record, and synthesizes the image manifest the builder needs", async () => {
    const tree = makePreservedTree();
    const custody = await materializeApprovedPacket({dossier: preservedDossier(tree), baseUrl: "https://walgit.test/preserved", tokenSource: () => "t", fetchPacket: fetcherFor(tree.root)});
    expect(custody.packetSha256).toBe(tree.treeSha256);
    const manifest = JSON.parse(readFileSync(join(custody.checkout, "book-build", "image-manifest.json"), "utf8"));
    expect(manifest.files.map((f: {path: string}) => f.path)).toEqual(["cover.jpg"]);
  });

  it("fails closed when the fetched preserved tree is not the registered one", async () => {
    const tree = makePreservedTree();
    writeFileSync(join(tree.root, "notes", "Welcome.md"), "# Welcome (edited)\n");
    await expect(materializeApprovedPacket({dossier: preservedDossier(tree), baseUrl: "https://walgit.test/preserved", tokenSource: () => "t", fetchPacket: fetcherFor(tree.root)})).rejects.toThrow(/preservation-drift/);
  });

  it("binds a preservation identity: the record is the only evidence and the provenance carries the record digest", async () => {
    const tree = makePreservedTree();
    const custody = await materializeApprovedPacket({dossier: preservedDossier(tree), baseUrl: "https://walgit.test/preserved", tokenSource: () => "t", fetchPacket: fetcherFor(tree.root)});
    const {plan, identity} = planFromCustody({checkout: custody.checkout, dossier: preservedDossier(tree), releaseId: "i369-preserved-cccccccc-r1", frontendCommit: "a".repeat(40), validatorCommit: "b".repeat(40), remote});
    expect(identity.source_provenance).toEqual({kind: "walgit-preservation", slug: SLUG, sha: SHA, record_sha256: tree.record.record_sha256});
    expect(identity.evidence_sha256s).toEqual({preservation_record: sha256(readFileSync(join(tree.root, "PRESERVATION.json")))});
    const record = {
      schema_version: 1, kind: "release/plan", release_id: "i369-preserved-cccccccc-r1", recorded_at: "2026-09-05T00:00:00.000Z",
      predecessor_sha256s: [], plan_sha256: plan.planSha256, book_id: SLUG,
      entries: plan.expectedInventory,
      ...identity,
    };
    expect(validateReleaseRecord(record, {uploadPlanDigest: workerPlanSha256(identity.upload_plan)}).problems).toEqual([]);
  });
});
