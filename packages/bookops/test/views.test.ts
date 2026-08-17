import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerLocalPresentation, recordExternalPresentation } from "../src/stores/registry.ts";
import { createBatch, assertBatchMutable, startBatchImmutability } from "../src/stores/batches.ts";
import { storeObservation } from "../src/stores/observations.ts";
import { projectStatusView, renderStatusMarkdown, writeStatusViews } from "../src/views/project.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const HASH = "a".repeat(64);

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "bookops-views-"));
}

describe("registry", () => {
  it("registers, lists, and pauses local presentations with inventory-only nullability", () => {
    const root = tempRoot();
    try {
      registerLocalPresentation(root, {
        presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
        registered_at: NOW, status: "active", status_reason: "reviewed seed",
      });
      registerLocalPresentation(root, {
        presentation_id: "book-inv", workspace_root: "examples/book-inv", source_manifest_sha256: null,
        registered_at: NOW, status: "active", status_reason: "inventory-only record",
      });
      expect(projectStatusView(root).presentations.map((p) => p.presentation_id)).toEqual(["book-inv", "book-x"]);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("rejects prohibited content and invented workspaces", () => {
    const root = tempRoot();
    try {
      expect(() => registerLocalPresentation(root, {
        presentation_id: "book-bad", workspace_root: "examples/book-bad", source_manifest_sha256: HASH,
        registered_at: NOW, status: "active", status_reason: "fine",
        secret_note: "hunter2",
      })).toThrow(/secrets/);
      expect(() => registerLocalPresentation(root, {
        presentation_id: "book-bad", workspace_root: "examples/book-bad/source-private/x.md",
        source_manifest_sha256: HASH, registered_at: NOW, status: "active", status_reason: "fine",
      })).toThrow(/private source/);
      expect(() => recordExternalPresentation(root, {
        presentation_id: "ext-1", remote_catalog_sha256: HASH, observed_at: NOW,
        disposition: "external-only", disposition_rationale: "no local workspace", retention: "keep",
        workspace_root: "examples/invented",
      })).toThrow(/invent/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("batches", () => {
  it("becomes immutable after its first attempt and rejects double membership", () => {
    const root = tempRoot();
    try {
      createBatch(root, {
        batch_id: "batch-1", created_at: NOW, author_slots: 4, flex_verifier_slots: 1,
        no_worktrees: true, status: "open", immutable_since: null, presentations: ["book-x"],
      });
      expect(() => createBatch(root, {
        batch_id: "batch-2", created_at: NOW, author_slots: 4, flex_verifier_slots: 1,
        no_worktrees: true, status: "open", immutable_since: null, presentations: ["book-x"],
      })).toThrow(/already belongs to open batch/);
      expect(() => assertBatchMutable(root, "batch-1")).not.toThrow();
      startBatchImmutability(root, "batch-1", NOW);
      expect(() => assertBatchMutable(root, "batch-1")).toThrow(/immutable/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("observations and views", () => {
  it("stores content-addressed observations and regenerates byte-identical views", () => {
    const root = tempRoot();
    try {
      registerLocalPresentation(root, {
        presentation_id: "book-x", workspace_root: "examples/book-x", source_manifest_sha256: HASH,
        registered_at: NOW, status: "active", status_reason: "reviewed seed",
      });
      storeObservation(root, {
        observation_id: HASH, presentation_id: "book-x", gate_id: "mapped",
        canonical_workspace: "examples/book-x", artifact_fingerprint: HASH,
        validator_bundle_fingerprint: HASH, execution_environment_fingerprint: HASH,
        authority_bindings_fingerprint: HASH, external_state_fingerprint: null,
        checked_at: NOW, valid_until: null, status: "passed", findings: [],
      });
      const first = writeStatusViews(root);
      const jsonPath = join(root, "views", "status.json");
      const markdownPath = join(root, "views", "status.md");
      const jsonBefore = readFileSync(jsonPath, "utf8");
      const markdownBefore = readFileSync(markdownPath, "utf8");
      rmSync(join(root, "views"), {recursive: true, force: true});
      writeStatusViews(root);
      expect(readFileSync(jsonPath, "utf8")).toBe(jsonBefore);
      expect(readFileSync(markdownPath, "utf8")).toBe(markdownBefore);
      expect(first.json).toBe(jsonBefore);
      expect(renderStatusMarkdown(projectStatusView(root))).toBe(markdownBefore);
      expect(JSON.parse(jsonBefore).presentations[0]).toMatchObject({
        presentation_id: "book-x",
        observation_gates: ["mapped"],
      });
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
