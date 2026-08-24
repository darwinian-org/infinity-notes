// Migration contracts: the deterministic proposal, the reviewed seed
// manifest of explicit decisions, and the immutable migration result.
export type ProposedDisposition =
  | "canonical-v2"
  | "legacy-v1-blocked"
  | "inventory-only"
  | "nested-multilingual"
  | "duplicate-identity-alias"
  | "malformed-json"
  | "external-live-only"
  | "catalog-conflict";

export interface ProposalPresentation {
  presentation_id: string;
  disposition_proposed: ProposedDisposition;
  evidence: {
    metadata_present: boolean;
    manifest_schema: number | null;
    manifest_stage: string | null;
    handoff_schema: number | null;
    handoff_status: string | null;
    alias_target: string | null;
    nested_presentations: string[];
    catalog_ids_missing_locally: string[];
    malformed_artifacts: string[];
  };
}

export interface MigrationProposal {
  schema_version: 1;
  kind: "migration/proposal";
  generated_at: string;
  repository_fingerprint: string;
  presentations: ProposalPresentation[];
}

export type SeedDecision =
  | "retain-existing"
  | "register-canonical"
  | "register-inventory-only"
  | "register-nested"
  | "register-external"
  | "exclude"
  | "block-legacy-v1"
  | "block-identity-conflict";

export interface ProvenanceDecision {
  artifact: string;
  admit: boolean;
  basis: string;
}

export interface SeedEntry {
  presentation_id: string;
  decision: SeedDecision;
  workspace_root: string | null;
  nested_presentations: string[];
  external_evidence: {
    remote_catalog_sha256: string;
    disposition: "external-only" | "excluded";
    disposition_rationale: string;
    retention: "keep" | "review";
  } | null;
  provenance_decisions: ProvenanceDecision[];
}

export interface SeedManifest {
  schema_version: 1;
  kind: "migration/seed";
  reviewed_by: string;
  reviewed_at: string;
  entries: SeedEntry[];
}

export interface MigrationResult {
  schema_version: 1;
  kind: "migration";
  migration_id: string;
  proposal_sha256: string;
  seed_sha256: string;
  repository_fingerprint: string;
  applied_at: string;
  created_record_count: number;
  blocker_count: number;
  event_heads: Record<string, string>;
  excluded: string[];
  reviewed_by: string;
  reviewed_at: string;
}
