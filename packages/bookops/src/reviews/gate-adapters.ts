export type ReviewView =
  | "source-map"
  | "coverage"
  | "graph"
  | "sections"
  | "reader-preview"
  | "decoder"
  | "whole-book"
  | "release"
  | "operation";

export type ReviewRemotePolicy = "forbidden" | "public-safe-render-only";

export interface ReviewGateAdapter {
  gateId: string;
  view: ReviewView;
  localArtifactPaths: readonly string[];
  remotePolicy: ReviewRemotePolicy;
  materialQuestions: readonly string[];
  decisionContract: string | null;
  applyAdapter: string | null;
}

function gate(value: ReviewGateAdapter): ReviewGateAdapter {
  return Object.freeze({...value,
    localArtifactPaths: Object.freeze([...value.localArtifactPaths]),
    materialQuestions: Object.freeze([...value.materialQuestions])});
}

export const REVIEW_GATE_ADAPTERS: Readonly<Record<string, ReviewGateAdapter>> = Object.freeze({
  mapped: gate({gateId: "mapped", view: "source-map",
    localArtifactPaths: ["book-build/source-manifest.json", "book-build/source-unit-map.json"],
    remotePolicy: "forbidden",
    materialQuestions: ["Does the map preserve every finalized source unit and its role?"],
    decisionContract: null, applyAdapter: null}),
  "gap-accepted": gate({gateId: "gap-accepted", view: "coverage",
    localArtifactPaths: [
      "book-build/source-manifest.json", "book-build/source-unit-map.json",
      "book-build/coverage-ledger.json", "book-build/concept-inventory.json",
      "book-build/claim-ledger.json", "book-build/thread-skeleton.json",
      "book-build/book-profile.json", "book-build/visual-inventory.json",
      "book-build/image-manifest.json", "book-build/chapter-map.md",
    ],
    remotePolicy: "forbidden",
    materialQuestions: [
      "Does every source unit have adequate and accurately attributed coverage?",
      "Do the proposed claims, concepts, exclusions, and gaps preserve material qualifications?",
    ],
    decisionContract: "review/decision", applyAdapter: "gap-review"}),
  "graph-approved": gate({gateId: "graph-approved", view: "graph",
    localArtifactPaths: [
      "book-build/source-manifest.json", "book-build/source-unit-map.json",
      "book-build/coverage-ledger.json", "book-build/claim-ledger.json",
      "book-build/concept-inventory.json", "book-build/thread-skeleton.json",
      "book-build/book-profile.json", "book-build/visual-inventory.json",
      "book-build/image-manifest.json",
    ],
    remotePolicy: "forbidden",
    materialQuestions: [
      "Does the one-root hierarchy reconstruct the book rather than mirror its table of contents?",
      "Are every claim, sibling distinction, and parent edge source-grounded and materially distinct?",
    ],
    decisionContract: "review/decision", applyAdapter: "graph-review"}),
  "sections-authored": gate({gateId: "sections-authored", view: "sections",
    localArtifactPaths: ["book-build/sections", "book-build/chapters.json"],
    remotePolicy: "forbidden",
    materialQuestions: ["Do canonical decoder records satisfy their role floors and source bindings?"],
    decisionContract: null, applyAdapter: null}),
  rendered: gate({gateId: "rendered", view: "reader-preview",
    localArtifactPaths: ["notes", "meta.json", "book-build/image-manifest.json"],
    remotePolicy: "public-safe-render-only",
    materialQuestions: ["Does the deterministic reader preview realize the approved canonical records?"],
    decisionContract: null, applyAdapter: null}),
  "decoder-accepted": gate({gateId: "decoder-accepted", view: "decoder",
    localArtifactPaths: [
      "book-build/sections", "notes", "book-build/validation-report.json",
      "book-build/claim-ledger.json", "book-build/concept-inventory.json",
      "book-build/coverage-ledger.json",
    ],
    remotePolicy: "public-safe-render-only",
    materialQuestions: [
      "Does every rendered decoder explain its required functions at score 2?",
      "Do sampled root, branch, deep-thread, concept, Welcome, and About paths decompress faithfully?",
    ],
    decisionContract: "review/decision", applyAdapter: "decoder-review"}),
  "private-authoring-complete": gate({gateId: "private-authoring-complete", view: "whole-book",
    localArtifactPaths: [
      "notes/Welcome.md", "notes/About.md", "book-build/book-config.json", "meta.json",
      "book-build/visual-inventory.json", "book-build/image-manifest.json",
      "book-build/validation-report.json", "book-build/book-profile.json",
    ],
    remotePolicy: "public-safe-render-only",
    materialQuestions: [
      "Does Welcome compress the whole book into useful decode paths without misleading omissions?",
      "Are metadata, navigation, visuals, inventories, privacy, and curation readiness complete?",
    ],
    decisionContract: "review/decision", applyAdapter: "private-completion-review"}),
  "release-eligible": gate({gateId: "release-eligible", view: "release",
    localArtifactPaths: [
      "notes", "meta.json", "book-build/quote-review.json", "book-build/image-manifest.json",
      "book-build/validation-report.json", "book-build/book-profile.json",
    ],
    remotePolicy: "public-safe-render-only",
    materialQuestions: [
      "Are every public byte, quotation, visual, diagram, identity, and curation decision authorized?",
      "Does the release dossier match the exact deterministic public bundle?",
    ],
    decisionContract: "review/decision", applyAdapter: "release-eligibility-review"}),
});

export const OPERATION_REVIEW_ADAPTERS: Readonly<Record<string, ReviewGateAdapter>> = Object.freeze({
  "batch-authorization": gate({gateId: "batch-authorization", view: "operation",
    localArtifactPaths: [], remotePolicy: "forbidden",
    materialQuestions: ["Are scope, identities, dates, capacity, and revocation terms explicit?"],
    decisionContract: "batch/authorization", applyAdapter: "batch-authorization"}),
  "blocker-resolution": gate({gateId: "blocker-resolution", view: "operation",
    localArtifactPaths: [], remotePolicy: "forbidden",
    materialQuestions: ["Does fresh canonical evidence resolve the exact recorded blocker?"],
    decisionContract: "review/decision", applyAdapter: "blocker-resolution"}),
  "checkpoint-restore": gate({gateId: "checkpoint-restore", view: "operation",
    localArtifactPaths: [], remotePolicy: "forbidden",
    materialQuestions: ["Is the restore target exact, fenced, restorable, and free of unexplained newer work?"],
    decisionContract: "review/decision", applyAdapter: "checkpoint-restore"}),
  "runtime-reconciliation": gate({gateId: "runtime-reconciliation", view: "operation",
    localArtifactPaths: [], remotePolicy: "forbidden",
    materialQuestions: ["Does the reviewed plan repair runtime history without inventing outcomes?"],
    decisionContract: "review/decision", applyAdapter: "runtime-reconciliation"}),
  "curation-decision": gate({gateId: "curation-decision", view: "release",
    localArtifactPaths: [], remotePolicy: "public-safe-render-only",
    materialQuestions: ["Does every live catalog identity have one independently reviewed disposition?"],
    decisionContract: "curation/decision", applyAdapter: "curation-decision"}),
  "release-transition": gate({gateId: "release-transition", view: "release",
    localArtifactPaths: [], remotePolicy: "public-safe-render-only",
    materialQuestions: ["Does this exact reviewed input advance one immutable release transition safely?"],
    decisionContract: "release/reviewed-input", applyAdapter: "release-transition"}),
});
