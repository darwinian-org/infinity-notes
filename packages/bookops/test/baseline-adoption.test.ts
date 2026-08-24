import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const realRepositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)), "../..");
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { applyMigration } from "../src/migrations/apply.ts";
import { adoptBaseline } from "../src/migrations/adopt.ts";
import { proposeMigration } from "../src/migrations/propose.ts";
import type { MigrationProposal, SeedManifest } from "../src/migrations/contracts.ts";
import { acquireCoordinatorOwnership } from "../src/coordinator/ownership.ts";
import { listLocalPresentations, registerLocalPresentation, showLocalPresentation } from "../src/stores/registry.ts";
import { createBlocker, listBlockers } from "../src/domain/blockers.ts";
import { verifyChain } from "../src/stores/events.ts";
import { showLease } from "../src/stores/leases.ts";
import { allocateEpoch, createAttempt, showAttempt } from "../src/stores/epochs.ts";
import { applyHistoryRepair, planHistoryRepair } from "../src/migrations/repair-history.ts";
import type { ProcessInspector } from "../src/integrations/process-inspector.ts";
import type { ScanRunner, ScanResult } from "../src/evidence/scanner.ts";

const NOW = new Date("2026-08-18T00:00:00.000Z");
const FINGERPRINT = () => "f".repeat(64);
const deadInspector: ProcessInspector = {isAlive: () => false, host: () => "t"};
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

function setup(): {root: string; runtimeRoot: string; repositoryRoot: string; examples: string} {
  const root = mkdtempSync(join(tmpdir(), "bookops-adopt-"));
  const runtimeRoot = join(root, "runtime");
  const repositoryRoot = join(root, "repo");
  const examples = join(repositoryRoot, "examples");
  mkdirSync(join(runtimeRoot), {recursive: true, mode: 0o700});
  mkdirSync(examples, {recursive: true});
  return {root, runtimeRoot, repositoryRoot, examples};
}

function seedFor(proposal: MigrationProposal, overrides: Partial<SeedManifest["entries"][number]> = {}): SeedManifest {
  return {
    schema_version: 1,
    kind: "migration/seed",
    reviewed_by: "Owner",
    reviewed_at: NOW.toISOString(),
    entries: proposal.presentations
      .filter((presentation) => presentation.presentation_id !== "__external_catalog__")
      .map((presentation) => ({
      presentation_id: presentation.presentation_id,
      decision: "register-canonical" as const,
      workspace_root: `examples/${presentation.presentation_id}`,
      nested_presentations: [],
      external_evidence: null,
      provenance_decisions: [],
      ...overrides,
    })),
  };
}

function makeMappedBook(examples: string, name: string): string {
  const book = join(examples, name);
  const build = join(book, "book-build");
  mkdirSync(build, {recursive: true});
  const manifest = {
    schema_version: 2, stage: "finalized", presentation_id: name,
    corpus_sha256: "a".repeat(64), candidates: [],
    files: [{source_unit_id: "unit-1", order: 1, path: "chapter.md", chapter_index: 1, classification: "substantive", candidate_id: "source-v1"}],
  };
  const manifestBytes = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(build, "source-manifest.json"), manifestBytes);
  writeFileSync(join(build, "source-unit-map.json"), `${JSON.stringify({
    schema_version: 1, stage: "mapped",
    source_manifest_sha256: sha(manifestBytes), source_fingerprint: manifest.corpus_sha256,
    units: [{source_unit_id: "unit-1", order: 1, path: "chapter.md", classification: "substantive",
      heading: "Chapter One", synopsis: "Introduces the source.", role: "Grounds the argument.",
      visual_references: [], cross_unit_relationships: [], mapping_status: "mapped"}],
  }, null, 2)}\n`);
  writeFileSync(join(book, "meta.json"), "{}\n");
  return book;
}

function registerBook(runtimeRoot: string, name: string): void {
  registerLocalPresentation(runtimeRoot, {
    presentation_id: name,
    workspace_root: `examples/${name}`,
    source_manifest_sha256: null,
    registered_at: NOW.toISOString(),
    status: "active",
    status_reason: "test registration",
  });
}

// A fake runner reporting a chosen proven milestone without touching files.
function runnerReporting(milestone: string | null, gate: string, status: "passed" | "failed"): ScanRunner {
  return (): {report: never; failed: boolean} => {
    throw new Error("unused: adoptBaseline passes runner into scanPresentation");
  };
}

