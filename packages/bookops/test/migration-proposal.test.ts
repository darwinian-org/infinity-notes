import { describe, expect, it } from "vitest";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { proposeMigration, proposalSha256, assertSeedCoversProposal } from "../src/migrations/propose.ts";

const NOW = "2026-08-18T00:00:00.000Z";
const FINGERPRINT = () => "f".repeat(64);

function migrationRoot(): {root: string; examples: string} {
  const root = mkdtempSync(join(tmpdir(), "bookops-migrate-"));
  const examples = join(root, "examples");
  mkdirSync(examples);
  return {root, examples};
}

function fixture(examples: string, name: string, files: Record<string, string>): string {
  const directory = join(examples, name);
  mkdirSync(directory, {recursive: true});
  for (const [path, content] of Object.entries(files)) {
    const target = join(directory, path);
    mkdirSync(join(target, ".."), {recursive: true});
    writeFileSync(target, content);
  }
  return directory;
}

describe("migration proposer", () => {
  it("classifies every discovered presentation from metadata only", () => {
    const {root, examples} = migrationRoot();
    try {
      fixture(examples, "book-v2", {"meta.json": "{}", "book-build/source-manifest.json": JSON.stringify({schema_version: 2, stage: "finalized"})});
      fixture(examples, "book-v1", {"meta.json": "{}", "book-build/source-manifest.json": JSON.stringify({schema_version: 1})});
      fixture(examples, "no-manifest", {"meta.json": "{}"});
      fixture(examples, "age-of-thinking", {"en/meta.json": "{}", "ko/meta.json": "{}"});
      fixture(examples, "malformed", {"meta.json": "{broken"});
      // Symlink identity alias.
      const target = fixture(examples, "alias-target", {"meta.json": "{}"});
      mkdirSync(join(examples, "alias-next"));
      symlinkSync(join(target, "meta.json"), join(examples, "alias-next", "meta.json"));

      const proposal = proposeMigration({
        repositoryRoot: root, examplesRoot: examples,
        catalogIds: ["published-only-book"], generatedAt: NOW,
        fingerprintInventory: FINGERPRINT,
      });
      const byId = Object.fromEntries(proposal.presentations.map((p) => [p.presentation_id, p.disposition_proposed]));
      expect(byId["book-v2"]).toBe("canonical-v2");
      expect(byId["book-v1"]).toBe("legacy-v1-blocked");
      expect(byId["no-manifest"]).toBe("inventory-only");
      expect(byId["age-of-thinking"]).toBe("nested-multilingual");
      expect(byId["malformed"]).toBe("malformed-json");
      expect(byId["alias-next"]).toBe("duplicate-identity-alias");
      const external = proposal.presentations.find((p) => p.presentation_id === "__external_catalog__");
      expect(external?.disposition_proposed).toBe("external-live-only");
      expect(external?.evidence.catalog_ids_missing_locally).toEqual(["published-only-book"]);
      expect(proposal.repository_fingerprint).toBe("f".repeat(64));
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("is deterministic and never reads private source content", () => {
    const {root, examples} = migrationRoot();
    try {
      const book = fixture(examples, "book-v2", {
        "meta.json": "{}",
        "book-build/source-manifest.json": JSON.stringify({schema_version: 2, stage: "finalized"}),
        "book-build/source-private/unit-1.md": "private bytes that must never be read\n",
      });
      // If the proposer tried to read source-private content it would hit
      // EACCES on the zero-permission file.
      chmodSync(join(book, "book-build", "source-private", "unit-1.md"), 0o000);
      const input = {
        repositoryRoot: root, examplesRoot: examples, catalogIds: [] as string[],
        generatedAt: NOW, fingerprintInventory: FINGERPRINT,
      };
      const first = proposeMigration(input);
      const second = proposeMigration(input);
      expect(proposalSha256(second)).toBe(proposalSha256(first));
      chmodSync(join(book, "book-build", "source-private", "unit-1.md"), 0o644);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("requires the seed to cover exactly the proposed identities", () => {
    const {root, examples} = migrationRoot();
    try {
      fixture(examples, "book-v2", {"meta.json": "{}"});
      const proposal = proposeMigration({
        repositoryRoot: root, examplesRoot: examples, catalogIds: [], generatedAt: NOW, fingerprintInventory: FINGERPRINT,
      });
      expect(() => assertSeedCoversProposal(proposal, {entries: []})).toThrow(/missing reviewed decisions/);
      expect(() => assertSeedCoversProposal(proposal, {
        entries: [{presentation_id: "book-v2"}, {presentation_id: "ghost"}],
      })).toThrow(/unknown presentations/);
      expect(() => assertSeedCoversProposal(proposal, {entries: [{presentation_id: "book-v2"}]})).not.toThrow();
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
