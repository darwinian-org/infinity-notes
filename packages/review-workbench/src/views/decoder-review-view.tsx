export interface DecoderDimension {name: string; score: 0 | 1 | 2; rationale: string}
export interface DecoderEvidence {
  id: string; title: string; kind: string; role: string; path: string; noteHash: string;
  sourceUnits: string[]; dimensions: DecoderDimension[];
}

const title = (value: string): string => `${value[0]?.toUpperCase() ?? ""}${value.slice(1).replace(/_/g, " ")}`;

export function DecoderReviewView({decoders}: {decoders: DecoderEvidence[]}) {
  const dimensions = decoders.flatMap((decoder) => decoder.dimensions);
  const pendingCount = dimensions.filter((dimension) => dimension.rationale.trim().length === 0).length;
  const repairCount = dimensions.filter((dimension) => dimension.rationale.trim().length > 0 && dimension.score < 2).length;
  const heading = pendingCount > 0
    ? `${pendingCount} dimension${pendingCount === 1 ? "" : "s"} awaiting agent verification`
    : repairCount > 0
      ? `${repairCount} agent finding${repairCount === 1 ? "" : "s"} require${repairCount === 1 ? "s" : ""} repair`
      : "Agent verification passed";
  const scoreLabel = (dimension: DecoderDimension): string => dimension.rationale.trim().length === 0
    ? "Pending"
    : dimension.score === 2 ? "2 · verified" : dimension.score === 1 ? "1 · repair finding" : "0 · missing";
  return <section className="evidence-view" aria-labelledby="decoder-title"><div className="view-heading"><p className="eyebrow">Decoder realization</p><h2 id="decoder-title">{heading}</h2></div>
    <section className="decoder-bulk" aria-label="Agent decoder verification"><h3>Read-only verification evidence</h3>
      <p>The independent agent record is supporting, non-operative evidence. BookOps validates its hashes and lease provenance before projecting or accepting it.</p>
    </section>
    <div className="decoder-list">{decoders.map((decoder) => <article key={decoder.id} className="decoder-card"><header><div><span>{decoder.kind} · {decoder.role}</span><h3>{decoder.title}</h3></div><code>{decoder.noteHash.slice(0, 12)}</code></header>
      <p>{decoder.path} · {decoder.sourceUnits.join(", ")}</p>
      <div className="dimension-list">{[...decoder.dimensions].sort((left, right) => left.score - right.score).map((dimension) => <section className={dimension.rationale.trim().length === 0 ? "dimension pending" : dimension.score < 2 ? "dimension repair" : "dimension accepted"} key={dimension.name}>
        <span className="score-badge">{scoreLabel(dimension)}</span><h4>{title(dimension.name)}</h4>
        <p>{dimension.rationale.trim() || "Awaiting independent agent verification"}</p>
      </section>)}</div>
    </article>)}</div>
  </section>;
}
