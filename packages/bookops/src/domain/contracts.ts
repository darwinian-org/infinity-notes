// Closed record contracts for every authoritative BookOps record shape.
// Unknown schema versions, unknown fields, duplicate set members, unsafe
// paths, fabricated non-applicable fields, invalid timestamps, and malformed
// hashes are rejected before any record is trusted.
import { contractViolation } from "./errors.ts";
import { canonicalJson } from "../evidence/fingerprint.ts";

const SHA256 = /^[a-f0-9]{64}$/;
const ISO8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function safeRelativePath(value: unknown): boolean {
  if (typeof value !== "string" || value.length === 0 || value.startsWith("/")
    || value.includes("\\") || /[\u0000-\u001f\u007f]/u.test(value)) return false;
  const segments = value.split("/");
  if (/^[A-Za-z]:$/u.test(segments[0] ?? "")) return false;
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== ".."
    && segment === segment.trim() && !segment.endsWith("."));
}

type FieldType =
  | "string"
  | "nonblank"
  | "integer"
  | "boolean"
  | "iso8601"
  | "sha256"
  | "relative-path"
  | "record"
  | "array"
  | "enum";

interface FieldSpec {
  type: FieldType;
  nullable?: boolean;
  values?: string[];
  items?: FieldSpec;
  fields?: Record<string, FieldSpec>;
  closed?: boolean;
  unique?: boolean;
}

export interface RecordContract {
  kind: string;
  schemaVersion: number;
  fields: Record<string, FieldSpec>;
}

function nonBlank(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function validateField(value: unknown, spec: FieldSpec, label: string, errors: string[]): void {
  if (value === null) {
    if (spec.nullable) return;
    errors.push(`${label} must not be null`);
    return;
  }
  switch (spec.type) {
    case "string":
      if (typeof value !== "string") errors.push(`${label} must be a string`);
      return;
    case "nonblank":
      if (!nonBlank(value)) errors.push(`${label} must be a non-blank string`);
      return;
    case "integer":
      if (typeof value !== "number" || !Number.isSafeInteger(value)) errors.push(`${label} must be a safe integer`);
      return;
    case "boolean":
      if (typeof value !== "boolean") errors.push(`${label} must be a boolean`);
      return;
    case "iso8601":
      if (typeof value !== "string" || !ISO8601.test(value) || Number.isNaN(Date.parse(value))) {
        errors.push(`${label} must be an ISO-8601 timestamp`);
      }
      return;
    case "sha256":
      if (typeof value !== "string" || !SHA256.test(value)) errors.push(`${label} must be a lowercase sha256 digest`);
      return;
    case "relative-path":
      if (!safeRelativePath(value)) errors.push(`${label} must be a safe relative path`);
      return;
    case "enum":
      if (!spec.values?.includes(String(value))) errors.push(`${label} must be one of ${spec.values?.join("|")}`);
      return;
    case "record": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        errors.push(`${label} must be an object`);
        return;
      }
      const fields = spec.fields ?? {};
      for (const [name, sub] of Object.entries(fields)) {
        if (name in value) validateField((value as Record<string, unknown>)[name], sub, `${label}.${name}`, errors);
        else if (!sub.nullable) errors.push(`${label}.${name} is required`);
      }
      if (spec.closed !== false) {
        for (const key of Object.keys(value)) {
          if (!(key in fields)) errors.push(`${label}.${key} is not an allowed field`);
        }
      }
      return;
    }
    case "array": {
      if (!Array.isArray(value)) {
        errors.push(`${label} must be an array`);
        return;
      }
      const seen = new Set<string>();
      value.forEach((item, index) => {
        if (spec.unique) {
          const key = canonicalJson(item);
          if (seen.has(key)) {
            errors.push(`${label} contains duplicate members`);
            return;
          }
          seen.add(key);
        }
        validateField(item, spec.items ?? {type: "string"}, `${label}[${index}]`, errors);
      });
      return;
    }
  }
}

