import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {findReviewSession, recordReviewSession, reusableReviewSession} from "../src/reviews/session-store.ts";

describe("private review session index", () => {
  it("finds the exact packet binding needed by one-command finish", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-review-store-"));
    try {
      const packet = {schema_version: 1, kind: "review/packet", packet_id: "a".repeat(64),
        presentation_id: "book-a", review_type: "gap-accepted", lead_identity: "Lead",
        generated_at: "2026-08-25T00:00:00.000Z", artifacts: [],
        decision_template: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []}};
      const session = {schema_version: 1, kind: "review/session", session_id: "b".repeat(64),
        presentation_id: "book-a", gate_id: "gap-accepted"};
      recordReviewSession({runtimeRoot, bookRoot: "/private/books/book-a", session, packet,
        recordedAt: "2026-08-25T00:00:00.000Z"});
      expect(findReviewSession(runtimeRoot, packet.packet_id)).toMatchObject({
        book_root: "/private/books/book-a", presentation_id: "book-a", packet_id: packet.packet_id,
      });
      expect(findReviewSession(runtimeRoot, "c".repeat(64))).toBeNull();
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("reuses the packet only while gate, validator, and every artifact hash remain exact", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-review-store-"));
    const artifact = {path: "book-build/map.json", sha256: "d".repeat(64), bytes: 10};
    const packet = {schema_version: 1, kind: "review/packet", packet_id: "a".repeat(64),
      presentation_id: "book-a", review_type: "gap-accepted", lead_identity: "Lead",
      generated_at: "2026-08-25T00:00:00.000Z", artifacts: [artifact],
      decision_template: {status: "pending", reviewer: null, reviewed_at: null, rationale: null, scores: []}};
    const session = {schema_version: 1, kind: "review/session", session_id: "b".repeat(64),
      presentation_id: "book-a", gate_id: "gap-accepted", validator_fingerprint: "c".repeat(64)};
    try {
      recordReviewSession({runtimeRoot, bookRoot: "/private/books/book-a", session, packet,
        recordedAt: "2026-08-25T00:00:00.000Z"});
      expect(reusableReviewSession(runtimeRoot, {presentationId: "book-a", bookRoot: "/private/books/book-a", gateId: "gap-accepted",
        validatorFingerprint: "c".repeat(64), artifacts: [artifact]})).not.toBeNull();
      expect(reusableReviewSession(runtimeRoot, {presentationId: "book-a", bookRoot: "/private/books/book-a", gateId: "gap-accepted",
        validatorFingerprint: "c".repeat(64), artifacts: [{...artifact, sha256: "e".repeat(64)}]})).toBeNull();
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });

  it("does not reuse a session after accountable review-policy drift", () => {
    const runtimeRoot = mkdtempSync(join(tmpdir(), "bookops-review-store-"));
    const artifact = {path: "book-build/claim-ledger.json", sha256: "d".repeat(64), bytes: 10,
      reviewable_core_sha256: "e".repeat(64)};
    const packet = {packet_id: "a".repeat(64), presentation_id: "book-a", review_type: "graph-approved",
      review_policy_sha256: "f".repeat(64), artifacts: [artifact]};
    const session = {session_id: "b".repeat(64), presentation_id: "book-a", gate_id: "graph-approved",
      validator_fingerprint: "c".repeat(64)};
    try {
      recordReviewSession({runtimeRoot, bookRoot: "/private/books/book-a", session, packet,
        recordedAt: "2026-08-25T00:00:00.000Z"});
      expect(reusableReviewSession(runtimeRoot, {presentationId: "book-a", bookRoot: "/private/books/book-a",
        gateId: "graph-approved", validatorFingerprint: "c".repeat(64),
        reviewPolicySha256: "0".repeat(64), artifacts: [artifact]})).toBeNull();
    } finally { rmSync(runtimeRoot, {recursive: true, force: true}); }
  });
});
