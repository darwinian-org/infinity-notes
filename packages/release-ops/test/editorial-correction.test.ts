// ABOUTME: Tests for the editorial-correction release class (I349 B-1, decision D-21).
// ABOUTME: The class exists to correct a page no reviewer signed without claiming a milestone the book cannot derive — so its scope must be provably narrow.
import { cpSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EDITORIAL_CORRECTION_PATHS,
  assertCorrectionProven,
  materializeApprovedPacket,
  proveEditorialCorrection,
} from "../src/custody.ts";
import { packetInventory } from "../../../scripts/walgit-publish/packet-inventory.mjs";
import { SHA, SLUG, makePacket } from "./helpers/packet.ts";

const POINTER = "c".repeat(64);
const fetcherFor = (source: string) => async ({destination}: {destination: string}) => {
  cpSync(source, destination, {recursive: true});
  return {sha: SHA, slug: SLUG};
};
const correctionDossier = (packet: string, changed: string[], milestone = "rendered") => ({
  milestone,
  packet_sha256: packetInventory(packet).packetSha256,
  release_source: {kind: "walgit" as const, sha: SHA, slug: SLUG},
  correction: {
    class: "editorial-correction" as const,
    changed,
    proven_against_pointer_sha256: POINTER,
  },
});
const materialize = (packet: string, dossier: unknown) =>
  materializeApprovedPacket({
    dossier: dossier as never,
    baseUrl: "https://walgit.invalid/books",
    tokenSource: null,
    fetchPacket: fetcherFor(packet),
  });

describe("editorial-correction release class", () => {
  it("names exactly the two pages no reviewer signs, and nothing else", () => {
    // The whole safety of the class rests on this set. A future maintainer adding a
    // concept or thread path here would let an unreviewed change reach production under
    // a milestone the book never derived.
    expect([...EDITORIAL_CORRECTION_PATHS].sort()).toEqual(["notes/About.md", "notes/Welcome.md"]);
  });

  it("refuses a correction that touches a page a reviewer signed", async () => {
    const packet = makePacket();
    await expect(
      materialize(packet, correctionDossier(packet, ["notes/Welcome.md", "notes/concepts/Guardrail Design.md"])),
    ).rejects.toThrow(/correction-out-of-scope|notes\/concepts/);
  });

  it("refuses a correction that changes nothing, so the class cannot be used as a bare milestone waiver", async () => {
    const packet = makePacket();
    await expect(materialize(packet, correctionDossier(packet, []))).rejects.toThrow(/correction/i);
  });

  it("refuses a correction that does not say which live pointer it was proven against", async () => {
    const packet = makePacket();
    const dossier = correctionDossier(packet, ["notes/Welcome.md"]);
    delete (dossier.correction as {proven_against_pointer_sha256?: string}).proven_against_pointer_sha256;
    await expect(materialize(packet, dossier)).rejects.toThrow(/correction/i);
  });

  it("carries a correction whose scope is proven, without the book deriving release-eligible", async () => {
    const packet = makePacket();
    const result = await materialize(packet, correctionDossier(packet, ["notes/Welcome.md"]));
    expect(result.packetSha256).toBe(packetInventory(packet).packetSha256);
    expect(result.correction?.changed).toEqual(["notes/Welcome.md"]);
    expect(result.correction?.class).toBe("editorial-correction");
  });

  it("still requires release-eligible when no correction is claimed", async () => {
    const packet = makePacket();
    const dossier = correctionDossier(packet, ["notes/Welcome.md"]);
    delete (dossier as {correction?: unknown}).correction;
    await expect(materialize(packet, dossier)).rejects.toThrow(/release-eligible/);
  });
});

