import {DecisionBuilder, type ReviewDecision} from "./components/decision-builder";
import {GateSummary} from "./components/gate-summary";
import {MaterialQuestions} from "./components/material-questions";
import {ArgumentGraphView} from "./views/argument-graph-view";
import {CoverageView} from "./views/coverage-view";
import {DecoderReviewView} from "./views/decoder-review-view";
import {SourceMapView} from "./views/source-map-view";
import {WholeBookView} from "./views/whole-book-view";
import type {ClaimViewModel, ReviewSessionViewModel, SourceUnitViewModel, ThreadViewModel} from "./types";
import "./styles.css";

function downloadDecision(decision: ReviewDecision): void {
  const blob = new Blob([`${JSON.stringify(decision, null, 2)}\n`], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `bookops-${decision.status}-${decision.packet_id.slice(0, 12)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function EvidenceRouter({session}: {session: ReviewSessionViewModel}) {
  const data = session.viewData ?? {};
  const sourceUnits = Array.isArray(data.sourceUnits) ? data.sourceUnits as SourceUnitViewModel[] : [];
  const threads = Array.isArray(data.threads) ? data.threads as ThreadViewModel[] : [];
  const claims = Array.isArray(data.claims) ? data.claims as ClaimViewModel[] : [];
  if (session.view === "coverage") return <><SourceMapView units={sourceUnits} /><CoverageView units={sourceUnits} />
    {threads.length > 0 ? <ArgumentGraphView threads={threads} claims={claims} /> : null}</>;
  if (session.view === "source-map") return <SourceMapView units={sourceUnits} />;
  if (session.view === "graph") return <ArgumentGraphView threads={threads} claims={claims} />;
  if (session.view === "decoder" && Array.isArray(data.decoders)) return <DecoderReviewView decoders={data.decoders as never[]} />;
  if ((session.view === "whole-book" || session.view === "release") && data.wholeBook) {
    return <WholeBookView evidence={data.wholeBook as never} />;
  }
  return <section className="evidence-view"><p className="eyebrow">Evidence view</p><h2>Reader preview and artifact details are available from this session.</h2></section>;
}

export function App({session, onDecision = downloadDecision}: {
  session: ReviewSessionViewModel;
  onDecision?: (decision: ReviewDecision) => void;
}) {
  return <main className="review-shell">
    <GateSummary session={session} />
    {session.status === "blocked" ? <section className="blocker-panel" role="alert">
      <p className="eyebrow">Evidence blocked</p><h2>The dossier is not ready for {session.humanDecisionRequired ? "human architecture review" : "agent verification"}.</h2>
      <ul>{session.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
    </section> : <>
      {session.humanDecisionRequired && session.reviewPolicyState ? <section className="authority-panel" aria-label="Decision authority">
        <p className="eyebrow">Decision authority</p>
        <div><strong>{session.reviewPolicyState === "anchored" ? "Anchored accountable reviewer"
          : session.reviewPolicyState === "unanchored" ? "First accountable decision" : "Legacy review policy"}</strong>
        <span>{session.expectedReviewer
          ? `${session.expectedReviewer.identity} · ${session.expectedReviewer.role}`
          : session.reviewPolicyState === "unanchored"
            ? "This approved decision will establish the private reviewer policy."
            : "This book retains its historical reviewer contract."}</span></div>
      </section> : null}
      {session.agentVerificationRequired ? <section className="authority-panel" aria-label="Agent verification authority">
        <p className="eyebrow">Verification authority</p><div><strong>No human decision required</strong>
          <span>An independent agent supplies supporting evidence. BookOps alone projects it under the held lease, re-scans the canonical state, and rolls back on failure.</span></div>
      </section> : null}
      <MaterialQuestions questions={session.materialQuestions} />
      <EvidenceRouter session={session} />
      {session.changedArtifacts.length > 0 ? <section className="change-panel" aria-label="Changed evidence">
        <p className="eyebrow">What changed</p><ul>{session.changedArtifacts.map((path) => <li key={path}><code>{path}</code></li>)}</ul>
      </section> : null}
      {session.humanDecisionRequired ? <DecisionBuilder packetId={session.packetId} materialQuestionCount={session.materialQuestions.length}
        onDecision={onDecision} scores={[]} expectedReviewer={session.expectedReviewer ?? null}
        requireScores={false} /> : null}
    </>}
  </main>;
}
