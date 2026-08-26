import {useMemo, useState} from "react";
import {layoutArgumentGraph} from "../graph/layout";
import type {ClaimViewModel, ThreadViewModel} from "../types";

export function ArgumentGraphView({threads, claims}: {threads: ThreadViewModel[]; claims: ClaimViewModel[]}) {
  const layout = useMemo(() => layoutArgumentGraph(threads), [threads]);
  const [selectedId, setSelectedId] = useState(layout.rootId);
  const selected = threads.find((thread) => thread.threadId === selectedId)!;
  const claim = claims.find((candidate) => candidate.claimId === selected.claimId);
  const parent = threads.find((thread) => thread.threadId === selected.parentThreadId);
  return <section className="evidence-view graph-review" aria-labelledby="graph-title">
    <div className="view-heading"><p className="eyebrow">Argument topology</p><h2 id="graph-title">One root, inspectable edges</h2></div>
    <div className="graph-levels" role="tree" aria-label="Argument hierarchy">{layout.levels.map((level, index) => <div className="graph-level" key={index} data-depth={index + 1}>{level.map((thread) => <button role="treeitem" aria-label={thread.name} aria-selected={thread.threadId === selectedId} className={thread.threadId === selectedId ? "selected" : ""} key={thread.threadId} onClick={() => setSelectedId(thread.threadId)}><span>{thread.approvalStatus}</span><strong>{thread.name}</strong><small>{thread.claimId} · depth {thread.depth}</small></button>)}</div>)}</div>
    <aside className="claim-inspector" aria-live="polite"><p className="eyebrow">Selected claim</p><h3>{selected.name}</h3>
      {parent ? <p className="edge-role" aria-label={`${selected.relationship} ${parent.name}`}><strong>{selected.relationship}</strong> {parent.name}</p> : <p className="edge-role"><strong>Root synthesis</strong></p>}
      <p>{claim?.canonicalClaim}</p><dl><div><dt>Distinct from neighbors</dt><dd>{claim?.distinction}</dd></div><div><dt>Evidence units</dt><dd>{claim?.evidenceUnits.join(", ")}</dd></div></dl>
      {claim?.qualifications.length ? <div><strong>Qualifications</strong><ul>{claim.qualifications.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
    </aside>
  </section>;
}
