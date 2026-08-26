import React, {useEffect, useState} from "react";
import ReactDOM from "react-dom/client";
import {App} from "./app";
import {fetchReviewSession} from "./session-client";
import type {ReviewSessionViewModel} from "./types";

const root = ReactDOM.createRoot(document.getElementById("root")!);

function ReviewRoot() {
  const [session, setSession] = useState<ReviewSessionViewModel | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { fetchReviewSession().then(setSession).catch((error) => setProblem((error as Error).message)); }, []);
  if (problem) return <main className="review-shell"><section className="blocker-panel" role="alert"><h1>Review could not open</h1><p>{problem}</p></section></main>;
  if (!session) return <main className="review-shell" aria-busy="true"><p className="eyebrow">BookOps review</p><h1>Loading evidence…</h1></main>;
  return <App session={session} />;
}

root.render(<React.StrictMode><ReviewRoot /></React.StrictMode>);
