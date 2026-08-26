import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {buildPublicPreviewSnapshot} from "../src/staging/build-snapshot";

function fixture(noteBody = "# Welcome\n\nA public-safe editorial paraphrase.\n") {
  const root = mkdtempSync(join(tmpdir(), "review-staging-"));
  mkdirSync(join(root, "notes"));
  mkdirSync(join(root, "book-build", "source-private"), {recursive: true});
  writeFileSync(join(root, "meta.json"), `${JSON.stringify({id: "book-a", title: "Book A", authors: ["Author"]})}\n`);
  writeFileSync(join(root, "notes", "Welcome.md"), noteBody);
  writeFileSync(join(root, "book-build", "image-manifest.json"), `${JSON.stringify({schema_version: 1, files: []})}\n`);
  writeFileSync(join(root, "book-build", "source-manifest.json"), `${JSON.stringify({schema_version: 2,
    intended_publication: {quotations: {status: "pending"}, source_visuals: {status: "pending"}, derived_diagrams: {status: "pending"}}})}\n`);
  writeFileSync(join(root, "book-build", "source-private", "unit.md"), "PRIVATE SOURCE BYTES\n");
  return root;
}

const input = (root: string) => ({bookRoot: root, bookId: "book-a", packetId: "a".repeat(64),
  gateId: "rendered", createdAt: "2026-08-25T00:00:00.000Z", expiresAt: "2026-08-28T00:00:00.000Z",
  privateIdentities: ["Independent Human"]});

describe("public-safe preview snapshots", () => {
  it("is deterministic and contains only canonical public reader artifacts", () => {
    const root = fixture();
    try {
      const first = buildPublicPreviewSnapshot(input(root));
      const second = buildPublicPreviewSnapshot(input(root));
      expect(second).toEqual(first);
      expect(first.snapshot_id).toMatch(/^[a-f0-9]{64}$/);
      expect(first.files.some((file) => file.path.includes("Welcome.md"))).toBe(true);
      const serialized = JSON.stringify(first);
      expect(serialized).not.toContain("source-private");
      expect(serialized).not.toContain("PRIVATE SOURCE BYTES");
      expect(serialized).not.toContain("/Users/");
      expect(serialized).not.toContain("Independent Human");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("changes bundle identity when a public note changes", () => {
    const root = fixture();
    try {
      const first = buildPublicPreviewSnapshot(input(root));
      writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n\nChanged public paraphrase.\n");
      expect(buildPublicPreviewSnapshot(input(root)).bundle_sha256).not.toBe(first.bundle_sha256);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it.each([
    ["absolute private path", "# Welcome\n\nInternal path: /Users/reviewer/private.epub\n", /absolute|private path/i],
    ["private reviewer identity", "# Welcome\n\nReviewed by Independent Human.\n", /identity/i],
    ["quotation while publication is pending", "# Welcome\n\n> A source quotation.\n", /quotation.*pending/i],
  ])("rejects %s", (_label, body, expected) => {
    const root = fixture(body);
    try { expect(() => buildPublicPreviewSnapshot(input(root))).toThrow(expected); }
    finally { rmSync(root, {recursive: true, force: true}); }
  });
});