export function validateRecord(value: unknown, contract: RecordContract): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw contractViolation(`${contract.kind} must be a JSON object`);
  }
  const record = value as Record<string, unknown>;
  const errors: string[] = [];
  if (record.schema_version !== contract.schemaVersion) {
    errors.push(`${contract.kind}.schema_version must be exact numeric ${contract.schemaVersion}`);
  }
  if (record.kind !== contract.kind) {
    errors.push(`${contract.kind}.kind must be exactly ${contract.kind}`);
  }
  for (const [name, spec] of Object.entries(contract.fields)) {
    if (name in record) {
      validateField(record[name], spec, `${contract.kind}.${name}`, errors);
    } else if (!spec.nullable) {
      errors.push(`${contract.kind}.${name} is required`);
    }
  }
  for (const key of Object.keys(record)) {
    if (key !== "schema_version" && key !== "kind" && !(key in contract.fields)) {
      errors.push(`${contract.kind}.${key} is not an allowed field`);
    }
  }
  if (errors.length > 0) {
    throw contractViolation(`${contract.kind} failed its contract:\n- ${errors.join("\n- ")}`);
  }
}

const processIdentity: FieldSpec = {
  type: "record",
  fields: {
    agent_session_id: {type: "nonblank"},
    pane_id: {type: "nonblank"},
    terminal_id: {type: "nonblank"},
    state_change_sequence: {type: "integer"},
    pane_revision: {type: "integer"},
    pid: {type: "integer"},
    process_started_at: {type: "iso8601"},
  },
  nullable: true,
};

export const LOCAL_REGISTRY: RecordContract = {
  kind: "registry/book/local",
  schemaVersion: 1,
  fields: {
    presentation_id: {type: "nonblank"},
    workspace_root: {type: "relative-path"},
    source_manifest_sha256: {type: "sha256", nullable: true},
    registered_at: {type: "iso8601"},
    status: {type: "enum", values: ["active", "paused", "retired"]},
    status_reason: {type: "nonblank"},
  },
};

export const EXTERNAL_REGISTRY: RecordContract = {
  kind: "registry/external",
  schemaVersion: 1,
  fields: {
    presentation_id: {type: "nonblank"},
    remote_catalog_sha256: {type: "sha256"},
    observed_at: {type: "iso8601"},
    disposition: {type: "enum", values: ["external-only", "excluded"]},
    disposition_rationale: {type: "nonblank"},
    retention: {type: "enum", values: ["keep", "review"]},
  },
};

export const BATCH: RecordContract = {
  kind: "batch",
  schemaVersion: 1,
  fields: {
    batch_id: {type: "nonblank"},
    created_at: {type: "iso8601"},
    author_slots: {type: "integer"},
    flex_verifier_slots: {type: "integer"},
    no_worktrees: {type: "boolean"},
    status: {type: "enum", values: ["open", "closed"]},
    immutable_since: {type: "iso8601", nullable: true},
    presentations: {type: "array", unique: true, items: {type: "nonblank"}},
    authorization_id: {type: "nonblank", nullable: true},
    authorization_sha256: {type: "sha256", nullable: true},
    closed_at: {type: "iso8601", nullable: true},
    closed_by: {type: "nonblank", nullable: true},
    closure_reason: {type: "nonblank", nullable: true},
  },
};

export const BATCH_AUTHORIZATION: RecordContract = {
  kind: "batch/authorization",
  schemaVersion: 1,
  fields: {
    authorization_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    authorized_at: {type: "iso8601"},
    effective_from: {type: "iso8601"},
    effective_until: {type: "iso8601"},
    authorized_by: {type: "nonblank"},
    revocation_state: {type: "enum", values: ["not-revoked", "revoked"]},
    revoked_at: {type: "iso8601", nullable: true},
    author_identities: {type: "array", unique: true, items: {type: "nonblank"}},
    reviewer_identities: {type: "array", unique: true, items: {type: "nonblank"}},
    reviewer_truth: {type: "record", fields: {
      human_only: {type: "boolean"},
      independent_from_authors: {type: "boolean"},
      synthetic_approvals_prohibited: {type: "boolean"},
    }},
    public_identity_scan: {type: "record", fields: {
      required_before_each_release: {type: "boolean"},
      comparison: {type: "enum", values: ["tracked-curation-vs-live-catalog"]},
      owner_disposition_on_mismatch: {type: "boolean"},
    }},
    repair_budget_per_presentation: {type: "integer"},
    max_parallel_production_releases: {type: "integer"},
    presentations: {type: "array", unique: true, items: {type: "nonblank"}},
  },
};