describe("the immutable chain records the class", () => {
  it("carries the correction and its proven diff into the plan record", async () => {
    const { planFromCustody } = await import("../src/custody.ts");
    const packet = makePacket();
    const plan = planFromCustody({
      checkout: packet,
      dossier: correctionDossier(packet, ["notes/Welcome.md"]) as never,
      releaseId: "i349-correction-r1",
      frontendCommit: "b".repeat(40),
      validatorCommit: "a".repeat(40),
      remote: {
        activePointer: {schema_version: 1, base_prefix: "infinity-notes/books", layers: []},
        activePointerEtag: "etag-1",
        activeCatalogIds: [SLUG],
        activeCatalogBooks: [{id: SLUG, title: "Surfaces and Essences"}],
        targetInventory: [],
        bookopsEventIds: [],
      },
    });
    expect(plan.identity.correction).toEqual({
      class: "editorial-correction",
      changed: ["notes/Welcome.md"],
      proven_against_pointer_sha256: POINTER,
    });
  });
});

describe("the correction is proven against live bytes, not asserted", () => {
  const built = (overrides: Record<string, string> = {}) => Object.entries({
    "notes/Welcome.md": "# Welcome\n\n*Karl Marx*\n",
    "notes/About.md": "# About\n",
    "notes/concepts/Capital.md": "# Capital\n",
    "meta.json": '{"id":"x"}',
    ...overrides,
  }).map(([path, text]) => ({path, bytes: Buffer.from(text)}));

  const live = (overrides: Record<string, string> = {}) => built({
    "notes/Welcome.md": "# Welcome\n",
    ...overrides,
  });

  it("computes the changed set from the bytes rather than trusting the claim", () => {
    const correction = proveEditorialCorrection({
      built: built(), live: live(), pointerSha256: POINTER,
    });
    expect(correction).toEqual({
      class: "editorial-correction",
      changed: ["notes/Welcome.md"],
      proven_against_pointer_sha256: POINTER,
    });
  });

  it("refuses when the real diff reaches a page outside the class", () => {
    expect(() => proveEditorialCorrection({
      built: built({"notes/concepts/Capital.md": "# Capital\n\nRewritten.\n"}),
      live: live(),
      pointerSha256: POINTER,
    })).toThrow(/notes\/concepts\/Capital\.md/);
  });

  it("counts a file the release would add or drop as a change, not as silence", () => {
    const added = built({"notes/concepts/Surplus.md": "# Surplus\n"});
    expect(() => proveEditorialCorrection({built: added, live: live(), pointerSha256: POINTER}))
      .toThrow(/notes\/concepts\/Surplus\.md/);

    const dropped = built();
    expect(() => proveEditorialCorrection({
      built: dropped,
      live: live({"notes/concepts/Surplus.md": "# Surplus\n"}),
      pointerSha256: POINTER,
    })).toThrow(/notes\/concepts\/Surplus\.md/);
  });

  it("treats a byte change that parses to the same JSON as a change, because the layer stores bytes", () => {
    expect(() => proveEditorialCorrection({
      built: built({"meta.json": '{ "id": "x" }'}),
      live: live(),
      pointerSha256: POINTER,
    })).toThrow(/meta\.json/);
  });

  it("refuses when nothing changed, so a correction cannot be a bare milestone waiver", () => {
    expect(() => proveEditorialCorrection({built: built(), live: built(), pointerSha256: POINTER}))
      .toThrow(/changes nothing/);
  });

  it("refuses a claim narrower than the proof, so a release cannot understate what it ships", () => {
    const proven = proveEditorialCorrection({
      built: built({"notes/About.md": "# About\n\nRewritten.\n"}),
      live: live(),
      pointerSha256: POINTER,
    });
    expect(proven.changed).toEqual(["notes/About.md", "notes/Welcome.md"]);
    expect(() => assertCorrectionProven(
      {class: "editorial-correction", changed: ["notes/Welcome.md"], proven_against_pointer_sha256: POINTER},
      proven,
    )).toThrow(/notes\/About\.md/);
    expect(() => assertCorrectionProven(proven, proven)).not.toThrow();
  });

  it("refuses a claim proven against a different pointer than the one live now", () => {
    const proven = proveEditorialCorrection({built: built(), live: live(), pointerSha256: POINTER});
    expect(() => assertCorrectionProven(
      {...proven, proven_against_pointer_sha256: "d".repeat(64)},
      proven,
    )).toThrow(/pointer/);
  });
});