describe("migration apply", () => {
  it("registers reviewed records and events; structurally creates no batches, attempts, or dispatches", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      const book = makeMappedBook(examples, "book-a");
      const proposal = proposeMigration({
        repositoryRoot, examplesRoot: examples, catalogIds: ["ext-1"], generatedAt: NOW.toISOString(),
        fingerprintInventory: FINGERPRINT,
      });
      const seed = seedFor(proposal);
      // External entry with evidence.
      seed.entries.push({
        presentation_id: "__external_catalog__",
        decision: "register-external",
        workspace_root: null, nested_presentations: [],
        external_evidence: {
          remote_catalog_sha256: "b".repeat(64), disposition: "external-only",
          disposition_rationale: "published without a local workspace", retention: "keep",
        },
        provenance_decisions: [],
      });
      acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-1", pid: 4321,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: "2030-01-01T00:00:00.000Z",
          implementation_version: "test",
        },
        inspector: deadInspector,
      });
      const report = applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      });
      expect(report.status).toBe("applied");
      expect(report.result?.created_record_count).toBe(2);
      // Registry and external records exist.
      expect(listLocalPresentations(runtimeRoot)).toEqual(["book-a"]);
      expect(existsSync(join(runtimeRoot, "registry", "external", "__external_catalog__.json"))).toBe(true);
      // Present-tense events recorded on healthy chains.
      expect(verifyChain(runtimeRoot, "presentations/book-a").problems).toEqual([]);
      // Structural refusals: no batch, no attempt, no dispatch.
      expect(existsSync(join(runtimeRoot, "batches"))).toBe(false);
      expect(existsSync(join(runtimeRoot, "attempts"))).toBe(false);
      // Idempotence under identical inputs.
      const again = applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      });
      expect(again.status).toBe("already-applied");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("retains a reviewed existing registration without recreating it", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      makeMappedBook(examples, "book-a");
      registerBook(runtimeRoot, "book-a");
      const proposal = proposeMigration({
        repositoryRoot, examplesRoot: examples, catalogIds: [], generatedAt: NOW.toISOString(),
        fingerprintInventory: FINGERPRINT,
      });
      const seed = seedFor(proposal, {decision: "retain-existing" as never});
      acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-1", pid: 4321,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: "2030-01-01T00:00:00.000Z",
          implementation_version: "test",
        },
        inspector: deadInspector,
      });

      const report = applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      });

      expect(report.status).toBe("applied");
      expect(report.result?.created_record_count).toBe(0);
      expect(listLocalPresentations(runtimeRoot)).toEqual(["book-a"]);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("rejects retain-existing when the reviewed registry record is absent", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      makeMappedBook(examples, "book-a");
      const proposal = proposeMigration({
        repositoryRoot, examplesRoot: examples, catalogIds: [], generatedAt: NOW.toISOString(),
        fingerprintInventory: FINGERPRINT,
      });
      const seed = seedFor(proposal, {decision: "retain-existing" as never});
      acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-1", pid: 4321,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: "2030-01-01T00:00:00.000Z",
          implementation_version: "test",
        },
        inspector: deadInspector,
      });

      expect(() => applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      })).toThrow(/retain.*registered/i);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("refuses without coordinator ownership, on drift, on partial reconciliation, and in plan mode", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      makeMappedBook(examples, "book-a");
      const proposal = proposeMigration({
        repositoryRoot, examplesRoot: examples, catalogIds: [], generatedAt: NOW.toISOString(),
        fingerprintInventory: FINGERPRINT,
      });
      const seed = seedFor(proposal);
      // No ownership.
      expect(() => applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      })).toThrow(/own the store/);
      acquireCoordinatorOwnership({
        runtimeRoot,
        ownership: {
          host: "t", coordinator_instance_id: "coord-1", pid: 4321,
          process_started_at: NOW.toISOString(), herdr_session_id: null,
          heartbeat_at: NOW.toISOString(), expires_at: "2030-01-01T00:00:00.000Z",
          implementation_version: "test",
        },
        inspector: deadInspector,
      });
      // Drift.
      expect(() => applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: "0".repeat(64),
        coordinatorInstanceId: "coord-1", apply: true,
      })).toThrow(/drifted/);
      // Plan mode writes nothing.
      const planned = applyMigration({
        runtimeRoot, proposal, seed, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: false,
      });
      expect(planned.status).toBe("planned");
      expect(planned.planned_actions).toContain("book-a:register-canonical");
      expect(existsSync(join(runtimeRoot, "migrations"))).toBe(false);
      // Withheld provenance leaves an explicit blocker.
      const seedWithheld = seedFor(proposal, {
        provenance_decisions: [{artifact: "human-editorial-review", admit: false, basis: "no review record for the legacy acceptance"}],
      });
      const withheld = applyMigration({
        runtimeRoot, proposal, seed: seedWithheld, currentRepositoryFingerprint: FINGERPRINT(),
        coordinatorInstanceId: "coord-1", apply: true,
      });
      expect(withheld.result?.blocker_count).toBe(1);
      expect(listBlockers(runtimeRoot, "book-a")[0]?.resolver_class).toBe("human-review");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("baseline adoption", () => {
  const fakeRunner = (milestone: string | null, gate: string, status: "passed" | "failed"): ScanRunner => {
    let used = false;
    return () => {
      if (used) throw new Error("scan must be injected once");
      used = true;
      return {
        failed: false,
        report: {
          book: "book", release: false, milestone,
          first_blocker: milestone === null ? {milestone: gate, errors: ["first exact blocker"]} : null,
        },
      };
    };
  };

  it("adopts a verifiable book end to end: attempt, epoch, lease, observation, acceptance, handoff, release", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      const workspace = makeMappedBook(examples, "book-a");
      registerBook(runtimeRoot, "book-a");
      const report = adoptBaseline({
        runtimeRoot, repositoryRoot: realRepositoryRoot, presentationId: "book-a", workspaceRoot: workspace,
        coordinatorInstanceId: "coord-1", batchId: "migration-batch",
        inspector: deadInspector,
        runner: fakeRunner("mapped", "gap-accepted", "passed"),
        now: () => NOW,
      });
      expect(report.status).toBe("adopted");
      expect(report.milestone).toBe("mapped");
      expect(report.epoch).toBe(1);
      expect(report.acceptanceEventId).toBeTruthy();
      expect(report.handoffWritten).toBe(true);
      expect(report.checkpointCreated).toBe(true);
      expect(showAttempt(runtimeRoot, report.attemptId)?.state).toBe("settled");
      // Lease released.
      expect(showLease(runtimeRoot, "book:book-a")).toBeNull();
      // Handoff v2 on disk.
      const handoff = JSON.parse(readFileSync(join(workspace, "book-build", "handoff.json"), "utf8"));
      expect(handoff.schema_version).toBe(2);
      expect(handoff.milestone).toBe("mapped");
      // Accepted event present on a healthy chain.
      const chain = verifyChain(runtimeRoot, "presentations/book-a");
      expect(chain.problems).toEqual([]);
      expect(chain.head?.payload_type).toBe("gate-accepted");
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("a failed adoption stays registered and visibly blocked with no acceptance", () => {
    const {root, runtimeRoot, repositoryRoot, examples} = setup();
    try {
      const workspace = join(examples, "empty-book");
      mkdirSync(join(workspace, "book-build"), {recursive: true});
      registerBook(runtimeRoot, "empty-book");
      const report = adoptBaseline({
        runtimeRoot, repositoryRoot: realRepositoryRoot, presentationId: "empty-book", workspaceRoot: workspace,
        coordinatorInstanceId: "coord-1", batchId: "migration-batch",
        inspector: deadInspector,
        runner: fakeRunner(null, "mapped", "failed"),
        now: () => NOW,
      });
      expect(report.status).toBe("blocked");
      expect(report.acceptanceEventId).toBeNull();
      expect(report.blockerId).toBeTruthy();
      expect(showAttempt(runtimeRoot, report.attemptId)?.state).toBe("settled");
      expect(showLease(runtimeRoot, "book:empty-book")).toBeNull();
      // No handoff was projected for an unproven book.
      expect(existsSync(join(workspace, "book-build", "handoff.json"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("refuses an unregistered presentation before allocating an attempt", () => {
    const {root, runtimeRoot, examples} = setup();
    try {
      const workspace = join(examples, "unregistered");
      mkdirSync(join(workspace, "book-build"), {recursive: true});

      expect(() => adoptBaseline({
        runtimeRoot, repositoryRoot: realRepositoryRoot,
        presentationId: "unregistered", workspaceRoot: workspace,
        coordinatorInstanceId: "coord-1", batchId: "migration-batch",
        inspector: deadInspector,
        runner: fakeRunner(null, "mapped", "failed"),
        now: () => NOW,
      })).toThrow(/registered/);

      expect(existsSync(join(runtimeRoot, "attempts"))).toBe(false);
      expect(existsSync(join(runtimeRoot, "epochs"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("reuses an unchanged adoption blocker without allocating another attempt or epoch", () => {
    const {root, runtimeRoot, examples} = setup();
    try {
      const workspace = join(examples, "blocked-book");
      mkdirSync(join(workspace, "book-build"), {recursive: true});
      registerBook(runtimeRoot, "blocked-book");
      const input = {
        runtimeRoot, repositoryRoot: realRepositoryRoot,
        presentationId: "blocked-book", workspaceRoot: workspace,
        coordinatorInstanceId: "coord-1", batchId: "migration-batch",
        inspector: deadInspector,
        now: () => NOW,
      };

      const first = adoptBaseline({...input, runner: fakeRunner(null, "mapped", "failed")});
      const second = adoptBaseline({...input, runner: fakeRunner(null, "mapped", "failed")});

      expect(second.blockerId).toBe(first.blockerId);
      expect(second.attemptId).toBe(first.attemptId);
      expect(second.epoch).toBe(first.epoch);
      expect(listBlockers(runtimeRoot, "blocked-book")).toHaveLength(1);
      expect(readFileSync(join(runtimeRoot, "epochs", "books", "blocked-book", "head.json"), "utf8"))
        .toContain('"epoch":1');
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});

describe("runtime history repair", () => {
  it("quarantines unsettled attempts without deleting or renumbering epochs", () => {
    const {root, runtimeRoot} = setup();
    try {
      for (const attemptId of ["attempt-1", "attempt-2"]) {
        createAttempt(runtimeRoot, {
          attempt_id: attemptId,
          resource_id: "book:book-a",
          batch_id: "migration-baseline",
          presentation_id: "book-a",
          purpose: "migration-verification",
          state: "allocated",
          created_at: NOW.toISOString(),
          settled_at: null,
        });
        allocateEpoch(runtimeRoot, {
          resource_id: "book:book-a",
          attempt_id: attemptId,
          allocated_at: NOW.toISOString(),
        });
      }

      const plan = planHistoryRepair(runtimeRoot, NOW.toISOString());
      expect(plan.attempts.map((attempt) => attempt.attempt_id))
        .toEqual(["attempt-1", "attempt-2"]);
      const report = applyHistoryRepair(runtimeRoot, plan, NOW.toISOString());

      expect(report.quarantined).toBe(2);
      expect(showAttempt(runtimeRoot, "attempt-1")?.state).toBe("quarantined");
      expect(showAttempt(runtimeRoot, "attempt-2")?.state).toBe("quarantined");
      expect(readFileSync(join(runtimeRoot, "epochs", "books", "book-a", "head.json"), "utf8"))
        .toContain('"epoch":2');
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("moves unbound pre-I332 adoption blockers into recoverable quarantine", () => {
    const {root, runtimeRoot} = setup();
    try {
      createBlocker(runtimeRoot, {blocker_id: "blk-adopt-book-a-mapped", presentation_id: "book-a",
        resource_id: "book:book-a", resolver_class: "editorial-work", reason: "legacy mapping blocker",
        unblock_evidence_sha256: "a".repeat(64), created_at: NOW.toISOString(), lease_retained: false});
      const plan = planHistoryRepair(runtimeRoot, NOW.toISOString());
      expect(plan.blockers.map((blocker) => blocker.blocker_id)).toEqual(["blk-adopt-book-a-mapped"]);
      const report = applyHistoryRepair(runtimeRoot, plan, NOW.toISOString());
      expect(report.quarantined_blockers).toBe(1);
      expect(listBlockers(runtimeRoot)).toEqual([]);
      expect(existsSync(join(runtimeRoot, "quarantine", "blockers", "blk-adopt-book-a-mapped.json"))).toBe(true);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