export const BATCH_AUTHORIZATION_V2: RecordContract = {
  kind: "batch/authorization",
  schemaVersion: 2,
  fields: {
    authorization_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    authorized_at: {type: "iso8601"},
    effective_from: {type: "iso8601"},
    effective_until: {type: "iso8601"},
    authorized_by: {type: "nonblank"},
    revocation_state: {type: "enum", values: ["not-revoked", "revoked"]},
    revoked_at: {type: "iso8601", nullable: true},
    author_identities: {type: "array", unique: true, items: {type: "nonblank"}},
    accountable_reviewer: {type: "record", fields: {
      identity: {type: "nonblank"}, role: {type: "nonblank"},
    }},
    reviewer_truth: {type: "record", fields: {
      human_only: {type: "boolean"},
      single_accountable_reviewer: {type: "boolean"},
      synthetic_approvals_prohibited: {type: "boolean"},
    }},
    public_identity_scan: {type: "record", fields: {
      required_before_each_release: {type: "boolean"},
      comparison: {type: "enum", values: ["tracked-curation-vs-live-catalog"]},
      owner_disposition_on_mismatch: {type: "boolean"},
    }},
    repair_budget_per_presentation: {type: "integer"},
    max_parallel_production_releases: {type: "integer"},
    presentations: {type: "array", unique: true, items: {type: "nonblank"}},
  },
};

export const BATCH_AUTHORIZATION_REVOCATION: RecordContract = {
  kind: "batch/authorization-revocation",
  schemaVersion: 1,
  fields: {
    authorization_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    revoked_at: {type: "iso8601"},
    revoked_by: {type: "nonblank"},
    reason: {type: "nonblank"},
  },
};

export const EVENT: RecordContract = {
  kind: "event",
  schemaVersion: 1,
  fields: {
    event_id: {type: "sha256"},
    scope_id: {type: "nonblank"},
    predecessor_id: {type: "sha256", nullable: true},
    predecessor_sha256: {type: "sha256", nullable: true},
    payload_type: {type: "nonblank"},
    payload: {type: "record", closed: false, fields: {}},
    recorded_at: {type: "iso8601"},
  },
};

export const GATE_OBSERVATION: RecordContract = {
  kind: "observation/gate",
  schemaVersion: 1,
  fields: {
    observation_id: {type: "sha256"},
    presentation_id: {type: "nonblank"},
    gate_id: {type: "nonblank"},
    canonical_workspace: {type: "relative-path"},
    artifact_fingerprint: {type: "sha256"},
    validator_bundle_fingerprint: {type: "sha256"},
    execution_environment_fingerprint: {type: "sha256"},
    authority_bindings_fingerprint: {type: "sha256"},
    external_state_fingerprint: {type: "sha256", nullable: true},
    checked_at: {type: "iso8601"},
    valid_until: {type: "iso8601", nullable: true},
    status: {type: "enum", values: ["passed", "failed"]},
    proven_milestone: {type: "nonblank", nullable: true},
    findings: {type: "array", items: {type: "record", closed: false, fields: {}}},
  },
};

export const GATE_ACCEPTANCE: RecordContract = {
  kind: "acceptance/gate",
  schemaVersion: 1,
  fields: {
    observation_id: {type: "sha256"},
    coordinator_instance_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    presentation_id: {type: "nonblank"},
    attempt_id: {type: "nonblank"},
    epoch: {type: "integer"},
    fencing_token_sha256: {type: "sha256"},
    accepted_at: {type: "iso8601"},
  },
};

export const ATTEMPT: RecordContract = {
  kind: "attempt",
  schemaVersion: 1,
  fields: {
    attempt_id: {type: "nonblank"},
    resource_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    presentation_id: {type: "nonblank", nullable: true},
    purpose: {type: "nonblank"},
    state: {type: "enum", values: ["allocated", "verified", "settled", "quarantined"]},
    created_at: {type: "iso8601"},
    settled_at: {type: "iso8601", nullable: true},
    terminal_reason: {type: "nonblank", nullable: true},
  },
};

export const EPOCH_ALLOCATION: RecordContract = {
  kind: "epoch/allocation",
  schemaVersion: 1,
  fields: {
    resource_id: {type: "nonblank"},
    epoch: {type: "integer"},
    attempt_id: {type: "nonblank"},
    allocated_at: {type: "iso8601"},
  },
};

export const EPOCH_HEAD: RecordContract = {
  kind: "epoch/head",
  schemaVersion: 1,
  fields: {
    resource_id: {type: "nonblank"},
    epoch: {type: "integer"},
  },
};

export const LEASE: RecordContract = {
  kind: "lease",
  schemaVersion: 1,
  fields: {
    resource_id: {type: "nonblank"},
    batch_id: {type: "nonblank"},
    presentation_id: {type: "nonblank", nullable: true},
    attempt_id: {type: "nonblank"},
    epoch: {type: "integer"},
    fencing_token_sha256: {type: "sha256"},
    coordinator_instance_id: {type: "nonblank"},
    herdr: processIdentity,
    milestone: {type: "nonblank", nullable: true},
    allowed_root: {type: "relative-path"},
    acquired_at: {type: "iso8601"},
    expires_at: {type: "iso8601"},
  },
};

