import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanPresentation, deriveMilestoneRunner } from "../src/evidence/scanner.ts";
import { GATE_CATALOG, validatorBundleFingerprint } from "../src/evidence/gate-catalog.ts";
import { inventoryDirectory } from "../../../scripts/booklib/inventory-core.mjs";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const repositoryRoot = resolve(packageRoot, "../..");
const FIXED_NOW = () => "2026-08-17T00:00:00.000Z";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");

function makeMappedBook(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-scan-"));
  const book = join(root, "book");
  const build = join(book, "book-build");
  mkdirSync(build, {recursive: true});
  const manifest = {
    schema_version: 2,
    stage: "finalized",
    presentation_id: "scan-book",
    corpus_sha256: "a".repeat(64),
    candidates: [],
    files: [{
      source_unit_id: "unit-1", order: 1, path: "chapter.md",
      chapter_index: 1, classification: "substantive", candidate_id: "source-v1",
    }],
  };
  const manifestBytes = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(build, "source-manifest.json"), manifestBytes);
  writeFileSync(join(build, "source-unit-map.json"), `${JSON.stringify({
    schema_version: 1,
    stage: "mapped",
    source_manifest_sha256: sha(manifestBytes),
    source_fingerprint: manifest.corpus_sha256,
    units: [{
      source_unit_id: "unit-1", order: 1, path: "chapter.md",
      classification: "substantive", heading: "Chapter One",
      synopsis: "Introduces the source.", role: "Grounds the argument.",
      visual_references: [], cross_unit_relationships: [], mapping_status: "mapped",
    }],
  }, null, 2)}\n`);
  return root;
}

describe("inventory-core", () => {
  it("produces a sorted, alias-rejecting, deterministic inventory", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-inv-"));
    try {
      writeFileSync(join(root, "b.txt"), "two\n");
      mkdirSync(join(root, "sub"));
      writeFileSync(join(root, "sub", "a.txt"), "one\n");
      const first = inventoryDirectory(root);
      expect(first.files.map((file) => file.rel)).toEqual(["b.txt", "sub/a.txt"]);
      expect(first.aggregate_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(inventoryDirectory(root).aggregate_sha256).toBe(first.aggregate_sha256);
      // Symlink aliases are refused.
      execFileSync("ln", ["-s", "b.txt", join(root, "alias.txt")]);
      expect(() => inventoryDirectory(root)).toThrow(/symlink/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("gate catalog", () => {
  it("defines the eight canonical boundaries as a single prerequisite chain", () => {
    expect(GATE_CATALOG.map((gate) => gate.gateId)).toEqual([
      "mapped", "gap-accepted", "graph-approved", "sections-authored",
      "rendered", "decoder-accepted", "private-authoring-complete", "release-eligible",
    ]);
    expect(GATE_CATALOG[0]!.prerequisite).toBeNull();
    for (let index = 1; index < GATE_CATALOG.length; index += 1) {
      expect(GATE_CATALOG[index]!.prerequisite).toBe(GATE_CATALOG[index - 1]!.gateId);
    }
    expect(validatorBundleFingerprint(repositoryRoot, GATE_CATALOG[0]!)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("invalidates gap-accepted when the profile that declares the book's type changes", () => {
    const gate = GATE_CATALOG.find((entry) => entry.gateId === "gap-accepted")!;
    expect(gate.invalidationInputs).toContain("book-build/book-profile.json");
  });
});

describe("shadow scanner", () => {
  it("passes an explicit release scan through to the canonical runner", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-release-scan-"));
    const workspace = join(root, "book");
    mkdirSync(workspace, {recursive: true});
    const modes: boolean[] = [];
    try {
      const observation = scanPresentation({
        repositoryRoot,
        presentationId: "book-x",
        workspaceRoot: workspace,
        release: true,
        runner: ({release}) => {
          modes.push(release);
          return {failed: false, report: {
            book: workspace, release, milestone: "release-eligible", first_blocker: null,
          }};
        },
      });
      expect(modes).toEqual([true]);
      expect(observation.proven_milestone).toBe("release-eligible");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
  it("returns the highest proven milestone with the first exact blocker", () => {
    const root = makeMappedBook();
    try {
      const result = scanPresentation({
        repositoryRoot,
        presentationId: "scan-book",
        workspaceRoot: join(root, "book"),
        runner: deriveMilestoneRunner(repositoryRoot),
        now: FIXED_NOW,
      });
      expect(result.gate_id).toBe("mapped");
      expect(result.findings[0]?.code).toBe("first-blocker:gap-accepted");
      expect(result.findings[0]?.detail).toMatch(/coverage-ledger\.json/);
      expect(result.observation_id).toMatch(/^[a-f0-9]{64}$/);
      expect(result.checked_at).toBe("2026-08-17T00:00:00.000Z");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("is deterministic: two scans of identical inputs are byte-identical", () => {
    const root = makeMappedBook();
    try {
      const input = {
        repositoryRoot,
        presentationId: "scan-book",
        workspaceRoot: join(root, "book"),
        runner: deriveMilestoneRunner(repositoryRoot),
        now: FIXED_NOW,
      };
      const first = scanPresentation(input);
      const second = scanPresentation(input);
      expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("is side-effect free: the workspace is byte-identical before and after", () => {
    const root = makeMappedBook();
    try {
      const book = join(root, "book");
      const before = inventoryDirectory(book).aggregate_sha256;
      const tempFilesBefore = existsSync(join(root, ".booklib"));
      scanPresentation({
        repositoryRoot,
        presentationId: "scan-book",
        workspaceRoot: book,
        runner: deriveMilestoneRunner(repositoryRoot),
        now: FIXED_NOW,
      });
      expect(inventoryDirectory(book).aggregate_sha256).toBe(before);
      expect(existsSync(join(root, ".booklib"))).toBe(tempFilesBefore);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("reports a failed scan when the canonical predicate cannot execute", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-scan-"));
    try {
      const result = scanPresentation({
        repositoryRoot,
        presentationId: "empty-book",
        workspaceRoot: join(root, "nowhere"),
        runner: deriveMilestoneRunner(repositoryRoot),
        now: FIXED_NOW,
      });
      // A book with nothing proven still produces a legitimate observation:
      // the mapped gate fails with its exact first blocker.
      expect(result.gate_id).toBe("mapped");
      expect(result.status).toBe("failed");
      expect(result.findings[0]?.code).toBe("first-blocker:mapped");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
