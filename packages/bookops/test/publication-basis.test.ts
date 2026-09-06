import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  registerLocalPresentation,
  setLocalPresentationPublicationBasis,
  showLocalPresentation,
} from "../src/stores/registry.ts";

const NOW = "2026-09-06T00:00:00.000Z";
const HASH = "a".repeat(64);

const tempRoot = () => mkdtempSync(join(tmpdir(), "bookops-publication-basis-"));
const seed = (extra: Record<string, unknown> = {}) => ({
  presentation_id: "book-x",
  workspace_root: "examples/book-x",
  source_manifest_sha256: HASH,
  registered_at: NOW,
  status: "active",
  status_reason: "reviewed seed",
  ...extra,
});

describe("publication basis", () => {
  it("is optional, so every record written before it existed stays valid", () => {
    const root = tempRoot();
    try {
      registerLocalPresentation(root, seed());
      const record = showLocalPresentation(root, "book-x");
      expect(record).not.toBeNull();
      expect(record?.publication_basis).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("records how a book reached production, and a basis outside the vocabulary fails the contract on read", () => {
    const root = tempRoot();
    try {
      registerLocalPresentation(root, seed({ publication_basis: "grandfathered" }));
      expect(showLocalPresentation(root, "book-x")?.publication_basis).toBe("grandfathered");

      // A book placed on the rail by assertion is not the same claim as one that derived
      // its milestone, so the vocabulary is closed. Every store in this package validates
      // on read rather than on write — the durable writers are deliberately dumb — so an
      // invented basis makes the record unreadable to every consumer, loudly.
      registerLocalPresentation(root, seed({
        presentation_id: "book-y",
        workspace_root: "examples/book-y",
        publication_basis: "probably fine",
      }));
      expect(() => showLocalPresentation(root, "book-y")).toThrow(/publication_basis/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("moves a book from grandfathered to derived only through the recorded setter", () => {
    const root = tempRoot();
    try {
      registerLocalPresentation(root, seed({ publication_basis: "grandfathered" }));
      setLocalPresentationPublicationBasis(root, "book-x", "derived", "decoder acceptance earned and released");
      const record = showLocalPresentation(root, "book-x");
      expect(record?.publication_basis).toBe("derived");
      expect(record?.status_reason).toBe("decoder acceptance earned and released");
      expect(() =>
        setLocalPresentationPublicationBasis(root, "absent-book", "derived", "no such book"),
      ).toThrow(/unregistered presentation/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
