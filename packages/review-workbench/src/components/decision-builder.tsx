import {useEffect, useMemo, useState} from "react";
import {loadReviewDraft, saveReviewDraft, type ReviewDraft} from "../state/review-store";

export interface ReviewDecision {
  schema_version: 1;
  kind: "review/decision";
  packet_id: string;
  status: "approved" | "changes_requested";
  reviewer: {identity: string; role: string};
  reviewed_at: string;
  rationale: string;
  scores: unknown[];
}

const EMPTY: ReviewDraft = {identity: "", role: "", rationale: "", materialConfirmed: false};
const generic = /^(?:looks? good|approved|lgtm|fine|passes?)\.?$/iu;

export function DecisionBuilder({packetId, materialQuestionCount, onDecision, scores: _scores = [], expectedReviewer = null,
  requireScores: _requireScores = false}: {
  packetId: string;
  materialQuestionCount: number;
  onDecision: (decision: ReviewDecision) => void;
  scores?: unknown[];
  expectedReviewer?: {identity: string; role: string} | null;
  requireScores?: boolean;
}) {
  const [draft, setDraft] = useState<ReviewDraft>(() => {
    const stored = loadReviewDraft(packetId) ?? EMPTY;
    return expectedReviewer ? {...stored, identity: expectedReviewer.identity, role: expectedReviewer.role} : stored;
  });
  useEffect(() => {
    if (expectedReviewer && (draft.identity !== expectedReviewer.identity || draft.role !== expectedReviewer.role)) {
      setDraft((value) => ({...value, identity: expectedReviewer.identity, role: expectedReviewer.role}));
    }
  }, [draft.identity, draft.role, expectedReviewer]);
  useEffect(() => saveReviewDraft(packetId, draft), [packetId, draft]);
  const rationaleProblem = draft.rationale.trim().length > 0 &&
    (draft.rationale.trim().length < 40 || generic.test(draft.rationale.trim()));
  const ready = useMemo(() => draft.identity.trim().length > 0 && draft.role.trim().length > 0 &&
    draft.rationale.trim().length >= 40 && !generic.test(draft.rationale.trim()) && draft.materialConfirmed,
  [draft]);
  const decide = (status: ReviewDecision["status"]): void => onDecision({
    schema_version: 1, kind: "review/decision", packet_id: packetId, status,
    reviewer: {identity: draft.identity.trim(), role: draft.role.trim()},
    reviewed_at: new Date().toISOString(), rationale: draft.rationale.trim(), scores: [],
  });
  return <section className="decision-panel" aria-labelledby="decision-title">
    <div className="section-heading"><div><p className="eyebrow">Final action</p><h2 id="decision-title">Record one material decision</h2></div><span className="packet-fragment">packet {packetId.slice(0, 12)}</span></div>
    <div className="decision-fields">
      <label>Reviewer identity<input value={draft.identity} disabled={expectedReviewer !== null} onChange={(event) => setDraft({...draft, identity: event.target.value})} autoComplete="name" /></label>
      <label>Reviewer role<input value={draft.role} disabled={expectedReviewer !== null} onChange={(event) => setDraft({...draft, role: event.target.value})} /></label>
      <label className="rationale">Review rationale<textarea value={draft.rationale} rows={5} aria-describedby={rationaleProblem ? "rationale-problem" : undefined} onChange={(event) => setDraft({...draft, rationale: event.target.value})} /></label>
    </div>
    {expectedReviewer ? <p className="policy-lock">Anchored accountable reviewer — identity and role are fixed by the private review policy.</p> : null}
    {rationaleProblem ? <p className="field-problem" id="rationale-problem">Provide a specific rationale tied to the bound artifacts and material judgment.</p> : null}
    <label className="material-confirmation"><input type="checkbox" checked={draft.materialConfirmed} onChange={(event) => setDraft({...draft, materialConfirmed: event.target.checked})} />I reviewed all {materialQuestionCount} material questions and the evidence necessary to decide them.</label>
    <div className="decision-actions"><button className="secondary-action" type="button" disabled={!ready} onClick={() => decide("changes_requested")}>Request changes</button><button className="primary-action" type="button" disabled={!ready} onClick={() => decide("approved")}>Approve review</button></div>
    <p className="authority-note">This browser creates a decision file. It cannot record evidence or advance BookOps.</p>
  </section>;
}