export const BLOCKER: RecordContract = {
  kind: "blocker",
  schemaVersion: 1,
  fields: {
    blocker_id: {type: "nonblank"},
    presentation_id: {type: "nonblank", nullable: true},
    resource_id: {type: "nonblank"},
    resolver_class: {type: "nonblank"},
    reason: {type: "nonblank"},
    unblock_evidence_sha256: {type: "sha256"},
    gate_id: {type: "nonblank", nullable: true},
    blocked_observation_id: {type: "sha256", nullable: true},
    blocked_artifact_fingerprint: {type: "sha256", nullable: true},
    blocked_attempt_id: {type: "nonblank", nullable: true},
    blocked_epoch: {type: "integer", nullable: true},
    minimum_milestone: {type: "nonblank", nullable: true},
    created_at: {type: "iso8601"},
    lease_retained: {type: "boolean"},
  },
};

export const REVIEW_PACKET: RecordContract = {
  kind: "review/packet",
  schemaVersion: 1,
  fields: {
    packet_id: {type: "sha256"},
    presentation_id: {type: "nonblank"},
    review_type: {type: "nonblank"},
    lead_identity: {type: "nonblank", nullable: true},
    generated_at: {type: "iso8601"},
    artifacts: {type: "array", unique: true, items: {type: "record", fields: {
      path: {type: "relative-path"}, sha256: {type: "sha256"}, bytes: {type: "integer"},
    }}},
    decision_template: {type: "record", fields: {
      status: {type: "enum", values: ["pending"]},
      reviewer: {type: "record", nullable: true, fields: {}},
      reviewed_at: {type: "iso8601", nullable: true},
      rationale: {type: "nonblank", nullable: true},
      scores: {type: "array", items: {type: "record", closed: false, fields: {}}},
    }},
  },
};

export const REVIEW_PACKET_V2: RecordContract = {
  kind: "review/packet",
  schemaVersion: 2,
  fields: {
    packet_id: {type: "sha256"},
    presentation_id: {type: "nonblank"},
    review_type: {type: "nonblank"},
    review_policy_sha256: {type: "sha256", nullable: true},
    expected_reviewer: {type: "record", nullable: true, fields: {
      identity: {type: "nonblank"}, role: {type: "nonblank"},
    }},
    generated_at: {type: "iso8601"},
    artifacts: {type: "array", unique: true, items: {type: "record", fields: {
      path: {type: "relative-path"}, sha256: {type: "sha256"}, bytes: {type: "integer"},
      reviewable_core_sha256: {type: "sha256", nullable: true},
    }}},
    decision_template: {type: "record", fields: {
      status: {type: "enum", values: ["pending"]},
      reviewer: {type: "record", nullable: true, fields: {}},
      reviewed_at: {type: "iso8601", nullable: true},
      rationale: {type: "nonblank", nullable: true},
      scores: {type: "array", items: {type: "record", closed: false, fields: {}}},
    }},
  },
};

export const REVIEW_DECISION: RecordContract = {
  kind: "review/decision",
  schemaVersion: 1,
  fields: {
    packet_id: {type: "sha256"},
    status: {type: "enum", values: ["approved", "changes_requested", "rejected"]},
    reviewer: {type: "record", fields: {
      identity: {type: "nonblank"}, role: {type: "nonblank"},
    }},
    reviewed_at: {type: "iso8601"},
    rationale: {type: "nonblank"},
    scores: {type: "array", items: {type: "record", closed: false, fields: {}}},
  },
};

export const REVIEW_SESSION: RecordContract = {
  kind: "review/session",
  schemaVersion: 1,
  fields: {
    session_id: {type: "sha256"},
    presentation_id: {type: "nonblank"},
    gate_id: {type: "nonblank"},
    prerequisite_gate: {type: "nonblank", nullable: true},
    view: {type: "enum", values: [
      "source-map", "coverage", "graph", "sections", "reader-preview",
      "decoder", "whole-book", "release", "operation",
    ]},
    packet_id: {type: "sha256"},
    validator_fingerprint: {type: "sha256"},
    artifact_manifest_sha256: {type: "sha256"},
    generated_at: {type: "iso8601"},
    remote_policy: {type: "enum", values: ["forbidden", "public-safe-render-only"]},
    public_preview_eligible: {type: "boolean"},
    human_decision_required: {type: "boolean", nullable: true},
    agent_verification_required: {type: "boolean", nullable: true},
    material_questions: {type: "array", unique: true, items: {type: "nonblank"}},
    changed_artifacts: {type: "array", unique: true, items: {type: "relative-path"}},
    status: {type: "enum", values: ["ready", "blocked"]},
    blockers: {type: "array", unique: true, items: {type: "nonblank"}},
  },
};

