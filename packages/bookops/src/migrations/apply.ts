// Migration apply: registers reviewed records and present-tense baseline
// events under coordinator ownership. Apply structurally cannot create an
// execution batch, enroll the fleet, dispatch an author, import a
// historical attempt, or rewrite any editorial artifact.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { contractViolation } from "../domain/errors.ts";
import { MIGRATION } from "../domain/contracts.ts";
import { registerLocalPresentation, recordExternalPresentation, showLocalPresentation } from "../stores/registry.ts";
import { createBlocker } from "../domain/blockers.ts";
import { appendEvent } from "../stores/events.ts";
import { showCoordinatorOwnership } from "../coordinator/ownership.ts";
import type { MigrationProposal, MigrationResult, SeedManifest } from "./contracts.ts";

const NOW = () => new Date().toISOString();

export interface ApplyMigrationInput {
  runtimeRoot: string;
  proposal: MigrationProposal;
  seed: SeedManifest;
  currentRepositoryFingerprint: string;
  coordinatorInstanceId: string;
  apply: boolean;
}

export interface ApplyMigrationReport {
  status: "planned" | "applied" | "already-applied";
  result: MigrationResult | null;
  planned_actions: string[];
}

function migrationResultPath(runtimeRoot: string, migrationId: string): string {
  return join(runtimeRoot, "migrations", migrationId, "result.json");
}

