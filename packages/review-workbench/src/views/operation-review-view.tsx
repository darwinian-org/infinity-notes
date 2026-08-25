export interface OperationEvidence {
  title: string; observation: string; authority: string; plannedEffect: string; mutationFence: string; problems: string[];
}

export function OperationReviewView({evidence}: {evidence: OperationEvidence}) {
  const rows = [["Observation", evidence.observation], ["Authority", evidence.authority],
    ["Planned effect", evidence.plannedEffect], ["Mutation fence", evidence.mutationFence]];
  return <section className="evidence-view" aria-labelledby="operation-title"><div className="view-heading"><p className="eyebrow">Operational decision</p><h2 id="operation-title">{evidence.title}</h2></div>
    {evidence.problems.length ? <div role="alert"><ul>{evidence.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></div> : null}
    <div className="operation-grid">{rows.map(([label, value], index) => <article key={label}><span>{String(index + 1).padStart(2, "0")}</span><h3>{label}</h3><p>{value}</p></article>)}</div>
  </section>;
}
