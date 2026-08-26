import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {describe, expect, it} from "vitest";
import {prepareReviewSession} from "../src/reviews/prepare.ts";
import {canonicalJson} from "@infinity-notes/review-contracts";

const REPOSITORY_ROOT = resolve(import.meta.dirname, "../../..");
const GAP_FILES = [
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/coverage-ledger.json",
  "book-build/concept-inventory.json",
  "book-build/claim-ledger.json",
  "book-build/thread-skeleton.json",
  "book-build/book-profile.json",
  "book-build/visual-inventory.json",
  "book-build/image-manifest.json",
  "book-build/chapter-map.md",
];

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-review-prepare-"));
  writeFileSync(join(root, "meta.json"), '{"id":"book-a"}\n');
  for (const path of GAP_FILES) {
    const target = join(root, path);
    mkdirSync(dirname(target), {recursive: true});
    writeFileSync(target, path.endsWith(".json") ? "{}\n" : "# Map\n");
  }
  return root;
}

describe("review session preparation", () => {
  it("prepares the earliest pending agent-verification gate with the exact declared dossier", () => {
    const bookRoot = fixture();
    try {
      const prepared = prepareReviewSession({
        repositoryRoot: REPOSITORY_ROOT,
        bookRoot,
        presentationId: "book-a",
        report: {book: bookRoot, release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: ["review pending"]}},
        generatedAt: "2026-08-25T00:00:00.000Z",
        leadIdentity: "Lead Editor",
      });
      expect(prepared.session.gate_id).toBe("gap-accepted");
      expect(prepared.packet.artifacts.map((item) => item.path)).toEqual([...GAP_FILES].sort());
      expect(prepared.session.status).toBe("ready");
      expect(prepared.session.blockers).toEqual([]);
      expect(prepared.session.public_preview_eligible).toBe(false);
      expect(prepared.session.remote_policy).toBe("forbidden");
      expect(prepared.session.human_decision_required).toBe(false);
      expect(prepared.session.agent_verification_required).toBe(true);
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });

  it("is deterministic for fixed evidence and reports artifact changes explicitly", () => {
    const bookRoot = fixture();
    try {
      const input = {
        repositoryRoot: REPOSITORY_ROOT,
        bookRoot,
        presentationId: "book-a",
        gateId: "gap-accepted",
        report: {book: bookRoot, release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: []}},
        generatedAt: "2026-08-25T00:00:00.000Z",
        leadIdentity: "Lead Editor",
      } as const;
      const first = prepareReviewSession(input);
      const second = prepareReviewSession({...input,
        previousArtifacts: Object.fromEntries(first.packet.artifacts.map((item) => [item.path, item.sha256]))});
      expect(second.session.session_id).toBe(first.session.session_id);
      expect(second.session.changed_artifacts).toEqual([]);

      writeFileSync(join(bookRoot, "book-build/claim-ledger.json"), "{\"changed\":true}\n");
      const changed = prepareReviewSession({...input,
        previousArtifacts: Object.fromEntries(first.packet.artifacts.map((item) => [item.path, item.sha256]))});
      expect(changed.session.changed_artifacts).toEqual(["book-build/claim-ledger.json"]);
      expect(changed.session.session_id).not.toBe(first.session.session_id);
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });

  it("blocks an incomplete dossier without pretending downstream review is ready", () => {
    const bookRoot = fixture();
    try {
      rmSync(join(bookRoot, "book-build/thread-skeleton.json"));
      const prepared = prepareReviewSession({
        repositoryRoot: REPOSITORY_ROOT,
        bookRoot,
        presentationId: "book-a",
        gateId: "gap-accepted",
        report: {book: bookRoot, release: false, milestone: "mapped",
          first_blocker: {milestone: "gap-accepted", errors: []}},
        generatedAt: "2026-08-25T00:00:00.000Z",
      });
      expect(prepared.session.status).toBe("blocked");
      expect(prepared.session.blockers).toContain("required review artifact is missing: book-build/thread-skeleton.json");
      expect(prepared.packet.artifacts.map((item) => item.path)).not.toContain("book-build/thread-skeleton.json");
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });

  it("blocks reader-architecture review until Welcome paths are canonical", () => {
    const bookRoot = fixture();
    try {
      mkdirSync(join(bookRoot, "notes"), {recursive: true});
      writeFileSync(join(bookRoot, "notes", "Welcome.md"), "# Welcome\n");
      writeFileSync(join(bookRoot, "notes", "About.md"), "# About\n");
      writeFileSync(join(bookRoot, "book-build", "validation-report.json"), "{}\n");
      writeFileSync(join(bookRoot, "book-build", "book-config.json"), JSON.stringify({root_thread: "Root",
        welcome: {summary: ["A proposed map."], reading_paths: [{label: "Root route",
          items: [{thread: "Root", description: "Decode the root."}]}]}}));
      const prepared = prepareReviewSession({repositoryRoot: REPOSITORY_ROOT, bookRoot,
        presentationId: "book-a", gateId: "private-authoring-complete",
        report: {book: bookRoot, release: false, milestone: "decoder-accepted",
          first_blocker: {milestone: "private-authoring-complete", errors: ["reader architecture pending"]}},
        generatedAt: "2026-08-25T00:00:00.000Z"});
      expect(prepared.session.status).toBe("blocked");
      expect(prepared.session.blockers.join("\n")).toMatch(/Welcome review requires at least 7 canonical reading paths/i);
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });

  it("opens reader-architecture review when only the human decision remains pending", () => {
    const bookRoot = fixture();
    try {
      mkdirSync(join(bookRoot, "notes"), {recursive: true});
      writeFileSync(join(bookRoot, "notes", "Welcome.md"), "# Welcome\n");
      writeFileSync(join(bookRoot, "notes", "About.md"), "# About\n");
      writeFileSync(join(bookRoot, "book-build", "validation-report.json"), "{}\n");
      const paths = Array.from({length: 7}, (_, index) => ({path_id: `path-${index + 1}`,
        label: `Route ${index + 1}`, status: "approved",
        rationale: `Route ${index + 1} preserves a distinct source-grounded entrance into the root argument.`,
        representative_claim_ids: ["C1"], items: [{thread: "Root", description: "Decode the root claim."}]}));
      const fingerprint = createHash("sha256").update(canonicalJson(paths)).digest("hex");
      writeFileSync(join(bookRoot, "book-build", "book-config.json"), JSON.stringify({root_thread: "Root",
        welcome: {summary: ["A complete map."], reading_paths: paths, paths_fingerprint: fingerprint,
          semantic_distinctness_review: {status: "pending", reviewer: null, reviewed_at: null, rationale: null}}}));
      writeFileSync(join(bookRoot, "book-build", "book-profile.json"), JSON.stringify({welcome_path_minimum: 7}));
      writeFileSync(join(bookRoot, "book-build", "claim-ledger.json"), JSON.stringify({claims: [],
        semantic_distinctness_review: {status: "pending"}}));
      writeFileSync(join(bookRoot, "book-build", "thread-skeleton.json"), JSON.stringify({threads: [
        {thread_name: "Root", claim_id: "C1", parent_thread_id: null, approval_status: "approved"},
      ]}));
      const prepared = prepareReviewSession({repositoryRoot: REPOSITORY_ROOT, bookRoot,
        presentationId: "book-a", gateId: "private-authoring-complete",
        report: {book: bookRoot, release: false, milestone: "decoder-accepted",
          first_blocker: {milestone: "private-authoring-complete", errors: ["human review pending"]}},
        generatedAt: "2026-08-25T00:00:00.000Z"});
      expect(prepared.session).toMatchObject({status: "ready", gate_id: "private-authoring-complete",
        blockers: [], human_decision_required: true, agent_verification_required: false});
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });

  it("prepares accountable graph review from the immutable gap-review identity anchor", () => {
    const bookRoot = fixture();
    try {
      mkdirSync(join(bookRoot, "book-build/reviews"), {recursive: true});
      const reviewer = {identity: "Human Reviewer", role: "accountable editor"};
      writeFileSync(join(bookRoot, "book-build/reviews/gap-accepted-aaaaaaaaaaaaaaaa.json"), JSON.stringify({
        schema_version: 1, kind: "review/decision", packet_id: "a".repeat(64), status: "approved", reviewer,
        reviewed_at: "2026-08-24T00:00:00.000Z",
        rationale: "I reviewed the exact coverage evidence and found no unresolved material gap.", scores: [],
      }));
      writeFileSync(join(bookRoot, "book-build/coverage-ledger.json"), JSON.stringify({schema_version: 1,
        units: [{source_unit_id: "u1", review_status: "independently_reviewed"}],
        aggregate_review: {status: "approved", reviewer, reviewed_at: "2026-08-24T00:00:00.000Z",
          rationale: "I reviewed the exact coverage evidence and found no unresolved material gap."}}));
      writeFileSync(join(bookRoot, "book-build/book-profile.json"), JSON.stringify({
        editorial_approval: {status: "pending"},
      }, null, 2));
      const prepared = prepareReviewSession({
        repositoryRoot: REPOSITORY_ROOT,
        bookRoot,
        presentationId: "book-a",
        gateId: "graph-approved",
        report: {book: bookRoot, release: false, milestone: "gap-accepted",
          first_blocker: {milestone: "graph-approved", errors: ["lead review pending"]}},
        generatedAt: "2026-08-25T00:00:00.000Z",
      });
      expect(prepared.session.status).toBe("ready");
      expect(prepared.session.blockers).toEqual([]);
      expect(prepared.session.human_decision_required).toBe(true);
      expect(prepared.session.agent_verification_required).toBe(false);
      expect(prepared.packet).toMatchObject({schema_version: 2, expected_reviewer: reviewer});
    } finally { rmSync(bookRoot, {recursive: true, force: true}); }
  });
});