export function applyMigration({
  runtimeRoot, proposal, seed, currentRepositoryFingerprint, coordinatorInstanceId, apply,
}: ApplyMigrationInput): ApplyMigrationReport {
  // Drift guard: the proposal must bind to the exact current inventory.
  if (proposal.repository_fingerprint !== currentRepositoryFingerprint) {
    throw contractViolation(
      "proposal repository fingerprint drifted; regenerate the proposal and re-review the seed (recovery: propose again, diff decisions, apply the successor)",
    );
  }

  const proposalHash = sha256Hex(canonicalJson(proposal));
  const seedHash = sha256Hex(canonicalJson(seed));
  const migrationId = `migration-${proposalHash.slice(0, 12)}`;

  const planned: string[] = [];
  for (const entry of seed.entries) {
    planned.push(`${entry.presentation_id}:${entry.decision}`);
  }

  if (!apply) {
    return {status: "planned", result: null, planned_actions: planned};
  }

  // Coordinator ownership is mandatory only at the explicit mutation
  // boundary. Planning is read-only and must not initialize runtime state.
  const ownership = showCoordinatorOwnership(runtimeRoot);
  if (ownership === null || ownership.coordinator_instance_id !== coordinatorInstanceId) {
    throw contractViolation("migration apply requires the requesting coordinator to own the store");
  }

  // Idempotence: an existing bound result means this exact proposal+seed
  // already applied; re-applying is a no-op.
  const resultPath = migrationResultPath(runtimeRoot, migrationId);
  if (existsSync(resultPath)) {
    const existing = readValidatedRecord<MigrationResult>(resultPath, MIGRATION);
    if (existing.proposal_sha256 === proposalHash && existing.seed_sha256 === seedHash) {
      return {status: "already-applied", result: existing, planned_actions: planned};
    }
    throw contractViolation(
      `migration ${migrationId} exists with different inputs; the prior operation is partially reconciled (recovery: inspect ${resultPath} and resolve the exact prior inputs)`,
    );
  }

  const now = NOW();
  let created = 0;
  let blockers = 0;
  const excluded: string[] = [];
  const eventHeads: Record<string, string> = {};

  for (const entry of seed.entries) {
    switch (entry.decision) {
      case "retain-existing": {
        if (showLocalPresentation(runtimeRoot, entry.presentation_id) === null) {
          throw contractViolation(
            `retain-existing requires a registered presentation: ${entry.presentation_id}`,
          );
        }
        break;
      }
      case "register-canonical": {
        registerLocalPresentation(runtimeRoot, {
          presentation_id: entry.presentation_id,
          workspace_root: entry.workspace_root ?? `examples/${entry.presentation_id}`,
          source_manifest_sha256: null,
          registered_at: now,
          status: "active",
          status_reason: "reviewed seed decision",
        });
        created += 1;
        const adopted = appendEvent(runtimeRoot, {
          event_id: sha256Hex(canonicalJson({presentation_id: entry.presentation_id, baseline_adopted_at: now})),
          scope_id: `presentations/${entry.presentation_id}`,
          predecessor_id: null,
          predecessor_sha256: null,
          payload_type: "baseline-adopted",
          payload: {
            presentation_id: entry.presentation_id,
            claim: "present-tense baseline adoption; milestone evidence comes only from fresh verification",
          },
          recorded_at: now,
        });
        eventHeads[adopted.scope_id] = adopted.event_id;
        // Provenance decisions that withhold human/semantic evidence leave
        // an explicit blocker rather than a silent gap.
        for (const decision of entry.provenance_decisions) {
          if (!decision.admit) {
            createBlocker(runtimeRoot, {
              blocker_id: `blk-${entry.presentation_id}-${decision.artifact}`.replace(/[^\w.-]/g, "-"),
              presentation_id: entry.presentation_id,
              resource_id: `book:${entry.presentation_id}`,
              resolver_class: decision.artifact.includes("decoder") ? "decoder-review" : "human-review",
              reason: `evidence '${decision.artifact}' not admitted: ${decision.basis}`,
              unblock_evidence_sha256: sha256Hex(canonicalJson({artifact: decision.artifact, entry: entry.presentation_id})),
              created_at: now,
              lease_retained: false,
            });
            blockers += 1;
          }
        }
        break;
      }
      case "register-inventory-only": {
        registerLocalPresentation(runtimeRoot, {
          presentation_id: entry.presentation_id,
          workspace_root: entry.workspace_root ?? `examples/${entry.presentation_id}`,
          source_manifest_sha256: null,
          registered_at: now,
          status: "active",
          status_reason: "inventory-only reviewed record",
        });
        created += 1;
        break;
      }
      case "register-nested": {
        for (const nested of entry.nested_presentations) {
          registerLocalPresentation(runtimeRoot, {
            presentation_id: nested.replace("/", "-"),
            workspace_root: `examples/${nested}`,
            source_manifest_sha256: null,
            registered_at: now,
            status: "active",
            status_reason: "reviewed nested multilingual workspace",
          });
          created += 1;
        }
        break;
      }
      case "register-external": {
        if (entry.external_evidence === null) {
          throw contractViolation(`external decision for ${entry.presentation_id} requires remote evidence`);
        }
        recordExternalPresentation(runtimeRoot, {
          presentation_id: entry.presentation_id,
          remote_catalog_sha256: entry.external_evidence.remote_catalog_sha256,
          observed_at: now,
          disposition: entry.external_evidence.disposition,
          disposition_rationale: entry.external_evidence.disposition_rationale,
          retention: entry.external_evidence.retention,
        });
        created += 1;
        const recorded = appendEvent(runtimeRoot, {
          event_id: sha256Hex(canonicalJson({external: entry.presentation_id, at: now})),
          scope_id: `presentations/${entry.presentation_id}`,
          predecessor_id: null,
          predecessor_sha256: null,
          payload_type: "external-inventory-recorded",
          payload: {presentation_id: entry.presentation_id, disposition: entry.external_evidence.disposition},
          recorded_at: now,
        });
        eventHeads[recorded.scope_id] = recorded.event_id;
        break;
      }
      case "exclude": {
        excluded.push(entry.presentation_id);
        break;
      }
      case "block-legacy-v1": {
        registerLocalPresentation(runtimeRoot, {
          presentation_id: entry.presentation_id,
          workspace_root: entry.workspace_root ?? `examples/${entry.presentation_id}`,
          source_manifest_sha256: null,
          registered_at: now,
          status: "active",
          status_reason: "registered with a staged-intake migration blocker",
        });
        created += 1;
        createBlocker(runtimeRoot, {
          blocker_id: `blk-${entry.presentation_id}-legacy-staged-intake`.replace(/[^\w.-]/g, "-"),
          presentation_id: entry.presentation_id,
          resource_id: `book:${entry.presentation_id}`,
          resolver_class: "staged-intake-migration",
          reason: "legacy-staged-intake-migration-required",
          unblock_evidence_sha256: sha256Hex(canonicalJson({legacy: entry.presentation_id})),
          created_at: now,
          lease_retained: false,
        });
        blockers += 1;
        break;
      }
      case "block-identity-conflict": {
        createBlocker(runtimeRoot, {
          blocker_id: `blk-${entry.presentation_id}-identity-conflict`.replace(/[^\w.-]/g, "-"),
          presentation_id: entry.presentation_id,
          resource_id: `book:${entry.presentation_id}`,
          resolver_class: "human-identity-resolution",
          reason: "conflicting presentation identities or paths require a human mapping decision",
          unblock_evidence_sha256: sha256Hex(canonicalJson({conflict: entry.presentation_id})),
          created_at: now,
          lease_retained: false,
        });
        blockers += 1;
        break;
      }
    }
  }

  const result: MigrationResult = {
    schema_version: 1,
    kind: "migration",
    migration_id: migrationId,
    proposal_sha256: proposalHash,
    seed_sha256: seedHash,
    repository_fingerprint: currentRepositoryFingerprint,
    applied_at: now,
    created_record_count: created,
    blocker_count: blockers,
    event_heads: eventHeads,
    excluded,
    reviewed_by: seed.reviewed_by,
    reviewed_at: seed.reviewed_at,
  };
  exclusiveCreateRecord(resultPath, result);
  exclusiveCreateRecord(join(runtimeRoot, "migrations", migrationId, "seed.json"), seed);
  return {status: "applied", result, planned_actions: planned};
}
