// The non-destructive migration proposer. An authorization-safe scan that
// classifies every discovered presentation from metadata only: it never
// reads source candidates, normalized sources, or any private content —
// the artifact allowlist forbids those names outright.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { contractViolation } from "../domain/errors.ts";
import type { MigrationProposal, ProposedDisposition, ProposalPresentation } from "./contracts.ts";

// Metadata artifacts the proposer may read. Private source material is not
// on this list and can never be opened by a proposal scan.
const READABLE_ARTIFACTS = new Set([
  "meta.json",
  "source-manifest.json",
  "handoff.json",
]);

function readMetadataJson(path: string): {ok: true; value: unknown} | {ok: false} {
  try {
    return {ok: true, value: JSON.parse(readFileSync(path, "utf8"))};
  } catch {
    return {ok: false};
  }
}

export interface ProposeInput {
  repositoryRoot: string;
  examplesRoot: string;
  catalogIds: string[];
  generatedAt: string;
  fingerprintInventory?: (repositoryRoot: string) => string;
}

export function repositoryFingerprint(repositoryRoot: string): string {
  const hash = createHash("sha256");
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", repositoryRoot, ...args], {stdio: ["ignore", "pipe", "ignore"]}).toString();
  hash.update(git("rev-parse", "HEAD").trim());
  hash.update("\0");
  hash.update(git("status", "--porcelain").trim());
  return hash.digest("hex");
}

export function proposeMigration({
  repositoryRoot, examplesRoot, catalogIds, generatedAt,
  fingerprintInventory = repositoryFingerprint,
}: ProposeInput): MigrationProposal {
  const presentations: ProposalPresentation[] = [];
  const presentIds = new Set<string>();

  const scanDirectory = (directory: string, id: string): ProposalPresentation => {
    const evidence: ProposalPresentation["evidence"] = {
      metadata_present: false,
      manifest_schema: null,
      manifest_stage: null,
      handoff_schema: null,
      handoff_status: null,
      alias_target: null,
      nested_presentations: [],
      catalog_ids_missing_locally: [],
      malformed_artifacts: [],
    };
    const metaPath = join(directory, "meta.json");
    if (existsSync(metaPath)) {
      const stats = lstatSync(metaPath);
      if (stats.isSymbolicLink()) {
        evidence.alias_target = "symlink";
      } else if (!readMetadataJson(metaPath).ok) {
        evidence.malformed_artifacts.push("meta.json");
      }
      evidence.metadata_present = true;
    }
    const build = join(directory, "book-build");
    if (existsSync(build)) {
      for (const name of readdirSync(build)) {
        if (!READABLE_ARTIFACTS.has(name) || !name.endsWith(".json")) continue;
        if (lstatSync(join(build, name)).isSymbolicLink()) continue;
        const parsed = readMetadataJson(join(build, name));
        if (!parsed.ok) {
          evidence.malformed_artifacts.push(`book-build/${name}`);
          continue;
        }
        const value = parsed.value as Record<string, unknown>;
        if (name === "source-manifest.json") {
          evidence.manifest_schema = typeof value.schema_version === "number" ? value.schema_version : null;
          evidence.manifest_stage = typeof value.stage === "string" ? value.stage : null;
        }
        if (name === "handoff.json") {
          evidence.handoff_schema = typeof value.schema_version === "number" ? value.schema_version : null;
          evidence.handoff_status = typeof value.status === "string" ? value.status : null;
        }
      }
    }
    // Nested multilingual presentations (metadata beneath nested dirs).
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      if (!entry.isDirectory()) continue;
      if (existsSync(join(directory, entry.name, "meta.json"))) {
        evidence.nested_presentations.push(`${id}/${entry.name}`);
      }
    }
    return {presentation_id: id, disposition_proposed: "canonical-v2", evidence};
  };

  for (const entry of readdirSync(examplesRoot, {withFileTypes: true}).sort((l, r) => (l.name < r.name ? -1 : 1))) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const directory = join(examplesRoot, entry.name);
    const record = scanDirectory(directory, entry.name);
    presentIds.add(entry.name);

    let disposition: ProposedDisposition = "canonical-v2";
    if (record.evidence.malformed_artifacts.length > 0) {
      disposition = "malformed-json";
    } else if (record.evidence.alias_target !== null) {
      disposition = "duplicate-identity-alias";
    } else if (record.evidence.nested_presentations.length > 0 && !record.evidence.metadata_present) {
      disposition = "nested-multilingual";
    } else if (!record.evidence.metadata_present && record.evidence.nested_presentations.length > 0) {
      disposition = "nested-multilingual";
    } else if (record.evidence.manifest_schema === 1) {
      disposition = "legacy-v1-blocked";
    } else if (!record.evidence.metadata_present) {
      disposition = "inventory-only";
    } else if (record.evidence.manifest_schema === null && record.evidence.handoff_schema !== null) {
      disposition = "inventory-only";
    } else if (record.evidence.manifest_schema === null) {
      disposition = "inventory-only";
    }
    presentations.push({...record, disposition_proposed: disposition});
  }

  // Published catalog identities without a local workspace.
  const missingLocally = catalogIds
    .filter((id) => !presentIds.has(id))
    .sort((l, r) => (l < r ? -1 : 1));
  if (missingLocally.length > 0) {
    presentations.push({
      presentation_id: "__external_catalog__",
      disposition_proposed: "external-live-only",
      evidence: {
        metadata_present: false,
        manifest_schema: null,
        manifest_stage: null,
        handoff_schema: null,
        handoff_status: null,
        alias_target: null,
        nested_presentations: [],
        catalog_ids_missing_locally: missingLocally,
        malformed_artifacts: [],
      },
    });
  }

  return {
    schema_version: 1,
    kind: "migration/proposal",
    generated_at: generatedAt,
    repository_fingerprint: fingerprintInventory(repositoryRoot),
    presentations,
  };
}

export function proposalSha256(proposal: MigrationProposal): string {
  return sha256Hex(canonicalJson(proposal));
}

export function seedSha256(seed: unknown): string {
  return sha256Hex(canonicalJson(seed));
}

export function assertSeedCoversProposal(proposal: MigrationProposal, seed: {entries: {presentation_id: string}[]}): void {
  const proposalIds = new Set(proposal.presentations.map((p) => p.presentation_id));
  const seedIds = new Set(seed.entries.map((e) => e.presentation_id));
  const missing = [...proposalIds].filter((id) => !seedIds.has(id));
  if (missing.length > 0) {
    throw contractViolation(
      `seed manifest is missing reviewed decisions for: ${missing.join(", ")}`,
    );
  }
  const extra = [...seedIds].filter((id) => !proposalIds.has(id));
  if (extra.length > 0) {
    throw contractViolation(
      `seed manifest decides unknown presentations: ${extra.join(", ")}`,
    );
  }
}