export const CHECKPOINT: RecordContract = {
  kind: "checkpoint",
  schemaVersion: 1,
  fields: {
    checkpoint_id: {type: "sha256"},
    presentation_id: {type: "nonblank"},
    stage: {type: "nonblank"},
    restorable: {type: "boolean"},
    paths: {type: "array", unique: true, items: {type: "relative-path"}},
    files_manifest_sha256: {type: "sha256"},
    created_at: {type: "iso8601"},
  },
};

export const HANDOFF: RecordContract = {
  kind: "handoff",
  schemaVersion: 2,
  fields: {
    presentation_id: {type: "nonblank"},
    workspace_root: {type: "relative-path"},
    artifact_fingerprint: {type: "sha256"},
    milestone: {type: "nonblank"},
    gate_observations: {type: "array", unique: true, items: {type: "sha256"}},
    acceptance_event_ids: {type: "array", unique: true, items: {type: "sha256"}},
    checkpoint_id: {type: "sha256", nullable: true},
    batch_id: {type: "nonblank"},
    attempt_id: {type: "nonblank"},
    epoch: {type: "integer"},
    blockers: {type: "array", unique: true, items: {type: "nonblank"}},
    next_transition: {type: "nonblank"},
    decoder_binding_sha256: {type: "sha256", nullable: true},
    publication_reference: {type: "record", nullable: true, fields: {
      release_id: {type: "nonblank"},
      closure_sha256: {type: "sha256"},
    }},
    implementation_version: {type: "nonblank"},
    generated_at: {type: "iso8601"},
  },
};

export const MIGRATION: RecordContract = {
  kind: "migration",
  schemaVersion: 1,
  fields: {
    migration_id: {type: "nonblank"},
    proposal_sha256: {type: "sha256"},
    seed_sha256: {type: "sha256"},
    repository_fingerprint: {type: "sha256"},
    applied_at: {type: "iso8601"},
    created_record_count: {type: "integer"},
    blocker_count: {type: "integer"},
    event_heads: {type: "record", closed: false, fields: {}},
    excluded: {type: "array", unique: true, items: {type: "nonblank"}},
    reviewed_by: {type: "nonblank"},
    reviewed_at: {type: "iso8601"},
  },
};

export const VIEW: RecordContract = {
  kind: "view",
  schemaVersion: 1,
  fields: {
    view_id: {type: "nonblank"},
    content_sha256: {type: "sha256"},
    generated_at: {type: "iso8601"},
  },
};

export const RECORD_CONTRACTS: Record<string, RecordContract> = {
  [LOCAL_REGISTRY.kind]: LOCAL_REGISTRY,
  [EXTERNAL_REGISTRY.kind]: EXTERNAL_REGISTRY,
  [BATCH.kind]: BATCH,
  [BATCH_AUTHORIZATION.kind]: BATCH_AUTHORIZATION,
  [BATCH_AUTHORIZATION_REVOCATION.kind]: BATCH_AUTHORIZATION_REVOCATION,
  [EVENT.kind]: EVENT,
  [GATE_OBSERVATION.kind]: GATE_OBSERVATION,
  [GATE_ACCEPTANCE.kind]: GATE_ACCEPTANCE,
  [ATTEMPT.kind]: ATTEMPT,
  [EPOCH_ALLOCATION.kind]: EPOCH_ALLOCATION,
  [EPOCH_HEAD.kind]: EPOCH_HEAD,
  [LEASE.kind]: LEASE,
  [BLOCKER.kind]: BLOCKER,
  [REVIEW_PACKET.kind]: REVIEW_PACKET,
  [REVIEW_DECISION.kind]: REVIEW_DECISION,
  [REVIEW_SESSION.kind]: REVIEW_SESSION,
  [CHECKPOINT.kind]: CHECKPOINT,
  [HANDOFF.kind]: HANDOFF,
  [MIGRATION.kind]: MIGRATION,
  [VIEW.kind]: VIEW,
};
