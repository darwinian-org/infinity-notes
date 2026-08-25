import {describe, expect, it, vi} from "vitest";
import {fetchReviewSession, toReviewSessionViewModel} from "./session-client";

const raw = {presentation_id: "book-a", title: "Book A", gate_id: "gap-accepted", prerequisite_gate: "mapped",
  packet_id: "a".repeat(64), status: "ready", blockers: [], changed_artifacts: ["claim.json"],
  material_questions: ["Is coverage complete?"], public_preview_eligible: false,
  human_decision_required: false, agent_verification_required: true,
  review_policy_state: "anchored", review_policy_sha256: "b".repeat(64),
  expected_reviewer: {identity: "Human Reviewer", role: "accountable editor"}};

describe("review session client", () => {
  it("maps the closed server projection into the browser view model", () => {
    expect(toReviewSessionViewModel(raw)).toEqual({presentationId: "book-a", title: "Book A",
      gateId: "gap-accepted", prerequisiteGate: "mapped", packetId: "a".repeat(64), status: "ready",
      blockers: [], changedArtifacts: ["claim.json"], materialQuestions: ["Is coverage complete?"],
      publicPreviewEligible: false, humanDecisionRequired: false, agentVerificationRequired: true,
      reviewPolicyState: "anchored", reviewPolicySha256: "b".repeat(64),
      expectedReviewer: {identity: "Human Reviewer", role: "accountable editor"}});
  });

  it("fails closed when session loading is not successful", async () => {
    const fetcher = vi.fn(async () => new Response("no", {status: 500}));
    await expect(fetchReviewSession(fetcher)).rejects.toThrow(/500/);
  });
});
