import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {contractViolation} from "../domain/errors.ts";
import {listLocalPresentations} from "../stores/registry.ts";
import type {MigrationProposal, SeedEntry, SeedManifest} from "./contracts.ts";

function identityBlocked(runtimeRoot: string): Set<string> {
  const directory = join(runtimeRoot, "blockers");
  const blocked = new Set<string>();
  if (!existsSync(directory)) return blocked;
  for (const name of readdirSync(directory).filter((entry) => entry.endsWith(".json"))) {
    try {
      const record = JSON.parse(readFileSync(join(directory, name), "utf8")) as Record<string, unknown>;
      if (record.resolver_class === "human-identity-resolution" && typeof record.presentation_id === "string") {
        blocked.add(record.presentation_id);
      }
    } catch {
      throw contractViolation(`cannot build successor seed from malformed blocker: ${name}`);
    }
  }
  return blocked;
}

const entry = (presentationId: string, decision: SeedEntry["decision"], workspaceRoot: string | null): SeedEntry => ({
  presentation_id: presentationId,
  decision,
  workspace_root: workspaceRoot,
  nested_presentations: [],
  external_evidence: null,
  provenance_decisions: [],
});

export function buildSuccessorSeed({proposal, runtimeRoot, cohortIds, reviewedBy, reviewedAt}: {
  proposal: MigrationProposal;
  runtimeRoot: string;
  cohortIds: string[];
  reviewedBy: string;
  reviewedAt: string;
}): SeedManifest {
  if (!reviewedBy.trim() || Number.isNaN(Date.parse(reviewedAt))) throw contractViolation("successor seed requires explicit reviewer evidence and timestamp");
  const existing = new Set(listLocalPresentations(runtimeRoot));
  const cohort = new Set(cohortIds);
  if (cohort.size !== cohortIds.length) throw contractViolation("successor seed cohort contains duplicate identities");
  const identityBlockers = identityBlocked(runtimeRoot);
  const externalDirectory = join(runtimeRoot, "registry", "external");
  const entries: SeedEntry[] = [];
  for (const presentation of proposal.presentations) {
    const id = presentation.presentation_id;
    if (existing.has(id)) {
      entries.push(entry(id, "retain-existing", `examples/${id}`));
      continue;
    }
    if (cohort.has(id)) {
      if (presentation.disposition_proposed !== "canonical-v2") {
        throw contractViolation(`cohort presentation is not canonical-v2: ${id}`);
      }
      entries.push(entry(id, "register-canonical", `examples/${id}`));
      continue;
    }
    const nestedAlreadyRegistered = presentation.disposition_proposed === "nested-multilingual" &&
      presentation.evidence.nested_presentations.length > 0 &&
      presentation.evidence.nested_presentations.every((nested) => existing.has(nested.replace("/", "-")));
    const externalAlreadyRecorded = existsSync(join(externalDirectory, `${id}.json`));
    if (nestedAlreadyRegistered || externalAlreadyRecorded || identityBlockers.has(id)) {
      entries.push(entry(id, "exclude", null));
      continue;
    }
    throw contractViolation(`no reviewed successor rule covers unregistered presentation: ${id}`);
  }
  for (const id of cohort) {
    if (!proposal.presentations.some((presentation) => presentation.presentation_id === id)) {
      throw contractViolation(`cohort presentation is missing from the complete proposal: ${id}`);
    }
  }
  return {schema_version: 1, kind: "migration/seed", reviewed_by: reviewedBy, reviewed_at: reviewedAt, entries};
}
