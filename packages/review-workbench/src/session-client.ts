import type {ReviewSessionViewModel} from "./types";

interface RawSession {
  presentation_id: string;
  title: string;
  gate_id: string;
  prerequisite_gate: string | null;
  packet_id: string;
  status: "ready" | "blocked";
  blockers: string[];
  changed_artifacts: string[];
  material_questions: string[];
  public_preview_eligible: boolean;
  human_decision_required: boolean;
  agent_verification_required: boolean;
  review_policy_state?: "anchored" | "unanchored" | "legacy";
  review_policy_sha256?: string | null;
  expected_reviewer?: {identity: string; role: string} | null;
  view?: string;
  view_data?: Record<string, unknown>;
}

export function toReviewSessionViewModel(value: unknown): ReviewSessionViewModel {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("review session must be an object");
  const raw = value as Partial<RawSession>;
  if (typeof raw.presentation_id !== "string" || typeof raw.title !== "string" ||
    typeof raw.gate_id !== "string" || typeof raw.packet_id !== "string" ||
    (raw.status !== "ready" && raw.status !== "blocked") || !Array.isArray(raw.blockers) ||
    !Array.isArray(raw.changed_artifacts) || !Array.isArray(raw.material_questions) ||
    typeof raw.public_preview_eligible !== "boolean" || typeof raw.human_decision_required !== "boolean"
    || typeof raw.agent_verification_required !== "boolean") throw new Error("review session shape is invalid");
  if (raw.review_policy_state !== undefined && !["anchored", "unanchored", "legacy"].includes(raw.review_policy_state)) {
    throw new Error("review policy state is invalid");
  }
  if (raw.expected_reviewer !== undefined && raw.expected_reviewer !== null
    && (typeof raw.expected_reviewer.identity !== "string" || typeof raw.expected_reviewer.role !== "string")) {
    throw new Error("expected reviewer shape is invalid");
  }
  return {presentationId: raw.presentation_id, title: raw.title, gateId: raw.gate_id,
    prerequisiteGate: raw.prerequisite_gate ?? null, packetId: raw.packet_id, status: raw.status,
    blockers: raw.blockers, changedArtifacts: raw.changed_artifacts,
    materialQuestions: raw.material_questions, publicPreviewEligible: raw.public_preview_eligible,
    humanDecisionRequired: raw.human_decision_required, agentVerificationRequired: raw.agent_verification_required,
    ...(raw.review_policy_state ? {reviewPolicyState: raw.review_policy_state} : {}),
    ...(raw.review_policy_sha256 !== undefined ? {reviewPolicySha256: raw.review_policy_sha256} : {}),
    ...(raw.expected_reviewer !== undefined ? {expectedReviewer: raw.expected_reviewer} : {}),
    ...(raw.view !== undefined ? {view: raw.view} : {}),
    ...(raw.view_data !== undefined ? {viewData: raw.view_data} : {})};
}

export async function fetchReviewSession(fetcher: typeof fetch = fetch): Promise<ReviewSessionViewModel> {
  const response = await fetcher("/api/session", {cache: "no-store"});
  if (!response.ok) throw new Error(`review session request failed with status ${response.status}`);
  return toReviewSessionViewModel(await response.json());
}
