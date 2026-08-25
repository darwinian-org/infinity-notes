export interface ReviewSessionViewModel {
  presentationId: string;
  title: string;
  gateId: string;
  prerequisiteGate: string | null;
  packetId: string;
  status: "ready" | "blocked";
  blockers: string[];
  changedArtifacts: string[];
  materialQuestions: string[];
  publicPreviewEligible: boolean;
  humanDecisionRequired: boolean;
  agentVerificationRequired: boolean;
  reviewPolicyState?: "anchored" | "unanchored" | "legacy";
  reviewPolicySha256?: string | null;
  expectedReviewer?: {identity: string; role: string} | null;
  view?: string;
  viewData?: Record<string, unknown>;
}

export interface SourceUnitViewModel {
  sourceUnitId: string;
  heading: string;
  synopsis: string;
  role: string;
  voice: string;
  classification: string;
  concepts: string[];
  claimIds: string[];
  gaps: string[];
  exclusions: string[];
}

export interface ThreadViewModel {
  threadId: string;
  name: string;
  claimId: string;
  parentThreadId: string | null;
  relationship: string | null;
  depth: number;
  approvalStatus: string;
}

export interface ClaimViewModel {
  claimId: string;
  canonicalClaim: string;
  distinction: string;
  qualifications: string[];
  evidenceUnits: string[];
}
