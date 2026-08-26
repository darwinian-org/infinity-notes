export interface WholeBookEvidence {
  welcomePaths: number; concepts: number; threads: number; primaryShelf: string;
  identityLeaks: string[]; visualProblems: string[]; navigationProblems: string[];
}

export function WholeBookView({evidence}: {evidence: WholeBookEvidence}) {
  const blockers = [...evidence.identityLeaks, ...evidence.visualProblems, ...evidence.navigationProblems];
  return <section className="evidence-view" aria-labelledby="whole-book-title"><div className="view-heading"><p className="eyebrow">Whole-book coherence</p><h2 id="whole-book-title">Welcome, inventory, privacy, curation</h2></div>
    {blockers.length ? <div className="whole-book-blockers" role="alert"><strong>{blockers.length} blocking finding{blockers.length === 1 ? "" : "s"}</strong><ul>{blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul></div> : null}
    <div className="whole-book-metrics"><article><strong>{evidence.welcomePaths}</strong><span>Welcome paths</span></article><article><strong>{evidence.concepts} concepts · {evidence.threads} threads</strong><span>Reconciled inventory</span></article><article><strong>{evidence.primaryShelf}</strong><span>Proposed primary shelf</span></article></div>
  </section>;
}
