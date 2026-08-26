// The canonical gate catalog: every CL-21 milestone boundary with its
// prerequisite, canonical predicate, validator bundle, invalidation inputs,
// finding adapter, and checkpoint policy. The canonical predicates live in
// the repository's booklib validators; BookOps observes, never redefines.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface GateDefinition {
  gateId: string;
  reviewAdapterId: string;
  prerequisite: string | null;
  predicate: string;
  validatorBundlePaths: string[];
  invalidationInputs: string[];
  checkpointRequired: boolean;
  humanEvidenceRequired: boolean;
  agentVerificationRequired: boolean;
}

export const GATE_CATALOG: GateDefinition[] = [
  {
    gateId: "mapped",
    reviewAdapterId: "mapped",
    prerequisite: null,
    predicate: "booklib:derive-milestone/mapped",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/booklib/schema-runtime.mjs",
      "scripts/booklib/ledger-schema.json",
    ],
    invalidationInputs: ["book-build/source-manifest.json", "book-build/source-unit-map.json"],
    checkpointRequired: false,
    humanEvidenceRequired: false,
    agentVerificationRequired: false,
  },
  {
    gateId: "gap-accepted",
    reviewAdapterId: "gap-accepted",
    prerequisite: "mapped",
    predicate: "booklib:derive-milestone/gap-accepted",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/booklib/schema-runtime.mjs",
      "scripts/booklib/ledger-schema.json",
    ],
    invalidationInputs: ["book-build/coverage-ledger.json", "book-build/concept-inventory.json"],
    checkpointRequired: false,
    humanEvidenceRequired: false,
    agentVerificationRequired: true,
  },
  {
    gateId: "graph-approved",
    reviewAdapterId: "graph-approved",
    prerequisite: "gap-accepted",
    predicate: "booklib:derive-milestone/graph-approved",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/booklib/schema-runtime.mjs",
      "scripts/booklib/ledger-schema.json",
    ],
    invalidationInputs: [
      "book-build/claim-ledger.json",
      "book-build/thread-skeleton.json",
      "book-build/book-profile.json",
    ],
    checkpointRequired: true,
    humanEvidenceRequired: true,
    agentVerificationRequired: false,
  },
  {
    gateId: "sections-authored",
    reviewAdapterId: "sections-authored",
    prerequisite: "graph-approved",
    predicate: "booklib:derive-milestone/sections-authored",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/book-rewrite/section-schema.json",
    ],
    invalidationInputs: ["book-build/sections", "book-build/chapters.json"],
    checkpointRequired: true,
    humanEvidenceRequired: false,
    agentVerificationRequired: false,
  },
  {
    gateId: "rendered",
    reviewAdapterId: "rendered",
    prerequisite: "sections-authored",
    predicate: "booklib:derive-milestone/rendered",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/render-notes.mjs",
      "scripts/book-rewrite/gen-book.mjs",
      "scripts/book-rewrite/validate-notes.mjs",
    ],
    invalidationInputs: ["notes"],
    checkpointRequired: false,
    humanEvidenceRequired: false,
    agentVerificationRequired: false,
  },
  {
    gateId: "decoder-accepted",
    reviewAdapterId: "decoder-accepted",
    prerequisite: "rendered",
    predicate: "booklib:derive-milestone/decoder-accepted",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
    ],
    invalidationInputs: ["book-build/validation-report.json", "notes"],
    checkpointRequired: false,
    humanEvidenceRequired: false,
    agentVerificationRequired: true,
  },
  {
    gateId: "private-authoring-complete",
    reviewAdapterId: "private-authoring-complete",
    prerequisite: "decoder-accepted",
    predicate: "booklib:derive-milestone/private-authoring-complete",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/booklib/ledger-schema.json",
    ],
    invalidationInputs: [
      "book-build/visual-inventory.json",
      "book-build/book-config.json",
      "image-manifest.json",
      "meta.json",
    ],
    checkpointRequired: true,
    humanEvidenceRequired: true,
    agentVerificationRequired: false,
  },
  {
    gateId: "release-eligible",
    reviewAdapterId: "release-eligible",
    prerequisite: "private-authoring-complete",
    predicate: "booklib:derive-milestone/release-eligible",
    validatorBundlePaths: [
      "scripts/booklib/derive-milestone.mjs",
      "scripts/booklib/validate-ledgers.mjs",
      "scripts/book-rewrite/audit-quote-integrity.mjs",
    ],
    invalidationInputs: ["book-build/quote-review.json", "meta.json"],
    checkpointRequired: true,
    humanEvidenceRequired: false,
    agentVerificationRequired: false,
  },
];

// Conservative validator-bundle fingerprint: hashes the exact bytes of the
// involved booklib/book-rewrite sources so any validator change invalidates
// dependent observations.
export function validatorBundleFingerprint(repositoryRoot: string, gate: GateDefinition): string {
  const hash = createHash("sha256");
  for (const relative of gate.validatorBundlePaths) {
    hash.update(relative);
    hash.update("\0");
    hash.update(readFileSync(join(repositoryRoot, relative)));
    hash.update("\0");
  }
  return hash.digest("hex");
}
