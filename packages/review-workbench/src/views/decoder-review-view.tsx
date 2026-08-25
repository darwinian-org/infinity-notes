import {useEffect, useState} from "react";
export interface DecoderDimension {name: string; score: 0 | 1 | 2; rationale: string}
export interface DecoderEvidence {
  id: string; title: string; kind: string; role: string; path: string; noteHash: string;
  sourceUnits: string[]; dimensions: DecoderDimension[];
}

const title = (value: string): string => `${value[0]?.toUpperCase() ?? ""}${value.slice(1).replace(/_/g, " ")}`;

export function DecoderReviewView({decoders, onScoresChange}: {decoders: DecoderEvidence[]; onScoresChange?: (scores: unknown[]) => void}) {
  const [drafts, setDrafts] = useState(decoders);
  const [bulkRationale, setBulkRationale] = useState("");
  useEffect(() => { onScoresChange?.(drafts.map((decoder) => ({kind: decoder.kind, id: decoder.id,
    name: decoder.title, path: decoder.path, note_sha256: decoder.noteHash, disposition: "accepted",
    dimensions: decoder.dimensions.map((dimension) => ({dimension: dimension.name, score: dimension.score,
      rationale: dimension.rationale}))}))); }, [drafts, onScoresChange]);
  const repairCount = drafts.flatMap((decoder) => decoder.dimensions).filter((dimension) => dimension.score < 2).length;
  const updateDimension = (decoderId: string, name: string, patch: Partial<DecoderDimension>) => setDrafts((current) =>
    current.map((decoder) => decoder.id !== decoderId ? decoder : {...decoder,
      dimensions: decoder.dimensions.map((dimension) => dimension.name === name ? {...dimension, ...patch} : dimension)}));
  const applyBoundedAcceptance = () => {
    const rationale = bulkRationale.trim();
    setDrafts((current) => current.map((decoder) => ({...decoder,
      dimensions: decoder.dimensions.map((dimension) => ({...dimension, score: 2, rationale}))})));
  };
  return <section className="evidence-view" aria-labelledby="decoder-title"><div className="view-heading"><p className="eyebrow">Decoder realization</p><h2 id="decoder-title">{repairCount} repair-needed dimension{repairCount === 1 ? "" : "s"}</h2></div>
    <section className="decoder-bulk" aria-label="Bounded decoder acceptance"><h3>Accept the complete set after bounded sampling</h3>
      <p>Inspect the root, every major branch, representative deep threads and concepts, Welcome, and About. One specific rationale can then bind score 2 to every required decoder function; individual controls remain available for exceptions.</p>
      <label>Bounded decoder acceptance rationale<textarea aria-label="Bounded decoder acceptance rationale" rows={4}
        value={bulkRationale} onChange={(event) => setBulkRationale(event.target.value)} /></label>
      <button type="button" disabled={bulkRationale.trim().length < 40} onClick={applyBoundedAcceptance}>Accept all decoder dimensions</button>
    </section>
    <div className="decoder-list">{drafts.map((decoder) => <article key={decoder.id} className="decoder-card"><header><div><span>{decoder.kind} · {decoder.role}</span><h3>{decoder.title}</h3></div><code>{decoder.noteHash.slice(0, 12)}</code></header>
      <p>{decoder.path} · {decoder.sourceUnits.join(", ")}</p>
      <div className="dimension-list">{[...decoder.dimensions].sort((left, right) => left.score - right.score).map((dimension) => <section className={dimension.score < 2 ? "dimension repair" : "dimension accepted"} key={dimension.name}><label>{title(dimension.name)} score<select aria-label={`${decoder.title} ${dimension.name} score`} value={dimension.score} onChange={(event) => updateDimension(decoder.id, dimension.name, {score: Number(event.target.value) as 0 | 1 | 2})}><option value={0}>0 · missing</option><option value={1}>1 · repair</option><option value={2}>2 · accepted</option></select></label><h4>{title(dimension.name)}{dimension.score < 2 ? " needs repair" : ""}</h4><label>Rationale<textarea aria-label={`${decoder.title} ${dimension.name} rationale`} value={dimension.rationale} onChange={(event) => updateDimension(decoder.id, dimension.name, {rationale: event.target.value})} /></label></section>)}</div>
    </article>)}</div>
  </section>;
}
