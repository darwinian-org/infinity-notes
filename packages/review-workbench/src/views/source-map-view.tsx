import type {SourceUnitViewModel} from "../types";

export function SourceMapView({units}: {units: SourceUnitViewModel[]}) {
  return <section className="evidence-view" aria-labelledby="source-map-title">
    <div className="view-heading"><p className="eyebrow">Source order</p><h2 id="source-map-title">Every unit, voice, and role</h2></div>
    <div className="source-unit-list">{units.map((unit, index) => <article className="source-unit" key={unit.sourceUnitId}>
      <div className="unit-number">{String(index + 1).padStart(2, "0")}</div><div><div className="unit-topline"><span className={`voice voice-${unit.voice.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{unit.voice}</span><code>{unit.sourceUnitId}</code></div>
        <h3>{unit.heading}</h3><p>{unit.synopsis}</p><p className="unit-role">{unit.role}</p>
        {unit.exclusions.length ? <div className="unit-exclusions"><strong>Explicit exclusions</strong>{unit.exclusions.map((item) => <span key={item}>{item}</span>)}</div> : null}
      </div>
    </article>)}</div>
  </section>;
}
